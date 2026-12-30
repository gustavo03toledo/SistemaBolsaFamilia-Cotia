import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  LayoutDashboard,
  FolderSearch,
  FileUp,
  ClipboardCheck,
  Settings,
  ExternalLink,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Search,
  Printer,
  Copy,
  Check,
  ChevronDown,
  FolderOpen,
  FileSpreadsheet,
  Trash2,
  Link2,
  Edit3,
  School,
  Calendar,
  Plus,
  RotateCcw,
  Zap,
  FileText,
  Grid,
  Table2,
  CalendarRange,
  UserCheck,
  Menu,
  X
} from 'lucide-react';
import {
  gasApi,
  GasActivitySnapshot,
  getGasDirectUrl,
  subscribeGasActivity
} from './services/gasApi';
import {
  AppRouteState,
  carregarUltimaRota,
  interpretarRota,
  ModuleId,
  moduloRequerBootstrapBolsa,
  moduloRequerListasPiloto,
  montarRotaParaEstado,
  obterRotaPadraoDoModulo,
  resolverRotaInicial,
  salvarUltimaRota,
  ScreenId
} from './services/appRouter';
import { resolverNomeEscolaAmigavel } from './services/chamadaHelpers';
import { ScreenSkeleton } from './components/ScreenSkeleton';
import { chamadaApi } from './chamada/services/chamadaApi';
import {
  AtestadoChamadaRegistro,
  cruzarAtestadosComListaAbaixoLimite,
  resolverPeriodoBimestre
} from './services/atestadosBolsaMatcher';
import { GlobalLoadingOverlay } from './components/GlobalLoadingOverlay';
import {
  ChamadaHeaderState,
  ChamadaModuleView,
  ChamadaSubTabId
} from './chamada/ChamadaModuleView';
import { ConfiguracoesUnificadasView } from './components/ConfiguracoesUnificadasView';
import {
  ConferenciaBolsaView,
  FiltroAbaixoLimiteTipo,
  FiltroMovimentacaoTipo,
  FiltroPendenciaTipo,
  FiltroTodosStatusTipo,
  TabCicloId
} from './components/ConferenciaBolsaView';
import DeclaracaoFaltasView from './components/DeclaracaoFaltasView';
import { DeclaracoesEscolaresView } from './components/DeclaracoesEscolaresView';
import {
  ListaPilotoHeaderState,
  ListaPilotoSedView,
  SubTabListaPilotoId
} from './components/ListaPilotoSedView';
import {
  extrairAlunosDeArquivoPdfNoCliente,
  extrairAlunosDeTextoBolsa,
  extrairIdPastaDrive
} from './services/pdfExtractor';
import {
  AlunoExtraidoPdf,
  ConfigPublica,
  TipoMovimentacaoAluno,
  TurmaListaPilotoDrive,
  VinculoAluno
} from './types/sbf';

const PASTA_SAIDA_UNICA_URL =
  (import.meta as any).env?.VITE_PASTA_SAIDA_DADOS_URL ||
  'https://drive.google.com/drive/my-drive';

const STALE_TIME_MS = 5 * 60 * 1000; // 5 minutos (Stale-While-Revalidate)

