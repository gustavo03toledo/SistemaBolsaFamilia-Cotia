import React, { useState, useEffect, useMemo } from 'react';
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
import { gasApi, getGasDirectUrl } from './services/gasApi';
import {
  ChamadaHeaderState,
  ChamadaModuleView,
  ChamadaSubTabId
} from './chamada/ChamadaModuleView';
import { ConfiguracoesUnificadasView } from './components/ConfiguracoesUnificadasView';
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

type ModuleId = 'bolsaFamilia' | 'declaracoes' | 'listaPiloto' | 'chamada' | 'configuracoes';

type ScreenId =
  | 'painel'
  | 'diarios'
  | 'processamento'
  | 'conferencia'
  | 'declaracao'
  | 'declaracaoMatricula'
  | 'declaracaoTransferencia'
  | 'declaracaoConclusao'
  | 'declaracaoConvocacao'
  | 'listaPiloto'
  | 'chamada'
  | 'configuracoes';
type TabCicloId =
  | 'pendencias'
  | 'movimentacoes'
  | 'abaixoLimite'
  | 'conferidos'
  | 'naoEncontrados'
  | 'revisar'
  | 'vinculos'
  | 'historico';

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
  const [activeModule, setActiveModule] = useState<ModuleId>('bolsaFamilia');
  const [activeScreen, setActiveScreen] = useState<ScreenId>('painel');
  const [subTabListaPiloto, setSubTabListaPiloto] = useState<SubTabListaPilotoId>('conferencia');
  const [listaPilotoHeaderState, setListaPilotoHeaderState] =
    useState<ListaPilotoHeaderState | null>(null);
  const [subTabChamada, setSubTabChamada] = useState<ChamadaSubTabId>('turmas');
  const [chamadaHeaderState, setChamadaHeaderState] = useState<ChamadaHeaderState | null>(null);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState<boolean>(false);

  useEffect(() => {
    setMobileDrawerOpen(false);
  }, [activeScreen, subTabListaPiloto, subTabChamada]);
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

  useEffect(() => {
    if (turmasPilotoGlobal.length === 0) {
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
        .catch(() => {});
    }
  }, []);

  useEffect(() => {
    if (
      activeScreen === 'declaracao' ||
      activeScreen === 'declaracaoMatricula' ||
      activeScreen === 'declaracaoTransferencia' ||
      activeScreen === 'declaracaoConclusao' ||
      activeScreen === 'declaracaoConvocacao'
    ) {
      setActiveModule('declaracoes');
    } else if (activeScreen === 'listaPiloto') {
      setActiveModule('listaPiloto');
    } else if (activeScreen === 'chamada') {
      setActiveModule('chamada');
    } else if (activeScreen === 'configuracoes') {
      setActiveModule('configuracoes');
    } else if (
      activeScreen === 'painel' ||
      activeScreen === 'processamento' ||
      activeScreen === 'conferencia'
    ) {
      setActiveModule('bolsaFamilia');
    }
  }, [activeScreen]);

  function selecionarModuloPrincipal(mod: ModuleId) {
    setActiveModule(mod);
    if (mod === 'bolsaFamilia') {
      if (
        activeScreen === 'declaracao' ||
        activeScreen === 'declaracaoMatricula' ||
        activeScreen === 'declaracaoTransferencia' ||
        activeScreen === 'declaracaoConclusao' ||
        activeScreen === 'declaracaoConvocacao' ||
        activeScreen === 'listaPiloto' ||
        activeScreen === 'chamada' ||
        activeScreen === 'configuracoes'
      ) {
        setActiveScreen('painel');
      }
    } else if (mod === 'declaracoes') {
      if (
        activeScreen !== 'declaracao' &&
        activeScreen !== 'declaracaoMatricula' &&
        activeScreen !== 'declaracaoTransferencia' &&
        activeScreen !== 'declaracaoConclusao' &&
        activeScreen !== 'declaracaoConvocacao'
      ) {
        setActiveScreen('declaracaoMatricula');
      }
    } else if (mod === 'listaPiloto') {
      setActiveScreen('listaPiloto');
    } else if (mod === 'chamada') {
      setActiveScreen('chamada');
    } else if (mod === 'configuracoes') {
      setActiveScreen('configuracoes');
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

  const [busyMessage, setBusyMessage] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [successBanner, setSuccessBanner] = useState<string>('');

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
  const [filtroBuscaTabela, setFiltroBuscaTabela] = useState<string>('');
  const [lancadosMap, setLancadosMap] = useState<Record<string, boolean>>(() => {
    try {
      return JSON.parse(localStorage.getItem('SBF_LANCADOS_MAP') || '{}');
    } catch {
      return {};
    }
  });
  const [copiedNis, setCopiedNis] = useState<string>('');

  // Edicao inline Abaixo do Limite
  const [editandoLinhaKey, setEditandoLinhaKey] = useState<string>('');
  const [formAjuste, setFormAjuste] = useState({
    presencasMes1: 0,
    faltasMes1: 0,
    presencasMes2: 0,
    faltasMes2: 0,
    observacao: ''
  });

  // Split-View Revisao Assistida
  const [alunoRevisaoSel, setAlunoRevisaoSel] = useState<any>(null);
  const [buscaRevNome, setBuscaRevNome] = useState<string>('');
  const [buscaRevSerie, setBuscaRevSerie] = useState<string>('');
  const [buscaRevTurma, setBuscaRevTurma] = useState<string>('');
  const [buscaRevChamada, setBuscaRevChamada] = useState<string>('');
  const [buscaRevObs, setBuscaRevObs] = useState<string>('');
  const [candidatosRevisao, setCandidatosRevisao] = useState<any[]>([]);
  const [candidatoSelIndex, setCandidatoSelIndex] = useState<number>(0);
  const [buscandoRevisao, setBuscandoRevisao] = useState<boolean>(false);

  // Modal de Excecao / Movimentacao / Aluno Transferido
  const [modalMovAluno, setModalMovAluno] = useState<any>(null);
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
    carregarInicial();
  }, []);

  function aplicarDadosBootstrap(boot: any) {
    if (!boot) return;
    const cfg = boot.config;
    if (cfg) {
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

    if (!temCacheLocal) {
      setBusyMessage('Carregando sistema SBF Panorama (Bootstrap Unificado)...');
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
        setErrorMessage(err?.message || 'Erro ao inicializar comunicação com o Apps Script.');
      }
    } finally {
      setBusyMessage('');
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

  const linhasPendencias: any[] = useMemo(() => {
    const naoEnc = (dadosCiclo?.visoes?.naoEncontrados?.rows || []).map((r: any) => ({
      ...r,
      _tipoPendencia: 'Não encontrado'
    }));
    const rev = (dadosCiclo?.visoes?.revisar?.rows || []).map((r: any) => ({
      ...r,
      _tipoPendencia: r['Situacao do processamento'] || 'Para revisar'
    }));
    return [...naoEnc, ...rev];
  }, [dadosCiclo]);

  const linhasPendenciasFiltradas: any[] = useMemo(() => {
    if (!filtroBuscaTabela.trim()) return linhasPendencias;
    const termo = filtroBuscaTabela.toLowerCase();
    return linhasPendencias.filter((r) =>
      `${r['Nome no Bolsa Familia']} ${r['NIS Bolsa Familia']}`.toLowerCase().includes(termo)
    );
  }, [linhasPendencias, filtroBuscaTabela]);

  // Seleciona automaticamente o primeiro aluno pendente no Split-View
  useEffect(() => {
    if (
      (activeTabCiclo === 'pendencias' ||
        activeTabCiclo === 'naoEncontrados' ||
        activeTabCiclo === 'revisar') &&
      linhasPendenciasFiltradas.length > 0 &&
      !alunoRevisaoSel
    ) {
      selecionarAlunoParaRevisao(linhasPendenciasFiltradas[0]);
    }
  }, [activeTabCiclo, linhasPendenciasFiltradas, alunoRevisaoSel]);

  // Atalho de teclado ↑ / ↓ para navegar na Fila de Pendencias sem cliques repetitivos
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (activeScreen !== 'conferencia') return;
      if (
        activeTabCiclo !== 'pendencias' &&
        activeTabCiclo !== 'naoEncontrados' &&
        activeTabCiclo !== 'revisar'
      ) {
        return;
      }
      if (modalMovAluno) return;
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
  }, [activeScreen, activeTabCiclo, linhasPendenciasFiltradas, alunoRevisaoSel, modalMovAluno]);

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

  function selecionarAlunoParaRevisao(aluno: any) {
    setAlunoRevisaoSel(aluno);
    setBuscaRevNome(aluno['Nome no Bolsa Familia'] || '');
    setBuscaRevSerie('');
    setBuscaRevTurma('');
    setBuscaRevChamada('');
    setBuscaRevObs(aluno['Observacoes'] || '');
    setCandidatosRevisao([]);
    setCandidatoSelIndex(0);
  }

  async function handleBuscarCandidatosRevisao() {
    if (!alunoRevisaoSel) return;
    setBuscandoRevisao(true);
    setErrorMessage('');
    try {
      const res = await gasApi.buscarRevisaoAssistida({
        abaCiclo: abaCicloSelecionada,
        nomeBolsa: alunoRevisaoSel['Nome no Bolsa Familia'] || '',
        nomeBusca: buscaRevNome.trim() || alunoRevisaoSel['Nome no Bolsa Familia'] || '',
        serie: buscaRevSerie.trim(),
        turma: buscaRevTurma.trim(),
        numeroChamada: buscaRevChamada.trim()
      });
      setCandidatosRevisao(res?.candidatos || []);
      setCandidatoSelIndex(0);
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
        aluno: alunoRevisaoSel,
        candidato: cand,
        nomeBolsa: alunoRevisaoSel['Nome no Bolsa Familia'],
        nisBolsa: alunoRevisaoSel['NIS Bolsa Familia'],
        serie: buscaRevSerie,
        turma: buscaRevTurma || cand.turma,
        numeroChamada: buscaRevChamada || cand.numeroChamada,
        observacao: buscaRevObs
      });
      const proximo = obterProximoAlunoDaFila(alunoRevisaoSel);
      setSuccessBanner(
        `Aluno "${alunoRevisaoSel['Nome no Bolsa Familia']}" confirmado na turma ${cand.turma} e vínculo memorizado!`
      );
      setCandidatosRevisao([]);
      await recarregarDadosCiclo();
      if (proximo) {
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

  function iniciarEdicaoAbaixoLimite(row: any, idx: number) {
    const key = `${row['NIS Bolsa Familia'] || row['Nome no Bolsa Familia']}_${idx}`;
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
        nomeBolsa: row['Nome no Bolsa Familia'],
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
    setModalMovAluno(aluno);
    setFormMov({
      tipoMovimentacao: 'TRANSFERIDO_ESCOLA',
      dataMovimentacao: '',
      escolaDestino: '',
      turma: String(aluno['Turma'] || ''),
      presencasMes1: Number(aluno['Presencas Mes 1'] || 0),
      faltasMes1: Number(aluno['Faltas Mes 1'] || 0),
      presencasMes2: Number(aluno['Presencas Mes 2'] || 0),
      faltasMes2: Number(aluno['Faltas Mes 2'] || 0),
      observacao: String(aluno['Observacao'] || aluno['Observacoes'] || ''),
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
        nomeBolsa: modalMovAluno['Nome no Bolsa Familia'],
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
        memorizarVinculoNis: formMov.memorizarVinculoNis
      });
      const proximo = obterProximoAlunoDaFila(modalMovAluno);
      setModalMovAluno(null);
      setSuccessBanner(
        `Exceção "${res?.rotuloMovimentacao || res?.situacaoAluno || formMov.tipoMovimentacao}" registrada para ${modalMovAluno['Nome no Bolsa Familia']}!`
      );
      await recarregarDadosCiclo();
      if (proximo) {
        selecionarAlunoParaRevisao(proximo);
      } else {
        setAlunoRevisaoSel(null);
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
  const mesesCiclo = dadosCiclo?.mesesCicloAtual || { mes1: 'Mês 1', mes2: 'Mês 2' };
  const ciclosRegistrados = dadosCiclo?.ciclosRegistrados || [];
  const listasAprovadas = dadosCiclo?.listasAprovadas || [];

  const escolaAtiva = dadosCiclo?.escolaAtiva || config?.escolaAtiva || {
    id: 'ESCOLA_PADRAO',
    nome: 'Escola Ativa',
    pastaDiariosId: pastaDiariosInput,
    anosDisponiveis: [anoReferencia]
  };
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
            badge: resumo.pendencias || 0,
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
            id: 'conferencia',
            label: 'Conferência SED',
            active: subTabListaPiloto === 'conferencia',
            badge: listaPilotoHeaderState?.salasComMudancaCount || 0,
            accent: 'bg-indigo-600 text-white',
            onClick: () => {
              setActiveScreen('listaPiloto');
              setSubTabListaPiloto('conferencia');
            }
          },
          {
            id: 'procurarAluno',
            label: 'Procurar Aluno',
            active: subTabListaPiloto === 'procurarAluno',
            accent: 'bg-indigo-600 text-white',
            onClick: () => {
              setActiveScreen('listaPiloto');
              setSubTabListaPiloto('procurarAluno');
            }
          },
          {
            id: 'turmas',
            label: 'Turmas',
            active: subTabListaPiloto === 'turmas',
            accent: 'bg-indigo-600 text-white',
            onClick: () => {
              setActiveScreen('listaPiloto');
              setSubTabListaPiloto('turmas');
            }
          },
          {
            id: 'quadroEscolar',
            label: 'Quadro Escolar',
            active: subTabListaPiloto === 'quadroEscolar',
            accent: 'bg-[#1b365d] text-white',
            onClick: () => {
              setActiveScreen('listaPiloto');
              setSubTabListaPiloto('quadroEscolar');
            }
          }
        ]
      : activeModule === 'chamada' && !isChamadaDetailMobile
      ? [
          {
            id: 'turmas',
            label: 'Turmas',
            active: subTabChamada === 'turmas',
            accent: 'bg-sky-600 text-white',
            onClick: () => {
              setActiveScreen('chamada');
              setSubTabChamada('turmas');
            }
          },
          {
            id: 'mensal',
            label: 'Grade Mensal',
            active: subTabChamada === 'mensal',
            accent: 'bg-sky-600 text-white',
            onClick: () => {
              setActiveScreen('chamada');
              setSubTabChamada('mensal');
            }
          },
          {
            id: 'atestados',
            label: 'Atestados',
            active: subTabChamada === 'atestados',
            accent: 'bg-sky-600 text-white',
            onClick: () => {
              setActiveScreen('chamada');
              setSubTabChamada('atestados');
            }
          },
          {
            id: 'meses',
            label: 'Meses & Feriados',
            active: subTabChamada === 'meses',
            accent: 'bg-sky-600 text-white',
            onClick: () => {
              setActiveScreen('chamada');
              setSubTabChamada('meses');
            }
          }
        ]
      : [];

  return (
    <div className="min-h-screen flex bg-slate-100 text-slate-900">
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
                {(resumo.pendencias || 0) > 0 && (
                  <span className="px-1.5 py-0.5 text-[10px] rounded-full bg-amber-400 text-slate-950 font-extrabold">
                    {resumo.pendencias}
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
                  {(resumo.pendencias || 0) > 0 && (
                    <span className="px-1.5 py-0.5 text-[10px] rounded-full bg-amber-500 text-slate-950 font-bold">
                      {resumo.pendencias}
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
                  onClick={() => {
                    setActiveScreen('listaPiloto');
                    setSubTabListaPiloto('conferencia');
                  }}
                  className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs font-medium transition cursor-pointer ${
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
                    <span className="px-1.5 py-0.5 text-[10px] rounded-full bg-amber-400 text-slate-950 font-bold">
                      {listaPilotoHeaderState?.salasComMudancaCount}
                    </span>
                  )}
                </button>

                <button
                  onClick={() => {
                    setActiveScreen('listaPiloto');
                    setSubTabListaPiloto('procurarAluno');
                  }}
                  className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium transition cursor-pointer ${
                    activeScreen === 'listaPiloto' && subTabListaPiloto === 'procurarAluno'
                      ? 'bg-indigo-500/20 text-indigo-300 font-semibold border border-indigo-500/30'
                      : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <Search className="w-3.5 h-3.5 shrink-0" />
                  Procurar Aluno
                </button>

                <button
                  onClick={() => {
                    setActiveScreen('listaPiloto');
                    setSubTabListaPiloto('turmas');
                  }}
                  className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs font-medium transition cursor-pointer ${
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
                    <span className="px-1.5 py-0.5 text-[10px] rounded bg-indigo-500/30 text-indigo-200 font-bold">
                      {listaPilotoHeaderState?.totalTurmasPiloto}
                    </span>
                  )}
                </button>

                <button
                  onClick={() => {
                    setActiveScreen('listaPiloto');
                    setSubTabListaPiloto('quadroEscolar');
                  }}
                  className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium transition cursor-pointer ${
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
                      className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-indigo-300 text-[11px] font-medium"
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
                  onClick={() => {
                    setActiveScreen('chamada');
                    setSubTabChamada('turmas');
                  }}
                  className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs font-medium transition cursor-pointer ${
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
                    <span className="px-1.5 py-0.5 text-[10px] rounded bg-sky-500/30 text-sky-200 font-bold">
                      {chamadaHeaderState?.totalTurmas}
                    </span>
                  )}
                </button>

                <button
                  onClick={() => {
                    setActiveScreen('chamada');
                    setSubTabChamada('mensal');
                  }}
                  className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium transition cursor-pointer ${
                    activeScreen === 'chamada' && subTabChamada === 'mensal'
                      ? 'bg-sky-500/20 text-sky-300 font-semibold border border-sky-500/30'
                      : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <Table2 className="w-3.5 h-3.5 shrink-0" />
                  Grade Mensal
                </button>

                <button
                  onClick={() => {
                    setActiveScreen('chamada');
                    setSubTabChamada('atestados');
                  }}
                  className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium transition cursor-pointer ${
                    activeScreen === 'chamada' && subTabChamada === 'atestados'
                      ? 'bg-sky-500/20 text-sky-300 font-semibold border border-sky-500/30'
                      : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5 shrink-0" />
                  Atestados
                </button>

                <button
                  onClick={() => {
                    setActiveScreen('chamada');
                    setSubTabChamada('meses');
                  }}
                  className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium transition cursor-pointer ${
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

        <div className="px-3.5 py-2.5 border-t border-slate-800 text-[11px] text-slate-400 flex items-center justify-between shrink-0">
          <span className="truncate">{escolaAtiva?.nome || 'Unidade Escolar'}</span>
          <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 font-semibold shrink-0">
            {anoReferencia}
          </span>
        </div>
      </aside>

      {/* MAIN AREA */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* HEADER COMPACTO E CONTEXTUAL (MOBILE + DESKTOP) */}
        <header className="min-h-14 py-2 bg-white/95 backdrop-blur-sm border-b border-slate-200 px-3 sm:px-5 lg:px-6 flex flex-wrap items-center justify-between gap-2 sticky top-0 z-20 no-print">
          <div className="flex items-center gap-2 flex-wrap min-w-0">
            {/* Botão Menu Gaveta (Mobile) */}
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              className="lg:hidden w-9 h-9 rounded-lg bg-slate-900 hover:bg-slate-800 text-white flex items-center justify-center shrink-0 cursor-pointer"
              aria-label="Abrir menu"
            >
              <Menu className="w-4 h-4" />
            </button>

            {/* Seletor de Escola */}
            <div className="relative">
              <button
                onClick={() => {
                  setMenuEscolasOpen(!menuEscolasOpen);
                  setMenuAnosOpen(false);
                  setMenuCiclosOpen(false);
                  setMenuAprovadasOpen(false);
                }}
                className="h-8 flex items-center gap-1.5 px-2.5 sm:px-3 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-300 text-xs font-semibold text-slate-900 cursor-pointer"
                title="Alterar ou gerenciar escola"
              >
                <School className="w-3.5 h-3.5 text-slate-700 shrink-0" />
                <span className="max-w-[125px] sm:max-w-[180px] truncate">
                  {escolaAtiva?.nome || 'Escola Ativa'}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              </button>

              {menuEscolasOpen && (
                <div className="absolute left-0 mt-2 w-72 max-w-[calc(100vw-1.5rem)] bg-white rounded-xl shadow-xl border border-slate-200 py-2 z-30">
                  <div className="px-3 py-1.5 text-[11px] font-bold text-slate-400 uppercase flex items-center justify-between">
                    <span>Escolas</span>
                    <span className="text-emerald-600">{escolasRegistradas.length}</span>
                  </div>
                  <div className="max-h-60 overflow-y-auto divide-y divide-slate-100">
                    {escolasRegistradas.map((esc) => (
                      <button
                        key={esc.id}
                        onClick={() => handleAlternarEscola(esc.id)}
                        className={`w-full text-left px-3 py-2 text-xs hover:bg-slate-50 flex items-center justify-between ${
                          esc.id === escolaAtiva?.id
                            ? 'bg-emerald-50/80 font-bold text-emerald-900'
                            : ''
                        }`}
                      >
                        <div className="truncate pr-2">
                          <div className="truncate">{esc.nome}</div>
                          <div className="text-[11px] text-slate-500">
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
                        selecionarModuloPrincipal('bolsaFamilia');
                        setActiveScreen('configuracoes');
                      }}
                      className="w-full h-8 px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-800 flex items-center justify-center gap-1.5"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Gerenciar Escolas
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
                      setMenuAnosOpen(!menuAnosOpen);
                      setMenuEscolasOpen(false);
                      setMenuCiclosOpen(false);
                      setMenuAprovadasOpen(false);
                    }}
                    className="h-8 flex items-center gap-1.5 px-3 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-xs font-semibold text-emerald-900 cursor-pointer"
                  >
                    <Calendar className="w-3.5 h-3.5 text-emerald-700" />
                    <span>{anoReferencia}</span>
                    <ChevronDown className="w-3.5 h-3.5 text-emerald-700" />
                  </button>

                  {menuAnosOpen && (
                    <div className="absolute left-0 mt-2 w-56 bg-white rounded-xl shadow-xl border border-slate-200 py-2 z-30">
                      <div className="px-3 py-1.5 text-[11px] font-bold text-slate-400 uppercase">
                        Ano Letivo
                      </div>
                      {anosDisponiveis.map((ano) => (
                        <button
                          key={ano}
                          onClick={() => handleAlternarAnoLetivo(ano)}
                          className={`w-full text-left px-3 py-2 text-xs hover:bg-slate-50 flex items-center justify-between ${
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
                          className="w-full h-8 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Abrir {anoReferencia + 1}
                        </button>
                        <button
                          onClick={() => {
                            setMenuAnosOpen(false);
                            setActiveScreen('configuracoes');
                          }}
                          className="w-full h-8 px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 flex items-center justify-center gap-1.5"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          Zerar Ciclos
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                <div className="relative">
                  <button
                    onClick={() => {
                      setMenuCiclosOpen(!menuCiclosOpen);
                      setMenuEscolasOpen(false);
                      setMenuAnosOpen(false);
                      setMenuAprovadasOpen(false);
                    }}
                    className="h-8 flex items-center gap-1.5 px-3 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-800 cursor-pointer"
                  >
                    <span>Ciclo: {abaCicloSelecionada || 'Selecionar'}</span>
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

        {/* BARRA HORIZONTAL DE SUB-ABAS NO MOBILE (1 TOQUE) */}
        {mobileSubTabs.length > 0 && (
          <div className="lg:hidden bg-white border-b border-slate-200 px-3 py-2 overflow-x-auto no-scrollbar no-print">
            <div className="flex items-center gap-1.5 w-max">
              {mobileSubTabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={tab.onClick}
                  className={`h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition cursor-pointer ${
                    tab.active
                      ? `${tab.accent} shadow-xs`
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  <span>{tab.label}</span>
                  {tab.badge && tab.badge > 0 ? (
                    <span className="px-1.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-extrabold leading-none">
                      {tab.badge}
                    </span>
                  ) : null}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* BARRAS DE FEEDBACK */}
        {(busyMessage || errorMessage || successBanner) && (
          <div className="px-3 sm:px-5 lg:px-6 pt-3 sm:pt-4 space-y-2.5 no-print">
            {busyMessage && (
              <div className="flex items-center gap-3 px-4 py-2.5 rounded-xl bg-blue-50 border border-blue-200 text-blue-900 text-xs">
                <RefreshCw className="w-4 h-4 animate-spin text-blue-600 shrink-0" />
                <span className="font-medium">{busyMessage}</span>
              </div>
            )}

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
          {activeScreen === 'painel' && (
            <div className="space-y-5">
              <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    Painel do Bolsa Família
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Conecte os diários, processe o PDF do ciclo e confira as pendências.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2 shrink-0">
                  <button
                    onClick={() => setActiveScreen('diarios')}
                    className="h-9 px-3.5 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-semibold cursor-pointer"
                  >
                    Diários
                  </button>
                  <button
                    onClick={() => setActiveScreen('processamento')}
                    className="h-9 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                  >
                    Nova Conferência
                  </button>
                  <button
                    onClick={() => setActiveScreen('declaracao')}
                    className="h-9 px-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    Declaração (CRAS)
                  </button>
                </div>
              </div>

              {/* Cards de Metricas */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-4">
                <div className="bg-white p-3.5 sm:p-5 rounded-2xl border border-slate-200">
                  <span className="text-[11px] sm:text-xs font-medium text-slate-500">Ciclo Ativo</span>
                  <div className="text-lg sm:text-2xl font-bold mt-1 truncate">
                    {abaCicloSelecionada || 'Nenhum'}
                  </div>
                  <span className="text-[11px] sm:text-xs text-slate-400 line-clamp-1">
                    {dadosCiclo?.cicloBolsaAtual?.rotulo || 'Selecione ou processe um ciclo'}
                  </span>
                </div>

                <div className="bg-white p-3.5 sm:p-5 rounded-2xl border border-slate-200">
                  <span className="text-[11px] sm:text-xs font-medium text-slate-500">Total de Alunos</span>
                  <div className="text-lg sm:text-2xl font-bold mt-1">{resumo.total || 0}</div>
                  <span className="text-[11px] sm:text-xs text-emerald-600 font-medium">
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
                  <span className="text-[11px] sm:text-xs font-semibold text-rose-600">
                    Abaixo do Limite
                  </span>
                  <div className="text-lg sm:text-2xl font-bold text-rose-700 mt-1">
                    {resumo.abaixoLimite || 0}
                  </div>
                  <span className="text-[11px] sm:text-xs text-rose-500">Toque para conferir</span>
                </div>

                <div
                  onClick={() => {
                    setActiveTabCiclo('pendencias');
                    setActiveScreen('conferencia');
                  }}
                  className="bg-white p-3.5 sm:p-5 rounded-2xl border border-amber-200 cursor-pointer hover:bg-amber-50/40 transition"
                >
                  <span className="text-[11px] sm:text-xs font-semibold text-amber-700">
                    Pendências
                  </span>
                  <div className="text-lg sm:text-2xl font-bold text-amber-700 mt-1">
                    {resumo.pendencias || 0}
                  </div>
                  <span className="text-[11px] sm:text-xs text-amber-600">
                    {resumo.naoEncontrados || 0} ñ enc. • {resumo.revisar || 0} rev.
                  </span>
                </div>

                <div
                  onClick={() => {
                    setActiveTabCiclo('movimentacoes');
                    setActiveScreen('conferencia');
                  }}
                  className="col-span-2 sm:col-span-1 bg-white p-3.5 sm:p-5 rounded-2xl border border-indigo-200 cursor-pointer hover:bg-indigo-50/40 transition"
                >
                  <span className="text-[11px] sm:text-xs font-semibold text-indigo-700">
                    Movimentação / Transferidos
                  </span>
                  <div className="text-lg sm:text-2xl font-bold text-indigo-700 mt-1">
                    {resumo.movimentacoes ||
                      dadosCiclo?.visoes?.movimentacoes?.rows?.length ||
                      0}
                  </div>
                  <span className="text-[11px] sm:text-xs text-indigo-600">
                    Toque para visualizar
                  </span>
                </div>
              </div>

              {/* Ciclos Salvos + Estado da Pasta de Diarios */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
                <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                    <h3 className="font-bold text-sm sm:text-base">
                      Ciclos em {anoReferencia} ({escolaAtiva?.nome || 'Escola Ativa'})
                    </h3>
                    <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-800 shrink-0">
                      Banco por Ano
                    </span>
                  </div>
                  {ciclosRegistrados.length === 0 ? (
                    <p className="text-sm text-slate-500">
                      Nenhum ciclo registrado no banco de {anoReferencia} ainda.
                    </p>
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
                            <div className="font-bold text-sm text-slate-900">{c.nomeAba}</div>
                            <div className="text-xs text-slate-500">
                              {c.cicloBolsa?.rotulo || ''} • Atualizado em {c.atualizadoEm || '-'}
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
                    <h3 className="font-bold text-sm text-slate-900">Banco, Índice e Pastas</h3>
                    <button
                      onClick={() => handleAtualizarIndiceLotes(false)}
                      disabled={!!busyMessage}
                      className="h-8 px-3 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                      title="Atualizar índice de alunos dos diários"
                    >
                      <Zap className="w-3.5 h-3.5" />
                      Atualizar Índice
                    </button>
                  </div>
                  <div className="p-3.5 sm:p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5 text-xs sm:text-sm">
                    <div className="flex flex-col sm:flex-row sm:justify-between gap-0.5 sm:gap-2">
                      <span className="text-slate-500">Escola / Ano Ativo:</span>
                      <span className="font-bold text-xs text-slate-900">
                        {escolaAtiva?.nome || 'Escola Ativa'} • {anoReferencia}
                      </span>
                    </div>
                    <div className="flex flex-col sm:flex-row sm:justify-between gap-0.5 sm:gap-2">
                      <span className="text-slate-500 shrink-0">Pasta de Diários:</span>
                      <span className="font-mono text-[11px] sm:text-xs font-semibold break-all sm:text-right">
                        {painelOp?.pastaDiariosId || pastaDiariosInput || 'Não definida'}
                      </span>
                    </div>
                    <div className="flex flex-col sm:flex-row sm:justify-between gap-0.5 sm:gap-2">
                      <span className="text-slate-500">Diários no Banco:</span>
                      <span className="font-semibold text-xs">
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
                      <span className="text-slate-500">Índice de Alunos:</span>
                      <span className="font-semibold text-xs text-emerald-700">
                        {painelOp?.totalRegistrosIndiceAlunosDiarios ??
                          painelOp?.totalLinhasIndice ??
                          0}{' '}
                        registro(s)
                      </span>
                    </div>
                    <div className="flex flex-col sm:flex-row sm:justify-between gap-0.5 sm:gap-2">
                      <span className="text-slate-500">Pasta Exclusiva ({anoReferencia}):</span>
                      <a
                        href={infoAnoAtivo?.pastaAnoUrl || PASTA_SAIDA_UNICA_URL}
                        target="_blank"
                        rel="noreferrer"
                        className="text-emerald-600 font-semibold text-xs hover:underline inline-flex items-center gap-1"
                      >
                        Abrir Pasta no Drive <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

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
              TELA 4: MESA DE CONFERENCIA DO CICLO + SPLIT-VIEW (Prompts 5 e 6)
          ================================================================ */}
          {activeScreen === 'conferencia' && (
            <div className="space-y-4">
              {/* Barra de Subtelas do Ciclo e Acoes Globais */}
              <div className="bg-white rounded-2xl border border-slate-200 p-3 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 no-print">
                <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1 lg:pb-0 lg:flex-wrap">
                  {(
                    [
                      { id: 'pendencias', label: 'Pendências', count: resumo.pendencias || 0 },
                      {
                        id: 'movimentacoes',
                        label: 'Movimentação',
                        count:
                          resumo.movimentacoes ||
                          dadosCiclo?.visoes?.movimentacoes?.rows?.length ||
                          0
                      },
                      { id: 'abaixoLimite', label: 'Abaixo Limite', count: resumo.abaixoLimite || 0 },
                      { id: 'conferidos', label: 'Conferidos', count: resumo.encontrados || 0 },
                      { id: 'naoEncontrados', label: 'Não Encontrados', count: resumo.naoEncontrados || 0 },
                      { id: 'revisar', label: 'Revisar', count: resumo.revisar || 0 },
                      { id: 'vinculos', label: 'Vínculos NIS', count: vinculos.length },
                      { id: 'historico', label: 'Histórico', count: dadosCiclo?.visoes?.historico?.total || 0 }
                    ] as { id: TabCicloId; label: string; count: number }[]
                  ).map((t) => (
                    <button
                      key={t.id}
                      onClick={() => {
                        setActiveTabCiclo(t.id);
                        if (t.id === 'vinculos') carregarVinculos();
                      }}
                      className={`h-8 px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 shrink-0 transition cursor-pointer ${
                        activeTabCiclo === t.id
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                      }`}
                    >
                      <span>{t.label}</span>
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[10px] ${
                          activeTabCiclo === t.id ? 'bg-slate-700 text-white' : 'bg-white text-slate-700'
                        }`}
                      >
                        {t.count}
                      </span>
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => {
                      setActiveTabCiclo('abaixoLimite');
                      setTimeout(() => window.print(), 150);
                    }}
                    className="h-8 px-3 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    Imprimir
                  </button>

                  <button
                    onClick={handleAprovarLista}
                    disabled={!!busyMessage}
                    className="h-8 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Aprovar Ciclo
                  </button>
                </div>
              </div>

              {/* ============================================================
                  SUBTELA: PENDENCIAS / NAO ENCONTRADOS / REVISAR (SPLIT-VIEW Prompt 6)
              ============================================================ */}
              {(activeTabCiclo === 'pendencias' ||
                activeTabCiclo === 'naoEncontrados' ||
                activeTabCiclo === 'revisar') && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 no-print">
                  {/* Coluna Esquerda (5 cols): Fila de Alunos Pendentes */}
                  <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 flex flex-col max-h-[45vh] lg:max-h-[72vh]">
                    <div className="p-4 border-b border-slate-100 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-bold text-sm">
                          Fila de Resolução ({linhasPendenciasFiltradas.length})
                        </h3>
                        <span className="hidden lg:inline-block text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                          ↑ ↓ Teclado • Avanço Automático
                        </span>
                      </div>
                      <div className="relative">
                        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                        <input
                          type="text"
                          value={filtroBuscaTabela}
                          onChange={(e) => setFiltroBuscaTabela(e.target.value)}
                          placeholder="Filtrar aluno por nome ou NIS..."
                          className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-slate-200 text-xs"
                        />
                      </div>
                    </div>

                    <div className="divide-y divide-slate-100 overflow-y-auto flex-1">
                      {linhasPendenciasFiltradas.map((item, idx) => {
                        const selecionado =
                          alunoRevisaoSel &&
                          alunoRevisaoSel['Nome no Bolsa Familia'] ===
                            item['Nome no Bolsa Familia'];
                        return (
                          <div
                            key={idx}
                            onClick={() => selecionarAlunoParaRevisao(item)}
                            className={`p-3.5 cursor-pointer transition ${
                              selecionado
                                ? 'bg-emerald-50 border-l-4 border-emerald-600'
                                : 'hover:bg-slate-50'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="font-bold text-xs text-slate-900">
                                {item['Nome no Bolsa Familia']}
                              </div>
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 shrink-0">
                                {item._tipoPendencia}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500 mt-1 flex flex-wrap gap-x-3">
                              <span>NIS: {item['NIS Bolsa Familia'] || '-'}</span>
                              <span>Nasc.: {item['Dt. Nasc. Bolsa Familia'] || '-'}</span>
                            </div>
                            {item['Observacoes'] && (
                              <div className="text-[11px] text-slate-600 mt-1 line-clamp-2">
                                {item['Observacoes']}
                              </div>
                            )}
                          </div>
                        );
                      })}

                      {linhasPendenciasFiltradas.length === 0 && (
                        <div className="p-8 text-center text-sm text-emerald-700 font-semibold">
                          Nenhuma pendência de aluno neste ciclo!
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Coluna Direita (7 cols): Mesa de Revisao Assistida Lado a Lado */}
                  <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                    <div className="border-b border-slate-100 pb-3">
                      <h3 className="font-bold text-sm text-slate-900">
                        Revisão Assistida
                      </h3>
                      <p className="text-xs text-slate-500">
                        Localize o aluno nos diários e confirme para salvar o vínculo por NIS.
                      </p>
                    </div>

                    {!alunoRevisaoSel ? (
                      <div className="py-12 text-center text-sm text-slate-400">
                        Selecione um aluno pendente na lista à esquerda para iniciar a busca.
                      </div>
                    ) : (
                      <>
                        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs flex flex-wrap items-center justify-between gap-3">
                          <div className="space-y-1">
                            <div className="font-bold text-sm text-slate-900">
                              {alunoRevisaoSel['Nome no Bolsa Familia']}
                            </div>
                            <div className="text-slate-600 flex flex-wrap gap-4">
                              <span>
                                <strong>NIS:</strong> {alunoRevisaoSel['NIS Bolsa Familia'] || '-'}
                              </span>
                              <span>
                                <strong>Dt. Nasc.:</strong>{' '}
                                {alunoRevisaoSel['Dt. Nasc. Bolsa Familia'] || '-'}
                              </span>
                              <span>
                                <strong>Responsável:</strong>{' '}
                                {alunoRevisaoSel['Responsavel familiar Bolsa Familia'] || '-'}
                              </span>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => abrirModalMovimentacao(alunoRevisaoSel)}
                            className="h-8 px-3 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold shrink-0 cursor-pointer"
                          >
                            Registrar Exceção
                          </button>
                        </div>

                        {/* Chips rapidos das turmas escaneadas */}
                        {turmasConhecidas.length > 0 && (
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-500 mb-1.5">
                              Atalho Rápido — Turmas Conhecidas nos Diários Escaneados:
                            </label>
                            <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                              {turmasConhecidas.map((t) => (
                                <button
                                  key={t}
                                  type="button"
                                  onClick={() => setBuscaRevTurma(t)}
                                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition ${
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

                        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                          <div className="sm:col-span-2">
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                              Nome para busca no Diário
                            </label>
                            <input
                              type="text"
                              value={buscaRevNome}
                              onChange={(e) => setBuscaRevNome(e.target.value)}
                              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                              Ano/Série ou Turma
                            </label>
                            <input
                              type="text"
                              value={buscaRevTurma}
                              onChange={(e) => setBuscaRevTurma(e.target.value)}
                              placeholder="Ex: 5 ANO C ou JD II"
                              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                              Nº Chamada (opcional)
                            </label>
                            <input
                              type="text"
                              value={buscaRevChamada}
                              onChange={(e) => setBuscaRevChamada(e.target.value)}
                              placeholder="Ex: 14"
                              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                            />
                          </div>
                        </div>

                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                          <input
                            type="text"
                            value={buscaRevObs}
                            onChange={(e) => setBuscaRevObs(e.target.value)}
                            placeholder="Observação opcional da revisão..."
                            className="flex-1 h-9 px-3 rounded-lg border border-slate-300 text-xs"
                          />
                          <button
                            onClick={handleBuscarCandidatosRevisao}
                            disabled={buscandoRevisao}
                            className="h-9 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer shrink-0"
                          >
                            <Search className="w-3.5 h-3.5" />
                            {buscandoRevisao ? 'Buscando...' : 'Buscar'}
                          </button>
                        </div>

                        {/* Tabela de Candidatos Retornados */}
                        {candidatosRevisao.length > 0 && (
                          <div className="space-y-3 pt-2">
                            <div className="border border-slate-200 rounded-xl overflow-x-auto">
                              <table className="w-full text-xs">
                                <thead className="bg-slate-50 text-slate-600">
                                  <tr>
                                    <th className="px-3 py-2 text-left">Sel.</th>
                                    <th className="px-3 py-2 text-left">Nome no Diário</th>
                                    <th className="px-3 py-2 text-left">Turma / Chamada</th>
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
                                        candidatoSelIndex === idx ? 'bg-emerald-50 font-medium' : 'hover:bg-slate-50'
                                      }`}
                                    >
                                      <td className="px-3 py-2">
                                        <input
                                          type="radio"
                                          checked={candidatoSelIndex === idx}
                                          onChange={() => setCandidatoSelIndex(idx)}
                                        />
                                      </td>
                                      <td className="px-3 py-2">{c.nomeAluno}</td>
                                      <td className="px-3 py-2">
                                        {c.turma} {c.numeroChamada ? `(#${c.numeroChamada})` : ''}
                                      </td>
                                      <td className="px-3 py-2">
                                        {c.percentualMes1Texto || '-'} ({c.presencasMes1 || 0}P / {c.faltasMes1 || 0}F)
                                      </td>
                                      <td className="px-3 py-2">
                                        {c.percentualMes2Texto || '-'} ({c.presencasMes2 || 0}P / {c.faltasMes2 || 0}F)
                                      </td>
                                      <td className="px-3 py-2">{c.statusPercentual || '-'}</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>

                            <div className="flex justify-end">
                              <button
                                onClick={handleConfirmarRevisao}
                                disabled={!!busyMessage}
                                className="h-9 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Confirmar e Vincular
                              </button>
                            </div>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </div>
              )}

              {/* ============================================================
                  SUBTELA: MOVIMENTACAO ESCOLAR / ALUNOS TRANSFERIDOS
              ============================================================ */}
              {activeTabCiclo === 'movimentacoes' && (
                <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                  <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="font-bold text-sm sm:text-base">
                        Alunos Transferidos / Movimentação — {abaCicloSelecionada}
                      </h3>
                      <p className="text-xs text-slate-500">
                        Inclui alunos detectados automaticamente nos diários e exceções registradas manualmente.
                      </p>
                    </div>
                  </div>

                  {/* Mobile Cards — Movimentações */}
                  <div className="md:hidden divide-y divide-slate-100 no-print">
                    {(dadosCiclo?.visoes?.movimentacoes?.rows || []).length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-400">
                        Nenhum aluno com movimentação ou transferência neste ciclo.
                      </div>
                    ) : (
                      (dadosCiclo?.visoes?.movimentacoes?.rows || []).map((row: any, idx: number) => {
                        const key = `MOV_${row['NIS Bolsa Familia'] || row['Nome no Bolsa Familia']}_${idx}`;
                        const lancado = !!lancadosMap[key];
                        return (
                          <div
                            key={key}
                            className={`p-3.5 space-y-2 text-xs ${lancado ? 'bg-emerald-50/50' : ''}`}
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
                                    {row['Turma'] || '-'}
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

                            <div className="grid grid-cols-2 gap-2">
                              <div className="bg-slate-50 p-2 rounded-lg">
                                <div className="text-[10px] text-slate-500">{mesesCiclo.mes1}</div>
                                <div className="font-bold text-slate-800">
                                  {row['Presenca Mes 1'] || 'Sem reg.'}
                                </div>
                                <div className="text-[10px] text-slate-500">
                                  {row['Presencas Mes 1'] || 0}P • {row['Faltas Mes 1'] || 0}F
                                </div>
                              </div>
                              <div className="bg-slate-50 p-2 rounded-lg">
                                <div className="text-[10px] text-slate-500">{mesesCiclo.mes2}</div>
                                <div className="font-bold text-slate-800">
                                  {row['Presenca Mes 2'] || 'Sem reg.'}
                                </div>
                                <div className="text-[10px] text-slate-500">
                                  {row['Presencas Mes 2'] || 0}P • {row['Faltas Mes 2'] || 0}F
                                </div>
                              </div>
                            </div>

                            {(row['Observacao'] || row['Observacoes']) && (
                              <div className="text-[11px] text-slate-600">
                                {row['Observacao'] || row['Observacoes']}
                              </div>
                            )}

                            <div className="pt-1 flex justify-end">
                              <button
                                type="button"
                                onClick={() => abrirModalMovimentacao(row)}
                                className="h-8 px-3 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 font-semibold text-xs"
                              >
                                Editar Exceção
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>

                  <div className="hidden md:block print:block overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead className="bg-slate-50 text-slate-700 border-b border-slate-200">
                        <tr>
                          <th className="px-3 py-2.5 text-left">Lançado</th>
                          <th className="px-3 py-2.5 text-left">Aluno no Bolsa Família</th>
                          <th className="px-3 py-2.5 text-left">Turma / Origem</th>
                          <th className="px-3 py-2.5 text-left">Situação / Movimentação</th>
                          <th className="px-3 py-2.5 text-left">{mesesCiclo.mes1}</th>
                          <th className="px-3 py-2.5 text-left">{mesesCiclo.mes2}</th>
                          <th className="px-3 py-2.5 text-left">Observação para Portal MEC</th>
                          <th className="px-3 py-2.5 text-right no-print">Ação</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {(dadosCiclo?.visoes?.movimentacoes?.rows || []).length === 0 ? (
                          <tr>
                            <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                              Nenhum aluno com movimentação ou transferência registrada neste ciclo.
                              Você pode registrar uma transferência na aba <strong>Pendências</strong> ou{' '}
                              <strong>Abaixo do Limite</strong>.
                            </td>
                          </tr>
                        ) : (
                          (dadosCiclo?.visoes?.movimentacoes?.rows || []).map(
                            (row: any, idx: number) => {
                              const key = `MOV_${row['NIS Bolsa Familia'] || row['Nome no Bolsa Familia']}_${idx}`;
                              const lancado = !!lancadosMap[key];
                              return (
                                <tr
                                  key={key}
                                  className={
                                    lancado
                                      ? 'bg-emerald-50/40 text-slate-500'
                                      : 'hover:bg-slate-50'
                                  }
                                >
                                  <td className="px-3 py-2.5">
                                    <input
                                      type="checkbox"
                                      checked={lancado}
                                      onChange={() => toggleLancado(key)}
                                      className="w-4 h-4 rounded text-emerald-600"
                                    />
                                  </td>
                                  <td className="px-3 py-2.5">
                                    <div className="font-bold text-slate-900">
                                      {row['Nome no Bolsa Familia']}
                                    </div>
                                    {row['NIS Bolsa Familia'] && (
                                      <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-slate-500">
                                        <span className="font-mono">
                                          NIS: {row['NIS Bolsa Familia']}
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            copiarTexto(row['NIS Bolsa Familia'], key)
                                          }
                                          className="px-1.5 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 inline-flex items-center gap-1 no-print"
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
                                    {row['Turma'] || '-'}
                                  </td>
                                  <td className="px-3 py-2.5">
                                    <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 font-bold text-[10px]">
                                      {row['Situacao do aluno'] ||
                                        row['Status do percentual'] ||
                                        'Movimentação / Transferido'}
                                    </span>
                                  </td>
                                  <td className="px-3 py-2.5">
                                    <div className="font-semibold">
                                      {row['Presenca Mes 1'] || 'Sem registro'}
                                    </div>
                                    <div className="text-[11px] text-slate-500">
                                      {row['Presencas Mes 1'] || 0}P • {row['Faltas Mes 1'] || 0}F
                                    </div>
                                  </td>
                                  <td className="px-3 py-2.5">
                                    <div className="font-semibold">
                                      {row['Presenca Mes 2'] || 'Sem registro'}
                                    </div>
                                    <div className="text-[11px] text-slate-500">
                                      {row['Presencas Mes 2'] || 0}P • {row['Faltas Mes 2'] || 0}F
                                    </div>
                                  </td>
                                  <td className="px-3 py-2.5 text-slate-600 max-w-xs">
                                    {row['Observacao'] || row['Observacoes'] || '-'}
                                  </td>
                                  <td className="px-3 py-2.5 text-right no-print">
                                    <button
                                      type="button"
                                      onClick={() => abrirModalMovimentacao(row)}
                                      className="px-2.5 py-1 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 font-semibold text-xs"
                                    >
                                      Editar Exceção
                                    </button>
                                  </td>
                                </tr>
                              );
                            }
                          )
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* ============================================================
                  SUBTELA: ABAIXO DO LIMITE (Prompt 5 + Folha de Impressao A4)
              ============================================================ */}
              {activeTabCiclo === 'abaixoLimite' && (
                <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                  <div className="p-4 border-b border-slate-200 flex items-center justify-between">
                    <div>
                      <h3 className="font-bold text-sm sm:text-base">
                        Alunos Abaixo do Limite — {abaCicloSelecionada}
                      </h3>
                      <p className="text-xs text-slate-500">
                        Limite: 60% Infantil • 75% Fundamental. Marque os lançados no Portal MEC.
                      </p>
                    </div>
                  </div>

                  {/* Mobile Cards — Abaixo do Limite */}
                  <div className="md:hidden divide-y divide-slate-100 no-print">
                    {(dadosCiclo?.visoes?.abaixoLimite?.rows || []).map((row: any, idx: number) => {
                      const key = `${row['NIS Bolsa Familia'] || row['Nome no Bolsa Familia']}_${idx}`;
                      const lancado = !!lancadosMap[key];
                      const editando = editandoLinhaKey === key;
                      const isInfantil = /JARDIM|\bJD\b|INFANTIL|PRE/i.test(String(row['Turma'] || ''));
                      const situacao = String(row['Situacao do aluno'] || row['Observacao'] || '');
                      const isTransferido = /TRANSFERID|REMANEJAD|EVADID/i.test(situacao);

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
                                      value={formAjuste.presencasMes1}
                                      onChange={(e) =>
                                        setFormAjuste({ ...formAjuste, presencasMes1: Number(e.target.value) })
                                      }
                                      className="w-full h-8 px-2 border rounded-lg bg-white text-xs"
                                    />
                                    <input
                                      type="number"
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
                                      value={formAjuste.presencasMes2}
                                      onChange={(e) =>
                                        setFormAjuste({ ...formAjuste, presencasMes2: Number(e.target.value) })
                                      }
                                      className="w-full h-8 px-2 border rounded-lg bg-white text-xs"
                                    />
                                    <input
                                      type="number"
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
                              <div className="flex gap-2">
                                <button
                                  type="button"
                                  onClick={() => salvarEdicaoAbaixoLimite(row)}
                                  className="flex-1 h-8 rounded-lg bg-emerald-600 text-white font-semibold text-xs"
                                >
                                  Salvar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditandoLinhaKey('')}
                                  className="flex-1 h-8 rounded-lg bg-slate-200 text-slate-700 font-semibold text-xs"
                                >
                                  Cancelar
                                </button>
                              </div>
                            </div>
                          ) : (
                            <>
                              <div className="grid grid-cols-2 gap-2">
                                <div className="bg-rose-50/60 border border-rose-100 p-2 rounded-lg">
                                  <div className="text-[10px] text-slate-500">{mesesCiclo.mes1}</div>
                                  <div className="font-bold text-rose-700">
                                    {row['Presenca Mes 1'] || '-'}
                                  </div>
                                  <div className="text-[10px] text-slate-500">
                                    {row['Presencas Mes 1'] || 0}P • {row['Faltas Mes 1'] || 0}F
                                  </div>
                                </div>
                                <div className="bg-rose-50/60 border border-rose-100 p-2 rounded-lg">
                                  <div className="text-[10px] text-slate-500">{mesesCiclo.mes2}</div>
                                  <div className="font-bold text-rose-700">
                                    {row['Presenca Mes 2'] || '-'}
                                  </div>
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
                              {(row['Observacao'] || row['Observacoes']) && (
                                <div className="text-[11px] text-slate-600">
                                  {row['Observacao'] || row['Observacoes']}
                                </div>
                              )}

                              <div className="flex gap-2 pt-1">
                                <button
                                  type="button"
                                  onClick={() => iniciarEdicaoAbaixoLimite(row, idx)}
                                  className="flex-1 h-8 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 inline-flex items-center justify-center gap-1.5 font-semibold text-xs"
                                >
                                  <Edit3 className="w-3.5 h-3.5" /> Editar P/F
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setAlunoDeclaracaoInicial({
                                      nome:
                                        row['Nome encontrado no diario'] ||
                                        row['Nome no Bolsa Familia'] ||
                                        '',
                                      turma: row['Turma'] || ''
                                    });
                                    setActiveScreen('declaracao');
                                  }}
                                  className="flex-1 h-8 rounded-lg bg-slate-900 hover:bg-slate-800 text-white inline-flex items-center justify-center gap-1.5 font-semibold text-xs"
                                >
                                  <FileText className="w-3.5 h-3.5" /> Declaração
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>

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
                        {(dadosCiclo?.visoes?.abaixoLimite?.rows || []).map(
                          (row: any, idx: number) => {
                            const key = `${row['NIS Bolsa Familia'] || row['Nome no Bolsa Familia']}_${idx}`;
                            const lancado = !!lancadosMap[key];
                            const editando = editandoLinhaKey === key;
                            const isInfantil = /JARDIM|\bJD\b|INFANTIL|PRE/i.test(
                              String(row['Turma'] || '')
                            );
                            const situacao = String(
                              row['Situacao do aluno'] || row['Observacao'] || ''
                            );
                            const isTransferido = /TRANSFERID|REMANEJAD|EVADID/i.test(situacao);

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
                                    className="w-4 h-4 rounded text-emerald-600"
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
                                      <span className="font-mono">
                                        NIS: {row['NIS Bolsa Familia']}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          copiarTexto(row['NIS Bolsa Familia'], key)
                                        }
                                        className="px-1.5 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 inline-flex items-center gap-1 no-print"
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

                                {/* Mes 1 */}
                                <td className="px-3 py-2.5">
                                  {editando ? (
                                    <div className="flex items-center gap-1.5">
                                      <label className="text-[10px]">
                                        P:
                                        <input
                                          type="number"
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

                                {/* Mes 2 */}
                                <td className="px-3 py-2.5">
                                  {editando ? (
                                    <div className="flex items-center gap-1.5">
                                      <label className="text-[10px]">
                                        P:
                                        <input
                                          type="number"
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
                                    <div className="text-slate-600">
                                      {row['Observacao'] || row['Observacoes'] || '-'}
                                    </div>
                                  )}
                                </td>

                                <td className="px-3 py-2.5 text-right no-print">
                                  {editando ? (
                                    <div className="flex justify-end gap-1.5">
                                      <button
                                        onClick={() => salvarEdicaoAbaixoLimite(row)}
                                        className="px-2.5 py-1 rounded bg-emerald-600 text-white font-bold"
                                      >
                                        Salvar
                                      </button>
                                      <button
                                        onClick={() => setEditandoLinhaKey('')}
                                        className="px-2 py-1 rounded bg-slate-200 text-slate-700"
                                      >
                                        Cancelar
                                      </button>
                                    </div>
                                  ) : (
                                    <div className="flex justify-end gap-1.5">
                                      <button
                                        onClick={() => iniciarEdicaoAbaixoLimite(row, idx)}
                                        className="px-2.5 py-1 rounded-lg border border-slate-300 hover:bg-slate-100 inline-flex items-center gap-1 font-medium"
                                      >
                                        <Edit3 className="w-3 h-3" /> Editar P/F
                                      </button>
                                      <button
                                        onClick={() => {
                                          setAlunoDeclaracaoInicial({
                                            nome:
                                              row['Nome encontrado no diario'] ||
                                              row['Nome no Bolsa Familia'] ||
                                              '',
                                            turma: row['Turma'] || ''
                                          });
                                          setActiveScreen('declaracao');
                                        }}
                                        className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white inline-flex items-center gap-1 font-semibold"
                                        title="Gerar Declaração de Frequência com Faltas para este aluno"
                                      >
                                        <FileText className="w-3 h-3" /> Declaração
                                      </button>
                                    </div>
                                  )}
                                </td>
                              </tr>
                            );
                          }
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* ============================================================
                  SUBTELA: CONFERIDOS (OK)
              ============================================================ */}
              {activeTabCiclo === 'conferidos' && (
                <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                  <div className="p-3.5 sm:p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <h3 className="font-bold text-sm">
                      Alunos Conferidos no Ciclo ({dadosCiclo?.visoes?.geral?.rows?.length || 0})
                    </h3>
                    <input
                      type="text"
                      value={filtroBuscaTabela}
                      onChange={(e) => setFiltroBuscaTabela(e.target.value)}
                      placeholder="Buscar aluno ou turma..."
                      className="h-9 px-3 rounded-lg border border-slate-200 text-xs w-full sm:w-64"
                    />
                  </div>
                  <div className="overflow-x-auto max-h-[70vh]">
                    <table className="w-full text-xs">
                      <thead className="bg-slate-50 text-slate-600 sticky top-0">
                        <tr>
                          <th className="px-3 py-2 text-left">Nome no Bolsa Família</th>
                          <th className="px-3 py-2 text-left">Turma</th>
                          <th className="px-3 py-2 text-left">{mesesCiclo.mes1}</th>
                          <th className="px-3 py-2 text-left">{mesesCiclo.mes2}</th>
                          <th className="px-3 py-2 text-left">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {(dadosCiclo?.visoes?.geral?.rows || [])
                          .filter((r: any) =>
                            !filtroBuscaTabela
                              ? true
                              : `${r['Nome no Bolsa Familia']} ${r['Turma']}`
                                  .toLowerCase()
                                  .includes(filtroBuscaTabela.toLowerCase())
                          )
                          .map((r: any, i: number) => (
                            <tr key={i} className="hover:bg-slate-50">
                              <td className="px-3 py-2 font-semibold">
                                {r['Nome no Bolsa Familia']}
                              </td>
                              <td className="px-3 py-2">{r['Turma'] || '-'}</td>
                              <td className="px-3 py-2">{r['Presenca Mes 1'] || '-'}</td>
                              <td className="px-3 py-2">{r['Presenca Mes 2'] || '-'}</td>
                              <td className="px-3 py-2">
                                <span
                                  className={`px-2 py-0.5 rounded font-semibold ${
                                    r['Status do percentual'] === 'Abaixo do limite'
                                      ? 'bg-rose-100 text-rose-800'
                                      : 'bg-emerald-100 text-emerald-800'
                                  }`}
                                >
                                  {r['Status do percentual'] || '-'}
                                </span>
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* ============================================================
                  SUBTELA: VINCULOS PERMANENTES POR NIS (Vinculos Alunos)
              ============================================================ */}
              {activeTabCiclo === 'vinculos' && (
                <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                  <div className="p-4 border-b border-slate-200 flex items-center justify-between">
                    <div>
                      <h3 className="font-bold text-sm flex items-center gap-2">
                        <Link2 className="w-4 h-4 text-emerald-600" />
                        Memória Permanente de Vínculos por NIS (`Vinculos Alunos`)
                      </h3>
                      <p className="text-xs text-slate-500">
                        Alunos confirmados na revisão manual ficam memorizados aqui para serem
                        reconhecidos automaticamente nos próximos ciclos.
                      </p>
                    </div>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead className="bg-slate-50 text-slate-600">
                        <tr>
                          <th className="px-3 py-2 text-left">NIS</th>
                          <th className="px-3 py-2 text-left">Nome no Bolsa Família</th>
                          <th className="px-3 py-2 text-left">Nome Confirmado no Diário</th>
                          <th className="px-3 py-2 text-left">Turma</th>
                          <th className="px-3 py-2 text-left">Atualizado em</th>
                          <th className="px-3 py-2 text-right">Ação</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {vinculos.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="px-4 py-6 text-center text-slate-400">
                              Nenhum vínculo permanente salvo ainda.
                            </td>
                          </tr>
                        ) : (
                          vinculos.map((v, i) => (
                            <tr key={i} className="hover:bg-slate-50">
                              <td className="px-3 py-2 font-mono">{v.nis || '-'}</td>
                              <td className="px-3 py-2 font-semibold">{v.nomeBolsa}</td>
                              <td className="px-3 py-2 text-emerald-800 font-semibold">
                                {v.nomeDiario}
                              </td>
                              <td className="px-3 py-2">{v.turma}</td>
                              <td className="px-3 py-2 text-slate-500">{v.atualizadoEm}</td>
                              <td className="px-3 py-2 text-right">
                                <button
                                  onClick={async () => {
                                    await gasApi.removerVinculoAluno({
                                      nis: v.nis,
                                      nomeBolsa: v.nomeBolsa
                                    });
                                    carregarVinculos();
                                  }}
                                  className="text-rose-600 hover:underline inline-flex items-center gap-1"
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
                </div>
              )}

              {/* ============================================================
                  SUBTELA: HISTORICO DE PROCESSAMENTOS
              ============================================================ */}
              {activeTabCiclo === 'historico' && (
                <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                  <div className="p-4 border-b border-slate-200">
                    <h3 className="font-bold text-sm">Histórico de Processamentos</h3>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead className="bg-slate-50 text-slate-600">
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
                        {(dadosCiclo?.visoes?.historico?.rows || []).map((h: any, i: number) => (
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
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ================================================================
              TELA 4.5: DECLARACOES ESCOLARES OFICIAIS (MATRICULA, TRANSFERENCIA, CONCLUSAO E COM FALTAS)
          ================================================================ */}
          {activeScreen === 'declaracao' && (
            <DeclaracaoFaltasView
              escolaPadraoNome={escolaAtiva?.nome || ''}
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
              escolaNome={escolaAtiva?.nome || ''}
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

        {/* BARRA DE NAVEGAÇÃO INFERIOR FIXA NO MOBILE (OCULTA NA CHAMADA DO DIA) */}
        {!isChamadaDetailMobile && (
          <nav
            aria-label="Navegação principal mobile"
            className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-sm border-t border-slate-200 shadow-[0_-4px_16px_rgba(15,23,42,0.06)] bottom-bar-safe no-print"
          >
            <div className="grid grid-cols-5 h-16">
              <button
                type="button"
                onClick={() => selecionarModuloPrincipal('chamada')}
                className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition cursor-pointer ${
                  activeModule === 'chamada' ? 'text-sky-700' : 'text-slate-400'
                }`}
              >
                <div
                  className={`px-3 py-1 rounded-full transition ${
                    activeModule === 'chamada' ? 'bg-sky-600 text-white' : ''
                  }`}
                >
                  <UserCheck className="w-4 h-4" />
                </div>
                <span>Chamada</span>
              </button>

              <button
                type="button"
                onClick={() => selecionarModuloPrincipal('listaPiloto')}
                className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition cursor-pointer ${
                  activeModule === 'listaPiloto' ? 'text-indigo-700' : 'text-slate-400'
                }`}
              >
                <div
                  className={`px-3 py-1 rounded-full transition ${
                    activeModule === 'listaPiloto' ? 'bg-indigo-600 text-white' : ''
                  }`}
                >
                  <FileSpreadsheet className="w-4 h-4" />
                </div>
                <span>Piloto</span>
              </button>

              <button
                type="button"
                onClick={() => selecionarModuloPrincipal('declaracoes')}
                className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition cursor-pointer ${
                  activeModule === 'declaracoes' ? 'text-amber-700' : 'text-slate-400'
                }`}
              >
                <div
                  className={`px-3 py-1 rounded-full transition ${
                    activeModule === 'declaracoes' ? 'bg-amber-600 text-white' : ''
                  }`}
                >
                  <FileText className="w-4 h-4" />
                </div>
                <span>Declar.</span>
              </button>

              <button
                type="button"
                onClick={() => selecionarModuloPrincipal('bolsaFamilia')}
                className={`relative flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition cursor-pointer ${
                  activeModule === 'bolsaFamilia' ? 'text-emerald-700' : 'text-slate-400'
                }`}
              >
                <div
                  className={`relative px-3 py-1 rounded-full transition ${
                    activeModule === 'bolsaFamilia' ? 'bg-emerald-600 text-white' : ''
                  }`}
                >
                  <ClipboardCheck className="w-4 h-4" />
                  {(resumo.pendencias || 0) > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-amber-400 text-slate-950 text-[9px] font-extrabold flex items-center justify-center">
                      {resumo.pendencias}
                    </span>
                  )}
                </div>
                <span>Bolsa</span>
              </button>

              <button
                type="button"
                onClick={() => selecionarModuloPrincipal('configuracoes')}
                className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition cursor-pointer ${
                  activeModule === 'configuracoes' ? 'text-slate-900' : 'text-slate-400'
                }`}
              >
                <div
                  className={`px-3 py-1 rounded-full transition ${
                    activeModule === 'configuracoes' ? 'bg-slate-900 text-white' : ''
                  }`}
                >
                  <Settings className="w-4 h-4" />
                </div>
                <span>Config</span>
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
                  Tratamento de Exceção Escolar (Com ou Sem Diário)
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
                onClick={() => setModalMovAluno(null)}
                className="text-xs font-semibold text-slate-500 hover:text-slate-800"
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

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setModalMovAluno(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 hover:bg-slate-50 text-xs font-semibold"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleSalvarMovimentacao}
                disabled={!!busyMessage}
                className="h-9 px-4 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                Salvar Movimentação
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  async function callGasConfigSave() {
    return gasApi.salvarConfiguracaoMvp2({
      limiteRevisao: limiteSimilaridade,
      maxCandidatos
    });
  }
}
