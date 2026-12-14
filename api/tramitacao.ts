import { neon } from '@neondatabase/serverless';
import crypto from 'crypto';

type ApiReq = {
  method?: string;
  headers: Record<string, string | undefined>;
  body?: any;
  query?: Record<string, string | string[] | undefined>;
};
type ApiRes = { status: (code: number) => ApiRes; json: (data: any) => void };

function validarToken(authHeader: string | undefined, secret: string): string | null {
  if (!authHeader?.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7);
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;

  const expectedSig = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
  if (sig !== expectedSig) return null;

  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (typeof decoded.exp === 'number' && decoded.exp > Date.now()) {
      return decoded.user || 'Técnico ASTEC';
    }
    return null;
  } catch {
    return null;
  }
}

export default async function handler(req: ApiReq, res: ApiRes) {
  const secret = process.env.AUTH_SECRET;
  const dbUrl = process.env.DATABASE_URL;

  if (!secret || !dbUrl) {
    return res.status(500).json({ error: 'Banco de dados ou AUTH_SECRET não configurados.' });
  }

  const usuarioLogado = validarToken(req.headers.authorization, secret);
  if (!usuarioLogado) {
    return res.status(401).json({ error: 'Sessão expirada ou não autorizada.' });
  }

  const sql = neon(dbUrl);

  try {
    if (req.method === 'GET') {
      const processos = await sql`
        SELECT 
          p.*,
          to_char(p.data_chegada_astec, 'YYYY-MM-DD') AS data_chegada_astec,
          to_char(p.data_envio_comunicacao, 'YYYY-MM-DD') AS data_envio_comunicacao,
          to_char(p.data_limite_comunicacao, 'YYYY-MM-DD') AS data_limite_comunicacao,
          to_char(p.data_envio_gabinete, 'YYYY-MM-DD') AS data_envio_gabinete,
          to_char(p.data_retorno_gabinete, 'YYYY-MM-DD') AS data_retorno_gabinete,
          to_char(p.data_envio_dom, 'YYYY-MM-DD') AS data_envio_dom,
          to_char(p.data_publicacao_dom, 'YYYY-MM-DD') AS data_publicacao_dom,
          to_char(p.data_devolucao_origem, 'YYYY-MM-DD') AS data_devolucao_origem,
          EXTRACT(DAY FROM (now() - p.data_entrada_status_atual))::int AS dias_na_etapa_atual,
          EXTRACT(DAY FROM (now() - p.data_chegada_astec::timestamptz))::int AS dias_totais_tramitacao,
          COALESCE(
            (SELECT json_agg(h ORDER BY h.data_movimentacao ASC)
             FROM historico_tramitacao_astec h
             WHERE h.processo_id = p.id),
            '[]'::json
          ) AS historico
        FROM processos_astec p
        ORDER BY p.data_entrada_status_atual ASC
      `;
      return res.status(200).json(processos);
    }

    if (req.method === 'POST') {
      const {
        numero_processo, interessado, tipo_assunto, setor_origem,
        tecnico_vinculado, data_chegada_astec, status_fluxo,
        data_envio_comunicacao, prazo_dias, data_limite_comunicacao,
        documentos_solicitados, observacoes
      } = req.body;

      const statusInicial = status_fluxo || 'EM_ANALISE_ASTEC';
      const setorInicial = statusInicial === 'AGUARDANDO_ASSINATURA_GAB' ? 'GABINETE' : 'ASTEC';

      const [criado] = await sql`
        INSERT INTO processos_astec (
          numero_processo, interessado, tipo_assunto, setor_origem,
          tecnico_vinculado, data_chegada_astec, status_fluxo, setor_atual,
          data_entrada_status_atual, data_envio_comunicacao, prazo_dias,
          data_limite_comunicacao, documentos_solicitados, observacoes
        ) VALUES (
          ${numero_processo}, ${interessado}, ${tipo_assunto || 'LAS'}, ${setor_origem || 'CLA'},
          ${tecnico_vinculado || usuarioLogado}, ${data_chegada_astec}, ${statusInicial}, ${setorInicial},
          ${data_chegada_astec}::timestamptz, ${data_envio_comunicacao || null}, ${prazo_dias || null},
          ${data_limite_comunicacao || null}, ${JSON.stringify(documentos_solicitados || [])}::jsonb,
          ${observacoes || null}
        )
        RETURNING *
      `;

      await sql`
        INSERT INTO historico_tramitacao_astec (
          processo_id, status_anterior, status_novo, setor_destino, usuario_responsavel, observacao
        ) VALUES (
          ${criado.id}::uuid, NULL, ${statusInicial}, ${setorInicial}, ${usuarioLogado},
          ${'Processo recebido na ASTEC vindo de ' + (setor_origem || 'CLA')}
        )
      `;

      return res.status(201).json(criado);
    }

    if (req.method === 'PATCH') {
      const {
        id,
        numero_processo,
        interessado,
        tipo_assunto,
        setor_origem,
        data_chegada_astec,
        novo_status,
        setor_destino,
        observacao_movimentacao,
        data_envio_comunicacao,
        prazo_dias,
        data_limite_comunicacao,
        qtd_prorrogacoes,
        documentos_solicitados,
        data_envio_gabinete,
        data_retorno_gabinete,
        numero_portaria,
        data_envio_dom,
        data_publicacao_dom,
        data_devolucao_origem,
        tecnico_vinculado,
        observacoes
      } = req.body;

      if (!id) return res.status(400).json({ error: 'ID obrigatório' });

      const [atual] = await sql`SELECT * FROM processos_astec WHERE id = ${id}::uuid`;
      if (!atual) return res.status(404).json({ error: 'Processo não encontrado' });

      const mudouStatus = Boolean(novo_status && novo_status !== atual.status_fluxo);

      if (mudouStatus) {
        const diasNoAnterior = Math.max(
          0,
          Math.floor((Date.now() - new Date(atual.data_entrada_status_atual).getTime()) / (1000 * 60 * 60 * 24))
        );
        const setorAlvo =
          setor_destino ||
          (novo_status === 'AGUARDANDO_ASSINATURA_GAB'
            ? 'GABINETE'
            : novo_status === 'DEVOLVIDO_ORIGEM'
            ? (setor_origem || atual.setor_origem)
            : 'ASTEC');

        await sql`
          INSERT INTO historico_tramitacao_astec (
            processo_id, status_anterior, status_novo, setor_destino,
            usuario_responsavel, dias_no_status_anterior, observacao
          ) VALUES (
            ${id}::uuid, ${atual.status_fluxo}, ${novo_status}, ${setorAlvo},
            ${usuarioLogado}, ${diasNoAnterior}, ${observacao_movimentacao || null}
          )
        `;
      }

      const [atualizado] = await sql`
        UPDATE processos_astec
        SET
          numero_processo = COALESCE(${numero_processo ?? null}, numero_processo),
          interessado = COALESCE(${interessado ?? null}, interessado),
          tipo_assunto = COALESCE(${tipo_assunto ?? null}, tipo_assunto),
          setor_origem = COALESCE(${setor_origem ?? null}, setor_origem),
          data_chegada_astec = COALESCE(${data_chegada_astec ?? null}::date, data_chegada_astec),
          status_fluxo = COALESCE(${novo_status ?? null}, status_fluxo),
          setor_atual = COALESCE(${setor_destino ?? null}, setor_atual),
          data_entrada_status_atual = CASE WHEN ${mudouStatus} THEN now() ELSE data_entrada_status_atual END,
          tecnico_vinculado = COALESCE(${tecnico_vinculado ?? null}, tecnico_vinculado),
          data_envio_comunicacao = COALESCE(${data_envio_comunicacao ?? null}::date, data_envio_comunicacao),
          prazo_dias = COALESCE(${prazo_dias ?? null}::integer, prazo_dias),
          data_limite_comunicacao = COALESCE(${data_limite_comunicacao ?? null}::date, data_limite_comunicacao),
          qtd_prorrogacoes = COALESCE(${qtd_prorrogacoes ?? null}::integer, qtd_prorrogacoes),
          documentos_solicitados = COALESCE(${documentos_solicitados ? JSON.stringify(documentos_solicitados) : null}::jsonb, documentos_solicitados),
          data_envio_gabinete = COALESCE(${data_envio_gabinete ?? null}::date, data_envio_gabinete),
          data_retorno_gabinete = COALESCE(${data_retorno_gabinete ?? null}::date, data_retorno_gabinete),
          numero_portaria = COALESCE(${numero_portaria ?? null}, numero_portaria),
          data_envio_dom = COALESCE(${data_envio_dom ?? null}::date, data_envio_dom),
          data_publicacao_dom = COALESCE(${data_publicacao_dom ?? null}::date, data_publicacao_dom),
          data_devolucao_origem = COALESCE(${data_devolucao_origem ?? null}::date, data_devolucao_origem),
          observacoes = COALESCE(${observacoes ?? null}, observacoes),
          updated_at = now()
        WHERE id = ${id}::uuid
        RETURNING *
      `;

      return res.status(200).json(atualizado);
    }

    if (req.method === 'DELETE') {
      const id = req.query?.id || req.body?.id;
      if (!id) return res.status(400).json({ error: 'ID obrigatório' });
      await sql`DELETE FROM processos_astec WHERE id = ${String(id)}::uuid`;
      return res.status(200).json({ ok: true });
    }

    return res.status(405).json({ error: 'Método não permitido' });
  } catch (err: any) {
    console.error(err);
    return res.status(500).json({ error: err.message || 'Erro interno no servidor.' });
  }
}
