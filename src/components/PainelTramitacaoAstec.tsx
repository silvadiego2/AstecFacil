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
  History,
  X,
  Copy,
  Check,
  AlertTriangle,
  Trash2,
  Loader2,
  FolderCheck
} from 'lucide-react';
import { TIPOS_ASSUNTOS_AMBIENTAIS, obterEstiloAssunto, calcularDataLimite, calcularDiasRestantes } from './PainelComunicacaoExterna';

export type StatusFluxoAstec =
  | 'EM_ANALISE_ASTEC'
  | 'AGUARDANDO_REQUERENTE'
  | 'RETORNO_ANALISE'
  | 'AGUARDANDO_ASSINATURA_GAB'
  | 'RETORNADO_GABINETE'
  | 'AGUARDANDO_PUBLICACAO_DOM'
  | 'DEVOLVIDO_ORIGEM';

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
  documentos_solicitados: { id: string; nome: string; entregue: boolean }[];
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
  AGUARDANDO_REQUERENTE: { label: '2. Aguardando Requerente (Com. Externa)', cor: 'bg-amber-100 text-amber-950 border-amber-300', setor: 'ASTEC (Externo)' },
  RETORNO_ANALISE: { label: '3. Documentos Juntados / Conferência', cor: 'bg-indigo-100 text-indigo-900 border-indigo-300', setor: 'ASTEC' },
  AGUARDANDO_ASSINATURA_GAB: { label: '4. No Gabinete (Assinatura SEC)', cor: 'bg-purple-100 text-purple-900 border-purple-300', setor: 'GABINETE' },
  RETORNADO_GABINETE: { label: '5. Retornado do Gabinete (Assinado)', cor: 'bg-cyan-100 text-cyan-900 border-cyan-300', setor: 'ASTEC' },
  AGUARDANDO_PUBLICACAO_DOM: { label: '6. Aguardando Publicação no DOM', cor: 'bg-orange-100 text-orange-900 border-orange-300', setor: 'ASTEC / DOM' },
  DEVOLVIDO_ORIGEM: { label: '7. Publicado e Devolvido à Origem', cor: 'bg-emerald-100 text-emerald-900 border-emerald-300', setor: 'CONCLUÍDO' },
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

  // Modal Movimentação / Avanço de Etapa
  const [modalMovAberto, setModalMovAberto] = useState(false);
  const [procAlvo, setProcAlvo] = useState<ProcessoAstec | null>(null);
  const [proximoStatus, setProximoStatus] = useState<StatusFluxoAstec>('AGUARDANDO_REQUERENTE');
  const [dataAcao, setDataAcao] = useState(new Date().toISOString().split('T')[0]);
  const [prazoCom, setPrazoCom] = useState(30);
  const [docsComTexto, setDocsComTexto] = useState('');
  const [numPortaria, setNumPortaria] = useState('');
  const [obsMov, setObsMov] = useState('');
  const [salvandoMov, setSalvandoMov] = useState(false);

  // Modal Linha do Tempo & Despacho Final
  const [modalTimelineAberto, setModalTimelineAberto] = useState(false);
  const [copiadoDespacho, setCopiadoDespacho] = useState(false);

  const getHeaders = () => ({
    'Content-Type': 'application/json',
    Authorization: `Bearer ${localStorage.getItem('astec_auth_token') || ''}`,
  });

  const carregarProcessos = async () => {
    setCarregando(true);
    try {
      const res = await fetch('/api/tramitacao', { headers: getHeaders() });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao carregar');
      setProcessos(data);
    } catch (e: any) {
      console.error(e);
    } finally {
      setCarregando(false);
    }
  };

  useEffect(() => {
    carregarProcessos();
  }, []);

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

  const abrirModalMovimentacao = (proc: ProcessoAstec, statusSugerido: StatusFluxoAstec) => {
    setProcAlvo(proc);
    setProximoStatus(statusSugerido);
    setDataAcao(new Date().toISOString().split('T')[0]);
    setPrazoCom(proc.prazo_dias || 30);
    setNumPortaria(proc.numero_portaria || '');
    setDocsComTexto('');
    setObsMov('');
    setModalMovAberto(true);
  };

  const handleConfirmarMovimentacao = async () => {
    if (!procAlvo) return;
    setSalvandoMov(true);

    const payload: any = {
      id: procAlvo.id,
      novo_status: proximoStatus,
      setor_destino: CONFIG_STATUS[proximoStatus].setor,
      observacao_movimentacao: obsMov.trim(),
    };

    if (proximoStatus === 'AGUARDANDO_REQUERENTE') {
      const linhas = docsComTexto
        .split('\n')
        .map(l => l.trim().replace(/^[-•*0-9.]+\s*/, ''))
        .filter(Boolean);
      payload.data_envio_comunicacao = dataAcao;
      payload.prazo_dias = prazoCom;
      payload.data_limite_comunicacao = calcularDataLimite(dataAcao, prazoCom);
      if (linhas.length > 0) {
        payload.documentos_solicitados = linhas.map((nome, idx) => ({
          id: `doc-${Date.now()}-${idx}`,
          nome,
          entregue: false,
        }));
      }
    } else if (proximoStatus === 'AGUARDANDO_ASSINATURA_GAB') {
      payload.data_envio_gabinete = dataAcao;
    } else if (proximoStatus === 'RETORNADO_GABINETE') {
      payload.data_retorno_gabinete = dataAcao;
    } else if (proximoStatus === 'AGUARDANDO_PUBLICACAO_DOM') {
      payload.data_envio_dom = dataAcao;
      if (numPortaria.trim()) payload.numero_portaria = numPortaria.trim();
    } else if (proximoStatus === 'DEVOLVIDO_ORIGEM') {
      payload.data_publicacao_dom = dataAcao;
      payload.data_devolucao_origem = new Date().toISOString().split('T')[0];
      if (numPortaria.trim()) payload.numero_portaria = numPortaria.trim();
    }

    try {
      const res = await fetch('/api/tramitacao', {
        method: 'PATCH',
        headers: getHeaders(),
        body: JSON.stringify(payload),
      });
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

  const handleExcluir = async (id: string) => {
    if (!confirm('Deseja excluir este registro de tramitação?')) return;
    try {
      await fetch(`/api/tramitacao?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: getHeaders(),
      });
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
      if (h.status_anterior === 'EM_ANALISE_ASTEC' || h.status_anterior === 'RETORNO_ANALISE' || h.status_anterior === 'RETORNADO_GABINETE') {
        diasAstec += h.dias_no_status_anterior || 0;
      } else if (h.status_anterior === 'AGUARDANDO_REQUERENTE') {
        diasRequerente += h.dias_no_status_anterior || 0;
      } else if (h.status_anterior === 'AGUARDANDO_ASSINATURA_GAB') {
        diasGabinete += h.dias_no_status_anterior || 0;
      } else if (h.status_anterior === 'AGUARDANDO_PUBLICACAO_DOM') {
        diasDom += h.dias_no_status_anterior || 0;
      }
    });

    // Soma os dias da etapa atual se ainda não concluiu
    const atual = proc.dias_na_etapa_atual || 0;
    if (['EM_ANALISE_ASTEC', 'RETORNO_ANALISE', 'RETORNADO_GABINETE'].includes(proc.status_fluxo)) diasAstec += atual;
    if (proc.status_fluxo === 'AGUARDANDO_REQUERENTE') diasRequerente += atual;
    if (proc.status_fluxo === 'AGUARDANDO_ASSINATURA_GAB') diasGabinete += atual;
    if (proc.status_fluxo === 'AGUARDANDO_PUBLICACAO_DOM') diasDom += atual;

    return { diasAstec, diasRequerente, diasGabinete, diasDom };
  };

  const gerarDespachoDevolucaoPosDom = (proc: ProcessoAstec) => {
    const pubFmt = proc.data_publicacao_dom ? proc.data_publicacao_dom.split('-').reverse().join('/') : new Date().toLocaleDateString('pt-BR');
    const portariaStr = proc.numero_portaria || '___/2026';

    return `DESPACHO DE ENCAMINHAMENTO — ASTEC / SEDUR

Processo SIS-SEDUR nº: ${proc.numero_processo}
Interessado: ${proc.interessado}
Assunto: ${proc.tipo_assunto}
Destino: ${proc.setor_origem}

À ${proc.setor_origem},

1. Após análise técnica conclusiva desta Assessoria Técnica (ASTEC) e assinatura do ato autorizativo pelo titular desta Pasta, informamos que a Portaria SEDUR nº ${portariaStr} foi devidamente publicada no Diário Oficial do Município (DOM) em ${pubFmt}.

2. Encaminha-se a cópia da referida publicação juntada aos presentes autos para ciência, registro e prosseguimento dos trâmites administrativos de praxe junto a essa coordenação.

Camaçari/BA, ${new Date().toLocaleDateString('pt-BR')}.

${proc.tecnico_vinculado}
Assessoria Técnica — ASTEC / SEDUR`;
  };

  const listaFiltrada = useMemo(() => {
    return processos.filter(p => {
      const q = busca.toLowerCase();
      const matchBusca =
        p.numero_processo.toLowerCase().includes(q) ||
        p.interessado.toLowerCase().includes(q) ||
        p.tecnico_vinculado.toLowerCase().includes(q);
      if (!matchBusca) return false;

      if (filtroEtapa === 'ATIVOS') return p.status_fluxo !== 'DEVOLVIDO_ORIGEM';
      if (filtroEtapa === 'TODOS') return true;
      return p.status_fluxo === filtroEtapa;
    });
  }, [processos, busca, filtroEtapa]);

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div className="border-b border-slate-200 pb-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
            <ArrowRightLeft className="w-6 h-6 text-blue-600" />
            Fluxo de Processos e Tempo por Setor (ASTEC)
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Controle completo: Chegada CLA → Análise ASTEC → Comunicação Externa → Gabinete (SEC) → Diário Oficial → Devolução.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setModalNovoAberto(true)}
          className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm transition"
        >
          <Plus className="w-4 h-4" />
          Registrar Chegada de Processo
        </button>
      </div>

      {/* KPIs por Etapa */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
        {[
          { id: 'EM_ANALISE_ASTEC', label: 'Análise ASTEC', count: processos.filter(p => p.status_fluxo === 'EM_ANALISE_ASTEC' || p.status_fluxo === 'RETORNO_ANALISE').length, cor: 'border-blue-300 bg-blue-50/50 text-blue-900' },
          { id: 'AGUARDANDO_REQUERENTE', label: 'Com. Externa', count: processos.filter(p => p.status_fluxo === 'AGUARDANDO_REQUERENTE').length, cor: 'border-amber-300 bg-amber-50/50 text-amber-900' },
          { id: 'AGUARDANDO_ASSINATURA_GAB', label: 'No Gabinete (SEC)', count: processos.filter(p => p.status_fluxo === 'AGUARDANDO_ASSINATURA_GAB').length, cor: 'border-purple-300 bg-purple-50/50 text-purple-900' },
          { id: 'RETORNADO_GABINETE', label: 'Enviar p/ DOM', count: processos.filter(p => p.status_fluxo === 'RETORNADO_GABINETE').length, cor: 'border-cyan-300 bg-cyan-50/50 text-cyan-900' },
          { id: 'AGUARDANDO_PUBLICACAO_DOM', label: 'Aguardando DOM', count: processos.filter(p => p.status_fluxo === 'AGUARDANDO_PUBLICACAO_DOM').length, cor: 'border-orange-300 bg-orange-50/50 text-orange-900' },
          { id: 'DEVOLVIDO_ORIGEM', label: 'Devolvidos (Concluídos)', count: processos.filter(p => p.status_fluxo === 'DEVOLVIDO_ORIGEM').length, cor: 'border-emerald-300 bg-emerald-50/50 text-emerald-900' },
        ].map(kpi => (
          <div
            key={kpi.id}
            onClick={() => setFiltroEtapa(filtroEtapa === kpi.id ? 'ATIVOS' : kpi.id)}
            className={`p-3 rounded-xl border cursor-pointer transition ${
              filtroEtapa === kpi.id ? 'ring-2 ring-slate-900 bg-white' : kpi.cor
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
            placeholder="Buscar por processo, interessado ou técnico vinculado..."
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
          <option value="AGUARDANDO_REQUERENTE">2. Aguardando Requerente (Comunicação)</option>
          <option value="RETORNO_ANALISE">3. Retorno de Diligência p/ Conferência</option>
          <option value="AGUARDANDO_ASSINATURA_GAB">4. No Gabinete (Assinatura SEC)</option>
          <option value="RETORNADO_GABINETE">5. Retornado do Gabinete (Assinado)</option>
          <option value="AGUARDANDO_PUBLICACAO_DOM">6. Aguardando Publicação no DOM</option>
          <option value="DEVOLVIDO_ORIGEM">7. Concluídos e Devolvidos à Origem</option>
          <option value="TODOS">Histórico Geral ({processos.length})</option>
        </select>
      </div>

      {/* Lista de Processos no Fluxo */}
      {carregando ? (
        <div className="py-12 text-center text-slate-500 text-xs flex flex-col items-center gap-2">
          <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
          Carregando tramitação da ASTEC...
        </div>
      ) : listaFiltrada.length === 0 ? (
        <div className="py-12 text-center bg-slate-50 rounded-2xl border border-slate-200 text-xs text-slate-500">
          Nenhum processo nesta etapa do fluxo.
        </div>
      ) : (
        <div className="space-y-4">
          {listaFiltrada.map(proc => {
            const cfg = CONFIG_STATUS[proc.status_fluxo];
            const estiloAssunto = obterEstiloAssunto(proc.tipo_assunto);
            const tempos = calcularTempoPorSetor(proc);
            const diasComRestantes = proc.data_limite_comunicacao ? calcularDiasRestantes(proc.data_limite_comunicacao) : null;

            return (
              <div key={proc.id} className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
                {/* Topo do Card */}
                <div className="bg-slate-50 px-5 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-bold text-sm text-slate-900">{proc.numero_processo}</span>
                    <span className={`text-[11px] px-2.5 py-0.5 rounded-full font-bold border ${estiloAssunto.bg} ${estiloAssunto.text} ${estiloAssunto.border}`}>
                      {proc.tipo_assunto}
                    </span>
                    <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-white border border-slate-300 font-semibold text-slate-700">
                      Origem: {proc.setor_origem}
                    </span>
                    <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-slate-200/70 text-slate-800 font-medium flex items-center gap-1">
                      <UserCheck className="w-3 h-3" /> {proc.tecnico_vinculado}
                    </span>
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
                      Chegada na ASTEC: <strong>{proc.data_chegada_astec.split('-').reverse().join('/')}</strong> • Total: <strong>{proc.dias_totais_tramitacao}d</strong>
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

                  {/* Alerta de Prazo de Comunicação Externa quando ativo */}
                  {proc.status_fluxo === 'AGUARDANDO_REQUERENTE' && proc.data_limite_comunicacao && (
                    <div className={`p-3 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${
                      (diasComRestantes ?? 0) < 0
                        ? 'bg-rose-50 border-rose-300 text-rose-900'
                        : 'bg-amber-50 border-amber-300 text-amber-950'
                    }`}>
                      <div className="flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                        <span>
                          Comunicação enviada em <b>{proc.data_envio_comunicacao?.split('-').reverse().join('/')}</b> (Prazo: {proc.prazo_dias}d) • 
                          Prazo Fatal: <b>{proc.data_limite_comunicacao.split('-').reverse().join('/')}</b>
                        </span>
                      </div>
                      <span className="font-bold">
                        {(diasComRestantes ?? 0) < 0
                          ? `Vencido há ${Math.abs(diasComRestantes!)} dias!`
                          : `Faltam ${diasComRestantes} dias`}
                      </span>
                    </div>
                  )}

                  {/* Dados de Portaria quando houver */}
                  {proc.numero_portaria && (
                    <div className="text-xs bg-cyan-50/70 border border-cyan-200 px-3 py-2 rounded-lg text-cyan-950 flex flex-wrap gap-4">
                      <span><strong>Portaria SEDUR nº:</strong> {proc.numero_portaria}</span>
                      {proc.data_envio_dom && <span><strong>Enviado p/ DOM:</strong> {proc.data_envio_dom.split('-').reverse().join('/')}</span>}
                      {proc.data_publicacao_dom && <span><strong>Publicado no DOM:</strong> {proc.data_publicacao_dom.split('-').reverse().join('/')}</span>}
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
                            onClick={() => abrirModalMovimentacao(proc, 'AGUARDANDO_ASSINATURA_GAB')}
                            className="px-3 py-1.5 bg-purple-700 hover:bg-purple-800 text-white rounded-lg text-xs font-bold flex items-center gap-1.5"
                          >
                            <FileSignature className="w-3.5 h-3.5" />
                            Deferir e Enviar p/ Gabinete (SEC)
                          </button>
                        </>
                      )}

                      {proc.status_fluxo === 'AGUARDANDO_REQUERENTE' && (
                        <button
                          type="button"
                          onClick={() => abrirModalMovimentacao(proc, 'RETORNO_ANALISE')}
                          className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Registrar Resposta do Requerente
                        </button>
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
                        onClick={() => {
                          setProcAlvo(proc);
                          setCopiadoDespacho(false);
                          setModalTimelineAberto(true);
                        }}
                        className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-xs font-semibold flex items-center gap-1"
                      >
                        <History className="w-3.5 h-3.5" />
                        Histórico / Despacho
                      </button>

                      <button
                        type="button"
                        onClick={() => handleExcluir(proc.id)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg"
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
                    placeholder="Ex: Processo físico ou digital, urgência, etc."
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

      {/* MODAL: MOVIMENTAR ETAPA DO PROCESSO */}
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

            <div className="p-5 space-y-3 text-xs">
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
                <label className="block font-bold text-slate-700 mb-1">Data da Movimentação</label>
                <input
                  type="date"
                  value={dataAcao}
                  onChange={e => setDataAcao(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>

              {proximoStatus === 'AGUARDANDO_REQUERENTE' && (
                <>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Prazo Concedido ao Requerente</label>
                    <select
                      value={prazoCom}
                      onChange={e => setPrazoCom(Number(e.target.value))}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                    >
                      <option value={15}>15 dias</option>
                      <option value={30}>30 dias (Padrão)</option>
                      <option value={60}>60 dias</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Documentos Solicitados (1 por linha)</label>
                    <textarea
                      rows={3}
                      placeholder="Ex: CND Municipal&#10;Cópia CNH do procurador"
                      value={docsComTexto}
                      onChange={e => setDocsComTexto(e.target.value)}
                      className="w-full p-2.5 border border-slate-300 rounded-lg font-mono"
                    />
                  </div>
                </>
              )}

              {(proximoStatus === 'AGUARDANDO_PUBLICACAO_DOM' || proximoStatus === 'DEVOLVIDO_ORIGEM') && (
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
                  placeholder="Ex: Encaminhado com parecer favorável para assinatura"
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
                Confirmar Movimentação
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: LINHA DO TEMPO E DESPACHO DE DEVOLUÇÃO */}
      {modalTimelineAberto && procAlvo && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full shadow-2xl border border-slate-200 overflow-hidden max-h-[90vh] flex flex-col">
            <div className="p-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div>
                <h3 className="font-bold text-slate-900 text-sm">Histórico de Tramitação por Setor</h3>
                <p className="text-[11px] text-slate-500 font-mono">{procAlvo.numero_processo} — {procAlvo.interessado}</p>
              </div>
              <button type="button" onClick={() => setModalTimelineAberto(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-5 overflow-y-auto flex-1 text-xs">
              {/* Linha do tempo */}
              <div className="space-y-2">
                <h4 className="font-bold text-slate-800 uppercase tracking-wider text-[11px]">Linha do Tempo de Movimentações:</h4>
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

              {/* Minuta de Despacho de Devolução após publicação */}
              <div className="space-y-2 pt-3 border-t border-slate-200">
                <div className="flex items-center justify-between">
                  <label className="font-bold text-slate-800">Despacho de Devolução após Publicação no DOM:</label>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(gerarDespachoDevolucaoPosDom(procAlvo));
                      setCopiadoDespacho(true);
                      setTimeout(() => setCopiadoDespacho(false), 2500);
                    }}
                    className="px-3 py-1 bg-slate-900 text-white rounded-lg text-[11px] font-bold flex items-center gap-1"
                  >
                    {copiadoDespacho ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiadoDespacho ? 'Copiado!' : 'Copiar Despacho'}
                  </button>
                </div>
                <textarea
                  readOnly
                  rows={10}
                  value={gerarDespachoDevolucaoPosDom(procAlvo)}
                  className="w-full p-3 bg-slate-50 border border-slate-300 rounded-xl font-mono text-[11px] text-slate-800"
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
