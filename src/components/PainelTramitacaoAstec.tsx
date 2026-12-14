// src/components/PainelTramitacaoAstec.tsx
import React, { useState, useEffect, useMemo } from 'react';
import {
  Clock,
  SendHorizontal,
  CheckCircle2,
  Building2,
  UserCheck,
  FileSignature,
  Newspaper,
  ArrowRightLeft,
  Plus,
  Search,
  X,
  Copy,
  Check,
  Trash2,
  Loader2,
  FolderCheck,
  CheckSquare,
  Square,
  FileSpreadsheet,
  Printer,
  Eye,
  Tag,
  Pencil
} from 'lucide-react';
import {
  TIPOS_ASSUNTOS_AMBIENTAIS,
  obterEstiloAssunto,
  calcularDataLimite,
  calcularDiasRestantes
} from './PainelComunicacaoExterna';

export type StatusFluxoAstec =
  | 'EM_ANALISE_ASTEC'
  | 'AGUARDANDO_REQUERENTE'
  | 'RETORNO_ANALISE'
  | 'AGUARDANDO_ASSINATURA_GAB'
  | 'RETORNADO_GABINETE'
  | 'AGUARDANDO_PUBLICACAO_DOM'
  | 'DEVOLVIDO_ORIGEM';

export type CenarioDespachoUnificado =
  | 'NOTIF_INICIAL'
  | 'PRORROG_1'
  | 'PRORROG_2'
  | 'INDEFERIMENTO_ARQUIVAMENTO'
  | 'DESPACHO_DEVOLUCAO_ARQUIVAMENTO'
  | 'DESPACHO_DEFERIMENTO_CLA'
  | 'DESPACHO_DEVOLUCAO_POS_DOM';

export interface DocSolicitado {
  id: string;
  nome: string;
  entregue: boolean;
  data_entrega?: string;
}

export interface MovimentacaoHistorico {
  id: string;
  status_anterior: string | null;
  status_novo: StatusFluxoAstec;
  setor_destino: string;
  usuario_responsavel: string;
  data_movimentacao: string;
  dias_no_status_anterior: number;
  observacao?: string;
}

export interface ProcessoAstec {
  id: string;
  numero_processo: string;
  interessado: string;
  tipo_assunto: string;
  setor_origem: string;
  tecnico_vinculado: string;
  data_chegada_astec: string;
  status_fluxo: StatusFluxoAstec;
  setor_atual: string;
  data_entrada_status_atual: string;
  dias_na_etapa_atual: number;
  dias_totais_tramitacao: number;
  data_envio_comunicacao?: string;
  prazo_dias?: number;
  data_limite_comunicacao?: string;
  qtd_prorrogacoes: number;
  documentos_solicitados: DocSolicitado[];
  data_envio_gabinete?: string;
  data_retorno_gabinete?: string;
  numero_portaria?: string;
  data_envio_dom?: string;
  data_publicacao_dom?: string;
  data_devolucao_origem?: string;
  observacoes?: string;
  historico: MovimentacaoHistorico[];
}

const CONFIG_STATUS: Record<StatusFluxoAstec, { label: string; cor: string; setor: string }> = {
  EM_ANALISE_ASTEC: { label: '1. Em Análise na ASTEC', cor: 'bg-blue-100 text-blue-900 border-blue-300', setor: 'ASTEC' },
  AGUARDANDO_REQUERENTE: { label: '2. Comunicação Externa (Aguardando Req.)', cor: 'bg-amber-100 text-amber-950 border-amber-300', setor: 'ASTEC (Externo)' },
  RETORNO_ANALISE: { label: '3. Documentos Juntados / Conferência', cor: 'bg-indigo-100 text-indigo-900 border-indigo-300', setor: 'ASTEC' },
  AGUARDANDO_ASSINATURA_GAB: { label: '4. No Gabinete (Assinatura SEC)', cor: 'bg-purple-100 text-purple-900 border-purple-300', setor: 'GABINETE' },
  RETORNADO_GABINETE: { label: '5. Retornado do Gabinete (Assinado)', cor: 'bg-cyan-100 text-cyan-900 border-cyan-300', setor: 'ASTEC' },
  AGUARDANDO_PUBLICACAO_DOM: { label: '6. Aguardando Publicação no DOM', cor: 'bg-orange-100 text-orange-900 border-orange-300', setor: 'ASTEC / DOM' },
  DEVOLVIDO_ORIGEM: { label: '7. Concluído e Devolvido à Origem (CLA/DIRAM)', cor: 'bg-emerald-100 text-emerald-900 border-emerald-300', setor: 'CONCLUÍDO' },
};

