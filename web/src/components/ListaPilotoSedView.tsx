import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Bus,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Edit3,
  ExternalLink,
  Eye,
  FileSpreadsheet,
  FileText,
  Filter,
  FolderOpen,
  Grid,
  HeartHandshake,
  Loader2,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Settings,
  Sparkles,
  Trash2,
  Upload,
  UserCheck,
  UserMinus,
  UserPlus,
  UserSearch,
  Users,
  X
} from 'lucide-react';
import {
  alternarTagNaObservacao,
  carregarTagsObservacaoPiloto,
  observacaoContemTag,
  salvarTagsObservacaoPiloto,
  TagObservacaoPiloto,
  TAGS_PADRAO_PILOTO
} from '../services/configEscolarStore';
import { gasApi, withGlobalLoading } from '../services/gasApi';
import { AjudaConfigFlutuante } from './AjudaConfigFlutuante';
import {
  construirPreviaListaPilotoDeSed,
  montarPayloadCriarListaPilotoSed,
  obterHorarioPadraoPeriodo,
  PeriodoListaPiloto,
  PreviaCriacaoListaPiloto
} from '../services/listaPilotoBuilder';
import {
  construirDadosImpressaoDePrevia,
  construirDadosImpressaoDeTurmaPiloto,
  CORES_LISTA_PILOTO,
  imprimirListaPilotoA4
} from '../services/listaPilotoPrint';
import {
  aplicarMetadadosNaTurma,
  carregarMapaMetadadosTurmasLocal,
  gerarChaveMetadadosTurma,
  MetadadosTurmaListaPiloto,
  obterMetadadosEfetivosTurma,
  salvarMetadadosTurmaLocal,
  sanitizarMetadadosTurma
} from '../services/listaPilotoMetadados';
import { QuadroEscolarView } from './QuadroEscolarView';
import {
  compararRelatorioSedComListasPiloto,
  construirIndiceRmAnoAnterior,
  extrairCodigoCanonicoTurma,
  extrairDiaMesCurto,
  extrairListaPilotoDeArquivoPdfLocal,
  extrairRelatorioSedDeArquivoPdf,
  gerarComparacaoApenasRmAnoAnterior,
  mapearPareamentoTurmaPiloto,
  normalizarNomeAluno,
  normalizarSituacaoEscolar,
  obterDataHojeCurta,
  obterNomeTurmaDaPlanilha,
  obterRotuloSituacao,
  OpcoesAplicacaoPiloto,
  prepararMudancasParaGravacaoPiloto
} from '../services/sedExtractor';
import {
  ComparacaoTurmaPiloto,
  MudancaDetectadaPiloto,
  TurmaListaPilotoDrive,
  TurmaRelatorioSed,
  VinculoAluno
} from '../types/sbf';

const STORAGE_KEY_PASTA_PILOTO = 'SBF_PASTA_LISTA_PILOTO_INPUT';
const STORAGE_KEY_PASTA_PILOTO_ANTERIOR = 'SBF_PASTA_LISTA_PILOTO_ANTERIOR_INPUT';
const SESSION_CACHE_TURMAS_PILOTO = 'SBF_CACHE_TURMAS_PILOTO_V1';
const SESSION_CACHE_TURMAS_PILOTO_ANTERIOR = 'SBF_CACHE_TURMAS_PILOTO_ANTERIOR_V1';
const SESSION_EDICOES_APLICADAS_PILOTO = 'SBF_PILOTO_EDICOES_APLICADAS_V1';

export interface RegistroEdicaoPilotoAplicada {
  id: string;
  chaveUnica: string;
  aplicadoEm: string;
  origem: 'CONFERENCIA_SALA' | 'CONFERENCIA_LOTE' | 'EDICAO_DIRETA';
  turmaExibicao: string;
  planilhaNome: string;
  professora?: string;
  tipo: string;
  nr: number;
  nome: string;
  rmAntes?: string;
  rmDepois: string;
  situacaoAntes?: string;
  situacaoDepois: string;
  dataMovAntes?: string;
  dataMovDepois: string;
  raAntes?: string;
  raDepois: string;
  dataNascimentoDepois?: string;
  imAntes?: string;
  imDepois: string;
  obsAntes?: string;
  obsDepois: string;
  descricaoMudanca?: string;
}