function classificarEtapaDiarioCliente(
  diario: any,
  nomeEscolaAtiva = ''
): 'INFANTIL' | 'FUNDAMENTAL' | 'ESPECIAL' {
  if (diario?.Etapa === 'INFANTIL' || diario?.Etapa === 'FUNDAMENTAL' || diario?.Etapa === 'ESPECIAL') {
    return diario.Etapa;
  }
  const nomeEscolaNorm = String(nomeEscolaAtiva || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/^(EM|E\.M\.|ESCOLA\s+MUNICIPAL)\s+/g, '')
    .trim();

  let nome = String(diario?.Nome || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .trim();

  if (nomeEscolaNorm) {
    nome = nome.split(nomeEscolaNorm).join(' ').trim();
  }

  if (/\bAEE\b|\bEDUCACAO\s+FISICA\b/.test(nome)) {
    return 'ESPECIAL';
  }
  if (/\b[1-9]\s*(O|º|°)?\s*(ANO|SERIE)\b/.test(nome)) {
    return 'FUNDAMENTAL';
  }
  if (
    /\b(JARDIM|JD|MATERNAL|BERCARIO|CRECHE)\b/.test(nome) ||
    /\bPRE\s*[-–]?\s*(I|II|1|2|ESCOLA)\b/.test(nome) ||
    /\b(EDUCACAO|ED\.?)\s+INFANTIL\b/.test(nome)
  ) {
    return 'INFANTIL';
  }
  return 'FUNDAMENTAL';
}

export default function App() {
  const [rotaAtual, setRotaAtual] = useState<AppRouteState>(() => {
    const pathname = typeof window !== 'undefined' ? window.location.pathname : '/';
    const salva = carregarUltimaRota();
    return resolverRotaInicial(pathname, salva);
  });

  // Módulo, tela e sub-abas sempre derivados sincronamente da rota atual (zero atraso no destaque do menu)
  const activeModule: ModuleId = rotaAtual.module;
  const activeScreen: ScreenId = rotaAtual.screen;
  const subTabListaPiloto: SubTabListaPilotoId = rotaAtual.listaPilotoSubTab || 'turmas';
  const subTabChamada: ChamadaSubTabId = rotaAtual.chamadaSubTab || 'turmas';

  const [listaPilotoHeaderState, setListaPilotoHeaderState] =
    useState<ListaPilotoHeaderState | null>(null);
  const [chamadaHeaderState, setChamadaHeaderState] = useState<ChamadaHeaderState | null>(null);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState<boolean>(false);

  const navegarParaRota = useCallback(
    (proxima: AppRouteState, modo: 'push' | 'replace' = 'push') => {
      setRotaAtual((anterior) => {
        if (
          anterior.path === proxima.path &&
          anterior.screen === proxima.screen &&
          anterior.listaPilotoSubTab === proxima.listaPilotoSubTab &&
          anterior.chamadaSubTab === proxima.chamadaSubTab
        ) {
          return anterior;
        }
        return proxima;
      });
      salvarUltimaRota(proxima.path);
      if (typeof window !== 'undefined' && window.history) {
        if (window.location.pathname !== proxima.path) {
          if (modo === 'replace') {
            window.history.replaceState({ path: proxima.path }, '', proxima.path);
          } else {
            window.history.pushState({ path: proxima.path }, '', proxima.path);
          }
        }
      }
    },
    []
  );

  const setActiveScreen = useCallback(
    (screen: ScreenId) => {
      const proxima = montarRotaParaEstado({
        screen,
        listaPilotoSubTab: subTabListaPiloto,
        chamadaSubTab: subTabChamada
      });
      navegarParaRota(proxima, 'push');
    },
    [navegarParaRota, subTabListaPiloto, subTabChamada]
  );

  const setSubTabListaPiloto = useCallback(
    (tab: SubTabListaPilotoId) => {
      const proxima = montarRotaParaEstado({
        screen: 'listaPiloto',
        listaPilotoSubTab: tab
      });
      navegarParaRota(proxima, 'push');
    },
    [navegarParaRota]
  );

  const setSubTabChamada = useCallback(
    (tab: ChamadaSubTabId) => {
      const proxima = montarRotaParaEstado({
        screen: 'chamada',
        chamadaSubTab: tab
      });
      navegarParaRota(proxima, 'push');
    },
    [navegarParaRota]
  );

  // Sincroniza URL inicial (quando abre em "/" redireciona silenciosamente para a última rota) e ouve Botão Voltar/Avançar (popstate)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.location.pathname !== rotaAtual.path) {
      window.history.replaceState({ path: rotaAtual.path }, '', rotaAtual.path);
    }
    salvarUltimaRota(rotaAtual.path);

    const onPopState = () => {
      const rota = interpretarRota(window.location.pathname) || resolverRotaInicial('/', carregarUltimaRota());
      setRotaAtual(rota);
      salvarUltimaRota(rota.path);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    setMobileDrawerOpen(false);
  }, [rotaAtual.path]);

  const [turmasPilotoGlobal, setTurmasPilotoGlobal] = useState<TurmaListaPilotoDrive[]>(() => {
    try {
      const cached = sessionStorage.getItem('SBF_CACHE_TURMAS_PILOTO_V1');
      if (cached) return JSON.parse(cached);
    } catch {}
    return [];
  });
  const [alunoDeclaracaoEscolarInicial, setAlunoDeclaracaoEscolarInicial] = useState<{
    nome: string;
    ra?: string;
    dataNascimento?: string;
    turma?: string;
  } | null>(null);

  const pilotoCarregadoRef = useRef(false);
  const bolsaCarregadoRef = useRef(false);
  const configPublicaCarregadaRef = useRef(false);

  useEffect(() => {
    if (!moduloRequerListasPiloto(activeModule)) return;
    if (turmasPilotoGlobal.length > 0 || pilotoCarregadoRef.current) return;
    pilotoCarregadoRef.current = true;
    gasApi
      .escanearListasPiloto()
      .then((resp) => {
        if (resp?.configurado && resp.turmas?.length) {
          setTurmasPilotoGlobal(resp.turmas);
          try {
            sessionStorage.setItem(
              'SBF_CACHE_TURMAS_PILOTO_V1',
              JSON.stringify(resp.turmas)
            );
          } catch {}
        }
      })
      .catch(() => {
        pilotoCarregadoRef.current = false;
      });
  }, [activeModule, turmasPilotoGlobal.length]);

  function selecionarModuloPrincipal(mod: ModuleId) {
    const proxima = obterRotaPadraoDoModulo(mod);
    navegarParaRota(proxima, 'push');
    if (mod === 'configuracoes') {
      carregarVinculos();
    }
  }
  const [config, setConfig] = useState<ConfigPublica | null>(null);
  const [pastaDiariosInput, setPastaDiariosInput] = useState<string>('');
  const [periodoId, setPeriodoId] = useState<string>('ABR_MAI');
  const [anoReferencia, setAnoReferencia] = useState<number>(new Date().getFullYear());

  const [painelOp, setPainelOp] = useState<any>(null);
  const [dadosCiclo, setDadosCiclo] = useState<any>(null);
  const [abaCicloSelecionada, setAbaCicloSelecionada] = useState<string>('');
  const [vinculos, setVinculos] = useState<VinculoAluno[]>([]);
  const [atestadosChamada, setAtestadosChamada] = useState<AtestadoChamadaRegistro[]>([]);

  const [busyMessage, setBusyMessage] = useState<string>('');
  const [carregandoBolsaInicial, setCarregandoBolsaInicial] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [successBanner, setSuccessBanner] = useState<string>('');
  const [gasActivity, setGasActivity] = useState<GasActivitySnapshot>({
    totalCount: 0,
    blockingCount: 0,
    currentLabel: ''
  });

  // Menus no Header
  const [menuCiclosOpen, setMenuCiclosOpen] = useState(false);
  const [menuAprovadasOpen, setMenuAprovadasOpen] = useState(false);

  // Estado Diarios e Base
  const [statusScanDiarios, setStatusScanDiarios] = useState<any>(null);
  const [progressoIndice, setProgressoIndice] = useState<any>(null);

  // Estado Novo Processamento (PDF)
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [pdfBase64, setPdfBase64] = useState<string>('');
  const [textoManual, setTextoManual] = useState<string>('');
  const [alunosPreview, setAlunosPreview] = useState<AlunoExtraidoPdf[]>([]);
  const [etapaProcessamento, setEtapaProcessamento] = useState<any>(null);

  // Estado Mesa de Conferencia & Split-View Revisao
  const [activeTabCiclo, setActiveTabCiclo] = useState<TabCicloId>('pendencias');
  const [filtroPendenciaTipo, setFiltroPendenciaTipo] = useState<FiltroPendenciaTipo>('TODAS');
  const [filtroAbaixoLimite, setFiltroAbaixoLimite] = useState<FiltroAbaixoLimiteTipo>('TODOS');
  const [filtroMovimentacao, setFiltroMovimentacao] = useState<FiltroMovimentacaoTipo>('TODOS');
  const [filtroTodosStatus, setFiltroTodosStatus] = useState<FiltroTodosStatusTipo>('TODOS');
  const [subTabBaseHistorico, setSubTabBaseHistorico] = useState<'vinculos' | 'historico'>('vinculos');
  const [filtroBuscaTabela, setFiltroBuscaTabela] = useState<string>('');
  const [lancadosMap, setLancadosMap] = useState<Record<string, boolean>>(() => {
    try {
      return JSON.parse(localStorage.getItem('SBF_LANCADOS_MAP') || '{}');
    } catch {
      return {};
    }
  });
  const [copiedNis, setCopiedNis] = useState<string>('');

  // Edicao inline Abaixo do Limite / Todos
  const [editandoLinhaKey, setEditandoLinhaKey] = useState<string>('');
  const [formAjuste, setFormAjuste] = useState({
    presencasMes1: 0,
    faltasMes1: 0,
    presencasMes2: 0,
    faltasMes2: 0,
    observacao: ''
  });

  // Split-View Revisao Assistida (Pendencias)
  const [alunoRevisaoSel, setAlunoRevisaoSel] = useState<any>(null);
  const [relocandoAlunoMov, setRelocandoAlunoMov] = useState<boolean>(false);
  const [modoResolucaoPendencia, setModoResolucaoPendencia] = useState<'diario' | 'manual'>('diario');
  const [buscaRevNome, setBuscaRevNome] = useState<string>('');
  const [buscaRevSerie, setBuscaRevSerie] = useState<string>('');
  const [buscaRevTurma, setBuscaRevTurma] = useState<string>('');
  const [buscaRevChamada, setBuscaRevChamada] = useState<string>('');
  const [buscaRevObs, setBuscaRevObs] = useState<string>('');
  const [buscaRevExecutada, setBuscaRevExecutada] = useState<boolean>(false);
  const [candidatosRevisao, setCandidatosRevisao] = useState<any[]>([]);
  const [candidatoSelIndex, setCandidatoSelIndex] = useState<number>(0);
  const [buscandoRevisao, setBuscandoRevisao] = useState<boolean>(false);
  const [formAjustePendencia, setFormAjustePendencia] = useState({
    turma: '',
    presencasMes1: 0,
    faltasMes1: 0,
    presencasMes2: 0,
    faltasMes2: 0,
    observacao: ''
  });

  // Modal de Excecao / Movimentacao / Aluno Transferido
  const [modalMovAluno, setModalMovAluno] = useState<any>(null);
  const [modalMovEhEdicao, setModalMovEhEdicao] = useState<boolean>(false);
  const [formMov, setFormMov] = useState<{
    tipoMovimentacao: TipoMovimentacaoAluno;
    dataMovimentacao: string;
    escolaDestino: string;
    turma: string;
    presencasMes1: number;
    faltasMes1: number;
    presencasMes2: number;
    faltasMes2: number;
    observacao: string;
    memorizarVinculoNis: boolean;
  }>({
    tipoMovimentacao: 'TRANSFERIDO_ESCOLA',
    dataMovimentacao: '',
    escolaDestino: '',
    turma: '',
    presencasMes1: 0,
    faltasMes1: 0,
    presencasMes2: 0,
    faltasMes2: 0,
    observacao: '',
    memorizarVinculoNis: true
  });

  // Configuracoes + Gestao Multi-Escola e Multi-Ano
  const [limiteSimilaridade, setLimiteSimilaridade] = useState<number>(0.82);
  const [maxCandidatos, setMaxCandidatos] = useState<number>(5);
  const [gasUrlInput, setGasUrlInput] = useState<string>(getGasDirectUrl());
  const [menuEscolasOpen, setMenuEscolasOpen] = useState(false);
  const [menuAnosOpen, setMenuAnosOpen] = useState(false);
  const [novaEscolaNome, setNovaEscolaNome] = useState<string>('');
  const [novaEscolaPastaDiarios, setNovaEscolaPastaDiarios] = useState<string>('');
  const [renomearEscolaInput, setRenomearEscolaInput] = useState<string>('');
  const [novoAnoInput, setNovoAnoInput] = useState<number>(new Date().getFullYear() + 1);
  const [copiarVinculosNovoAno, setCopiarVinculosNovoAno] = useState<boolean>(true);
  const [manterVinculosZerar, setManterVinculosZerar] = useState<boolean>(true);
  const [manterDiariosZerar, setManterDiariosZerar] = useState<boolean>(false);
  const [arquivarBackupZerar, setArquivarBackupZerar] = useState<boolean>(true);
  const [manualBancoIdInput, setManualBancoIdInput] = useState<string>('');
  const [manualPastaAnoIdInput, setManualPastaAnoIdInput] = useState<string>('');
  const [manualPastaEscolaIdInput, setManualPastaEscolaIdInput] = useState<string>('');
  const [manualPastaSaidaIdInput, setManualPastaSaidaIdInput] = useState<string>('');
  const [alunoDeclaracaoInicial, setAlunoDeclaracaoInicial] = useState<{
    nome: string;
    turma: string;
    ra?: string;
  } | null>(null);

  useEffect(() => {
    const unsubscribe = subscribeGasActivity(setGasActivity);
    // Hidrata instantaneamente escola/ano do cache local (sem bloquear e sem disparar Bolsa Família)
    try {
      const cachedRaw = sessionStorage.getItem('SBF_BOOTSTRAP_CACHE_V1');
      if (cachedRaw) {
        const parsed = JSON.parse(cachedRaw);
        const payload = parsed?.data || parsed;
        if (payload?.config) {
          aplicarConfigBasica(payload.config);
        }
      }
    } catch {
      // ignore
    }
    return unsubscribe;
  }, []);

  // Carregamento sob demanda (lazy): só dispara bootstrap completo do Bolsa Família quando o módulo exige
  useEffect(() => {
    const precisaBolsa = moduloRequerBootstrapBolsa(activeModule, activeScreen);
    if (precisaBolsa) {
      if (!bolsaCarregadoRef.current) {
        bolsaCarregadoRef.current = true;
        carregarInicial(false);
      }
      return;
    }

    // Nos módulos Chamada, Lista Piloto ou Declarações (sem Faltas), busca apenas escola/ano leve se ainda não houver config
    if (!config && !configPublicaCarregadaRef.current) {
      configPublicaCarregadaRef.current = true;
      gasApi
        .getConfigPublica()
        .then((cfg) => {
          if (cfg) aplicarConfigBasica(cfg);
        })
        .catch(() => {
          configPublicaCarregadaRef.current = false;
        });
    }
  }, [activeModule, activeScreen, config]);

  function aplicarConfigBasica(cfg: ConfigPublica) {
    if (!cfg) return;
    setConfig(cfg);
    setPastaDiariosInput(cfg.pastaDiariosId || '');
    setManualBancoIdInput(cfg.infoAnoAtivo?.bancoDadosId || '');
    setManualPastaAnoIdInput(cfg.infoAnoAtivo?.pastaAnoId || '');
    setManualPastaEscolaIdInput(cfg.escolaAtiva?.pastaEscolaId || '');
    setManualPastaSaidaIdInput(cfg.pastaSaidaDadosId || '');
    if (cfg.anoAtivo || cfg.anoAtual) {
      setAnoReferencia(Number(cfg.anoAtivo || cfg.anoAtual));
    }
    if (cfg.escolaAtiva?.nome) {
      setRenomearEscolaInput(cfg.escolaAtiva.nome);
    }
    if (cfg.periodosBolsaFamilia?.length) {
      setPeriodoId(cfg.periodosBolsaFamilia[1]?.id || cfg.periodosBolsaFamilia[0].id);
    }
  }

  function aplicarDadosBootstrap(boot: any) {
    if (!boot) return;
    const cfg = boot.config;
    if (cfg) {
      aplicarConfigBasica(cfg);
    }
    if (boot.painel) setPainelOp(boot.painel);
    if (boot.vinculos) setVinculos(boot.vinculos);
    if (boot.dadosCiclo) {
      setDadosCiclo(boot.dadosCiclo);
      const nomeAba = boot.dadosCiclo?.cicloAtivo?.nomeAba || '';
      setAbaCicloSelecionada(nomeAba);
      if (nomeAba) {
        try {
          sessionStorage.setItem(
            `SBF_CICLO_CACHE_V1_${nomeAba}`,
            JSON.stringify({ savedAt: Date.now(), data: boot.dadosCiclo })
          );
        } catch {
          // ignore quota
        }
      }
      if (boot.dadosCiclo?.configuracao) {
        setLimiteSimilaridade(Number(boot.dadosCiclo.configuracao.limiteRevisao || 0.82));
        setMaxCandidatos(Number(boot.dadosCiclo.configuracao.maxCandidatos || 5));
      }
    }
  }

  async function carregarInicial(forcarRede = false) {
    setErrorMessage('');
    let temCacheLocal = false;
    let cacheFresco = false;

    if (!forcarRede) {
      try {
        const cachedRaw = sessionStorage.getItem('SBF_BOOTSTRAP_CACHE_V1');
        if (cachedRaw) {
          const parsed = JSON.parse(cachedRaw);
          const payload = parsed?.data || parsed;
          const savedAt = Number(parsed?.savedAt || 0);
          aplicarDadosBootstrap(payload);
          temCacheLocal = true;
          cacheFresco = savedAt > 0 && Date.now() - savedAt < STALE_TIME_MS;
        }
      } catch {
        // ignore cache parse error
      }
    }

    // Nunca trava a abertura com modal bloqueante: exibe esqueleto não bloqueante na tela
    if (!temCacheLocal) {
      setCarregandoBolsaInicial(true);
    }

    try {
      const boot = await gasApi.bootstrapSistema(anoReferencia, periodoId, '', '');
      aplicarDadosBootstrap(boot);
      try {
        sessionStorage.setItem(
          'SBF_BOOTSTRAP_CACHE_V1',
          JSON.stringify({ savedAt: Date.now(), data: boot })
        );
      } catch {
        // ignore quota
      }
    } catch (err: any) {
      if (!temCacheLocal && !cacheFresco) {
        setErrorMessage(
          err?.message ||
            'Não foi possível carregar os dados do Bolsa Família agora. Verifique sua conexão e tente novamente.'
        );
      }
    } finally {
      setCarregandoBolsaInicial(false);
    }
  }

  async function recarregarDadosCiclo(abaAlvo?: string, usarCacheInstantaneo = false) {
    const aba = typeof abaAlvo === 'string' ? abaAlvo : abaCicloSelecionada;
    setErrorMessage('');

    let exibiuCache = false;
    if (usarCacheInstantaneo && aba) {
      try {
        const cachedCiclo = sessionStorage.getItem(`SBF_CICLO_CACHE_V1_${aba}`);
        if (cachedCiclo) {
          const parsed = JSON.parse(cachedCiclo);
          const dataCiclo = parsed?.data || parsed;
          setDadosCiclo(dataCiclo);
          setAbaCicloSelecionada(aba);
          exibiuCache = true;
        }
      } catch {
        // ignore
      }
    }

    if (!exibiuCache) {
      setBusyMessage('Atualizando dados do ciclo...');
    }

    try {
      const dados = await gasApi.obterDadosCiclo(aba, true);
      setDadosCiclo(dados);
      const nomeAbaReal = dados?.cicloAtivo?.nomeAba || aba;
      setAbaCicloSelecionada(nomeAbaReal || '');
      if (nomeAbaReal) {
        try {
          sessionStorage.setItem(
            `SBF_CICLO_CACHE_V1_${nomeAbaReal}`,
            JSON.stringify({ savedAt: Date.now(), data: dados })
          );
        } catch {
          // ignore quota
        }
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'Falha ao carregar dados do ciclo.');
    } finally {
      setBusyMessage('');
    }
  }

  async function handleAlternarEscola(escolaId: string, nomeEscola?: string, pastaDiarios?: string, renomear = false) {
    setMenuEscolasOpen(false);
    setBusyMessage(
      renomear
        ? `Renomeando escola ativa e atualizando pasta no Google Drive...`
        : `Alternando para a escola "${nomeEscola || escolaId}" e organizando pasta exclusiva...`
    );
    setErrorMessage('');
    setSuccessBanner('');
    try {
      const res = await gasApi.selecionarOuCriarEscola({
        escolaId,
        nomeEscola,
        pastaDiariosId: pastaDiarios,
        anoReferencia,
        renomearEscolaAtual: renomear
      });
      sessionStorage.removeItem('SBF_BOOTSTRAP_CACHE_V1');
      if (res?.config) {
        setConfig(res.config);
      }
      setSuccessBanner(res?.mensagem || 'Escola atualizada com sucesso!');
      setNovaEscolaNome('');
      setNovaEscolaPastaDiarios('');
      await carregarInicial(true);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Falha ao alternar/configurar escola.');
    } finally {
      setBusyMessage('');
    }
  }

  async function handleAlternarAnoLetivo(anoAlvo: number, copiarVinculos = true) {
    setMenuAnosOpen(false);
    setBusyMessage(`Abrindo Banco de Dados e Pasta do Ano Letivo ${anoAlvo}...`);
    setErrorMessage('');
    setSuccessBanner('');
    try {
      const res = await gasApi.selecionarOuCriarAnoLetivo({
        anoReferencia: anoAlvo,
        copiarVinculosNis: copiarVinculos
      });
      setAnoReferencia(anoAlvo);
      sessionStorage.removeItem('SBF_BOOTSTRAP_CACHE_V1');
      if (res?.config) {
        setConfig(res.config);
      }
      setSuccessBanner(res?.mensagem || `Ano letivo ${anoAlvo} selecionado!`);
      await carregarInicial(true);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Falha ao alternar ano letivo.');
    } finally {
      setBusyMessage('');
    }
  }

  async function handleVincularIdsManuais() {
    if (
      !manualBancoIdInput.trim() &&
      !manualPastaAnoIdInput.trim() &&
      !manualPastaEscolaIdInput.trim() &&
      !manualPastaSaidaIdInput.trim()
    ) {
      setErrorMessage(
        'Informe ao menos um ID ou link (Banco de Dados, Pasta do Ano ou Pasta da Escola).'
      );
      return;
    }

    setBusyMessage('Validando acesso e vinculando IDs de Banco de Dados e Pastas...');
    setErrorMessage('');
    setSuccessBanner('');
    try {
      const res = await gasApi.vincularIdsBancoEPastas({
        bancoDadosId: manualBancoIdInput.trim(),
        pastaAnoId: manualPastaAnoIdInput.trim(),
        pastaEscolaId: manualPastaEscolaIdInput.trim(),
        pastaSaidaDadosId: manualPastaSaidaIdInput.trim(),
        anoReferencia
      });
      sessionStorage.clear();
      if (res?.config) {
        setConfig(res.config);
      }
      setSuccessBanner(res?.mensagem || 'IDs vinculados com sucesso! Recarregando dados...');
      await carregarInicial(true);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Falha ao vincular IDs de banco de dados e pastas.');
    } finally {
      setBusyMessage('');
    }
  }

  async function handleZerarAnoLetivo() {
    const nomeEscola = config?.escolaAtiva?.nome || 'Escola Ativa';
    const confirma = window.confirm(
      `ATENÇÃO: Deseja zerar todos os ciclos bimestrais do ano ${anoReferencia} da escola "${nomeEscola}" para iniciar novos ciclos do zero?\n\n` +
        (arquivarBackupZerar
          ? '• Uma cópia completa de backup será salva na subpasta Historico_Arquivado.\n'
          : '') +
        (manterVinculosZerar
          ? '• A memória permanente de Vínculos por NIS será preservada.\n'
          : '• A tabela de Vínculos por NIS também será limpa.\n')
    );
    if (!confirma) return;

    setBusyMessage(`Zerando ciclos do ano ${anoReferencia} e preparando novo ciclo limpo...`);
    setErrorMessage('');
    setSuccessBanner('');
    try {
      const res = await gasApi.zerarAnoLetivoCiclos({
        anoReferencia,
        manterVinculosNis: manterVinculosZerar,
        manterDiariosIndexados: manterDiariosZerar,
        arquivarBackup: arquivarBackupZerar
      });
      sessionStorage.clear();
      setSuccessBanner(res?.mensagem || `Ano ${anoReferencia} zerado com sucesso!`);
      await carregarInicial(true);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Falha ao zerar informações do ano letivo.');
    } finally {
      setBusyMessage('');
    }
  }

  async function carregarVinculos() {
    try {
      const res = await gasApi.listarVinculosAlunos();
      setVinculos(res?.vinculos || []);
    } catch {
      // silencioso
    }
  }

  // ============================================================================
  // Acao: Escanear Pasta de Diarios pelo Link/ID
  // ============================================================================
  async function handleEscanearPastaDiarios() {
    if (!pastaDiariosInput.trim()) {
      setErrorMessage('Cole o link ou ID da pasta do Google Drive onde estão os diários.');
      return;
    }
    setBusyMessage('Escaneando pasta de diários no Google Drive...');
    setErrorMessage('');
    setSuccessBanner('');
    try {
      const status = await gasApi.escanearPastaDiarios(pastaDiariosInput.trim(), anoReferencia);
      setStatusScanDiarios(status);
      if (status?.pastaDiariosId) {
        setPastaDiariosInput(status.pastaDiariosId);
      }
      if (status?.painel) {
        setPainelOp(status.painel);
      }
      const total = status?.confirmacaoLeituraDiarios?.totalDiariosNaPasta ?? 0;
      setSuccessBanner(
        `Pasta escaneada com sucesso${status?.pastaDiariosNome ? ` (${status.pastaDiariosNome})` : ''}: ${total} diário(s) suportado(s) encontrado(s).`
      );
      await recarregarDadosCiclo();
    } catch (err: any) {
      setErrorMessage(err?.message || 'Falha ao escanear a pasta dos diários.');
    } finally {
      setBusyMessage('');
    }
  }

  // ============================================================================
  // Acao: Atualizar ou Recriar Indice em Lotes
  // ============================================================================
  async function handleAtualizarIndiceLotes(reiniciar: boolean) {
    setBusyMessage(
      reiniciar
        ? 'Recriando índice leve dos diários em lotes...'
        : 'Atualizando índice leve dos diários em lotes...'
    );
    setErrorMessage('');
    let continuarLoop = true;
    let primeiraRodada = reiniciar;

    try {
      while (continuarLoop) {
        const opId = `IND_${Date.now()}`;
        const res = primeiraRodada
          ? await gasApi.recriarIndiceDiarios(anoReferencia, opId, pastaDiariosInput)
          : await gasApi.atualizarIndiceDiarios(anoReferencia, opId, pastaDiariosInput);

        primeiraRodada = false;
        setProgressoIndice(res);

        const pendentesReais =
          typeof res.arquivosPendentesRestantesEstimados !== 'undefined'
            ? Number(res.arquivosPendentesRestantesEstimados || 0)
            : Number(res.arquivosRestantesEstimados || 0);

        if (!res.concluido && (res.arquivosRestantesEstimados || 0) > 0 && (pendentesReais > 0 || res.interrompido)) {
          setBusyMessage(`Indexando diários... Restantes estimados: ${pendentesReais}`);
          await new Promise((r) => setTimeout(r, 1200));
        } else {
          continuarLoop = false;
        }
      }
      setSuccessBanner('Índice de diários atualizado!');
      const painel = await gasApi.obterPainelOperacional(anoReferencia, periodoId, pastaDiariosInput);
      setPainelOp(painel);
      await recarregarDadosCiclo();
    } catch (err: any) {
      setErrorMessage(err?.message || 'Erro durante atualização do índice.');
    } finally {
      setBusyMessage('');
    }
  }

  // ============================================================================
  // Acao: Upload de PDF e Pre-visualizacao Instantanea no Navegador
  // ============================================================================
  async function handleSelecionarPdf(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setPdfFile(file);
    setBusyMessage('Lendo PDF instantaneamente no navegador...');
    setErrorMessage('');
    try {
      const resultado = await extrairAlunosDeArquivoPdfNoCliente(file);
      setPdfBase64(resultado.base64);
      setAlunosPreview(resultado.alunos);
      if (resultado.alunos.length > 0) {
        setSuccessBanner(`${resultado.alunos.length} aluno(s) extraído(s) instantaneamente do PDF! Confira a prévia abaixo antes de iniciar.`);
      } else {
        setSuccessBanner('PDF carregado. A extração será feita via conversão OCR/Docs no servidor durante o processamento.');
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'Erro ao ler o PDF.');
    } finally {
      setBusyMessage('');
    }
  }

  function handleTextoManualChange(valor: string) {
    setTextoManual(valor);
    if (!pdfFile) {
      setAlunosPreview(extrairAlunosDeTextoBolsa(valor));
    }
  }

  // ============================================================================
  // Acao: Iniciar e Continuar Processamento em Lotes
  // ============================================================================
  async function handleIniciarConferencia() {
    if (!pdfBase64 && !textoManual.trim() && alunosPreview.length === 0) {
      setErrorMessage('Selecione um arquivo PDF do Bolsa Família ou cole os nomes manualmente.');
      return;
    }

    setBusyMessage('Verificando ciclo no banco de dados...');
    setErrorMessage('');
    setSuccessBanner('');

    try {
      const check = await gasApi.verificarCicloBolsa(periodoId, anoReferencia);
      let substituirCicloExistente = false;

      if (check?.existe) {
        const confirma = window.confirm(
          `Já existe a aba oficial "${check.nomeAba}" com ${check.totalRegistros || 0} registro(s).\n\nDeseja substituir os dados deste ciclo pelo novo processamento?`
        );
        if (!confirma) {
          setBusyMessage('');
          return;
        }
        substituirCicloExistente = true;
      }

      const operacaoId = `PROC_${Date.now()}`;
      setBusyMessage('Etapa 1/6 — Iniciando leitura da lista e preparando varredura...');

      const entradaPayload: Record<string, any> = {
        operacaoId,
        periodoId,
        anoReferencia,
        pastaDiariosId: pastaDiariosInput.trim(),
        substituirCicloExistente,
        textoManual: textoManual.trim()
      };

      if (alunosPreview.length > 0) {
        entradaPayload.alunos = alunosPreview;
        entradaPayload.fonteEntrada = pdfFile ? `PDF (${pdfFile.name})` : 'Texto manual';
      }
      if (pdfFile && pdfBase64) {
        entradaPayload.pdf = {
          nome: pdfFile.name,
          mimeType: pdfFile.type || 'application/pdf',
          conteudoBase64: pdfBase64
        };
      }

      let estado = await gasApi.iniciarProcessamento(entradaPayload);
      setEtapaProcessamento(estado);

      while (estado && estado.parcial && estado.continuar) {
        const pendentes = estado?.estatisticasEtapas?.frequenciasPendentes ?? '?';
        const calculadas = estado?.estatisticasEtapas?.frequenciasCache ?? 0;
        setBusyMessage(
          `Varrendo diários da escola em lotes... (${calculadas} candidato(s) calculado(s) | ${pendentes} diário(s) restante(s))`
        );
        await new Promise((r) => setTimeout(r, 700));
        estado = await gasApi.continuarProcessamento(estado.processamentoId, operacaoId);
        setEtapaProcessamento(estado);
      }

      setSuccessBanner(
        `Conferência concluída com sucesso! Aba oficial gerada: ${estado?.abaCiclo || ''}`
      );
      await recarregarDadosCiclo(estado?.abaCiclo || '');
      setActiveScreen('conferencia');
    } catch (err: any) {
      setErrorMessage(err?.message || 'Falha durante o processamento da lista.');
    } finally {
      setBusyMessage('');
    }
  }

  // ============================================================================
  // Dados derivados para as telas
  // ============================================================================
  const diariosRows: any[] = useMemo(() => {
    return dadosCiclo?.visoes?.diarios?.rows || [];
  }, [dadosCiclo]);

  const turmasConhecidas: string[] = useMemo(() => {
    const setTurmas = new Set<string>();
    diariosRows.forEach((d) => {
      const nome = String(d.Nome || '')
        .replace(/\.xlsx?$/i, '')
        .replace(/^DIARIO\s+(DE\s+CLASSE\s*)?[-–]?\s*/i, '')
        .trim();
      if (nome) setTurmas.add(nome);
    });
    return Array.from(setTurmas).sort();
  }, [diariosRows]);

  function gerarChaveLancadoMec(categoria: 'ABAIXO' | 'MOV', row: any): string {
    const ciclo = abaCicloSelecionada || 'CICLO';
    const idAluno = String(
      row['NIS Bolsa Familia'] || row['Chave aluno'] || row['Nome no Bolsa Familia'] || ''
    )
      .trim()
      .toUpperCase();
    return `${ciclo}::${categoria}::${idAluno}`;
  }

  function extrairDetalhesMovimentacaoExistente(aluno: any): {
    ehMovimentacaoExistente: boolean;
    tipo: TipoMovimentacaoAluno;
    dataMovimentacao: string;
    escolaDestino: string;
    observacao: string;
  } {
    const sitProc = String(aluno?.['Situacao do processamento'] || '').toUpperCase();
    const sit = String(aluno?.['Situacao do aluno'] || '').toUpperCase();
    const statusP = String(aluno?.['Status do percentual'] || '').toUpperCase();
    const obsBruta = String(aluno?.['Observacao'] || aluno?.['Observacoes'] || '');
    const pTotal =
      Number(aluno?.['Presencas Mes 1'] || 0) +
      Number(aluno?.['Faltas Mes 1'] || 0) +
      Number(aluno?.['Presencas Mes 2'] || 0) +
      Number(aluno?.['Faltas Mes 2'] || 0);

    const ehMovimentacaoExistente =
      /MOVIMENTA|TRANSFERID|REMANEJAD|EVAS|ABANDON|OUTRA UE|AFASTAMENTO|ATESTADO/.test(
        `${sitProc} ${sit} ${statusP} ${obsBruta}`
      );

    let tipo: TipoMovimentacaoAluno = 'TRANSFERIDO_ESCOLA';
    if (/AFASTAMENTO|ATESTADO|JUSTIFICAD/.test(sit)) {
      tipo = 'ATESTADO_JUSTIFICADO';
    } else if (/REMANEJAD/.test(sit) || /REMANEJAD/.test(statusP)) {
      tipo = 'REMANEJADO_INTERNO';
    } else if (/NAO PERTENCE|OUTRA UE/.test(sit)) {
      tipo = 'NAO_PERTENCE_UE';
    } else if (/ABANDON|EVAS/.test(sit)) {
      tipo = 'ABANDONO_EVASAO';
    } else if (/PARCIAL/.test(sit) || /PARCIAL/.test(statusP) || (/TRANSFERID/.test(sit) && pTotal > 0)) {
      tipo = 'TRANSFERIDO_PARCIAL';
    }

    const mData = obsBruta.match(/Data:\s*([^|]+)/i);
    const mDest = obsBruta.match(/Destino\/Origem:\s*([^|]+)/i);
    const obsLimpa = obsBruta
      .replace(/\[MOVIMENTACAO:[^\]]*\]\s*\|?\s*/gi, '')
      .replace(/(?:^|\|\s*)Data:\s*[^|]*\|?\s*/gi, '')
      .replace(/(?:^|\|\s*)Destino\/Origem:\s*[^|]*\|?\s*/gi, '')
      .replace(/Frequencia parcial no ciclo por movimentacao\s*\([^)]*\)\.?/gi, '')
      .replace(/^\s*\|\s*|\s*\|\s*$/g, '')
      .trim();

    return {
      ehMovimentacaoExistente,
      tipo,
      dataMovimentacao: mData ? mData[1].trim() : '',
      escolaDestino: mDest ? mDest[1].trim() : '',
      observacao: obsLimpa
    };
  }

  const linhasPendencias: any[] = useMemo(() => {
    const naoEnc = (dadosCiclo?.visoes?.naoEncontrados?.rows || []).map((r: any) => ({
      ...r,
      _categoriaPendencia: 'NAO_ENCONTRADO' as const,
      _tipoPendencia: 'Não encontrado'
    }));
    const rev = (dadosCiclo?.visoes?.revisar?.rows || []).map((r: any) => ({
      ...r,
      _categoriaPendencia: 'REVISAR' as const,
      _tipoPendencia: r['Situacao do processamento'] || 'Para revisar'
    }));
    return [...naoEnc, ...rev];
  }, [dadosCiclo]);

  const linhasPendenciasFiltradas: any[] = useMemo(() => {
    return linhasPendencias.filter((r) => {
      if (filtroPendenciaTipo === 'NAO_ENCONTRADO' && r._categoriaPendencia !== 'NAO_ENCONTRADO') {
        return false;
      }
      if (filtroPendenciaTipo === 'REVISAR' && r._categoriaPendencia !== 'REVISAR') {
        return false;
      }
      if (!filtroBuscaTabela.trim()) return true;
      const termo = filtroBuscaTabela.toLowerCase();
      return `${r['Nome no Bolsa Familia'] || ''} ${r['NIS Bolsa Familia'] || ''} ${r['Turma'] || ''} ${r._tipoPendencia || ''}`
        .toLowerCase()
        .includes(termo);
    });
  }, [linhasPendencias, filtroPendenciaTipo, filtroBuscaTabela]);

  // Mantém a seleção sincronizada com a fila filtrada (sem deixar aluno resolvido ou fora do filtro aberto)
  useEffect(() => {
    if (activeTabCiclo !== 'pendencias' || relocandoAlunoMov) return;
    if (linhasPendenciasFiltradas.length === 0) {
      if (alunoRevisaoSel) setAlunoRevisaoSel(null);
      return;
    }
    const selAindaNaFila =
      alunoRevisaoSel &&
      linhasPendenciasFiltradas.some(
        (item) =>
          (item['NIS Bolsa Familia'] &&
            item['NIS Bolsa Familia'] === alunoRevisaoSel['NIS Bolsa Familia']) ||
          item['Nome no Bolsa Familia'] === alunoRevisaoSel['Nome no Bolsa Familia']
      );
    if (!selAindaNaFila) {
      selecionarAlunoParaRevisao(linhasPendenciasFiltradas[0]);
    }
  }, [activeTabCiclo, linhasPendenciasFiltradas, alunoRevisaoSel, relocandoAlunoMov]);

  // Atalho de teclado ↑ / ↓ para navegar na Fila de Pendencias sem cliques repetitivos
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (activeScreen !== 'conferencia' || activeTabCiclo !== 'pendencias') return;
      if (modalMovAluno || relocandoAlunoMov) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (linhasPendenciasFiltradas.length === 0) return;

      const idxAtual = linhasPendenciasFiltradas.findIndex(
        (item) =>
          alunoRevisaoSel &&
          item['Nome no Bolsa Familia'] === alunoRevisaoSel['Nome no Bolsa Familia']
      );

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        const prox = Math.min(linhasPendenciasFiltradas.length - 1, Math.max(0, idxAtual + 1));
        selecionarAlunoParaRevisao(linhasPendenciasFiltradas[prox]);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        const ant = Math.max(0, (idxAtual >= 0 ? idxAtual : 0) - 1);
        selecionarAlunoParaRevisao(linhasPendenciasFiltradas[ant]);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeScreen, activeTabCiclo, linhasPendenciasFiltradas, alunoRevisaoSel, modalMovAluno, relocandoAlunoMov]);

  function obterProximoAlunoDaFila(alunoAtual: any) {
    if (!alunoAtual || linhasPendenciasFiltradas.length <= 1) return null;
    const idx = linhasPendenciasFiltradas.findIndex(
      (item) => item['Nome no Bolsa Familia'] === alunoAtual['Nome no Bolsa Familia']
    );
    if (idx >= 0 && idx + 1 < linhasPendenciasFiltradas.length) {
      return linhasPendenciasFiltradas[idx + 1];
    }
    return linhasPendenciasFiltradas[0]?.['Nome no Bolsa Familia'] !==
      alunoAtual['Nome no Bolsa Familia']
      ? linhasPendenciasFiltradas[0]
      : null;
  }

  function selecionarAlunoParaRevisao(aluno: any, opcoes?: { relocandoMov?: boolean }) {
    const turmaAtual = String(aluno?.['Turma'] || '').trim();
    const turmaValida =
      turmaAtual && !/^(-|MOVIMENTACAO)$/i.test(turmaAtual) ? turmaAtual : '';
    setRelocandoAlunoMov(Boolean(opcoes?.relocandoMov));
    setAlunoRevisaoSel(aluno);
    setModoResolucaoPendencia('diario');
    setBuscaRevNome(aluno['Nome encontrado no diario'] || aluno['Nome no Bolsa Familia'] || '');
    setBuscaRevSerie('');
    setBuscaRevTurma(turmaValida);
    setBuscaRevChamada('');
    setBuscaRevObs(aluno['Observacao'] || aluno['Observacoes'] || '');
    setBuscaRevExecutada(false);
    setCandidatosRevisao([]);
    setCandidatoSelIndex(0);
    setFormAjustePendencia({
      turma: turmaValida,
      presencasMes1: Number(aluno['Presencas Mes 1'] || 0),
      faltasMes1: Number(aluno['Faltas Mes 1'] || 0),
      presencasMes2: Number(aluno['Presencas Mes 2'] || 0),
      faltasMes2: Number(aluno['Faltas Mes 2'] || 0),
      observacao: String(aluno['Observacao'] || aluno['Observacoes'] || '')
    });
  }

  function abrirRelocacaoNoDiario(alunoMov: any) {
    if (!alunoMov) return;
    setFiltroBuscaTabela('');
    setActiveTabCiclo('pendencias');
    selecionarAlunoParaRevisao(alunoMov, { relocandoMov: true });
  }

  async function handleBuscarCandidatosRevisao() {
    if (!alunoRevisaoSel) return;
    setBuscandoRevisao(true);
    setErrorMessage('');
    try {
      const res = await gasApi.buscarRevisaoAssistida({
        abaCiclo: abaCicloSelecionada,
        periodoId,
        anoReferencia,
        nomeBolsa: alunoRevisaoSel['Nome no Bolsa Familia'] || '',
        nomeBusca: buscaRevNome.trim() || alunoRevisaoSel['Nome no Bolsa Familia'] || '',
        serie: buscaRevSerie.trim(),
        turma: buscaRevTurma.trim(),
        numeroChamada: buscaRevChamada.trim()
      });
      setCandidatosRevisao(res?.candidatos || []);
      setCandidatoSelIndex(0);
      setBuscaRevExecutada(true);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Erro na busca assistida.');
    } finally {
      setBuscandoRevisao(false);
    }
  }

  async function handleConfirmarRevisao() {
    const cand = candidatosRevisao[candidatoSelIndex];
    if (!alunoRevisaoSel || !cand) return;
    setBusyMessage('Confirmando revisão e salvando vínculo permanente por NIS...');
    setErrorMessage('');
    try {
      await gasApi.confirmarCorrecao({
        abaCiclo: abaCicloSelecionada,
        periodoId,
        anoReferencia,
        aluno: alunoRevisaoSel,
        candidato: cand,
        nomeBolsa: alunoRevisaoSel['Nome no Bolsa Familia'],
        nisBolsa: alunoRevisaoSel['NIS Bolsa Familia'],
        serie: buscaRevSerie,
        turma: buscaRevTurma || cand.turma,
        numeroChamada: buscaRevChamada || cand.numeroChamada,
        observacao: buscaRevObs
      });
      const eraRelocacao = relocandoAlunoMov;
      const proximo = eraRelocacao ? null : obterProximoAlunoDaFila(alunoRevisaoSel);
      setSuccessBanner(
        `Aluno "${alunoRevisaoSel['Nome no Bolsa Familia']}" vinculado à turma ${cand.turma} e memorizado por NIS!`
      );
      setCandidatosRevisao([]);
      setBuscaRevExecutada(false);
      setRelocandoAlunoMov(false);
      await recarregarDadosCiclo();
      await carregarVinculos();
      if (eraRelocacao) {
        setAlunoRevisaoSel(null);
        setActiveTabCiclo('movimentacoes');
      } else if (proximo) {
        selecionarAlunoParaRevisao(proximo);
      } else {
        setAlunoRevisaoSel(null);
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'Erro ao confirmar revisão.');
    } finally {
      setBusyMessage('');
    }
  }

  async function handleSalvarAjusteManualPendencia() {
    if (!alunoRevisaoSel) return;
    const totalInformado =
      formAjustePendencia.presencasMes1 +
      formAjustePendencia.faltasMes1 +
      formAjustePendencia.presencasMes2 +
      formAjustePendencia.faltasMes2;
    if (totalInformado <= 0) {
      setErrorMessage('Informe ao menos uma presença ou falta nos meses do ciclo para salvar manualmente.');
      return;
    }
    setBusyMessage('Salvando frequência manual e atualizando ciclo...');
    setErrorMessage('');
    try {
      await gasApi.salvarAjusteFrequencia({
        abaCiclo: abaCicloSelecionada,
        periodoId,
        anoReferencia,
        nomeBolsa: alunoRevisaoSel['Nome no Bolsa Familia'],
        nis: alunoRevisaoSel['NIS Bolsa Familia'] || '',
        nisBolsa: alunoRevisaoSel['NIS Bolsa Familia'] || '',
        ordemOriginal: alunoRevisaoSel['Ordem original'] || '',
        turma: formAjustePendencia.turma.trim() || alunoRevisaoSel['Turma'] || '',
        presencasMes1: formAjustePendencia.presencasMes1,
        faltasMes1: formAjustePendencia.faltasMes1,
        presencasMes2: formAjustePendencia.presencasMes2,
        faltasMes2: formAjustePendencia.faltasMes2,
        observacao: formAjustePendencia.observacao
      });
      const proximo = obterProximoAlunoDaFila(alunoRevisaoSel);
      setSuccessBanner(
        `Frequência manual salva para "${alunoRevisaoSel['Nome no Bolsa Familia']}"!`
      );
      setRelocandoAlunoMov(false);
      await recarregarDadosCiclo();
      if (proximo) {
        selecionarAlunoParaRevisao(proximo);
      } else {
        setAlunoRevisaoSel(null);
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'Erro ao salvar frequência manual.');
    } finally {
      setBusyMessage('');
    }
  }

  function iniciarEdicaoAbaixoLimite(row: any, key: string) {
    setEditandoLinhaKey(key);
    setFormAjuste({
      presencasMes1: Number(row['Presencas Mes 1'] || 0),
      faltasMes1: Number(row['Faltas Mes 1'] || 0),
      presencasMes2: Number(row['Presencas Mes 2'] || 0),
      faltasMes2: Number(row['Faltas Mes 2'] || 0),
      observacao: String(row['Observacao'] || row['Observacoes'] || '')
    });
  }

  async function salvarEdicaoAbaixoLimite(row: any) {
    setBusyMessage('Salvando ajuste de frequência na aba oficial do ciclo...');
    setErrorMessage('');
    try {
      await gasApi.salvarAjusteFrequencia({
        abaCiclo: abaCicloSelecionada,
        periodoId,
        anoReferencia,
        nomeBolsa: row['Nome no Bolsa Familia'],
        nis: row['NIS Bolsa Familia'] || '',
        nisBolsa: row['NIS Bolsa Familia'] || '',
        ordemOriginal: row['Ordem original'] || '',
        turma: row['Turma'] || '',
        presencasMes1: formAjuste.presencasMes1,
        faltasMes1: formAjuste.faltasMes1,
        presencasMes2: formAjuste.presencasMes2,
        faltasMes2: formAjuste.faltasMes2,
        observacao: formAjuste.observacao
      });
      setEditandoLinhaKey('');
      setSuccessBanner(`Frequência atualizada para ${row['Nome no Bolsa Familia']}.`);
      await recarregarDadosCiclo();
    } catch (err: any) {
      setErrorMessage(err?.message || 'Erro ao salvar ajuste de frequência.');
    } finally {
      setBusyMessage('');
    }
  }

  function abrirModalMovimentacao(aluno: any) {
    if (!aluno) return;
    const detalhes = extrairDetalhesMovimentacaoExistente(aluno);
    const turmaLimpa =
      String(aluno['Turma'] || '').trim() === 'MOVIMENTACAO'
        ? ''
        : String(aluno['Turma'] || '').trim();
    setModalMovAluno(aluno);
    setModalMovEhEdicao(detalhes.ehMovimentacaoExistente);
    setFormMov({
      tipoMovimentacao: detalhes.tipo,
      dataMovimentacao: detalhes.dataMovimentacao,
      escolaDestino: detalhes.escolaDestino,
      turma: turmaLimpa,
      presencasMes1: Number(aluno['Presencas Mes 1'] || 0),
      faltasMes1: Number(aluno['Faltas Mes 1'] || 0),
      presencasMes2: Number(aluno['Presencas Mes 2'] || 0),
      faltasMes2: Number(aluno['Faltas Mes 2'] || 0),
      observacao: detalhes.observacao,
      memorizarVinculoNis: Boolean(aluno['NIS Bolsa Familia'])
    });
  }

  async function handleSalvarMovimentacao() {
    if (!modalMovAluno) return;
    setBusyMessage('Registrando movimentação / exceção escolar na aba oficial do ciclo...');
    setErrorMessage('');
    try {
      const res = await gasApi.registrarMovimentacaoAluno({
        abaCiclo: abaCicloSelecionada,
        periodoId,
        anoReferencia,
        nomeBolsa: modalMovAluno['Nome no Bolsa Familia'],
        nis: modalMovAluno['NIS Bolsa Familia'] || '',
        nisBolsa: modalMovAluno['NIS Bolsa Familia'] || '',
        ordemOriginal: modalMovAluno['Ordem original'] || '',
        tipoMovimentacao: formMov.tipoMovimentacao,
        dataMovimentacao: formMov.dataMovimentacao,
        escolaDestino: formMov.escolaDestino,
        turma: formMov.turma,
        presencasMes1: formMov.presencasMes1,
        faltasMes1: formMov.faltasMes1,
        presencasMes2: formMov.presencasMes2,
        faltasMes2: formMov.faltasMes2,
        observacao: formMov.observacao,
        memorizarVinculoNis: formMov.memorizarVinculoNis,
        memorizarPermanente: formMov.memorizarVinculoNis
      });
      const proximo = activeTabCiclo === 'pendencias' ? obterProximoAlunoDaFila(modalMovAluno) : null;
      setModalMovAluno(null);
      setModalMovEhEdicao(false);
      setSuccessBanner(
        `Movimentação "${res?.rotuloMovimentacao || res?.situacaoAluno || formMov.tipoMovimentacao}" salva para ${modalMovAluno['Nome no Bolsa Familia']}!`
      );
      await recarregarDadosCiclo();
      if (activeTabCiclo === 'pendencias') {
        if (proximo) {
          selecionarAlunoParaRevisao(proximo);
        } else {
          setAlunoRevisaoSel(null);
        }
      }
      if (formMov.memorizarVinculoNis) {
        await carregarVinculos();
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'Erro ao registrar movimentação escolar.');
    } finally {
      setBusyMessage('');
    }
  }

  async function handleReverterMovimentacao(aluno: any) {
    if (!aluno) return;
    const confirmou = window.confirm(
      `Deseja reverter a movimentação de "${aluno['Nome no Bolsa Familia']}" e devolver este aluno para a fila de Pendências?`
    );
    if (!confirmou) return;
    setBusyMessage('Revertendo movimentação e devolvendo aluno para Pendências...');
    setErrorMessage('');
    try {
      await gasApi.registrarMovimentacaoAluno({
        abaCiclo: abaCicloSelecionada,
        periodoId,
        anoReferencia,
        nomeBolsa: aluno['Nome no Bolsa Familia'],
        nis: aluno['NIS Bolsa Familia'] || '',
        nisBolsa: aluno['NIS Bolsa Familia'] || '',
        ordemOriginal: aluno['Ordem original'] || '',
        tipoMovimentacao: 'REVERTER_PENDENCIA',
        removerVinculoNis: true
      });
      setModalMovAluno(null);
      setModalMovEhEdicao(false);
      setSuccessBanner(
        `Aluno "${aluno['Nome no Bolsa Familia']}" devolvido para a fila de Pendências.`
      );
      await recarregarDadosCiclo();
      await carregarVinculos();
    } catch (err: any) {
      setErrorMessage(err?.message || 'Erro ao reverter movimentação.');
    } finally {
      setBusyMessage('');
    }
  }

  async function handleAprovarLista() {
    const obs = window.prompt(
      'Observação opcional para registrar na planilha de Lista Aprovada:',
      `Conferência concluída — ${abaCicloSelecionada}`
    );
    if (obs === null) return;

    setBusyMessage('Gerando planilha de Lista Aprovada na pasta única de saída...');
    setErrorMessage('');
    try {
      const res = await gasApi.aprovarLista({
        abaCiclo: abaCicloSelecionada,
        observacao: obs
      });
      setSuccessBanner(
        `Lista Aprovada criada na pasta de saída: ${res?.nomeArquivo || 'Planilha gerada'}`
      );
      if (res?.url) {
        window.open(res.url, '_blank');
      }
      await recarregarDadosCiclo();
    } catch (err: any) {
      setErrorMessage(err?.message || 'Falha ao aprovar lista.');
    } finally {
      setBusyMessage('');
    }
  }

  function toggleLancado(chave: string) {
    const novo = { ...lancadosMap, [chave]: !lancadosMap[chave] };
    setLancadosMap(novo);
    localStorage.setItem('SBF_LANCADOS_MAP', JSON.stringify(novo));
  }

  function copiarTexto(texto: string, id: string) {
    if (!texto) return;
    navigator.clipboard.writeText(texto);
    setCopiedNis(id);
    setTimeout(() => setCopiedNis(''), 1800);
  }

  const resumo = dadosCiclo?.resumo || {};
  const totalNaoEncontrados =
    typeof resumo.naoEncontrados === 'number'
      ? resumo.naoEncontrados
      : dadosCiclo?.visoes?.naoEncontrados?.rows?.length || 0;
  const totalRevisar =
    typeof resumo.revisar === 'number'
      ? resumo.revisar
      : dadosCiclo?.visoes?.revisar?.rows?.length || 0;
  const totalPendencias =
    typeof resumo.pendencias === 'number' ? resumo.pendencias : totalNaoEncontrados + totalRevisar;
  const totalMovimentacoes =
    typeof resumo.movimentacoes === 'number'
      ? resumo.movimentacoes
      : dadosCiclo?.visoes?.movimentacoes?.rows?.length || 0;
  const totalAbaixoLimite =
    typeof resumo.abaixoLimite === 'number'
      ? resumo.abaixoLimite
      : dadosCiclo?.visoes?.abaixoLimite?.rows?.length || 0;
  const totalAlunosCiclo =
    typeof resumo.total === 'number'
      ? resumo.total
      : dadosCiclo?.visoes?.geral?.rows?.length || 0;
  const totalResolvidosCiclo = Math.max(0, totalAlunosCiclo - totalPendencias);
  const percProgressoCiclo =
    totalAlunosCiclo > 0 ? Math.round((totalResolvidosCiclo / totalAlunosCiclo) * 100) : 0;

  const linhasAbaixoLimiteBase: any[] = dadosCiclo?.visoes?.abaixoLimite?.rows || [];
  const linhasAbaixoLimiteFiltradas: any[] = useMemo(() => {
    const termo = filtroBuscaTabela.trim().toLowerCase();
    return linhasAbaixoLimiteBase.filter((row: any) => {
      const key = gerarChaveLancadoMec('ABAIXO', row);
      const lancado = !!lancadosMap[key];
      const isInfantil = /JARDIM|\bJD\b|INFANTIL|PRE/i.test(String(row['Turma'] || ''));
      if (filtroAbaixoLimite === 'PENDENTE_MEC' && lancado) return false;
      if (filtroAbaixoLimite === 'LANCADOS' && !lancado) return false;
      if (filtroAbaixoLimite === 'INFANTIL' && !isInfantil) return false;
      if (filtroAbaixoLimite === 'FUNDAMENTAL' && isInfantil) return false;
      if (!termo) return true;
      return `${row['Nome no Bolsa Familia'] || ''} ${row['NIS Bolsa Familia'] || ''} ${row['Turma'] || ''}`
        .toLowerCase()
        .includes(termo);
    });
  }, [linhasAbaixoLimiteBase, filtroAbaixoLimite, filtroBuscaTabela, lancadosMap, abaCicloSelecionada]);

  const totalAbaixoLancados = useMemo(
    () =>
      linhasAbaixoLimiteBase.filter((row: any) => !!lancadosMap[gerarChaveLancadoMec('ABAIXO', row)])
        .length,
    [linhasAbaixoLimiteBase, lancadosMap, abaCicloSelecionada]
  );

  const linhasMovimentacoesBase: any[] = dadosCiclo?.visoes?.movimentacoes?.rows || [];
  const linhasMovimentacoesFiltradas: any[] = useMemo(() => {
    const termo = filtroBuscaTabela.trim().toLowerCase();
    return linhasMovimentacoesBase.filter((row: any) => {
      const key = gerarChaveLancadoMec('MOV', row);
      const lancado = !!lancadosMap[key];
      if (filtroMovimentacao === 'PENDENTE_MEC' && lancado) return false;
      if (filtroMovimentacao === 'LANCADOS' && !lancado) return false;
      if (!termo) return true;
      return `${row['Nome no Bolsa Familia'] || ''} ${row['NIS Bolsa Familia'] || ''} ${row['Turma'] || ''} ${row['Situacao do aluno'] || ''} ${row['Observacao'] || row['Observacoes'] || ''}`
        .toLowerCase()
        .includes(termo);
    });
  }, [linhasMovimentacoesBase, filtroMovimentacao, filtroBuscaTabela, lancadosMap, abaCicloSelecionada]);

  const totalMovLancados = useMemo(
    () =>
      linhasMovimentacoesBase.filter((row: any) => !!lancadosMap[gerarChaveLancadoMec('MOV', row)])
        .length,
    [linhasMovimentacoesBase, lancadosMap, abaCicloSelecionada]
  );

  const linhasTodosBase: any[] = dadosCiclo?.visoes?.geral?.rows || [];
  const linhasTodosFiltradas: any[] = useMemo(() => {
    const termo = filtroBuscaTabela.trim().toLowerCase();
    return linhasTodosBase.filter((r: any) => {
      const sitProc = String(r['Situacao do processamento'] || '').toUpperCase();
      const statusP = String(r['Status do percentual'] || '').toUpperCase();
      const ehMov =
        sitProc.includes('MOVIMENTA') ||
        statusP.includes('TRANSFERIDO') ||
        statusP.includes('MOVIMENTA') ||
        /TRANSFERID|REMANEJAD|EVAS|ABANDON|OUTRA UE|AFASTAMENTO/.test(
          String(r['Situacao do aluno'] || '').toUpperCase()
        );
      const ehAbaixo = statusP.includes('ABAIXO');
      const ehPendente =
        sitProc.includes('NAO ENCONTRADO') ||
        sitProc.includes('INCOMPLETO') ||
        sitProc.includes('REVISAR');
      const ehOk = !ehPendente && !ehAbaixo && !ehMov;

      if (filtroTodosStatus === 'OK' && !ehOk) return false;
      if (filtroTodosStatus === 'ABAIXO' && !ehAbaixo) return false;
      if (filtroTodosStatus === 'MOVIMENTACAO' && !ehMov) return false;
      if (filtroTodosStatus === 'PENDENTE' && !ehPendente) return false;
      if (!termo) return true;
      return `${r['Nome no Bolsa Familia'] || ''} ${r['NIS Bolsa Familia'] || ''} ${r['Turma'] || ''}`
        .toLowerCase()
        .includes(termo);
    });
  }, [linhasTodosBase, filtroTodosStatus, filtroBuscaTabela]);

  const vinculosFiltrados: VinculoAluno[] = useMemo(() => {
    const termo = filtroBuscaTabela.trim().toLowerCase();
    if (!termo) return vinculos;
    return vinculos.filter((v) =>
      `${v.nis || ''} ${v.nomeBolsa || ''} ${v.nomeDiario || ''} ${v.turma || ''}`
        .toLowerCase()
        .includes(termo)
    );
  }, [vinculos, filtroBuscaTabela]);

  const mesesCiclo = dadosCiclo?.mesesCicloAtual || { mes1: 'Mês 1', mes2: 'Mês 2' };
  const ciclosRegistrados = dadosCiclo?.ciclosRegistrados || [];
  const listasAprovadas = dadosCiclo?.listasAprovadas || [];

  // Carrega atestados cadastrados na Chamada Escolar (não-bloqueante) para cruzamento informativo no Bolsa Família
  useEffect(() => {
    if (activeScreen !== 'conferencia') return;
    let cancelado = false;
    chamadaApi
      .listCertificates({})
      .then((lista) => {
        if (!cancelado && Array.isArray(lista)) {
          setAtestadosChamada(lista as AtestadoChamadaRegistro[]);
        }
      })
      .catch(() => {
        // Chamada pode não estar configurada nesta escola; ignora silenciosamente sem afetar o Bolsa Família
      });
    return () => {
      cancelado = true;
    };
  }, [activeScreen, abaCicloSelecionada, anoReferencia]);

  const bimestreAtualIso = useMemo(
    () =>
      resolverPeriodoBimestre({
        periodoId: dadosCiclo?.cicloAtivo?.periodoId || periodoId,
        mesesCiclo,
        abaCiclo: abaCicloSelecionada,
        anoReferencia
      }),
    [dadosCiclo?.cicloAtivo?.periodoId, periodoId, mesesCiclo, abaCicloSelecionada, anoReferencia]
  );

  const mapaAtestadosAbaixoLimite = useMemo(
    () =>
      cruzarAtestadosComListaAbaixoLimite({
        rows: linhasAbaixoLimiteBase,
        gerarChaveLinha: (row) => gerarChaveLancadoMec('ABAIXO', row),
        atestados: atestadosChamada,
        bimestre: bimestreAtualIso,
        turmasPiloto: turmasPilotoGlobal,
        vinculos
      }),
    [
      linhasAbaixoLimiteBase,
      atestadosChamada,
      bimestreAtualIso,
      turmasPilotoGlobal,
      vinculos,
      abaCicloSelecionada
    ]
  );

  const escolaAtiva = dadosCiclo?.escolaAtiva || config?.escolaAtiva || {
    id: 'ESCOLA_PADRAO',
    nome: 'Unidade Escolar',
    pastaDiariosId: pastaDiariosInput,
    anosDisponiveis: [anoReferencia]
  };
  const escolaAtivaAmigavel = resolverNomeEscolaAmigavel(escolaAtiva?.nome, 'Unidade Escolar');
  const escolasRegistradas: any[] =
    dadosCiclo?.escolasRegistradas || config?.escolasRegistradas || [escolaAtiva];
  const anosDisponiveis: number[] =
    dadosCiclo?.anosDisponiveis || config?.anosDisponiveis || [anoReferencia];
  const infoAnoAtivo = dadosCiclo?.infoAnoAtivo || config?.infoAnoAtivo || null;

  const alunosSugeridosDeclaracao = useMemo(() => {
    const mapa = new Map<string, { nome: string; turma: string; nis?: string }>();
    const adicionarLista = (rows: any[]) => {
      (rows || []).forEach((r) => {
        const nome = String(
          r['Nome encontrado no diario'] || r['Nome no Bolsa Familia'] || ''
        ).trim();
        if (!nome) return;
        const chave = nome.toUpperCase();
        if (!mapa.has(chave)) {
          mapa.set(chave, {
            nome,
            turma: String(r['Turma'] || '').trim(),
            nis: String(r['NIS Bolsa Familia'] || '').trim()
          });
        }
      });
    };
    adicionarLista(dadosCiclo?.visoes?.abaixoLimite?.rows || []);
    adicionarLista(dadosCiclo?.visoes?.geral?.rows || []);
    adicionarLista(dadosCiclo?.visoes?.revisar?.rows || []);
    adicionarLista(dadosCiclo?.visoes?.naoEncontrados?.rows || []);
    return Array.from(mapa.values());
  }, [dadosCiclo]);

  async function handleCriarNovaEscola() {
    if (!novaEscolaNome.trim()) {
      setErrorMessage('Informe o nome da nova escola para criar a pasta e o banco de dados.');
      return;
    }
    await handleAlternarEscola('', novaEscolaNome.trim(), novaEscolaPastaDiarios.trim(), false);
  }

  async function handleRenomearEscolaAtiva() {
    if (!renomearEscolaInput.trim()) return;
    await handleAlternarEscola(
      escolaAtiva.id,
      renomearEscolaInput.trim(),
      pastaDiariosInput.trim(),
      true
    );
  }

  const isChamadaDetailMobile = activeScreen === 'chamada' && subTabChamada === 'chamada';

  const mobileSubTabs: Array<{
    id: string;
    label: string;
    active: boolean;
    badge?: number;
    accent: string;
    onClick: () => void;
  }> =
    activeModule === 'bolsaFamilia'
      ? [
          {
            id: 'painel',
            label: 'Painel',
            active: activeScreen === 'painel',
            accent: 'bg-emerald-600 text-white',
            onClick: () => setActiveScreen('painel')
          },
          {
            id: 'diarios',
            label: 'Diários',
            active: activeScreen === 'diarios',
            accent: 'bg-emerald-600 text-white',
            onClick: () => setActiveScreen('diarios')
          },
          {
            id: 'processamento',
            label: 'Nova Conf.',
            active: activeScreen === 'processamento',
            accent: 'bg-emerald-600 text-white',
            onClick: () => setActiveScreen('processamento')
          },
          {
            id: 'conferencia',
            label: 'Conferência',
            active: activeScreen === 'conferencia',
            badge: totalPendencias,
            accent: 'bg-emerald-600 text-white',
            onClick: () => {
              setActiveScreen('conferencia');
              carregarVinculos();
            }
          }
        ]
      : activeModule === 'declaracoes'
      ? [
          {
            id: 'declaracaoMatricula',
            label: 'Matrícula',
            active: activeScreen === 'declaracaoMatricula',
            accent: 'bg-amber-600 text-white',
            onClick: () => setActiveScreen('declaracaoMatricula')
          },
          {
            id: 'declaracaoTransferencia',
            label: 'Transferência',
            active: activeScreen === 'declaracaoTransferencia',
            accent: 'bg-amber-600 text-white',
            onClick: () => setActiveScreen('declaracaoTransferencia')
          },
          {
            id: 'declaracaoConclusao',
            label: 'Conclusão',
            active: activeScreen === 'declaracaoConclusao',
            accent: 'bg-amber-600 text-white',
            onClick: () => setActiveScreen('declaracaoConclusao')
          },
          {
            id: 'declaracaoConvocacao',
            label: 'Convocação',
            active: activeScreen === 'declaracaoConvocacao',
            accent: 'bg-amber-600 text-white',
            onClick: () => setActiveScreen('declaracaoConvocacao')
          },
          {
            id: 'declaracao',
            label: 'Faltas (CRAS)',
            active: activeScreen === 'declaracao',
            accent: 'bg-amber-600 text-white',
            onClick: () => setActiveScreen('declaracao')
          }
        ]
      : activeModule === 'listaPiloto'
      ? [
          {
            id: 'turmas',
            label: 'Turmas',
            active: subTabListaPiloto === 'turmas',
            accent: 'bg-indigo-600 text-white',
            onClick: () => setSubTabListaPiloto('turmas')
          },
          {
            id: 'procurarAluno',
            label: 'Procurar Aluno',
            active: subTabListaPiloto === 'procurarAluno',
            accent: 'bg-indigo-600 text-white',
            onClick: () => setSubTabListaPiloto('procurarAluno')
          },
          {
            id: 'conferencia',
            label: 'Conferência SED',
            active: subTabListaPiloto === 'conferencia',
            badge: listaPilotoHeaderState?.salasComMudancaCount || 0,
            accent: 'bg-indigo-600 text-white',
            onClick: () => setSubTabListaPiloto('conferencia')
          },
          {
            id: 'quadroEscolar',
            label: 'Quadro Escolar',
            active: subTabListaPiloto === 'quadroEscolar',
            accent: 'bg-[#1b365d] text-white',
            onClick: () => setSubTabListaPiloto('quadroEscolar')
          }
        ]
      : activeModule === 'chamada' && !isChamadaDetailMobile
      ? [
          {
            id: 'turmas',
            label: 'Turmas',
            active: subTabChamada === 'turmas',
            accent: 'bg-sky-600 text-white',
            onClick: () => setSubTabChamada('turmas')
          },
          {
            id: 'mensal',
            label: 'Grade Mensal',
            active: subTabChamada === 'mensal',
            accent: 'bg-sky-600 text-white',
            onClick: () => setSubTabChamada('mensal')
          },
          {
            id: 'atestados',
            label: 'Atestados',
            active: subTabChamada === 'atestados',
            accent: 'bg-sky-600 text-white',
            onClick: () => setSubTabChamada('atestados')
          },
          {
            id: 'meses',
            label: 'Meses & Feriados',
            active: subTabChamada === 'meses',
            accent: 'bg-sky-600 text-white',
            onClick: () => setSubTabChamada('meses')
          }
        ]
      : [];

  return (
    <div className="min-h-screen flex bg-slate-100 text-slate-900 overflow-x-clip">
      {/* BACKDROP DO MENU GAVETA MOBILE */}
      {mobileDrawerOpen && (
        <div
          onClick={() => setMobileDrawerOpen(false)}
          className="fixed inset-0 z-40 bg-slate-950/60 backdrop-blur-xs lg:hidden no-print"
        />
      )}

      {/* SIDEBAR DESKTOP FIXA + GAVETA DESLIZANTE MOBILE */}
      <aside
        className={`bg-slate-900 text-slate-100 flex flex-col shrink-0 no-print border-r border-slate-800 transition-transform duration-200 ease-out
          fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] ${
            mobileDrawerOpen ? 'translate-x-0' : '-translate-x-full'
          }
          lg:translate-x-0 lg:sticky lg:top-0 lg:h-screen lg:w-64 lg:z-30`}
      >
        {/* Identidade */}
        <div className="px-4 py-4 border-b border-slate-800 shrink-0 flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-400 to-indigo-500 flex items-center justify-center font-extrabold text-slate-950 shadow-sm shrink-0">
              <School className="w-5 h-5 text-slate-950" />
            </div>
            <div className="min-w-0">
              <h1 className="font-extrabold text-sm leading-tight tracking-tight text-white truncate">
                Gestão Escolar
              </h1>
              <p className="text-[11px] text-slate-400 truncate">Secretaria Escolar</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(false)}
            className="lg:hidden w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center shrink-0 cursor-pointer"
            aria-label="Fechar menu"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="p-3 space-y-2.5 flex-1 overflow-y-auto">
          {/* MÓDULO 1: BOLSA FAMÍLIA */}
          <div
            className={`rounded-xl border transition overflow-hidden ${
              activeModule === 'bolsaFamilia'
                ? 'bg-slate-800/80 border-emerald-500/40'
                : 'bg-slate-900 border-slate-800 hover:border-slate-700'
            }`}
          >
            <button
              onClick={() => selecionarModuloPrincipal('bolsaFamilia')}
              className={`w-full flex items-center justify-between px-3 py-2.5 text-xs font-bold transition cursor-pointer ${
                activeModule === 'bolsaFamilia'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-200 hover:bg-slate-800'
              }`}
            >
              <span className="flex items-center gap-2">
                <ClipboardCheck className="w-4 h-4 shrink-0" />
                Bolsa Família
              </span>
              <div className="flex items-center gap-1.5">
                {totalPendencias > 0 && (
                  <span className="px-1.5 py-0.5 text-[10px] rounded-full bg-amber-400 text-slate-950 font-extrabold">
                    {totalPendencias}
                  </span>
                )}
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform ${
                    activeModule === 'bolsaFamilia' ? 'rotate-180' : ''
                  }`}
                />
              </div>
            </button>

            {activeModule === 'bolsaFamilia' && (
              <div className="p-1.5 space-y-0.5 bg-slate-900/60">
                <button
                  onClick={() => setActiveScreen('painel')}
                  className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium transition cursor-pointer ${
                    activeScreen === 'painel'
                      ? 'bg-emerald-500/20 text-emerald-300 font-semibold border border-emerald-500/30'
                      : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <LayoutDashboard className="w-3.5 h-3.5 shrink-0" />
                  Painel
                </button>

                <button
                  onClick={() => setActiveScreen('diarios')}
                  className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium transition cursor-pointer ${
                    activeScreen === 'diarios'
                      ? 'bg-emerald-500/20 text-emerald-300 font-semibold border border-emerald-500/30'
                      : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <FolderSearch className="w-3.5 h-3.5 shrink-0" />
                  Diários
                </button>

                <button
                  onClick={() => setActiveScreen('processamento')}
                  className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium transition cursor-pointer ${
                    activeScreen === 'processamento'
                      ? 'bg-emerald-500/20 text-emerald-300 font-semibold border border-emerald-500/30'
                      : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <FileUp className="w-3.5 h-3.5 shrink-0" />
                  Nova Conferência
                </button>

                <button
                  onClick={() => {
                    setActiveScreen('conferencia');
                    carregarVinculos();
                  }}
                  className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs font-medium transition cursor-pointer ${
                    activeScreen === 'conferencia'
                      ? 'bg-emerald-500/20 text-emerald-300 font-semibold border border-emerald-500/30'
                      : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <ClipboardCheck className="w-3.5 h-3.5 shrink-0" />
                    Conferência
                  </span>
                  {totalPendencias > 0 && (
                    <span className="px-1.5 py-0.5 text-[10px] rounded-full bg-amber-500 text-slate-950 font-bold">
                      {totalPendencias}
                    </span>
                  )}
                </button>

                <div className="pt-1.5 mt-1.5 border-t border-slate-800 space-y-1">
                  <a
                    href={infoAnoAtivo?.pastaAnoUrl || config?.pastaSaidaDadosUrl || PASTA_SAIDA_UNICA_URL}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-emerald-400 text-[11px] font-medium"
                  >
                    <span className="flex items-center gap-2 truncate">
                      <FolderOpen className="w-3.5 h-3.5 shrink-0" />
                      Pasta no Drive
                    </span>
                    <ExternalLink className="w-3 h-3 shrink-0" />
                  </a>

                  {dadosCiclo?.bancoDadosUrl && (
                    <a
                      href={dadosCiclo.bancoDadosUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-slate-800/60 hover:bg-slate-700 text-slate-300 text-[11px]"
                    >
                      <span className="flex items-center gap-2 truncate">
                        <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
                        Planilha Banco
                      </span>
                      <ExternalLink className="w-3 h-3 shrink-0" />
                    </a>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* MÓDULO 2: DECLARAÇÕES */}
          <div
            className={`rounded-xl border transition overflow-hidden ${
              activeModule === 'declaracoes'
                ? 'bg-slate-800/80 border-amber-500/40'
                : 'bg-slate-900 border-slate-800 hover:border-slate-700'
            }`}
          >
            <button
              onClick={() => selecionarModuloPrincipal('declaracoes')}
              className={`w-full flex items-center justify-between px-3 py-2.5 text-xs font-bold transition cursor-pointer ${
                activeModule === 'declaracoes'
                  ? 'bg-amber-600 text-white'
                  : 'text-slate-200 hover:bg-slate-800'
              }`}
            >
              <span className="flex items-center gap-2">
                <FileText className="w-4 h-4 shrink-0" />
                Declarações
              </span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform ${
                  activeModule === 'declaracoes' ? 'rotate-180' : ''
                }`}
              />
            </button>

            {activeModule === 'declaracoes' && (
              <div className="p-1.5 space-y-0.5 bg-slate-900/60">
                <button
                  onClick={() => setActiveScreen('declaracaoMatricula')}
                  className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium transition cursor-pointer ${
                    activeScreen === 'declaracaoMatricula'
                      ? 'bg-amber-500/20 text-amber-300 font-semibold border border-amber-500/30'
                      : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5 shrink-0" />
                  Matrícula
                </button>

                <button
                  onClick={() => setActiveScreen('declaracaoTransferencia')}
                  className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium transition cursor-pointer ${
                    activeScreen === 'declaracaoTransferencia'
                      ? 'bg-amber-500/20 text-amber-300 font-semibold border border-amber-500/30'
                      : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5 shrink-0" />
                  Transferência
                </button>

                <button
                  onClick={() => setActiveScreen('declaracaoConclusao')}
                  className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium transition cursor-pointer ${
                    activeScreen === 'declaracaoConclusao'
                      ? 'bg-amber-500/20 text-amber-300 font-semibold border border-amber-500/30'
                      : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5 shrink-0" />
                  Conclusão
                </button>

                <button
                  onClick={() => setActiveScreen('declaracaoConvocacao')}
                  className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium transition cursor-pointer ${
                    activeScreen === 'declaracaoConvocacao'
                      ? 'bg-amber-500/20 text-amber-300 font-semibold border border-amber-500/30'
                      : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5 shrink-0" />
                  Convocação
                </button>

                <button
                  onClick={() => setActiveScreen('declaracao')}
                  className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium transition cursor-pointer ${
                    activeScreen === 'declaracao'
                      ? 'bg-amber-500/20 text-amber-300 font-semibold border border-amber-500/30'
                      : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5 shrink-0" />
                  Faltas (CRAS)
                </button>

                <button
                  onClick={() => setActiveScreen('diarios')}
                  className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium transition cursor-pointer ${
                    activeScreen === 'diarios'
                      ? 'bg-amber-500/20 text-amber-300 font-semibold border border-amber-500/30'
                      : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <FolderSearch className="w-3.5 h-3.5 shrink-0" />
                  Diários
                </button>
              </div>
            )}
          </div>

          {/* MÓDULO 3: LISTA PILOTO */}
          <div
            className={`rounded-xl border transition overflow-hidden ${
              activeModule === 'listaPiloto'
                ? 'bg-slate-800/80 border-indigo-500/40'
                : 'bg-slate-900 border-slate-800 hover:border-slate-700'
            }`}
          >
            <button
              onClick={() => selecionarModuloPrincipal('listaPiloto')}
              className={`w-full flex items-center justify-between px-3 py-2.5 text-xs font-bold transition cursor-pointer ${
                activeModule === 'listaPiloto'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-200 hover:bg-slate-800'
              }`}
            >
              <span className="flex items-center gap-2">
                <FileSpreadsheet className="w-4 h-4 shrink-0" />
                Lista Piloto
              </span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform ${
                  activeModule === 'listaPiloto' ? 'rotate-180' : ''
                }`}
              />
            </button>

            {activeModule === 'listaPiloto' && (
              <div className="p-1.5 space-y-0.5 bg-slate-900/60">
                <button
                  onClick={() => setSubTabListaPiloto('turmas')}
                  className={`w-full flex items-center justify-between px-2.5 py-2.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                    activeScreen === 'listaPiloto' && subTabListaPiloto === 'turmas'
                      ? 'bg-indigo-500/20 text-indigo-300 font-semibold border border-indigo-500/30'
                      : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <FolderOpen className="w-3.5 h-3.5 shrink-0" />
                    Turmas
                  </span>
                  {(listaPilotoHeaderState?.totalTurmasPiloto || 0) > 0 && (
                    <span className="px-1.5 py-0.5 text-xs rounded bg-indigo-500/30 text-indigo-200 font-bold">
                      {listaPilotoHeaderState?.totalTurmasPiloto}
                    </span>
                  )}
                </button>

                <button
                  onClick={() => setSubTabListaPiloto('procurarAluno')}
                  className={`w-full flex items-center gap-2 px-2.5 py-2.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                    activeScreen === 'listaPiloto' && subTabListaPiloto === 'procurarAluno'
                      ? 'bg-indigo-500/20 text-indigo-300 font-semibold border border-indigo-500/30'
                      : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <Search className="w-3.5 h-3.5 shrink-0" />
                  Procurar Aluno
                </button>

                <button
                  onClick={() => setSubTabListaPiloto('conferencia')}
                  className={`w-full flex items-center justify-between px-2.5 py-2.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                    activeScreen === 'listaPiloto' && subTabListaPiloto === 'conferencia'
                      ? 'bg-indigo-500/20 text-indigo-300 font-semibold border border-indigo-500/30'
                      : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <ClipboardCheck className="w-3.5 h-3.5 shrink-0" />
                    Conferência SED
                  </span>
                  {(listaPilotoHeaderState?.salasComMudancaCount || 0) > 0 && (
                    <span className="px-1.5 py-0.5 text-xs rounded-full bg-amber-400 text-slate-950 font-bold">
                      {listaPilotoHeaderState?.salasComMudancaCount}
                    </span>
                  )}
                </button>

                <button
                  onClick={() => setSubTabListaPiloto('quadroEscolar')}
                  className={`w-full flex items-center gap-2 px-2.5 py-2.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                    activeScreen === 'listaPiloto' && subTabListaPiloto === 'quadroEscolar'
                      ? 'bg-sky-500/20 text-sky-300 font-semibold border border-sky-500/30'
                      : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <Grid className="w-3.5 h-3.5 shrink-0" />
                  Quadro Escolar
                </button>

                {listaPilotoHeaderState?.pastaUrl && (
                  <div className="pt-1.5 mt-1.5 border-t border-slate-800">
                    <a
                      href={listaPilotoHeaderState.pastaUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center justify-between px-2.5 py-2 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-indigo-300 text-xs font-medium"
                    >
                      <span className="flex items-center gap-2 truncate">
                        <FolderOpen className="w-3.5 h-3.5 shrink-0" />
                        Pasta no Drive
                      </span>
                      <ExternalLink className="w-3 h-3 shrink-0" />
                    </a>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* MÓDULO 4: CHAMADA ESCOLAR */}
          <div
            className={`rounded-xl border transition overflow-hidden ${
              activeModule === 'chamada'
                ? 'bg-slate-800/80 border-sky-500/40'
                : 'bg-slate-900 border-slate-800 hover:border-slate-700'
            }`}
          >
            <button
              onClick={() => selecionarModuloPrincipal('chamada')}
              className={`w-full flex items-center justify-between px-3 py-2.5 text-xs font-bold transition cursor-pointer ${
                activeModule === 'chamada'
                  ? 'bg-sky-600 text-white'
                  : 'text-slate-200 hover:bg-slate-800'
              }`}
            >
              <span className="flex items-center gap-2">
                <UserCheck className="w-4 h-4 shrink-0" />
                Chamada Escolar
              </span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform ${
                  activeModule === 'chamada' ? 'rotate-180' : ''
                }`}
              />
            </button>

            {activeModule === 'chamada' && (
              <div className="p-1.5 space-y-0.5 bg-slate-900/60">
                <button
                  onClick={() => setSubTabChamada('turmas')}
                  className={`w-full flex items-center justify-between px-2.5 py-2.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                    activeScreen === 'chamada' &&
                    (subTabChamada === 'turmas' || subTabChamada === 'chamada')
                      ? 'bg-sky-500/20 text-sky-300 font-semibold border border-sky-500/30'
                      : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <ClipboardCheck className="w-3.5 h-3.5 shrink-0" />
                    Turmas
                  </span>
                  {(chamadaHeaderState?.totalTurmas || 0) > 0 && (
                    <span className="px-1.5 py-0.5 text-xs rounded bg-sky-500/30 text-sky-200 font-bold">
                      {chamadaHeaderState?.totalTurmas}
                    </span>
                  )}
                </button>

                <button
                  onClick={() => setSubTabChamada('mensal')}
                  className={`w-full flex items-center gap-2 px-2.5 py-2.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                    activeScreen === 'chamada' && subTabChamada === 'mensal'
                      ? 'bg-sky-500/20 text-sky-300 font-semibold border border-sky-500/30'
                      : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <Table2 className="w-3.5 h-3.5 shrink-0" />
                  Grade Mensal
                </button>

                <button
                  onClick={() => setSubTabChamada('atestados')}
                  className={`w-full flex items-center gap-2 px-2.5 py-2.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                    activeScreen === 'chamada' && subTabChamada === 'atestados'
                      ? 'bg-sky-500/20 text-sky-300 font-semibold border border-sky-500/30'
                      : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5 shrink-0" />
                  Atestados
                </button>

                <button
                  onClick={() => setSubTabChamada('meses')}
                  className={`w-full flex items-center gap-2 px-2.5 py-2.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                    activeScreen === 'chamada' && subTabChamada === 'meses'
                      ? 'bg-sky-500/20 text-sky-300 font-semibold border border-sky-500/30'
                      : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <CalendarRange className="w-3.5 h-3.5 shrink-0" />
                  Meses & Feriados
                </button>
              </div>
            )}
          </div>

          {/* CONFIGURAÇÕES UNIFICADAS (ÚNICA PARA TODO O SISTEMA) */}
          <div className="pt-2 border-t border-slate-800">
            <button
              onClick={() => selecionarModuloPrincipal('configuracoes')}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                activeModule === 'configuracoes'
                  ? 'bg-slate-700 text-white border border-slate-600'
                  : 'text-slate-300 hover:bg-slate-800 border border-transparent'
              }`}
            >
              <Settings className="w-4 h-4 shrink-0" />
              Configurações
            </button>
          </div>
        </nav>

        <div className="px-3.5 py-3 border-t border-slate-800 text-xs text-slate-300 flex items-center justify-between gap-2 shrink-0">
          <span className="truncate font-medium">{escolaAtivaAmigavel}</span>
          <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-200 font-semibold shrink-0">
            {anoReferencia}
          </span>
        </div>
      </aside>

      {/* MAIN AREA */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* HEADER COMPACTO E CONTEXTUAL (MOBILE + DESKTOP) */}
        <header className="min-h-14 py-2 bg-white/95 backdrop-blur-sm border-b border-slate-200 px-3 sm:px-5 lg:px-6 flex flex-wrap items-center justify-between gap-2 sticky top-0 z-20 no-print">
          <div className="flex items-center gap-2 flex-wrap min-w-0">
            {/* Botão Menu Gaveta (Mobile >= 44px) */}
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              className="lg:hidden min-w-[44px] min-h-[44px] rounded-xl bg-slate-900 hover:bg-slate-800 text-white flex items-center justify-center shrink-0 cursor-pointer"
              aria-label="Abrir menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            {/* Seletor Único de Escola (vale para todas as telas) */}
            <div className="relative">
              <button
                onClick={() => {
                  setMenuEscolasOpen(!menuEscolasOpen);
                  setMenuAnosOpen(false);
                  setMenuCiclosOpen(false);
                  setMenuAprovadasOpen(false);
                }}
                className="min-h-[40px] sm:min-h-[36px] flex items-center gap-1.5 px-2.5 sm:px-3 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-300 text-xs font-semibold text-slate-900 cursor-pointer"
                title="Alterar ou gerenciar unidade escolar ativa"
              >
                <School className="w-3.5 h-3.5 text-slate-700 shrink-0" />
                <span className="max-w-[125px] sm:max-w-[200px] truncate">
                  {escolaAtivaAmigavel}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              </button>

              {menuEscolasOpen && (
                <div className="absolute left-0 mt-2 w-72 max-w-[calc(100vw-1.5rem)] bg-white rounded-xl shadow-xl border border-slate-200 py-2 z-30">
                  <div className="px-3 py-1.5 text-xs font-bold text-slate-500 uppercase flex items-center justify-between">
                    <span>Escolas</span>
                    <span className="text-emerald-600">{escolasRegistradas.length}</span>
                  </div>
                  <div className="max-h-60 overflow-y-auto divide-y divide-slate-100">
                    {escolasRegistradas.map((esc) => (
                      <button
                        key={esc.id}
                        onClick={() => handleAlternarEscola(esc.id)}
                        className={`w-full text-left px-3 py-2.5 text-xs hover:bg-slate-50 flex items-center justify-between ${
                          esc.id === escolaAtiva?.id
                            ? 'bg-emerald-50/80 font-bold text-emerald-900'
                            : ''
                        }`}
                      >
                        <div className="truncate pr-2">
                          <div className="truncate">
                            {resolverNomeEscolaAmigavel(esc.nome, 'Unidade Escolar')}
                          </div>
                          <div className="text-xs text-slate-500">
                            Anos: {(esc.anosDisponiveis || [anoReferencia]).join(', ')}
                          </div>
                        </div>
                        {esc.id === escolaAtiva?.id && (
                          <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                        )}
                      </button>
                    ))}
                  </div>
                  <div className="border-t border-slate-100 mt-1 pt-1.5 px-2">
                    <button
                      onClick={() => {
                        setMenuEscolasOpen(false);
                        selecionarModuloPrincipal('configuracoes');
                      }}
                      className="w-full min-h-[38px] px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-800 flex items-center justify-center gap-1.5"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Gerenciar Escolas
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Seletor Único de Ano Letivo (vale para todas as telas, inclusive Declarações e Chamada) */}
            <div className="relative">
              <button
                onClick={() => {
                  setMenuAnosOpen(!menuAnosOpen);
                  setMenuEscolasOpen(false);
                  setMenuCiclosOpen(false);
                  setMenuAprovadasOpen(false);
                }}
                className="min-h-[40px] sm:min-h-[36px] flex items-center gap-1.5 px-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-xs font-semibold text-emerald-900 cursor-pointer"
                title="Ano letivo ativo em todo o sistema"
              >
                <Calendar className="w-3.5 h-3.5 text-emerald-700" />
                <span>{anoReferencia}</span>
                <ChevronDown className="w-3.5 h-3.5 text-emerald-700" />
              </button>

              {menuAnosOpen && (
                <div className="absolute left-0 mt-2 w-56 bg-white rounded-xl shadow-xl border border-slate-200 py-2 z-30">
                  <div className="px-3 py-1.5 text-xs font-bold text-slate-500 uppercase">
                    Ano Letivo
                  </div>
                  {anosDisponiveis.map((ano) => (
                    <button
                      key={ano}
                      onClick={() => handleAlternarAnoLetivo(ano)}
                      className={`w-full text-left px-3 py-2.5 text-xs hover:bg-slate-50 flex items-center justify-between ${
                        Number(ano) === Number(anoReferencia)
                          ? 'bg-emerald-50 font-bold text-emerald-900'
                          : ''
                      }`}
                    >
                      <span>{ano}</span>
                      {Number(ano) === Number(anoReferencia) && (
                        <Check className="w-4 h-4 text-emerald-600" />
                      )}
                    </button>
                  ))}
                  <div className="border-t border-slate-100 mt-1 pt-1.5 px-2 space-y-1">
                    <button
                      onClick={() => handleAlternarAnoLetivo(anoReferencia + 1)}
                      className="w-full min-h-[38px] px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Abrir {anoReferencia + 1}
                    </button>
                    <button
                      onClick={() => {
                        setMenuAnosOpen(false);
                        selecionarModuloPrincipal('configuracoes');
                      }}
                      className="w-full min-h-[38px] px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 flex items-center justify-center gap-1.5"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Gerenciar Anos
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* CONTROLES CONTEXTUAIS: BOLSA FAMÍLIA */}
            {activeModule === 'bolsaFamilia' && (
              <>
                <div className="relative">
                  <button
                    onClick={() => {
                      setMenuCiclosOpen(!menuCiclosOpen);
                      setMenuEscolasOpen(false);
                      setMenuAnosOpen(false);
                      setMenuAprovadasOpen(false);
                    }}
                    className="min-h-[40px] sm:min-h-[36px] flex items-center gap-1.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-800 cursor-pointer"
                  >
                    <span>
                      Ciclo:{' '}
                      {dadosCiclo?.cicloBolsaAtual?.rotulo ||
                        abaCicloSelecionada ||
                        'Nenhum ciclo'}
                    </span>
                    <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
                  </button>

                  {menuCiclosOpen && (
                    <div className="absolute left-0 mt-2 w-68 max-w-[calc(100vw-1.5rem)] bg-white rounded-xl shadow-xl border border-slate-200 py-2 z-30">
                      <div className="px-3 py-1.5 text-[11px] font-bold text-slate-400 uppercase">
                        Ciclos ({anoReferencia})
                      </div>
                      {ciclosRegistrados.length === 0 ? (
                        <div className="px-3 py-2 text-xs text-slate-500">
                          Nenhum ciclo processado.
                        </div>
                      ) : (
                        ciclosRegistrados.map((c: any) => (
                          <button
                            key={c.nomeAba}
                            onClick={() => {
                              setAbaCicloSelecionada(c.nomeAba);
                              setMenuCiclosOpen(false);
                              recarregarDadosCiclo(c.nomeAba, true);
                              setActiveScreen('conferencia');
                            }}
                            className={`w-full text-left px-3 py-2 text-xs hover:bg-slate-50 flex items-center justify-between ${
                              c.nomeAba === abaCicloSelecionada
                                ? 'bg-emerald-50 font-semibold text-emerald-800'
                                : ''
                            }`}
                          >
                            <div>
                              <div className="font-semibold">{c.nomeAba}</div>
                              <div className="text-[11px] text-slate-500">
                                {c.cicloBolsa?.rotulo || ''} • {c.totalRegistros || 0} alunos
                              </div>
                            </div>
                            {c.nomeAba === abaCicloSelecionada && (
                              <Check className="w-4 h-4 text-emerald-600" />
                            )}
                          </button>
                        ))
                      )}
                    </div>
                  )}
                </div>
              </>
            )}

            {/* CONTROLES CONTEXTUAIS: DECLARAÇÕES */}
            {activeModule === 'declaracoes' && (
              <div className="hidden sm:flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-700">
                  {activeScreen === 'declaracaoMatricula' && 'Declaração de Matrícula'}
                  {activeScreen === 'declaracaoTransferencia' && 'Solicitação de Transferência'}
                  {activeScreen === 'declaracaoConclusao' && 'Declaração de Conclusão'}
                  {activeScreen === 'declaracaoConvocacao' && 'Convocação de Responsável'}
                  {activeScreen === 'declaracao' && 'Declaração com Faltas (CRAS)'}
                </span>
                {turmasConhecidas.length > 0 && (
                  <span className="hidden md:inline-flex px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[11px] font-medium">
                    {turmasConhecidas.length} turmas
                  </span>
                )}
              </div>
            )}

            {/* CONTROLES CONTEXTUAIS: LISTA PILOTO */}
            {activeModule === 'listaPiloto' && (
              <div className="hidden sm:flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-700">
                  {subTabListaPiloto === 'conferencia' && 'Conferência SED'}
                  {subTabListaPiloto === 'procurarAluno' && 'Procurar Aluno'}
                  {subTabListaPiloto === 'turmas' && 'Turmas e Planilhas'}
                  {subTabListaPiloto === 'quadroEscolar' && 'Quadro Escolar'}
                  {subTabListaPiloto === 'config' && 'Configurações'}
                </span>
                {listaPilotoHeaderState && listaPilotoHeaderState.totalTurmasPiloto > 0 && (
                  <span className="hidden md:inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-semibold">
                    <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                    {listaPilotoHeaderState.totalTurmasPiloto} turmas ({listaPilotoHeaderState.totalAlunosPiloto} alunos)
                  </span>
                )}
              </div>
            )}

            {/* CONTROLES CONTEXTUAIS: CHAMADA ESCOLAR */}
            {activeModule === 'chamada' && (
              <div className="hidden sm:flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-700">
                  {subTabChamada === 'turmas' && 'Chamada — Turmas'}
                  {subTabChamada === 'chamada' && 'Chamada do Dia'}
                  {subTabChamada === 'mensal' && 'Grade Mensal'}
                  {subTabChamada === 'atestados' && 'Atestados Médicos'}
                  {subTabChamada === 'meses' && 'Meses & Dias Sem Aula'}
                  {subTabChamada === 'config' && 'Configurações da Chamada'}
                </span>
                {chamadaHeaderState && chamadaHeaderState.totalTurmas > 0 && (
                  <span className="hidden md:inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-sky-50 border border-sky-200 text-sky-800 text-[11px] font-semibold">
                    <CheckCircle2 className="w-3 h-3 text-sky-600" />
                    {chamadaHeaderState.totalTurmas} turmas
                  </span>
                )}
              </div>
            )}

            {/* CONTROLES CONTEXTUAIS: CONFIGURAÇÕES UNIFICADAS */}
            {activeModule === 'configuracoes' && (
              <span className="hidden sm:inline text-xs font-semibold text-slate-700">
                Configurações Gerais
              </span>
            )}
          </div>

          {/* AÇÕES À DIREITA DO HEADER */}
          <div className="flex items-center gap-2">
            {activeModule === 'bolsaFamilia' && (
              <>
                <div className="relative">
                  <button
                    onClick={() => {
                      setMenuAprovadasOpen(!menuAprovadasOpen);
                      setMenuCiclosOpen(false);
                      setMenuEscolasOpen(false);
                      setMenuAnosOpen(false);
                    }}
                    className="h-8 flex items-center gap-1.5 px-3 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                    Aprovadas ({listasAprovadas.length})
                    <ChevronDown className="w-3.5 h-3.5" />
                  </button>

                  {menuAprovadasOpen && (
                    <div className="absolute right-0 mt-2 w-72 max-w-[calc(100vw-1.5rem)] bg-white rounded-xl shadow-xl border border-slate-200 py-2 z-30 max-h-80 overflow-y-auto">
                      <div className="px-3 py-1.5 text-[11px] font-bold text-slate-400 uppercase">
                        Listas Aprovadas ({anoReferencia})
                      </div>
                      {listasAprovadas.length === 0 ? (
                        <div className="px-3 py-2 text-xs text-slate-500">
                          Nenhuma lista aprovada.
                        </div>
                      ) : (
                        listasAprovadas.map((item: any, i: number) => (
                          <a
                            key={i}
                            href={item.URL || '#'}
                            target="_blank"
                            rel="noreferrer"
                            className="block px-3 py-2 hover:bg-slate-50 text-xs border-b border-slate-100 last:border-0"
                          >
                            <div className="font-semibold text-slate-800 flex items-center justify-between">
                              <span>{item['Ciclo Bolsa'] || item['Nome arquivo']}</span>
                              <ExternalLink className="w-3 h-3 text-slate-400" />
                            </div>
                            <div className="text-slate-500 mt-0.5">
                              {item['Data aprovacao']} • {item['Total registros']} alunos
                            </div>
                          </a>
                        ))
                      )}
                    </div>
                  )}
                </div>

                <button
                  onClick={() => recarregarDadosCiclo(undefined, false)}
                  disabled={!!busyMessage}
                  className="h-8 flex items-center gap-1.5 px-2.5 sm:px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${busyMessage ? 'animate-spin' : ''}`} />
                  <span className="hidden sm:inline">Atualizar</span>
                </button>
              </>
            )}

            {activeModule === 'listaPiloto' && listaPilotoHeaderState?.onSincronizarDrive && (
              <button
                onClick={() => listaPilotoHeaderState.onSincronizarDrive()}
                disabled={listaPilotoHeaderState.carregandoPiloto}
                className="h-8 inline-flex items-center gap-1.5 px-2.5 sm:px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${
                    listaPilotoHeaderState.carregandoPiloto ? 'animate-spin' : ''
                  }`}
                />
                <span className="hidden sm:inline">Sincronizar Drive</span>
              </button>
            )}

            {activeModule === 'chamada' && chamadaHeaderState?.onSyncPilot && (
              <button
                onClick={() => chamadaHeaderState.onSyncPilot()}
                disabled={chamadaHeaderState.syncingPilot}
                className="h-8 inline-flex items-center gap-1.5 px-2.5 sm:px-3 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${
                    chamadaHeaderState.syncingPilot ? 'animate-spin' : ''
                  }`}
                />
                <span className="hidden sm:inline">Sincronizar Turmas</span>
              </button>
            )}
          </div>
        </header>

        {/* BARRA HORIZONTAL DE SUB-ABAS NO MOBILE (1 TOQUE — ALVOS >= 44px) */}
        {mobileSubTabs.length > 0 && (
          <div className="lg:hidden bg-white border-b border-slate-200 px-3 py-2 overflow-x-auto no-scrollbar no-print">
            <div className="flex items-center gap-2 w-max">
              {mobileSubTabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={tab.onClick}
                  className={`min-h-[44px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition cursor-pointer ${
                    tab.active
                      ? `${tab.accent} shadow-xs`
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  <span>{tab.label}</span>
                  {tab.badge && tab.badge > 0 ? (
                    <span className="px-1.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-xs font-extrabold leading-none">
                      {tab.badge}
                    </span>
                  ) : null}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* BARRAS DE FEEDBACK (erros e confirmações; carregamento usa GlobalLoadingOverlay) */}
        {(errorMessage || successBanner) && (
          <div className="px-3 sm:px-5 lg:px-6 pt-3 sm:pt-4 space-y-2.5 no-print">
            {errorMessage && (
              <div className="flex items-start justify-between gap-3 px-4 py-2.5 rounded-xl bg-red-50 border border-red-200 text-red-900 text-xs">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  <span className="whitespace-pre-line">{errorMessage}</span>
                </div>
                <button
                  onClick={() => setErrorMessage('')}
                  className="text-xs font-semibold text-red-700 hover:underline shrink-0"
                >
                  Fechar
                </button>
              </div>
            )}

            {successBanner && (
              <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs">
                <div className="flex items-center gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{successBanner}</span>
                </div>
                <button
                  onClick={() => setSuccessBanner('')}
                  className="text-xs font-semibold text-emerald-700 hover:underline shrink-0"
                >
                  OK
                </button>
              </div>
            )}
          </div>
        )}

        {/* CONTEUDO DAS PAGINAS */}
        <main
          className={`p-3 sm:p-5 lg:p-6 flex-1 space-y-4 sm:space-y-5 min-w-0 ${
            isChamadaDetailMobile ? 'pb-28 lg:pb-24' : 'pb-24 lg:pb-6'
          }`}
        >
          {/* ================================================================
              TELA 1: PAINEL GERAL
          ================================================================ */}
          {activeScreen === 'painel' &&
            (carregandoBolsaInicial ? (
              <ScreenSkeleton
                titulo={`Carregando Bolsa Família (${anoReferencia})...`}
                subtitulo={`Consultando ciclos e diários de ${escolaAtivaAmigavel}`}
                cards={4}
              />
            ) : (
            <div className="space-y-5">
              <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    Painel do Bolsa Família
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {escolaAtivaAmigavel} • Ano letivo {anoReferencia}. Conecte os diários, processe o PDF do bimestre e confira as pendências.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2 shrink-0">
                  <button
                    onClick={() => setActiveScreen('diarios')}
                    className="min-h-[40px] px-3.5 rounded-xl border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    Diários
                  </button>
                  <button
                    onClick={() => setActiveScreen('declaracao')}
                    className="min-h-[40px] px-3.5 rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    Declaração (CRAS)
                  </button>
                  <button
                    onClick={() => setActiveScreen('processamento')}
                    className="min-h-[40px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs cursor-pointer"
                  >
                    Nova Conferência
                  </button>
                </div>
              </div>

              {/* Aviso claro quando o ano letivo selecionado ainda não possui dados processados */}
              {ciclosRegistrados.length === 0 && totalAlunosCiclo === 0 && (
                <div className="bg-amber-50/90 rounded-2xl border border-amber-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="text-sm font-bold text-amber-950">
                      Nenhum ciclo do Bolsa Família encontrado em {anoReferencia}
                    </div>
                    <p className="text-xs text-amber-900 leading-relaxed">
                      Para começar em <strong>{anoReferencia}</strong> ({escolaAtivaAmigavel}), confira primeiro a pasta de <strong>Diários</strong> e depois clique em <strong>Nova Conferência</strong> para importar o PDF do bimestre.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setActiveScreen('diarios')}
                      className="min-h-[40px] px-3.5 rounded-xl bg-white border border-amber-300 hover:bg-amber-100 text-amber-950 text-xs font-bold cursor-pointer"
                    >
                      1. Conferir Diários
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveScreen('processamento')}
                      className="min-h-[40px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                    >
                      2. Nova Conferência
                    </button>
                  </div>
                </div>
              )}

              {/* Cards de Metricas */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-4">
                <div className="bg-white p-3.5 sm:p-5 rounded-2xl border border-slate-200">
                  <span className="text-xs font-medium text-slate-500">Ciclo Ativo</span>
                  <div className="text-lg sm:text-xl font-bold mt-1 truncate">
                    {dadosCiclo?.cicloBolsaAtual?.rotulo || abaCicloSelecionada || 'Nenhum'}
                  </div>
                  <span className="text-xs text-slate-500 line-clamp-1">
                    {ciclosRegistrados.length > 0
                      ? `${ciclosRegistrados.length} ${ciclosRegistrados.length === 1 ? 'ciclo salvo' : 'ciclos salvos'}`
                      : `Sem ciclos em ${anoReferencia}`}
                  </span>
                </div>

                <div className="bg-white p-3.5 sm:p-5 rounded-2xl border border-slate-200">
                  <span className="text-xs font-medium text-slate-500">Total de Alunos</span>
                  <div className="text-lg sm:text-2xl font-bold mt-1">{resumo.total || 0}</div>
                  <span className="text-xs text-emerald-700 font-medium">
                    {resumo.encontrados || 0} conferidos OK
                  </span>
                </div>

                <div
                  onClick={() => {
                    setActiveTabCiclo('abaixoLimite');
                    setActiveScreen('conferencia');
                  }}
                  className="bg-white p-3.5 sm:p-5 rounded-2xl border border-rose-200 cursor-pointer hover:bg-rose-50/40 transition"
                >
                  <span className="text-xs font-semibold text-rose-700">
                    Abaixo do Limite
                  </span>
                  <div className="text-lg sm:text-2xl font-bold text-rose-700 mt-1">
                    {resumo.abaixoLimite || 0}
                  </div>
                  <span className="text-xs text-rose-600">Toque para conferir</span>
                </div>

                <div
                  onClick={() => {
                    setFiltroPendenciaTipo('TODAS');
                    setActiveTabCiclo('pendencias');
                    setActiveScreen('conferencia');
                  }}
                  className="bg-white p-3.5 sm:p-5 rounded-2xl border border-amber-200 cursor-pointer hover:bg-amber-50/40 transition"
                >
                  <span className="text-xs font-semibold text-amber-800">
                    Pendências
                  </span>
                  <div className="text-lg sm:text-2xl font-bold text-amber-700 mt-1">
                    {totalPendencias}
                  </div>
                  <span className="text-xs text-amber-700">
                    {totalNaoEncontrados} não enc. • {totalRevisar} rev.
                  </span>
                </div>

                <div
                  onClick={() => {
                    setActiveTabCiclo('movimentacoes');
                    setActiveScreen('conferencia');
                  }}
                  className="col-span-2 sm:col-span-1 bg-white p-3.5 sm:p-5 rounded-2xl border border-indigo-200 cursor-pointer hover:bg-indigo-50/40 transition"
                >
                  <span className="text-xs font-semibold text-indigo-700">
                    Movimentação / Transferidos
                  </span>
                  <div className="text-lg sm:text-2xl font-bold text-indigo-700 mt-1">
                    {resumo.movimentacoes ||
                      dadosCiclo?.visoes?.movimentacoes?.rows?.length ||
                      0}
                  </div>
                  <span className="text-xs text-indigo-600">
                    Toque para visualizar
                  </span>
                </div>
              </div>

              {/* Ciclos Salvos + Estado da Pasta de Diarios */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
                <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                    <h3 className="font-bold text-sm sm:text-base">
                      Ciclos em {anoReferencia} ({escolaAtivaAmigavel})
                    </h3>
                    <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-800 shrink-0">
                      Ano Letivo {anoReferencia}
                    </span>
                  </div>
                  {ciclosRegistrados.length === 0 ? (
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-xs text-slate-600 space-y-2">
                      <p className="font-semibold text-slate-800">
                        Nenhum bimestre processado ainda em {anoReferencia}.
                      </p>
                      <p>
                        Use <strong>Nova Conferência</strong> para importar a lista oficial do Bolsa Família e iniciar a conferência deste ano.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {ciclosRegistrados.map((c: any) => (
                        <div
                          key={c.nomeAba}
                          onClick={() => {
                            setAbaCicloSelecionada(c.nomeAba);
                            recarregarDadosCiclo(c.nomeAba, true);
                            setActiveScreen('conferencia');
                          }}
                          className="p-3.5 rounded-xl border border-slate-200 hover:border-emerald-500 cursor-pointer flex items-center justify-between transition"
                        >
                          <div>
                            <div className="font-bold text-sm text-slate-900">
                              {c.cicloBolsa?.rotulo || c.nomeAba}
                            </div>
                            <div className="text-xs text-slate-500">
                              Atualizado em {c.atualizadoEm || '—'}
                            </div>
                          </div>
                          <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-xs font-semibold">
                            {c.totalRegistros || 0} alunos
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-bold text-sm text-slate-900">Situação dos Diários</h3>
                    <button
                      onClick={() => handleAtualizarIndiceLotes(false)}
                      disabled={!!busyMessage}
                      className="min-h-[36px] px-3 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 disabled:bg-slate-100 disabled:text-slate-400 cursor-pointer"
                      title="Atualizar índice de alunos dos diários"
                    >
                      <Zap className="w-3.5 h-3.5 text-amber-600" />
                      Atualizar Índice
                    </button>
                  </div>
                  <div className="p-3.5 sm:p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5 text-xs">
                    <div className="flex flex-col sm:flex-row sm:justify-between gap-0.5 sm:gap-2">
                      <span className="text-slate-500">Escola / Ano Ativo:</span>
                      <span className="font-bold text-slate-900">
                        {escolaAtivaAmigavel} • {anoReferencia}
                      </span>
                    </div>
                    <div className="flex flex-col sm:flex-row sm:justify-between gap-0.5 sm:gap-2">
                      <span className="text-slate-500 shrink-0">Pasta de Diários:</span>
                      <span className="font-semibold text-slate-800 sm:text-right">
                        {painelOp?.pastaDiariosId || pastaDiariosInput
                          ? 'Conectada ao Google Drive'
                          : 'Ainda não vinculada (configure em Diários)'}
                      </span>
                    </div>
                    <div className="flex flex-col sm:flex-row sm:justify-between gap-0.5 sm:gap-2">
                      <span className="text-slate-500">Diários Escaneados:</span>
                      <span className="font-semibold">
                        {diariosRows.length} arquivo(s) (
                        {
                          diariosRows.filter((r) => classificarEtapaDiarioCliente(r) === 'INFANTIL')
                            .length
                        }{' '}
                        Infantil •{' '}
                        {
                          diariosRows.filter(
                            (r) => classificarEtapaDiarioCliente(r) === 'FUNDAMENTAL'
                          ).length
                        }{' '}
                        Fundamental)
                      </span>
                    </div>
                    <div className="flex flex-col sm:flex-row sm:justify-between gap-0.5 sm:gap-2">
                      <span className="text-slate-500">Alunos Indexados:</span>
                      <span className="font-semibold text-emerald-700">
                        {painelOp?.totalRegistrosIndiceAlunosDiarios ??
                          painelOp?.totalLinhasIndice ??
                          0}{' '}
                        registro(s)
                      </span>
                    </div>
                    <div className="flex flex-col sm:flex-row sm:justify-between gap-0.5 sm:gap-2">
                      <span className="text-slate-500">Pasta do Ano ({anoReferencia}):</span>
                      <a
                        href={infoAnoAtivo?.pastaAnoUrl || PASTA_SAIDA_UNICA_URL}
                        target="_blank"
                        rel="noreferrer"
                        className="text-emerald-700 font-semibold hover:underline inline-flex items-center gap-1"
                      >
                        Abrir Pasta no Drive <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  </div>
                </div>
              </div>
            </div>
            ))}

          {/* ================================================================
              TELA 2: DIARIOS DA ESCOLA (Prompt 3)
          ================================================================ */}
          {activeScreen === 'diarios' && (
            <div className="space-y-6">
              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                <div>
                  <h2 className="text-base font-bold text-slate-900">Pasta de Diários (Drive)</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Cole o link ou ID da pasta dos diários para escanear as turmas.
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    type="text"
                    value={pastaDiariosInput}
                    onChange={(e) => setPastaDiariosInput(e.target.value)}
                    placeholder="Link ou ID da pasta no Google Drive"
                    className="flex-1 h-9 px-3.5 rounded-lg border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                  <button
                    onClick={handleEscanearPastaDiarios}
                    disabled={!!busyMessage}
                    className="h-9 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-50 cursor-pointer"
                  >
                    <FolderSearch className="w-3.5 h-3.5" />
                    Salvar e Escanear
                  </button>
                </div>

                {pastaDiariosInput && (
                  <div className="text-xs text-slate-500 flex flex-wrap items-center gap-1.5">
                    <span>ID extraído:</span>
                    <code className="px-2 py-0.5 rounded bg-slate-100 font-mono text-slate-800 break-all">
                      {extrairIdPastaDrive(pastaDiariosInput)}
                    </code>
                  </div>
                )}

                <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() => handleAtualizarIndiceLotes(false)}
                      disabled={!!busyMessage}
                      className="h-8 px-3 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                    >
                      <Zap className="w-3.5 h-3.5" />
                      Atualizar Índice
                    </button>
                    <button
                      onClick={() => handleAtualizarIndiceLotes(true)}
                      disabled={!!busyMessage}
                      className="h-8 px-3 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-amber-700 disabled:opacity-50 cursor-pointer"
                    >
                      Recriar Índice
                    </button>
                  </div>

                  <a
                    href={infoAnoAtivo?.pastaAnoUrl || PASTA_SAIDA_UNICA_URL}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs font-semibold text-emerald-700 hover:underline inline-flex items-center gap-1.5"
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                    Pasta de saída ({anoReferencia})
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>

              {/* Agrupamento por Etapa (Educacao Infantil 60% vs Ensino Fundamental 75%) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="bg-white rounded-2xl border border-slate-200 p-5">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="font-bold text-sm text-purple-900">
                      Educação Infantil / Jardim (Limite Mínimo: 60%)
                    </h3>
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-purple-100 text-purple-800">
                      {
                        diariosRows.filter((r) => classificarEtapaDiarioCliente(r) === 'INFANTIL')
                          .length
                      }{' '}
                      diário(s)
                    </span>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 text-xs">
                    {diariosRows
                      .filter((r) => classificarEtapaDiarioCliente(r) === 'INFANTIL')
                      .map((r, i) => (
                        <div key={i} className="py-2 flex items-center justify-between gap-2">
                          <div>
                            <div className="font-semibold text-slate-800">{r.Nome}</div>
                            <div className="text-slate-400">{r.Caminho}</div>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded font-semibold ${
                              r.Status === 'PROCESSADO'
                                ? 'bg-emerald-100 text-emerald-800'
                                : r.Status === 'ERRO'
                                ? 'bg-red-100 text-red-800'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {r.Status}
                          </span>
                        </div>
                      ))}
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200 p-5">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="font-bold text-sm text-blue-900">
                      Ensino Fundamental 1º ao 5º Ano (Limite Mínimo: 75%)
                    </h3>
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-100 text-blue-800">
                      {
                        diariosRows.filter(
                          (r) => classificarEtapaDiarioCliente(r) === 'FUNDAMENTAL'
                        ).length
                      }{' '}
                      diário(s)
                    </span>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 text-xs">
                    {diariosRows
                      .filter((r) => classificarEtapaDiarioCliente(r) === 'FUNDAMENTAL')
                      .map((r, i) => (
                        <div key={i} className="py-2 flex items-center justify-between gap-2">
                          <div>
                            <div className="font-semibold text-slate-800">{r.Nome}</div>
                            <div className="text-slate-400">{r.Caminho}</div>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded font-semibold ${
                              r.Status === 'PROCESSADO'
                                ? 'bg-emerald-100 text-emerald-800'
                                : r.Status === 'ERRO'
                                ? 'bg-red-100 text-red-800'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {r.Status}
                          </span>
                        </div>
                      ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ================================================================
              TELA 3: NOVA CONFERENCIA PDF (Prompt 4)
          ================================================================ */}
          {activeScreen === 'processamento' && (
            <div className="space-y-6">
              <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-6">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">Nova Conferência (PDF)</h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Escolha o bimestre, confirme os diários e selecione o PDF do Bolsa Família.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleAtualizarIndiceLotes(false)}
                    disabled={!!busyMessage}
                    className="h-8 px-3 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 disabled:opacity-50 cursor-pointer"
                  >
                    <Zap className="w-3.5 h-3.5 text-amber-600" />
                    Atualizar Índice (
                    {painelOp?.totalRegistrosIndiceAlunosDiarios ??
                      painelOp?.totalLinhasIndice ??
                      0}
                    )
                  </button>
                </div>

                {/* Passo 1: Ciclo e Pasta */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Período / Ciclo do Bolsa Família
                    </label>
                    <select
                      value={periodoId}
                      onChange={(e) => setPeriodoId(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
                    >
                      {(
                        config?.periodosBolsaFamilia || [
                          { id: 'FEV_MAR', nome: 'Fevereiro a março' },
                          { id: 'ABR_MAI', nome: 'Abril a maio' },
                          { id: 'JUN_JUL', nome: 'Junho a julho' },
                          { id: 'AGO_SET', nome: 'Agosto a setembro' },
                          { id: 'OUT_NOV', nome: 'Outubro a novembro' }
                        ]
                      ).map((p: any) => (
                        <option key={p.id} value={p.id}>
                          {p.nome}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Ano de Referência
                    </label>
                    <input
                      type="number"
                      value={anoReferencia}
                      onChange={(e) => setAnoReferencia(Number(e.target.value))}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Link ou ID da Pasta dos Diários
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={pastaDiariosInput}
                        onChange={(e) => setPastaDiariosInput(e.target.value)}
                        placeholder="Cole o link da pasta do Google Drive"
                        className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                      />
                      <button
                        type="button"
                        onClick={handleEscanearPastaDiarios}
                        className="px-3 py-2 rounded-xl border border-slate-300 hover:bg-slate-50 text-xs font-semibold shrink-0"
                      >
                        Escanear
                      </button>
                    </div>
                  </div>
                </div>

                {/* Passo 2: Upload do PDF + Fallback Manual */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
                  <div className="border-2 border-dashed border-slate-300 rounded-2xl p-5 flex flex-col justify-center items-center text-center bg-slate-50/60">
                    <FileUp className="w-8 h-8 text-emerald-600 mb-2" />
                    <label className="text-sm font-bold text-slate-800 cursor-pointer hover:text-emerald-700">
                      Selecionar arquivo PDF do Bolsa Família
                      <input
                        type="file"
                        accept="application/pdf"
                        onChange={handleSelecionarPdf}
                        className="hidden"
                      />
                    </label>
                    <p className="text-xs text-slate-500 mt-1">
                      {pdfFile
                        ? `Arquivo selecionado: ${pdfFile.name}`
                        : 'O PDF é pré-analisado instantaneamente no navegador'}
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Fallback: Colar nomes ou texto manualmente (opcional)
                    </label>
                    <textarea
                      rows={4}
                      value={textoManual}
                      onChange={(e) => handleTextoManualChange(e.target.value)}
                      placeholder="Cole aqui o texto do formulário ou uma lista de nomes caso não tenha o PDF..."
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-xs"
                    />
                  </div>
                </div>

                {/* Pre-visualizacao Instantanea dos Alunos Extraidos */}
                {alunosPreview.length > 0 && (
                  <div className="border border-emerald-200 rounded-2xl overflow-hidden">
                    <div className="bg-emerald-50 px-4 py-2.5 flex items-center justify-between">
                      <span className="text-xs font-bold text-emerald-900">
                        Pré-visualização Instantânea: {alunosPreview.length} aluno(s) identificado(s)
                      </span>
                      <button
                        type="button"
                        onClick={() => setAlunosPreview([])}
                        className="text-xs text-emerald-700 hover:underline"
                      >
                        Limpar prévia
                      </button>
                    </div>
                    <div className="max-h-56 overflow-y-auto overflow-x-auto">
                      <table className="w-full text-xs">
                        <thead className="bg-slate-50 text-slate-600 sticky top-0">
                          <tr>
                            <th className="text-left px-3 py-2">#</th>
                            <th className="text-left px-3 py-2">Nome no Bolsa Família</th>
                            <th className="text-left px-3 py-2">NIS</th>
                            <th className="text-left px-3 py-2">Dt. Nasc.</th>
                            <th className="text-left px-3 py-2">Responsável Familiar</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {alunosPreview.map((a, idx) => (
                            <tr key={idx} className="hover:bg-slate-50">
                              <td className="px-3 py-1.5 text-slate-400">{idx + 1}</td>
                              <td className="px-3 py-1.5 font-semibold">{a.nome}</td>
                              <td className="px-3 py-1.5 font-mono">{a.nis || '-'}</td>
                              <td className="px-3 py-1.5">{a.dataNascimento || '-'}</td>
                              <td className="px-3 py-1.5 text-slate-600">
                                {a.responsavelFamiliar || '-'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                <div className="flex justify-end pt-2">
                  <button
                    onClick={handleIniciarConferencia}
                    disabled={!!busyMessage}
                    className="w-full sm:w-auto h-10 sm:h-9 px-5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs shadow-xs disabled:opacity-50 cursor-pointer"
                  >
                    Iniciar Conferência
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ================================================================
              TELA 4: MESA DE CONFERENCIA DO CICLO (REORGANIZADA — 5 ABAS)
          ================================================================ */}
          {activeScreen === 'conferencia' && (
            <ConferenciaBolsaView
              abaCicloSelecionada={abaCicloSelecionada}
              mesesCiclo={mesesCiclo}
              busyMessage={busyMessage}
              activeTabCiclo={activeTabCiclo}
              onChangeTabCiclo={(tab) => {
                setActiveTabCiclo(tab);
                setFiltroBuscaTabela('');
                setEditandoLinhaKey('');
                setRelocandoAlunoMov(false);
                if (tab === 'baseHistorico') carregarVinculos();
              }}
              totalAlunosCiclo={totalAlunosCiclo}
              totalResolvidosCiclo={totalResolvidosCiclo}
              percProgressoCiclo={percProgressoCiclo}
              totalPendencias={totalPendencias}
              totalNaoEncontrados={totalNaoEncontrados}
              totalRevisar={totalRevisar}
              totalAbaixoLimite={totalAbaixoLimite}
              totalAbaixoLancados={totalAbaixoLancados}
              totalMovimentacoes={totalMovimentacoes}
              totalMovLancados={totalMovLancados}
              filtroBuscaTabela={filtroBuscaTabela}
              setFiltroBuscaTabela={setFiltroBuscaTabela}
              filtroPendenciaTipo={filtroPendenciaTipo}
              setFiltroPendenciaTipo={setFiltroPendenciaTipo}
              filtroAbaixoLimite={filtroAbaixoLimite}
              setFiltroAbaixoLimite={setFiltroAbaixoLimite}
              filtroMovimentacao={filtroMovimentacao}
              setFiltroMovimentacao={setFiltroMovimentacao}
              filtroTodosStatus={filtroTodosStatus}
              setFiltroTodosStatus={setFiltroTodosStatus}
              subTabBaseHistorico={subTabBaseHistorico}
              setSubTabBaseHistorico={setSubTabBaseHistorico}
              linhasPendenciasFiltradas={linhasPendenciasFiltradas}
              linhasAbaixoLimiteFiltradas={linhasAbaixoLimiteFiltradas}
              mapaAtestadosAbaixoLimite={mapaAtestadosAbaixoLimite}
              linhasMovimentacoesFiltradas={linhasMovimentacoesFiltradas}
              linhasTodosFiltradas={linhasTodosFiltradas}
              vinculos={vinculos}
              vinculosFiltrados={vinculosFiltrados}
              historicoRows={dadosCiclo?.visoes?.historico?.rows || []}
              listasAprovadas={listasAprovadas}
              turmasConhecidas={turmasConhecidas}
              alunoRevisaoSel={alunoRevisaoSel}
              relocandoAlunoMov={relocandoAlunoMov}
              onCancelarRelocacao={() => {
                setRelocandoAlunoMov(false);
                setAlunoRevisaoSel(null);
                setActiveTabCiclo('movimentacoes');
              }}
              modoResolucaoPendencia={modoResolucaoPendencia}
              setModoResolucaoPendencia={setModoResolucaoPendencia}
              selecionarAlunoParaRevisao={selecionarAlunoParaRevisao}
              buscaRevNome={buscaRevNome}
              setBuscaRevNome={setBuscaRevNome}
              buscaRevTurma={buscaRevTurma}
              setBuscaRevTurma={setBuscaRevTurma}
              buscaRevChamada={buscaRevChamada}
              setBuscaRevChamada={setBuscaRevChamada}
              buscaRevObs={buscaRevObs}
              setBuscaRevObs={setBuscaRevObs}
              buscaRevExecutada={buscaRevExecutada}
              buscandoRevisao={buscandoRevisao}
              candidatosRevisao={candidatosRevisao}
              candidatoSelIndex={candidatoSelIndex}
              setCandidatoSelIndex={setCandidatoSelIndex}
              onBuscarCandidatosRevisao={handleBuscarCandidatosRevisao}
              onConfirmarRevisao={handleConfirmarRevisao}
              formAjustePendencia={formAjustePendencia}
              setFormAjustePendencia={setFormAjustePendencia}
              onSalvarAjusteManualPendencia={handleSalvarAjusteManualPendencia}
              editandoLinhaKey={editandoLinhaKey}
              setEditandoLinhaKey={setEditandoLinhaKey}
              formAjuste={formAjuste}
              setFormAjuste={setFormAjuste}
              iniciarEdicaoAbaixoLimite={iniciarEdicaoAbaixoLimite}
              salvarEdicaoAbaixoLimite={salvarEdicaoAbaixoLimite}
              gerarChaveLancadoMec={gerarChaveLancadoMec}
              lancadosMap={lancadosMap}
              toggleLancado={toggleLancado}
              copiedNis={copiedNis}
              copiarTexto={copiarTexto}
              onAbrirModalMovimentacao={abrirModalMovimentacao}
              onAbrirRelocacaoNoDiario={abrirRelocacaoNoDiario}
              onReverterMovimentacao={handleReverterMovimentacao}
              onAbrirDeclaracaoAluno={(aluno) => {
                setAlunoDeclaracaoInicial(aluno);
                setActiveScreen('declaracao');
              }}
              onRemoverVinculo={async (v) => {
                await gasApi.removerVinculoAluno({
                  nis: v.nis,
                  nomeBolsa: v.nomeBolsa
                });
                carregarVinculos();
              }}
              onAprovarLista={handleAprovarLista}
              onImprimirAbaixoLimite={() => {
                setActiveTabCiclo('abaixoLimite');
                setTimeout(() => window.print(), 150);
              }}
            />
          )}

          {/* ================================================================
              TELA 4.5: DECLARACOES ESCOLARES OFICIAIS (MATRICULA, TRANSFERENCIA, CONCLUSAO E COM FALTAS)
          ================================================================ */}
          {activeScreen === 'declaracao' && (
            <DeclaracaoFaltasView
              escolaPadraoNome={escolaAtivaAmigavel}
              anoReferencia={anoReferencia}
              turmasConhecidas={turmasConhecidas}
              turmasPiloto={turmasPilotoGlobal}
              alunosSugeridos={alunosSugeridosDeclaracao}
              alunoInicial={alunoDeclaracaoInicial}
              onClearAlunoInicial={() => setAlunoDeclaracaoInicial(null)}
            />
          )}

          {(activeScreen === 'declaracaoMatricula' ||
            activeScreen === 'declaracaoTransferencia' ||
            activeScreen === 'declaracaoConclusao' ||
            activeScreen === 'declaracaoConvocacao') && (
            <DeclaracoesEscolaresView
              tipoDeclaracao={
                activeScreen === 'declaracaoMatricula'
                  ? 'matricula'
                  : activeScreen === 'declaracaoTransferencia'
                  ? 'transferencia'
                  : activeScreen === 'declaracaoConvocacao'
                  ? 'convocacao'
                  : 'conclusao'
              }
              escolaNome={escolaAtivaAmigavel}
              anoReferencia={anoReferencia}
              turmasPiloto={turmasPilotoGlobal}
              alunosSugeridosDiarios={alunosSugeridosDeclaracao}
              alunoInicial={alunoDeclaracaoEscolarInicial}
              onClearAlunoInicial={() => setAlunoDeclaracaoEscolarInicial(null)}
            />
          )}

          {/* ================================================================
              TELA 4.8: CONFERENCIA E ATUALIZACAO DE LISTAS PILOTO (SED)
          ================================================================ */}
          {activeScreen === 'listaPiloto' && (
            <ListaPilotoSedView
              activeSubTab={subTabListaPiloto}
              onChangeSubTab={setSubTabListaPiloto}
              onHeaderStateChange={setListaPilotoHeaderState}
              onTurmasPilotoLoaded={setTurmasPilotoGlobal}
              dadosCicloBolsa={dadosCiclo}
              vinculosBolsa={vinculos}
              escolaNome={escolaAtivaAmigavel}
              anoReferencia={anoReferencia}
              onAbrirDeclaracaoAluno={(tipo, dadosAluno) => {
                if (tipo === 'faltas') {
                  if (dadosAluno.ra) {
                    try {
                      const raw = localStorage.getItem('SBF_DECLARACAO_RA_CACHE_V1');
                      const cache = raw ? JSON.parse(raw) : {};
                      cache[dadosAluno.nome.toUpperCase().trim()] = dadosAluno.ra;
                      localStorage.setItem('SBF_DECLARACAO_RA_CACHE_V1', JSON.stringify(cache));
                    } catch {}
                  }
                  setAlunoDeclaracaoInicial({
                    nome: dadosAluno.nome,
                    turma: dadosAluno.turma || '',
                    ra: dadosAluno.ra || ''
                  });
                  setActiveScreen('declaracao');
                } else {
                  setAlunoDeclaracaoEscolarInicial(dadosAluno);
                  setActiveScreen(
                    tipo === 'matricula'
                      ? 'declaracaoMatricula'
                      : tipo === 'transferencia'
                      ? 'declaracaoTransferencia'
                      : tipo === 'convocacao'
                      ? 'declaracaoConvocacao'
                      : 'declaracaoConclusao'
                  );
                }
              }}
            />
          )}

          {/* ================================================================
              TELA 4.9: CHAMADA ESCOLAR (TURMAS, GRADE MENSAL, ATESTADOS, MESES)
          ================================================================ */}
          {activeScreen === 'chamada' && (
            <ChamadaModuleView
              activeSubTab={subTabChamada}
              onChangeSubTab={setSubTabChamada}
              onHeaderStateChange={setChamadaHeaderState}
              escolaNome={escolaAtivaAmigavel}
              anoReferencia={anoReferencia}
            />
          )}

          {/* ================================================================
              TELA 5: CONFIGURACOES (Multi-Escola, Multi-Ano, Virada de Ano e API)
          ================================================================ */}
          {activeScreen === 'configuracoes' && (
            <ConfiguracoesUnificadasView
              config={config}
              escolaAtiva={escolaAtiva || null}
              escolasRegistradas={escolasRegistradas}
              anoReferencia={anoReferencia}
              anosDisponiveis={anosDisponiveis}
              busyMessage={busyMessage}
              setBusyMessage={setBusyMessage}
              setErrorMessage={setErrorMessage}
              setSuccessBanner={setSuccessBanner}
              pastaDiariosInput={pastaDiariosInput}
              setPastaDiariosInput={setPastaDiariosInput}
              manualBancoIdInput={manualBancoIdInput}
              setManualBancoIdInput={setManualBancoIdInput}
              manualPastaAnoIdInput={manualPastaAnoIdInput}
              setManualPastaAnoIdInput={setManualPastaAnoIdInput}
              manualPastaEscolaIdInput={manualPastaEscolaIdInput}
              setManualPastaEscolaIdInput={setManualPastaEscolaIdInput}
              manualPastaSaidaIdInput={manualPastaSaidaIdInput}
              setManualPastaSaidaIdInput={setManualPastaSaidaIdInput}
              handleVincularIdsManuais={handleVincularIdsManuais}
              novaEscolaNome={novaEscolaNome}
              setNovaEscolaNome={setNovaEscolaNome}
              novaEscolaPastaDiarios={novaEscolaPastaDiarios}
              setNovaEscolaPastaDiarios={setNovaEscolaPastaDiarios}
              renomearEscolaInput={renomearEscolaInput}
              setRenomearEscolaInput={setRenomearEscolaInput}
              novoAnoInput={novoAnoInput}
              setNovoAnoInput={setNovoAnoInput}
              arquivarBackupZerar={arquivarBackupZerar}
              setArquivarBackupZerar={setArquivarBackupZerar}
              manterVinculosZerar={manterVinculosZerar}
              setManterVinculosZerar={setManterVinculosZerar}
              handleAlternarEscola={handleAlternarEscola}
              handleCriarNovaEscola={handleCriarNovaEscola}
              handleRenomearEscolaAtiva={handleRenomearEscolaAtiva}
              handleAlternarAnoLetivo={handleAlternarAnoLetivo}
              handleZerarAnoLetivo={handleZerarAnoLetivo}
              limiteSimilaridade={limiteSimilaridade}
              setLimiteSimilaridade={setLimiteSimilaridade}
              maxCandidatos={maxCandidatos}
              setMaxCandidatos={setMaxCandidatos}
              callGasConfigSave={callGasConfigSave}
              gasUrlInput={gasUrlInput}
              setGasUrlInput={setGasUrlInput}
              recarregarDadosCiclo={recarregarDadosCiclo}
              onConfigPastasSalvas={async () => {
                await carregarInicial(true);
                try {
                  const resp = await gasApi.escanearListasPiloto();
                  if (resp?.configurado && resp.turmas?.length) {
                    setTurmasPilotoGlobal(resp.turmas);
                    sessionStorage.setItem('SBF_CACHE_TURMAS_PILOTO_V1', JSON.stringify(resp.turmas));
                  }
                } catch {}
              }}
            />
          )}
        </main>

        {/* BARRA DE NAVEGAÇÃO INFERIOR FIXA NO MOBILE (ALVOS >= 44px E FONTE >= 12px) */}
        {!isChamadaDetailMobile && (
          <nav
            aria-label="Navegação principal mobile"
            className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-sm border-t border-slate-200 shadow-[0_-4px_16px_rgba(15,23,42,0.06)] bottom-bar-safe no-print"
          >
            <div className="grid grid-cols-5 min-h-[64px] w-full max-w-full">
              <button
                type="button"
                onClick={() => selecionarModuloPrincipal('chamada')}
                className={`min-h-[44px] min-w-0 px-0.5 flex flex-col items-center justify-center gap-0.5 text-xs font-semibold transition cursor-pointer ${
                  activeModule === 'chamada' ? 'text-sky-700' : 'text-slate-500'
                }`}
              >
                <div
                  className={`px-2.5 py-1 rounded-full transition ${
                    activeModule === 'chamada' ? 'bg-sky-600 text-white' : ''
                  }`}
                >
                  <UserCheck className="w-4 h-4" />
                </div>
                <span className="truncate max-w-full">Chamada</span>
              </button>

              <button
                type="button"
                onClick={() => selecionarModuloPrincipal('listaPiloto')}
                className={`min-h-[44px] min-w-0 px-0.5 flex flex-col items-center justify-center gap-0.5 text-xs font-semibold transition cursor-pointer ${
                  activeModule === 'listaPiloto' ? 'text-indigo-700' : 'text-slate-500'
                }`}
              >
                <div
                  className={`px-2.5 py-1 rounded-full transition ${
                    activeModule === 'listaPiloto' ? 'bg-indigo-600 text-white' : ''
                  }`}
                >
                  <FileSpreadsheet className="w-4 h-4" />
                </div>
                <span className="truncate max-w-full">Piloto</span>
              </button>

              <button
                type="button"
                onClick={() => selecionarModuloPrincipal('declaracoes')}
                className={`min-h-[44px] min-w-0 px-0.5 flex flex-col items-center justify-center gap-0.5 text-xs font-semibold transition cursor-pointer ${
                  activeModule === 'declaracoes' ? 'text-amber-700' : 'text-slate-500'
                }`}
              >
                <div
                  className={`px-2.5 py-1 rounded-full transition ${
                    activeModule === 'declaracoes' ? 'bg-amber-600 text-white' : ''
                  }`}
                >
                  <FileText className="w-4 h-4" />
                </div>
                <span className="truncate max-w-full">Declar.</span>
              </button>

              <button
                type="button"
                onClick={() => selecionarModuloPrincipal('bolsaFamilia')}
                className={`min-h-[44px] min-w-0 px-0.5 relative flex flex-col items-center justify-center gap-0.5 text-xs font-semibold transition cursor-pointer ${
                  activeModule === 'bolsaFamilia' ? 'text-emerald-700' : 'text-slate-500'
                }`}
              >
                <div
                  className={`relative px-2.5 py-1 rounded-full transition ${
                    activeModule === 'bolsaFamilia' ? 'bg-emerald-600 text-white' : ''
                  }`}
                >
                  <ClipboardCheck className="w-4 h-4" />
                  {totalPendencias > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[18px] h-4 px-1 rounded-full bg-amber-400 text-slate-950 text-xs font-extrabold flex items-center justify-center">
                      {totalPendencias}
                    </span>
                  )}
                </div>
                <span className="truncate max-w-full">Bolsa</span>
              </button>

              <button
                type="button"
                onClick={() => selecionarModuloPrincipal('configuracoes')}
                className={`min-h-[44px] min-w-0 px-0.5 flex flex-col items-center justify-center gap-0.5 text-xs font-semibold transition cursor-pointer ${
                  activeModule === 'configuracoes' ? 'text-slate-900' : 'text-slate-500'
                }`}
              >
                <div
                  className={`px-2.5 py-1 rounded-full transition ${
                    activeModule === 'configuracoes' ? 'bg-slate-900 text-white' : ''
                  }`}
                >
                  <Settings className="w-4 h-4" />
                </div>
                <span className="truncate max-w-full">Config</span>
              </button>
            </div>
          </nav>
        )}
      </div>

      {/* ====================================================================
          MODAL DE REGISTRO DE TRANSFERENCIA / MOVIMENTACAO ESCOLAR / EXCECAO
      ==================================================================== */}
      {modalMovAluno && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 no-print">
          <div className="bg-white rounded-t-2xl sm:rounded-2xl border border-slate-200 shadow-2xl max-w-xl w-full p-4 sm:p-6 space-y-4 max-h-[92vh] overflow-y-auto bottom-bar-safe">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-amber-700">
                  {modalMovEhEdicao
                    ? 'Editar Movimentação / Exceção Escolar'
                    : 'Registrar Movimentação / Exceção Escolar'}
                </span>
                <h3 className="text-base font-bold text-slate-900 mt-0.5">
                  {modalMovAluno['Nome no Bolsa Familia']}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  NIS: <span className="font-mono">{modalMovAluno['NIS Bolsa Familia'] || 'Não informado'}</span> •
                  Dt. Nasc.: {modalMovAluno['Dt. Nasc. Bolsa Familia'] || '-'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setModalMovAluno(null);
                  setModalMovEhEdicao(false);
                }}
                className="text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                Fechar ✕
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Tipo de Movimentação / Exceção
                </label>
                <select
                  value={formMov.tipoMovimentacao}
                  onChange={(e) =>
                    setFormMov({
                      ...formMov,
                      tipoMovimentacao: e.target.value as TipoMovimentacaoAluno
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold"
                >
                  <option value="TRANSFERIDO_ESCOLA">
                    Transferido para outra Escola (Sem frequência neste ciclo / Não consta no diário)
                  </option>
                  <option value="TRANSFERIDO_PARCIAL">
                    Transferido com Frequência Parcial no Ciclo (Cursou apenas parte do bimestre)
                  </option>
                  <option value="REMANEJADO_INTERNO">
                    Remanejado de Turma na Própria Escola
                  </option>
                  <option value="NAO_PERTENCE_UE">
                    Não pertence a esta Escola (Vínculo de outra UE no Portal MEC)
                  </option>
                  <option value="ABANDONO_EVASAO">
                    Abandono / Evasão Escolar
                  </option>
                  <option value="ATESTADO_JUSTIFICADO">
                    Afastamento Médico / Frequência Justificada
                  </option>
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Data da Movimentação (opcional)
                  </label>
                  <input
                    type="text"
                    placeholder="Ex: 15/04/2026"
                    value={formMov.dataMovimentacao}
                    onChange={(e) =>
                      setFormMov({ ...formMov, dataMovimentacao: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Turma de Origem (se houver)
                  </label>
                  <input
                    type="text"
                    placeholder="Ex: 3º ANO B"
                    value={formMov.turma}
                    onChange={(e) => setFormMov({ ...formMov, turma: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Escola Destino / Origem (opcional)
                  </label>
                  <input
                    type="text"
                    placeholder="Ex: E.M. Tiradentes"
                    value={formMov.escolaDestino}
                    onChange={(e) =>
                      setFormMov({ ...formMov, escolaDestino: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
              </div>

              {(formMov.tipoMovimentacao === 'TRANSFERIDO_PARCIAL' ||
                formMov.tipoMovimentacao === 'REMANEJADO_INTERNO' ||
                formMov.tipoMovimentacao === 'ATESTADO_JUSTIFICADO') && (
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="font-bold text-slate-800">
                    Frequência Apurada no Período Cursado (Deixe 0 se não houve aula no mês)
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div>
                      <label className="block text-[11px] text-slate-600 mb-0.5">
                        Presenças ({mesesCiclo.mes1})
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={formMov.presencasMes1}
                        onChange={(e) =>
                          setFormMov({ ...formMov, presencasMes1: Number(e.target.value) })
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-600 mb-0.5">
                        Faltas ({mesesCiclo.mes1})
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={formMov.faltasMes1}
                        onChange={(e) =>
                          setFormMov({ ...formMov, faltasMes1: Number(e.target.value) })
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-600 mb-0.5">
                        Presenças ({mesesCiclo.mes2})
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={formMov.presencasMes2}
                        onChange={(e) =>
                          setFormMov({ ...formMov, presencasMes2: Number(e.target.value) })
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-600 mb-0.5">
                        Faltas ({mesesCiclo.mes2})
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={formMov.faltasMes2}
                        onChange={(e) =>
                          setFormMov({ ...formMov, faltasMes2: Number(e.target.value) })
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                      />
                    </div>
                  </div>
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Observação / Justificativa para o Portal Presença MEC
                </label>
                <input
                  type="text"
                  placeholder="Ex: Aluno transferido antes do início do bimestre conforme histórico escolar."
                  value={formMov.observacao}
                  onChange={(e) => setFormMov({ ...formMov, observacao: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>

              {(formMov.tipoMovimentacao === 'TRANSFERIDO_ESCOLA' ||
                formMov.tipoMovimentacao === 'NAO_PERTENCE_UE' ||
                formMov.tipoMovimentacao === 'ABANDONO_EVASAO') && (
                <label className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-50 border border-amber-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formMov.memorizarVinculoNis}
                    onChange={(e) =>
                      setFormMov({ ...formMov, memorizarVinculoNis: e.target.checked })
                    }
                    className="mt-0.5 rounded text-amber-600"
                  />
                  <div>
                    <div className="font-bold text-amber-950">
                      Memorizar exceção por NIS para os próximos ciclos (`Vinculos Alunos`)
                    </div>
                    <div className="text-[11px] text-amber-800">
                      Se este aluno continuar aparecendo no PDF do MEC nos próximos bimestres mesmo
                      sem estar nos diários da escola, o sistema já o classificará automaticamente
                      como <strong>Movimentação / Transferido</strong>.
                    </div>
                  </div>
                </label>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-slate-100">
              <div>
                {modalMovEhEdicao && (
                  <button
                    type="button"
                    onClick={() => handleReverterMovimentacao(modalMovAluno)}
                    disabled={!!busyMessage}
                    className="h-9 px-3 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-800 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reverter para Pendência
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setModalMovAluno(null);
                    setModalMovEhEdicao(false);
                  }}
                  className="h-9 px-4 rounded-xl border border-slate-300 hover:bg-slate-50 text-xs font-semibold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleSalvarMovimentacao}
                  disabled={!!busyMessage}
                  className="h-9 px-4 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {modalMovEhEdicao ? 'Atualizar Movimentação' : 'Salvar Movimentação'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* OVERLAY GLOBAL DE CARREGAMENTO (BLOQUEIA CLIQUES REPETIDOS E LIBERA EM ERROS) */}
      <GlobalLoadingOverlay
        blocking={!!busyMessage || buscandoRevisao || gasActivity.blockingCount > 0}
        hasAnyActivity={!!busyMessage || buscandoRevisao || gasActivity.totalCount > 0}
        message={
          busyMessage ||
          (buscandoRevisao ? 'Buscando aluno nos diários da escola...' : '') ||
          gasActivity.currentLabel
        }
      />
    </div>
  );

  async function callGasConfigSave() {
    return gasApi.salvarConfiguracaoMvp2({
      limiteRevisao: limiteSimilaridade,
      maxCandidatos
    });
  }
}
