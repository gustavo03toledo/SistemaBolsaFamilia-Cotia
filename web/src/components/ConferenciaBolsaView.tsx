import React, { useState } from 'react';
import {
  AlertTriangle,
  CalendarCheck2,
  Check,
  CheckCircle2,
  Copy,
  Edit3,
  ExternalLink,
  FileText,
  Link2,
  Printer,
  RotateCcw,
  Search,
  Trash2,
  X
} from 'lucide-react';
import { AjudaConfigFlutuante } from './AjudaConfigFlutuante';
import type { ResumoAtestadoBolsaAluno } from '../services/atestadosBolsaMatcher';
import { VinculoAluno } from '../types/sbf';

export type TabCicloId =
  | 'pendencias'
  | 'abaixoLimite'
  | 'movimentacoes'
  | 'todos'
  | 'baseHistorico';

export type FiltroPendenciaTipo = 'TODAS' | 'NAO_ENCONTRADO' | 'REVISAR';
export type FiltroAbaixoLimiteTipo = 'TODOS' | 'PENDENTE_MEC' | 'LANCADOS' | 'INFANTIL' | 'FUNDAMENTAL';
export type FiltroMovimentacaoTipo = 'TODOS' | 'PENDENTE_MEC' | 'LANCADOS';
export type FiltroTodosStatusTipo = 'TODOS' | 'OK' | 'ABAIXO' | 'MOVIMENTACAO' | 'PENDENTE';

interface ConferenciaBolsaViewProps {
  abaCicloSelecionada: string;
  mesesCiclo: { mes1: string; mes2: string };
  busyMessage: string;
  activeTabCiclo: TabCicloId;
  onChangeTabCiclo: (tab: TabCicloId) => void;

  // Contadores gerais
  totalAlunosCiclo: number;
  totalResolvidosCiclo: number;
  percProgressoCiclo: number;
  totalPendencias: number;
  totalNaoEncontrados: number;
  totalRevisar: number;
  totalAbaixoLimite: number;
  totalAbaixoLancados: number;
  totalMovimentacoes: number;
  totalMovLancados: number;

  // Filtros
  filtroBuscaTabela: string;
  setFiltroBuscaTabela: (val: string) => void;
  filtroPendenciaTipo: FiltroPendenciaTipo;
  setFiltroPendenciaTipo: (val: FiltroPendenciaTipo) => void;
  filtroAbaixoLimite: FiltroAbaixoLimiteTipo;
  setFiltroAbaixoLimite: (val: FiltroAbaixoLimiteTipo) => void;
  filtroMovimentacao: FiltroMovimentacaoTipo;
  setFiltroMovimentacao: (val: FiltroMovimentacaoTipo) => void;
  filtroTodosStatus: FiltroTodosStatusTipo;
  setFiltroTodosStatus: (val: FiltroTodosStatusTipo) => void;
  subTabBaseHistorico: 'vinculos' | 'historico';
  setSubTabBaseHistorico: (val: 'vinculos' | 'historico') => void;

  // Listas filtradas e dados
  linhasPendenciasFiltradas: any[];
  linhasAbaixoLimiteFiltradas: any[];
  mapaAtestadosAbaixoLimite?: Record<string, ResumoAtestadoBolsaAluno>;
  linhasMovimentacoesFiltradas: any[];
  linhasTodosFiltradas: any[];
  vinculos: VinculoAluno[];
  vinculosFiltrados: VinculoAluno[];
  historicoRows: any[];
  listasAprovadas: any[];
  turmasConhecidas: string[];

  // Pendencias / Revisao Assistida
  alunoRevisaoSel: any;
  relocandoAlunoMov: boolean;
  onCancelarRelocacao: () => void;
  modoResolucaoPendencia: 'diario' | 'manual';
  setModoResolucaoPendencia: (modo: 'diario' | 'manual') => void;
  selecionarAlunoParaRevisao: (aluno: any) => void;
  buscaRevNome: string;
  setBuscaRevNome: (v: string) => void;
  buscaRevTurma: string;
  setBuscaRevTurma: (v: string) => void;
  buscaRevChamada: string;
  setBuscaRevChamada: (v: string) => void;
  buscaRevObs: string;
  setBuscaRevObs: (v: string) => void;
  buscaRevExecutada: boolean;
  buscandoRevisao: boolean;
  candidatosRevisao: any[];
  candidatoSelIndex: number;
  setCandidatoSelIndex: (idx: number) => void;
  onBuscarCandidatosRevisao: () => void;
  onConfirmarRevisao: () => void;
  formAjustePendencia: {
    turma: string;
    presencasMes1: number;
    faltasMes1: number;
    presencasMes2: number;
    faltasMes2: number;
    observacao: string;
  };
  setFormAjustePendencia: (v: any) => void;
  onSalvarAjusteManualPendencia: () => void;

  // Edicao inline Abaixo do Limite / Todos
  editandoLinhaKey: string;
  setEditandoLinhaKey: (k: string) => void;
  formAjuste: {
    presencasMes1: number;
    faltasMes1: number;
    presencasMes2: number;
    faltasMes2: number;
    observacao: string;
  };
  setFormAjuste: (v: any) => void;
  iniciarEdicaoAbaixoLimite: (row: any, key: string) => void;
  salvarEdicaoAbaixoLimite: (row: any) => void;

  // Portal MEC checkboxes + NIS copy
  gerarChaveLancadoMec: (cat: 'ABAIXO' | 'MOV', row: any) => string;
  lancadosMap: Record<string, boolean>;
  toggleLancado: (key: string) => void;
  copiedNis: string;
  copiarTexto: (texto: string, id: string) => void;

  // Acoes
  onAbrirModalMovimentacao: (aluno: any) => void;
  onAbrirRelocacaoNoDiario: (aluno: any) => void;
  onReverterMovimentacao: (aluno: any) => void;
  onAbrirDeclaracaoAluno: (aluno: { nome: string; turma: string }) => void;
  onRemoverVinculo: (v: VinculoAluno) => Promise<void>;
  onAprovarLista: () => void;
  onImprimirAbaixoLimite: () => void;
}

function formatarPercentualPreview(presencas: number, faltas: number): string {
  const total = Math.max(0, presencas) + Math.max(0, faltas);
  if (total <= 0) return 'Sem aulas';
  return `${((Math.max(0, presencas) / total) * 100).toFixed(1).replace('.', ',')}%`;
}

function extrairResumoObsMovimentacao(obsBruta: string): {
  data?: string;
  destino?: string;
  textoLimpo: string;
} {
  const bruto = String(obsBruta || '');
  const mData = bruto.match(/Data:\s*([^|]+)/i);
  const mDest = bruto.match(/Destino\/Origem:\s*([^|]+)/i);
  const textoLimpo = bruto
    .replace(/\[MOVIMENTACAO:[^\]]*\]\s*\|?\s*/gi, '')
    .replace(/(?:^|\|\s*)Data:\s*[^|]*\|?\s*/gi, '')
    .replace(/(?:^|\|\s*)Destino\/Origem:\s*[^|]*\|?\s*/gi, '')
    .replace(/^\s*\|\s*|\s*\|\s*$/g, '')
    .trim();
  return {
    data: mData ? mData[1].trim() : undefined,
    destino: mDest ? mDest[1].trim() : undefined,
    textoLimpo
  };
}