function escaparHtmlPrint(texto: string): string {
  return String(texto || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatarAntesDepoisHtml(antes: string | undefined, depois: string | undefined): string {
  const a = String(antes || '').trim();
  const d = String(depois || '').trim();
  if (!a && !d) return '<span class="muted">—</span>';
  if (!a || a === d) return `<strong>${escaparHtmlPrint(d || '—')}</strong>`;
  return `<span class="old">${escaparHtmlPrint(a)}</span> &rarr; <strong>${escaparHtmlPrint(d || '(vazio)')}</strong>`;
}

export type SubTabListaPilotoId =
  | 'conferencia'
  | 'procurarAluno'
  | 'turmas'
  | 'quadroEscolar'
  | 'config';

export interface ListaPilotoHeaderState {
  pastaNome: string;
  pastaUrl: string;
  totalTurmasPiloto: number;
  totalAlunosPiloto: number;
  arquivoSedNome: string;
  totalTurmasSed: number;
  salasOkCount: number;
  salasComMudancaCount: number;
  carregandoPiloto: boolean;
  onSincronizarDrive: () => void;
}

export interface InfoBolsaAlunoCruzamento {
  nomeBolsa: string;
  nis: string;
  responsavel?: string;
  frequenciaPercentual?: string;
  statusCiclo?: string;
  abaCiclo?: string;
}

interface ListaPilotoSedViewProps {
  activeSubTab?: SubTabListaPilotoId;
  onChangeSubTab?: (tab: SubTabListaPilotoId) => void;
  onHeaderStateChange?: (state: ListaPilotoHeaderState) => void;
  onTurmasPilotoLoaded?: (turmas: TurmaListaPilotoDrive[]) => void;
  dadosCicloBolsa?: any;
  vinculosBolsa?: VinculoAluno[];
  escolaNome?: string;
  anoReferencia?: number;
  onAbrirDeclaracaoAluno?: (
    tipo: 'matricula' | 'transferencia' | 'conclusao' | 'convocacao' | 'faltas',
    dadosAluno: {
      nome: string;
      ra?: string;
      dataNascimento?: string;
      turma?: string;
    }
  ) => void;
}

export function traduzirDireitoImagem(imRaw: string): {
  sigla: string;
  rotulo: string;
  corClasse: string;
} {
  const val = String(imRaw || '').trim().toUpperCase();
  if (!val) {
    return {
      sigla: 'EM BRANCO',
      rotulo: 'Sem informação (Em branco)',
      corClasse: 'bg-slate-100 text-slate-600 border-slate-200'
    };
  }
  if (val === 'P+UE' || val === 'UE+P') {
    return {
      sigla: 'P+UE',
      rotulo: 'Público + Unidade Escolar (Autorizado)',
      corClasse: 'bg-emerald-100 text-emerald-900 border-emerald-300'
    };
  }
  if (val === 'P') {
    return {
      sigla: 'P',
      rotulo: 'Público (Autorizado)',
      corClasse: 'bg-blue-100 text-blue-900 border-blue-300'
    };
  }
  if (val === 'UE') {
    return {
      sigla: 'UE',
      rotulo: 'Unidade Escolar (Uso Interno)',
      corClasse: 'bg-indigo-100 text-indigo-900 border-indigo-300'
    };
  }
  if (val === 'NÃO' || val === 'NAO' || val === 'N') {
    return {
      sigla: 'NÃO',
      rotulo: 'Não Autorizado',
      corClasse: 'bg-rose-100 text-rose-900 border-rose-300'
    };
  }
  return {
    sigla: val,
    rotulo: `Registrado: ${val}`,
    corClasse: 'bg-amber-100 text-amber-900 border-amber-300'
  };
}

export const ListaPilotoSedView: React.FC<ListaPilotoSedViewProps> = ({
  activeSubTab = 'turmas',
  onChangeSubTab,
  onHeaderStateChange,
  onTurmasPilotoLoaded,
  dadosCicloBolsa,
  vinculosBolsa = [],
  escolaNome,
  anoReferencia,
  onAbrirDeclaracaoAluno
}) => {
  const [internalSubTab, setInternalSubTab] = useState<SubTabListaPilotoId>(activeSubTab);
  const currentSubTab = onChangeSubTab ? activeSubTab : internalSubTab;

  function setSubTab(tab: SubTabListaPilotoId) {
    setInternalSubTab(tab);
    if (onChangeSubTab) onChangeSubTab(tab);
  }

  // Tags configuráveis de Observações (Peruas escolares, TEG, @ vai sozinho, etc.)
  const [tagsObsConfig, setTagsObsConfig] = useState<TagObservacaoPiloto[]>(() =>
    carregarTagsObservacaoPiloto()
  );
  const [novaTagSigla, setNovaTagSigla] = useState<string>('');
  const [novaTagRotulo, setNovaTagRotulo] = useState<string>('');
  const [novaTagCategoria, setNovaTagCategoria] = useState<
    'PERUA' | 'TRANSPORTE' | 'SAIDA' | 'OUTRO'
  >('PERUA');

  function handleAdicionarNovaTag() {
    const siglaLimpa = novaTagSigla.trim().toUpperCase();
    if (!siglaLimpa) return;
    if (tagsObsConfig.some((t) => t.sigla.toUpperCase() === siglaLimpa)) {
      alert('Este marcador/perua já está cadastrado.');
      return;
    }
    const corPorCat: Record<string, string> = {
      PERUA: 'bg-amber-100 text-amber-950 border-amber-300',
      TRANSPORTE: 'bg-emerald-100 text-emerald-900 border-emerald-300',
      SAIDA: 'bg-sky-100 text-sky-900 border-sky-300',
      OUTRO: 'bg-purple-100 text-purple-900 border-purple-300'
    };
    const nova: TagObservacaoPiloto = {
      id: `custom-${Date.now()}`,
      sigla: siglaLimpa,
      rotulo:
        novaTagRotulo.trim() ||
        (novaTagCategoria === 'PERUA' ? `Perua: ${siglaLimpa}` : siglaLimpa),
      categoria: novaTagCategoria,
      corClasse: corPorCat[novaTagCategoria] || corPorCat.OUTRO
    };
    const atualizadas = [...tagsObsConfig, nova];
    setTagsObsConfig(atualizadas);
    salvarTagsObservacaoPiloto(atualizadas);
    setNovaTagSigla('');
    setNovaTagRotulo('');
  }

  function handleRemoverTag(id: string) {
    const atualizadas = tagsObsConfig.filter((t) => t.id !== id);
    setTagsObsConfig(atualizadas);
    salvarTagsObservacaoPiloto(atualizadas);
  }

  function handleRestaurarTagsPadrao() {
    setTagsObsConfig(TAGS_PADRAO_PILOTO);
    salvarTagsObservacaoPiloto(TAGS_PADRAO_PILOTO);
  }

  // Estado da pasta de Listas Piloto (Google Drive)
  const [pastaInput, setPastaInput] = useState<string>(
    () => localStorage.getItem(STORAGE_KEY_PASTA_PILOTO) || ''
  );
  const [pastaNome, setPastaNome] = useState<string>('');
  const [pastaUrl, setPastaUrl] = useState<string>('');
  const [turmasPiloto, setTurmasPiloto] = useState<TurmaListaPilotoDrive[]>(() => {
    try {
      const cached = sessionStorage.getItem(SESSION_CACHE_TURMAS_PILOTO);
      if (cached) return JSON.parse(cached);
    } catch {}
    return [];
  });
  const [carregandoPiloto, setCarregandoPiloto] = useState<boolean>(false);
  const [erroPiloto, setErroPiloto] = useState<string>('');
  const [avisosPiloto, setAvisosPiloto] = useState<string[]>([]);

  // Estado da pasta de Listas Piloto do ANO ANTERIOR (cruzamento de RM pelo RA)
  const [pastaAnteriorInput, setPastaAnteriorInput] = useState<string>(
    () => localStorage.getItem(STORAGE_KEY_PASTA_PILOTO_ANTERIOR) || ''
  );
  const [pastaAnteriorNome, setPastaAnteriorNome] = useState<string>('');
  const [pastaAnteriorUrl, setPastaAnteriorUrl] = useState<string>('');
  const [turmasPilotoAnterior, setTurmasPilotoAnterior] = useState<TurmaListaPilotoDrive[]>(() => {
    try {
      const cached = sessionStorage.getItem(SESSION_CACHE_TURMAS_PILOTO_ANTERIOR);
      if (cached) return JSON.parse(cached);
    } catch {}
    return [];
  });
  const [carregandoPilotoAnterior, setCarregandoPilotoAnterior] = useState<boolean>(false);
  const [erroPilotoAnterior, setErroPilotoAnterior] = useState<string>('');

  // Estado do PDF da SED (Alunos por Classe)
  const [arquivoSedNome, setArquivoSedNome] = useState<string>('');
  const [turmasSed, setTurmasSed] = useState<TurmaRelatorioSed[]>([]);
  const [dataRelatorioSed, setDataRelatorioSed] = useState<string>('');
  const [escolaSed, setEscolaSed] = useState<string>('');
  const [carregandoSed, setCarregandoSed] = useState<boolean>(false);
  const [erroSed, setErroSed] = useState<string>('');

  // Estado das comparações e edições manuais antes de aplicar
  const [comparacoes, setComparacoes] = useState<ComparacaoTurmaPiloto[]>([]);
  const [filtroStatusSala, setFiltroStatusSala] = useState<
    'COM_ALTERACOES' | 'OK_SEM_ALTERACAO' | 'TODAS'
  >('TODAS');
  const [buscaTurmaOuAluno, setBuscaTurmaOuAluno] = useState<string>('');
  const [turmaExpandidaCompleta, setTurmaExpandidaCompleta] = useState<string | null>(null);

  // =========================================================================
  // ESTADO PARA A SUB-ABA "PROCURAR ALUNO" (FILTROS AVANÇADOS + EDIÇÃO DIRETA)
  // =========================================================================
  const [termoProcurarAluno, setTermoProcurarAluno] = useState<string>('');
  const [filtroAnoSerie, setFiltroAnoSerie] = useState<string>('TODOS');
  const [filtroSalaEspecifica, setFiltroSalaEspecifica] = useState<string>('TODAS');
  const [filtroTransporteObs, setFiltroTransporteObs] = useState<string>('TODOS');
  const [filtroBolsaProcurar, setFiltroBolsaProcurar] = useState<
    'TODOS' | 'BOLSA_FAMILIA' | 'APENAS_ATIVOS' | 'APENAS_MOVIMENTADOS'
  >('TODOS');

  // Estado do editor inline de aluno na sub-aba Procurar Aluno
  const [alunoEmEdicaoKey, setAlunoEmEdicaoKey] = useState<string | null>(null);
  const [formEdicaoAluno, setFormEdicaoAluno] = useState<{
    planilhaId: string;
    nomeAba: string;
    turmaExibicao: string;
    linhaPlanilha: number;
    nr: number;
    rm: string;
    nome: string;
    situacao: string;
    dataMovimentacao: string;
    dataNascimento: string;
    ra: string;
    direitoImagem: string;
    observacoes: string;
    antes?: {
      rm: string;
      nome: string;
      situacao: string;
      dataMovimentacao: string;
      ra: string;
      direitoImagem: string;
      observacoes: string;
    };
  } | null>(null);
  const [salvandoEdicaoAluno, setSalvandoEdicaoAluno] = useState<boolean>(false);

  // Histórico de alterações já aplicadas no Drive durante a sessão (para impressão consolidada)
  const [atualizacoesAplicadasLog, setAtualizacoesAplicadasLog] = useState<
    RegistroEdicaoPilotoAplicada[]
  >(() => {
    try {
      const saved = sessionStorage.getItem(SESSION_EDICOES_APLICADAS_PILOTO);
      if (saved) return JSON.parse(saved);
    } catch {}
    return [];
  });

  // Estado para a sub-aba "Turmas & Listas Piloto" e Ficha do Aluno (redução de densidade)
  const [turmaSelecionadaConsulta, setTurmaSelecionadaConsulta] = useState<string>('');
  const [buscaAlunoTurma, setBuscaAlunoTurma] = useState<string>('');
  const [fichaAlunoModal, setFichaAlunoModal] = useState<{
    turma: TurmaListaPilotoDrive;
    aluno: TurmaListaPilotoDrive['alunos'][number];
  } | null>(null);

  // Estado de gravação nas planilhas do Google Sheets
  const [salvandoTurmaId, setSalvandoTurmaId] = useState<string | null>(null);
  const [salvandoMudancaId, setSalvandoMudancaId] = useState<string | null>(null);
  const [salvandoTodas, setSalvandoTodas] = useState<boolean>(false);
  const [modalAplicacaoMs, setModalAplicacaoMs] = useState<{
    escopo: 'ALUNO' | 'SALA' | 'TODAS';
    titulo: string;
    subtitulo: string;
    qtdMudancas: number;
    qtdAtivosElegiveisMs: number;
    modo: 'SOMENTE_CORRECOES' | 'COM_MATRICULA_SUPLEMENTAR';
    dataMs: string;
    comp?: ComparacaoTurmaPiloto;
    mudancaUnica?: MudancaDetectadaPiloto;
  } | null>(null);
  const [mensagemSucesso, setMensagemSucesso] = useState<string>('');
  const [copiadoTexto, setCopiadoTexto] = useState<string>('');
  const [ajudaConfigAberta, setAjudaConfigAberta] = useState<string | null>(null);
  const toggleAjudaConfig = (id: string) =>
    setAjudaConfigAberta((atual) => (atual === id ? null : id));

  // Modal de criação de nova Lista Piloto a partir do PDF da SED (com prévia e proteção anti-sobrescrita)
  const [modalCriarLista, setModalCriarLista] = useState<{
    turmaSedKey: string;
    turmaSed: TurmaRelatorioSed;
    nomePlanilha: string;
    periodo: PeriodoListaPiloto;
    horarios: string;
    sala: string;
    professora: string;
    anoLetivo: string;
    nrClasse: string;
    previa: PreviaCriacaoListaPiloto;
  } | null>(null);
  const [criandoListaPiloto, setCriandoListaPiloto] = useState<boolean>(false);

  // Cadastro persistido de dados da turma (NR CLASSE, sala, professora, período, horários, ano letivo)
  const [metadadosTurmasMap, setMetadadosTurmasMap] = useState<
    Record<string, MetadadosTurmaListaPiloto>
  >(() => carregarMapaMetadadosTurmasLocal());
  const [modalEditarDadosTurma, setModalEditarDadosTurma] = useState<{
    turma: TurmaListaPilotoDrive;
    nrClasse: string;
    sala: string;
    professora: string;
    periodo: PeriodoListaPiloto;
    horarios: string;
    anoLetivo: string;
  } | null>(null);
  const [salvandoMetadadosTurma, setSalvandoMetadadosTurma] = useState<boolean>(false);

  // Normalizar turmas piloto garantindo sempre o nome da turma pelo nome da planilha
  function normalizarTurmasPeloNomeDaPlanilha(
    lista: TurmaListaPilotoDrive[]
  ): TurmaListaPilotoDrive[] {
    return (lista || []).map((t) => {
      const nomeDaPlanilha = obterNomeTurmaDaPlanilha(t.planilhaNome || t.turmaExibicao);
      const codigoDaPlanilha = extrairCodigoCanonicoTurma(t.planilhaNome || nomeDaPlanilha);
      return {
        ...t,
        turmaExibicao: nomeDaPlanilha || t.planilhaNome || t.turmaExibicao,
        turmaCodigo:
          codigoDaPlanilha && /^(FUND_|PRE_|AEE(?:_|$))/.test(codigoDaPlanilha)
            ? codigoDaPlanilha
            : t.turmaCodigo
      };
    });
  }

  const indiceRmAnoAnterior = useMemo(
    () => construirIndiceRmAnoAnterior(turmasPilotoAnterior),
    [turmasPilotoAnterior]
  );

  useEffect(() => {
    carregarListasPilotoDoDrive(false);
    carregarListasPilotoAnoAnterior(false);
  }, []);

  useEffect(() => {
    if (onTurmasPilotoLoaded) {
      onTurmasPilotoLoaded(turmasPiloto);
    }
    try {
      if (turmasPiloto.length > 0) {
        sessionStorage.setItem(SESSION_CACHE_TURMAS_PILOTO, JSON.stringify(turmasPiloto));
      }
    } catch {}
  }, [turmasPiloto]);

  useEffect(() => {
    try {
      if (turmasPilotoAnterior.length > 0) {
        sessionStorage.setItem(
          SESSION_CACHE_TURMAS_PILOTO_ANTERIOR,
          JSON.stringify(turmasPilotoAnterior)
        );
      } else {
        sessionStorage.removeItem(SESSION_CACHE_TURMAS_PILOTO_ANTERIOR);
      }
    } catch {}
  }, [turmasPilotoAnterior]);

  useEffect(() => {
    if (turmasSed.length === 0 && turmasPiloto.length === 0) {
      setComparacoes([]);
      return;
    }
    if (turmasSed.length > 0) {
      const resultado = compararRelatorioSedComListasPiloto(
        turmasSed,
        turmasPiloto,
        '',
        indiceRmAnoAnterior
      );
      setComparacoes(resultado);
      const temComAlteracao = resultado.some((c) => c.statusSala === 'COM_ALTERACOES');
      setFiltroStatusSala(temComAlteracao ? 'COM_ALTERACOES' : 'TODAS');
    } else if (turmasPiloto.length > 0 && indiceRmAnoAnterior.totalComRm > 0) {
      const resultadoRm = gerarComparacaoApenasRmAnoAnterior(turmasPiloto, indiceRmAnoAnterior);
      setComparacoes(resultadoRm);
      const temComAlteracao = resultadoRm.some((c) => c.statusSala === 'COM_ALTERACOES');
      setFiltroStatusSala(temComAlteracao ? 'COM_ALTERACOES' : 'TODAS');
    } else {
      setComparacoes([]);
    }
  }, [turmasSed, turmasPiloto, indiceRmAnoAnterior]);

  // Estatísticas consolidadas
  const resumo = useMemo(() => {
    const salasOk = comparacoes.filter((c) => c.statusSala === 'OK_SEM_ALTERACAO');
    const salasComAlteracao = comparacoes.filter((c) => c.statusSala === 'COM_ALTERACOES');
    const salasSemPlanilha = comparacoes.filter((c) => c.statusSala === 'SEM_PLANILHA_DRIVE');
    const totalNovos = comparacoes.reduce((acc, c) => acc + c.novosAlunosCount, 0);
    const totalMovimentacoes = comparacoes.reduce((acc, c) => acc + c.novasMovimentacoesCount, 0);
    const totalRmsRecuperados = comparacoes.reduce(
      (acc, c) => acc + c.mudancas.filter((m) => Boolean(m.rmOrigemAnoAnterior)).length,
      0
    );
    const totalSelecionadasParaGravar = comparacoes.reduce((acc, c) => {
      if (!c.turmaPiloto?.planilhaId) return acc;
      const mudancasSel = c.mudancas.filter((m) => m.selecionada).length;
      const extrasSel = (c.extrasNaPiloto || []).filter((e) => e.selecionadaParaRemover).length;
      const orgPendente = c.foraDeOrdemOuComEspacos && mudancasSel === 0 && extrasSel === 0 ? 1 : 0;
      return acc + mudancasSel + extrasSel + orgPendente;
    }, 0);

    return {
      salasOk,
      salasComAlteracao,
      salasSemPlanilha,
      totalNovos,
      totalMovimentacoes,
      totalRmsRecuperados,
      totalSelecionadasParaGravar
    };
  }, [comparacoes]);

  useEffect(() => {
    if (!onHeaderStateChange) return;
    onHeaderStateChange({
      pastaNome,
      pastaUrl,
      totalTurmasPiloto: turmasPiloto.length,
      totalAlunosPiloto: turmasPiloto.reduce((acc, t) => acc + t.totalAlunos, 0),
      arquivoSedNome,
      totalTurmasSed: turmasSed.length,
      salasOkCount: resumo.salasOk.length,
      salasComMudancaCount: resumo.salasComAlteracao.length,
      carregandoPiloto,
      onSincronizarDrive: () => carregarListasPilotoDoDrive(false)
    });
  }, [
    pastaNome,
    pastaUrl,
    turmasPiloto,
    arquivoSedNome,
    turmasSed,
    resumo.salasOk.length,
    resumo.salasComAlteracao.length,
    carregandoPiloto
  ]);

  // Mapa de alunos do Bolsa Família
  const mapaBolsaPorNomeNormalizado = useMemo(() => {
    const mapa = new Map<string, InfoBolsaAlunoCruzamento>();

    for (const v of vinculosBolsa || []) {
      const nBolsa = normalizarNomeAluno(v.nomeBolsa || '');
      const nDiario = normalizarNomeAluno(v.nomeDiario || '');
      const info: InfoBolsaAlunoCruzamento = {
        nomeBolsa: v.nomeBolsa || v.nomeDiario,
        nis: v.nis || '',
        statusCiclo: 'Vínculo Registrado no Bolsa Família'
      };
      if (nBolsa) mapa.set(nBolsa, info);
      if (nDiario) mapa.set(nDiario, info);
    }

    const visoes = dadosCicloBolsa?.visoes || {};
    const listasCiclo = [
      ...(visoes.conferidos?.rows || []),
      ...(visoes.abaixoLimite?.rows || []),
      ...(visoes.pendencias?.rows || []),
      ...(visoes.movimentacoes?.rows || []),
      ...(visoes.todos?.rows || [])
    ];

    for (const row of listasCiclo) {
      const nomeB = String(row['Nome no Bolsa'] || row['Nome Aluno'] || '').trim();
      const nomeD = String(row['Melhor match no diario'] || '').trim();
      const nis = String(row['NIS'] || '').trim();
      const resp = String(row['Responsavel Familiar'] || row['Responsavel'] || '').trim();
      const freq = String(row['Frequencia (%)'] || row['Percentual'] || '').trim();
      const status = String(row['Status'] || '').trim();

      const info: InfoBolsaAlunoCruzamento = {
        nomeBolsa: nomeB || nomeD,
        nis,
        responsavel: resp,
        frequenciaPercentual: freq,
        statusCiclo: status,
        abaCiclo: dadosCicloBolsa?.abaCiclo || ''
      };

      if (nomeB) mapa.set(normalizarNomeAluno(nomeB), info);
      if (nomeD) mapa.set(normalizarNomeAluno(nomeD), info);
    }

    return mapa;
  }, [dadosCicloBolsa, vinculosBolsa]);

  async function carregarListasPilotoDoDrive(
    forcarInputUsuario: boolean,
    opcoes?: { blocking?: boolean }
  ) {
    setCarregandoPiloto(true);
    setErroPiloto('');
    setMensagemSucesso('');
    try {
      const linkEnviar = forcarInputUsuario ? pastaInput.trim() : pastaInput.trim() || undefined;
      if (forcarInputUsuario && linkEnviar) {
        localStorage.setItem(STORAGE_KEY_PASTA_PILOTO, linkEnviar);
      }
      const resp = await gasApi.escanearListasPiloto(linkEnviar, {
        blocking: opcoes?.blocking ?? forcarInputUsuario
      });
      if (resp && resp.configurado) {
        const normalizadas = normalizarTurmasPeloNomeDaPlanilha(resp.turmas || []);
        normalizadas.sort((a, b) =>
          a.turmaExibicao.localeCompare(b.turmaExibicao, 'pt-BR', { numeric: true })
        );
        setTurmasPiloto(normalizadas);
        if (normalizadas.length > 0 && !turmaSelecionadaConsulta) {
          setTurmaSelecionadaConsulta(normalizadas[0].idUnico);
        }
        setPastaNome(resp.pastaNome || 'Pasta de Listas Piloto');
        setPastaUrl(resp.pastaUrl || '');
        if (!pastaInput && resp.pastaListaPilotoId) {
          setPastaInput(resp.pastaUrl || resp.pastaListaPilotoId);
          localStorage.setItem(
            STORAGE_KEY_PASTA_PILOTO,
            resp.pastaUrl || resp.pastaListaPilotoId
          );
        }
        setAvisosPiloto([...(resp.avisos || []), ...(resp.erros || [])]);
      } else {
        setAvisosPiloto(resp?.avisos || []);
      }
    } catch (err: any) {
      setErroPiloto(err?.message || 'Erro ao carregar Listas Piloto do Google Drive.');
    } finally {
      setCarregandoPiloto(false);
    }
  }

  async function carregarListasPilotoAnoAnterior(forcarInputUsuario: boolean) {
    const linkEnviar = forcarInputUsuario
      ? pastaAnteriorInput.trim()
      : pastaAnteriorInput.trim() || undefined;
    if (forcarInputUsuario && !linkEnviar) {
      setErroPilotoAnterior('Cole o link ou ID da pasta das Listas Piloto do ano anterior.');
      return;
    }

    setCarregandoPilotoAnterior(true);
    setErroPilotoAnterior('');
    try {
      if (forcarInputUsuario && linkEnviar) {
        localStorage.setItem(STORAGE_KEY_PASTA_PILOTO_ANTERIOR, linkEnviar);
      }
      const resp = await gasApi.escanearListasPilotoAnoAnterior(linkEnviar, false);
      if (resp && resp.configurado) {
        const normalizadas = normalizarTurmasPeloNomeDaPlanilha(resp.turmas || []);
        setTurmasPilotoAnterior(normalizadas);
        setPastaAnteriorNome(resp.pastaNome || 'Listas Piloto (Ano Anterior)');
        setPastaAnteriorUrl(resp.pastaUrl || '');
        if (!pastaAnteriorInput && resp.pastaListaPilotoAnteriorId) {
          const val = resp.pastaUrl || resp.pastaListaPilotoAnteriorId;
          setPastaAnteriorInput(val);
          localStorage.setItem(STORAGE_KEY_PASTA_PILOTO_ANTERIOR, val);
        }
      } else if (forcarInputUsuario) {
        setTurmasPilotoAnterior([]);
      }
    } catch (err: any) {
      if (forcarInputUsuario) {
        setErroPilotoAnterior(
          err?.message || 'Erro ao carregar Listas Piloto do ano anterior no Google Drive.'
        );
      }
    } finally {
      setCarregandoPilotoAnterior(false);
    }
  }

  async function limparListaPilotoAnoAnterior() {
    setCarregandoPilotoAnterior(true);
    setErroPilotoAnterior('');
    try {
      await gasApi.escanearListasPilotoAnoAnterior('', true);
      setPastaAnteriorInput('');
      setPastaAnteriorNome('');
      setPastaAnteriorUrl('');
      setTurmasPilotoAnterior([]);
      localStorage.removeItem(STORAGE_KEY_PASTA_PILOTO_ANTERIOR);
      sessionStorage.removeItem(SESSION_CACHE_TURMAS_PILOTO_ANTERIOR);
    } catch (err: any) {
      setErroPilotoAnterior(err?.message || 'Erro ao limpar pasta do ano anterior.');
    } finally {
      setCarregandoPilotoAnterior(false);
    }
  }

  async function handleUploadPdfSed(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setCarregandoSed(true);
    setErroSed('');
    setMensagemSucesso('');
    try {
      const extraido = await withGlobalLoading(
        `Lendo relatório SED "${file.name}"...`,
        () => extrairRelatorioSedDeArquivoPdf(file)
      );
      if (!extraido.turmas.length) {
        throw new Error(
          'Nenhuma turma do formato "Alunos por Classe (SED)" foi identificada neste PDF.'
        );
      }
      setArquivoSedNome(file.name);
      setTurmasSed(extraido.turmas);
      setDataRelatorioSed(extraido.dataGeracaoRelatorio);
      setEscolaSed(extraido.escolaNome);
      if (currentSubTab !== 'conferencia') {
        setSubTab('conferencia');
      }
    } catch (err: any) {
      setErroSed(err?.message || 'Falha ao ler o PDF do relatório SED.');
    } finally {
      setCarregandoSed(false);
      e.target.value = '';
    }
  }

  async function handleUploadPdfListaPilotoTeste(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    setCarregandoPiloto(true);
    setErroPiloto('');
    try {
      const novas = await withGlobalLoading(
        `Importando ${files.length} PDF(s) de Lista Piloto...`,
        async () => {
          const lista: TurmaListaPilotoDrive[] = [];
          for (const f of files) {
            const t = await extrairListaPilotoDeArquivoPdfLocal(f);
            lista.push(t);
          }
          return lista;
        }
      );
      const normalizadas = normalizarTurmasPeloNomeDaPlanilha(novas);
      setTurmasPiloto((prev) => {
        const codigosNovos = new Set(normalizadas.map((n) => n.turmaCodigo));
        const filtradas = prev.filter((p) => !codigosNovos.has(p.turmaCodigo));
        const unidas = [...filtradas, ...normalizadas];
        unidas.sort((a, b) =>
          a.turmaExibicao.localeCompare(b.turmaExibicao, 'pt-BR', { numeric: true })
        );
        return unidas;
      });
      if (!pastaNome) {
        setPastaNome('Listas Piloto Importadas via PDF (Modo Conferência Local)');
      }
    } catch (err: any) {
      setErroPiloto(err?.message || 'Falha ao ler o PDF da Lista Piloto.');
    } finally {
      setCarregandoPiloto(false);
      e.target.value = '';
    }
  }

  function atualizarCampoMudanca(
    idComparacao: string,
    idMudanca: string,
    campo: keyof MudancaDetectadaPiloto,
    valor: any
  ) {
    setComparacoes((prev) =>
      prev.map((comp) => {
        if (comp.idComparacao !== idComparacao) return comp;
        const novasMudancas = comp.mudancas.map((m) => {
          if (m.id !== idMudanca) return m;
          const atualizado = { ...m, [campo]: valor };

          if (
            campo === 'dataMovGravar' &&
            m.tipo === 'NOVO_ALUNO' &&
            (!atualizado.situacaoGravar || atualizado.situacaoGravar === 'ATIVO')
          ) {
            const obsAntiga = String(m.observacoesGravar || '');
            if (!obsAntiga || /^MS:\s*\d{0,2}\/?\d{0,2}/i.test(obsAntiga)) {
              const resto = obsAntiga.replace(/^MS:\s*[^|]*(\|\s*)?/i, '').trim();
              atualizado.observacoesGravar = valor
                ? resto
                  ? `MS: ${valor} | ${resto}`
                  : `MS: ${valor}`
                : resto;
            }
          }
          return atualizado;
        });
        return { ...comp, mudancas: novasMudancas };
      })
    );
  }

  useEffect(() => {
    try {
      if (atualizacoesAplicadasLog.length > 0) {
        sessionStorage.setItem(
          SESSION_EDICOES_APLICADAS_PILOTO,
          JSON.stringify(atualizacoesAplicadasLog)
        );
      } else {
        sessionStorage.removeItem(SESSION_EDICOES_APLICADAS_PILOTO);
      }
    } catch {}
  }, [atualizacoesAplicadasLog]);

  function registrarEdicoesAplicadasNoHistorico(novosItens: RegistroEdicaoPilotoAplicada[]) {
    if (!novosItens.length) return;
    setAtualizacoesAplicadasLog((prev) => {
      const mapa = new Map<string, RegistroEdicaoPilotoAplicada>();
      for (const item of prev) {
        mapa.set(item.chaveUnica, item);
      }
      for (const novo of novosItens) {
        const existente = mapa.get(novo.chaveUnica);
        if (existente) {
          mapa.set(novo.chaveUnica, {
            ...novo,
            rmAntes: existente.rmAntes ?? novo.rmAntes,
            situacaoAntes: existente.situacaoAntes ?? novo.situacaoAntes,
            dataMovAntes: existente.dataMovAntes ?? novo.dataMovAntes,
            raAntes: existente.raAntes ?? novo.raAntes,
            imAntes: existente.imAntes ?? novo.imAntes,
            obsAntes: existente.obsAntes ?? novo.obsAntes
          });
        } else {
          mapa.set(novo.chaveUnica, novo);
        }
      }
      return Array.from(mapa.values());
    });
  }

  function limparHistoricoEdicoesAplicadas() {
    if (
      atualizacoesAplicadasLog.length > 0 &&
      !window.confirm(
        `Deseja limpar a lista de ${atualizacoesAplicadasLog.length} alteração(ões) editada(s) para impressão?`
      )
    ) {
      return;
    }
    setAtualizacoesAplicadasLog([]);
    try {
      sessionStorage.removeItem(SESSION_EDICOES_APLICADAS_PILOTO);
    } catch {}
  }

  function imprimirAlteracoesEditadas() {
    if (!atualizacoesAplicadasLog.length) {
      alert('Nenhuma alteração foi aplicada ainda nesta sessão para imprimir.');
      return;
    }

    const gruposMap = new Map<
      string,
      {
        turmaExibicao: string;
        planilhaNome: string;
        professora?: string;
        itens: RegistroEdicaoPilotoAplicada[];
      }
    >();

    for (const item of atualizacoesAplicadasLog) {
      const chaveGrupo = item.turmaExibicao || item.planilhaNome || 'Sem Turma';
      if (!gruposMap.has(chaveGrupo)) {
        gruposMap.set(chaveGrupo, {
          turmaExibicao: item.turmaExibicao,
          planilhaNome: item.planilhaNome,
          professora: item.professora,
          itens: []
        });
      }
      gruposMap.get(chaveGrupo)!.itens.push(item);
    }

    const grupos = Array.from(gruposMap.values()).sort((a, b) =>
      a.turmaExibicao.localeCompare(b.turmaExibicao, 'pt-BR')
    );

    const agora = new Date().toLocaleString('pt-BR');
    const rotuloTipo = (tipo: string) => {
      if (tipo === 'NOVO_ALUNO') return 'ALUNO NOVO';
      if (tipo === 'NOVA_MOVIMENTACAO' || tipo === 'ALTERACAO_SITUACAO') return 'MOVIMENTAÇÃO';
      if (tipo === 'DIVERGENCIA_DADOS') return 'DIVERGÊNCIA / RA';
      return 'EDIÇÃO MANUAL';
    };

    const blocosHtml = grupos
      .map((grupo) => {
        const linhasHtml = grupo.itens
          .slice()
          .sort((a, b) => (a.nr || 999) - (b.nr || 999) || a.nome.localeCompare(b.nome, 'pt-BR'))
          .map(
            (it) => `
              <tr>
                <td class="num">${it.nr || '—'}</td>
                <td>
                  <div class="nome">${escaparHtmlPrint(it.nome)}</div>
                  ${
                    it.dataNascimentoDepois
                      ? `<div class="sub">Nasc.: ${escaparHtmlPrint(it.dataNascimentoDepois)}</div>`
                      : ''
                  }
                </td>
                <td><span class="badge">${escaparHtmlPrint(rotuloTipo(it.tipo))}</span></td>
                <td>${formatarAntesDepoisHtml(it.rmAntes, it.rmDepois)}</td>
                <td>${formatarAntesDepoisHtml(it.situacaoAntes, it.situacaoDepois)}</td>
                <td>${formatarAntesDepoisHtml(it.dataMovAntes, it.dataMovDepois)}</td>
                <td>${formatarAntesDepoisHtml(it.raAntes, it.raDepois)}</td>
                <td>${formatarAntesDepoisHtml(it.imAntes, it.imDepois)}</td>
                <td class="obs">${formatarAntesDepoisHtml(it.obsAntes, it.obsDepois)}</td>
                <td class="hora">${escaparHtmlPrint(it.aplicadoEm)}</td>
              </tr>`
          )
          .join('');

        return `
          <section class="turma-bloco">
            <div class="turma-header">
              <div>
                <strong>${escaparHtmlPrint(grupo.turmaExibicao)}</strong>
                ${
                  grupo.planilhaNome
                    ? `<span class="meta"> &bull; Planilha: ${escaparHtmlPrint(grupo.planilhaNome)}</span>`
                    : ''
                }
                ${
                  grupo.professora
                    ? `<span class="meta"> &bull; Profª: ${escaparHtmlPrint(grupo.professora)}</span>`
                    : ''
                }
              </div>
              <span class="qtd">${grupo.itens.length} alteração(ões)</span>
            </div>
            <table>
              <thead>
                <tr>
                  <th style="width:36px;">N°</th>
                  <th style="width:20%;">Aluno</th>
                  <th style="width:11%;">Tipo</th>
                  <th style="width:7%;">RM</th>
                  <th style="width:10%;">Situação</th>
                  <th style="width:8%;">Data Mov.</th>
                  <th style="width:11%;">RA</th>
                  <th style="width:6%;">IM</th>
                  <th>Observações</th>
                  <th style="width:76px;">Aplicado em</th>
                </tr>
              </thead>
              <tbody>${linhasHtml}</tbody>
            </table>
          </section>`;
      })
      .join('');

    const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <title>Alterações Aplicadas nas Listas Piloto</title>
  <style>
    @page { size: A4 landscape; margin: 12mm; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    body { font-family: Arial, Helvetica, sans-serif; color: #0f172a; margin: 0; font-size: 11px; }
    .doc-header { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #1e293b; padding-bottom: 8px; margin-bottom: 12px; }
    .doc-title { font-size: 16px; font-weight: 800; margin: 0; color: #0f172a; }
    .doc-sub { font-size: 11px; color: #475569; margin-top: 3px; }
    .doc-stats { text-align: right; font-size: 11px; color: #334155; }
    .turma-bloco { margin-bottom: 14px; border: 1px solid #cbd5e1; border-radius: 6px; overflow: hidden; break-inside: avoid; }
    .turma-header { background: #f1f5f9; padding: 6px 10px; display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #cbd5e1; font-size: 12px; }
    .turma-header .meta { font-weight: 400; color: #475569; font-size: 11px; }
    .turma-header .qtd { font-weight: 700; font-size: 10px; background: #e2e8f0; padding: 2px 7px; border-radius: 999px; }
    table { width: 100%; border-collapse: collapse; }
    th, td { border-top: 1px solid #e2e8f0; border-right: 1px solid #e2e8f0; padding: 5px 6px; text-align: left; vertical-align: top; }
    th:last-child, td:last-child { border-right: none; }
    thead th { background: #f8fafc; font-size: 10px; text-transform: uppercase; color: #475569; border-top: none; }
    .num { text-align: center; font-weight: 700; }
    .nome { font-weight: 700; }
    .sub { font-size: 10px; color: #64748b; margin-top: 2px; }
    .badge { display: inline-block; font-size: 9px; font-weight: 700; padding: 2px 5px; border-radius: 4px; background: #e0e7ff; color: #1e1b4b; }
    .old { color: #64748b; text-decoration: line-through; font-size: 10px; }
    .muted { color: #94a3b8; }
    .obs { word-break: break-word; }
    .hora { font-size: 10px; color: #475569; white-space: nowrap; }
    .doc-footer { margin-top: 16px; display: flex; justify-content: space-between; font-size: 10px; color: #475569; border-top: 1px dashed #cbd5e1; padding-top: 8px; }
  </style>
</head>
<body>
  <header class="doc-header">
    <div>
      <h1 class="doc-title">Relatório de Alterações Aplicadas — Listas Piloto</h1>
      <div class="doc-sub">
        ${pastaNome ? `Pasta Drive: <strong>${escaparHtmlPrint(pastaNome)}</strong> &bull; ` : ''}
        Registros atualizados e gravados nas planilhas oficiais
      </div>
    </div>
    <div class="doc-stats">
      <div><strong>${atualizacoesAplicadasLog.length}</strong> registro(s) em <strong>${grupos.length}</strong> turma(s)</div>
      <div>Impresso em: ${escaparHtmlPrint(agora)}</div>
    </div>
  </header>
  ${blocosHtml}
  <footer class="doc-footer">
    <span>Sistema SBF / Gestão de Listas Piloto</span>
    <span>Conferido em: ____/____/______ &nbsp;&nbsp; Responsável: ________________________________________</span>
  </footer>
</body>
</html>`;

    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.setAttribute('aria-hidden', 'true');
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document;
    if (doc && iframe.contentWindow) {
      doc.open();
      doc.write(html);
      doc.close();
      const remover = () => {
        setTimeout(() => {
          if (iframe.parentNode) {
            iframe.parentNode.removeChild(iframe);
          }
        }, 500);
      };
      iframe.contentWindow.addEventListener('afterprint', remover, { once: true });
      setTimeout(() => {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
        setTimeout(remover, 60000);
      }, 150);
    } else {
      if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      const win = window.open('', '_blank', 'width=1024,height=760');
      if (win) {
        win.document.open();
        win.document.write(html);
        win.document.close();
        win.focus();
        win.print();
      } else {
        alert('Não foi possível abrir a janela de impressão neste navegador.');
      }
    }
  }

  function alternarRemocaoExtraPiloto(
    idComparacao: string,
    idExtra: string,
    selecionada: boolean
  ) {
    setComparacoes((prev) =>
      prev.map((comp) => {
        if (comp.idComparacao !== idComparacao) return comp;
        return {
          ...comp,
          extrasNaPiloto: (comp.extrasNaPiloto || []).map((ex) =>
            ex.id === idExtra ? { ...ex, selecionadaParaRemover: selecionada } : ex
          )
        };
      })
    );
  }

  function montarMapasNrSed(comp: ComparacaoTurmaPiloto): {
    mapaNrSedPorRa: Record<string, number>;
    mapaNrSedPorNome: Record<string, number>;
  } {
    const mapaNrSedPorRa: Record<string, number> = {};
    const mapaNrSedPorNome: Record<string, number> = {};
    for (const al of comp.turmaSed?.alunos || []) {
      if (al.nr > 0) {
        if (al.raLimpo) mapaNrSedPorRa[al.raLimpo] = al.nr;
        if (al.nomeNormalizado) mapaNrSedPorNome[al.nomeNormalizado] = al.nr;
      }
    }
    return { mapaNrSedPorRa, mapaNrSedPorNome };
  }

  function contarAtivosElegiveisMs(
    mudancas: MudancaDetectadaPiloto[],
    incluirExistentes: boolean
  ): number {
    return mudancas.filter((m) => {
      const ehAtivo =
        !m.situacaoGravar || normalizarSituacaoEscolar(m.situacaoGravar) === 'ATIVO';
      return ehAtivo && (incluirExistentes || m.tipo === 'NOVO_ALUNO');
    }).length;
  }

  function solicitarAplicacaoAlunoEspecifico(
    comp: ComparacaoTurmaPiloto,
    mudanca: MudancaDetectadaPiloto
  ) {
    if (!comp.turmaPiloto || !comp.turmaPiloto.planilhaId) {
      alert(
        'Esta Lista Piloto foi carregada apenas via PDF local. Para atualizar automaticamente, conecte a pasta do Google Drive com as planilhas Google Sheets.'
      );
      return;
    }
    setModalAplicacaoMs({
      escopo: 'ALUNO',
      titulo: 'Aplicar alteração do aluno',
      subtitulo: `${comp.nomeExibicao} • N° ${mudanca.nr} • ${mudanca.nome}`,
      qtdMudancas: 1,
      qtdAtivosElegiveisMs: contarAtivosElegiveisMs([mudanca], true),
      modo: 'SOMENTE_CORRECOES',
      dataMs: obterDataHojeCurta(),
      comp,
      mudancaUnica: mudanca
    });
  }

  function solicitarAplicacaoDaSala(comp: ComparacaoTurmaPiloto) {
    if (!comp.turmaPiloto || !comp.turmaPiloto.planilhaId) {
      alert(
        'Esta Lista Piloto foi carregada apenas via PDF local. Para atualizar automaticamente, conecte a pasta do Google Drive com as planilhas Google Sheets.'
      );
      return;
    }

    const selecionadas = comp.mudancas.filter((m) => m.selecionada);
    const linhasRemover = (comp.extrasNaPiloto || [])
      .filter((e) => e.selecionadaParaRemover)
      .map((e) => e.linhaPlanilha);
    const precisaOrganizar = Boolean(comp.foraDeOrdemOuComEspacos || linhasRemover.length > 0);

    if (!selecionadas.length && !precisaOrganizar) {
      alert('Selecione ao menos uma alteração para aplicar na planilha.');
      return;
    }

    if (!selecionadas.length) {
      void salvarAtualizacoesDaSalaNoSheets(comp, { incluirMatriculaSuplementar: false });
      return;
    }

    setModalAplicacaoMs({
      escopo: 'SALA',
      titulo: `Aplicar correções da sala — ${comp.nomeExibicao}`,
      subtitulo: `${selecionadas.length} alteração(ões) selecionada(s) nesta sala. A escolha abaixo vale para todo o lote da sala.`,
      qtdMudancas: selecionadas.length,
      qtdAtivosElegiveisMs: contarAtivosElegiveisMs(selecionadas, false),
      modo: 'SOMENTE_CORRECOES',
      dataMs: obterDataHojeCurta(),
      comp
    });
  }

  function solicitarAplicacaoTodasAsSalas() {
    const compsSelecionadas = comparacoes.filter((c) => {
      if (!c.turmaPiloto?.planilhaId || !c.turmaPiloto.editavelNoSheets) return false;
      const temMudancas = c.mudancas.some((m) => m.selecionada);
      const temExtrasRemover = (c.extrasNaPiloto || []).some((e) => e.selecionadaParaRemover);
      return temMudancas || temExtrasRemover || c.foraDeOrdemOuComEspacos;
    });

    if (!compsSelecionadas.length) {
      alert('Nenhuma alteração pendente selecionada em planilhas do Google Sheets.');
      return;
    }

    const todasMudancasSel = compsSelecionadas.flatMap((c) =>
      c.mudancas.filter((m) => m.selecionada)
    );

    if (!todasMudancasSel.length) {
      void salvarTodasAsSalasPendentesNoSheets({ incluirMatriculaSuplementar: false });
      return;
    }

    setModalAplicacaoMs({
      escopo: 'TODAS',
      titulo: 'Aplicar correções em todas as salas pendentes',
      subtitulo: `${todasMudancasSel.length} alteração(ões) em ${compsSelecionadas.length} sala(s). A escolha abaixo vale para o lote inteiro, sem perguntar aluno por aluno.`,
      qtdMudancas: todasMudancasSel.length,
      qtdAtivosElegiveisMs: contarAtivosElegiveisMs(todasMudancasSel, false),
      modo: 'SOMENTE_CORRECOES',
      dataMs: obterDataHojeCurta()
    });
  }

  async function confirmarModalAplicacaoMs() {
    if (!modalAplicacaoMs) return;
    const incluirMs = modalAplicacaoMs.modo === 'COM_MATRICULA_SUPLEMENTAR';
    const dataMsCurta = extrairDiaMesCurto(modalAplicacaoMs.dataMs.trim());

    if (incluirMs && !/^\d{2}\/\d{2}$/.test(dataMsCurta)) {
      alert('Informe uma data válida para a matrícula suplementar no formato DD/MM.');
      return;
    }

    const opcoes: OpcoesAplicacaoPiloto = {
      incluirMatriculaSuplementar: incluirMs,
      dataMatriculaSuplementar: incluirMs ? dataMsCurta : '',
      aplicarEmExistentesAtivos: modalAplicacaoMs.escopo === 'ALUNO'
    };
    const contexto = modalAplicacaoMs;
    setModalAplicacaoMs(null);

    if (contexto.escopo === 'ALUNO' && contexto.comp && contexto.mudancaUnica) {
      await salvarMudancaIndividualNoSheets(contexto.comp, contexto.mudancaUnica, opcoes);
    } else if (contexto.escopo === 'SALA' && contexto.comp) {
      await salvarAtualizacoesDaSalaNoSheets(contexto.comp, opcoes);
    } else if (contexto.escopo === 'TODAS') {
      await salvarTodasAsSalasPendentesNoSheets(opcoes);
    }
  }

  async function salvarMudancaIndividualNoSheets(
    comp: ComparacaoTurmaPiloto,
    mudanca: MudancaDetectadaPiloto,
    opcoes: OpcoesAplicacaoPiloto
  ) {
    if (!comp.turmaPiloto || !comp.turmaPiloto.planilhaId) return;

    const { mapaNrSedPorRa, mapaNrSedPorNome } = montarMapasNrSed(comp);
    const mudancasPreparadas = prepararMudancasParaGravacaoPiloto([mudanca], opcoes);

    setSalvandoMudancaId(mudanca.id);
    setMensagemSucesso('');
    try {
      const resp = await gasApi.aplicarAtualizacoesListaPiloto({
        atualizacoesPorTurma: [
          {
            planilhaId: comp.turmaPiloto.planilhaId,
            nomeAba: comp.turmaPiloto.nomeAba,
            turmaExibicao: comp.nomeExibicao,
            reorganizarPorNr: Boolean(comp.turmaSed),
            linhasRemover: [],
            mapaNrSedPorRa,
            mapaNrSedPorNome,
            mudancas: mudancasPreparadas
          }
        ]
      });

      if (resp?.erros?.length) {
        throw new Error(resp.erros.join('\n'));
      }

      const horarioAgora = new Date().toLocaleTimeString('pt-BR', {
        hour: '2-digit',
        minute: '2-digit'
      });
      const nomeTurma = obterNomeTurmaDaPlanilha(
        comp.turmaPiloto.planilhaNome || comp.nomeExibicao
      );
      const gravada = mudancasPreparadas[0];
      registrarEdicoesAplicadasNoHistorico([
        {
          id: `${comp.idComparacao}-${mudanca.id}-${Date.now()}`,
          chaveUnica: `${nomeTurma}::${gravada.nr}::${normalizarNomeAluno(gravada.nome)}`,
          aplicadoEm: horarioAgora,
          origem: 'CONFERENCIA_SALA',
          turmaExibicao: nomeTurma,
          planilhaNome: comp.turmaPiloto.planilhaNome || comp.nomeExibicao,
          professora: comp.turmaPiloto.professora || '',
          tipo: mudanca.tipo,
          nr: gravada.nr,
          nome: gravada.nome,
          rmAntes: mudanca.rmAtual || '',
          rmDepois: gravada.rm || '',
          situacaoAntes: mudanca.situacaoAtual || '',
          situacaoDepois: gravada.situacao || '',
          dataMovAntes: mudanca.dataMovAtual || '',
          dataMovDepois: gravada.dataMovimentacao || '',
          raAntes: mudanca.raAtual || '',
          raDepois: gravada.ra || '',
          dataNascimentoDepois: gravada.dataNascimento || '',
          imAntes: mudanca.imAtual || '',
          imDepois: gravada.direitoImagem || '',
          obsAntes: mudanca.obsAtual || '',
          obsDepois: gravada.observacoes || '',
          descricaoMudanca: mudanca.descricaoMudanca || ''
        }
      ]);

      const modoTexto = opcoes.incluirMatriculaSuplementar
        ? `com matrícula suplementar (${opcoes.dataMatriculaSuplementar})`
        : 'somente correções';
      setMensagemSucesso(
        `Aluno "${gravada.nome}" aplicado em "${comp.turmaPiloto.planilhaNome}" (${modoTexto})!`
      );
      await carregarListasPilotoDoDrive(false);
    } catch (err: any) {
      alert('Erro ao aplicar alteração do aluno: ' + (err?.message || String(err)));
    } finally {
      setSalvandoMudancaId(null);
    }
  }

  async function salvarAtualizacoesDaSalaNoSheets(
    comp: ComparacaoTurmaPiloto,
    opcoes: OpcoesAplicacaoPiloto = { incluirMatriculaSuplementar: false }
  ) {
    if (!comp.turmaPiloto || !comp.turmaPiloto.planilhaId) {
      alert(
        'Esta Lista Piloto foi carregada apenas via PDF local. Para atualizar automaticamente, conecte a pasta do Google Drive com as planilhas Google Sheets.'
      );
      return;
    }

    const selecionadas = comp.mudancas.filter((m) => m.selecionada);
    const linhasRemover = (comp.extrasNaPiloto || [])
      .filter((e) => e.selecionadaParaRemover)
      .map((e) => e.linhaPlanilha);
    const precisaOrganizar = Boolean(comp.foraDeOrdemOuComEspacos || linhasRemover.length > 0);

    if (!selecionadas.length && !precisaOrganizar) {
      alert('Selecione ao menos uma alteração para aplicar na planilha.');
      return;
    }

    const { mapaNrSedPorRa, mapaNrSedPorNome } = montarMapasNrSed(comp);
    const mudancasPreparadas = prepararMudancasParaGravacaoPiloto(selecionadas, opcoes);

    setSalvandoTurmaId(comp.idComparacao);
    setMensagemSucesso('');
    try {
      const resp = await gasApi.aplicarAtualizacoesListaPiloto({
        atualizacoesPorTurma: [
          {
            planilhaId: comp.turmaPiloto.planilhaId,
            nomeAba: comp.turmaPiloto.nomeAba,
            turmaExibicao: comp.nomeExibicao,
            reorganizarPorNr: Boolean(comp.turmaSed || precisaOrganizar),
            linhasRemover,
            mapaNrSedPorRa,
            mapaNrSedPorNome,
            mudancas: mudancasPreparadas
          }
        ]
      });

      if (resp?.erros?.length) {
        throw new Error(resp.erros.join('\n'));
      }

      const horarioAgora = new Date().toLocaleTimeString('pt-BR', {
        hour: '2-digit',
        minute: '2-digit'
      });
      const nomeTurma = obterNomeTurmaDaPlanilha(
        comp.turmaPiloto.planilhaNome || comp.nomeExibicao
      );
      registrarEdicoesAplicadasNoHistorico(
        selecionadas.map((m, idx) => {
          const gravada = mudancasPreparadas[idx];
          return {
            id: `${comp.idComparacao}-${m.id}-${Date.now()}`,
            chaveUnica: `${nomeTurma}::${gravada.nr}::${normalizarNomeAluno(gravada.nome)}`,
            aplicadoEm: horarioAgora,
            origem: 'CONFERENCIA_SALA',
            turmaExibicao: nomeTurma,
            planilhaNome: comp.turmaPiloto?.planilhaNome || comp.nomeExibicao,
            professora: comp.turmaPiloto?.professora || '',
            tipo: m.tipo,
            nr: gravada.nr,
            nome: gravada.nome,
            rmAntes: m.rmAtual || '',
            rmDepois: gravada.rm || '',
            situacaoAntes: m.situacaoAtual || '',
            situacaoDepois: gravada.situacao || '',
            dataMovAntes: m.dataMovAtual || '',
            dataMovDepois: gravada.dataMovimentacao || '',
            raAntes: m.raAtual || '',
            raDepois: gravada.ra || '',
            dataNascimentoDepois: gravada.dataNascimento || '',
            imAntes: m.imAtual || '',
            imDepois: gravada.direitoImagem || '',
            obsAntes: m.obsAtual || '',
            obsDepois: gravada.observacoes || '',
            descricaoMudanca: m.descricaoMudanca || ''
          };
        })
      );

      const detalhesAcao: string[] = [];
      if (selecionadas.length > 0) {
        detalhesAcao.push(
          opcoes.incluirMatriculaSuplementar
            ? `${selecionadas.length} registro(s) atualizado(s) com MS ${opcoes.dataMatriculaSuplementar}`
            : `${selecionadas.length} registro(s) atualizado(s) (somente correções)`
        );
      }
      if (linhasRemover.length > 0) detalhesAcao.push(`${linhasRemover.length} linha(s) excedente(s)/duplicada(s) limpa(s)`);
      if (comp.turmaSed || precisaOrganizar) detalhesAcao.push('lista organizada por N°');

      setMensagemSucesso(
        `Planilha "${comp.turmaPiloto.planilhaNome}" atualizada com sucesso no Google Sheets (${detalhesAcao.join(', ')})!`
      );
      await carregarListasPilotoDoDrive(false);
    } catch (err: any) {
      alert('Erro ao atualizar planilha: ' + (err?.message || String(err)));
    } finally {
      setSalvandoTurmaId(null);
    }
  }

  async function salvarTodasAsSalasPendentesNoSheets(
    opcoes: OpcoesAplicacaoPiloto = { incluirMatriculaSuplementar: false }
  ) {
    const compsSelecionadas = comparacoes.filter((c) => {
      if (!c.turmaPiloto?.planilhaId || !c.turmaPiloto.editavelNoSheets) return false;
      const temMudancas = c.mudancas.some((m) => m.selecionada);
      const temExtrasRemover = (c.extrasNaPiloto || []).some((e) => e.selecionadaParaRemover);
      return temMudancas || temExtrasRemover || c.foraDeOrdemOuComEspacos;
    });

    const preparadasPorComp = compsSelecionadas.map((c) => {
      const selecionadas = c.mudancas.filter((m) => m.selecionada);
      return {
        comp: c,
        selecionadas,
        preparadas: prepararMudancasParaGravacaoPiloto(selecionadas, opcoes)
      };
    });

    const lotes = preparadasPorComp.map(({ comp: c, preparadas }) => {
      const { mapaNrSedPorRa, mapaNrSedPorNome } = montarMapasNrSed(c);
      const linhasRemover = (c.extrasNaPiloto || [])
        .filter((e) => e.selecionadaParaRemover)
        .map((e) => e.linhaPlanilha);
      return {
        planilhaId: c.turmaPiloto!.planilhaId,
        nomeAba: c.turmaPiloto!.nomeAba,
        turmaExibicao: c.nomeExibicao,
        reorganizarPorNr: Boolean(c.turmaSed || c.foraDeOrdemOuComEspacos || linhasRemover.length > 0),
        linhasRemover,
        mapaNrSedPorRa,
        mapaNrSedPorNome,
        mudancas: preparadas
      };
    });

    if (!lotes.length) {
      alert('Nenhuma alteração pendente selecionada em planilhas do Google Sheets.');
      return;
    }

    setSalvandoTodas(true);
    setMensagemSucesso('');
    try {
      const resp = await gasApi.aplicarAtualizacoesListaPiloto({
        atualizacoesPorTurma: lotes
      });
      if (resp?.erros?.length) {
        alert('Algumas turmas apresentaram aviso:\n' + resp.erros.join('\n'));
      }

      const horarioAgora = new Date().toLocaleTimeString('pt-BR', {
        hour: '2-digit',
        minute: '2-digit'
      });
      const registrosLote: RegistroEdicaoPilotoAplicada[] = [];
      for (const { comp: c, selecionadas, preparadas } of preparadasPorComp) {
        const nomeTurma = obterNomeTurmaDaPlanilha(c.turmaPiloto?.planilhaNome || c.nomeExibicao);
        selecionadas.forEach((m, idx) => {
          const gravada = preparadas[idx];
          registrosLote.push({
            id: `${c.idComparacao}-${m.id}-${Date.now()}`,
            chaveUnica: `${nomeTurma}::${gravada.nr}::${normalizarNomeAluno(gravada.nome)}`,
            aplicadoEm: horarioAgora,
            origem: 'CONFERENCIA_LOTE',
            turmaExibicao: nomeTurma,
            planilhaNome: c.turmaPiloto?.planilhaNome || c.nomeExibicao,
            professora: c.turmaPiloto?.professora || '',
            tipo: m.tipo,
            nr: gravada.nr,
            nome: gravada.nome,
            rmAntes: m.rmAtual || '',
            rmDepois: gravada.rm || '',
            situacaoAntes: m.situacaoAtual || '',
            situacaoDepois: gravada.situacao || '',
            dataMovAntes: m.dataMovAtual || '',
            dataMovDepois: gravada.dataMovimentacao || '',
            raAntes: m.raAtual || '',
            raDepois: gravada.ra || '',
            dataNascimentoDepois: gravada.dataNascimento || '',
            imAntes: m.imAtual || '',
            imDepois: gravada.direitoImagem || '',
            obsAntes: m.obsAtual || '',
            obsDepois: gravada.observacoes || '',
            descricaoMudanca: m.descricaoMudanca || ''
          });
        });
      }
      registrarEdicoesAplicadasNoHistorico(registrosLote);

      const modoTexto = opcoes.incluirMatriculaSuplementar
        ? `com matrícula suplementar (${opcoes.dataMatriculaSuplementar})`
        : 'somente correções';
      setMensagemSucesso(
        `Atualização em lote concluída (${modoTexto})! ${lotes.length} Lista(s) Piloto atualizada(s) no Google Drive.`
      );
      await carregarListasPilotoDoDrive(false);
    } catch (err: any) {
      alert('Erro na atualização em lote: ' + (err?.message || String(err)));
    } finally {
      setSalvandoTodas(false);
    }
  }

  // Abrir editor inline para um aluno na sub-aba Procurar Aluno
  function abrirEdicaoDiretaAluno(turma: TurmaListaPilotoDrive, aluno: any) {
    const key = `${turma.idUnico}::${aluno.linhaPlanilha}::${aluno.nr}`;
    if (alunoEmEdicaoKey === key) {
      setAlunoEmEdicaoKey(null);
      setFormEdicaoAluno(null);
      return;
    }
    setAlunoEmEdicaoKey(key);
    setFormEdicaoAluno({
      planilhaId: turma.planilhaId,
      nomeAba: turma.nomeAba,
      turmaExibicao: obterNomeTurmaDaPlanilha(turma.planilhaNome || turma.turmaExibicao),
      linhaPlanilha: aluno.linhaPlanilha,
      nr: aluno.nr,
      rm: aluno.rm || '',
      nome: aluno.nome || '',
      situacao: aluno.situacao || '',
      dataMovimentacao: aluno.dataMovimentacao || '',
      dataNascimento: aluno.dataNascimento || '',
      ra: aluno.ra || '',
      direitoImagem: aluno.direitoImagem || '',
      observacoes: aluno.observacoes || '',
      antes: {
        rm: aluno.rm || '',
        nome: aluno.nome || '',
        situacao: aluno.situacao || '',
        dataMovimentacao: aluno.dataMovimentacao || '',
        ra: aluno.ra || '',
        direitoImagem: aluno.direitoImagem || '',
        observacoes: aluno.observacoes || ''
      }
    });
  }

  async function salvarEdicaoDiretaAlunoNoSheets() {
    if (!formEdicaoAluno) return;
    if (!formEdicaoAluno.planilhaId) {
      alert(
        'Esta Lista Piloto foi carregada apenas via PDF local. Conecte a pasta do Google Drive para salvar alterações diretamente na planilha Google Sheets.'
      );
      return;
    }

    setSalvandoEdicaoAluno(true);
    setMensagemSucesso('');
    try {
      const resp = await gasApi.aplicarAtualizacoesListaPiloto({
        atualizacoesPorTurma: [
          {
            planilhaId: formEdicaoAluno.planilhaId,
            nomeAba: formEdicaoAluno.nomeAba,
            turmaExibicao: formEdicaoAluno.turmaExibicao,
            mudancas: [
              {
                modoEdicaoManual: true,
                linhaPlanilha: formEdicaoAluno.linhaPlanilha,
                nr: formEdicaoAluno.nr,
                nome: formEdicaoAluno.nome,
                rm: formEdicaoAluno.rm,
                situacao: formEdicaoAluno.situacao,
                dataMovimentacao: formEdicaoAluno.dataMovimentacao,
                dataNascimento: formEdicaoAluno.dataNascimento,
                ra: formEdicaoAluno.ra,
                direitoImagem: formEdicaoAluno.direitoImagem,
                observacoes: formEdicaoAluno.observacoes
              }
            ]
          }
        ]
      });

      if (resp?.erros?.length) {
        throw new Error(resp.erros.join('\n'));
      }

      const horarioAgora = new Date().toLocaleTimeString('pt-BR', {
        hour: '2-digit',
        minute: '2-digit'
      });
      registrarEdicoesAplicadasNoHistorico([
        {
          id: `EDICAO-${formEdicaoAluno.planilhaId}-${formEdicaoAluno.nr}-${Date.now()}`,
          chaveUnica: `${formEdicaoAluno.turmaExibicao}::${formEdicaoAluno.nr}::${normalizarNomeAluno(formEdicaoAluno.nome)}`,
          aplicadoEm: horarioAgora,
          origem: 'EDICAO_DIRETA',
          turmaExibicao: formEdicaoAluno.turmaExibicao,
          planilhaNome: formEdicaoAluno.turmaExibicao,
          tipo: 'EDICAO_MANUAL',
          nr: formEdicaoAluno.nr,
          nome: formEdicaoAluno.nome,
          rmAntes: formEdicaoAluno.antes?.rm || '',
          rmDepois: formEdicaoAluno.rm || '',
          situacaoAntes: formEdicaoAluno.antes?.situacao || '',
          situacaoDepois: formEdicaoAluno.situacao || '',
          dataMovAntes: formEdicaoAluno.antes?.dataMovimentacao || '',
          dataMovDepois: formEdicaoAluno.dataMovimentacao || '',
          raAntes: formEdicaoAluno.antes?.ra || '',
          raDepois: formEdicaoAluno.ra || '',
          dataNascimentoDepois: formEdicaoAluno.dataNascimento || '',
          imAntes: formEdicaoAluno.antes?.direitoImagem || '',
          imDepois: formEdicaoAluno.direitoImagem || '',
          obsAntes: formEdicaoAluno.antes?.observacoes || '',
          obsDepois: formEdicaoAluno.observacoes || ''
        }
      ]);

      setMensagemSucesso(
        `Dados do aluno "${formEdicaoAluno.nome}" atualizados com sucesso na Lista Piloto (${formEdicaoAluno.turmaExibicao})!`
      );
      setAlunoEmEdicaoKey(null);
      setFormEdicaoAluno(null);
      await carregarListasPilotoDoDrive(false);
    } catch (err: any) {
      alert('Erro ao salvar alteração do aluno: ' + (err?.message || String(err)));
    } finally {
      setSalvandoEdicaoAluno(false);
    }
  }

  function copiarTexto(texto: string, rotulo: string) {
    if (!navigator?.clipboard?.writeText) return;
    navigator.clipboard
      .writeText(texto)
      .then(() => {
        setCopiadoTexto(rotulo);
        setTimeout(() => setCopiadoTexto(''), 2000);
      })
      .catch(() => {});
  }

  const comparacoesFiltradas = useMemo(() => {
    return comparacoes.filter((c) => {
      if (filtroStatusSala === 'COM_ALTERACOES' && c.statusSala !== 'COM_ALTERACOES') {
        return false;
      }
      if (filtroStatusSala === 'OK_SEM_ALTERACAO' && c.statusSala !== 'OK_SEM_ALTERACAO') {
        return false;
      }
      if (buscaTurmaOuAluno.trim()) {
        const termo = buscaTurmaOuAluno.trim().toUpperCase();
        const matchTurma =
          c.nomeExibicao.toUpperCase().includes(termo) ||
          (c.turmaPiloto?.planilhaNome || '').toUpperCase().includes(termo) ||
          (c.turmaSed?.turmaSed || '').toUpperCase().includes(termo);
        const matchMudanca = c.mudancas.some(
          (m) =>
            m.nome.toUpperCase().includes(termo) ||
            m.raFormatadoSed.toUpperCase().includes(termo) ||
            m.situacaoSed.toUpperCase().includes(termo)
        );
        const matchAlunoGeral =
          c.turmaPiloto?.alunos.some((a) => a.nome.toUpperCase().includes(termo)) ||
          c.turmaSed?.alunos.some((a) => a.nome.toUpperCase().includes(termo));
        return Boolean(matchTurma || matchMudanca || matchAlunoGeral);
      }
      return true;
    });
  }, [comparacoes, filtroStatusSala, buscaTurmaOuAluno]);

  // Base enriquecida para a Sub-aba "Procurar Aluno"
  const todosAlunosEnriquecidos = useMemo(() => {
    const lista: Array<{
      turma: TurmaListaPilotoDrive;
      nomeTurmaExibicao: string;
      turmaCodigo: string;
      horarioPadrao: string;
      aluno: any;
      infoBolsa: InfoBolsaAlunoCruzamento | null;
      tagsPresentes: TagObservacaoPiloto[];
    }> = [];

    for (const t of turmasPiloto) {
      const nomeTurma = obterNomeTurmaDaPlanilha(t.planilhaNome || t.turmaExibicao);
      const codigoTurma = extrairCodigoCanonicoTurma(t.planilhaNome || nomeTurma);
      const ehTarde = /\b(TARDE|VESPERTINO|13:00)\b/i.test(`${nomeTurma} ${t.horarios || ''}`);
      const horarioPadrao = t.horarios || (ehTarde ? '13:00 às 17:40' : '07:00 às 11:40');

      for (const a of t.alunos) {
        const infoBolsa = mapaBolsaPorNomeNormalizado.get(a.nomeNormalizado) || null;
        const tagsPresentes = tagsObsConfig.filter((tg) =>
          observacaoContemTag(a.observacoes || '', tg.sigla)
        );
        lista.push({
          turma: t,
          nomeTurmaExibicao: nomeTurma,
          turmaCodigo: codigoTurma,
          horarioPadrao,
          aluno: a,
          infoBolsa,
          tagsPresentes
        });
      }
    }
    return lista;
  }, [turmasPiloto, mapaBolsaPorNomeNormalizado, tagsObsConfig]);

  const alunosFiltradosProcurarTodos = useMemo(() => {
    const q = termoProcurarAluno.trim().toUpperCase();
    return todosAlunosEnriquecidos.filter((item) => {
      // 1. Filtro por Ano / Série (ex: Todos do 1º Ano, Pré-Escola, AEE)
      if (filtroAnoSerie !== 'TODOS') {
        if (filtroAnoSerie === 'PRE' && !item.turmaCodigo.startsWith('PRE_')) return false;
        if (
          filtroAnoSerie === 'AEE' &&
          !(item.turmaCodigo.startsWith('AEE_') || item.turmaCodigo === 'AEE')
        ) {
          return false;
        }
        if (
          filtroAnoSerie.startsWith('FUND_') &&
          !item.turmaCodigo.startsWith(filtroAnoSerie)
        ) {
          return false;
        }
      }

      // 2. Filtro por Sala / Turma específica
      if (filtroSalaEspecifica !== 'TODAS' && item.turma.idUnico !== filtroSalaEspecifica) {
        return false;
      }

      // 3. Filtro por Transporte / Peruas Escolares / Saída (@, TEG, TIO TIAGO, TIO ZEZINHO, Deficiência, etc.)
      if (filtroTransporteObs !== 'TODOS') {
        const obsUpper = String(item.aluno.observacoes || '').toUpperCase();
        if (filtroTransporteObs === 'TODAS_PERUAS') {
          const peruas = tagsObsConfig.filter((t) => t.categoria === 'PERUA');
          const usaAlgumaPerua =
            peruas.some((p) => observacaoContemTag(obsUpper, p.sigla)) ||
            /\b(TIO|TIA|PERUA)\b/i.test(obsUpper);
          if (!usaAlgumaPerua) return false;
        } else if (filtroTransporteObs === 'COM_DEFICIENCIA') {
          const ehTurmaAee = item.turmaCodigo.startsWith('AEE_');
          const temMarcadorDef =
            /\b(AUTISTA|AUTISMO|INTELECTUAL|MULTIPLA|MÚLTIPLA|DOWN|BAIXA\s*VISAO|BAIXA\s*VISÃO|SURDEZ|FISICA|FÍSICA|DEFICIENCIA|DEFICIÊNCIA|DEF\.|PCD|AEE|LAUDO|SINDROME|SÍNDROME|AUDITIV|VISUAL|TEA|TDAH)\b/i.test(
              obsUpper
            );
          if (!ehTurmaAee && !temMarcadorDef) {
            return false;
          }
        } else if (filtroTransporteObs.startsWith('TAG::')) {
          const siglaAlvo = filtroTransporteObs.replace('TAG::', '');
          if (!observacaoContemTag(obsUpper, siglaAlvo)) return false;
        }
      }

      // 4. Filtro por Situação / Bolsa Família
      if (filtroBolsaProcurar === 'BOLSA_FAMILIA' && !item.infoBolsa) return false;
      if (
        filtroBolsaProcurar === 'APENAS_ATIVOS' &&
        item.aluno.situacaoNormalizada !== 'ATIVO'
      ) {
        return false;
      }
      if (
        filtroBolsaProcurar === 'APENAS_MOVIMENTADOS' &&
        item.aluno.situacaoNormalizada === 'ATIVO'
      ) {
        return false;
      }

      // 5. Busca por texto livre
      if (!q) return true;
      return (
        item.aluno.nome.toUpperCase().includes(q) ||
        item.aluno.ra.toUpperCase().includes(q) ||
        item.aluno.rm.toUpperCase().includes(q) ||
        item.nomeTurmaExibicao.toUpperCase().includes(q) ||
        (item.infoBolsa?.nis || '').toUpperCase().includes(q) ||
        String(item.aluno.observacoes || '')
          .toUpperCase()
          .includes(q)
      );
    });
  }, [
    todosAlunosEnriquecidos,
    termoProcurarAluno,
    filtroAnoSerie,
    filtroSalaEspecifica,
    filtroTransporteObs,
    filtroBolsaProcurar,
    tagsObsConfig
  ]);

  const alunosFiltradosProcurar = useMemo(
    () => alunosFiltradosProcurarTodos.slice(0, 120),
    [alunosFiltradosProcurarTodos]
  );

  function obterDescricaoFiltrosAtivos(): string {
    const partes: string[] = [];
    if (filtroAnoSerie !== 'TODOS') {
      const mapaAno: Record<string, string> = {
        PRE: 'Pré-Escola / Infantil',
        AEE: 'AEE / Educação Especial',
        FUND_1: '1º Ano',
        FUND_2: '2º Ano',
        FUND_3: '3º Ano',
        FUND_4: '4º Ano',
        FUND_5: '5º Ano'
      };
      partes.push(`Etapa/Ano: ${mapaAno[filtroAnoSerie] || filtroAnoSerie}`);
    }
    if (filtroSalaEspecifica !== 'TODAS') {
      const tSel = turmasPiloto.find((t) => t.idUnico === filtroSalaEspecifica);
      if (tSel) {
        partes.push(`Turma: ${obterNomeTurmaDaPlanilha(tSel.planilhaNome || tSel.turmaExibicao)}`);
      }
    }
    if (filtroTransporteObs !== 'TODOS') {
      if (filtroTransporteObs === 'TODAS_PERUAS') {
        partes.push('Filtro: Todas as Peruas');
      } else if (filtroTransporteObs === 'COM_DEFICIENCIA') {
        partes.push('Filtro: Alunos com Deficiência / AEE');
      } else if (filtroTransporteObs.startsWith('TAG::')) {
        const sigla = filtroTransporteObs.replace('TAG::', '');
        const tag = tagsObsConfig.find((t) => t.sigla === sigla);
        partes.push(`Filtro: ${tag ? tag.rotulo : sigla}`);
      }
    }
    if (filtroBolsaProcurar === 'APENAS_ATIVOS') partes.push('Situação: Apenas Ativos');
    if (filtroBolsaProcurar === 'APENAS_MOVIMENTADOS') partes.push('Situação: Movimentados');
    if (filtroBolsaProcurar === 'BOLSA_FAMILIA') partes.push('Bolsa Família');
    if (termoProcurarAluno.trim()) partes.push(`Busca: "${termoProcurarAluno.trim()}"`);
    return partes.length > 0 ? partes.join(' • ') : 'Todos os Alunos da Lista Piloto';
  }

  function imprimirListaFiltrada() {
    if (alunosFiltradosProcurarTodos.length === 0) return;

    const escapeHtml = (v: any) =>
      String(v ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

    const tituloFiltro = obterDescricaoFiltrosAtivos();
    const dataHora = new Date().toLocaleString('pt-BR');
    const linhasHtml = alunosFiltradosProcurarTodos
      .map(
        (item, idx) => `
          <tr>
            <td style="text-align:center;">${idx + 1}</td>
            <td><strong>${escapeHtml(item.nomeTurmaExibicao)}</strong></td>
            <td style="text-align:center;">${escapeHtml(item.aluno.nr || '-')}</td>
            <td><strong>${escapeHtml(item.aluno.nome)}</strong></td>
            <td style="font-family:monospace;">${escapeHtml(item.aluno.ra || '-')}</td>
            <td style="text-align:center;">${escapeHtml(item.aluno.dataNascimento || '-')}</td>
            <td style="text-align:center;">${escapeHtml(item.aluno.situacao || 'ATIVO')}</td>
            <td>${escapeHtml(item.aluno.observacoes || '-')}</td>
          </tr>
        `
      )
      .join('');

    const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <title>Lista Filtrada - ${escapeHtml(tituloFiltro)}</title>
  <style>
    @page { size: A4 landscape; margin: 12mm; }
    body { font-family: Arial, Helvetica, sans-serif; color: #0f172a; margin: 0; font-size: 11px; }
    .topo { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #0f172a; padding-bottom: 8px; margin-bottom: 10px; }
    .topo h1 { margin: 0; font-size: 15px; text-transform: uppercase; }
    .topo .sub { font-size: 11px; color: #334155; margin-top: 3px; }
    .meta { text-align: right; font-size: 10px; color: #475569; }
    .filtro-bar { background: #f1f5f9; border: 1px solid #cbd5e1; border-radius: 6px; padding: 6px 10px; margin-bottom: 10px; font-size: 11px; }
    table { width: 100%; border-collapse: collapse; }
    th, td { border: 1px solid #cbd5e1; padding: 5px 6px; text-align: left; vertical-align: top; }
    th { background: #e2e8f0; font-size: 10px; text-transform: uppercase; }
    tr:nth-child(even) { background: #f8fafc; }
    .rodape { margin-top: 10px; font-size: 10px; color: #64748b; display: flex; justify-content: space-between; }
  </style>
</head>
<body>
  <div class="topo">
    <div>
      <h1>${escapeHtml(escolaNome || 'Unidade Escolar')} — Relação de Alunos (${escapeHtml(anoReferencia || new Date().getFullYear())})</h1>
      <div class="sub">Lista Piloto • Relatório por Filtro</div>
    </div>
    <div class="meta">
      <div>Emitido em: ${escapeHtml(dataHora)}</div>
      <div><strong>Total: ${alunosFiltradosProcurarTodos.length} aluno(s)</strong></div>
    </div>
  </div>
  <div class="filtro-bar"><strong>Critério aplicado:</strong> ${escapeHtml(tituloFiltro)}</div>
  <table>
    <thead>
      <tr>
        <th style="width:28px;text-align:center;">#</th>
        <th style="width:110px;">Turma</th>
        <th style="width:32px;text-align:center;">Nr</th>
        <th>Nome do Aluno</th>
        <th style="width:105px;">R.A.</th>
        <th style="width:76px;text-align:center;">Nascimento</th>
        <th style="width:72px;text-align:center;">Situação</th>
        <th>Observações / Transporte / Deficiência</th>
      </tr>
    </thead>
    <tbody>${linhasHtml}</tbody>
  </table>
  <div class="rodape">
    <span>Sistema Gestão Escolar</span>
    <span>Total listado: ${alunosFiltradosProcurarTodos.length} aluno(s)</span>
  </div>
  <script>window.onload = function(){ window.print(); };</script>
</body>
</html>`;

    const win = window.open('', '_blank', 'width=1100,height=780');
    if (!win) {
      alert('Permita pop-ups no navegador para abrir a visualização de impressão.');
      return;
    }
    win.document.open();
    win.document.write(html);
    win.document.close();
  }

  function abrirModalCriarListaPiloto(turmaSedInicial?: TurmaRelatorioSed) {
    if (!turmasSed.length) {
      alert('Carregue primeiro o PDF "Alunos por Classe" da SED para criar uma Lista Piloto.');
      return;
    }
    const alvo =
      turmaSedInicial ||
      turmasSed.find((ts) => !construirPreviaListaPilotoDeSed(ts, turmasPiloto).jaExiste) ||
      turmasSed[0];
    const previa = construirPreviaListaPilotoDeSed(alvo, turmasPiloto, {
      anoLetivo: String(alvo.anoLetivo || anoReferencia || new Date().getFullYear())
    });
    setModalCriarLista({
      turmaSedKey: `${alvo.nrClasse}::${alvo.turmaCodigo}`,
      turmaSed: alvo,
      nomePlanilha: previa.nomePlanilha,
      periodo: previa.periodo,
      horarios: previa.horarios,
      sala: previa.sala,
      professora: previa.professora,
      anoLetivo: previa.anoLetivo,
      nrClasse: previa.nrClasse,
      previa
    });
  }

  function atualizarModalCriarLista(
    campos: Partial<{
      turmaSed: TurmaRelatorioSed;
      nomePlanilha: string;
      periodo: PeriodoListaPiloto;
      horarios: string;
      sala: string;
      professora: string;
      anoLetivo: string;
      nrClasse: string;
    }>
  ) {
    setModalCriarLista((prev) => {
      if (!prev) return null;
      const turmaAlvo = campos.turmaSed || prev.turmaSed;
      const trocouTurma = Boolean(campos.turmaSed && campos.turmaSed !== prev.turmaSed);
      const periodoProx = campos.periodo ?? (trocouTurma ? undefined : prev.periodo);
      const horariosProx =
        campos.horarios !== undefined
          ? campos.horarios
          : campos.periodo
          ? obterHorarioPadraoPeriodo(campos.periodo)
          : trocouTurma
          ? undefined
          : prev.horarios;

      const previa = construirPreviaListaPilotoDeSed(turmaAlvo, turmasPiloto, {
        periodo: periodoProx,
        horarios: horariosProx,
        sala: campos.sala !== undefined ? campos.sala : trocouTurma ? undefined : prev.sala,
        professora:
          campos.professora !== undefined
            ? campos.professora
            : trocouTurma
            ? ''
            : prev.professora,
        anoLetivo:
          campos.anoLetivo !== undefined
            ? campos.anoLetivo
            : trocouTurma
            ? String(turmaAlvo.anoLetivo || anoReferencia || new Date().getFullYear())
            : prev.anoLetivo,
        nrClasse:
          campos.nrClasse !== undefined
            ? campos.nrClasse
            : trocouTurma
            ? undefined
            : prev.nrClasse,
        nomePlanilha:
          campos.nomePlanilha !== undefined
            ? campos.nomePlanilha
            : trocouTurma
            ? undefined
            : prev.nomePlanilha
      });

      return {
        turmaSedKey: `${turmaAlvo.nrClasse}::${turmaAlvo.turmaCodigo}`,
        turmaSed: turmaAlvo,
        nomePlanilha: previa.nomePlanilha,
        periodo: previa.periodo,
        horarios: previa.horarios,
        sala: previa.sala,
        professora: previa.professora,
        anoLetivo: previa.anoLetivo,
        nrClasse: previa.nrClasse,
        previa
      };
    });
  }

  function abrirModalEditarDadosTurma(
    turma: TurmaListaPilotoDrive,
    nrClasseSugestao?: string
  ) {
    const meta = obterMetadadosEfetivosTurma(turma, metadadosTurmasMap, {
      nrClasseFallback: nrClasseSugestao,
      anoLetivoFallback: String(anoReferencia || new Date().getFullYear())
    });
    setModalEditarDadosTurma({
      turma,
      nrClasse: meta.nrClasse,
      sala: meta.sala,
      professora: meta.professora,
      periodo: meta.periodo,
      horarios: meta.horarios,
      anoLetivo: meta.anoLetivo
    });
  }

  async function salvarDadosDaTurmaModal(e: React.FormEvent) {
    e.preventDefault();
    if (!modalEditarDadosTurma) return;
    const { turma } = modalEditarDadosTurma;
    const contexto = `${turma.planilhaNome || ''} ${turma.turmaExibicao || ''}`;
    const limpo = sanitizarMetadadosTurma(
      {
        nrClasse: modalEditarDadosTurma.nrClasse,
        sala: modalEditarDadosTurma.sala,
        professora: modalEditarDadosTurma.professora,
        periodo: modalEditarDadosTurma.periodo,
        horarios: modalEditarDadosTurma.horarios,
        anoLetivo: modalEditarDadosTurma.anoLetivo
      },
      contexto
    );

    const chave = gerarChaveMetadadosTurma(turma);
    setSalvandoMetadadosTurma(true);
    setMensagemSucesso('');
    try {
      // 1. Persiste localmente de imediato (garante disponibilidade mesmo offline ou em PDF local)
      const mapaAtualizado = salvarMetadadosTurmaLocal(chave, limpo);
      setMetadadosTurmasMap(mapaAtualizado);

      // 2. Persiste também na planilha Google Sheets + ScriptProperties quando conectada ao Drive
      if (turma.planilhaId) {
        await gasApi.salvarMetadadosListaPiloto({
          planilhaId: turma.planilhaId,
          nomeAba: turma.nomeAba,
          turmaCodigo: turma.turmaCodigo,
          classe: obterNomeTurmaDaPlanilha(turma.planilhaNome || turma.turmaExibicao),
          ...limpo
        });
      }

      // 3. Atualiza o estado em memória para refletir imediatamente nas telas e na impressão A4
      setTurmasPiloto((prev) =>
        prev.map((t) => (t.idUnico === turma.idUnico ? aplicarMetadadosNaTurma(t, limpo) : t))
      );

      setModalEditarDadosTurma(null);
      setMensagemSucesso(
        `Dados da turma "${obterNomeTurmaDaPlanilha(turma.planilhaNome || turma.turmaExibicao)}" salvos${
          limpo.nrClasse ? ` (NR CLASSE: ${limpo.nrClasse})` : ''
        }!`
      );
    } catch (err: any) {
      alert(
        'Os dados foram salvos neste navegador, mas houve aviso ao gravar no Google Drive: ' +
          (err?.message || String(err))
      );
      setTurmasPiloto((prev) =>
        prev.map((t) => (t.idUnico === turma.idUnico ? aplicarMetadadosNaTurma(t, limpo) : t))
      );
      setModalEditarDadosTurma(null);
    } finally {
      setSalvandoMetadadosTurma(false);
    }
  }

  async function confirmarCriacaoListaPilotoNoDrive() {
    if (!modalCriarLista) return;
    if (modalCriarLista.previa.jaExiste) {
      alert(
        `Já existe uma Lista Piloto para "${modalCriarLista.previa.turmaExistente?.planilhaNome || modalCriarLista.previa.classe}". Utilize a conferência/atualização para não sobrescrever os dados da escola.`
      );
      return;
    }

    setCriandoListaPiloto(true);
    setMensagemSucesso('');
    try {
      const payload = montarPayloadCriarListaPilotoSed(
        modalCriarLista.previa,
        pastaInput.trim()
      );
      const resp = await gasApi.criarListaPilotoDeSed(payload);
      if (resp?.jaExiste) {
        alert(
          resp.mensagem ||
            'Já existe uma Lista Piloto para esta turma no Drive. Nenhuma planilha foi sobrescrita.'
        );
        await carregarListasPilotoDoDrive(false, { blocking: true });
        return;
      }
      if (!resp?.ok) {
        throw new Error(resp?.mensagem || 'Não foi possível criar a Lista Piloto no Drive.');
      }

      setModalCriarLista(null);
      setMensagemSucesso(
        `Lista Piloto "${resp.planilhaNome || payload.nomePlanilha}" criada com sucesso no Google Drive (${resp.totalAlunos || payload.alunos.length} alunos; RM, IM e Observações vazios para preenchimento da escola)!`
      );
      await carregarListasPilotoDoDrive(false, { blocking: true });
    } catch (err: any) {
      alert('Erro ao criar Lista Piloto: ' + (err?.message || String(err)));
    } finally {
      setCriandoListaPiloto(false);
    }
  }

  function handleImprimirTurmaPiloto(
    turma: TurmaListaPilotoDrive,
    nrClasseExtra?: string
  ) {
    const dados = construirDadosImpressaoDeTurmaPiloto(turma, {
      nrClasse: nrClasseExtra,
      anoLetivoFallback: String(anoReferencia || new Date().getFullYear()),
      metadadosSalvosMapa: metadadosTurmasMap
    });
    imprimirListaPilotoA4(dados);
  }

  function handleImprimirComparacao(comp: ComparacaoTurmaPiloto) {
    if (comp.turmaPiloto) {
      handleImprimirTurmaPiloto(comp.turmaPiloto, comp.turmaSed?.nrClasse);
      return;
    }
    if (comp.turmaSed) {
      const previa = construirPreviaListaPilotoDeSed(comp.turmaSed, turmasPiloto, {
        anoLetivo: String(comp.turmaSed.anoLetivo || anoReferencia || new Date().getFullYear())
      });
      imprimirListaPilotoA4(construirDadosImpressaoDePrevia(previa));
    }
  }

  const turmaAtivaDetalhe = useMemo(() => {
    return (
      turmasPiloto.find((t) => t.idUnico === turmaSelecionadaConsulta) || turmasPiloto[0] || null
    );
  }, [turmasPiloto, turmaSelecionadaConsulta]);

  return (
    <div className="space-y-5 pb-12">
      {/* Barra Contextual de Ações (exibida quando há PDF SED carregado, edições ou pendências) */}
      {(turmasSed.length > 0 ||
        atualizacoesAplicadasLog.length > 0 ||
        resumo.totalSelecionadasParaGravar > 0) && (
        <div className="bg-white rounded-xl border border-slate-200 px-4 py-2.5 flex flex-wrap items-center justify-end gap-2 shadow-xs">
          {turmasSed.length > 0 && (
            <button
              type="button"
              onClick={() => abrirModalCriarListaPiloto()}
              className="h-8 inline-flex items-center gap-1.5 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs transition cursor-pointer"
              title="Criar nova planilha de Lista Piloto no Drive a partir de uma turma do PDF SED"
            >
              <Plus className="w-3.5 h-3.5" />
              Criar Lista Piloto do SED
            </button>
          )}

          {atualizacoesAplicadasLog.length > 0 && (
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                onClick={imprimirAlteracoesEditadas}
                className="h-8 inline-flex items-center gap-1.5 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs transition cursor-pointer"
                title="Imprimir alterações aplicadas nesta sessão"
              >
                <Printer className="w-3.5 h-3.5" />
                Imprimir Editadas ({atualizacoesAplicadasLog.length})
              </button>
              <button
                type="button"
                onClick={limparHistoricoEdicoesAplicadas}
                className="h-8 w-8 inline-flex items-center justify-center rounded-lg bg-slate-100 hover:bg-rose-100 text-slate-600 hover:text-rose-700 transition cursor-pointer"
                title="Limpar histórico de impressões"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {resumo.totalSelecionadasParaGravar > 0 && (
            <button
              onClick={solicitarAplicacaoTodasAsSalas}
              disabled={salvandoTodas}
              className="h-8 inline-flex items-center gap-1.5 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs transition cursor-pointer disabled:opacity-50"
            >
              {salvandoTodas ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              Aplicar no Drive ({resumo.totalSelecionadasParaGravar})
            </button>
          )}
        </div>
      )}

      {/* Mensagem de sucesso após gravação */}
      {mensagemSucesso && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-2.5 flex items-center justify-between gap-3 text-emerald-900">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span className="text-xs font-semibold">{mensagemSucesso}</span>
          </div>
          <button
            onClick={() => setMensagemSucesso('')}
            className="text-emerald-700 hover:text-emerald-950 p-1 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* ====================================================================
          SUB-ABA 1: CONFERÊNCIA SED × LISTAS PILOTO
      ==================================================================== */}
      {currentSubTab === 'conferencia' && (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Card 1: Pasta das Listas Piloto no Google Drive */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-sm flex flex-col justify-between space-y-4">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 font-bold shrink-0">
                      1
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-base font-bold text-slate-900">
                        Pasta das Listas Piloto (Google Drive)
                      </h2>
                      <p className="text-xs text-slate-500">
                        O nome de cada turma é lido diretamente do nome da planilha no Drive
                      </p>
                    </div>
                  </div>
                  {pastaUrl && (
                    <a
                      href={pastaUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:text-indigo-800 bg-indigo-50 px-2.5 py-1.5 rounded-lg shrink-0"
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                      Abrir Pasta
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={pastaInput}
                    onChange={(e) => setPastaInput(e.target.value)}
                    placeholder="Cole aqui o link ou ID da pasta das Listas Piloto no Google Drive..."
                    className="flex-1 min-w-0 px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-500/20 outline-none"
                  />
                  <button
                    onClick={() => carregarListasPilotoDoDrive(true)}
                    disabled={carregandoPiloto}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm transition cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    {carregandoPiloto ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <RefreshCw className="w-4 h-4" />
                    )}
                    {turmasPiloto.length > 0 ? 'Sincronizar' : 'Conectar Pasta'}
                  </button>
                </div>

                {erroPiloto && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{erroPiloto}</span>
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                {turmasPiloto.length > 0 ? (
                  <div className="flex items-center gap-2 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-lg">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span>
                      <strong>{turmasPiloto.length}</strong> planilha(s) carregada(s) (
                      {turmasPiloto.reduce((acc, t) => acc + t.totalAlunos, 0)} registros)
                    </span>
                  </div>
                ) : (
                  <span className="text-xs text-slate-500">
                    Cole o link da pasta do Drive e clique em Conectar Pasta.
                  </span>
                )}

                <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-indigo-700 bg-slate-100 hover:bg-indigo-50 px-3 py-1.5 rounded-lg cursor-pointer transition">
                  <FileText className="w-3.5 h-3.5" />
                  Testar com PDF Local
                  <input
                    type="file"
                    accept=".pdf"
                    multiple
                    onChange={handleUploadPdfListaPilotoTeste}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            {/* Card 2: Upload do Relatório PDF da SED (Alunos por Classe) */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-sm flex flex-col justify-between space-y-4">
              <div className="space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-700 font-bold shrink-0">
                      2
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-base font-bold text-slate-900">
                        Relatório da SED — Alunos por Classe (.PDF)
                      </h2>
                      <p className="text-xs text-slate-500">
                        Envie o PDF único gerado pelo sistema SED com todas as turmas
                      </p>
                    </div>
                  </div>

                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-600 text-[11px] font-semibold shrink-0 self-start sm:self-auto">
                    MS opcional ao aplicar
                  </span>
                </div>

                <label className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 sm:p-4 rounded-xl border-2 border-dashed border-indigo-200 hover:border-indigo-500 bg-indigo-50/40 hover:bg-indigo-50/80 transition cursor-pointer">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
                      {carregandoSed ? (
                        <Loader2 className="w-5 h-5 animate-spin" />
                      ) : (
                        <Upload className="w-5 h-5" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-slate-900 break-words">
                        {arquivoSedNome
                          ? `Arquivo carregado: ${arquivoSedNome}`
                          : 'Clique para selecionar o PDF "Alunos_por_Classe.pdf" da SED'}
                      </div>
                      <div className="text-xs text-slate-500">
                        {turmasSed.length > 0
                          ? `${turmasSed.length} turmas extraídas • Emitido em ${dataRelatorioSed || 'data não informada'}`
                          : 'Leitura instantânea de todas as turmas e movimentações (BXTR, TRAN, NCOM, REMA, CEDE, ABAN)'}
                      </div>
                    </div>
                  </div>
                  <span className="px-3 py-2 rounded-lg bg-white border border-indigo-200 text-indigo-700 text-xs font-bold text-center shrink-0">
                    Escolher PDF
                  </span>
                  <input
                    type="file"
                    accept=".pdf"
                    onChange={handleUploadPdfSed}
                    className="hidden"
                  />
                </label>

                {erroSed && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{erroSed}</span>
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                {turmasSed.length > 0 ? (
                  <div className="flex items-center gap-2 font-medium text-indigo-900">
                    <ClipboardCheck className="w-4 h-4 text-indigo-600" />
                    <span>
                      {escolaSed ? `${escolaSed} • ` : ''}
                      <strong>{turmasSed.length}</strong> turmas e{' '}
                      <strong>{turmasSed.reduce((acc, t) => acc + t.alunos.length, 0)}</strong>{' '}
                      matrículas lidas do SED
                    </span>
                  </div>
                ) : (
                  <span>
                    Aguardando upload do relatório PDF da SED para comparar com as Listas Piloto.
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Card 3: Lista Piloto do Ano Anterior (Opcional — Cruzamento Automático de RM pelo RA) */}
          <div className="bg-white rounded-2xl border border-purple-200/80 p-4 sm:p-5 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-purple-50 border border-purple-200 flex items-center justify-center text-purple-700 font-bold shrink-0">
                  3
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm sm:text-base font-bold text-slate-900">
                    Cruzamento de RM — Lista Piloto do Ano Anterior (Opcional)
                  </h2>
                  <p className="text-xs text-slate-500">
                    Cole o link da pasta do ano passado para preencher automaticamente o{' '}
                    <strong>RM</strong> dos alunos antigos cruzando pelo <strong>R.A.</strong>
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {pastaAnteriorUrl && (
                  <a
                    href={pastaAnteriorUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-purple-700 hover:text-purple-900 bg-purple-50 px-2.5 py-1.5 rounded-lg"
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                    Abrir Pasta
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
                {turmasPilotoAnterior.length > 0 && (
                  <button
                    type="button"
                    onClick={limparListaPilotoAnoAnterior}
                    disabled={carregandoPilotoAnterior}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-rose-700 bg-slate-100 hover:bg-rose-50 px-2.5 py-1.5 rounded-lg cursor-pointer"
                    title="Desconectar pasta do ano anterior"
                  >
                    <X className="w-3.5 h-3.5" />
                    Desconectar
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={pastaAnteriorInput}
                onChange={(e) => setPastaAnteriorInput(e.target.value)}
                placeholder="Cole o link ou ID da pasta das Listas Piloto do ano anterior (Google Drive)..."
                className="flex-1 min-w-0 px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 focus:border-purple-600 focus:ring-2 focus:ring-purple-500/20 outline-none"
              />
              <button
                type="button"
                onClick={() => carregarListasPilotoAnoAnterior(true)}
                disabled={carregandoPilotoAnterior}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-semibold text-sm transition cursor-pointer disabled:opacity-50 shrink-0"
              >
                {carregandoPilotoAnterior ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )}
                {turmasPilotoAnterior.length > 0 ? 'Recarregar e Cruzar RMs' : 'Conectar e Cruzar RMs'}
              </button>
            </div>

            {erroPilotoAnterior && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{erroPilotoAnterior}</span>
              </div>
            )}

            {turmasPilotoAnterior.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 text-xs text-purple-900 bg-purple-50/70 border border-purple-200 px-3 py-2 rounded-xl">
                <CheckCircle2 className="w-4 h-4 text-purple-600 shrink-0" />
                <span>
                  Pasta <strong>{pastaAnteriorNome || 'Ano Anterior'}</strong> conectada:{' '}
                  <strong>{turmasPilotoAnterior.length}</strong> turma(s) e{' '}
                  <strong>{indiceRmAnoAnterior.porRa.size}</strong> RA(s) com RM indexados para
                  cruzamento automático.
                </span>
              </div>
            )}
          </div>

          {/* Painel de Resultados da Comparação */}
          {comparacoes.length > 0 && (
            <>
              {/* Cards Executivos de Resumo */}
              <div
                className={`grid grid-cols-1 sm:grid-cols-2 ${
                  resumo.totalRmsRecuperados > 0 ? 'lg:grid-cols-5' : 'lg:grid-cols-4'
                } gap-4`}
              >
                <div
                  onClick={() => setFiltroStatusSala('OK_SEM_ALTERACAO')}
                  className={`rounded-2xl p-4 border transition cursor-pointer ${
                    filtroStatusSala === 'OK_SEM_ALTERACAO'
                      ? 'bg-emerald-50 border-emerald-400 ring-2 ring-emerald-500/20'
                      : 'bg-white border-slate-200 hover:border-emerald-300'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                      Salas 100% OK
                    </span>
                    <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                  </div>
                  <div className="mt-2 text-3xl font-extrabold text-emerald-700">
                    {resumo.salasOk.length}
                  </div>
                  <p className="mt-1 text-xs text-slate-600">
                    Salas sem nenhuma alteração ou pendência
                  </p>
                </div>

                <div
                  onClick={() => setFiltroStatusSala('COM_ALTERACOES')}
                  className={`rounded-2xl p-4 border transition cursor-pointer ${
                    filtroStatusSala === 'COM_ALTERACOES'
                      ? 'bg-amber-50 border-amber-400 ring-2 ring-amber-500/20'
                      : 'bg-white border-slate-200 hover:border-amber-300'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-amber-700">
                      Salas com Mudanças
                    </span>
                    <AlertCircle className="w-5 h-5 text-amber-600" />
                  </div>
                  <div className="mt-2 text-3xl font-extrabold text-amber-700">
                    {resumo.salasComAlteracao.length}
                  </div>
                  <p className="mt-1 text-xs text-slate-600">
                    Salas que possuem aluno novo ou movimentação
                  </p>
                </div>

                <div className="bg-white rounded-2xl p-4 border border-slate-200">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-blue-700">
                      Alunos Novos (Chegadas)
                    </span>
                    <UserPlus className="w-5 h-5 text-blue-600" />
                  </div>
                  <div className="mt-2 text-3xl font-extrabold text-blue-700">
                    {resumo.totalNovos}
                  </div>
                  <p className="mt-1 text-xs text-slate-600">
                    Matrículas novas para incluir na Lista Piloto
                  </p>
                </div>

                <div className="bg-white rounded-2xl p-4 border border-slate-200">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-rose-700">
                      Novas Movimentações
                    </span>
                    <UserMinus className="w-5 h-5 text-rose-600" />
                  </div>
                  <div className="mt-2 text-3xl font-extrabold text-rose-700">
                    {resumo.totalMovimentacoes}
                  </div>
                  <p className="mt-1 text-xs text-slate-600">
                    BXTR, TRAN, NCOM, REMA, CEDE ou ABAN detectados
                  </p>
                </div>

                {resumo.totalRmsRecuperados > 0 && (
                  <div className="bg-purple-50/70 rounded-2xl p-4 border border-purple-200">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-purple-800">
                        RMs do Ano Anterior
                      </span>
                      <Sparkles className="w-5 h-5 text-purple-600" />
                    </div>
                    <div className="mt-2 text-3xl font-extrabold text-purple-700">
                      {resumo.totalRmsRecuperados}
                    </div>
                    <p className="mt-1 text-xs text-purple-900/80">
                      Preenchidos automaticamente pelo cruzamento do R.A.
                    </p>
                  </div>
                )}
              </div>

              {/* Faixa Verde de Confirmação Visual das Salas 100% OK */}
              {resumo.salasOk.length > 0 && (
                <div className="bg-emerald-50/90 border border-emerald-200 rounded-2xl p-4 shadow-sm">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                      <h3 className="text-sm font-bold text-emerald-950">
                        Salas Conferidas e 100% OK — Nenhuma alteração encontrada (
                        {resumo.salasOk.length} sala{resumo.salasOk.length > 1 ? 's' : ''})
                      </h3>
                    </div>
                    <span className="text-xs text-emerald-700 font-medium">
                      Clique em uma sala para inspecionar seus alunos
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {resumo.salasOk.map((sala) => (
                      <button
                        key={sala.idComparacao}
                        onClick={() => {
                          setFiltroStatusSala('TODAS');
                          setTurmaExpandidaCompleta(sala.idComparacao);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-emerald-300 text-emerald-900 text-xs font-bold shadow-xs hover:bg-emerald-100 transition cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        <span>{sala.nomeExibicao}</span>
                        <span className="text-[11px] font-normal text-emerald-700">
                          ({sala.turmaPiloto?.totalAtivos || sala.turmaSed?.resumoTopo.ativos || 0}{' '}
                          ativos)
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Barra de Filtros e Legenda de Direito de Imagem (IM) e Tags Acumulativas */}
              <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      onClick={() => setFiltroStatusSala('COM_ALTERACOES')}
                      className={`px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                        filtroStatusSala === 'COM_ALTERACOES'
                          ? 'bg-amber-600 text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      Com Alterações Pendentes ({resumo.salasComAlteracao.length})
                    </button>
                    <button
                      onClick={() => setFiltroStatusSala('OK_SEM_ALTERACAO')}
                      className={`px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                        filtroStatusSala === 'OK_SEM_ALTERACAO'
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      Salas 100% OK ({resumo.salasOk.length})
                    </button>
                    <button
                      onClick={() => setFiltroStatusSala('TODAS')}
                      className={`px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                        filtroStatusSala === 'TODAS'
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      Todas as Turmas ({comparacoes.length})
                    </button>
                  </div>

                  <div className="relative w-full sm:min-w-[260px] sm:w-auto">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={buscaTurmaOuAluno}
                      onChange={(e) => setBuscaTurmaOuAluno(e.target.value)}
                      placeholder="Buscar nome da planilha/turma, aluno, RA ou sigla..."
                      className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-300 focus:border-indigo-600 outline-none"
                    />
                  </div>
                </div>

                {/* Legenda da coluna IM (Direito de Imagem) */}
                <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-slate-800 flex items-center gap-1">
                      <Camera className="w-3.5 h-3.5 text-indigo-600" />
                      Direito de Imagem (IM):
                    </span>
                    <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 font-semibold">
                      P+UE = Público + UE
                    </span>
                    <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-900 font-semibold">
                      P = Público
                    </span>
                    <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-900 font-semibold">
                      UE = Unidade Escolar
                    </span>
                    <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-900 font-semibold">
                      NÃO = Não Autorizado
                    </span>
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold">
                      Em branco = Sem info
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSubTab('config')}
                    className="text-indigo-600 hover:underline font-bold cursor-pointer"
                  >
                    + Configurar Peruas / Tags de OBS
                  </button>
                </div>
              </div>

              {/* Lista de Salas e Mudanças para Conferência */}
              <div className="space-y-5">
                {comparacoesFiltradas.length === 0 ? (
                  <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-10 text-center space-y-2">
                    <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
                    <div className="text-base font-bold text-slate-800">
                      {filtroStatusSala === 'COM_ALTERACOES'
                        ? 'Nenhuma sala possui alterações pendentes! Todas as listas piloto comparadas estão 100% em dia.'
                        : 'Nenhuma turma encontrada para o filtro selecionado.'}
                    </div>
                    {filtroStatusSala === 'COM_ALTERACOES' && (
                      <button
                        onClick={() => setFiltroStatusSala('TODAS')}
                        className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-50 text-indigo-700 text-xs font-bold hover:bg-indigo-100 cursor-pointer"
                      >
                        Ver todas as salas conferidas
                      </button>
                    )}
                  </div>
                ) : (
                  comparacoesFiltradas.map((comp) => {
                    const selecionadasCount = comp.mudancas.filter((m) => m.selecionada).length;
                    const extrasRemoverCount = (comp.extrasNaPiloto || []).filter(
                      (e) => e.selecionadaParaRemover
                    ).length;
                    const totalAcoesSala =
                      selecionadasCount +
                      extrasRemoverCount +
                      (comp.foraDeOrdemOuComEspacos &&
                      selecionadasCount === 0 &&
                      extrasRemoverCount === 0
                        ? 1
                        : 0);

                    return (
                      <div
                        key={comp.idComparacao}
                        className={`bg-white rounded-2xl border shadow-sm overflow-hidden ${
                          comp.statusSala === 'COM_ALTERACOES'
                            ? 'border-amber-300'
                            : comp.statusSala === 'OK_SEM_ALTERACAO'
                            ? 'border-emerald-200'
                            : 'border-slate-200'
                        }`}
                      >
                        {/* Cabeçalho da Turma */}
                        <div
                          className={`px-4 sm:px-5 py-3.5 sm:py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b ${
                            comp.statusSala === 'COM_ALTERACOES'
                              ? 'bg-amber-50/70 border-amber-200'
                              : comp.statusSala === 'OK_SEM_ALTERACAO'
                              ? 'bg-emerald-50/50 border-emerald-100'
                              : 'bg-slate-50 border-slate-200'
                          }`}
                        >
                          <div className="flex flex-wrap items-center gap-3">
                            <div>
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-lg font-extrabold text-slate-900">
                                  {comp.turmaPiloto
                                    ? obterNomeTurmaDaPlanilha(comp.turmaPiloto.planilhaNome)
                                    : comp.nomeExibicao}
                                </span>

                                {comp.statusSala === 'OK_SEM_ALTERACAO' && (
                                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold">
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    SALA OK — Sem Alterações
                                  </span>
                                )}

                                {comp.statusSala === 'COM_ALTERACOES' && (
                                  <div className="flex flex-wrap items-center gap-2">
                                    {comp.novosAlunosCount > 0 && (
                                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-blue-100 text-blue-800 text-xs font-bold">
                                        <UserPlus className="w-3.5 h-3.5" />+
                                        {comp.novosAlunosCount} Aluno(s) Novo(s)
                                      </span>
                                    )}
                                    {comp.novasMovimentacoesCount > 0 && (
                                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-200 text-amber-950 text-xs font-bold">
                                        <UserMinus className="w-3.5 h-3.5" />
                                        {comp.novasMovimentacoesCount} Nova(s) Movimentação(ões)
                                      </span>
                                    )}
                                    {comp.complementoRmCount > 0 && (
                                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-purple-100 text-purple-900 text-xs font-bold">
                                        <Sparkles className="w-3.5 h-3.5" />
                                        {comp.complementoRmCount} RM(s) do Ano Anterior
                                      </span>
                                    )}
                                    {comp.divergenciasDadosCount > 0 && (
                                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-indigo-100 text-indigo-800 text-xs font-bold">
                                        {comp.divergenciasDadosCount} RA/dados
                                      </span>
                                    )}
                                    {comp.duplicadosNaPilotoCount > 0 && (
                                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-100 text-rose-800 text-xs font-bold">
                                        {comp.duplicadosNaPilotoCount} duplicado(s)
                                      </span>
                                    )}
                                    {comp.naoConstamNoSedCount > 0 && (
                                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-orange-100 text-orange-800 text-xs font-bold">
                                        {comp.naoConstamNoSedCount} fora do SED
                                      </span>
                                    )}
                                    {comp.foraDeOrdemOuComEspacos && (
                                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-purple-100 text-purple-800 text-xs font-bold">
                                        Organizar N°
                                      </span>
                                    )}
                                  </div>
                                )}

                                {comp.statusSala === 'SEM_PLANILHA_DRIVE' && (
                                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-200 text-slate-700 text-xs font-semibold">
                                    Sem planilha correspondente na pasta do Drive
                                  </span>
                                )}
                              </div>

                              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-0.5">
                                {comp.turmaPiloto?.planilhaNome && (
                                  <span>
                                    Planilha: <strong>{comp.turmaPiloto.planilhaNome}</strong>
                                  </span>
                                )}
                                {comp.turmaPiloto?.professora && (
                                  <span>
                                    • Profª: <strong>{comp.turmaPiloto.professora}</strong>
                                  </span>
                                )}
                                {comp.turmaSed && (
                                  <span>
                                    • SED ({comp.turmaSed.turmaSed}):{' '}
                                    {comp.turmaSed.resumoTopo.ativos} ativos /{' '}
                                    {comp.turmaSed.alunos.length} cadastrados
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleImprimirComparacao(comp)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-semibold cursor-pointer"
                              title="Imprimir Lista Piloto em A4 vertical no padrão oficial da escola"
                            >
                              <Printer className="w-3.5 h-3.5" />
                              Imprimir Lista
                            </button>

                            {comp.turmaPiloto && (
                              <button
                                type="button"
                                onClick={() =>
                                  abrirModalEditarDadosTurma(
                                    comp.turmaPiloto!,
                                    comp.turmaSed?.nrClasse
                                  )
                                }
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
                                title="Cadastrar ou editar NR CLASSE, sala, professora, período e horários desta turma"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                                Dados da Turma
                              </button>
                            )}

                            <button
                              onClick={() =>
                                setTurmaExpandidaCompleta(
                                  turmaExpandidaCompleta === comp.idComparacao
                                    ? null
                                    : comp.idComparacao
                                )
                              }
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              {turmaExpandidaCompleta === comp.idComparacao
                                ? 'Ocultar Lista Completa'
                                : 'Ver Todos os Alunos'}
                            </button>

                            {comp.statusSala === 'SEM_PLANILHA_DRIVE' && comp.turmaSed && (
                              <button
                                type="button"
                                onClick={() => abrirModalCriarListaPiloto(comp.turmaSed!)}
                                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs transition cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                Criar Lista Piloto no Drive
                              </button>
                            )}

                            {comp.turmaPiloto?.planilhaUrl && (
                              <a
                                href={comp.turmaPiloto.planilhaUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-indigo-200 hover:bg-indigo-50 text-indigo-700 text-xs font-semibold"
                              >
                                <FileSpreadsheet className="w-3.5 h-3.5" />
                                Abrir Planilha
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            )}

                            {comp.turmaPiloto?.planilhaId && totalAcoesSala > 0 && (
                              <button
                                onClick={() => solicitarAplicacaoDaSala(comp)}
                                disabled={salvandoTurmaId === comp.idComparacao}
                                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition cursor-pointer disabled:opacity-50"
                              >
                                {salvandoTurmaId === comp.idComparacao ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Save className="w-3.5 h-3.5" />
                                )}
                                {selecionadasCount > 0 || extrasRemoverCount > 0
                                  ? `Aplicar e Organizar (${selecionadasCount + extrasRemoverCount})`
                                  : 'Organizar Planilha'}
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Alerta de Organização, Duplicados e Linhas Excedentes na Lista Piloto */}
                        {(comp.foraDeOrdemOuComEspacos || (comp.extrasNaPiloto || []).length > 0) && (
                          <div className="px-4 sm:px-5 py-3 bg-rose-50/50 border-b border-rose-200/70 space-y-2">
                            {comp.foraDeOrdemOuComEspacos && (
                              <div className="flex items-start gap-2 text-xs text-purple-900 bg-purple-50 border border-purple-200 rounded-xl px-3 py-2">
                                <AlertCircle className="w-4 h-4 text-purple-600 shrink-0 mt-0.5" />
                                <div>
                                  <span className="font-bold">Organização automática ativa: </span>
                                  <span>
                                    {comp.motivoOrganizacao}. Ao aplicar, todos os alunos serão
                                    alinhados em ordem crescente de N° a partir da primeira linha,
                                    sem espaços em branco e preservando RM, IM e observações.
                                  </span>
                                </div>
                              </div>
                            )}

                            {(comp.extrasNaPiloto || []).length > 0 && (
                              <div className="space-y-1.5">
                                <div className="text-[11px] font-bold uppercase tracking-wide text-rose-800">
                                  Registros excedentes / duplicados encontrados na Lista Piloto:
                                </div>
                                <div className="space-y-1">
                                  {comp.extrasNaPiloto.map((ex) => (
                                    <label
                                      key={ex.id}
                                      className={`flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs cursor-pointer ${
                                        ex.tipo === 'DUPLICADO_NA_PILOTO'
                                          ? 'bg-rose-50 border-rose-200 text-rose-950'
                                          : 'bg-orange-50/70 border-orange-200 text-orange-950'
                                      }`}
                                    >
                                      <div className="flex items-start gap-2 min-w-0">
                                        <input
                                          type="checkbox"
                                          checked={ex.selecionadaParaRemover}
                                          onChange={(e) =>
                                            alternarRemocaoExtraPiloto(
                                              comp.idComparacao,
                                              ex.id,
                                              e.target.checked
                                            )
                                          }
                                          className="w-4 h-4 mt-0.5 rounded border-slate-300 text-rose-600 focus:ring-rose-500 cursor-pointer shrink-0"
                                        />
                                        <div className="min-w-0">
                                          <div className="flex flex-wrap items-center gap-1.5 font-bold">
                                            <span
                                              className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold ${
                                                ex.tipo === 'DUPLICADO_NA_PILOTO'
                                                  ? 'bg-rose-200 text-rose-900'
                                                  : 'bg-orange-200 text-orange-900'
                                              }`}
                                            >
                                              {ex.tipo === 'DUPLICADO_NA_PILOTO'
                                                ? 'DUPLICADO'
                                                : 'NÃO CONSTA NO SED'}
                                            </span>
                                            <span>
                                              Linha {ex.linhaPlanilha} • N° {ex.nr} • {ex.nome}
                                            </span>
                                            {ex.rm && (
                                              <span className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10px] text-slate-700">
                                                RM {ex.rm}
                                              </span>
                                            )}
                                            {ex.ra && (
                                              <span className="text-[11px] font-medium text-slate-600">
                                                RA {ex.ra}
                                              </span>
                                            )}
                                          </div>
                                          <div className="text-[11px] opacity-85 mt-0.5">
                                            {ex.motivo}
                                          </div>
                                        </div>
                                      </div>
                                      <span className="text-[11px] font-semibold shrink-0">
                                        {ex.selecionadaParaRemover
                                          ? 'Será removido ao aplicar'
                                          : 'Manter na planilha'}
                                      </span>
                                    </label>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        )}

                        {/* Tabela de Mudanças Detectadas na Turma */}
                        {comp.mudancas.length > 0 && (
                          <>
                            {/* Cards Mobile/Tablet: Mudanças Editáveis */}
                            <div className="lg:hidden p-3 space-y-3">
                              {comp.mudancas.map((m) => {
                                const ehNovo = m.tipo === 'NOVO_ALUNO';
                                const ehMov =
                                  m.tipo === 'NOVA_MOVIMENTACAO' ||
                                  m.tipo === 'ALTERACAO_SITUACAO';
                                const ehRmAnterior = m.tipo === 'COMPLEMENTO_RM';
                                return (
                                  <div
                                    key={m.id}
                                    className={`rounded-xl border p-3 space-y-2.5 text-xs ${
                                      ehNovo
                                        ? 'bg-blue-50/50 border-blue-200'
                                        : ehMov
                                        ? 'bg-amber-50/60 border-amber-200'
                                        : ehRmAnterior
                                        ? 'bg-purple-50/50 border-purple-200'
                                        : 'bg-white border-slate-200'
                                    }`}
                                  >
                                    <div className="flex items-start justify-between gap-2">
                                      <label className="inline-flex items-start gap-2 cursor-pointer min-w-0">
                                        <input
                                          type="checkbox"
                                          checked={m.selecionada}
                                          onChange={(e) =>
                                            atualizarCampoMudanca(
                                              comp.idComparacao,
                                              m.id,
                                              'selecionada',
                                              e.target.checked
                                            )
                                          }
                                          className="w-4 h-4 mt-0.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer shrink-0"
                                        />
                                        <div className="min-w-0">
                                          <div className="flex flex-wrap items-center gap-1.5">
                                            <span className="font-extrabold text-slate-900">
                                              {m.nrAtual && m.nrAtual !== m.nr ? (
                                                <>
                                                  Nº{' '}
                                                  <span className="line-through text-slate-400">
                                                    {m.nrAtual}
                                                  </span>{' '}
                                                  → {m.nr}
                                                </>
                                              ) : (
                                                <>Nº {m.nr}</>
                                              )}
                                            </span>
                                            {ehNovo ? (
                                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-100 text-blue-900 font-bold text-[10px]">
                                                <UserPlus className="w-3 h-3" />
                                                ALUNO NOVO
                                              </span>
                                            ) : ehMov ? (
                                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-200 text-amber-950 font-bold text-[10px]">
                                                <UserMinus className="w-3 h-3" />
                                                {obterRotuloSituacao(m.situacaoSed)}
                                              </span>
                                            ) : ehRmAnterior ? (
                                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-purple-100 text-purple-900 font-bold text-[10px]">
                                                <Sparkles className="w-3 h-3" />
                                                RM DO ANO ANTERIOR
                                              </span>
                                            ) : (
                                              <span className="px-2 py-0.5 rounded-md bg-slate-200 text-slate-800 font-bold text-[10px]">
                                                CORREÇÃO DE DADOS
                                              </span>
                                            )}
                                          </div>
                                          <div className="font-bold text-sm text-slate-900 mt-1 flex items-center gap-1.5 flex-wrap">
                                            <span>{m.nome}</span>
                                            <button
                                              type="button"
                                              onClick={(e) => {
                                                e.preventDefault();
                                                copiarTexto(m.nome, `nome-m-${m.id}`);
                                              }}
                                              className="p-1 text-slate-400 hover:text-indigo-600"
                                              title="Copiar nome"
                                            >
                                              <Copy className="w-3.5 h-3.5" />
                                            </button>
                                            {copiadoTexto === `nome-m-${m.id}` && (
                                              <span className="text-[10px] text-emerald-600 font-bold">
                                                Copiado!
                                              </span>
                                            )}
                                          </div>
                                          {m.nomeAtual &&
                                            normalizarNomeAluno(m.nomeAtual) !==
                                              normalizarNomeAluno(m.nome) && (
                                              <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded px-2 py-0.5 mt-1">
                                                Planilha:{' '}
                                                <span className="line-through">{m.nomeAtual}</span>{' '}
                                                → SED: <strong>{m.nome}</strong>
                                              </div>
                                            )}
                                          {m.descricaoMudanca && (
                                            <div className="text-[11px] text-indigo-700 font-medium mt-1">
                                              {m.descricaoMudanca}
                                            </div>
                                          )}
                                        </div>
                                      </label>
                                    </div>

                                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600">
                                      <span>
                                        Piloto:{' '}
                                        <strong>
                                          {ehNovo ? 'Não constava' : m.situacaoAtual || 'ATIVO'}
                                        </strong>{' '}
                                        → SED:{' '}
                                        <strong className="text-slate-900">
                                          {m.situacaoSed}
                                          {m.dataMovSedCurta ? ` (${m.dataMovSedCurta})` : ''}
                                        </strong>
                                      </span>
                                      <span>
                                        Nasc:{' '}
                                        {m.dataNascimentoAtual &&
                                        m.dataNascimentoAtual !== m.dataNascimentoGravar ? (
                                          <>
                                            <span className="line-through text-slate-400">
                                              {m.dataNascimentoAtual}
                                            </span>{' '}
                                            → <strong className="text-amber-900">{m.dataNascimentoGravar}</strong>
                                          </>
                                        ) : (
                                          <strong>{m.dataNascimentoSed}</strong>
                                        )}
                                      </span>
                                      <span className="inline-flex items-center gap-1">
                                        RA: <strong className="font-mono">{m.raFormatadoSed}</strong>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            copiarTexto(m.raFormatadoSed, `ra-m-${m.id}`)
                                          }
                                          className="p-1 text-slate-400 hover:text-indigo-600"
                                          title="Copiar RA"
                                        >
                                          <Copy className="w-3 h-3" />
                                        </button>
                                      </span>
                                      {m.deficienciaSed && (
                                        <span className="px-1.5 py-0.5 rounded bg-purple-100 text-purple-900 font-bold text-[10px]">
                                          {m.deficienciaSed}
                                        </span>
                                      )}
                                    </div>

                                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                                      <div>
                                        <label className="block text-[10px] font-bold text-slate-500 mb-0.5">
                                          RM (ESCOLA)
                                        </label>
                                        <input
                                          type="text"
                                          value={m.rmGravar}
                                          onChange={(e) =>
                                            atualizarCampoMudanca(
                                              comp.idComparacao,
                                              m.id,
                                              'rmGravar',
                                              e.target.value
                                            )
                                          }
                                          placeholder="Ex: 6535"
                                          className={`w-full h-9 px-2 rounded-lg border text-xs font-bold text-slate-900 ${
                                            m.rmOrigemAnoAnterior
                                              ? 'border-purple-400 bg-purple-50/70'
                                              : 'border-slate-300 bg-white'
                                          }`}
                                        />
                                        {m.rmOrigemAnoAnterior && (
                                          <div className="text-[10px] font-semibold text-purple-700 mt-0.5 truncate">
                                            De: {m.rmOrigemAnoAnterior}
                                          </div>
                                        )}
                                      </div>
                                      <div>
                                        <label className="block text-[10px] font-bold text-slate-500 mb-0.5">
                                          SIT. (GRAVAR)
                                        </label>
                                        <input
                                          type="text"
                                          value={m.situacaoGravar}
                                          onChange={(e) =>
                                            atualizarCampoMudanca(
                                              comp.idComparacao,
                                              m.id,
                                              'situacaoGravar',
                                              e.target.value.toUpperCase()
                                            )
                                          }
                                          placeholder="Ativo"
                                          className="w-full h-9 px-2 rounded-lg border border-slate-300 bg-white text-xs font-bold text-center text-slate-900"
                                        />
                                      </div>
                                      <div>
                                        <label className="block text-[10px] font-bold text-slate-500 mb-0.5">
                                          DATA MOV.
                                        </label>
                                        <input
                                          type="text"
                                          value={m.dataMovGravar}
                                          onChange={(e) =>
                                            atualizarCampoMudanca(
                                              comp.idComparacao,
                                              m.id,
                                              'dataMovGravar',
                                              e.target.value
                                            )
                                          }
                                          placeholder="DD/MM"
                                          className="w-full h-9 px-2 rounded-lg border border-indigo-300 bg-white text-xs font-bold text-center text-indigo-950"
                                        />
                                      </div>
                                      <div>
                                        <label className="block text-[10px] font-bold text-slate-500 mb-0.5">
                                          IM (IMAGEM)
                                        </label>
                                        <select
                                          value={m.direitoImagemGravar}
                                          onChange={(e) =>
                                            atualizarCampoMudanca(
                                              comp.idComparacao,
                                              m.id,
                                              'direitoImagemGravar',
                                              e.target.value
                                            )
                                          }
                                          className="w-full h-9 px-2 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-900"
                                        >
                                          <option value="">Sem info</option>
                                          <option value="P+UE">P+UE</option>
                                          <option value="P">P</option>
                                          <option value="UE">UE</option>
                                          <option value="NÃO">NÃO</option>
                                        </select>
                                      </div>
                                    </div>

                                    <div className="space-y-1.5">
                                      <label className="block text-[10px] font-bold text-slate-500">
                                        OBSERVAÇÕES (ACUMULATIVAS)
                                      </label>
                                      <input
                                        type="text"
                                        value={m.observacoesGravar}
                                        onChange={(e) =>
                                          atualizarCampoMudanca(
                                            comp.idComparacao,
                                            m.id,
                                            'observacoesGravar',
                                            e.target.value
                                          )
                                        }
                                        placeholder="Ex: MS: 06/11 | TIO TIAGO | @"
                                        className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-800"
                                      />
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        {tagsObsConfig.map((tag) => {
                                          const ativo = observacaoContemTag(
                                            m.observacoesGravar,
                                            tag.sigla
                                          );
                                          return (
                                            <label
                                              key={tag.id}
                                              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-bold cursor-pointer select-none transition ${
                                                ativo
                                                  ? tag.corClasse
                                                  : 'bg-white text-slate-600 border-slate-200'
                                              }`}
                                            >
                                              <input
                                                type="checkbox"
                                                checked={ativo}
                                                onChange={(e) => {
                                                  const novoObs = alternarTagNaObservacao(
                                                    m.observacoesGravar,
                                                    tag.sigla,
                                                    e.target.checked
                                                  );
                                                  atualizarCampoMudanca(
                                                    comp.idComparacao,
                                                    m.id,
                                                    'observacoesGravar',
                                                    novoObs
                                                  );
                                                }}
                                                className="w-3.5 h-3.5 rounded"
                                              />
                                              <span>{tag.sigla}</span>
                                            </label>
                                          );
                                        })}
                                      </div>
                                    </div>
                                    {comp.turmaPiloto?.planilhaId && (
                                      <div className="pt-2 border-t border-slate-200/70 flex justify-end">
                                        <button
                                          type="button"
                                          onClick={() => solicitarAplicacaoAlunoEspecifico(comp, m)}
                                          disabled={salvandoMudancaId === m.id || salvandoTurmaId === comp.idComparacao}
                                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition cursor-pointer disabled:opacity-50"
                                        >
                                          {salvandoMudancaId === m.id ? (
                                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                          ) : (
                                            <Save className="w-3.5 h-3.5" />
                                          )}
                                          Aplicar este aluno
                                        </button>
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>

                            <div className="hidden lg:block p-4 overflow-x-auto">
                              <table className="w-full text-left border-collapse">
                              <thead>
                                <tr className="border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500 bg-slate-50/80">
                                  <th className="py-2.5 px-2 text-center w-10">Aplicar</th>
                                  <th className="py-2.5 px-3">Mudança Detectada</th>
                                  <th className="py-2.5 px-2 text-center w-14">N°</th>
                                  <th className="py-2.5 px-3">Nome do Aluno / Nasc. / RA</th>
                                  <th className="py-2.5 px-2 w-24">RM (Escola)</th>
                                  <th className="py-2.5 px-2 w-28">SIT. (Gravar)</th>
                                  <th className="py-2.5 px-2 w-28">DATA MOV.</th>
                                  <th className="py-2.5 px-2 w-44">IM (Direito de Imagem)</th>
                                  <th className="py-2.5 px-3 min-w-[260px]">
                                    OBSERVAÇÕES (Acumulativas)
                                  </th>
                                  <th className="py-2.5 px-2 text-center w-24">Ação</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-200 text-xs">
                                {comp.mudancas.map((m) => {
                                  const ehNovo = m.tipo === 'NOVO_ALUNO';
                                  const ehMov =
                                    m.tipo === 'NOVA_MOVIMENTACAO' ||
                                    m.tipo === 'ALTERACAO_SITUACAO';
                                  const ehRmAnterior = m.tipo === 'COMPLEMENTO_RM';

                                  return (
                                    <tr
                                      key={m.id}
                                      className={
                                        ehNovo
                                          ? 'bg-blue-50/40 hover:bg-blue-50/70'
                                          : ehMov
                                          ? 'bg-amber-50/50 hover:bg-amber-50/80'
                                          : ehRmAnterior
                                          ? 'bg-purple-50/40 hover:bg-purple-50/70'
                                          : 'hover:bg-slate-50'
                                      }
                                    >
                                      <td className="py-3 px-2 text-center">
                                        <input
                                          type="checkbox"
                                          checked={m.selecionada}
                                          onChange={(e) =>
                                            atualizarCampoMudanca(
                                              comp.idComparacao,
                                              m.id,
                                              'selecionada',
                                              e.target.checked
                                            )
                                          }
                                          className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                                        />
                                      </td>

                                      <td className="py-3 px-3">
                                        <div className="space-y-1">
                                          {ehNovo ? (
                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-100 text-blue-900 font-bold text-[11px]">
                                              <UserPlus className="w-3 h-3" />
                                              ALUNO NOVO (CHEGADA)
                                            </span>
                                          ) : ehMov ? (
                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-200 text-amber-950 font-bold text-[11px]">
                                              <UserMinus className="w-3 h-3" />
                                              {obterRotuloSituacao(m.situacaoSed)}
                                            </span>
                                          ) : ehRmAnterior ? (
                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-purple-100 text-purple-900 font-bold text-[11px]">
                                              <Sparkles className="w-3 h-3" />
                                              RM DO ANO ANTERIOR
                                            </span>
                                          ) : (
                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-200 text-slate-800 font-bold text-[11px]">
                                              CORREÇÃO DE DADOS
                                            </span>
                                          )}

                                          <div className="flex items-center gap-1.5 text-[11px] text-slate-600">
                                            <span>
                                              Piloto:{' '}
                                              <strong>
                                                {ehNovo ? 'Não constava' : m.situacaoAtual || 'ATIVO'}
                                              </strong>
                                            </span>
                                            <ArrowRight className="w-3 h-3 text-slate-400" />
                                            <span>
                                              SED:{' '}
                                              <strong className="text-slate-900">
                                                {m.situacaoSed}
                                                {m.dataMovSedCurta
                                                  ? ` (${m.dataMovSedCurta})`
                                                  : ''}
                                              </strong>
                                            </span>
                                          </div>
                                        </div>
                                      </td>

                                      <td className="py-3 px-2 text-center font-extrabold text-sm text-slate-900">
                                        {m.nrAtual && m.nrAtual !== m.nr ? (
                                          <div className="flex flex-col items-center leading-tight">
                                            <span className="text-[10px] line-through text-slate-400 font-semibold">
                                              {m.nrAtual}
                                            </span>
                                            <span className="text-indigo-700">{m.nr}</span>
                                          </div>
                                        ) : (
                                          m.nr
                                        )}
                                      </td>

                                      <td className="py-3 px-3">
                                        <div className="font-bold text-slate-900 flex items-center gap-1.5">
                                          <span>{m.nome}</span>
                                          <button
                                            onClick={() => copiarTexto(m.nome, `nome-${m.id}`)}
                                            className="text-slate-400 hover:text-indigo-600 p-0.5"
                                            title="Copiar nome do aluno"
                                          >
                                            <Copy className="w-3.5 h-3.5" />
                                          </button>
                                          {copiadoTexto === `nome-${m.id}` && (
                                            <span className="text-[10px] text-emerald-600 font-bold">
                                              Copiado!
                                            </span>
                                          )}
                                        </div>
                                        {m.nomeAtual &&
                                          normalizarNomeAluno(m.nomeAtual) !==
                                            normalizarNomeAluno(m.nome) && (
                                            <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded px-2 py-0.5 mt-1 inline-block">
                                              Planilha:{' '}
                                              <span className="line-through">{m.nomeAtual}</span> →
                                              SED: <strong>{m.nome}</strong>
                                            </div>
                                          )}
                                        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600 mt-0.5">
                                          <span>
                                            Nasc:{' '}
                                            {m.dataNascimentoAtual &&
                                            m.dataNascimentoAtual !== m.dataNascimentoGravar ? (
                                              <>
                                                <span className="line-through text-slate-400">
                                                  {m.dataNascimentoAtual}
                                                </span>{' '}
                                                → <strong className="text-amber-900">{m.dataNascimentoGravar}</strong>
                                              </>
                                            ) : (
                                              <strong>{m.dataNascimentoSed}</strong>
                                            )}
                                          </span>
                                          <span className="inline-flex items-center gap-1">
                                            RA: <strong>{m.raFormatadoSed}</strong>
                                            <button
                                              onClick={() =>
                                                copiarTexto(m.raFormatadoSed, `ra-${m.id}`)
                                              }
                                              className="text-slate-400 hover:text-indigo-600"
                                              title="Copiar RA"
                                            >
                                              <Copy className="w-3 h-3" />
                                            </button>
                                            {copiadoTexto === `ra-${m.id}` && (
                                              <span className="text-[10px] text-emerald-600 font-bold">
                                                Copiado!
                                              </span>
                                            )}
                                          </span>
                                          {m.deficienciaSed && (
                                            <span className="px-1.5 py-0.5 rounded bg-purple-100 text-purple-900 font-bold text-[10px]">
                                              {m.deficienciaSed}
                                            </span>
                                          )}
                                        </div>
                                        {m.descricaoMudanca && (
                                          <div className="text-[11px] text-indigo-700 font-medium mt-1">
                                            {m.descricaoMudanca}
                                          </div>
                                        )}
                                      </td>

                                      <td className="py-3 px-2">
                                        <input
                                          type="text"
                                          value={m.rmGravar}
                                          onChange={(e) =>
                                            atualizarCampoMudanca(
                                              comp.idComparacao,
                                              m.id,
                                              'rmGravar',
                                              e.target.value
                                            )
                                          }
                                          placeholder="Ex: 6535"
                                          className={`w-full px-2 py-1.5 rounded-lg border text-xs font-bold text-slate-900 focus:border-indigo-600 outline-none ${
                                            m.rmOrigemAnoAnterior
                                              ? 'border-purple-400 bg-purple-50/70'
                                              : 'border-slate-300 bg-white'
                                          }`}
                                        />
                                        {m.rmOrigemAnoAnterior && (
                                          <div
                                            className="text-[10px] font-semibold text-purple-700 mt-1 leading-tight truncate max-w-[100px]"
                                            title={`RM recuperado da turma ${m.rmOrigemAnoAnterior} do ano anterior pelo RA`}
                                          >
                                            {m.rmOrigemAnoAnterior}
                                          </div>
                                        )}
                                      </td>

                                      <td className="py-3 px-2">
                                        <input
                                          type="text"
                                          value={m.situacaoGravar}
                                          onChange={(e) =>
                                            atualizarCampoMudanca(
                                              comp.idComparacao,
                                              m.id,
                                              'situacaoGravar',
                                              e.target.value.toUpperCase()
                                            )
                                          }
                                          placeholder="(Vazio = Ativo)"
                                          className="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-bold text-center text-slate-900 focus:border-indigo-600 outline-none"
                                        />
                                      </td>

                                      <td className="py-3 px-2">
                                        <input
                                          type="text"
                                          value={m.dataMovGravar}
                                          onChange={(e) =>
                                            atualizarCampoMudanca(
                                              comp.idComparacao,
                                              m.id,
                                              'dataMovGravar',
                                              e.target.value
                                            )
                                          }
                                          placeholder="DD/MM"
                                          className="w-full px-2 py-1.5 rounded-lg border border-indigo-300 bg-white text-xs font-bold text-center text-indigo-950 focus:border-indigo-600 outline-none"
                                        />
                                      </td>

                                      {/* Coluna IM: Direito de Imagem */}
                                      <td className="py-3 px-2">
                                        <select
                                          value={m.direitoImagemGravar}
                                          onChange={(e) =>
                                            atualizarCampoMudanca(
                                              comp.idComparacao,
                                              m.id,
                                              'direitoImagemGravar',
                                              e.target.value
                                            )
                                          }
                                          className="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-900 focus:border-indigo-600 outline-none"
                                        >
                                          <option value="">(Em branco) Sem info</option>
                                          <option value="P+UE">P+UE (Público + UE)</option>
                                          <option value="P">P (Público)</option>
                                          <option value="UE">UE (Unidade Escolar)</option>
                                          <option value="NÃO">NÃO (Não autorizado)</option>
                                        </select>
                                      </td>

                                      {/* Coluna OBSERVAÇÕES com Checkboxes Acumulativos (@, TEG, Peruas Escolares) */}
                                      <td className="py-3 px-3 space-y-1.5">
                                        <input
                                          type="text"
                                          value={m.observacoesGravar}
                                          onChange={(e) =>
                                            atualizarCampoMudanca(
                                              comp.idComparacao,
                                              m.id,
                                              'observacoesGravar',
                                              e.target.value
                                            )
                                          }
                                          placeholder="Ex: MS: 06/11 | TIO TIAGO | @"
                                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-800 focus:border-indigo-600 outline-none"
                                        />
                                        <div className="flex flex-wrap items-center gap-1.5">
                                          {tagsObsConfig.map((tag) => {
                                            const ativo = observacaoContemTag(
                                              m.observacoesGravar,
                                              tag.sigla
                                            );
                                            return (
                                              <label
                                                key={tag.id}
                                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-bold cursor-pointer select-none transition ${
                                                  ativo
                                                    ? tag.corClasse
                                                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                                                }`}
                                                title={`Incluir ou remover "${tag.sigla}" acumulativamente nas observações`}
                                              >
                                                <input
                                                  type="checkbox"
                                                  checked={ativo}
                                                  onChange={(e) => {
                                                    const novoObs = alternarTagNaObservacao(
                                                      m.observacoesGravar,
                                                      tag.sigla,
                                                      e.target.checked
                                                    );
                                                    atualizarCampoMudanca(
                                                      comp.idComparacao,
                                                      m.id,
                                                      'observacoesGravar',
                                                      novoObs
                                                    );
                                                  }}
                                                  className="w-3 h-3 rounded"
                                                />
                                                <span>{tag.sigla}</span>
                                              </label>
                                            );
                                          })}
                                        </div>
                                      </td>
                                      <td className="py-3 px-2 text-center align-middle">
                                        {comp.turmaPiloto?.planilhaId ? (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              solicitarAplicacaoAlunoEspecifico(comp, m)
                                            }
                                            disabled={
                                              salvandoMudancaId === m.id ||
                                              salvandoTurmaId === comp.idComparacao
                                            }
                                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold transition cursor-pointer disabled:opacity-50"
                                            title="Aplicar somente este aluno com opção de matrícula suplementar"
                                          >
                                            {salvandoMudancaId === m.id ? (
                                              <Loader2 className="w-3 h-3 animate-spin" />
                                            ) : (
                                              <Save className="w-3 h-3" />
                                            )}
                                            Aplicar
                                          </button>
                                        ) : (
                                          <span className="text-[10px] text-slate-400">—</span>
                                        )}
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                          </>
                        )}

                        {/* Expansão Opcional: Lista Completa da Turma */}
                        {turmaExpandidaCompleta === comp.idComparacao && (() => {
                          const mapaPareamento = mapearPareamentoTurmaPiloto(
                            comp.turmaSed,
                            comp.turmaPiloto
                          );
                          return (
                          <div className="p-3.5 sm:p-4 bg-slate-50 border-t border-slate-200 space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-2">
                                <UserCheck className="w-4 h-4 text-indigo-600 shrink-0" />
                                Visão Completa da Turma —{' '}
                                {comp.turmaPiloto
                                  ? obterNomeTurmaDaPlanilha(comp.turmaPiloto.planilhaNome)
                                  : comp.nomeExibicao}
                              </h4>
                              <button
                                onClick={() => setTurmaExpandidaCompleta(null)}
                                className="py-1 px-2.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                              >
                                Fechar visão completa
                              </button>
                            </div>

                            {/* Cards Mobile: Visão Completa da Turma */}
                            <div className="md:hidden space-y-2 max-h-96 overflow-y-auto pr-0.5">
                              {(comp.turmaSed?.alunos || []).map((alSed, idxSed) => {
                                const alPil = mapaPareamento.get(idxSed);
                                const sitPil = alPil
                                  ? normalizarSituacaoEscolar(
                                      alPil.situacao || alPil.situacaoNormalizada
                                    )
                                  : '';
                                const sitSed = normalizarSituacaoEscolar(
                                  alSed.situacao || alSed.situacaoNormalizada
                                );
                                const mudou =
                                  !alPil ||
                                  sitPil !== sitSed ||
                                  alPil.nr !== alSed.nr ||
                                  normalizarNomeAluno(alPil.nome) !== alSed.nomeNormalizado;

                                return (
                                  <div
                                    key={`${alSed.nr}-${alSed.raLimpo || idxSed}`}
                                    className={`rounded-xl border p-2.5 text-xs space-y-1 ${
                                      mudou
                                        ? 'bg-amber-50 border-amber-300'
                                        : sitSed !== 'ATIVO'
                                        ? 'bg-slate-100/70 border-slate-200 text-slate-600'
                                        : 'bg-white border-slate-200'
                                    }`}
                                  >
                                    <div className="flex items-start justify-between gap-2">
                                      <span className="font-bold text-slate-900">
                                        {alSed.nr}. {alSed.nome}
                                        {alPil && alPil.nr !== alSed.nr && (
                                          <span className="ml-1.5 text-[10px] font-semibold text-amber-800">
                                            (Piloto: N° {alPil.nr})
                                          </span>
                                        )}
                                      </span>
                                      <span className="px-2 py-0.5 rounded-full bg-white border border-slate-200 font-bold text-[10px] shrink-0">
                                        {sitSed}
                                      </span>
                                    </div>
                                    <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-slate-600">
                                      <span>RM: {alPil?.rm || '—'}</span>
                                      <span className="font-mono">RA: {alSed.raFormatado}</span>
                                      <span>
                                        Piloto: {alPil ? alPil.situacao || 'ATIVO' : 'NÃO CONSTAVA'}
                                      </span>
                                      {alPil?.direitoImagem && (
                                        <span>IM: {alPil.direitoImagem}</span>
                                      )}
                                    </div>
                                    {(alPil?.observacoes || alSed.deficiencia) && (
                                      <div className="text-[11px] text-slate-600">
                                        Obs.: {alPil?.observacoes || alSed.deficiencia}
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>

                            <div className="hidden md:block overflow-x-auto bg-white rounded-xl border border-slate-200 max-h-96">
                              <table className="w-full text-left border-collapse text-xs">
                                <thead className="bg-slate-100 text-slate-600 font-bold sticky top-0">
                                  <tr>
                                    <th className="py-2 px-3 w-16">RM</th>
                                    <th className="py-2 px-2 w-16 text-center">N°</th>
                                    <th className="py-2 px-3">Nome do Aluno</th>
                                    <th className="py-2 px-2 text-center">Sit. Piloto</th>
                                    <th className="py-2 px-2 text-center">Data Mov. Piloto</th>
                                    <th className="py-2 px-2 text-center">Sit. SED</th>
                                    <th className="py-2 px-2 text-center">Data Mov. SED</th>
                                    <th className="py-2 px-3">RA</th>
                                    <th className="py-2 px-2 text-center">IM</th>
                                    <th className="py-2 px-3">Observações (Piloto)</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                  {(comp.turmaSed?.alunos || []).map((alSed, idxSed) => {
                                    const alPil = mapaPareamento.get(idxSed);
                                    const sitPil = alPil
                                      ? normalizarSituacaoEscolar(
                                          alPil.situacao || alPil.situacaoNormalizada
                                        )
                                      : '';
                                    const sitSed = normalizarSituacaoEscolar(
                                      alSed.situacao || alSed.situacaoNormalizada
                                    );
                                    const mudou =
                                      !alPil ||
                                      sitPil !== sitSed ||
                                      alPil.nr !== alSed.nr ||
                                      normalizarNomeAluno(alPil.nome) !== alSed.nomeNormalizado;

                                    return (
                                      <tr
                                        key={`${alSed.nr}-${alSed.raLimpo || idxSed}`}
                                        className={
                                          mudou
                                            ? 'bg-amber-50 font-semibold'
                                            : sitSed !== 'ATIVO'
                                            ? 'bg-slate-50/80 text-slate-600'
                                            : ''
                                        }
                                      >
                                        <td className="py-1.5 px-3">{alPil?.rm || '—'}</td>
                                        <td className="py-1.5 px-2 text-center font-bold">
                                          {alSed.nr}
                                          {alPil && alPil.nr !== alSed.nr && (
                                            <div className="text-[10px] font-semibold text-amber-800">
                                              (Pil.: {alPil.nr})
                                            </div>
                                          )}
                                        </td>
                                        <td className="py-1.5 px-3">{alSed.nome}</td>
                                        <td className="py-1.5 px-2 text-center">
                                          {alPil ? alPil.situacao || 'ATIVO' : 'NÃO CONSTAVA'}
                                        </td>
                                        <td className="py-1.5 px-2 text-center">
                                          {alPil?.dataMovimentacao || '—'}
                                        </td>
                                        <td className="py-1.5 px-2 text-center font-bold">
                                          {sitSed}
                                        </td>
                                        <td className="py-1.5 px-2 text-center">
                                          {alSed.dataMovimentacaoCurta || '—'}
                                        </td>
                                        <td className="py-1.5 px-3 font-mono text-[11px]">
                                          {alSed.raFormatado}
                                        </td>
                                        <td className="py-1.5 px-2 text-center font-semibold">
                                          {alPil?.direitoImagem || ''}
                                        </td>
                                        <td className="py-1.5 px-3 text-slate-600">
                                          {alPil?.observacoes || alSed.deficiencia || ''}
                                        </td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            </div>
                          </div>
                          );
                        })()}
                      </div>
                    );
                  })
                )}
              </div>
            </>
          )}
        </>
      )}

      {/* ====================================================================
          SUB-ABA 2: PROCURAR E EDITAR ALUNO (COM FILTROS AVANÇADOS)
      ==================================================================== */}
      {currentSubTab === 'procurarAluno' && (
        <div className="space-y-5">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4 shadow-xs">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Procurar e Editar Alunos
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Filtre por ano, sala, transporte ou Bolsa Família para consultar e editar na Lista Piloto.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="h-8 inline-flex items-center px-3 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-900 font-semibold">
                  {alunosFiltradosProcurarTodos.length > alunosFiltradosProcurar.length
                    ? `Exibindo ${alunosFiltradosProcurar.length} de ${alunosFiltradosProcurarTodos.length} aluno(s)`
                    : `${alunosFiltradosProcurarTodos.length} aluno(s)`}
                </span>
                <button
                  type="button"
                  onClick={imprimirListaFiltrada}
                  disabled={alunosFiltradosProcurarTodos.length === 0}
                  className="h-8 inline-flex items-center gap-1.5 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold cursor-pointer disabled:opacity-40"
                  title="Imprimir relação completa dos alunos filtrados"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Imprimir Lista ({alunosFiltradosProcurarTodos.length})
                </button>
                {(filtroAnoSerie !== 'TODOS' ||
                  filtroSalaEspecifica !== 'TODAS' ||
                  filtroTransporteObs !== 'TODOS' ||
                  filtroBolsaProcurar !== 'TODOS' ||
                  termoProcurarAluno) && (
                  <button
                    type="button"
                    onClick={() => {
                      setTermoProcurarAluno('');
                      setFiltroAnoSerie('TODOS');
                      setFiltroSalaEspecifica('TODAS');
                      setFiltroTransporteObs('TODOS');
                      setFiltroBolsaProcurar('TODOS');
                    }}
                    className="h-8 px-3 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold cursor-pointer"
                  >
                    Limpar Filtros
                  </button>
                )}
              </div>
            </div>

            {/* Grade de Filtros Avançados */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3 pt-1">
              {/* 1. Busca por Nome / RA / RM / Obs */}
              <div className="lg:col-span-2 relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={termoProcurarAluno}
                  onChange={(e) => setTermoProcurarAluno(e.target.value)}
                  placeholder="Pesquisar por Nome, RA, RM, NIS ou Observação..."
                  className="w-full pl-10 pr-4 py-2.5 text-xs font-semibold rounded-xl border border-slate-300 focus:border-indigo-600 outline-none"
                />
              </div>

              {/* 2. Filtro por Ano / Série (ex: Todos do 1° Ano) */}
              <div>
                <select
                  value={filtroAnoSerie}
                  onChange={(e) => {
                    setFiltroAnoSerie(e.target.value);
                    setFiltroSalaEspecifica('TODAS');
                  }}
                  className="w-full px-3 py-2.5 text-xs font-bold rounded-xl border border-slate-300 bg-white text-slate-800"
                >
                  <option value="TODOS">Ano / Série: Todos</option>
                  <option value="PRE">Educação Infantil / Pré-Escola</option>
                  <option value="FUND_1">Todos do 1° Ano</option>
                  <option value="FUND_2">Todos do 2° Ano</option>
                  <option value="FUND_3">Todos do 3° Ano</option>
                  <option value="FUND_4">Todos do 4° Ano</option>
                  <option value="FUND_5">Todos do 5° Ano</option>
                  <option value="AEE">AEE (Educação Especial)</option>
                </select>
              </div>

              {/* 3. Filtro por Sala / Turma Específica */}
              <div>
                <select
                  value={filtroSalaEspecifica}
                  onChange={(e) => setFiltroSalaEspecifica(e.target.value)}
                  className="w-full px-3 py-2.5 text-xs font-bold rounded-xl border border-slate-300 bg-white text-slate-800"
                >
                  <option value="TODAS">Sala / Turma: Todas ({turmasPiloto.length})</option>
                  {turmasPiloto.map((t) => (
                    <option key={t.idUnico} value={t.idUnico}>
                      {obterNomeTurmaDaPlanilha(t.planilhaNome)}
                    </option>
                  ))}
                </select>
              </div>

              {/* 4. Filtro por TEG / Peruas Escolares / Saída / Obs */}
              <div>
                <select
                  value={filtroTransporteObs}
                  onChange={(e) => setFiltroTransporteObs(e.target.value)}
                  className="w-full px-3 py-2.5 text-xs font-bold rounded-xl border border-indigo-300 bg-indigo-50/40 text-indigo-950"
                >
                  <option value="TODOS">Transporte / Peruas / Obs: Todos</option>
                  <option value="TODAS_PERUAS">
                    🚐 Todas as Peruas Escolares (Tio Tiago / Zezinho / Outras)
                  </option>
                  {tagsObsConfig.map((tag) => (
                    <option key={tag.id} value={`TAG::${tag.sigla}`}>
                      {tag.rotulo}
                    </option>
                  ))}
                  <option value="COM_DEFICIENCIA">
                    🧩 Com Deficiência / Educação Especial
                  </option>
                </select>
              </div>
            </div>

            {/* Atalhos Rápidos de Filtro em 1 Clique (Chips) */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-bold text-slate-500 mr-1">Filtros Rápidos:</span>
                <button
                  type="button"
                  onClick={() =>
                    setFiltroTransporteObs(filtroTransporteObs === 'TAG::TEG' ? 'TODOS' : 'TAG::TEG')
                  }
                  className={`min-h-8 px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                    filtroTransporteObs === 'TAG::TEG'
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                  }`}
                >
                  TEG
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setFiltroTransporteObs(
                      filtroTransporteObs === 'COM_DEFICIENCIA' ? 'TODOS' : 'COM_DEFICIENCIA'
                    )
                  }
                  className={`min-h-8 px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                    filtroTransporteObs === 'COM_DEFICIENCIA'
                      ? 'bg-purple-600 text-white border-purple-600'
                      : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                  }`}
                >
                  Deficiência / AEE
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setFiltroTransporteObs(
                      filtroTransporteObs === 'TODAS_PERUAS' ? 'TODOS' : 'TODAS_PERUAS'
                    )
                  }
                  className={`min-h-8 px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                    filtroTransporteObs === 'TODAS_PERUAS'
                      ? 'bg-amber-600 text-white border-amber-600'
                      : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                  }`}
                >
                  Todas Peruas
                </button>

                {tagsObsConfig
                  .filter((t) => t.sigla !== 'TEG')
                  .map((tag) => {
                    const valFiltro = `TAG::${tag.sigla}`;
                    const ativo = filtroTransporteObs === valFiltro;
                    return (
                      <button
                        key={tag.id}
                        type="button"
                        onClick={() => setFiltroTransporteObs(ativo ? 'TODOS' : valFiltro)}
                        className={`min-h-8 px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                          ativo
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                        }`}
                      >
                        {tag.sigla}
                      </button>
                    );
                  })}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <select
                  value={filtroBolsaProcurar}
                  onChange={(e) => setFiltroBolsaProcurar(e.target.value as any)}
                  className="px-3 py-1 text-xs font-bold rounded-lg border border-slate-300 bg-white text-slate-800"
                >
                  <option value="TODOS">Situação: Todos (Ativos + Movimentados)</option>
                  <option value="APENAS_ATIVOS">Apenas Alunos ATIVOS</option>
                  <option value="APENAS_MOVIMENTADOS">
                    Apenas Movimentados (TRAN, BXTR, REMA, NCOM)
                  </option>
                  <option value="BOLSA_FAMILIA">Apenas Cadastrados no Bolsa Família</option>
                </select>
              </div>
            </div>
          </div>

          {todosAlunosEnriquecidos.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-10 text-center text-sm text-slate-500">
              Conecte a pasta das Listas Piloto do Google Drive para consultar e editar a ficha dos
              alunos.
            </div>
          ) : alunosFiltradosProcurar.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-10 text-center text-sm text-slate-500">
              Nenhum aluno encontrado para os filtros selecionados.
            </div>
          ) : (
            /* LISTA VERTICAL (UM ALUNO ABAIXO DO OUTRO) */
            <div className="flex flex-col space-y-3">
              {alunosFiltradosProcurar.map((item, idx) => {
                const {
                  aluno,
                  turma,
                  nomeTurmaExibicao,
                  horarioPadrao,
                  infoBolsa,
                  tagsPresentes
                } = item;
                const ehAtivo = aluno.situacaoNormalizada === 'ATIVO';
                const cardKey = `${turma.idUnico}::${aluno.linhaPlanilha}::${aluno.nr}`;
                const estaEditando = alunoEmEdicaoKey === cardKey && formEdicaoAluno !== null;

                return (
                  <div
                    key={`${cardKey}-${idx}`}
                    className={`bg-white rounded-2xl border p-4 shadow-xs transition space-y-3 ${
                      estaEditando
                        ? 'border-indigo-500 ring-2 ring-indigo-500/20'
                        : 'border-slate-200 hover:border-indigo-300'
                    }`}
                  >
                    {/* Topo da Ficha: Nome + Tags Acumulativas (@, TEG, Peruas) + Status + Bolsa Família */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-base font-extrabold text-slate-900">{aluno.nome}</h3>
                          <button
                            onClick={() =>
                              copiarTexto(aluno.nome, `ficha-nome-${turma.idUnico}-${aluno.nr}`)
                            }
                            className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-slate-100"
                            title="Copiar nome"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>

                          {/* Badges das Tags Acumulativas presentes nas observações (@, TEG, Tio Tiago, Tio Zezinho) */}
                          {tagsPresentes.map((tg) => (
                            <span
                              key={tg.id}
                              className={`px-2 py-0.5 rounded-md border text-[10px] font-extrabold ${tg.corClasse}`}
                            >
                              {tg.sigla}
                            </span>
                          ))}
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          Turma: <strong className="text-indigo-700">{nomeTurmaExibicao}</strong>
                          {turma.professora ? ` • Profª ${turma.professora}` : ''} • Horário:{' '}
                          <strong>{horarioPadrao}</strong>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                            ehAtivo
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-200 text-amber-950'
                          }`}
                        >
                          {ehAtivo
                            ? 'ATIVO'
                            : `${aluno.situacaoNormalizada}${
                                aluno.dataMovimentacao ? ` (${aluno.dataMovimentacao})` : ''
                              }`}
                        </span>

                        {infoBolsa ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-extrabold">
                            <HeartHandshake className="w-3 h-3" />
                            BOLSA FAMÍLIA: SIM
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 text-[10px] font-semibold">
                            Bolsa Família: Não consta
                          </span>
                        )}

                        <button
                          type="button"
                          onClick={() => abrirEdicaoDiretaAluno(turma, aluno)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-bold transition cursor-pointer ${
                            estaEditando
                              ? 'bg-slate-800 text-white'
                              : 'bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200'
                          }`}
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          {estaEditando ? 'Fechar Edição' : 'Editar na Lista Piloto'}
                        </button>
                      </div>
                    </div>

                    {/* Linha de Dados Escolares (RM, Nº, RA, Nascimento) */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2 border-t border-slate-100 text-xs">
                      <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80">
                        <div className="text-[10px] font-bold uppercase text-slate-400">
                          RM (Unidade)
                        </div>
                        <div className="font-extrabold text-slate-900 text-sm mt-0.5">
                          {aluno.rm || 'Não inf.'}
                        </div>
                      </div>

                      <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80">
                        <div className="text-[10px] font-bold uppercase text-slate-400">
                          Nº Chamada
                        </div>
                        <div className="font-extrabold text-slate-900 text-sm mt-0.5">
                          Nº {aluno.nr}
                        </div>
                      </div>

                      <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80">
                        <div className="text-[10px] font-bold uppercase text-slate-400">
                          R.A. do Aluno
                        </div>
                        <div className="font-extrabold text-slate-900 font-mono text-xs mt-0.5 flex items-center gap-1">
                          <span>{aluno.ra || 'Não inf.'}</span>
                          {aluno.ra && (
                            <button
                              onClick={() =>
                                copiarTexto(aluno.ra, `ficha-ra-${turma.idUnico}-${aluno.nr}`)
                              }
                              className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-slate-200/70"
                              title="Copiar RA"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80">
                        <div className="text-[10px] font-bold uppercase text-slate-400">
                          Nascimento
                        </div>
                        <div className="font-extrabold text-slate-900 text-xs mt-0.5">
                          {aluno.dataNascimento || 'Não inf.'}
                        </div>
                      </div>
                    </div>

                    {aluno.observacoes && (
                      <div className="px-3 py-1.5 rounded-lg bg-purple-50 border border-purple-200 text-purple-900 text-xs font-semibold">
                        Observações na Lista Piloto: <strong>{aluno.observacoes}</strong>
                      </div>
                    )}

                    {/* PAINEL DE EDIÇÃO DIRETA NA LISTA PILOTO (RM, NOME, RA, SITUAÇÃO, IM E CHECKBOXES ACUMULATIVOS DE OBS) */}
                    {estaEditando && formEdicaoAluno && (
                      <div className="p-3.5 sm:p-4 rounded-xl bg-indigo-50/70 border border-indigo-200 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h4 className="text-xs font-extrabold uppercase tracking-wider text-indigo-950 flex items-center gap-1.5">
                            <Edit3 className="w-4 h-4 text-indigo-600 shrink-0" />
                            Editar Dados do Aluno na Planilha "{formEdicaoAluno.turmaExibicao}"
                          </h4>
                          <span className="text-[11px] text-indigo-700 font-medium">
                            Linha {formEdicaoAluno.linhaPlanilha} • Chamada Nº {formEdicaoAluno.nr}
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-6 gap-3 text-xs">
                          <div className="md:col-span-2">
                            <label className="block font-bold text-slate-700 mb-1">
                              Nome do Aluno
                            </label>
                            <input
                              type="text"
                              value={formEdicaoAluno.nome}
                              onChange={(e) =>
                                setFormEdicaoAluno({ ...formEdicaoAluno, nome: e.target.value })
                              }
                              className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-bold"
                            />
                          </div>

                          <div>
                            <label className="block font-bold text-slate-700 mb-1">
                              RM (Escola)
                            </label>
                            <input
                              type="text"
                              value={formEdicaoAluno.rm}
                              onChange={(e) =>
                                setFormEdicaoAluno({ ...formEdicaoAluno, rm: e.target.value })
                              }
                              className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-bold"
                            />
                          </div>

                          <div>
                            <label className="block font-bold text-slate-700 mb-1">R.A.</label>
                            <input
                              type="text"
                              value={formEdicaoAluno.ra}
                              onChange={(e) =>
                                setFormEdicaoAluno({ ...formEdicaoAluno, ra: e.target.value })
                              }
                              className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-mono font-bold"
                            />
                          </div>

                          <div>
                            <label className="block font-bold text-slate-700 mb-1">
                              Nascimento
                            </label>
                            <input
                              type="text"
                              value={formEdicaoAluno.dataNascimento}
                              onChange={(e) =>
                                setFormEdicaoAluno({
                                  ...formEdicaoAluno,
                                  dataNascimento: e.target.value
                                })
                              }
                              className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-bold"
                            />
                          </div>

                          <div>
                            <label className="block font-bold text-slate-700 mb-1">
                              Direito Imagem (IM)
                            </label>
                            <select
                              value={formEdicaoAluno.direitoImagem}
                              onChange={(e) =>
                                setFormEdicaoAluno({
                                  ...formEdicaoAluno,
                                  direitoImagem: e.target.value
                                })
                              }
                              className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white font-bold"
                            >
                              <option value="">(Em branco) Sem info</option>
                              <option value="P+UE">P+UE (Público + UE)</option>
                              <option value="P">P (Público)</option>
                              <option value="UE">UE (Unidade Escolar)</option>
                              <option value="NÃO">NÃO (Não autorizado)</option>
                            </select>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-6 gap-3 text-xs">
                          <div>
                            <label className="block font-bold text-slate-700 mb-1">
                              Situação (SIT.)
                            </label>
                            <select
                              value={formEdicaoAluno.situacao.toUpperCase()}
                              onChange={(e) =>
                                setFormEdicaoAluno({
                                  ...formEdicaoAluno,
                                  situacao: e.target.value
                                })
                              }
                              className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white font-bold"
                            >
                              <option value="">ATIVO (Em branco)</option>
                              <option value="TRAN">TRAN (Transferido)</option>
                              <option value="BXTR">BXTR (Baixa Transf.)</option>
                              <option value="REMA">REMA (Remanejado)</option>
                              <option value="NCOM">NCOM (Não Comparecido)</option>
                              <option value="CEDE">CEDE (Cessão Desist.)</option>
                              <option value="ABAN">ABAN (Abandono)</option>
                            </select>
                          </div>

                          <div>
                            <label className="block font-bold text-slate-700 mb-1">
                              Data Mov. / Chegada
                            </label>
                            <input
                              type="text"
                              value={formEdicaoAluno.dataMovimentacao}
                              onChange={(e) =>
                                setFormEdicaoAluno({
                                  ...formEdicaoAluno,
                                  dataMovimentacao: e.target.value
                                })
                              }
                              placeholder="DD/MM"
                              className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-bold"
                            />
                          </div>

                          <div className="md:col-span-4 space-y-2">
                            <label className="block font-bold text-slate-700">
                              Observações Acumulativas (Marque nos checkboxes ou digite abaixo):
                            </label>
                            <input
                              type="text"
                              value={formEdicaoAluno.observacoes}
                              onChange={(e) =>
                                setFormEdicaoAluno({
                                  ...formEdicaoAluno,
                                  observacoes: e.target.value
                                })
                              }
                              placeholder="Ex: TIO TIAGO | @ | TEG | MS: 16/09"
                              className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-semibold"
                            />

                            {/* Checkboxes Acumulativos (@, TEG, Tio Tiago, Tio Zezinho, etc.) */}
                            <div className="flex flex-wrap items-center gap-2 pt-0.5">
                              {tagsObsConfig.map((tag) => {
                                const marcado = observacaoContemTag(
                                  formEdicaoAluno.observacoes,
                                  tag.sigla
                                );
                                return (
                                  <label
                                    key={tag.id}
                                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-bold cursor-pointer select-none transition ${
                                      marcado
                                        ? tag.corClasse
                                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                                    }`}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={marcado}
                                      onChange={(e) => {
                                        const novoTexto = alternarTagNaObservacao(
                                          formEdicaoAluno.observacoes,
                                          tag.sigla,
                                          e.target.checked
                                        );
                                        setFormEdicaoAluno({
                                          ...formEdicaoAluno,
                                          observacoes: novoTexto
                                        });
                                      }}
                                      className="w-3.5 h-3.5 rounded"
                                    />
                                    <span>{tag.rotulo}</span>
                                  </label>
                                );
                              })}
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2 pt-2 border-t border-indigo-200/60">
                          <button
                            type="button"
                            onClick={() => {
                              setAlunoEmEdicaoKey(null);
                              setFormEdicaoAluno(null);
                            }}
                            className="w-full sm:w-auto px-4 py-2.5 sm:py-2 rounded-xl bg-white border border-slate-300 text-slate-700 text-xs font-bold hover:bg-slate-50 cursor-pointer"
                          >
                            Cancelar
                          </button>

                          <button
                            type="button"
                            onClick={salvarEdicaoDiretaAlunoNoSheets}
                            disabled={salvandoEdicaoAluno}
                            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 sm:py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold shadow-xs cursor-pointer disabled:opacity-50"
                          >
                            {salvandoEdicaoAluno ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Save className="w-3.5 h-3.5" />
                            )}
                            Salvar Alteração na Planilha (Google Sheets)
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Dados do Bolsa Família quando o aluno é beneficiário */}
                    {infoBolsa && (
                      <div className="p-3 rounded-xl bg-emerald-50/80 border border-emerald-200 text-xs text-emerald-950 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-3">
                          <span className="font-bold flex items-center gap-1.5">
                            <HeartHandshake className="w-4 h-4 text-emerald-600" />
                            Programa Bolsa Família
                          </span>
                          {infoBolsa.responsavel && (
                            <span className="text-[11px] text-emerald-800">
                              Responsável: <strong>{infoBolsa.responsavel}</strong>
                            </span>
                          )}
                          {infoBolsa.frequenciaPercentual && (
                            <span className="text-[11px] text-emerald-800">
                              Frequência Ciclo: <strong>{infoBolsa.frequenciaPercentual}</strong>
                            </span>
                          )}
                          {infoBolsa.statusCiclo && (
                            <span className="text-[11px] text-emerald-800">
                              Status: <strong>{infoBolsa.statusCiclo}</strong>
                            </span>
                          )}
                        </div>
                        {infoBolsa.nis && (
                          <span className="font-mono font-bold bg-white px-2.5 py-0.5 rounded border border-emerald-200 text-xs">
                            NIS: {infoBolsa.nis}
                          </span>
                        )}
                      </div>
                    )}

                    {/* Botões Rápidos para Emitir Declaração deste Aluno */}
                    <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                      {onAbrirDeclaracaoAluno && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            onClick={() =>
                              onAbrirDeclaracaoAluno('matricula', {
                                nome: aluno.nome,
                                ra: aluno.ra,
                                dataNascimento: aluno.dataNascimento,
                                turma: nomeTurmaExibicao
                              })
                            }
                            className="px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 text-[11px] font-bold cursor-pointer"
                          >
                            Decl. Matrícula
                          </button>

                          <button
                            onClick={() =>
                              onAbrirDeclaracaoAluno('transferencia', {
                                nome: aluno.nome,
                                ra: aluno.ra,
                                dataNascimento: aluno.dataNascimento,
                                turma: nomeTurmaExibicao
                              })
                            }
                            className="px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 text-[11px] font-bold cursor-pointer"
                          >
                            Decl. Transferência
                          </button>

                          <button
                            onClick={() =>
                              onAbrirDeclaracaoAluno('conclusao', {
                                nome: aluno.nome,
                                ra: aluno.ra,
                                dataNascimento: aluno.dataNascimento,
                                turma: nomeTurmaExibicao
                              })
                            }
                            className="px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 text-[11px] font-bold cursor-pointer"
                          >
                            Decl. Conclusão
                          </button>

                          <button
                            onClick={() =>
                              onAbrirDeclaracaoAluno('convocacao', {
                                nome: aluno.nome,
                                ra: aluno.ra,
                                dataNascimento: aluno.dataNascimento,
                                turma: nomeTurmaExibicao
                              })
                            }
                            className="px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-900 text-[11px] font-bold cursor-pointer"
                          >
                            Convocação
                          </button>

                          <button
                            onClick={() =>
                              onAbrirDeclaracaoAluno('faltas', {
                                nome: aluno.nome,
                                ra: aluno.ra,
                                dataNascimento: aluno.dataNascimento,
                                turma: nomeTurmaExibicao
                              })
                            }
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-900 text-[11px] font-bold cursor-pointer"
                          >
                            Decl. c/ Faltas (CRAS)
                          </button>
                        </div>
                      )}

                      {turma.planilhaUrl && (
                        <a
                          href={turma.planilhaUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-600 hover:underline"
                        >
                          <FileSpreadsheet className="w-3.5 h-3.5" />
                          Planilha
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ====================================================================
          SUB-ABA 3: TURMAS & PLANILHAS DE LISTA PILOTO NO DRIVE (LEITURA ENXUTA + FICHA DO ALUNO)
      ==================================================================== */}
      {currentSubTab === 'turmas' && (
        <div className="space-y-5">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Turmas da Lista Piloto ({turmasPiloto.length})
                </h2>
                <p className="text-xs text-slate-500">
                  Consulte os alunos por turma e clique em um aluno para abrir a ficha completa com observações e direito de imagem.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSubTab('conferencia')}
                  className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
                >
                  <ClipboardCheck className="w-4 h-4 text-indigo-600" />
                  Conferência SED
                </button>
              </div>
            </div>

            {turmasPiloto.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 p-6 sm:p-10 text-center space-y-3">
                <FolderOpen className="w-10 h-10 text-slate-400 mx-auto" />
                <div className="space-y-1">
                  <h3 className="text-sm sm:text-base font-bold text-slate-800">
                    Nenhuma Lista Piloto carregada para {anoReferencia || new Date().getFullYear()}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-500 max-w-lg mx-auto">
                    Conecte a pasta das Listas Piloto em <strong>Configurações</strong> ou abra <strong>Conferência SED</strong> para importar o PDF da SED e criar as turmas.
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setSubTab('conferencia')}
                    className="min-h-[44px] px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
                  >
                    Importar PDF da SED
                  </button>
                  <button
                    type="button"
                    onClick={() => carregarListasPilotoDoDrive(false)}
                    disabled={carregandoPiloto}
                    className="min-h-[44px] px-4 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 text-xs font-bold cursor-pointer disabled:bg-slate-100 disabled:text-slate-400"
                  >
                    Atualizar do Drive
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5">
                {turmasPiloto.map((t) => {
                  const nomeTurmaPlanilha = obterNomeTurmaDaPlanilha(t.planilhaNome);
                  const selecionada = turmaAtivaDetalhe?.idUnico === t.idUnico;
                  return (
                    <button
                      key={t.idUnico}
                      onClick={() => {
                        setTurmaSelecionadaConsulta(t.idUnico);
                        setBuscaAlunoTurma('');
                      }}
                      className={`min-h-[64px] p-3 rounded-xl border text-left transition cursor-pointer ${
                        selecionada
                          ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                          : 'bg-slate-50 hover:bg-indigo-50/60 border-slate-200 text-slate-800'
                      }`}
                    >
                      <div className="font-extrabold text-xs truncate" title={t.planilhaNome}>
                        {nomeTurmaPlanilha}
                      </div>
                      <div
                        className={`text-xs mt-1 ${
                          selecionada ? 'text-indigo-100' : 'text-slate-500'
                        }`}
                      >
                        {t.totalAtivos} ativos • {t.totalAlunos} total
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {turmaAtivaDetalhe && (() => {
            const turmaSedCorresp = turmasSed.find(
              (ts) => ts.turmaCodigo === turmaAtivaDetalhe.turmaCodigo
            );
            const metaAtiva = obterMetadadosEfetivosTurma(
              turmaAtivaDetalhe,
              metadadosTurmasMap,
              {
                nrClasseFallback: turmaSedCorresp?.nrClasse,
                anoLetivoFallback: String(anoReferencia || new Date().getFullYear())
              }
            );
            const termoBuscaTurma = normalizarNomeAluno(buscaAlunoTurma);
            const alunosTurmaFiltrados = turmaAtivaDetalhe.alunos.filter((al) => {
              if (!termoBuscaTurma) return true;
              const alvo = normalizarNomeAluno(
                `${al.nr} ${al.nome} ${al.ra || ''} ${al.rm || ''} ${al.situacao || ''}`
              );
              return alvo.includes(termoBuscaTurma);
            });
            return (
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
              <div className="px-4 sm:px-5 py-3.5 sm:py-4 bg-slate-50 border-b border-slate-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-extrabold text-slate-900">
                      {obterNomeTurmaDaPlanilha(turmaAtivaDetalhe.planilhaNome)}
                    </h3>
                    <p className="text-xs text-slate-600">
                      {turmaAtivaDetalhe.totalAtivos} ativos de {turmaAtivaDetalhe.totalAlunos}{' '}
                      alunos na lista
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        abrirModalEditarDadosTurma(turmaAtivaDetalhe, turmaSedCorresp?.nrClasse)
                      }
                      className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 text-xs font-bold cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5 text-indigo-600" />
                      Dados da Turma / NR Classe
                    </button>
                    {turmaAtivaDetalhe.planilhaUrl && (
                      <a
                        href={turmaAtivaDetalhe.planilhaUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 text-xs font-bold"
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                        Planilha no Drive
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        handleImprimirTurmaPiloto(turmaAtivaDetalhe, turmaSedCorresp?.nrClasse)
                      }
                      className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      Imprimir Lista Piloto
                    </button>
                  </div>
                </div>

                {/* Resumo dos metadados oficiais da turma (saem na impressão A4) */}
                <div className="flex flex-wrap items-center gap-2 text-xs pt-2 border-t border-slate-200/80">
                  <span className="px-2.5 py-1 rounded-md bg-white border border-slate-200 text-slate-700 font-semibold">
                    SALA: <strong>{metaAtiva.sala || '—'}</strong>
                  </span>
                  <span
                    className={`px-2.5 py-1 rounded-md border font-semibold ${
                      metaAtiva.periodo === 'TARDE'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                        : 'bg-sky-50 border-sky-200 text-sky-900'
                    }`}
                  >
                    {metaAtiva.periodo === 'TARDE' ? 'TARDE' : 'MANHÃ'} ({metaAtiva.horarios})
                  </span>
                  <span className="px-2.5 py-1 rounded-md bg-white border border-slate-200 text-slate-700 font-semibold">
                    ANO: <strong>{metaAtiva.anoLetivo}</strong>
                  </span>
                  <span className="px-2.5 py-1 rounded-md bg-white border border-slate-200 text-slate-700 font-semibold">
                    PROFª: <strong>{metaAtiva.professora || '—'}</strong>
                  </span>
                  <span
                    className={`px-2.5 py-1 rounded-md border font-semibold ${
                      metaAtiva.nrClasse
                        ? 'bg-indigo-50 border-indigo-200 text-indigo-900'
                        : 'bg-amber-50 border-amber-200 text-amber-900'
                    }`}
                  >
                    NR CLASSE:{' '}
                    <strong className="font-mono">
                      {metaAtiva.nrClasse || 'Não cadastrado'}
                    </strong>
                  </span>
                </div>

                {/* Busca rápida + Legenda de siglas (mínimo 12px) */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5 pt-1">
                  <div className="relative flex-1 max-w-sm">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={buscaAlunoTurma}
                      onChange={(e) => setBuscaAlunoTurma(e.target.value)}
                      placeholder="Filtrar aluno por nome, nº, RA ou RM..."
                      className="w-full min-h-[40px] pl-9 pr-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
                    <span className="font-bold text-slate-700">Siglas:</span>
                    <span className="px-2 py-0.5 rounded bg-white border border-slate-200">
                      <strong>RM</strong> Registro Matrícula
                    </span>
                    <span className="px-2 py-0.5 rounded bg-white border border-slate-200">
                      <strong>RA</strong> Registro Aluno
                    </span>
                    <span className="px-2 py-0.5 rounded bg-white border border-slate-200">
                      <strong>IM</strong> Direito de Imagem
                    </span>
                    <span className="px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-900 break-words">
                      <strong>TRAN / REMA / BXTR / NCOM</strong> Mov.
                    </span>
                  </div>
                </div>
              </div>

              {/* Cards Mobile enxutos: toque abre a Ficha do Aluno */}
              <div className="md:hidden divide-y divide-slate-100">
                {alunosTurmaFiltrados.map((al) => {
                  const ehMov = al.situacaoNormalizada !== 'ATIVO';
                  return (
                    <button
                      type="button"
                      key={`${al.linhaPlanilha}-${al.nr}`}
                      onClick={() =>
                        setFichaAlunoModal({ turma: turmaAtivaDetalhe, aluno: al })
                      }
                      className={`w-full min-h-[60px] text-left p-3.5 flex items-center justify-between gap-3 transition active:bg-slate-50 cursor-pointer ${
                        ehMov ? 'bg-amber-50/70' : 'bg-white'
                      }`}
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="font-bold text-sm text-slate-900 leading-snug">
                          <span className="text-slate-500 mr-1.5">{al.nr}.</span>
                          {al.nome}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                          <span>RM: <strong>{al.rm || '—'}</strong></span>
                          <span className="font-mono">RA: <strong>{al.ra || '—'}</strong></span>
                          {al.observacoes && (
                            <span className="text-indigo-700 font-semibold">• Com obs.</span>
                          )}
                        </div>
                      </div>
                      <div className="flex flex-col items-end gap-1 shrink-0">
                        {ehMov ? (
                          <span className="px-2 py-0.5 rounded-full bg-amber-200 text-amber-950 font-bold text-xs">
                            {al.situacao || al.situacaoNormalizada}
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-xs">
                            ATIVO
                          </span>
                        )}
                        <span className="text-xs font-semibold text-indigo-600">Ver ficha</span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Listagem Desktop reduzida (detalhes e observações completos na Ficha do Aluno) */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                    <tr>
                      <th className="py-3 px-3 w-14 text-center">N°</th>
                      <th className="py-3 px-3">Nome do Aluno</th>
                      <th className="py-3 px-3 text-center w-36">Situação</th>
                      <th className="py-3 px-3 w-24">RM</th>
                      <th className="py-3 px-3 w-40">RA</th>
                      <th className="py-3 px-3 text-right w-36">Detalhes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {alunosTurmaFiltrados.map((al) => {
                      const ehMov = al.situacaoNormalizada !== 'ATIVO';
                      return (
                        <tr
                          key={`${al.linhaPlanilha}-${al.nr}`}
                          onClick={() =>
                            setFichaAlunoModal({ turma: turmaAtivaDetalhe, aluno: al })
                          }
                          className={`transition hover:bg-indigo-50/40 cursor-pointer ${
                            ehMov ? 'bg-amber-50/70 text-slate-700' : 'bg-white'
                          }`}
                        >
                          <td className="py-2.5 px-3 text-center font-bold text-slate-600">
                            {al.nr}
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="font-semibold text-slate-900">{al.nome}</div>
                            {al.observacoes && (
                              <span className="inline-block mt-0.5 text-xs text-indigo-700 font-medium">
                                Possui observação na ficha
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            {ehMov ? (
                              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-amber-200 text-amber-950 font-bold text-xs">
                                {al.situacao || al.situacaoNormalizada}
                                {al.dataMovimentacao ? ` (${al.dataMovimentacao})` : ''}
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-xs">
                                ATIVO
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 font-medium text-slate-700">
                            {al.rm || '—'}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-slate-700">
                            {al.ra || '—'}
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setFichaAlunoModal({ turma: turmaAtivaDetalhe, aluno: al });
                              }}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-indigo-100 text-slate-800 hover:text-indigo-900 text-xs font-bold cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              Abrir ficha
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
            );
          })()}

          {/* Modal Ficha do Aluno (observações, IM, nascimento, movimentação e declarações) */}
          {fichaAlunoModal && (() => {
            const { turma, aluno } = fichaAlunoModal;
            const nomeTurmaFicha = obterNomeTurmaDaPlanilha(turma.planilhaNome);
            const infoIm = traduzirDireitoImagem(aluno.direitoImagem);
            const infoBolsaFicha = mapaBolsaPorNomeNormalizado.get(
              normalizarNomeAluno(aluno.nome)
            );
            return (
              <div
                role="dialog"
                aria-modal="true"
                className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[1px] flex items-end sm:items-center justify-center p-0 sm:p-4"
              >
                <div className="bg-white w-full sm:max-w-xl max-h-[90vh] flex flex-col rounded-t-3xl sm:rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
                  <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex items-start justify-between gap-3">
                    <div>
                      <span className="text-xs font-bold uppercase tracking-wider text-indigo-700">
                        Ficha do Aluno • {nomeTurmaFicha}
                      </span>
                      <h3 className="text-base sm:text-lg font-extrabold text-slate-900 mt-0.5">
                        {aluno.nr}. {aluno.nome}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setFichaAlunoModal(null)}
                      className="min-w-[40px] min-h-[40px] rounded-xl text-slate-500 hover:bg-slate-200 flex items-center justify-center cursor-pointer"
                      aria-label="Fechar ficha"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>

                  <div className="p-5 overflow-y-auto space-y-4 text-xs">
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                        <div className="text-slate-500 font-semibold">RM (Escola)</div>
                        <div className="text-sm font-bold text-slate-900 mt-0.5">
                          {aluno.rm || '—'}
                        </div>
                      </div>
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                        <div className="text-slate-500 font-semibold">RA</div>
                        <div className="text-sm font-mono font-bold text-slate-900 mt-0.5">
                          {aluno.ra || '—'}
                        </div>
                      </div>
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                        <div className="text-slate-500 font-semibold">Nascimento</div>
                        <div className="text-sm font-bold text-slate-900 mt-0.5">
                          {aluno.dataNascimento || '—'}
                        </div>
                      </div>
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                        <div className="text-slate-500 font-semibold">Situação</div>
                        <div className="text-sm font-bold text-slate-900 mt-0.5">
                          {aluno.situacao || 'ATIVO'}
                        </div>
                      </div>
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                        <div className="text-slate-500 font-semibold">Data Mov.</div>
                        <div className="text-sm font-bold text-slate-900 mt-0.5">
                          {aluno.dataMovimentacao || '—'}
                        </div>
                      </div>
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                        <div className="text-slate-500 font-semibold">Direito Imagem (IM)</div>
                        <div className="mt-1">
                          <span
                            className={`inline-block px-2 py-0.5 rounded border text-xs font-bold ${infoIm.corClasse}`}
                          >
                            {infoIm.sigla}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                      <div className="font-bold text-slate-700">Observações da Escola</div>
                      <div className="text-sm text-slate-900">
                        {aluno.observacoes || 'Nenhuma observação registrada.'}
                      </div>
                    </div>

                    {infoBolsaFicha && (
                      <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-950 space-y-1">
                        <div className="font-bold flex items-center gap-1.5">
                          <HeartHandshake className="w-4 h-4 text-emerald-700" />
                          Bolsa Família
                        </div>
                        <div>
                          NIS: <strong className="font-mono">{infoBolsaFicha.nis || '—'}</strong>
                          {infoBolsaFicha.frequenciaPercentual
                            ? ` • Frequência: ${infoBolsaFicha.frequenciaPercentual}`
                            : ''}
                        </div>
                      </div>
                    )}

                    {onAbrirDeclaracaoAluno && (
                      <div className="space-y-2 pt-1">
                        <div className="font-bold text-slate-700">Emitir Declaração</div>
                        <div className="flex flex-wrap gap-2">
                          {(
                            [
                              ['matricula', 'Matrícula'],
                              ['transferencia', 'Transferência'],
                              ['conclusao', 'Conclusão'],
                              ['convocacao', 'Convocação'],
                              ['faltas', 'Faltas (CRAS)']
                            ] as const
                          ).map(([tipo, rotulo]) => (
                            <button
                              key={tipo}
                              type="button"
                              onClick={() => {
                                setFichaAlunoModal(null);
                                onAbrirDeclaracaoAluno(tipo, {
                                  nome: aluno.nome,
                                  ra: aluno.ra,
                                  dataNascimento: aluno.dataNascimento,
                                  turma: nomeTurmaFicha
                                });
                              }}
                              className="min-h-[40px] px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-900 text-xs font-bold cursor-pointer"
                            >
                              {rotulo}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end">
                    <button
                      type="button"
                      onClick={() => setFichaAlunoModal(null)}
                      className="min-h-[44px] px-5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                    >
                      Fechar
                    </button>
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* ====================================================================
          SUB-ABA 3.5: QE - QUADRO ESCOLAR
      ==================================================================== */}
      {currentSubTab === 'quadroEscolar' && (
        <QuadroEscolarView
          turmasPiloto={turmasPiloto}
          escolaNome={escolaNome}
          anoReferencia={anoReferencia}
          carregandoPiloto={carregandoPiloto}
          onSincronizarDrive={() => carregarListasPilotoDoDrive(false)}
          onSelecionarTurmaParaConsultar={(idUnico) => {
            setTurmaSelecionadaConsulta(idUnico);
            setSubTab('turmas');
          }}
        />
      )}

      {/* ====================================================================
          SUB-ABA 4: PASTA DO DRIVE, PERUAS ESCOLARES & CONFIGURAÇÕES
      ==================================================================== */}
      {currentSubTab === 'config' && (
        <div className="max-w-4xl space-y-6">
          {/* Card 1: Pasta do Drive */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 space-y-5 shadow-xs">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Pasta das Listas Piloto (Drive)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Informe o link ou ID da pasta do Google Drive com as planilhas das turmas.
                </p>
              </div>
              <AjudaConfigFlutuante
                id="piloto-pasta-drive"
                abertoId={ajudaConfigAberta}
                onToggle={toggleAjudaConfig}
                titulo="Pasta das Listas Piloto"
                oqueConfigurar="Cole o link da pasta do Google Drive que contém as planilhas de Lista Piloto de todas as turmas da escola."
                oqueFaz="Permite conferir e atualizar turmas existentes, criar novas Listas Piloto a partir do PDF da SED e manter a Chamada Escolar e o Quadro Escolar sincronizados."
                dica="O mesmo link fica espelhado na aba central de Configurações do sistema."
              />
            </div>

            <div className="space-y-3">
              <label className="block text-xs font-bold text-slate-700">
                Link ou ID da Pasta das Listas Piloto:
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={pastaInput}
                  onChange={(e) => setPastaInput(e.target.value)}
                  placeholder="https://drive.google.com/drive/folders/..."
                  className="flex-1 min-w-0 px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 focus:border-indigo-600 outline-none"
                />
                <button
                  onClick={() => carregarListasPilotoDoDrive(true)}
                  disabled={carregandoPiloto}
                  className="h-10 sm:h-auto inline-flex items-center justify-center gap-1.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs shrink-0 cursor-pointer disabled:opacity-50"
                >
                  {carregandoPiloto ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  Salvar e Carregar
                </button>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 space-y-1.5">
              <div className="text-xs font-bold text-slate-700">
                Matrícula Suplementar (MS) opcional na aplicação
              </div>
              <p className="text-xs text-slate-500">
                Ao aplicar alterações de uma sala ou de um aluno específico, o sistema pergunta se
                deseja <strong>Aplicar somente as correções</strong> ou{' '}
                <strong>Aplicar com matrícula suplementar</strong> (com data editável
                pré-preenchida com hoje), preservando sempre RM, direito de imagem e observações.
              </p>
            </div>
          </div>

          {/* Card 2: Configuração de Peruas Escolares, TEG, @ e Informações Extras de Observação */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 space-y-5 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Peruas Escolares e Tags de Observação
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Configure peruas e marcadores (como <code>TEG</code> e <code>@</code>) para os filtros e coluna OBS.
                </p>
              </div>

              <button
                type="button"
                onClick={handleRestaurarTagsPadrao}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Restaurar Padrões
              </button>
            </div>

            {/* Lista de Tags Atuais */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {tagsObsConfig.map((tag) => (
                <div
                  key={tag.id}
                  className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded border text-xs font-extrabold ${tag.corClasse}`}
                      >
                        {tag.sigla}
                      </span>
                      <span className="text-[11px] font-bold uppercase text-slate-400">
                        {tag.categoria}
                      </span>
                    </div>
                    <div className="text-xs font-semibold text-slate-700 mt-1">{tag.rotulo}</div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleRemoverTag(tag.id)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                    title="Remover este marcador"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>

            {/* Adicionar Nova Perua Escolar ou Marcador */}
            <div className="p-4 rounded-xl bg-indigo-50/60 border border-indigo-200 space-y-3">
              <h3 className="text-xs font-bold text-indigo-950 flex items-center gap-1.5">
                <Plus className="w-4 h-4 text-indigo-600" />
                Adicionar Nova Perua Escolar ou Marcador de Observação
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Texto na Coluna OBS *
                  </label>
                  <input
                    type="text"
                    value={novaTagSigla}
                    onChange={(e) => setNovaTagSigla(e.target.value)}
                    placeholder="Ex: TIO JOÃO"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-bold uppercase"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Categoria</label>
                  <select
                    value={novaTagCategoria}
                    onChange={(e) => setNovaTagCategoria(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-bold"
                  >
                    <option value="PERUA">Perua Escolar</option>
                    <option value="TRANSPORTE">Transporte (Ex: TEG)</option>
                    <option value="SAIDA">Saída (Ex: @ Sozinho)</option>
                    <option value="OUTRO">Outro Marcador</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Descrição no Filtro (Opcional)
                  </label>
                  <input
                    type="text"
                    value={novaTagRotulo}
                    onChange={(e) => setNovaTagRotulo(e.target.value)}
                    placeholder="Ex: Perua: TIO JOÃO"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                  />
                </div>

                <div className="flex items-end">
                  <button
                    type="button"
                    onClick={handleAdicionarNovaTag}
                    className="w-full px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    Incluir Marcador
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {avisosPiloto.length > 0 && (
        <div className="bg-slate-100 border border-slate-200 rounded-xl p-3 text-xs text-slate-600 space-y-1">
          {avisosPiloto.map((av, idx) => (
            <div key={idx}>• {av}</div>
          ))}
        </div>
      )}

          {/* Modal de Criação de Lista Piloto a partir do SED (com Prévia + Proteção Anti-Sobrescrita) */}
      {modalCriarLista && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 backdrop-blur-[1px] p-3 sm:p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-5xl w-full max-h-[92vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 bg-slate-50/80 flex items-start justify-between gap-3 shrink-0">
              <div>
                <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                  <Plus className="w-4 h-4 text-indigo-600" />
                  Criar Lista Piloto a partir do PDF SED
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  Confira a prévia da turma antes de criar a planilha no Drive. RM, Direito de
                  Imagem (IM) e Observações nascem vazios para a escola preencher.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalCriarLista(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 cursor-pointer"
                aria-label="Fechar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 flex-1">
              {/* Seletor de Turma do PDF SED */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Turma extraída do PDF SED
                  </label>
                  <select
                    value={modalCriarLista.turmaSedKey}
                    onChange={(e) => {
                      const selecionada = turmasSed.find(
                        (ts) => `${ts.nrClasse}::${ts.turmaCodigo}` === e.target.value
                      );
                      if (selecionada) {
                        atualizarModalCriarLista({ turmaSed: selecionada });
                      }
                    }}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-900"
                  >
                    {turmasSed.map((ts) => {
                      const key = `${ts.nrClasse}::${ts.turmaCodigo}`;
                      const jaTem = construirPreviaListaPilotoDeSed(ts, turmasPiloto).jaExiste;
                      return (
                        <option key={key} value={key}>
                          {ts.turmaSed} ({ts.alunos.length} alunos) —{' '}
                          {jaTem ? 'JÁ EXISTE NO DRIVE' : 'Nova turma'}
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Nome da Planilha no Google Drive
                  </label>
                  <input
                    type="text"
                    value={modalCriarLista.nomePlanilha}
                    disabled={modalCriarLista.previa.jaExiste}
                    onChange={(e) =>
                      atualizarModalCriarLista({ nomePlanilha: e.target.value })
                    }
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-900 disabled:bg-slate-100"
                  />
                </div>
              </div>

              {/* Aviso de proteção anti-sobrescrita se a turma já tiver Lista Piloto */}
              {modalCriarLista.previa.jaExiste ? (
                <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 space-y-3">
                  <div className="flex items-start gap-2.5 text-amber-950">
                    <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <div className="text-sm font-extrabold">
                        Esta turma já possui Lista Piloto no Google Drive!
                      </div>
                      <p className="text-xs text-amber-900 leading-relaxed">
                        Planilha localizada:{' '}
                        <strong>
                          {modalCriarLista.previa.turmaExistente?.planilhaNome}
                        </strong>
                        . Para proteger <strong>RM</strong>, <strong>Direito de Imagem (IM)</strong>{' '}
                        e <strong>Observações</strong> da escola, o sistema não permite sobrescrever
                        uma Lista Piloto existente. Utilize o fluxo normal de{' '}
                        <strong>Conferência / Atualização</strong>.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const nomeBusca =
                          modalCriarLista.previa.turmaExistente?.turmaExibicao ||
                          modalCriarLista.previa.classe;
                        setModalCriarLista(null);
                        setSubTab('conferencia');
                        setFiltroStatusSala('TODAS');
                        setBuscaTurmaOuAluno(nomeBusca);
                      }}
                      className="h-9 px-3.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <ArrowRight className="w-3.5 h-3.5" />
                      Ir para Conferência / Atualização desta Turma
                    </button>
                    {modalCriarLista.previa.turmaExistente?.planilhaUrl && (
                      <a
                        href={modalCriarLista.previa.turmaExistente.planilhaUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="h-9 px-3.5 rounded-lg bg-white border border-amber-300 text-amber-900 text-xs font-bold inline-flex items-center gap-1.5 hover:bg-amber-100/50"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Abrir Planilha Existente
                      </a>
                    )}
                  </div>
                </div>
              ) : (
                <>
                  {/* Metadados editáveis da nova Lista Piloto */}
                  <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        Período (Cor)
                      </label>
                      <select
                        value={modalCriarLista.periodo}
                        onChange={(e) =>
                          atualizarModalCriarLista({
                            periodo: e.target.value as PeriodoListaPiloto
                          })
                        }
                        className="w-full h-8 px-2 rounded-lg border border-slate-300 bg-white text-xs font-bold"
                      >
                        <option value="MANHA">MANHÃ (Azul)</option>
                        <option value="TARDE">TARDE (Verde)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        Horários
                      </label>
                      <input
                        type="text"
                        value={modalCriarLista.horarios}
                        onChange={(e) =>
                          atualizarModalCriarLista({ horarios: e.target.value })
                        }
                        className="w-full h-8 px-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        Sala (nº)
                      </label>
                      <input
                        type="text"
                        value={modalCriarLista.sala}
                        onChange={(e) => atualizarModalCriarLista({ sala: e.target.value })}
                        placeholder="Ex: 04"
                        className="w-full h-8 px-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        NR CLASSE
                      </label>
                      <input
                        type="text"
                        value={modalCriarLista.nrClasse}
                        onChange={(e) =>
                          atualizarModalCriarLista({ nrClasse: e.target.value })
                        }
                        placeholder="Ex: 292116187"
                        className="w-full h-8 px-2 rounded-lg border border-indigo-300 bg-white text-xs font-mono font-bold text-indigo-950"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        Ano Letivo
                      </label>
                      <input
                        type="text"
                        value={modalCriarLista.anoLetivo}
                        onChange={(e) =>
                          atualizarModalCriarLista({ anoLetivo: e.target.value })
                        }
                        className="w-full h-8 px-2 rounded-lg border border-slate-300 bg-white text-xs font-bold"
                      />
                    </div>
                    <div className="col-span-2 sm:col-span-1">
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        Professora
                      </label>
                      <input
                        type="text"
                        value={modalCriarLista.professora}
                        onChange={(e) =>
                          atualizarModalCriarLista({ professora: e.target.value })
                        }
                        placeholder="Nome da profª"
                        className="w-full h-8 px-2 rounded-lg border border-slate-300 bg-white text-xs"
                      />
                    </div>
                  </div>

                  {/* Resumo e Prévia Fiel da Tabela */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2.5 py-1 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-900 font-bold">
                        Título: {modalCriarLista.previa.tituloTopo}
                      </span>
                      <span className="px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-900 font-bold">
                        {modalCriarLista.previa.totalAlunos} aluno(s) ({modalCriarLista.previa.totalAtivos} ativos / {modalCriarLista.previa.totalMovimentados} mov.)
                      </span>
                      {modalCriarLista.previa.nrClasse && (
                        <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 font-mono font-semibold">
                          NR CLASSE: {modalCriarLista.previa.nrClasse}
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] text-slate-500">
                      RM, IM e Observações serão criados em branco para a escola.
                    </span>
                  </div>

                  <div className="border border-slate-300 rounded-xl overflow-x-auto max-h-80">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="sticky top-0">
                        <tr
                          style={{
                            backgroundColor:
                              modalCriarLista.periodo === 'TARDE'
                                ? CORES_LISTA_PILOTO.TARDE_HEADER
                                : CORES_LISTA_PILOTO.MANHA_HEADER
                          }}
                          className="text-black font-bold"
                        >
                          <th className="py-2 px-2 text-center border border-slate-400">RM</th>
                          <th className="py-2 px-2 text-center border border-slate-400">N°</th>
                          <th className="py-2 px-2.5 border border-slate-400">NOME</th>
                          <th className="py-2 px-2 text-center border border-slate-400">SIT.</th>
                          <th className="py-2 px-2 text-center border border-slate-400">DATA MOV.</th>
                          <th className="py-2 px-2 text-center border border-slate-400">NASC.</th>
                          <th className="py-2 px-2 text-center border border-slate-400">RA</th>
                          <th className="py-2 px-2 text-center border border-slate-400">IM</th>
                          <th className="py-2 px-2.5 border border-slate-400">OBSERVAÇÕES</th>
                        </tr>
                      </thead>
                      <tbody>
                        {modalCriarLista.previa.linhas.map((l, idx) => (
                          <tr
                            key={`${l.nr}-${l.ra || idx}`}
                            style={{
                              backgroundColor: l.situacao
                                ? CORES_LISTA_PILOTO.MOVIMENTACAO_LINHA
                                : idx % 2 === 1
                                ? CORES_LISTA_PILOTO.ZEBRA_LINHA
                                : CORES_LISTA_PILOTO.LINHA_BRANCA
                            }}
                          >
                            <td className="py-1.5 px-2 text-center border border-slate-200 text-slate-400">
                              —
                            </td>
                            <td className="py-1.5 px-2 text-center font-bold border border-slate-200">
                              {l.nr}
                            </td>
                            <td className="py-1.5 px-2.5 font-medium border border-slate-200">
                              {l.nome}
                            </td>
                            <td className="py-1.5 px-2 text-center font-bold border border-slate-200">
                              {l.situacao}
                            </td>
                            <td className="py-1.5 px-2 text-center border border-slate-200">
                              {l.dataMovimentacao}
                            </td>
                            <td className="py-1.5 px-2 text-center border border-slate-200">
                              {l.dataNascimento}
                            </td>
                            <td className="py-1.5 px-2 text-center font-mono border border-slate-200">
                              {l.ra}
                            </td>
                            <td className="py-1.5 px-2 text-center border border-slate-200 text-slate-400">
                              —
                            </td>
                            <td className="py-1.5 px-2.5 border border-slate-200 text-slate-400">
                              —
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
              <button
                type="button"
                onClick={() =>
                  imprimirListaPilotoA4(
                    construirDadosImpressaoDePrevia(modalCriarLista.previa)
                  )
                }
                className="h-9 px-3.5 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Imprimir Prévia (A4)
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setModalCriarLista(null)}
                  className="h-9 px-4 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  Cancelar
                </button>
                {!modalCriarLista.previa.jaExiste && (
                  <button
                    type="button"
                    onClick={confirmarCriacaoListaPilotoNoDrive}
                    disabled={criandoListaPiloto}
                    className="h-9 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-50"
                  >
                    {criandoListaPiloto ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Save className="w-3.5 h-3.5" />
                    )}
                    Confirmar e Criar no Drive
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Cadastro / Edição dos Dados da Turma (NR CLASSE, Sala, Professora, Período, Horários, Ano) */}
      {modalEditarDadosTurma && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 backdrop-blur-[1px] p-4">
          <form
            onSubmit={salvarDadosDaTurmaModal}
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-lg w-full overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 bg-slate-50/80 flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                  <Edit3 className="w-4 h-4 text-indigo-600" />
                  Dados da Turma —{' '}
                  {obterNomeTurmaDaPlanilha(
                    modalEditarDadosTurma.turma.planilhaNome ||
                      modalEditarDadosTurma.turma.turmaExibicao
                  )}
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  Esses dados ficam salvos na turma e saem preenchidos automaticamente em toda
                  impressão A4 da Lista Piloto, sem tocar nos alunos.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalEditarDadosTurma(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 cursor-pointer"
                aria-label="Fechar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    NR CLASSE (Número da Classe SED)
                  </label>
                  <input
                    type="text"
                    value={modalEditarDadosTurma.nrClasse}
                    onChange={(e) =>
                      setModalEditarDadosTurma((prev) =>
                        prev ? { ...prev, nrClasse: e.target.value } : null
                      )
                    }
                    placeholder="Ex: 292116187 (deixe vazio para linha manual)"
                    className="w-full h-9 px-3 rounded-lg border border-indigo-300 bg-white text-xs font-mono font-bold text-indigo-950 focus:border-indigo-600 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    SALA (apenas o número da sala)
                  </label>
                  <input
                    type="text"
                    value={modalEditarDadosTurma.sala}
                    onChange={(e) =>
                      setModalEditarDadosTurma((prev) =>
                        prev ? { ...prev, sala: e.target.value } : null
                      )
                    }
                    placeholder="Ex: 04"
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-900 focus:border-indigo-600 outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  PROFESSORA
                </label>
                <input
                  type="text"
                  value={modalEditarDadosTurma.professora}
                  onChange={(e) =>
                    setModalEditarDadosTurma((prev) =>
                      prev ? { ...prev, professora: e.target.value } : null
                    )
                  }
                  placeholder="Nome completo da professora"
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-900 focus:border-indigo-600 outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    PERÍODO (Cor)
                  </label>
                  <select
                    value={modalEditarDadosTurma.periodo}
                    onChange={(e) => {
                      const novoPeriodo = e.target.value as PeriodoListaPiloto;
                      setModalEditarDadosTurma((prev) => {
                        if (!prev) return null;
                        const eraPadrao =
                          !prev.horarios.trim() ||
                          prev.horarios === obterHorarioPadraoPeriodo(prev.periodo);
                        return {
                          ...prev,
                          periodo: novoPeriodo,
                          horarios: eraPadrao
                            ? obterHorarioPadraoPeriodo(novoPeriodo)
                            : prev.horarios
                        };
                      });
                    }}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-bold"
                  >
                    <option value="MANHA">MANHÃ (Azul)</option>
                    <option value="TARDE">TARDE (Verde)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    HORÁRIOS
                  </label>
                  <input
                    type="text"
                    value={modalEditarDadosTurma.horarios}
                    onChange={(e) =>
                      setModalEditarDadosTurma((prev) =>
                        prev ? { ...prev, horarios: e.target.value } : null
                      )
                    }
                    placeholder="07:00 AS 11:40"
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs font-semibold"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    ANO LETIVO
                  </label>
                  <input
                    type="text"
                    value={modalEditarDadosTurma.anoLetivo}
                    onChange={(e) =>
                      setModalEditarDadosTurma((prev) =>
                        prev ? { ...prev, anoLetivo: e.target.value } : null
                      )
                    }
                    placeholder="2027"
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs font-bold"
                  />
                </div>
              </div>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalEditarDadosTurma(null)}
                className="h-9 px-4 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={salvandoMetadadosTurma}
                className="h-9 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-50"
              >
                {salvandoMetadadosTurma ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                Salvar Dados da Turma
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal de Escolha: Somente Correções vs Com Matrícula Suplementar */}
      {modalAplicacaoMs && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-[1px] p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-lg w-full overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-3 bg-slate-50/70">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  {modalAplicacaoMs.titulo}
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">{modalAplicacaoMs.subtitulo}</p>
              </div>
              <button
                type="button"
                onClick={() => setModalAplicacaoMs(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 cursor-pointer"
                aria-label="Fechar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3">
              <label
                className={`flex items-start gap-3 p-3.5 rounded-xl border-2 cursor-pointer transition ${
                  modalAplicacaoMs.modo === 'SOMENTE_CORRECOES'
                    ? 'border-indigo-600 bg-indigo-50/60'
                    : 'border-slate-200 hover:border-slate-300 bg-white'
                }`}
              >
                <input
                  type="radio"
                  name="modoAplicacaoMs"
                  checked={modalAplicacaoMs.modo === 'SOMENTE_CORRECOES'}
                  onChange={() =>
                    setModalAplicacaoMs((prev) =>
                      prev ? { ...prev, modo: 'SOMENTE_CORRECOES' } : null
                    )
                  }
                  className="mt-1 w-4 h-4 text-indigo-600"
                />
                <div className="space-y-0.5">
                  <div className="text-sm font-bold text-slate-900">
                    Aplicar somente as correções
                  </div>
                  <p className="text-xs text-slate-600">
                    Atualiza nome, número, RA, nascimento, movimentações e dados divergentes{' '}
                    <strong>sem incluir matrícula suplementar (MS)</strong> nem alterar sua data.
                    RM, direito de imagem e observações são sempre preservados.
                  </p>
                </div>
              </label>

              <label
                className={`flex items-start gap-3 p-3.5 rounded-xl border-2 cursor-pointer transition ${
                  modalAplicacaoMs.modo === 'COM_MATRICULA_SUPLEMENTAR'
                    ? 'border-emerald-600 bg-emerald-50/60'
                    : 'border-slate-200 hover:border-slate-300 bg-white'
                }`}
              >
                <input
                  type="radio"
                  name="modoAplicacaoMs"
                  checked={modalAplicacaoMs.modo === 'COM_MATRICULA_SUPLEMENTAR'}
                  onChange={() =>
                    setModalAplicacaoMs((prev) =>
                      prev ? { ...prev, modo: 'COM_MATRICULA_SUPLEMENTAR' } : null
                    )
                  }
                  className="mt-1 w-4 h-4 text-emerald-600"
                />
                <div className="flex-1 space-y-2">
                  <div className="space-y-0.5">
                    <div className="text-sm font-bold text-slate-900">
                      Aplicar com matrícula suplementar
                    </div>
                    <p className="text-xs text-slate-600">
                      {modalAplicacaoMs.escopo === 'ALUNO' ? (
                        <>
                          Grava a data informada em <strong>Data Mov.</strong> e registra{' '}
                          <strong>MS: DD/MM</strong> nas observações deste aluno ativo (
                          {modalAplicacaoMs.qtdAtivosElegiveisMs} elegível), preservando RM, direito
                          de imagem e demais observações.
                        </>
                      ) : (
                        <>
                          Grava a data informada em <strong>Data Mov.</strong> e registra{' '}
                          <strong>MS: DD/MM</strong> nas observações dos alunos novos ativos (
                          {modalAplicacaoMs.qtdAtivosElegiveisMs} aluno(s) novo(s) ativo(s)),
                          preservando RM, direito de imagem e observações dos demais alunos.
                        </>
                      )}
                    </p>
                  </div>

                  {modalAplicacaoMs.modo === 'COM_MATRICULA_SUPLEMENTAR' && (
                    <div className="pt-1 flex items-center gap-2">
                      <span className="text-xs font-bold text-emerald-900">
                        Data da matrícula suplementar:
                      </span>
                      <input
                        type="text"
                        value={modalAplicacaoMs.dataMs}
                        onChange={(e) =>
                          setModalAplicacaoMs((prev) =>
                            prev ? { ...prev, dataMs: e.target.value } : null
                          )
                        }
                        placeholder="DD/MM"
                        className="w-24 px-2.5 py-1.5 rounded-lg border border-emerald-400 bg-white text-xs font-bold text-center text-slate-900 focus:border-emerald-600 outline-none"
                      />
                    </div>
                  )}
                </div>
              </label>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalAplicacaoMs(null)}
                className="px-4 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmarModalAplicacaoMs}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                Confirmar e Aplicar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