export const PainelTramitacaoAstec: React.FC = () => {
  const [processos, setProcessos] = useState<ProcessoAstec[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [filtroEtapa, setFiltroEtapa] = useState<string>('ATIVOS');
  const [busca, setBusca] = useState('');

  // Modal Novo Processo Recebido
  const [modalNovoAberto, setModalNovoAberto] = useState(false);
  const [numProcesso, setNumProcesso] = useState('');
  const [interessado, setInteressado] = useState('');
  const [tipoAssunto, setTipoAssunto] = useState('LAS');
  const [setorOrigem, setSetorOrigem] = useState('CLA');
  const [tecnico, setTecnico] = useState(() => localStorage.getItem('astec_auth_user') || 'Diego da Silva');
  const [dataChegada, setDataChegada] = useState(new Date().toISOString().split('T')[0]);
  const [obsInicial, setObsInicial] = useState('');

  // Modal Edição Completa do Processo
  const [modalEditarAberto, setModalEditarAberto] = useState(false);
  const [procEditando, setProcEditando] = useState<ProcessoAstec | null>(null);
  const [editNumProcesso, setEditNumProcesso] = useState('');
  const [editInteressado, setEditInteressado] = useState('');
  const [editTipoAssunto, setEditTipoAssunto] = useState('LAS');
  const [editSetorOrigem, setEditSetorOrigem] = useState('CLA');
  const [editTecnico, setEditTecnico] = useState('');
  const [editDataChegada, setEditDataChegada] = useState('');
  const [editDataEnvioCom, setEditDataEnvioCom] = useState('');
  const [editPrazoDias, setEditPrazoDias] = useState(30);
  const [editQtdProrrogacoes, setEditQtdProrrogacoes] = useState(0);
  const [editDocsTexto, setEditDocsTexto] = useState('');
  const [editNumPortaria, setEditNumPortaria] = useState('');
  const [editDataEnvioGab, setEditDataEnvioGab] = useState('');
  const [editDataRetornoGab, setEditDataRetornoGab] = useState('');
  const [editDataEnvioDom, setEditDataEnvioDom] = useState('');
  const [editDataPublicacaoDom, setEditDataPublicacaoDom] = useState('');
  const [editObservacoes, setEditObservacoes] = useState('');
  const [salvandoEdicao, setSalvandoEdicao] = useState(false);

  // Modal Movimentação / Comunicação Externa / Avanço de Etapa
  const [modalMovAberto, setModalMovAberto] = useState(false);
  const [procAlvo, setProcAlvo] = useState<ProcessoAstec | null>(null);
  const [proximoStatus, setProximoStatus] = useState<StatusFluxoAstec>('AGUARDANDO_REQUERENTE');
  const [dataAcao, setDataAcao] = useState(new Date().toISOString().split('T')[0]);
  const [prazoCom, setPrazoCom] = useState(30);
  const [qtdProrrogacoesModal, setQtdProrrogacoesModal] = useState(0);
  const [docsComTexto, setDocsComTexto] = useState('');
  const [numPortaria, setNumPortaria] = useState('');
  const [obsMov, setObsMov] = useState('');
  const [salvandoMov, setSalvandoMov] = useState(false);

  // Modal Unificado: Histórico por Setor + Emissor de Despachos / Notificações
  const [modalDetalhesAberto, setModalDetalhesAberto] = useState(false);
  const [cenarioSelecionado, setCenarioSelecionado] = useState<CenarioDespachoUnificado>('NOTIF_INICIAL');
  const [textoPreview, setTextoPreview] = useState('');
  const [copiadoDespacho, setCopiadoDespacho] = useState(false);

  const getHeaders = () => ({
    'Content-Type': 'application/json',
    Authorization: `Bearer ${localStorage.getItem('astec_auth_token') || ''}`,
  });

  const verificarSessao = (res: Response) => {
    if (res.status === 401) {
      localStorage.removeItem('astec_auth_token');
      localStorage.removeItem('astec_auth_user');
      window.location.reload();
      return false;
    }
    return true;
  };

  const carregarProcessos = async () => {
    setCarregando(true);
    try {
      const res = await fetch('/api/tramitacao', { headers: getHeaders() });
      if (!verificarSessao(res)) return;
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao carregar');
      setProcessos(Array.isArray(data) ? data : []);
    } catch (e: any) {
      console.error(e);
    } finally {
      setCarregando(false);
    }
  };

  useEffect(() => {
    carregarProcessos();
  }, []);

  const obterDescricaoAssunto = (siglaOrId?: string) => {
    if (!siglaOrId) return 'Licenciamento Ambiental';
    const achado = TIPOS_ASSUNTOS_AMBIENTAIS.find(t => t.id === siglaOrId || t.sigla === siglaOrId);
    return achado ? achado.nome : siglaOrId;
  };

  const handleCadastrarChegada = async () => {
    if (!numProcesso.trim() || !interessado.trim()) {
      alert('Preencha o número do processo e o interessado.');
      return;
    }

    try {
      const res = await fetch('/api/tramitacao', {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({
          numero_processo: numProcesso.trim(),
          interessado: interessado.trim(),
          tipo_assunto: tipoAssunto,
          setor_origem: setorOrigem,
          tecnico_vinculado: tecnico.trim(),
          data_chegada_astec: dataChegada,
          status_fluxo: setorOrigem === 'GABINETE' ? 'RETORNADO_GABINETE' : 'EM_ANALISE_ASTEC',
          observacoes: obsInicial.trim(),
        }),
      });
      if (!verificarSessao(res)) return;
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      setModalNovoAberto(false);
      setNumProcesso('');
      setInteressado('');
      setObsInicial('');
      carregarProcessos();
    } catch (err: any) {
      alert('Erro ao registrar entrada: ' + err.message);
    }
  };

  // Abre o modal de edição pré-preenchido com todos os dados atuais do processo
  const abrirModalEdicao = (proc: ProcessoAstec) => {
    setProcEditando(proc);
    setEditNumProcesso(proc.numero_processo || '');
    setEditInteressado(proc.interessado || '');
    setEditTipoAssunto(proc.tipo_assunto || 'LAS');
    setEditSetorOrigem(proc.setor_origem || 'CLA');
    setEditTecnico(proc.tecnico_vinculado || '');
    setEditDataChegada(proc.data_chegada_astec || '');
    setEditDataEnvioCom(proc.data_envio_comunicacao || '');
    setEditPrazoDias(proc.prazo_dias || 30);
    setEditQtdProrrogacoes(proc.qtd_prorrogacoes || 0);
    setEditDocsTexto((proc.documentos_solicitados || []).map(d => d.nome).join('\n'));
    setEditNumPortaria(proc.numero_portaria || '');
    setEditDataEnvioGab(proc.data_envio_gabinete || '');
    setEditDataRetornoGab(proc.data_retorno_gabinete || '');
    setEditDataEnvioDom(proc.data_envio_dom || '');
    setEditDataPublicacaoDom(proc.data_publicacao_dom || '');
    setEditObservacoes(proc.observacoes || '');
    setModalEditarAberto(true);
  };

  const handleSalvarEdicao = async () => {
    if (!procEditando) return;
    if (!editNumProcesso.trim() || !editInteressado.trim()) {
      alert('O número do processo e o interessado são obrigatórios.');
      return;
    }

    setSalvandoEdicao(true);

    // Preserva o status de entregue/data dos documentos que não tiveram o nome alterado
    const linhasDocs = editDocsTexto
      .split('\n')
      .map(l => l.trim().replace(/^[-•*0-9.]+\s*/, ''))
      .filter(Boolean);

    const antigos = procEditando.documentos_solicitados || [];
    const docsAtualizados: DocSolicitado[] = linhasDocs.map((nome, idx) => {
      const achado = antigos.find(d => d.nome.toLowerCase() === nome.toLowerCase());
      return {
        id: achado ? achado.id : `doc-${Date.now()}-${idx}`,
        nome,
        entregue: achado ? achado.entregue : false,
        data_entrega: achado ? achado.data_entrega : undefined,
      };
    });

    const payload: any = {
      id: procEditando.id,
      numero_processo: editNumProcesso.trim(),
      interessado: editInteressado.trim(),
      tipo_assunto: editTipoAssunto,
      setor_origem: editSetorOrigem,
      tecnico_vinculado: editTecnico.trim(),
      data_chegada_astec: editDataChegada || null,
      observacoes: editObservacoes.trim(),
    };

    if (editDataEnvioCom) {
      payload.data_envio_comunicacao = editDataEnvioCom;
      payload.prazo_dias = Number(editPrazoDias);
      payload.qtd_prorrogacoes = Number(editQtdProrrogacoes);
      payload.data_limite_comunicacao = calcularDataLimite(editDataEnvioCom, Number(editPrazoDias));
      payload.documentos_solicitados = docsAtualizados;
    } else if (linhasDocs.length > 0) {
      payload.documentos_solicitados = docsAtualizados;
    }

    if (editNumPortaria.trim()) payload.numero_portaria = editNumPortaria.trim();
    if (editDataEnvioGab) payload.data_envio_gabinete = editDataEnvioGab;
    if (editDataRetornoGab) payload.data_retorno_gabinete = editDataRetornoGab;
    if (editDataEnvioDom) payload.data_envio_dom = editDataEnvioDom;
    if (editDataPublicacaoDom) payload.data_publicacao_dom = editDataPublicacaoDom;

    try {
      const res = await fetch('/api/tramitacao', {
        method: 'PATCH',
        headers: getHeaders(),
        body: JSON.stringify(payload),
      });
      if (!verificarSessao(res)) return;
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      setModalEditarAberto(false);
      setProcEditando(null);
      carregarProcessos();
    } catch (err: any) {
      alert('Erro ao salvar alterações: ' + err.message);
    } finally {
      setSalvandoEdicao(false);
    }
  };

  const abrirModalMovimentacao = (proc: ProcessoAstec, statusSugerido: StatusFluxoAstec) => {
    setProcAlvo(proc);
    setProximoStatus(statusSugerido);
    setDataAcao(new Date().toISOString().split('T')[0]);
    setPrazoCom(proc.prazo_dias || 30);
    setQtdProrrogacoesModal(proc.qtd_prorrogacoes || 0);
    setNumPortaria(proc.numero_portaria || '');
    setDocsComTexto((proc.documentos_solicitados || []).map(d => d.nome).join('\n'));
    setObsMov('');
    setModalMovAberto(true);
  };

  const handleConfirmarMovimentacao = async () => {
    if (!procAlvo) return;
    setSalvandoMov(true);

    const payload: any = {
      id: procAlvo.id,
      novo_status: proximoStatus,
      setor_destino:
        proximoStatus === 'DEVOLVIDO_ORIGEM'
          ? procAlvo.setor_origem
          : CONFIG_STATUS[proximoStatus].setor,
      observacao_movimentacao: obsMov.trim(),
    };

    if (proximoStatus === 'AGUARDANDO_REQUERENTE') {
      const linhas = docsComTexto
        .split('\n')
        .map(l => l.trim().replace(/^[-•*0-9.]+\s*/, ''))
        .filter(Boolean);

      const antigos = procAlvo.documentos_solicitados || [];
      const listaDocs: DocSolicitado[] =
        linhas.length > 0
          ? linhas.map((nome, idx) => {
              const achado = antigos.find(d => d.nome.toLowerCase() === nome.toLowerCase());
              return {
                id: achado ? achado.id : `doc-${Date.now()}-${idx}`,
                nome,
                entregue: achado ? achado.entregue : false,
                data_entrega: achado ? achado.data_entrega : undefined,
              };
            })
          : [{ id: `doc-${Date.now()}-0`, nome: 'Complementação de instrução documental', entregue: false }];

      payload.data_envio_comunicacao = dataAcao;
      payload.prazo_dias = prazoCom;
      payload.qtd_prorrogacoes = qtdProrrogacoesModal;
      payload.data_limite_comunicacao = calcularDataLimite(dataAcao, prazoCom);
      payload.documentos_solicitados = listaDocs;
    } else if (proximoStatus === 'AGUARDANDO_ASSINATURA_GAB') {
      payload.data_envio_gabinete = dataAcao;
    } else if (proximoStatus === 'RETORNADO_GABINETE') {
      payload.data_retorno_gabinete = dataAcao;
    } else if (proximoStatus === 'AGUARDANDO_PUBLICACAO_DOM') {
      payload.data_envio_dom = dataAcao;
      if (numPortaria.trim()) payload.numero_portaria = numPortaria.trim();
    } else if (proximoStatus === 'DEVOLVIDO_ORIGEM') {
      if (procAlvo.status_fluxo === 'AGUARDANDO_PUBLICACAO_DOM') {
        payload.data_publicacao_dom = dataAcao;
      }
      payload.data_devolucao_origem = dataAcao;
      if (numPortaria.trim()) payload.numero_portaria = numPortaria.trim();
    }

    try {
      const res = await fetch('/api/tramitacao', {
        method: 'PATCH',
        headers: getHeaders(),
        body: JSON.stringify(payload),
      });
      if (!verificarSessao(res)) return;
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      setModalMovAberto(false);
      carregarProcessos();
    } catch (err: any) {
      alert('Erro ao movimentar processo: ' + err.message);
    } finally {
      setSalvandoMov(false);
    }
  };

  // Marca/desmarca entrega de documento solicitado direto no card
  const handleToggleDocumento = async (proc: ProcessoAstec, docId: string) => {
    const hojeStr = new Date().toISOString().split('T')[0];
    const atualizados = (proc.documentos_solicitados || []).map(d => {
      if (d.id !== docId) return d;
      const novoStatus = !d.entregue;
      return {
        ...d,
        entregue: novoStatus,
        data_entrega: novoStatus ? hojeStr : undefined,
      };
    });

    setProcessos(prev =>
      prev.map(p => (p.id === proc.id ? { ...p, documentos_solicitados: atualizados } : p))
    );

    try {
      const res = await fetch('/api/tramitacao', {
        method: 'PATCH',
        headers: getHeaders(),
        body: JSON.stringify({
          id: proc.id,
          documentos_solicitados: atualizados,
        }),
      });
      verificarSessao(res);
    } catch (e) {
      console.error(e);
      carregarProcessos();
    }
  };

  const handleExcluir = async (id: string) => {
    if (!confirm('Deseja excluir este registro de tramitação?')) return;
    try {
      const res = await fetch(`/api/tramitacao?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: getHeaders(),
      });
      if (!verificarSessao(res)) return;
      carregarProcessos();
    } catch (e) {
      console.error(e);
    }
  };

  // Cálculo de tempo consolidado por setor a partir do histórico
  const calcularTempoPorSetor = (proc: ProcessoAstec) => {
    let diasAstec = 0;
    let diasRequerente = 0;
    let diasGabinete = 0;
    let diasDom = 0;

    (proc.historico || []).forEach(h => {
      if (['EM_ANALISE_ASTEC', 'RETORNO_ANALISE', 'RETORNADO_GABINETE'].includes(h.status_anterior || '')) {
        diasAstec += h.dias_no_status_anterior || 0;
      } else if (h.status_anterior === 'AGUARDANDO_REQUERENTE') {
        diasRequerente += h.dias_no_status_anterior || 0;
      } else if (h.status_anterior === 'AGUARDANDO_ASSINATURA_GAB') {
        diasGabinete += h.dias_no_status_anterior || 0;
      } else if (h.status_anterior === 'AGUARDANDO_PUBLICACAO_DOM') {
        diasDom += h.dias_no_status_anterior || 0;
      }
    });

    const atual = proc.dias_na_etapa_atual || 0;
    if (['EM_ANALISE_ASTEC', 'RETORNO_ANALISE', 'RETORNADO_GABINETE'].includes(proc.status_fluxo)) diasAstec += atual;
    if (proc.status_fluxo === 'AGUARDANDO_REQUERENTE') diasRequerente += atual;
    if (proc.status_fluxo === 'AGUARDANDO_ASSINATURA_GAB') diasGabinete += atual;
    if (proc.status_fluxo === 'AGUARDANDO_PUBLICACAO_DOM') diasDom += atual;

    return { diasAstec, diasRequerente, diasGabinete, diasDom };
  };

  // Gerador unificado dos 7 cenários de despacho/comunicação
  const gerarTextoPorCenario = (proc: ProcessoAstec, cenario: CenarioDespachoUnificado): string => {
    const pendentes = (proc.documentos_solicitados || [])
      .filter(d => !d.entregue)
      .map((d, i) => `  ${i + 1}. ${d.nome}`)
      .join('\n');
    const dataLimiteFmt = proc.data_limite_comunicacao
      ? proc.data_limite_comunicacao.split('-').reverse().join('/')
      : '___/___/2026';
    const dataHojeFmt = new Date().toLocaleDateString('pt-BR');
    const assuntoStr = obterDescricaoAssunto(proc.tipo_assunto);
    const prorrogacoes = proc.qtd_prorrogacoes || 0;

    switch (cenario) {
      case 'NOTIF_INICIAL':
        return `NOTIFICAÇÃO ADMINISTRATIVA - SIS-SEDUR / ASTEC
Processo nº: ${proc.numero_processo}
Interessado: ${proc.interessado}
Assunto: ${assuntoStr}
Setor: ${proc.setor_origem}

Prezado(a) Requerente,

Para fins de instrução técnica do pleito de ${assuntoStr}, solicitamos a juntada aos autos, no prazo de ${proc.prazo_dias || 30} dias (até ${dataLimiteFmt}), dos seguintes documentos e esclarecimentos:

${pendentes || '  1. Regularização de documentos pendentes.'}

Informamos que é admitida a prorrogação de prazo por até 30 dias (e nova extensão de 30 dias, limite máximo), mediante requerimento justificado protocolado antes do vencimento. Esgotado o prazo sem atendimento, os autos serão devolvidos ao setor de origem (${proc.setor_origem}) sugerindo-se o arquivamento.

${proc.tecnico_vinculado}
Assessoria Técnica - ASTEC / SEDUR
Prefeitura Municipal de Camaçari`;

      case 'PRORROG_1':
        return `NOTIFICAÇÃO ADMINISTRATIVA - SIS-SEDUR / ASTEC
DEFERIMENTO DE 1ª PRORROGAÇÃO DE PRAZO
Processo nº: ${proc.numero_processo}
Interessado: ${proc.interessado}
Assunto: ${assuntoStr}

Prezado(a) Requerente,

1. Em atenção ao requerimento protocolado, DEFERE-SE a 1ª (primeira) prorrogação de prazo por mais 30 (trinta) dias para apresentação dos documentos pendentes referentes ao pleito de ${assuntoStr}.

2. O novo prazo fatal para cumprimento integral das exigências encerra-se em ${dataLimiteFmt}.

3. Fica ciente o requerente de que eventual novo pedido de prorrogação dependerá de requerimento formal e tempestivo, ficando adstrito ao limite máximo regulamentar de 2 (duas) prorrogações.

${proc.tecnico_vinculado}
Assessoria Técnica - ASTEC / SEDUR`;

      case 'PRORROG_2':
        return `NOTIFICAÇÃO ADMINISTRATIVA - SIS-SEDUR / ASTEC
DEFERIMENTO DE 2ª E ÚLTIMA PRORROGAÇÃO DE PRAZO (LIMITE MÁXIMO)
Processo nº: ${proc.numero_processo}
Interessado: ${proc.interessado}
Assunto: ${assuntoStr}

Prezado(a) Requerente,

1. Em caráter excepcional, DEFERE-SE a 2ª (segunda) e ÚLTIMA prorrogação de prazo por mais 30 (trinta) dias para o atendimento das pendências do processo em epígrafe.

2. O prazo final e improrrogável encerra-se em ${dataLimiteFmt}.

3. ADVERTE-SE que, esgotado este prazo sem o atendimento cabal das diligências, não haverá concessão de novo prazo adicional, sendo o processo encaminhado ao setor de origem (${proc.setor_origem}) com manifestação formal sugerindo o ARQUIVAMENTO definitivo.

${proc.tecnico_vinculado}
Assessoria Técnica - ASTEC / SEDUR`;

      case 'INDEFERIMENTO_ARQUIVAMENTO':
        return `OFÍCIO / NOTIFICAÇÃO ADMINISTRATIVA - SIS-SEDUR / ASTEC
Processo nº: ${proc.numero_processo}
Interessado: ${proc.interessado}
Assunto: ${assuntoStr}

Assunto: Indeferimento de prorrogação de prazo e ciência de encaminhamento para arquivamento.

Prezado(a) Requerente,

1. Informamos que o pedido de dilação de prazo formulado nos autos foi INDEFERIDO, tendo em vista que já foram concedidas anteriormente ${prorrogacoes > 0 ? prorrogacoes : 2} (duas) prorrogações de 30 dias, restando esgotado o limite legal e regulamentar.

2. Constatada a preclusão temporal e o transcurso do período assinalado sem o saneamento integral das pendências técnicas, comunicamos que os autos serão devolvidos ao setor de origem (${proc.setor_origem}) com parecer técnico sugerindo o ARQUIVAMENTO do processo administrativo.

${proc.tecnico_vinculado}
Assessoria Técnica - ASTEC / SEDUR`;

      case 'DESPACHO_DEVOLUCAO_ARQUIVAMENTO':
        return `DESPACHO / COTA NO PARECER INTERNO

Processo SIS-SEDUR nº: ${proc.numero_processo}
Interessado: ${proc.interessado}
Assunto: ${assuntoStr}
Origem: ASTEC / SEDUR
Destino: ${proc.setor_origem}

1. RELATÓRIO
Trata-se de processo administrativo referente ao ato de ${assuntoStr}. O requerente foi notificado para juntada de documentação indispensável à continuidade da instrução técnica, tendo usufruído das prorrogações de prazo regulamentares (${prorrogacoes > 0 ? prorrogacoes : 2} prorrogações de 30 dias).

2. FUNDAMENTAÇÃO
Decorrido o prazo fatal sem que houvesse a entrega da totalidade dos documentos exigidos, opera-se a preclusão temporal. Não subsiste amparo administrativo para nova dilação de prazo após o esgotamento do limite fixado.

3. CONCLUSÃO E ENCAMINHAMENTO
Ante o exposto:
a) INDEFERE-SE eventual pedido de dilação adicional de prazo;
b) RESTITUEM-SE os autos a esta unidade (${proc.setor_origem}), sugerindo-se o ARQUIVAMENTO definitivo do processo administrativo e a respectiva baixa no sistema SIS-SEDUR.

Camaçari - BA, ${dataHojeFmt}.

${proc.tecnico_vinculado}
Assessoria Técnica - ASTEC / SEDUR`;

      case 'DESPACHO_DEFERIMENTO_CLA':
        return `DESPACHO TÉCNICO CONCLUSIVO — ASTEC / SEDUR

Processo SIS-SEDUR nº: ${proc.numero_processo}
Interessado: ${proc.interessado}
Assunto: ${assuntoStr}
Destino: ${proc.setor_origem}

À ${proc.setor_origem},

1. Após análise técnica e documental realizada por esta Assessoria Técnica (ASTEC), verificou-se a conformidade da instrução processual com os requisitos estabelecidos na Lei Complementar Municipal nº 1.876/2023 e demais normas aplicáveis ao pleito de ${assuntoStr}.

2. Diante do exposto, OPINA-SE pelo DEFERIMENTO do requerimento e restituem-se os presentes autos a essa Coordenação (${proc.setor_origem}) para emissão/finalização do respectivo ato declaratório/autorizativo no sistema SIS-SEDUR.

Camaçari/BA, ${dataHojeFmt}.

${proc.tecnico_vinculado}
Assessoria Técnica — ASTEC / SEDUR`;

      case 'DESPACHO_DEVOLUCAO_POS_DOM': {
        const pubFmt = proc.data_publicacao_dom
          ? proc.data_publicacao_dom.split('-').reverse().join('/')
          : dataHojeFmt;
        const portariaStr = proc.numero_portaria || '___/2026';

        return `DESPACHO DE ENCAMINHAMENTO — ASTEC / SEDUR

Processo SIS-SEDUR nº: ${proc.numero_processo}
Interessado: ${proc.interessado}
Assunto: ${assuntoStr}
Destino: ${proc.setor_origem}

À ${proc.setor_origem},

1. Após análise técnica conclusiva desta Assessoria Técnica (ASTEC) e assinatura do ato autorizativo pelo titular desta Pasta, informamos que a Portaria SEDUR nº ${portariaStr} foi devidamente publicada no Diário Oficial do Município (DOM) em ${pubFmt}.

2. Encaminha-se a cópia da referida publicação juntada aos presentes autos para ciência, registro e prosseguimento dos trâmites administrativos de praxe junto a essa coordenação.

Camaçari/BA, ${dataHojeFmt}.

${proc.tecnico_vinculado}
Assessoria Técnica — ASTEC / SEDUR`;
      }
    }
  };

  const abrirModalDetalhes = (proc: ProcessoAstec) => {
    let cenarioInicial: CenarioDespachoUnificado = 'NOTIF_INICIAL';
    if (proc.status_fluxo === 'DEVOLVIDO_ORIGEM' && !proc.numero_portaria && !proc.data_publicacao_dom) {
      cenarioInicial = 'DESPACHO_DEFERIMENTO_CLA';
    } else if (proc.status_fluxo === 'AGUARDANDO_PUBLICACAO_DOM' || proc.status_fluxo === 'DEVOLVIDO_ORIGEM' || proc.numero_portaria) {
      cenarioInicial = 'DESPACHO_DEVOLUCAO_POS_DOM';
    } else if (proc.data_limite_comunicacao && calcularDiasRestantes(proc.data_limite_comunicacao) < 0) {
      cenarioInicial = 'INDEFERIMENTO_ARQUIVAMENTO';
    } else if ((proc.qtd_prorrogacoes || 0) === 1) {
      cenarioInicial = 'PRORROG_1';
    } else if ((proc.qtd_prorrogacoes || 0) >= 2) {
      cenarioInicial = 'PRORROG_2';
    }

    setProcAlvo(proc);
    setCenarioSelecionado(cenarioInicial);
    setTextoPreview(gerarTextoPorCenario(proc, cenarioInicial));
    setCopiadoDespacho(false);
    setModalDetalhesAberto(true);
  };

  // =========================================================================
  // EXPORTAÇÃO EXCEL (.XLS) UNIFICADA
  // =========================================================================
  const handleExportarExcel = () => {
    if (processos.length === 0) {
      alert('Não há processos cadastrados para exportar.');
      return;
    }

    const dataHoje = new Date().toISOString().split('T')[0];
    let html = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel">
      <head><meta http-equiv="Content-Type" content="text/html; charset=utf-8" /></head>
      <body>
        <h2>SEDUR Camaçari — Relatório Unificado de Fluxo, Tempos por Setor e Prazos (ASTEC)</h2>
        <p>Gerado em: ${new Date().toLocaleString('pt-BR')} | Total de processos: ${processos.length}</p>
        <table border="1" cellpadding="6" cellspacing="0">
          <thead>
            <tr style="background:#0f172a;color:#fff;">
              <th>Processo</th>
              <th>Interessado</th>
              <th>Assunto</th>
              <th>Origem</th>
              <th>Técnico</th>
              <th>Chegada ASTEC</th>
              <th>Etapa Atual</th>
              <th>Dias ASTEC (Líq.)</th>
              <th>Dias Req. (Com. Ext.)</th>
              <th>Dias Gabinete</th>
              <th>Prazo Fatal Com. Ext.</th>
              <th>Portaria</th>
            </tr>
          </thead>
          <tbody>
    `;

    processos.forEach(p => {
      const t = calcularTempoPorSetor(p);
      html += `
        <tr>
          <td>${p.numero_processo}</td>
          <td>${p.interessado}</td>
          <td>${obterDescricaoAssunto(p.tipo_assunto)}</td>
          <td>${p.setor_origem}</td>
          <td>${p.tecnico_vinculado}</td>
          <td>${p.data_chegada_astec.split('-').reverse().join('/')}</td>
          <td>${CONFIG_STATUS[p.status_fluxo]?.label || p.status_fluxo}</td>
          <td>${t.diasAstec}d</td>
          <td>${t.diasRequerente}d</td>
          <td>${t.diasGabinete}d</td>
          <td>${p.data_limite_comunicacao ? p.data_limite_comunicacao.split('-').reverse().join('/') : '-'}</td>
          <td>${p.numero_portaria || '-'}</td>
        </tr>
      `;
    });

    html += `</tbody></table></body></html>`;
    const blob = new Blob([html], { type: 'application/vnd.ms-excel;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `ASTEC_Fluxo_e_Prazos_${dataHoje}.xls`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // =========================================================================
  // EXPORTAÇÃO PDF DE COMUNICAÇÕES EXTERNAS PENDENTES
  // =========================================================================
  const handleExportarPdfComunicacoes = () => {
    const pendentes = processos
      .filter(p => p.status_fluxo === 'AGUARDANDO_REQUERENTE')
      .sort((a, b) => (a.data_limite_comunicacao || '9999').localeCompare(b.data_limite_comunicacao || '9999'));

    if (pendentes.length === 0) {
      alert('Não há processos aguardando resposta de Comunicação Externa no momento.');
      return;
    }

    const win = window.open('', '_blank');
    if (!win) return;

    win.document.write(`
      <!DOCTYPE html>
      <html lang="pt-BR">
      <head>
        <meta charset="utf-8" />
        <title>Relatório de Prazos de Comunicação Externa - ASTEC</title>
        <style>
          @page { size: A4 landscape; margin: 12mm; }
          body { font-family: Arial, sans-serif; font-size: 11px; color: #0f172a; }
          h1 { font-size: 15px; margin-bottom: 4px; }
          table { width: 100%; border-collapse: collapse; margin-top: 10px; }
          th { background: #0f172a; color: #fff; padding: 7px; text-align: left; font-size: 10px; }
          td { border: 1px solid #cbd5e1; padding: 6px 8px; vertical-align: top; }
          .fatal { color: #b91c1c; font-weight: bold; }
        </style>
      </head>
      <body>
        <h1>SEDUR Camaçari — Controle de Comunicação Externa e Prazos Fatais (ASTEC)</h1>
        <div>Emissão: ${new Date().toLocaleString('pt-BR')} | Processos aguardando requerente: <b>${pendentes.length}</b></div>
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>Processo</th>
              <th>Assunto</th>
              <th>Interessado</th>
              <th>Documentos Pendentes</th>
              <th>Envio</th>
              <th>Prazo Fatal</th>
            </tr>
          </thead>
          <tbody>
            ${pendentes.map((p, idx) => {
              const docsPend = (p.documentos_solicitados || [])
                .filter(d => !d.entregue)
                .map((d, i) => `(${String.fromCharCode(97 + i)}) ${d.nome}`)
                .join('<br/>');
              return `
                <tr>
                  <td>#${String(idx + 1).padStart(2, '0')}</td>
                  <td><b>${p.numero_processo}</b></td>
                  <td>${obterDescricaoAssunto(p.tipo_assunto)}</td>
                  <td>${p.interessado}</td>
                  <td>${docsPend || 'Complementação documental'}</td>
                  <td>${p.data_envio_comunicacao ? p.data_envio_comunicacao.split('-').reverse().join('/') : '-'}</td>
                  <td class="fatal">${p.data_limite_comunicacao ? p.data_limite_comunicacao.split('-').reverse().join('/') : '-'}</td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
        <script>window.onload = () => setTimeout(() => window.print(), 300);</script>
      </body>
      </html>
    `);
    win.document.close();
  };

  const listaFiltrada = useMemo(() => {
    return processos.filter(p => {
      const q = busca.toLowerCase();
      const matchBusca =
        p.numero_processo.toLowerCase().includes(q) ||
        p.interessado.toLowerCase().includes(q) ||
        p.tecnico_vinculado.toLowerCase().includes(q) ||
        obterDescricaoAssunto(p.tipo_assunto).toLowerCase().includes(q);
      if (!matchBusca) return false;

      if (filtroEtapa === 'ATIVOS') return p.status_fluxo !== 'DEVOLVIDO_ORIGEM';
      if (filtroEtapa === 'COM_CRITICOS') {
        if (p.status_fluxo !== 'AGUARDANDO_REQUERENTE' || !p.data_limite_comunicacao) return false;
        return calcularDiasRestantes(p.data_limite_comunicacao) <= 7;
      }
      if (filtroEtapa === 'TODOS') return true;
      return p.status_fluxo === filtroEtapa;
    });
  }, [processos, busca, filtroEtapa]);

  const totalComExterna = processos.filter(p => p.status_fluxo === 'AGUARDANDO_REQUERENTE').length;
  const totalComCriticos = processos.filter(p => {
    if (p.status_fluxo !== 'AGUARDANDO_REQUERENTE' || !p.data_limite_comunicacao) return false;
    return calcularDiasRestantes(p.data_limite_comunicacao) <= 7;
  }).length;

  return (
    <div className="space-y-6">
      {/* Cabeçalho Unificado */}
      <div className="border-b border-slate-200 pb-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
            <ArrowRightLeft className="w-6 h-6 text-emerald-600" />
            Gestão Unificada de Fluxo, Setores e Comunicação Externa (ASTEC)
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Controle ponta a ponta: Chegada CLA → Análise ASTEC → Comunicação Externa → Devolução CLA ou Gabinete (SEC) / DOM.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportarPdfComunicacoes}
            className="px-3 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-sm transition"
          >
            <Printer className="w-4 h-4 text-blue-400" />
            PDF Prazos Com. Externa
          </button>

          <button
            type="button"
            onClick={handleExportarExcel}
            className="px-3 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-sm transition"
          >
            <FileSpreadsheet className="w-4 h-4" />
            Relatório Excel (.xls)
          </button>

          <button
            type="button"
            onClick={() => setModalNovoAberto(true)}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm transition"
          >
            <Plus className="w-4 h-4" />
            Registrar Chegada de Processo
          </button>
        </div>
      </div>

      {/* KPIs por Etapa e Alertas de Prazo */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 text-xs">
        {[
          { id: 'EM_ANALISE_ASTEC', label: 'Análise ASTEC', count: processos.filter(p => p.status_fluxo === 'EM_ANALISE_ASTEC' || p.status_fluxo === 'RETORNO_ANALISE').length, cor: 'border-blue-300 bg-blue-50/50 text-blue-900' },
          { id: 'AGUARDANDO_REQUERENTE', label: 'Com. Externa', count: totalComExterna, cor: 'border-amber-300 bg-amber-50/50 text-amber-900' },
          { id: 'COM_CRITICOS', label: 'Prazos ≤ 7d / Venc.', count: totalComCriticos, cor: 'border-rose-300 bg-rose-50/60 text-rose-900' },
          { id: 'AGUARDANDO_ASSINATURA_GAB', label: 'No Gabinete (SEC)', count: processos.filter(p => p.status_fluxo === 'AGUARDANDO_ASSINATURA_GAB').length, cor: 'border-purple-300 bg-purple-50/50 text-purple-900' },
          { id: 'RETORNADO_GABINETE', label: 'Enviar p/ DOM', count: processos.filter(p => p.status_fluxo === 'RETORNADO_GABINETE').length, cor: 'border-cyan-300 bg-cyan-50/50 text-cyan-900' },
          { id: 'AGUARDANDO_PUBLICACAO_DOM', label: 'Aguardando DOM', count: processos.filter(p => p.status_fluxo === 'AGUARDANDO_PUBLICACAO_DOM').length, cor: 'border-orange-300 bg-orange-50/50 text-orange-900' },
          { id: 'DEVOLVIDO_ORIGEM', label: 'Devolvidos', count: processos.filter(p => p.status_fluxo === 'DEVOLVIDO_ORIGEM').length, cor: 'border-emerald-300 bg-emerald-50/50 text-emerald-900' },
        ].map(kpi => (
          <div
            key={kpi.id}
            onClick={() => setFiltroEtapa(filtroEtapa === kpi.id ? 'ATIVOS' : kpi.id)}
            className={`p-3 rounded-xl border cursor-pointer transition ${
              filtroEtapa === kpi.id ? 'ring-2 ring-slate-900 bg-white shadow-sm' : kpi.cor
            }`}
          >
            <div className="font-semibold text-[11px] truncate">{kpi.label}</div>
            <div className="text-xl font-black mt-1">{kpi.count}</div>
          </div>
        ))}
      </div>

      {/* Filtro e Busca */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
          <input
            type="text"
            placeholder="Buscar por processo, interessado, assunto ou técnico..."
            value={busca}
            onChange={e => setBusca(e.target.value)}
            className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-xl text-xs bg-white"
          />
        </div>
        <select
          value={filtroEtapa}
          onChange={e => setFiltroEtapa(e.target.value)}
          className="px-3 py-2 border border-slate-300 rounded-xl text-xs bg-white font-semibold"
        >
          <option value="ATIVOS">Todos em Andamento ({processos.filter(p => p.status_fluxo !== 'DEVOLVIDO_ORIGEM').length})</option>
          <option value="EM_ANALISE_ASTEC">1. Em Análise na ASTEC</option>
          <option value="AGUARDANDO_REQUERENTE">2. Comunicação Externa (Aguardando Req.)</option>
          <option value="COM_CRITICOS">⚠️ Comunicações Críticas ou Vencidas ({totalComCriticos})</option>
          <option value="RETORNO_ANALISE">3. Retorno de Diligência p/ Conferência</option>
          <option value="AGUARDANDO_ASSINATURA_GAB">4. No Gabinete (Assinatura SEC)</option>
          <option value="RETORNADO_GABINETE">5. Retornado do Gabinete (Assinado)</option>
          <option value="AGUARDANDO_PUBLICACAO_DOM">6. Aguardando Publicação no DOM</option>
          <option value="DEVOLVIDO_ORIGEM">7. Concluídos e Devolvidos à Origem</option>
          <option value="TODOS">Histórico Geral ({processos.length})</option>
        </select>
      </div>

      {/* Lista de Processos */}
      {carregando ? (
        <div className="py-12 text-center text-slate-500 text-xs flex flex-col items-center gap-2">
          <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
          Carregando processos da ASTEC...
        </div>
      ) : listaFiltrada.length === 0 ? (
        <div className="py-12 text-center bg-slate-50 rounded-2xl border border-slate-200 text-xs text-slate-500">
          Nenhum processo localizado para o filtro selecionado.
        </div>
      ) : (
        <div className="space-y-4">
          {listaFiltrada.map(proc => {
            const cfg = CONFIG_STATUS[proc.status_fluxo];
            const estiloAssunto = obterEstiloAssunto(proc.tipo_assunto);
            const tempos = calcularTempoPorSetor(proc);
            const diasComRestantes = proc.data_limite_comunicacao ? calcularDiasRestantes(proc.data_limite_comunicacao) : null;
            const docs = proc.documentos_solicitados || [];
            const docsEntregues = docs.filter(d => d.entregue).length;
            const todosDocsEntregues = docs.length > 0 && docsEntregues === docs.length;

            return (
              <div key={proc.id} className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
                {/* Cabeçalho do Card */}
                <div className="bg-slate-50 px-5 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-bold text-sm text-slate-900">{proc.numero_processo}</span>
                    <span className={`text-[11px] px-2.5 py-0.5 rounded-full font-bold border flex items-center gap-1 ${estiloAssunto.bg} ${estiloAssunto.text} ${estiloAssunto.border}`}>
                      <Tag className="w-3 h-3" />
                      {obterDescricaoAssunto(proc.tipo_assunto)}
                    </span>
                    <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-white border border-slate-300 font-semibold text-slate-700">
                      Origem: {proc.setor_origem}
                    </span>
                    <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-slate-200/70 text-slate-800 font-medium flex items-center gap-1">
                      <UserCheck className="w-3 h-3" /> {proc.tecnico_vinculado}
                    </span>
                    {(proc.qtd_prorrogacoes || 0) > 0 && (
                      <span className="text-[11px] px-2 py-0.5 rounded-full font-bold bg-purple-100 text-purple-800">
                        {proc.qtd_prorrogacoes}ª Prorrogação
                      </span>
                    )}
                  </div>

                  <span className={`px-3 py-1 rounded-lg border text-xs font-bold ${cfg.cor}`}>
                    {cfg.label}
                  </span>
                </div>

                {/* Corpo do Card */}
                <div className="p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                      <Building2 className="w-4 h-4 text-slate-400" />
                      {proc.interessado}
                    </div>
                    <div className="text-xs text-slate-500 font-mono">
                      Chegada ASTEC: <strong>{proc.data_chegada_astec.split('-').reverse().join('/')}</strong> • Tempo Total: <strong>{proc.dias_totais_tramitacao}d</strong>
                    </div>
                  </div>

                  {/* Painel de Tempo por Setor */}
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs bg-slate-50 p-3 rounded-xl border border-slate-200 font-mono">
                    <div>
                      <span className="text-[10px] text-slate-500 block">NA ETAPA ATUAL</span>
                      <span className="font-black text-slate-900 text-sm">{proc.dias_na_etapa_atual} dias</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-blue-700 block">TEMPO ASTEC (LÍQ.)</span>
                      <span className="font-bold text-blue-900">{tempos.diasAstec} dias</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-amber-700 block">COM. EXTERNA (REQ.)</span>
                      <span className="font-bold text-amber-900">{tempos.diasRequerente} dias</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-purple-700 block">NO GABINETE (SEC)</span>
                      <span className="font-bold text-purple-900">{tempos.diasGabinete} dias</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-orange-700 block">AGUARDANDO DOM</span>
                      <span className="font-bold text-orange-900">{tempos.diasDom} dias</span>
                    </div>
                  </div>

                  {/* Bloco Integrado de Comunicação Externa & Checklist Documental */}
                  {proc.status_fluxo === 'AGUARDANDO_REQUERENTE' && (
                    <div className="space-y-3">
                      {proc.data_limite_comunicacao && (
                        <div className={`p-3 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${
                          todosDocsEntregues
                            ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                            : (diasComRestantes ?? 0) < 0
                            ? 'bg-rose-50 border-rose-300 text-rose-950'
                            : (diasComRestantes ?? 0) <= 7
                            ? 'bg-amber-100 border-amber-400 text-amber-950'
                            : 'bg-amber-50/70 border-amber-300 text-amber-950'
                        }`}>
                          <div className="flex items-center gap-2">
                            <Clock className="w-4 h-4 flex-shrink-0" />
                            <span>
                              Comunicação enviada em <b>{proc.data_envio_comunicacao?.split('-').reverse().join('/')}</b> (Prazo: {proc.prazo_dias}d) • 
                              Prazo Fatal: <b>{proc.data_limite_comunicacao.split('-').reverse().join('/')}</b>
                            </span>
                          </div>
                          <span className="font-bold">
                            {todosDocsEntregues
                              ? `✓ Todos os ${docs.length} documentos entregues!`
                              : (diasComRestantes ?? 0) < 0
                              ? `Vencido há ${Math.abs(diasComRestantes!)} dias!`
                              : `Faltam ${diasComRestantes} dias`}
                          </span>
                        </div>
                      )}

                      {docs.length > 0 && (
                        <div className="space-y-1.5">
                          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                            Documentos Solicitados ({docsEntregues}/{docs.length} entregues — clique para marcar):
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {docs.map(doc => (
                              <div
                                key={doc.id}
                                onClick={() => handleToggleDocumento(proc, doc.id)}
                                className={`p-2 rounded-lg border text-xs flex items-start gap-2 cursor-pointer transition select-none ${
                                  doc.entregue
                                    ? 'bg-emerald-50 border-emerald-300 text-emerald-950 font-medium'
                                    : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                                }`}
                              >
                                <span className="mt-0.5 text-emerald-600">
                                  {doc.entregue ? <CheckSquare className="w-4 h-4" /> : <Square className="w-4 h-4 text-slate-400" />}
                                </span>
                                <div className="flex-1 leading-tight">
                                  <span>{doc.nome}</span>
                                  {doc.entregue && doc.data_entrega && (
                                    <span className="block text-[10px] text-emerald-700 mt-0.5">
                                      Juntado em: {doc.data_entrega.split('-').reverse().join('/')}
                                    </span>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Dados de Portaria / DOM quando houver */}
                  {proc.numero_portaria && (
                    <div className="text-xs bg-cyan-50/70 border border-cyan-200 px-3 py-2 rounded-lg text-cyan-950 flex flex-wrap gap-4">
                      <span><strong>Portaria SEDUR nº:</strong> {proc.numero_portaria}</span>
                      {proc.data_envio_dom && <span><strong>Enviado p/ DOM:</strong> {proc.data_envio_dom.split('-').reverse().join('/')}</span>}
                      {proc.data_publicacao_dom && <span><strong>Publicado no DOM:</strong> {proc.data_publicacao_dom.split('-').reverse().join('/')}</span>}
                    </div>
                  )}

                  {/* Observações quando houver */}
                  {proc.observacoes && (
                    <div className="text-[11px] text-slate-600 bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-200/80">
                      <strong>Obs.:</strong> {proc.observacoes}
                    </div>
                  )}

                  {/* Barra de Ações do Fluxo */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
                    <div className="flex flex-wrap items-center gap-2">
                      {(proc.status_fluxo === 'EM_ANALISE_ASTEC' || proc.status_fluxo === 'RETORNO_ANALISE') && (
                        <>
                          <button
                            type="button"
                            onClick={() => abrirModalMovimentacao(proc, 'AGUARDANDO_REQUERENTE')}
                            className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5"
                          >
                            <SendHorizontal className="w-3.5 h-3.5" />
                            Abrir Comunicação Externa
                          </button>

                          <button
                            type="button"
                            onClick={() => abrirModalMovimentacao(proc, 'DEVOLVIDO_ORIGEM')}
                            className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5"
                            title="Para Dispensa, Inexigibilidade ou análise técnica concluída que retorna direto para finalização na coordenação"
                          >
                            <FolderCheck className="w-3.5 h-3.5" />
                            Deferir e Devolver p/ {proc.setor_origem}
                          </button>

                          <button
                            type="button"
                            onClick={() => abrirModalMovimentacao(proc, 'AGUARDANDO_ASSINATURA_GAB')}
                            className="px-3 py-1.5 bg-purple-700 hover:bg-purple-800 text-white rounded-lg text-xs font-bold flex items-center gap-1.5"
                          >
                            <FileSignature className="w-3.5 h-3.5" />
                            Deferir e Enviar p/ Gabinete (SEC)
                          </button>
                        </>
                      )}

                      {proc.status_fluxo === 'AGUARDANDO_REQUERENTE' && (
                        <>
                          <button
                            type="button"
                            onClick={() => abrirModalMovimentacao(proc, 'RETORNO_ANALISE')}
                            className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Concluir Diligência (Voltar p/ Análise)
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              abrirModalMovimentacao(proc, 'AGUARDANDO_REQUERENTE');
                              setQtdProrrogacoesModal((proc.qtd_prorrogacoes || 0) + 1);
                            }}
                            className="px-3 py-1.5 bg-amber-100 hover:bg-amber-200 text-amber-950 border border-amber-300 rounded-lg text-xs font-bold"
                          >
                            + Prorrogar / Editar Comunicação
                          </button>
                        </>
                      )}

                      {proc.status_fluxo === 'AGUARDANDO_ASSINATURA_GAB' && (
                        <button
                          type="button"
                          onClick={() => abrirModalMovimentacao(proc, 'RETORNADO_GABINETE')}
                          className="px-3 py-1.5 bg-cyan-700 hover:bg-cyan-800 text-white rounded-lg text-xs font-bold flex items-center gap-1.5"
                        >
                          <ArrowRightLeft className="w-3.5 h-3.5" />
                          Registrar Retorno do Gabinete
                        </button>
                      )}

                      {proc.status_fluxo === 'RETORNADO_GABINETE' && (
                        <button
                          type="button"
                          onClick={() => abrirModalMovimentacao(proc, 'AGUARDANDO_PUBLICACAO_DOM')}
                          className="px-3 py-1.5 bg-orange-600 hover:bg-orange-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5"
                        >
                          <Newspaper className="w-3.5 h-3.5" />
                          Encaminhar p/ Diário Oficial (DOM)
                        </button>
                      )}

                      {proc.status_fluxo === 'AGUARDANDO_PUBLICACAO_DOM' && (
                        <button
                          type="button"
                          onClick={() => abrirModalMovimentacao(proc, 'DEVOLVIDO_ORIGEM')}
                          className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5"
                        >
                          <FolderCheck className="w-3.5 h-3.5" />
                          Registrar Publicação e Devolver à {proc.setor_origem}
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => abrirModalDetalhes(proc)}
                        className="px-3 py-1.5 bg-slate-900 hover:bg-purple-900 text-white rounded-lg text-xs font-bold flex items-center gap-1.5"
                      >
                        <Eye className="w-3.5 h-3.5 text-purple-300" />
                        Despachos & Histórico
                      </button>

                      <button
                        type="button"
                        onClick={() => abrirModalEdicao(proc)}
                        className="p-1.5 text-slate-600 hover:text-blue-700 hover:bg-blue-50 rounded-lg transition"
                        title="Editar Dados do Processo"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleExcluir(proc.id)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition"
                        title="Excluir"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* MODAL: REGISTRAR CHEGADA DE PROCESSO NA ASTEC */}
      {modalNovoAberto && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <h3 className="font-bold text-slate-900 text-sm">Registrar Entrada de Processo na ASTEC</h3>
              <button type="button" onClick={() => setModalNovoAberto(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Nº do Processo SIS-SEDUR *</label>
                  <input
                    type="text"
                    placeholder="Ex: 02903.22.09.828.2025"
                    value={numProcesso}
                    onChange={e => setNumProcesso(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Data de Chegada na ASTEC *</label>
                  <input
                    type="date"
                    value={dataChegada}
                    onChange={e => setDataChegada(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">Requerente / Interessado *</label>
                  <input
                    type="text"
                    placeholder="Razão Social ou Nome"
                    value={interessado}
                    onChange={e => setInteressado(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Tipo de Assunto Ambiental *</label>
                  <select
                    value={tipoAssunto}
                    onChange={e => setTipoAssunto(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    {TIPOS_ASSUNTOS_AMBIENTAIS.map(t => (
                      <option key={t.id} value={t.id}>[{t.sigla}] {t.nome}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Setor de Origem *</label>
                  <select
                    value={setorOrigem}
                    onChange={e => setSetorOrigem(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="CLA">CLA (Análise Inicial)</option>
                    <option value="GABINETE">Gabinete (Retorno após Assinatura SEC)</option>
                    <option value="CLU">CLU (Licenciamento Urbanístico)</option>
                    <option value="DIRAM">DIRAM (Diretoria de Meio Ambiente)</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">Técnico Vinculado *</label>
                  <input
                    type="text"
                    value={tecnico}
                    onChange={e => setTecnico(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">Observações Iniciais</label>
                  <input
                    type="text"
                    placeholder="Ex: Processo digital, prioridade, etc."
                    value={obsInicial}
                    onChange={e => setObsInicial(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
            </div>

            <div className="p-4 border-t border-slate-100 bg-slate-50 flex justify-end gap-2">
              <button type="button" onClick={() => setModalNovoAberto(false)} className="px-4 py-2 border border-slate-300 rounded-lg text-xs font-semibold">
                Cancelar
              </button>
              <button type="button" onClick={handleCadastrarChegada} className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold">
                Salvar Entrada
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: EDITAR DADOS DO PROCESSO */}
      {modalEditarAberto && procEditando && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full shadow-2xl border border-slate-200 overflow-hidden max-h-[90vh] flex flex-col">
            <div className="p-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2">
                <Pencil className="w-4 h-4 text-blue-600" />
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">Editar Dados do Processo</h3>
                  <p className="text-[11px] text-slate-500 font-mono">{procEditando.numero_processo}</p>
                </div>
              </div>
              <button type="button" onClick={() => setModalEditarAberto(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs overflow-y-auto flex-1">
              {/* Dados Básicos */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Nº do Processo SIS-SEDUR *</label>
                  <input
                    type="text"
                    value={editNumProcesso}
                    onChange={e => setEditNumProcesso(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Data de Chegada na ASTEC *</label>
                  <input
                    type="date"
                    value={editDataChegada}
                    onChange={e => setEditDataChegada(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">Requerente / Interessado *</label>
                  <input
                    type="text"
                    value={editInteressado}
                    onChange={e => setEditInteressado(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Tipo de Assunto Ambiental *</label>
                  <select
                    value={editTipoAssunto}
                    onChange={e => setEditTipoAssunto(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    {TIPOS_ASSUNTOS_AMBIENTAIS.map(t => (
                      <option key={t.id} value={t.id}>[{t.sigla}] {t.nome}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Setor de Origem *</label>
                  <select
                    value={editSetorOrigem}
                    onChange={e => setEditSetorOrigem(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="CLA">CLA - Coord. Licenciamento Ambiental</option>
                    <option value="DIRAM">DIRAM - Diretoria de Meio Ambiente</option>
                    <option value="CLU">CLU - Coord. Licenciamento Urbanístico</option>
                    <option value="GABINETE">Gabinete SEDUR</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">Técnico Vinculado *</label>
                  <input
                    type="text"
                    value={editTecnico}
                    onChange={e => setEditTecnico(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              {/* Bloco Comunicação Externa */}
              <div className="p-3.5 bg-amber-50/60 border border-amber-200 rounded-xl space-y-3">
                <div className="font-bold text-amber-950 uppercase tracking-wider text-[11px]">
                  Dados de Comunicação Externa (Opcional)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Data de Envio</label>
                    <input
                      type="date"
                      value={editDataEnvioCom}
                      onChange={e => setEditDataEnvioCom(e.target.value)}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Prazo (dias)</label>
                    <select
                      value={editPrazoDias}
                      onChange={e => setEditPrazoDias(Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                    >
                      <option value={15}>15 dias</option>
                      <option value={20}>20 dias</option>
                      <option value={30}>30 dias</option>
                      <option value={60}>60 dias</option>
                      <option value={90}>90 dias</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Prorrogações</label>
                    <select
                      value={editQtdProrrogacoes}
                      onChange={e => setEditQtdProrrogacoes(Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                    >
                      <option value={0}>0 - Inicial</option>
                      <option value={1}>1 - 1ª Prorrogação</option>
                      <option value={2}>2 - 2ª Prorrogação</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Documentos Solicitados (1 por linha)</label>
                  <textarea
                    rows={3}
                    value={editDocsTexto}
                    onChange={e => setEditDocsTexto(e.target.value)}
                    placeholder="Um documento por linha..."
                    className="w-full p-2 border border-slate-300 rounded-lg font-mono bg-white"
                  />
                </div>
              </div>

              {/* Bloco Portaria / Gabinete / DOM */}
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                <div className="font-bold text-slate-800 uppercase tracking-wider text-[11px]">
                  Dados de Portaria, Gabinete e Publicação no DOM (Opcional)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Nº Portaria SEDUR</label>
                    <input
                      type="text"
                      placeholder="Ex: 226/2026"
                      value={editNumPortaria}
                      onChange={e => setEditNumPortaria(e.target.value)}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Envio ao Gabinete</label>
                    <input
                      type="date"
                      value={editDataEnvioGab}
                      onChange={e => setEditDataEnvioGab(e.target.value)}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Retorno Gabinete</label>
                    <input
                      type="date"
                      value={editDataRetornoGab}
                      onChange={e => setEditDataRetornoGab(e.target.value)}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Envio ao DOM</label>
                    <input
                      type="date"
                      value={editDataEnvioDom}
                      onChange={e => setEditDataEnvioDom(e.target.value)}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Publicação no DOM</label>
                    <input
                      type="date"
                      value={editDataPublicacaoDom}
                      onChange={e => setEditDataPublicacaoDom(e.target.value)}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Observações</label>
                <input
                  type="text"
                  value={editObservacoes}
                  onChange={e => setEditObservacoes(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div className="p-4 border-t border-slate-100 bg-slate-50 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalEditarAberto(false)}
                className="px-4 py-2 border border-slate-300 rounded-lg text-xs font-semibold"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={salvandoEdicao}
                onClick={handleSalvarEdicao}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5"
              >
                {salvandoEdicao && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Salvar Alterações
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: MOVIMENTAR ETAPA / ABRIR COMUNICAÇÃO EXTERNA */}
      {modalMovAberto && procAlvo && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div>
                <h3 className="font-bold text-slate-900 text-sm">Movimentar Processo no Fluxo</h3>
                <p className="text-[11px] text-slate-500 font-mono">{procAlvo.numero_processo}</p>
              </div>
              <button type="button" onClick={() => setModalMovAberto(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-3 text-xs max-h-[75vh] overflow-y-auto">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Nova Etapa / Destino</label>
                <select
                  value={proximoStatus}
                  onChange={e => setProximoStatus(e.target.value as StatusFluxoAstec)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-bold"
                >
                  {Object.entries(CONFIG_STATUS).map(([key, val]) => (
                    <option key={key} value={key}>{val.label}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Data da Movimentação / Envio</label>
                <input
                  type="date"
                  value={dataAcao}
                  onChange={e => setDataAcao(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>

              {proximoStatus === 'AGUARDANDO_REQUERENTE' && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Prazo Concedido</label>
                      <select
                        value={prazoCom}
                        onChange={e => setPrazoCom(Number(e.target.value))}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                      >
                        <option value={15}>15 dias</option>
                        <option value={20}>20 dias</option>
                        <option value={30}>30 dias (Padrão)</option>
                        <option value={60}>60 dias</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Prorrogações</label>
                      <select
                        value={qtdProrrogacoesModal}
                        onChange={e => setQtdProrrogacoesModal(Number(e.target.value))}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                      >
                        <option value={0}>0 - Prazo Inicial</option>
                        <option value={1}>1 - 1ª Prorrogação</option>
                        <option value={2}>2 - 2ª Prorrogação (Limite)</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Documentos Solicitados (1 por linha)</label>
                    <textarea
                      rows={4}
                      placeholder="Ex: CND Municipal&#10;Cópia CNH do procurador&#10;Relatório de Cumprimento de Condicionantes"
                      value={docsComTexto}
                      onChange={e => setDocsComTexto(e.target.value)}
                      className="w-full p-2.5 border border-slate-300 rounded-lg font-mono"
                    />
                  </div>
                </>
              )}

              {(proximoStatus === 'AGUARDANDO_PUBLICACAO_DOM' ||
                (proximoStatus === 'DEVOLVIDO_ORIGEM' && procAlvo.status_fluxo === 'AGUARDANDO_PUBLICACAO_DOM')) && (
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Número da Portaria SEDUR</label>
                  <input
                    type="text"
                    placeholder="Ex: 226/2026"
                    value={numPortaria}
                    onChange={e => setNumPortaria(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
              )}

              <div>
                <label className="block font-bold text-slate-700 mb-1">Nota / Despacho da Movimentação</label>
                <input
                  type="text"
                  placeholder="Ex: Aberta notificação no SIS-SEDUR / Deferido e devolvido à CLA"
                  value={obsMov}
                  onChange={e => setObsMov(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div className="p-4 border-t border-slate-100 bg-slate-50 flex justify-end gap-2">
              <button type="button" onClick={() => setModalMovAberto(false)} className="px-4 py-2 border border-slate-300 rounded-lg text-xs font-semibold">
                Cancelar
              </button>
              <button
                type="button"
                disabled={salvandoMov}
                onClick={handleConfirmarMovimentacao}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5"
              >
                {salvandoMov && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Confirmar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL UNIFICADO: DESPACHOS E LINHA DO TEMPO POR SETOR */}
      {modalDetalhesAberto && procAlvo && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-3xl w-full shadow-2xl border border-slate-200 overflow-hidden max-h-[90vh] flex flex-col">
            <div className="p-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div>
                <h3 className="font-bold text-slate-900 text-sm">Despachos, Comunicações e Histórico de Setores</h3>
                <p className="text-[11px] text-slate-500 font-mono">{procAlvo.numero_processo} — {procAlvo.interessado}</p>
              </div>
              <button type="button" onClick={() => setModalDetalhesAberto(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-5 overflow-y-auto flex-1 text-xs">
              {/* Seletor de Modelos de Despacho / Comunicação */}
              <div className="space-y-2">
                <label className="font-bold text-slate-800 uppercase tracking-wider text-[11px] block">
                  1. Gerador de Despachos / Notificações SIS-SEDUR:
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {[
                    { id: 'NOTIF_INICIAL', label: '1. Notificação Inicial' },
                    { id: 'PRORROG_1', label: '2. 1ª Prorrogação (+30d)' },
                    { id: 'PRORROG_2', label: '3. 2ª Prorrogação (Limite)' },
                    { id: 'INDEFERIMENTO_ARQUIVAMENTO', label: '4. Indeferir Prazo (Aviso)' },
                    { id: 'DESPACHO_DEVOLUCAO_ARQUIVAMENTO', label: '5. Cota Arquivamento' },
                    { id: 'DESPACHO_DEFERIMENTO_CLA', label: '6. Deferimento p/ CLA/DIRAM' },
                    { id: 'DESPACHO_DEVOLUCAO_POS_DOM', label: '7. Devolução Pós-DOM' },
                  ].map(m => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        const c = m.id as CenarioDespachoUnificado;
                        setCenarioSelecionado(c);
                        setTextoPreview(gerarTextoPorCenario(procAlvo, c));
                        setCopiadoDespacho(false);
                      }}
                      className={`p-2 rounded-xl border text-left font-bold transition ${
                        cenarioSelecionado === m.id
                          ? 'border-purple-600 bg-purple-50 text-purple-950 ring-2 ring-purple-500'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(textoPreview);
                      setCopiadoDespacho(true);
                      setTimeout(() => setCopiadoDespacho(false), 2500);
                    }}
                    className="px-3.5 py-1.5 bg-purple-700 hover:bg-purple-800 text-white rounded-lg text-xs font-bold flex items-center gap-1.5"
                  >
                    {copiadoDespacho ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiadoDespacho ? 'Texto Copiado!' : 'Copiar Texto do Despacho'}
                  </button>
                </div>

                <textarea
                  rows={9}
                  value={textoPreview}
                  onChange={e => setTextoPreview(e.target.value)}
                  className="w-full p-3 bg-slate-50 border border-slate-300 rounded-xl font-mono text-[11px] text-slate-800 leading-relaxed"
                />
              </div>

              {/* Linha do tempo por setor */}
              <div className="space-y-2 pt-3 border-t border-slate-200">
                <h4 className="font-bold text-slate-800 uppercase tracking-wider text-[11px]">
                  2. Linha do Tempo e Tempo de Permanência por Setor:
                </h4>
                <div className="border-l-2 border-blue-600 pl-4 space-y-3 ml-2">
                  {(procAlvo.historico || []).map((h, i) => (
                    <div key={h.id || i} className="relative">
                      <div className="w-2.5 h-2.5 rounded-full bg-blue-600 -left-[21px] top-1 absolute" />
                      <div className="font-bold text-slate-900">
                        {CONFIG_STATUS[h.status_novo]?.label || h.status_novo}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {new Date(h.data_movimentacao).toLocaleDateString('pt-BR')} • Setor: <b>{h.setor_destino}</b> • Por: {h.usuario_responsavel}
                        {h.dias_no_status_anterior > 0 && ` • Permaneceu ${h.dias_no_status_anterior}d na etapa anterior`}
                      </div>
                      {h.observacao && <div className="text-slate-600 italic mt-0.5">"{h.observacao}"</div>}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