export const ConferenciaBolsaView: React.FC<ConferenciaBolsaViewProps> = ({
  abaCicloSelecionada,
  mesesCiclo,
  busyMessage,
  activeTabCiclo,
  onChangeTabCiclo,
  totalAlunosCiclo,
  totalResolvidosCiclo,
  percProgressoCiclo,
  totalPendencias,
  totalNaoEncontrados,
  totalRevisar,
  totalAbaixoLimite,
  totalAbaixoLancados,
  totalMovimentacoes,
  totalMovLancados,
  filtroBuscaTabela,
  setFiltroBuscaTabela,
  filtroPendenciaTipo,
  setFiltroPendenciaTipo,
  filtroAbaixoLimite,
  setFiltroAbaixoLimite,
  filtroMovimentacao,
  setFiltroMovimentacao,
  filtroTodosStatus,
  setFiltroTodosStatus,
  subTabBaseHistorico,
  setSubTabBaseHistorico,
  linhasPendenciasFiltradas,
  linhasAbaixoLimiteFiltradas,
  mapaAtestadosAbaixoLimite = {},
  linhasMovimentacoesFiltradas,
  linhasTodosFiltradas,
  vinculos,
  vinculosFiltrados,
  historicoRows,
  listasAprovadas,
  turmasConhecidas,
  alunoRevisaoSel,
  relocandoAlunoMov,
  onCancelarRelocacao,
  modoResolucaoPendencia,
  setModoResolucaoPendencia,
  selecionarAlunoParaRevisao,
  buscaRevNome,
  setBuscaRevNome,
  buscaRevTurma,
  setBuscaRevTurma,
  buscaRevChamada,
  setBuscaRevChamada,
  buscaRevObs,
  setBuscaRevObs,
  buscaRevExecutada,
  buscandoRevisao,
  candidatosRevisao,
  candidatoSelIndex,
  setCandidatoSelIndex,
  onBuscarCandidatosRevisao,
  onConfirmarRevisao,
  formAjustePendencia,
  setFormAjustePendencia,
  onSalvarAjusteManualPendencia,
  editandoLinhaKey,
  setEditandoLinhaKey,
  formAjuste,
  setFormAjuste,
  iniciarEdicaoAbaixoLimite,
  salvarEdicaoAbaixoLimite,
  gerarChaveLancadoMec,
  lancadosMap,
  toggleLancado,
  copiedNis,
  copiarTexto,
  onAbrirModalMovimentacao,
  onAbrirRelocacaoNoDiario,
  onReverterMovimentacao,
  onAbrirDeclaracaoAluno,
  onRemoverVinculo,
  onAprovarLista,
  onImprimirAbaixoLimite
}) => {
  const [ajudaAbertaId, setAjudaAbertaId] = useState<string | null>(null);
  const toggleAjuda = (id: string) =>
    setAjudaAbertaId((atual) => (atual === id ? null : id));
  const [modalAtestadoDetalhe, setModalAtestadoDetalhe] = useState<{
    alunoNome: string;
    turma: string;
    nis: string;
    resumo: ResumoAtestadoBolsaAluno;
  } | null>(null);

  const tabs: Array<{
    id: TabCicloId;
    label: string;
    count: number;
    badgeTone: string;
  }> = [
    {
      id: 'pendencias',
      label: 'Pendências',
      count: totalPendencias,
      badgeTone:
        totalPendencias > 0
          ? 'bg-amber-100 text-amber-900'
          : 'bg-emerald-100 text-emerald-800'
    },
    {
      id: 'abaixoLimite',
      label: 'Abaixo do Limite',
      count: totalAbaixoLimite,
      badgeTone:
        totalAbaixoLimite > 0 ? 'bg-rose-100 text-rose-800' : 'bg-slate-100 text-slate-600'
    },
    {
      id: 'movimentacoes',
      label: 'Movimentações',
      count: totalMovimentacoes,
      badgeTone:
        totalMovimentacoes > 0
          ? 'bg-indigo-100 text-indigo-800'
          : 'bg-slate-100 text-slate-600'
    },
    {
      id: 'todos',
      label: 'Todos os Alunos',
      count: totalAlunosCiclo,
      badgeTone: 'bg-slate-100 text-slate-700'
    },
    {
      id: 'baseHistorico',
      label: 'Vínculos & Histórico',
      count: vinculos.length,
      badgeTone: 'bg-slate-100 text-slate-700'
    }
  ];

  const handleEnterBusca = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      onBuscarCandidatosRevisao();
    }
  };

  return (
    <div className="space-y-4">
      {/* CABECALHO DE PROGRESSO + 5 ABAS DE FLUXO DE TRABALHO */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3.5 sm:p-4 space-y-3 no-print">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-1.5 min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
                Ciclo {abaCicloSelecionada || 'Atual'}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[11px] font-semibold">
                {mesesCiclo.mes1} / {mesesCiclo.mes2}
              </span>
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                  totalPendencias === 0 && totalAlunosCiclo > 0
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-amber-100 text-amber-900'
                }`}
              >
                {totalResolvidosCiclo} de {totalAlunosCiclo} conferidos ({percProgressoCiclo}%)
              </span>
            </div>
            <div className="w-full max-w-md h-2 rounded-full bg-slate-100 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  totalPendencias === 0 && totalAlunosCiclo > 0
                    ? 'bg-emerald-500'
                    : 'bg-amber-500'
                }`}
                style={{ width: `${percProgressoCiclo}%` }}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <AjudaConfigFlutuante
              id="conferencia-bolsa"
              abertoId={ajudaAbertaId}
              onToggle={toggleAjuda}
              titulo="Conferência do Bolsa Família"
              oqueConfigurar="Resolva os alunos em 'Pendências', revise 'Abaixo do Limite' (60% Infantil / 75% Fundamental) e marque quem já foi lançado no Portal MEC antes de clicar em 'Aprovar Ciclo'."
              oqueFaz="Cruza o PDF oficial do Bolsa Família com os Diários e verifica automaticamente atestados médicos cadastrados na Chamada Escolar para alunos abaixo do limite."
              dica="O aviso de atestado médico é apenas informativo — o sistema nunca altera a frequência, o percentual nem o status do aluno automaticamente."
            />

            <button
              type="button"
              onClick={onImprimirAbaixoLimite}
              className="h-9 px-3 rounded-xl border border-slate-300 hover:bg-slate-50 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Imprimir Abaixo Limite
            </button>

            <button
              type="button"
              onClick={onAprovarLista}
              disabled={!!busyMessage}
              className="h-9 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer shadow-xs"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              Aprovar Ciclo
            </button>
          </div>
        </div>

        {/* 5 Abas Limpas e Sem Redundancia */}
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar pt-2 border-t border-slate-100">
          {tabs.map((t) => {
            const ativo = activeTabCiclo === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onChangeTabCiclo(t.id)}
                className={`h-9 px-3.5 rounded-xl text-xs font-semibold flex items-center gap-2 shrink-0 transition cursor-pointer ${
                  ativo
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'bg-slate-100 hover:bg-slate-200/80 text-slate-700'
                }`}
              >
                <span>{t.label}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                    ativo ? 'bg-white/20 text-white' : t.badgeTone
                  }`}
                >
                  {t.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ====================================================================
          ABA 1: PENDENCIAS UNIFICADAS (NAO ENCONTRADOS + REVISAR / INCOMPLETOS)
      ==================================================================== */}
      {activeTabCiclo === 'pendencias' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 no-print items-start">
          {/* Coluna Esquerda (5 cols): Fila Unificada com Filtros Inline */}
          <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 flex flex-col max-h-[46vh] lg:max-h-[75vh] overflow-hidden">
            <div className="p-3.5 border-b border-slate-100 space-y-2.5 bg-slate-50/70">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-bold text-sm text-slate-900">
                  Fila de Resolução ({linhasPendenciasFiltradas.length})
                </h3>
                <span className="hidden lg:inline-block text-[11px] font-medium px-2 py-0.5 rounded-md bg-white border border-slate-200 text-slate-500">
                  ↑ ↓ Navegar
                </span>
              </div>

              {/* Filtros Inline (substituem as antigas abas redundantes) */}
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'TODAS', label: 'Todas', count: totalPendencias },
                    { id: 'NAO_ENCONTRADO', label: 'Não Encontrados', count: totalNaoEncontrados },
                    { id: 'REVISAR', label: 'Revisar / Incompletos', count: totalRevisar }
                  ] as Array<{ id: FiltroPendenciaTipo; label: string; count: number }>
                ).map((pill) => {
                  const ativo = filtroPendenciaTipo === pill.id;
                  return (
                    <button
                      key={pill.id}
                      type="button"
                      onClick={() => setFiltroPendenciaTipo(pill.id)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1.5 border transition cursor-pointer ${
                        ativo
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <span>{pill.label}</span>
                      <span
                        className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                          ativo
                            ? 'bg-white/20 text-white'
                            : pill.id === 'NAO_ENCONTRADO'
                            ? 'bg-rose-100 text-rose-800'
                            : pill.id === 'REVISAR'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {pill.count}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={filtroBuscaTabela}
                  onChange={(e) => setFiltroBuscaTabela(e.target.value)}
                  placeholder="Filtrar fila por nome, NIS ou turma..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="divide-y divide-slate-100 overflow-y-auto flex-1">
              {linhasPendenciasFiltradas.map((item, idx) => {
                const selecionado =
                  !relocandoAlunoMov &&
                  alunoRevisaoSel &&
                  ((item['NIS Bolsa Familia'] &&
                    item['NIS Bolsa Familia'] === alunoRevisaoSel['NIS Bolsa Familia']) ||
                    item['Nome no Bolsa Familia'] === alunoRevisaoSel['Nome no Bolsa Familia']);
                const ehNaoEnc = item._categoriaPendencia === 'NAO_ENCONTRADO';
                return (
                  <button
                    key={`${item['NIS Bolsa Familia'] || item['Nome no Bolsa Familia']}_${idx}`}
                    type="button"
                    onClick={() => selecionarAlunoParaRevisao(item)}
                    className={`w-full text-left p-3.5 transition cursor-pointer flex flex-col gap-1 ${
                      selecionado
                        ? 'bg-emerald-50/90 border-l-4 border-l-emerald-600'
                        : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-bold text-xs text-slate-900 leading-snug">
                        {item['Nome no Bolsa Familia']}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                          ehNaoEnc
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {item._tipoPendencia}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 flex flex-wrap gap-x-3 gap-y-0.5">
                      <span>NIS: <strong className="font-mono text-slate-700">{item['NIS Bolsa Familia'] || '-'}</strong></span>
                      {item['Dt. Nasc. Bolsa Familia'] && (
                        <span>Nasc.: {item['Dt. Nasc. Bolsa Familia']}</span>
                      )}
                      {item['Turma'] && item['Turma'] !== '-' && (
                        <span className="font-semibold text-slate-700">{item['Turma']}</span>
                      )}
                    </div>
                    {(item['Observacao'] || item['Observacoes']) && (
                      <div className="text-[11px] text-slate-500 line-clamp-1">
                        {item['Observacao'] || item['Observacoes']}
                      </div>
                    )}
                  </button>
                );
              })}

              {linhasPendenciasFiltradas.length === 0 && (
                <div className="p-6 text-center space-y-2.5">
                  {totalPendencias === 0 ? (
                    <>
                      <CheckCircle2 className="w-9 h-9 text-emerald-500 mx-auto" />
                      <div className="text-sm font-bold text-emerald-900">
                        Fila de pendências zerada!
                      </div>
                      <p className="text-xs text-slate-500">
                        Todos os alunos deste ciclo já foram vinculados ou tratados.
                      </p>
                      <div className="flex flex-wrap justify-center gap-2 pt-1">
                        {totalAbaixoLimite > 0 && (
                          <button
                            type="button"
                            onClick={() => onChangeTabCiclo('abaixoLimite')}
                            className="h-8 px-3 rounded-lg bg-rose-600 text-white text-xs font-semibold cursor-pointer"
                          >
                            Ver Abaixo do Limite ({totalAbaixoLimite})
                          </button>
                        )}
                        {totalMovimentacoes > 0 && (
                          <button
                            type="button"
                            onClick={() => onChangeTabCiclo('movimentacoes')}
                            className="h-8 px-3 rounded-lg bg-indigo-600 text-white text-xs font-semibold cursor-pointer"
                          >
                            Ver Movimentações ({totalMovimentacoes})
                          </button>
                        )}
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="text-xs text-slate-500">
                        Nenhum aluno encontrado com o filtro atual.
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setFiltroPendenciaTipo('TODAS');
                          setFiltroBuscaTabela('');
                        }}
                        className="h-8 px-3 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        Mostrar todas ({totalPendencias})
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Coluna Direita (7 cols): Mesa de Resolucao Completa */}
          <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4">
            {relocandoAlunoMov && alunoRevisaoSel && (
              <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-200 flex flex-wrap items-center justify-between gap-2 text-xs text-indigo-900">
                <span>
                  <strong>Relocando aluno de Movimentações:</strong> localize o diário correto abaixo para voltar o aluno ao acompanhamento regular.
                </span>
                <button
                  type="button"
                  onClick={onCancelarRelocacao}
                  className="px-2.5 py-1 rounded-lg bg-white border border-indigo-300 text-indigo-800 font-semibold hover:bg-indigo-100 cursor-pointer"
                >
                  Voltar
                </button>
              </div>
            )}

            {!alunoRevisaoSel ? (
              <div className="py-14 text-center space-y-2">
                <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
                <div className="text-sm font-bold text-slate-800">
                  {totalPendencias === 0
                    ? 'Nenhuma pendência aguardando resolução'
                    : 'Selecione um aluno na fila à esquerda'}
                </div>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  {totalPendencias === 0
                    ? 'Prossiga para "Abaixo do Limite" e "Movimentações" para lançar no Portal MEC ou clique em "Aprovar Ciclo".'
                    : 'Você pode vincular ao diário, ajustar P/F manualmente ou registrar movimentação.'}
                </p>
              </div>
            ) : (
              <>
                {/* Cartao de Identificacao + Diagnostico do Aluno */}
                <div className="p-3.5 sm:p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-bold text-sm sm:text-base text-slate-900">
                          {alunoRevisaoSel['Nome no Bolsa Familia']}
                        </h3>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            alunoRevisaoSel._categoriaPendencia === 'NAO_ENCONTRADO'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {relocandoAlunoMov
                            ? 'Relocação de Movimentação'
                            : alunoRevisaoSel._tipoPendencia ||
                              alunoRevisaoSel['Situacao do processamento'] ||
                              'Pendente'}
                        </span>
                      </div>

                      <div className="text-xs text-slate-600 flex flex-wrap items-center gap-x-4 gap-y-1">
                        <span className="inline-flex items-center gap-1.5">
                          <strong>NIS:</strong>
                          <span className="font-mono text-slate-800">
                            {alunoRevisaoSel['NIS Bolsa Familia'] || '-'}
                          </span>
                          {alunoRevisaoSel['NIS Bolsa Familia'] && (
                            <button
                              type="button"
                              onClick={() =>
                                copiarTexto(
                                  alunoRevisaoSel['NIS Bolsa Familia'],
                                  `REV_${alunoRevisaoSel['NIS Bolsa Familia']}`
                                )
                              }
                              className="px-1.5 py-0.5 rounded bg-white border border-slate-200 hover:bg-slate-100 text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              {copiedNis === `REV_${alunoRevisaoSel['NIS Bolsa Familia']}` ? (
                                <>
                                  <Check className="w-3 h-3 text-emerald-600" /> Copiado
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3" /> Copiar
                                </>
                              )}
                            </button>
                          )}
                        </span>
                        {alunoRevisaoSel['Dt. Nasc. Bolsa Familia'] && (
                          <span>
                            <strong>Nasc.:</strong> {alunoRevisaoSel['Dt. Nasc. Bolsa Familia']}
                          </span>
                        )}
                        {alunoRevisaoSel['Responsavel familiar Bolsa Familia'] && (
                          <span>
                            <strong>Resp.:</strong>{' '}
                            {alunoRevisaoSel['Responsavel familiar Bolsa Familia']}
                          </span>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onAbrirModalMovimentacao(alunoRevisaoSel)}
                      className="h-9 px-3.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold shrink-0 cursor-pointer shadow-xs"
                    >
                      Registrar Movimentação
                    </button>
                  </div>

                  {/* Diagnostico atual se aluno ja tinha leitura parcial ou observacao */}
                  {(alunoRevisaoSel['Turma'] ||
                    alunoRevisaoSel['Presenca Mes 1'] ||
                    alunoRevisaoSel['Presenca Mes 2'] ||
                    alunoRevisaoSel['Observacao'] ||
                    alunoRevisaoSel['Observacoes']) && (
                    <div className="pt-2 border-t border-slate-200/80 text-[11px] text-slate-600 flex flex-wrap items-center gap-x-4 gap-y-1">
                      {alunoRevisaoSel['Turma'] && alunoRevisaoSel['Turma'] !== '-' && (
                        <span>
                          <strong>Turma atual:</strong> {alunoRevisaoSel['Turma']}
                        </span>
                      )}
                      {(alunoRevisaoSel['Presenca Mes 1'] || alunoRevisaoSel['Presenca Mes 2']) && (
                        <span>
                          <strong>Leitura atual:</strong> {mesesCiclo.mes1}:{' '}
                          {alunoRevisaoSel['Presenca Mes 1'] || 'Sem aulas'} • {mesesCiclo.mes2}:{' '}
                          {alunoRevisaoSel['Presenca Mes 2'] || 'Sem aulas'}
                        </span>
                      )}
                      {(alunoRevisaoSel['Observacao'] || alunoRevisaoSel['Observacoes']) && (
                        <span className="text-amber-800 font-medium">
                          {alunoRevisaoSel['Observacao'] || alunoRevisaoSel['Observacoes']}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* Seletor de Modo de Resolucao: Buscar no Diario vs Lancar P/F Manual */}
                <div className="inline-flex p-1 rounded-xl bg-slate-100 border border-slate-200/70">
                  <button
                    type="button"
                    onClick={() => setModoResolucaoPendencia('diario')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer inline-flex items-center gap-1.5 ${
                      modoResolucaoPendencia === 'diario'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Search className="w-3.5 h-3.5" />
                    Buscar nos Diários
                  </button>
                  <button
                    type="button"
                    onClick={() => setModoResolucaoPendencia('manual')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer inline-flex items-center gap-1.5 ${
                      modoResolucaoPendencia === 'manual'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Lançar / Ajustar P/F Manual
                  </button>
                </div>

                {modoResolucaoPendencia === 'diario' ? (
                  <div className="space-y-3.5">
                    {/* Chips rapidos das turmas escaneadas */}
                    {turmasConhecidas.length > 0 && (
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 mb-1.5">
                          Atalho de Turma (opcional — clique novamente para limpar):
                        </label>
                        <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                          {turmasConhecidas.map((t) => (
                            <button
                              key={t}
                              type="button"
                              onClick={() => setBuscaRevTurma(buscaRevTurma === t ? '' : t)}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition cursor-pointer ${
                                buscaRevTurma === t
                                  ? 'bg-emerald-600 text-white border-emerald-600'
                                  : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                              }`}
                            >
                              {t}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                      <div className="sm:col-span-6">
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Nome para busca no Diário
                        </label>
                        <input
                          type="text"
                          value={buscaRevNome}
                          onChange={(e) => setBuscaRevNome(e.target.value)}
                          onKeyDown={handleEnterBusca}
                          placeholder="Digite nome completo ou primeiro nome..."
                          className="w-full h-9 px-3 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                        />
                      </div>
                      <div className="sm:col-span-4">
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Turma / Série
                        </label>
                        <input
                          type="text"
                          value={buscaRevTurma}
                          onChange={(e) => setBuscaRevTurma(e.target.value)}
                          onKeyDown={handleEnterBusca}
                          placeholder="Ex: 5 ANO C ou JD II"
                          className="w-full h-9 px-3 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Nº Chamada
                        </label>
                        <input
                          type="text"
                          value={buscaRevChamada}
                          onChange={(e) => setBuscaRevChamada(e.target.value)}
                          onKeyDown={handleEnterBusca}
                          placeholder="Ex: 14"
                          className="w-full h-9 px-3 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <input
                        type="text"
                        value={buscaRevObs}
                        onChange={(e) => setBuscaRevObs(e.target.value)}
                        onKeyDown={handleEnterBusca}
                        placeholder="Observação opcional da revisão..."
                        className="flex-1 h-9 px-3 rounded-xl border border-slate-300 text-xs"
                      />
                      <button
                        type="button"
                        onClick={onBuscarCandidatosRevisao}
                        disabled={buscandoRevisao}
                        className="h-9 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer shrink-0"
                      >
                        <Search className="w-3.5 h-3.5" />
                        {buscandoRevisao ? 'Buscando...' : 'Buscar nos Diários'}
                      </button>
                    </div>

                    {/* Feedback claro quando a busca volta vazia */}
                    {buscaRevExecutada && !buscandoRevisao && candidatosRevisao.length === 0 && (
                      <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2.5">
                        <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                        <div className="space-y-1">
                          <div className="font-bold">Nenhum candidato localizado com esses filtros.</div>
                          <p className="text-[11px] text-amber-800">
                            Tente buscar apenas pelo primeiro nome ou limpar o campo de Turma. Se o aluno foi transferido ou não pertence à escola, clique em{' '}
                            <strong>Registrar Movimentação</strong>; ou use <strong>Lançar / Ajustar P/F Manual</strong>.
                          </p>
                        </div>
                      </div>
                    )}

                    {/* Candidatos Retornados */}
                    {candidatosRevisao.length > 0 && (
                      <div className="space-y-3 pt-1">
                        <div className="text-xs font-bold text-slate-700">
                          Candidatos encontrados ({candidatosRevisao.length}) — selecione e confirme:
                        </div>

                        <div className="border border-slate-200 rounded-xl overflow-x-auto">
                          <table className="w-full text-xs">
                            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                              <tr>
                                <th className="px-3 py-2 text-left">Sel.</th>
                                <th className="px-3 py-2 text-left">Nome no Diário</th>
                                <th className="px-3 py-2 text-left">Turma</th>
                                <th className="px-3 py-2 text-left">{mesesCiclo.mes1}</th>
                                <th className="px-3 py-2 text-left">{mesesCiclo.mes2}</th>
                                <th className="px-3 py-2 text-left">Status</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {candidatosRevisao.map((c, idx) => (
                                <tr
                                  key={idx}
                                  onClick={() => setCandidatoSelIndex(idx)}
                                  className={`cursor-pointer ${
                                    candidatoSelIndex === idx
                                      ? 'bg-emerald-50 font-medium'
                                      : 'hover:bg-slate-50'
                                  }`}
                                >
                                  <td className="px-3 py-2">
                                    <input
                                      type="radio"
                                      checked={candidatoSelIndex === idx}
                                      onChange={() => setCandidatoSelIndex(idx)}
                                    />
                                  </td>
                                  <td className="px-3 py-2 font-semibold text-slate-900">
                                    {c.nomeAluno}
                                  </td>
                                  <td className="px-3 py-2">
                                    {c.turma} {c.numeroChamada ? `(#${c.numeroChamada})` : ''}
                                  </td>
                                  <td className="px-3 py-2 whitespace-nowrap">
                                    {c.percentualMes1Texto || '-'} ({c.presencasMes1 || 0}P / {c.faltasMes1 || 0}F)
                                  </td>
                                  <td className="px-3 py-2 whitespace-nowrap">
                                    {c.percentualMes2Texto || '-'} ({c.presencasMes2 || 0}P / {c.faltasMes2 || 0}F)
                                  </td>
                                  <td className="px-3 py-2">{c.statusPercentual || '-'}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] text-slate-500">
                            O vínculo <strong>NIS ↔ Diário</strong> será memorizado para os próximos ciclos.
                          </span>
                          <button
                            type="button"
                            onClick={onConfirmarRevisao}
                            disabled={!!busyMessage}
                            className="h-9 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer shadow-xs"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Confirmar e Vincular
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  /* MODO 2: AJUSTE MANUAL DE P/F DIRETO NA ABA PENDENCIAS */
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3.5">
                    <div className="text-xs text-slate-600">
                      Informe as presenças e faltas apuradas nos dois meses do ciclo (ideal para resolver alunos com <strong>Dados incompletos</strong>).
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Turma
                        </label>
                        <input
                          type="text"
                          value={formAjustePendencia.turma}
                          onChange={(e) =>
                            setFormAjustePendencia({ ...formAjustePendencia, turma: e.target.value })
                          }
                          placeholder="Ex: 3º ANO A"
                          className="w-full h-9 px-3 rounded-xl border border-slate-300 bg-white text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Observação / Motivo
                        </label>
                        <input
                          type="text"
                          value={formAjustePendencia.observacao}
                          onChange={(e) =>
                            setFormAjustePendencia({
                              ...formAjustePendencia,
                              observacao: e.target.value
                            })
                          }
                          placeholder="Ex: Frequência confirmada na lista impressa"
                          className="w-full h-9 px-3 rounded-xl border border-slate-300 bg-white text-xs"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="p-3 rounded-xl bg-white border border-slate-200 space-y-2">
                        <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                          <span>{mesesCiclo.mes1}</span>
                          <span className="text-emerald-700">
                            {formatarPercentualPreview(
                              formAjustePendencia.presencasMes1,
                              formAjustePendencia.faltasMes1
                            )}
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[11px] text-slate-500 mb-0.5">Presenças</label>
                            <input
                              type="number"
                              min={0}
                              value={formAjustePendencia.presencasMes1}
                              onChange={(e) =>
                                setFormAjustePendencia({
                                  ...formAjustePendencia,
                                  presencasMes1: Math.max(0, Number(e.target.value))
                                })
                              }
                              className="w-full h-9 px-2.5 rounded-lg border border-slate-300 text-xs"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] text-slate-500 mb-0.5">Faltas</label>
                            <input
                              type="number"
                              min={0}
                              value={formAjustePendencia.faltasMes1}
                              onChange={(e) =>
                                setFormAjustePendencia({
                                  ...formAjustePendencia,
                                  faltasMes1: Math.max(0, Number(e.target.value))
                                })
                              }
                              className="w-full h-9 px-2.5 rounded-lg border border-slate-300 text-xs"
                            />
                          </div>
                        </div>
                      </div>

                      <div className="p-3 rounded-xl bg-white border border-slate-200 space-y-2">
                        <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                          <span>{mesesCiclo.mes2}</span>
                          <span className="text-emerald-700">
                            {formatarPercentualPreview(
                              formAjustePendencia.presencasMes2,
                              formAjustePendencia.faltasMes2
                            )}
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[11px] text-slate-500 mb-0.5">Presenças</label>
                            <input
                              type="number"
                              min={0}
                              value={formAjustePendencia.presencasMes2}
                              onChange={(e) =>
                                setFormAjustePendencia({
                                  ...formAjustePendencia,
                                  presencasMes2: Math.max(0, Number(e.target.value))
                                })
                              }
                              className="w-full h-9 px-2.5 rounded-lg border border-slate-300 text-xs"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] text-slate-500 mb-0.5">Faltas</label>
                            <input
                              type="number"
                              min={0}
                              value={formAjustePendencia.faltasMes2}
                              onChange={(e) =>
                                setFormAjustePendencia({
                                  ...formAjustePendencia,
                                  faltasMes2: Math.max(0, Number(e.target.value))
                                })
                              }
                              className="w-full h-9 px-2.5 rounded-lg border border-slate-300 text-xs"
                            />
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="text-xs text-slate-600">
                        Frequência geral calculada:{' '}
                        <strong className="text-slate-900">
                          {formatarPercentualPreview(
                            formAjustePendencia.presencasMes1 + formAjustePendencia.presencasMes2,
                            formAjustePendencia.faltasMes1 + formAjustePendencia.faltasMes2
                          )}
                        </strong>
                      </div>
                      <button
                        type="button"
                        onClick={onSalvarAjusteManualPendencia}
                        disabled={!!busyMessage}
                        className="h-9 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Salvar Frequência e Resolver
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* ====================================================================
          ABA 2: ABAIXO DO LIMITE (PRIORIDADE PORTAL MEC + IMPRESSAO A4)
      ==================================================================== */}
      {activeTabCiclo === 'abaixoLimite' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="p-4 border-b border-slate-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-bold text-sm sm:text-base text-slate-900">
                  Alunos Abaixo do Limite — {abaCicloSelecionada}
                </h3>
                <p className="text-xs text-slate-500">
                  Limite: 60% Infantil • 75% Fundamental. Marque os alunos já lançados no Portal MEC.
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold no-print">
                {totalAbaixoLancados} de {totalAbaixoLimite} lançados no MEC
              </span>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 no-print">
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'TODOS', label: 'Todos' },
                    { id: 'PENDENTE_MEC', label: 'A lançar MEC' },
                    { id: 'LANCADOS', label: 'Lançados' },
                    { id: 'INFANTIL', label: 'Infantil (60%)' },
                    { id: 'FUNDAMENTAL', label: 'Fundamental (75%)' }
                  ] as Array<{ id: FiltroAbaixoLimiteTipo; label: string }>
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFiltroAbaixoLimite(f.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition cursor-pointer ${
                      filtroAbaixoLimite === f.id
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={filtroBuscaTabela}
                  onChange={(e) => setFiltroBuscaTabela(e.target.value)}
                  placeholder="Buscar aluno, NIS ou turma..."
                  className="w-full h-8 pl-8 pr-3 rounded-lg border border-slate-200 text-xs"
                />
              </div>
            </div>
          </div>

          {/* Mobile Cards — Abaixo do Limite */}
          <div className="md:hidden divide-y divide-slate-100 no-print">
            {linhasAbaixoLimiteFiltradas.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">
                Nenhum aluno abaixo do limite com os filtros selecionados.
              </div>
            ) : (
              linhasAbaixoLimiteFiltradas.map((row: any) => {
                const key = gerarChaveLancadoMec('ABAIXO', row);
                const lancado = !!lancadosMap[key];
                const editando = editandoLinhaKey === key;
                const isInfantil = /JARDIM|\bJD\b|INFANTIL|PRE/i.test(String(row['Turma'] || ''));
                const situacao = String(row['Situacao do aluno'] || row['Observacao'] || '');
                const isTransferido = /TRANSFERID|REMANEJAD|EVADID/i.test(situacao);
                const atestadoInfo = mapaAtestadosAbaixoLimite[key] || null;

                return (
                  <div
                    key={key}
                    className={`p-3.5 space-y-2.5 text-xs ${lancado ? 'bg-emerald-50/50' : ''}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <label className="flex items-start gap-2.5 min-w-0 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={lancado}
                          onChange={() => toggleLancado(key)}
                          className="w-4 h-4 mt-0.5 rounded text-emerald-600 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 leading-snug">
                            {row['Nome no Bolsa Familia']}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                            <span className="text-[11px] font-semibold text-slate-600">
                              {row['Turma'] || '-'}
                            </span>
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                isInfantil
                                  ? 'bg-purple-100 text-purple-800'
                                  : 'bg-blue-100 text-blue-800'
                              }`}
                            >
                              Mín. {isInfantil ? '60%' : '75%'}
                            </span>
                          </div>
                        </div>
                      </label>
                    </div>

                    {row['NIS Bolsa Familia'] && (
                      <div className="flex items-center justify-between gap-2 bg-slate-50 px-2.5 py-1.5 rounded-lg">
                        <span className="font-mono text-[11px] text-slate-600">
                          NIS: {row['NIS Bolsa Familia']}
                        </span>
                        <button
                          type="button"
                          onClick={() => copiarTexto(row['NIS Bolsa Familia'], key)}
                          className="h-7 px-2 rounded bg-white border border-slate-200 text-slate-700 inline-flex items-center gap-1 text-[11px] font-semibold"
                        >
                          {copiedNis === key ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-600" /> Copiado
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" /> Copiar
                            </>
                          )}
                        </button>
                      </div>
                    )}

                    {editando ? (
                      <div className="space-y-2 bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <div className="text-[10px] font-bold text-slate-600 mb-1">
                              {mesesCiclo.mes1} (P / F)
                            </div>
                            <div className="flex gap-1.5">
                              <input
                                type="number"
                                min={0}
                                value={formAjuste.presencasMes1}
                                onChange={(e) =>
                                  setFormAjuste({ ...formAjuste, presencasMes1: Number(e.target.value) })
                                }
                                className="w-full h-8 px-2 border rounded-lg bg-white text-xs"
                              />
                              <input
                                type="number"
                                min={0}
                                value={formAjuste.faltasMes1}
                                onChange={(e) =>
                                  setFormAjuste({ ...formAjuste, faltasMes1: Number(e.target.value) })
                                }
                                className="w-full h-8 px-2 border rounded-lg bg-white text-xs"
                              />
                            </div>
                          </div>
                          <div>
                            <div className="text-[10px] font-bold text-slate-600 mb-1">
                              {mesesCiclo.mes2} (P / F)
                            </div>
                            <div className="flex gap-1.5">
                              <input
                                type="number"
                                min={0}
                                value={formAjuste.presencasMes2}
                                onChange={(e) =>
                                  setFormAjuste({ ...formAjuste, presencasMes2: Number(e.target.value) })
                                }
                                className="w-full h-8 px-2 border rounded-lg bg-white text-xs"
                              />
                              <input
                                type="number"
                                min={0}
                                value={formAjuste.faltasMes2}
                                onChange={(e) =>
                                  setFormAjuste({ ...formAjuste, faltasMes2: Number(e.target.value) })
                                }
                                className="w-full h-8 px-2 border rounded-lg bg-white text-xs"
                              />
                            </div>
                          </div>
                        </div>
                        <input
                          type="text"
                          value={formAjuste.observacao}
                          onChange={(e) =>
                            setFormAjuste({ ...formAjuste, observacao: e.target.value })
                          }
                          placeholder="Motivo / observação"
                          className="w-full h-8 px-2.5 border rounded-lg bg-white text-xs"
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditandoLinhaKey('')}
                            className="h-8 px-3 rounded-lg bg-slate-200 text-slate-700 font-semibold"
                          >
                            Cancelar
                          </button>
                          <button
                            type="button"
                            onClick={() => salvarEdicaoAbaixoLimite(row)}
                            className="h-8 px-3 rounded-lg bg-emerald-600 text-white font-bold"
                          >
                            Salvar
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="grid grid-cols-2 gap-2">
                          <div className="bg-rose-50/60 border border-rose-100 p-2 rounded-lg">
                            <div className="text-[10px] text-slate-500">{mesesCiclo.mes1}</div>
                            <div className="font-bold text-rose-700">{row['Presenca Mes 1'] || '-'}</div>
                            <div className="text-[10px] text-slate-500">
                              {row['Presencas Mes 1'] || 0}P • {row['Faltas Mes 1'] || 0}F
                            </div>
                          </div>
                          <div className="bg-rose-50/60 border border-rose-100 p-2 rounded-lg">
                            <div className="text-[10px] text-slate-500">{mesesCiclo.mes2}</div>
                            <div className="font-bold text-rose-700">{row['Presenca Mes 2'] || '-'}</div>
                            <div className="text-[10px] text-slate-500">
                              {row['Presencas Mes 2'] || 0}P • {row['Faltas Mes 2'] || 0}F
                            </div>
                          </div>
                        </div>

                        {isTransferido && (
                          <span className="inline-block px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-bold text-[10px]">
                            ALERTA: {situacao}
                          </span>
                        )}
                        {atestadoInfo && (
                          <div
                            className={`p-2 rounded-lg border flex flex-wrap items-center justify-between gap-2 ${
                              atestadoInfo.status === 'AMBIGUO'
                                ? 'bg-amber-50 border-amber-300 text-amber-950'
                                : 'bg-sky-50 border-sky-200 text-sky-950'
                            }`}
                          >
                            <div className="flex items-start gap-1.5 text-[11px] font-semibold">
                              <CalendarCheck2 className="w-3.5 h-3.5 shrink-0 mt-0.5 text-sky-700" />
                              <span>{atestadoInfo.textoAviso}</span>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                setModalAtestadoDetalhe({
                                  alunoNome: String(row['Nome no Bolsa Familia'] || ''),
                                  turma: String(row['Turma'] || ''),
                                  nis: String(row['NIS Bolsa Familia'] || ''),
                                  resumo: atestadoInfo
                                })
                              }
                              className="px-2 py-0.5 rounded bg-white border border-sky-300 text-sky-800 font-bold text-[10px] hover:bg-sky-100 cursor-pointer shrink-0"
                            >
                              Ver detalhes
                            </button>
                          </div>
                        )}
                        {(row['Observacao'] || row['Observacoes']) && (
                          <div className="text-[11px] text-slate-600">
                            {row['Observacao'] || row['Observacoes']}
                          </div>
                        )}

                        <div className="grid grid-cols-3 gap-1.5 pt-1">
                          <button
                            type="button"
                            onClick={() => iniciarEdicaoAbaixoLimite(row, key)}
                            className="h-8 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 inline-flex items-center justify-center gap-1 font-semibold text-[11px]"
                          >
                            <Edit3 className="w-3 h-3" /> Editar P/F
                          </button>
                          <button
                            type="button"
                            onClick={() => onAbrirModalMovimentacao(row)}
                            className="h-8 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 inline-flex items-center justify-center gap-1 font-semibold text-[11px]"
                          >
                            Movimentação
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onAbrirDeclaracaoAluno({
                                nome:
                                  row['Nome encontrado no diario'] ||
                                  row['Nome no Bolsa Familia'] ||
                                  '',
                                turma: row['Turma'] || ''
                              })
                            }
                            className="h-8 rounded-lg bg-slate-900 hover:bg-slate-800 text-white inline-flex items-center justify-center gap-1 font-semibold text-[11px]"
                          >
                            <FileText className="w-3 h-3" /> Declaração
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Desktop & Print Table — Abaixo do Limite */}
          <div className="hidden md:block print:block overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-700 border-b border-slate-200">
                <tr>
                  <th className="px-3 py-2.5 text-left">Lançado</th>
                  <th className="px-3 py-2.5 text-left">Turma</th>
                  <th className="px-3 py-2.5 text-left">Aluno no Bolsa Família</th>
                  <th className="px-3 py-2.5 text-left">{mesesCiclo.mes1}</th>
                  <th className="px-3 py-2.5 text-left">{mesesCiclo.mes2}</th>
                  <th className="px-3 py-2.5 text-left">Observação / Situação</th>
                  <th className="px-3 py-2.5 text-right no-print">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {linhasAbaixoLimiteFiltradas.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                      Nenhum aluno abaixo do limite com os filtros selecionados.
                    </td>
                  </tr>
                ) : (
                  linhasAbaixoLimiteFiltradas.map((row: any) => {
                    const key = gerarChaveLancadoMec('ABAIXO', row);
                    const lancado = !!lancadosMap[key];
                    const editando = editandoLinhaKey === key;
                    const isInfantil = /JARDIM|\bJD\b|INFANTIL|PRE/i.test(String(row['Turma'] || ''));
                    const situacao = String(row['Situacao do aluno'] || row['Observacao'] || '');
                    const isTransferido = /TRANSFERID|REMANEJAD|EVADID/i.test(situacao);
                    const atestadoInfo = mapaAtestadosAbaixoLimite[key] || null;

                    return (
                      <tr
                        key={key}
                        className={lancado ? 'bg-emerald-50/40 text-slate-500' : 'hover:bg-slate-50'}
                      >
                        <td className="px-3 py-2.5">
                          <input
                            type="checkbox"
                            checked={lancado}
                            onChange={() => toggleLancado(key)}
                            className="w-4 h-4 rounded text-emerald-600 cursor-pointer"
                          />
                        </td>
                        <td className="px-3 py-2.5 font-semibold">
                          <div>{row['Turma'] || '-'}</div>
                          <span
                            className={`inline-block mt-0.5 px-1.5 py-0.2 rounded text-[10px] ${
                              isInfantil
                                ? 'bg-purple-100 text-purple-800'
                                : 'bg-blue-100 text-blue-800'
                            }`}
                          >
                            Mín. {isInfantil ? '60%' : '75%'}
                          </span>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="font-bold text-slate-900">
                            {row['Nome no Bolsa Familia']}
                          </div>
                          {row['NIS Bolsa Familia'] && (
                            <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-slate-500">
                              <span className="font-mono">NIS: {row['NIS Bolsa Familia']}</span>
                              <button
                                type="button"
                                onClick={() => copiarTexto(row['NIS Bolsa Familia'], key)}
                                className="px-1.5 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 inline-flex items-center gap-1 no-print cursor-pointer"
                              >
                                {copiedNis === key ? (
                                  <>
                                    <Check className="w-3 h-3 text-emerald-600" /> Copiado
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3 h-3" /> Copiar
                                  </>
                                )}
                              </button>
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          {editando ? (
                            <div className="flex items-center gap-1.5">
                              <label className="text-[10px]">
                                P:
                                <input
                                  type="number"
                                  min={0}
                                  value={formAjuste.presencasMes1}
                                  onChange={(e) =>
                                    setFormAjuste({
                                      ...formAjuste,
                                      presencasMes1: Number(e.target.value)
                                    })
                                  }
                                  className="w-14 ml-1 px-1.5 py-1 border rounded"
                                />
                              </label>
                              <label className="text-[10px]">
                                F:
                                <input
                                  type="number"
                                  min={0}
                                  value={formAjuste.faltasMes1}
                                  onChange={(e) =>
                                    setFormAjuste({
                                      ...formAjuste,
                                      faltasMes1: Number(e.target.value)
                                    })
                                  }
                                  className="w-14 ml-1 px-1.5 py-1 border rounded"
                                />
                              </label>
                            </div>
                          ) : (
                            <div>
                              <span className="font-bold text-rose-700">
                                {row['Presenca Mes 1'] || '-'}
                              </span>
                              <div className="text-[11px] text-slate-500">
                                {row['Presencas Mes 1'] || 0}P • {row['Faltas Mes 1'] || 0}F
                              </div>
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          {editando ? (
                            <div className="flex items-center gap-1.5">
                              <label className="text-[10px]">
                                P:
                                <input
                                  type="number"
                                  min={0}
                                  value={formAjuste.presencasMes2}
                                  onChange={(e) =>
                                    setFormAjuste({
                                      ...formAjuste,
                                      presencasMes2: Number(e.target.value)
                                    })
                                  }
                                  className="w-14 ml-1 px-1.5 py-1 border rounded"
                                />
                              </label>
                              <label className="text-[10px]">
                                F:
                                <input
                                  type="number"
                                  min={0}
                                  value={formAjuste.faltasMes2}
                                  onChange={(e) =>
                                    setFormAjuste({
                                      ...formAjuste,
                                      faltasMes2: Number(e.target.value)
                                    })
                                  }
                                  className="w-14 ml-1 px-1.5 py-1 border rounded"
                                />
                              </label>
                            </div>
                          ) : (
                            <div>
                              <span className="font-bold text-rose-700">
                                {row['Presenca Mes 2'] || '-'}
                              </span>
                              <div className="text-[11px] text-slate-500">
                                {row['Presencas Mes 2'] || 0}P • {row['Faltas Mes 2'] || 0}F
                              </div>
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          {isTransferido && (
                            <span className="inline-block mb-1 px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-bold text-[10px]">
                              ALERTA: {situacao}
                            </span>
                          )}
                          {atestadoInfo && (
                            <div
                              className={`mb-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] flex flex-wrap items-center justify-between gap-1.5 ${
                                atestadoInfo.status === 'AMBIGUO'
                                  ? 'bg-amber-50 border-amber-300 text-amber-950'
                                  : 'bg-sky-50 border-sky-200 text-sky-950'
                              }`}
                            >
                              <span className="inline-flex items-start gap-1.5 font-semibold">
                                <CalendarCheck2 className="w-3.5 h-3.5 shrink-0 mt-0.5 text-sky-700" />
                                <span>{atestadoInfo.textoAviso}</span>
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setModalAtestadoDetalhe({
                                    alunoNome: String(row['Nome no Bolsa Familia'] || ''),
                                    turma: String(row['Turma'] || ''),
                                    nis: String(row['NIS Bolsa Familia'] || ''),
                                    resumo: atestadoInfo
                                  })
                                }
                                className="px-2 py-0.5 rounded bg-white border border-sky-300 text-sky-800 font-bold text-[10px] hover:bg-sky-100 no-print cursor-pointer shrink-0"
                              >
                                Ver detalhes
                              </button>
                            </div>
                          )}
                          {editando ? (
                            <input
                              type="text"
                              value={formAjuste.observacao}
                              onChange={(e) =>
                                setFormAjuste({ ...formAjuste, observacao: e.target.value })
                              }
                              placeholder="Motivo / observação"
                              className="w-full px-2 py-1 border rounded text-xs"
                            />
                          ) : (
                            <div className="text-slate-600 max-w-xs">
                              {row['Observacao'] || row['Observacoes'] || '-'}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-right no-print">
                          {editando ? (
                            <div className="flex justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => salvarEdicaoAbaixoLimite(row)}
                                className="px-2.5 py-1 rounded bg-emerald-600 text-white font-bold cursor-pointer"
                              >
                                Salvar
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditandoLinhaKey('')}
                                className="px-2 py-1 rounded bg-slate-200 text-slate-700 cursor-pointer"
                              >
                                Cancelar
                              </button>
                            </div>
                          ) : (
                            <div className="flex justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => iniciarEdicaoAbaixoLimite(row, key)}
                                className="px-2 py-1 rounded-lg border border-slate-300 hover:bg-slate-100 inline-flex items-center gap-1 font-medium cursor-pointer"
                              >
                                <Edit3 className="w-3 h-3" /> P/F
                              </button>
                              <button
                                type="button"
                                onClick={() => onAbrirModalMovimentacao(row)}
                                className="px-2 py-1 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 font-semibold cursor-pointer"
                                title="Registrar transferência ou exceção"
                              >
                                Mov.
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  onAbrirDeclaracaoAluno({
                                    nome:
                                      row['Nome encontrado no diario'] ||
                                      row['Nome no Bolsa Familia'] ||
                                      '',
                                    turma: row['Turma'] || ''
                                  })
                                }
                                className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white inline-flex items-center gap-1 font-semibold cursor-pointer"
                                title="Gerar Declaração de Frequência com Faltas"
                              >
                                <FileText className="w-3 h-3" /> Declaração
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ====================================================================
          ABA 3: MOVIMENTACOES / TRANSFERIDOS / EXCECOES (FLUXO COMPLETO E REVERSIVEL)
      ==================================================================== */}
      {activeTabCiclo === 'movimentacoes' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="p-4 border-b border-slate-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-bold text-sm sm:text-base text-slate-900">
                  Movimentações & Exceções — {abaCicloSelecionada}
                </h3>
                <p className="text-xs text-slate-500">
                  Alunos transferidos, remanejados, de outra UE ou afastados. Você pode editar, relocar no diário ou reverter para pendências.
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold no-print">
                {totalMovLancados} de {totalMovimentacoes} lançados no MEC
              </span>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 no-print">
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'TODOS', label: 'Todas' },
                    { id: 'PENDENTE_MEC', label: 'A lançar MEC' },
                    { id: 'LANCADOS', label: 'Lançados' }
                  ] as Array<{ id: FiltroMovimentacaoTipo; label: string }>
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFiltroMovimentacao(f.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition cursor-pointer ${
                      filtroMovimentacao === f.id
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={filtroBuscaTabela}
                  onChange={(e) => setFiltroBuscaTabela(e.target.value)}
                  placeholder="Buscar nome, NIS, turma ou tipo..."
                  className="w-full h-8 pl-8 pr-3 rounded-lg border border-slate-200 text-xs"
                />
              </div>
            </div>
          </div>

          {/* Mobile Cards — Movimentações */}
          <div className="md:hidden divide-y divide-slate-100 no-print">
            {linhasMovimentacoesFiltradas.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">
                Nenhum aluno com movimentação ou exceção neste filtro.
              </div>
            ) : (
              linhasMovimentacoesFiltradas.map((row: any) => {
                const key = gerarChaveLancadoMec('MOV', row);
                const lancado = !!lancadosMap[key];
                const obsInfo = extrairResumoObsMovimentacao(row['Observacao'] || row['Observacoes'] || '');
                return (
                  <div
                    key={key}
                    className={`p-3.5 space-y-2.5 text-xs ${lancado ? 'bg-emerald-50/50' : ''}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <label className="flex items-start gap-2.5 min-w-0 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={lancado}
                          onChange={() => toggleLancado(key)}
                          className="w-4 h-4 mt-0.5 rounded text-emerald-600 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 leading-snug">
                            {row['Nome no Bolsa Familia']}
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {row['Turma'] && row['Turma'] !== 'MOVIMENTACAO' ? row['Turma'] : 'Sem turma'}
                          </div>
                        </div>
                      </label>
                      <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 font-bold text-[10px] shrink-0">
                        {row['Situacao do aluno'] || row['Status do percentual'] || 'Movimentação'}
                      </span>
                    </div>

                    {row['NIS Bolsa Familia'] && (
                      <div className="flex items-center justify-between gap-2 bg-slate-50 px-2.5 py-1.5 rounded-lg">
                        <span className="font-mono text-[11px] text-slate-600">
                          NIS: {row['NIS Bolsa Familia']}
                        </span>
                        <button
                          type="button"
                          onClick={() => copiarTexto(row['NIS Bolsa Familia'], key)}
                          className="h-7 px-2 rounded bg-white border border-slate-200 text-slate-700 inline-flex items-center gap-1 text-[11px] font-semibold"
                        >
                          {copiedNis === key ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-600" /> Copiado
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" /> Copiar
                            </>
                          )}
                        </button>
                      </div>
                    )}

                    {(obsInfo.data || obsInfo.destino || obsInfo.textoLimpo) && (
                      <div className="bg-amber-50/60 border border-amber-200/70 rounded-lg p-2 space-y-0.5 text-[11px] text-slate-700">
                        {obsInfo.data && <div><strong>Data:</strong> {obsInfo.data}</div>}
                        {obsInfo.destino && <div><strong>Escola:</strong> {obsInfo.destino}</div>}
                        {obsInfo.textoLimpo && <div>{obsInfo.textoLimpo}</div>}
                      </div>
                    )}

                    {(row['Presenca Mes 1'] || row['Presenca Mes 2']) && (
                      <div className="grid grid-cols-2 gap-2">
                        <div className="bg-slate-50 p-2 rounded-lg">
                          <div className="text-[10px] text-slate-500">{mesesCiclo.mes1}</div>
                          <div className="font-bold text-slate-800">{row['Presenca Mes 1'] || 'Sem reg.'}</div>
                          <div className="text-[10px] text-slate-500">
                            {row['Presencas Mes 1'] || 0}P • {row['Faltas Mes 1'] || 0}F
                          </div>
                        </div>
                        <div className="bg-slate-50 p-2 rounded-lg">
                          <div className="text-[10px] text-slate-500">{mesesCiclo.mes2}</div>
                          <div className="font-bold text-slate-800">{row['Presenca Mes 2'] || 'Sem reg.'}</div>
                          <div className="text-[10px] text-slate-500">
                            {row['Presencas Mes 2'] || 0}P • {row['Faltas Mes 2'] || 0}F
                          </div>
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-3 gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => onAbrirModalMovimentacao(row)}
                        className="h-8 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 font-semibold text-[11px]"
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => onAbrirRelocacaoNoDiario(row)}
                        className="h-8 rounded-lg border border-indigo-300 bg-indigo-50 hover:bg-indigo-100 text-indigo-900 font-semibold text-[11px]"
                      >
                        Relocar
                      </button>
                      <button
                        type="button"
                        onClick={() => onReverterMovimentacao(row)}
                        className="h-8 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-[11px]"
                      >
                        Reverter
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Desktop Table — Movimentações */}
          <div className="hidden md:block print:block overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-700 border-b border-slate-200">
                <tr>
                  <th className="px-3 py-2.5 text-left">Lançado</th>
                  <th className="px-3 py-2.5 text-left">Aluno no Bolsa Família</th>
                  <th className="px-3 py-2.5 text-left">Turma</th>
                  <th className="px-3 py-2.5 text-left">Situação / Detalhes</th>
                  <th className="px-3 py-2.5 text-left">{mesesCiclo.mes1}</th>
                  <th className="px-3 py-2.5 text-left">{mesesCiclo.mes2}</th>
                  <th className="px-3 py-2.5 text-right no-print">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {linhasMovimentacoesFiltradas.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                      Nenhum aluno com movimentação ou transferência neste filtro. Você pode registrar movimentações em{' '}
                      <strong>Pendências</strong>, <strong>Abaixo do Limite</strong> ou <strong>Todos os Alunos</strong>.
                    </td>
                  </tr>
                ) : (
                  linhasMovimentacoesFiltradas.map((row: any) => {
                    const key = gerarChaveLancadoMec('MOV', row);
                    const lancado = !!lancadosMap[key];
                    const obsInfo = extrairResumoObsMovimentacao(row['Observacao'] || row['Observacoes'] || '');
                    return (
                      <tr
                        key={key}
                        className={lancado ? 'bg-emerald-50/40 text-slate-500' : 'hover:bg-slate-50'}
                      >
                        <td className="px-3 py-2.5">
                          <input
                            type="checkbox"
                            checked={lancado}
                            onChange={() => toggleLancado(key)}
                            className="w-4 h-4 rounded text-emerald-600 cursor-pointer"
                          />
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="font-bold text-slate-900">
                            {row['Nome no Bolsa Familia']}
                          </div>
                          {row['NIS Bolsa Familia'] && (
                            <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-slate-500">
                              <span className="font-mono">NIS: {row['NIS Bolsa Familia']}</span>
                              <button
                                type="button"
                                onClick={() => copiarTexto(row['NIS Bolsa Familia'], key)}
                                className="px-1.5 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 inline-flex items-center gap-1 no-print cursor-pointer"
                              >
                                {copiedNis === key ? (
                                  <>
                                    <Check className="w-3 h-3 text-emerald-600" /> Copiado
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3 h-3" /> Copiar
                                  </>
                                )}
                              </button>
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2.5 font-semibold">
                          {row['Turma'] && row['Turma'] !== 'MOVIMENTACAO' ? row['Turma'] : '-'}
                        </td>
                        <td className="px-3 py-2.5 space-y-1 max-w-xs">
                          <span className="inline-block px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 font-bold text-[10px]">
                            {row['Situacao do aluno'] || row['Status do percentual'] || 'Movimentação'}
                          </span>
                          {(obsInfo.data || obsInfo.destino) && (
                            <div className="text-[11px] text-slate-600">
                              {obsInfo.data ? `Data: ${obsInfo.data}` : ''}
                              {obsInfo.data && obsInfo.destino ? ' • ' : ''}
                              {obsInfo.destino ? `Escola: ${obsInfo.destino}` : ''}
                            </div>
                          )}
                          {obsInfo.textoLimpo && (
                            <div className="text-[11px] text-slate-500">{obsInfo.textoLimpo}</div>
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="font-semibold">
                            {row['Presenca Mes 1'] || 'Sem reg.'}
                          </div>
                          {(Number(row['Presencas Mes 1'] || 0) + Number(row['Faltas Mes 1'] || 0)) > 0 && (
                            <div className="text-[11px] text-slate-500">
                              {row['Presencas Mes 1'] || 0}P • {row['Faltas Mes 1'] || 0}F
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="font-semibold">
                            {row['Presenca Mes 2'] || 'Sem reg.'}
                          </div>
                          {(Number(row['Presencas Mes 2'] || 0) + Number(row['Faltas Mes 2'] || 0)) > 0 && (
                            <div className="text-[11px] text-slate-500">
                              {row['Presencas Mes 2'] || 0}P • {row['Faltas Mes 2'] || 0}F
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-right no-print">
                          <div className="flex justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => onAbrirModalMovimentacao(row)}
                              className="px-2.5 py-1 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 font-semibold text-xs cursor-pointer"
                            >
                              Editar
                            </button>
                            <button
                              type="button"
                              onClick={() => onAbrirRelocacaoNoDiario(row)}
                              className="px-2.5 py-1 rounded-lg border border-indigo-300 bg-indigo-50 hover:bg-indigo-100 text-indigo-900 font-semibold text-xs cursor-pointer"
                              title="Vincular aluno novamente a um diário regular"
                            >
                              Relocar
                            </button>
                            <button
                              type="button"
                              onClick={() => onReverterMovimentacao(row)}
                              className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600 cursor-pointer"
                              title="Reverter movimentação e devolver para Pendências"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ====================================================================
          ABA 4: TODOS OS ALUNOS DO CICLO (VISAO CONSOLIDADA COMPLETA)
      ==================================================================== */}
      {activeTabCiclo === 'todos' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="p-4 border-b border-slate-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-bold text-sm sm:text-base text-slate-900">
                Todos os Alunos do Ciclo ({linhasTodosFiltradas.length} de {totalAlunosCiclo})
              </h3>
              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={filtroBuscaTabela}
                  onChange={(e) => setFiltroBuscaTabela(e.target.value)}
                  placeholder="Buscar nome, NIS ou turma..."
                  className="w-full h-8 pl-8 pr-3 rounded-lg border border-slate-200 text-xs"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'TODOS', label: 'Todos' },
                  { id: 'OK', label: 'Frequência OK' },
                  { id: 'ABAIXO', label: 'Abaixo do Limite' },
                  { id: 'MOVIMENTACAO', label: 'Movimentações' },
                  { id: 'PENDENTE', label: 'Pendentes' }
                ] as Array<{ id: FiltroTodosStatusTipo; label: string }>
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFiltroTodosStatus(f.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition cursor-pointer ${
                    filtroTodosStatus === f.id
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* Mobile Cards — Todos */}
          <div className="md:hidden divide-y divide-slate-100">
            {linhasTodosFiltradas.map((r: any, idx: number) => {
              const key = `TODOS_${r['NIS Bolsa Familia'] || r['Nome no Bolsa Familia']}_${idx}`;
              const statusText = r['Status do percentual'] || r['Situacao do processamento'] || '-';
              const badgeClass = /ABAIXO/i.test(statusText)
                ? 'bg-rose-100 text-rose-800'
                : /TRANSFERID|MOVIMENTA|REMANEJAD/i.test(statusText)
                ? 'bg-amber-100 text-amber-900'
                : /INCOMPLETO|NAO ENCONTRADO/i.test(statusText)
                ? 'bg-slate-200 text-slate-700'
                : 'bg-emerald-100 text-emerald-800';
              return (
                <div key={key} className="p-3.5 space-y-2 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900">{r['Nome no Bolsa Familia']}</div>
                      <div className="text-[11px] text-slate-500">
                        {r['Turma'] || '-'} {r['NIS Bolsa Familia'] ? `• NIS ${r['NIS Bolsa Familia']}` : ''}
                      </div>
                    </div>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${badgeClass}`}>
                      {statusText}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    <div className="bg-slate-50 p-2 rounded-lg">
                      <span className="text-slate-500">{mesesCiclo.mes1}: </span>
                      <strong>{r['Presenca Mes 1'] || '-'}</strong>
                    </div>
                    <div className="bg-slate-50 p-2 rounded-lg">
                      <span className="text-slate-500">{mesesCiclo.mes2}: </span>
                      <strong>{r['Presenca Mes 2'] || '-'}</strong>
                    </div>
                  </div>
                  <div className="flex justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => onAbrirModalMovimentacao(r)}
                      className="h-7 px-2.5 rounded-lg border border-amber-300 bg-amber-50 text-amber-900 font-semibold text-[11px]"
                    >
                      Movimentação
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onAbrirDeclaracaoAluno({
                          nome: r['Nome encontrado no diario'] || r['Nome no Bolsa Familia'] || '',
                          turma: r['Turma'] || ''
                        })
                      }
                      className="h-7 px-2.5 rounded-lg bg-slate-900 text-white font-semibold text-[11px]"
                    >
                      Declaração
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Table — Todos */}
          <div className="hidden md:block overflow-x-auto max-h-[70vh]">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-600 sticky top-0 border-b border-slate-200">
                <tr>
                  <th className="px-3 py-2.5 text-left">Aluno no Bolsa Família</th>
                  <th className="px-3 py-2.5 text-left">Turma</th>
                  <th className="px-3 py-2.5 text-left">{mesesCiclo.mes1}</th>
                  <th className="px-3 py-2.5 text-left">{mesesCiclo.mes2}</th>
                  <th className="px-3 py-2.5 text-left">Status</th>
                  <th className="px-3 py-2.5 text-right no-print">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {linhasTodosFiltradas.map((r: any, i: number) => {
                  const key = `TODOS_${r['NIS Bolsa Familia'] || r['Nome no Bolsa Familia']}_${i}`;
                  const statusText = r['Status do percentual'] || r['Situacao do processamento'] || '-';
                  const badgeClass = /ABAIXO/i.test(statusText)
                    ? 'bg-rose-100 text-rose-800'
                    : /TRANSFERID|MOVIMENTA|REMANEJAD/i.test(statusText)
                    ? 'bg-amber-100 text-amber-900'
                    : /INCOMPLETO|NAO ENCONTRADO/i.test(statusText)
                    ? 'bg-slate-200 text-slate-700'
                    : 'bg-emerald-100 text-emerald-800';
                  return (
                    <tr key={key} className="hover:bg-slate-50">
                      <td className="px-3 py-2">
                        <div className="font-semibold text-slate-900">
                          {r['Nome no Bolsa Familia']}
                        </div>
                        {r['NIS Bolsa Familia'] && (
                          <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                            <span className="font-mono">NIS: {r['NIS Bolsa Familia']}</span>
                            <button
                              type="button"
                              onClick={() => copiarTexto(r['NIS Bolsa Familia'], key)}
                              className="px-1 py-0.2 rounded bg-slate-100 hover:bg-slate-200 text-slate-600 inline-flex items-center gap-0.5 cursor-pointer"
                            >
                              {copiedNis === key ? (
                                <Check className="w-3 h-3 text-emerald-600" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                            </button>
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2">{r['Turma'] || '-'}</td>
                      <td className="px-3 py-2">{r['Presenca Mes 1'] || '-'}</td>
                      <td className="px-3 py-2">{r['Presenca Mes 2'] || '-'}</td>
                      <td className="px-3 py-2">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${badgeClass}`}>
                          {statusText}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-right no-print">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onAbrirModalMovimentacao(r)}
                            className="px-2 py-1 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 font-semibold text-[11px] cursor-pointer"
                          >
                            Mov.
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onAbrirDeclaracaoAluno({
                                nome: r['Nome encontrado no diario'] || r['Nome no Bolsa Familia'] || '',
                                turma: r['Turma'] || ''
                              })
                            }
                            className="px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold text-[11px] cursor-pointer"
                          >
                            Declaração
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ====================================================================
          ABA 5: VINCULOS PERMANENTES POR NIS & HISTORICO / LISTAS APROVADAS
      ==================================================================== */}
      {activeTabCiclo === 'baseHistorico' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="inline-flex p-1 rounded-xl bg-slate-100 border border-slate-200/70 self-start">
              <button
                type="button"
                onClick={() => setSubTabBaseHistorico('vinculos')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer inline-flex items-center gap-1.5 ${
                  subTabBaseHistorico === 'vinculos'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Link2 className="w-3.5 h-3.5 text-emerald-600" />
                Vínculos por NIS ({vinculos.length})
              </button>
              <button
                type="button"
                onClick={() => setSubTabBaseHistorico('historico')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  subTabBaseHistorico === 'historico'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Histórico & Aprovadas ({historicoRows.length})
              </button>
            </div>

            {subTabBaseHistorico === 'vinculos' && (
              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={filtroBuscaTabela}
                  onChange={(e) => setFiltroBuscaTabela(e.target.value)}
                  placeholder="Filtrar vínculo por NIS ou nome..."
                  className="w-full h-8 pl-8 pr-3 rounded-lg border border-slate-200 text-xs"
                />
              </div>
            )}
          </div>

          {subTabBaseHistorico === 'vinculos' ? (
            <>
              <div className="px-4 py-2.5 bg-slate-50/70 border-b border-slate-100 text-xs text-slate-500">
                Vínculos confirmados em <strong>Pendências</strong> ou exceções memorizadas em{' '}
                <strong>Movimentações</strong> são aplicados automaticamente nos próximos ciclos.
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="px-3 py-2 text-left">NIS</th>
                      <th className="px-3 py-2 text-left">Nome no Bolsa Família</th>
                      <th className="px-3 py-2 text-left">Vínculo / Diário</th>
                      <th className="px-3 py-2 text-left">Turma</th>
                      <th className="px-3 py-2 text-left">Atualizado em</th>
                      <th className="px-3 py-2 text-right">Ação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {vinculosFiltrados.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                          Nenhum vínculo permanente encontrado.
                        </td>
                      </tr>
                    ) : (
                      vinculosFiltrados.map((v, i) => (
                        <tr key={i} className="hover:bg-slate-50">
                          <td className="px-3 py-2 font-mono">{v.nis || '-'}</td>
                          <td className="px-3 py-2 font-semibold text-slate-900">{v.nomeBolsa}</td>
                          <td className="px-3 py-2">
                            <span
                              className={
                                String(v.nomeDiario || '').startsWith('[EXCECAO:')
                                  ? 'px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 font-bold text-[10px]'
                                  : 'text-emerald-800 font-semibold'
                              }
                            >
                              {v.nomeDiario}
                            </span>
                          </td>
                          <td className="px-3 py-2">{v.turma || '-'}</td>
                          <td className="px-3 py-2 text-slate-500">{v.atualizadoEm || '-'}</td>
                          <td className="px-3 py-2 text-right">
                            <button
                              type="button"
                              onClick={() => onRemoverVinculo(v)}
                              className="text-rose-600 hover:underline inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" /> Remover
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <div className="divide-y divide-slate-200">
              {listasAprovadas.length > 0 && (
                <div className="p-4 space-y-2.5 bg-emerald-50/40">
                  <div className="text-xs font-bold text-emerald-900 uppercase tracking-wider">
                    Listas Aprovadas Geradas ({listasAprovadas.length})
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {listasAprovadas.map((ap: any, i: number) => (
                      <a
                        key={i}
                        href={ap.url || '#'}
                        target="_blank"
                        rel="noreferrer"
                        className="p-3 rounded-xl bg-white border border-emerald-200 hover:border-emerald-400 flex items-center justify-between gap-2 text-xs transition"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 truncate">
                            {ap.nomeArquivo || ap.abaCiclo || 'Lista Aprovada'}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {ap.aprovadoEm || ap.data || ''} {ap.observacao ? `• ${ap.observacao}` : ''}
                          </div>
                        </div>
                        <ExternalLink className="w-4 h-4 text-emerald-600 shrink-0" />
                      </a>
                    ))}
                  </div>
                </div>
              )}

              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="px-3 py-2 text-left">Processamento ID</th>
                      <th className="px-3 py-2 text-left">Data/Hora</th>
                      <th className="px-3 py-2 text-left">Período</th>
                      <th className="px-3 py-2 text-left">Entrada</th>
                      <th className="px-3 py-2 text-left">Encontrados</th>
                      <th className="px-3 py-2 text-left">Não Encontrados</th>
                      <th className="px-3 py-2 text-left">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {historicoRows.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                          Nenhum processamento registrado no histórico ainda.
                        </td>
                      </tr>
                    ) : (
                      historicoRows.map((h: any, i: number) => (
                        <tr key={i} className="hover:bg-slate-50">
                          <td className="px-3 py-2 font-mono">{h['Processamento ID']}</td>
                          <td className="px-3 py-2">{h['Fim']}</td>
                          <td className="px-3 py-2">{h['Periodo escolhido']}</td>
                          <td className="px-3 py-2">{h['Quantidade de alunos na entrada']}</td>
                          <td className="px-3 py-2 text-emerald-700 font-semibold">
                            {h['Quantidade de encontrados']}
                          </td>
                          <td className="px-3 py-2 text-rose-700">
                            {h['Quantidade de nao encontrados']}
                          </td>
                          <td className="px-3 py-2">{h['Status']}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Modal Informativo: Detalhes de Atestados Médicos Cadastrados na Chamada */}
      {modalAtestadoDetalhe && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-[1px] p-4 no-print">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-lg w-full overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 bg-slate-50/80 flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                  <CalendarCheck2 className="w-4 h-4 text-sky-600 shrink-0" />
                  Atestados Médicos na Chamada Escolar
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  <strong>{modalAtestadoDetalhe.alunoNome}</strong>
                  {modalAtestadoDetalhe.turma ? ` • ${modalAtestadoDetalhe.turma}` : ''}
                  {modalAtestadoDetalhe.nis ? ` • NIS ${modalAtestadoDetalhe.nis}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalAtestadoDetalhe(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 cursor-pointer"
                aria-label="Fechar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3 max-h-[65vh] overflow-y-auto">
              {modalAtestadoDetalhe.resumo.status === 'AMBIGUO' ? (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950">
                  <strong>Conferência manual recomendada:</strong> não foi possível confirmar a
                  identidade por RA ou turma + nascimento. Verifique se o atestado abaixo pertence
                  mesmo a este aluno antes de considerar no Portal MEC.
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 text-xs text-sky-950 flex flex-wrap items-center justify-between gap-2">
                  <span>
                    Total no bimestre:{' '}
                    <strong>
                      {modalAtestadoDetalhe.resumo.totalDias}{' '}
                      {modalAtestadoDetalhe.resumo.totalDias === 1 ? 'dia' : 'dias'}
                    </strong>{' '}
                    ({modalAtestadoDetalhe.resumo.atestados.length}{' '}
                    {modalAtestadoDetalhe.resumo.atestados.length === 1
                      ? 'atestado'
                      : 'atestados'}
                    )
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-white border border-sky-200 text-[10px] font-bold text-sky-800">
                    Vínculo:{' '}
                    {modalAtestadoDetalhe.resumo.criterioMatch === 'RA'
                      ? 'RA equivalente'
                      : 'Pareamento seguro (Nome + Turma/Nasc.)'}
                  </span>
                </div>
              )}

              <div className="space-y-2">
                {modalAtestadoDetalhe.resumo.atestados.map((at) => (
                  <div
                    key={at.id}
                    className="p-3 rounded-xl border border-slate-200 bg-white space-y-1 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-slate-900">
                        {at.daysCount} {at.daysCount === 1 ? 'dia' : 'dias'} ({at.periodoFormatado})
                      </span>
                      <span className="text-[11px] font-semibold text-slate-500">
                        {at.className}
                        {at.studentNumber ? ` • N° ${at.studentNumber}` : ''}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-600">
                      Aluno na Chamada: <strong>{at.studentName}</strong>
                      {at.studentRa ? ` • RA ${at.studentRa}` : ''}
                    </div>
                    {at.appliedDates.length > 0 && (
                      <div className="text-[11px] text-slate-500">
                        Dias letivos marcados na Chamada: {at.appliedDates.length}
                      </div>
                    )}
                    {at.note && (
                      <div className="text-[11px] text-slate-700 bg-slate-50 border border-slate-100 rounded-lg px-2.5 py-1.5 mt-1">
                        Obs.: {at.note}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <div className="p-2.5 rounded-lg bg-slate-100 text-[11px] text-slate-600">
                <strong>Aviso apenas informativo:</strong> este cruzamento não realiza abatimento
                automático, não recalcula frequência e não altera o percentual nem o status do
                aluno.
              </div>
            </div>

            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end">
              <button
                type="button"
                onClick={() => setModalAtestadoDetalhe(null)}
                className="h-9 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
