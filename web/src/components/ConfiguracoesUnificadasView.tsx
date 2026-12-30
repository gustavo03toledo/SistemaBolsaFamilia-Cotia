import React, { useEffect, useState } from 'react';
import {
  Bus,
  Calendar,
  ExternalLink,
  FileSpreadsheet,
  FolderOpen,
  Link2,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  School,
  Settings,
  Trash2
} from 'lucide-react';
import { gasApi, setGasDirectUrl } from '../services/gasApi';
import { AjudaConfigFlutuante } from './AjudaConfigFlutuante';
import {
  carregarTagsObservacaoPiloto,
  salvarTagsObservacaoPiloto,
  TAGS_PADRAO_PILOTO,
  TagObservacaoPiloto
} from '../services/configEscolarStore';
import { ConfigPublica, EscolaRegistrada } from '../types/sbf';

type ConfigTabId = 'pastas' | 'escolasAno' | 'peruasTags' | 'sistemaApi';

export interface ConfiguracoesUnificadasProps {
  config: ConfigPublica | null;
  escolaAtiva: EscolaRegistrada | null;
  escolasRegistradas: EscolaRegistrada[];
  anoReferencia: number;
  anosDisponiveis: number[];
  busyMessage: string;
  setBusyMessage: (msg: string) => void;
  setErrorMessage: (msg: string) => void;
  setSuccessBanner: (msg: string) => void;

  // Pastas & Vinculação Manual
  pastaDiariosInput: string;
  setPastaDiariosInput: (val: string) => void;
  manualBancoIdInput: string;
  setManualBancoIdInput: (val: string) => void;
  manualPastaAnoIdInput: string;
  setManualPastaAnoIdInput: (val: string) => void;
  manualPastaEscolaIdInput: string;
  setManualPastaEscolaIdInput: (val: string) => void;
  manualPastaSaidaIdInput: string;
  setManualPastaSaidaIdInput: (val: string) => void;
  handleVincularIdsManuais: () => Promise<void>;

  // Escolas & Virada de Ano
  novaEscolaNome: string;
  setNovaEscolaNome: (val: string) => void;
  novaEscolaPastaDiarios: string;
  setNovaEscolaPastaDiarios: (val: string) => void;
  renomearEscolaInput: string;
  setRenomearEscolaInput: (val: string) => void;
  novoAnoInput: number;
  setNovoAnoInput: (val: number) => void;
  arquivarBackupZerar: boolean;
  setArquivarBackupZerar: (val: boolean) => void;
  manterVinculosZerar: boolean;
  setManterVinculosZerar: (val: boolean) => void;
  handleAlternarEscola: (escolaId: string) => Promise<void>;
  handleCriarNovaEscola: () => Promise<void>;
  handleRenomearEscolaAtiva: () => Promise<void>;
  handleAlternarAnoLetivo: (ano: number) => Promise<void>;
  handleZerarAnoLetivo: () => Promise<void>;

  // Similaridade & API
  limiteSimilaridade: number;
  setLimiteSimilaridade: (val: number) => void;
  maxCandidatos: number;
  setMaxCandidatos: (val: number) => void;
  callGasConfigSave: () => Promise<void>;
  gasUrlInput: string;
  setGasUrlInput: (val: string) => void;
  recarregarDadosCiclo: (abaAlvo?: string, usarCache?: boolean) => Promise<void>;
  onConfigPastasSalvas?: () => Promise<void>;
}

const CORES_TAGS_OPCOES = [
  { label: 'Âmbar (Perua)', classe: 'bg-amber-100 text-amber-950 border-amber-300' },
  { label: 'Laranja (Perua)', classe: 'bg-orange-100 text-orange-950 border-orange-300' },
  { label: 'Verde (TEG)', classe: 'bg-emerald-100 text-emerald-900 border-emerald-300' },
  { label: 'Azul (Saída)', classe: 'bg-sky-100 text-sky-900 border-sky-300' },
  { label: 'Roxo (Outro)', classe: 'bg-purple-100 text-purple-900 border-purple-300' }
];

export const ConfiguracoesUnificadasView: React.FC<ConfiguracoesUnificadasProps> = ({
  config,
  escolaAtiva,
  escolasRegistradas,
  anoReferencia,
  anosDisponiveis,
  busyMessage,
  setBusyMessage,
  setErrorMessage,
  setSuccessBanner,
  pastaDiariosInput,
  setPastaDiariosInput,
  manualBancoIdInput,
  setManualBancoIdInput,
  manualPastaAnoIdInput,
  setManualPastaAnoIdInput,
  manualPastaEscolaIdInput,
  setManualPastaEscolaIdInput,
  manualPastaSaidaIdInput,
  setManualPastaSaidaIdInput,
  handleVincularIdsManuais,
  novaEscolaNome,
  setNovaEscolaNome,
  novaEscolaPastaDiarios,
  setNovaEscolaPastaDiarios,
  renomearEscolaInput,
  setRenomearEscolaInput,
  novoAnoInput,
  setNovoAnoInput,
  arquivarBackupZerar,
  setArquivarBackupZerar,
  manterVinculosZerar,
  setManterVinculosZerar,
  handleAlternarEscola,
  handleCriarNovaEscola,
  handleRenomearEscolaAtiva,
  handleAlternarAnoLetivo,
  handleZerarAnoLetivo,
  limiteSimilaridade,
  setLimiteSimilaridade,
  maxCandidatos,
  setMaxCandidatos,
  callGasConfigSave,
  gasUrlInput,
  setGasUrlInput,
  recarregarDadosCiclo,
  onConfigPastasSalvas
}) => {
  const [activeTab, setActiveTab] = useState<ConfigTabId>('pastas');
  const [ajudaAbertaId, setAjudaAbertaId] = useState<string | null>(null);
  const toggleAjuda = (id: string) =>
    setAjudaAbertaId((atual) => (atual === id ? null : id));

  // Estado Unificado de Pastas (Lista Piloto + Chamada + Diários)
  const [carregandoUnificada, setCarregandoUnificada] = useState(false);
  const [salvandoUnificada, setSalvandoUnificada] = useState(false);
  const [pastaPilotoInput, setPastaPilotoInput] = useState<string>(
    () => localStorage.getItem('SBF_PASTA_LISTA_PILOTO_INPUT') || ''
  );
  const [pastaPilotoAnteriorInput, setPastaPilotoAnteriorInput] = useState<string>(
    () => localStorage.getItem('SBF_PASTA_LISTA_PILOTO_ANTERIOR_INPUT') || ''
  );
  const [pastaChamadaDestinoInput, setPastaChamadaDestinoInput] = useState<string>('');
  const [pilotYearInput, setPilotYearInput] = useState<string>(() => String(anoReferencia));
  const [chamadaDbUrl, setChamadaDbUrl] = useState<string>('');
  const [mostrarIdsManuais, setMostrarIdsManuais] = useState<boolean>(false);

  // Estado Peruas & Tags (Lista Piloto)
  const [tagsObs, setTagsObs] = useState<TagObservacaoPiloto[]>(() =>
    carregarTagsObservacaoPiloto()
  );
  const [novaTagSigla, setNovaTagSigla] = useState('');
  const [novaTagRotulo, setNovaTagRotulo] = useState('');
  const [novaTagCategoria, setNovaTagCategoria] =
    useState<TagObservacaoPiloto['categoria']>('PERUA');
  const [novaTagCor, setNovaTagCor] = useState(CORES_TAGS_OPCOES[0].classe);

  useEffect(() => {
    carregarConfigUnificada();
  }, [escolaAtiva?.id, anoReferencia]);

  async function carregarConfigUnificada() {
    setCarregandoUnificada(true);
    try {
      const resp = await gasApi.obterConfigUnificada();
      if (resp) {
        if (resp.pastaListaPilotoUrl) {
          setPastaPilotoInput(resp.pastaListaPilotoUrl);
          localStorage.setItem('SBF_PASTA_LISTA_PILOTO_INPUT', resp.pastaListaPilotoUrl);
        } else if (resp.chamadaConfig?.pilotFolderUrl) {
          setPastaPilotoInput(resp.chamadaConfig.pilotFolderUrl);
          localStorage.setItem('SBF_PASTA_LISTA_PILOTO_INPUT', resp.chamadaConfig.pilotFolderUrl);
        }
        if (resp.pastaListaPilotoAnteriorUrl !== undefined) {
          setPastaPilotoAnteriorInput(resp.pastaListaPilotoAnteriorUrl || '');
          if (resp.pastaListaPilotoAnteriorUrl) {
            localStorage.setItem(
              'SBF_PASTA_LISTA_PILOTO_ANTERIOR_INPUT',
              resp.pastaListaPilotoAnteriorUrl
            );
          } else {
            localStorage.removeItem('SBF_PASTA_LISTA_PILOTO_ANTERIOR_INPUT');
          }
        }
        if (resp.chamadaConfig?.outputFolderUrl) {
          setPastaChamadaDestinoInput(resp.chamadaConfig.outputFolderUrl);
        }
        if (resp.chamadaConfig?.pilotYear) {
          setPilotYearInput(String(resp.chamadaConfig.pilotYear));
        } else {
          setPilotYearInput(String(anoReferencia));
        }
        if (resp.chamadaConfig?.dbSpreadsheetUrl) {
          setChamadaDbUrl(resp.chamadaConfig.dbSpreadsheetUrl);
        }
        if (resp.pastaDiariosId && !pastaDiariosInput) {
          setPastaDiariosInput(resp.pastaDiariosId);
        }
      }
    } catch {
      // Fallback silencioso se o backend ainda estiver atualizando
    } finally {
      setCarregandoUnificada(false);
    }
  }

  async function handleSalvarPastasUnificadas(e: React.FormEvent) {
    e.preventDefault();
    setSalvandoUnificada(true);
    setErrorMessage('');
    setSuccessBanner('');
    try {
      const resp = await gasApi.salvarConfigUnificada({
        pastaDiariosUrl: pastaDiariosInput.trim(),
        pastaListaPilotoUrl: pastaPilotoInput.trim(),
        pastaListaPilotoAnteriorUrl: pastaPilotoAnteriorInput.trim(),
        pastaChamadaDestinoUrl: pastaChamadaDestinoInput.trim(),
        pilotYear: pilotYearInput.trim() || String(anoReferencia)
      });

      if (resp?.pastaListaPilotoUrl) {
        setPastaPilotoInput(resp.pastaListaPilotoUrl);
        localStorage.setItem('SBF_PASTA_LISTA_PILOTO_INPUT', resp.pastaListaPilotoUrl);
      }
      if (resp?.pastaListaPilotoAnteriorUrl !== undefined) {
        setPastaPilotoAnteriorInput(resp.pastaListaPilotoAnteriorUrl || '');
        if (resp.pastaListaPilotoAnteriorUrl) {
          localStorage.setItem(
            'SBF_PASTA_LISTA_PILOTO_ANTERIOR_INPUT',
            resp.pastaListaPilotoAnteriorUrl
          );
        } else {
          localStorage.removeItem('SBF_PASTA_LISTA_PILOTO_ANTERIOR_INPUT');
        }
      }
      if (resp?.chamadaConfig?.outputFolderUrl) {
        setPastaChamadaDestinoInput(resp.chamadaConfig.outputFolderUrl);
      }
      if (resp?.chamadaConfig?.dbSpreadsheetUrl) {
        setChamadaDbUrl(resp.chamadaConfig.dbSpreadsheetUrl);
      }

      // Limpa caches locais para refletir as novas pastas imediatamente
      try {
        sessionStorage.removeItem('SBF_CACHE_TURMAS_PILOTO_V1');
        sessionStorage.removeItem('SBF_CACHE_TURMAS_PILOTO_ANTERIOR_V1');
        localStorage.removeItem('chamada_escolar_cache_v1');
      } catch {}

      if (onConfigPastasSalvas) {
        await onConfigPastasSalvas();
      }
      setSuccessBanner(
        'Links de pastas e ano letivo salvos! Lista Piloto, Chamada Escolar, Declarações e Diários foram sincronizados.'
      );
    } catch (err: any) {
      setErrorMessage(err?.message || 'Erro ao salvar configurações unificadas.');
    } finally {
      setSalvandoUnificada(false);
    }
  }

  function adicionarNovaTag(e: React.FormEvent) {
    e.preventDefault();
    const sigla = novaTagSigla.trim().toUpperCase();
    if (!sigla) return;
    if (tagsObs.some((t) => t.sigla.toUpperCase() === sigla)) {
      setErrorMessage(`A tag "${sigla}" já está cadastrada.`);
      return;
    }
    const nova: TagObservacaoPiloto = {
      id: `tag-${Date.now()}`,
      sigla,
      rotulo: novaTagRotulo.trim() || (novaTagCategoria === 'PERUA' ? `Perua: ${sigla}` : sigla),
      categoria: novaTagCategoria,
      corClasse: novaTagCor
    };
    const next = [...tagsObs, nova];
    setTagsObs(next);
    salvarTagsObservacaoPiloto(next);
    setNovaTagSigla('');
    setNovaTagRotulo('');
    setSuccessBanner(`Tag "${sigla}" adicionada.`);
  }

  function removerTag(id: string) {
    const next = tagsObs.filter((t) => t.id !== id);
    setTagsObs(next);
    salvarTagsObservacaoPiloto(next);
  }

  function restaurarTagsPadrao() {
    setTagsObs(TAGS_PADRAO_PILOTO);
    salvarTagsObservacaoPiloto(TAGS_PADRAO_PILOTO);
    setSuccessBanner('Tags padrão restauradas.');
  }

  return (
    <div className="max-w-5xl space-y-5">
      {/* Cabeçalho + Sub-abas Internas */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900">Configurações do Sistema</h2>
            <p className="text-xs text-slate-500">
              Central única de pastas do Drive, Lista Piloto, Chamada, Escolas, Virada de Ano e API.
            </p>
          </div>
          <button
            type="button"
            onClick={carregarConfigUnificada}
            disabled={carregandoUnificada}
            className="h-8 px-3 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${carregandoUnificada ? 'animate-spin' : ''}`} />
            Recarregar
          </button>
        </div>

        <div className="flex gap-1.5 pt-2 border-t border-slate-100 overflow-x-auto no-scrollbar">
          {(
            [
              { id: 'pastas', label: 'Pastas & Links', icon: FolderOpen },
              { id: 'escolasAno', label: 'Escolas & Ano', icon: Calendar },
              { id: 'peruasTags', label: 'Peruas & Tags', icon: Bus },
              { id: 'sistemaApi', label: 'Parâmetros & API', icon: Settings }
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition cursor-pointer ${
                activeTab === id
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* =====================================================================
          ABA 1: PASTAS & LINKS UNIFICADOS (LISTA PILOTO + CHAMADA + DIÁRIOS)
      ===================================================================== */}
      {activeTab === 'pastas' && (
        <div className="space-y-5">
          <form
            onSubmit={handleSalvarPastasUnificadas}
            className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 space-y-5 shadow-xs"
          >
            <div className="border-b border-slate-100 pb-3 flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-slate-900">Pastas do Google Drive</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  A pasta da <strong>Lista Piloto</strong> é compartilhada automaticamente com{' '}
                  <strong>Lista Piloto (SED)</strong>, <strong>Chamada Escolar</strong>,{' '}
                  <strong>Quadro Escolar</strong> e <strong>Declarações</strong>.
                </p>
              </div>
              <AjudaConfigFlutuante
                id="pastas-drive"
                abertoId={ajudaAbertaId}
                onToggle={toggleAjuda}
                titulo="Pastas do Google Drive"
                oqueConfigurar="Cole o link completo (ou ID) da pasta das Listas Piloto, da pasta de destino das Chamadas Mensais, da pasta de Diários do Bolsa Família e, opcionalmente, da Lista Piloto do ano anterior (para recuperar RMs pelo RA)."
                oqueFaz="Sincroniza automaticamente os módulos Lista Piloto, Chamada Escolar, Quadro Escolar, Declarações e Conferência do Bolsa Família em um único ponto, sem precisar configurar o mesmo link em vários lugares."
                dica="Você pode colar o link direto da barra do navegador. Ao salvar, os caches locais são limpos e as turmas são recarregadas."
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* 1. Pasta Lista Piloto (Unificada) */}
              <div className="md:col-span-2 space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <label className="text-xs font-bold text-slate-700">
                    Link ou ID da Pasta da Lista Piloto (Única para todo o sistema)
                  </label>
                  {pastaPilotoInput.startsWith('http') && (
                    <a
                      href={pastaPilotoInput}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[11px] font-semibold text-indigo-600 hover:underline inline-flex items-center gap-1 shrink-0"
                    >
                      Abrir no Drive <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
                <input
                  type="text"
                  value={pastaPilotoInput}
                  onChange={(e) => setPastaPilotoInput(e.target.value)}
                  placeholder="https://drive.google.com/drive/folders/..."
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs font-mono bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              {/* 1.5 Pasta Lista Piloto do Ano Anterior (Opcional - Cruzamento de RM pelo RA) */}
              <div className="md:col-span-2 space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <label className="text-xs font-bold text-slate-700">
                    Link ou ID da Pasta da Lista Piloto do Ano Anterior (Opcional — Puxar RM pelo RA)
                  </label>
                  {pastaPilotoAnteriorInput.startsWith('http') && (
                    <a
                      href={pastaPilotoAnteriorInput}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[11px] font-semibold text-purple-600 hover:underline inline-flex items-center gap-1 shrink-0"
                    >
                      Abrir no Drive <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
                <input
                  type="text"
                  value={pastaPilotoAnteriorInput}
                  onChange={(e) => setPastaPilotoAnteriorInput(e.target.value)}
                  placeholder="Opcional: cole o link da pasta do ano passado para cruzar RMs automaticamente pelo RA"
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs font-mono bg-white focus:outline-none focus:ring-2 focus:ring-purple-500"
                />
              </div>

              {/* 2. Pasta de Destino da Chamada */}
              <div className="space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <label className="text-xs font-bold text-slate-700">
                    Pasta de Destino das Chamadas Mensais
                  </label>
                  {pastaChamadaDestinoInput.startsWith('http') && (
                    <a
                      href={pastaChamadaDestinoInput}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[11px] font-semibold text-sky-600 hover:underline inline-flex items-center gap-1 shrink-0"
                    >
                      Abrir <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
                <input
                  type="text"
                  value={pastaChamadaDestinoInput}
                  onChange={(e) => setPastaChamadaDestinoInput(e.target.value)}
                  placeholder="https://drive.google.com/drive/folders/..."
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs font-mono bg-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>

              {/* 3. Pasta dos Diários (Bolsa Família / Declarações Faltas) */}
              <div className="space-y-1">
                <label className="block text-xs font-bold text-slate-700">
                  Pasta dos Diários de Classe (Bolsa Família / CRAS)
                </label>
                <input
                  type="text"
                  value={pastaDiariosInput}
                  onChange={(e) => setPastaDiariosInput(e.target.value)}
                  placeholder="Link ou ID da pasta de diários no Drive"
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs font-mono bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              {/* 4. Ano Letivo da Lista Piloto / Chamada */}
              <div className="space-y-1">
                <label className="block text-xs font-bold text-slate-700">
                  Ano Letivo da Lista Piloto / Chamada
                </label>
                <input
                  type="number"
                  min={2020}
                  max={2100}
                  value={pilotYearInput}
                  onChange={(e) => setPilotYearInput(e.target.value)}
                  className="w-full sm:w-36 h-9 px-3 rounded-lg border border-slate-300 text-xs font-bold bg-white"
                />
              </div>

              {/* Atalho Banco da Chamada */}
              {chamadaDbUrl && (
                <div className="flex items-end">
                  <a
                    href={chamadaDbUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="h-9 px-3.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-sky-600" />
                    Abrir Planilha Banco (Chamada)
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <button
                type="submit"
                disabled={salvandoUnificada || !!busyMessage}
                className="h-9 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                {salvandoUnificada ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                Salvar Pastas & Sincronizar
              </button>

              <button
                type="button"
                onClick={() => setMostrarIdsManuais(!mostrarIdsManuais)}
                className="py-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800 inline-flex items-center gap-1 cursor-pointer"
              >
                <Link2 className="w-3.5 h-3.5" />
                {mostrarIdsManuais
                  ? 'Ocultar vinculação manual de banco'
                  : 'Vincular IDs manuais (Banco / Pastas internas)'}
              </button>
            </div>
          </form>

          {/* Vinculação Manual de Banco e Pastas (reaproveitamento / avançado) */}
          {mostrarIdsManuais && (
            <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 space-y-4 shadow-xs">
              <div className="border-b border-slate-100 pb-3 flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Vincular IDs Manuais ({escolaAtiva?.nome || 'Escola Ativa'} • {anoReferencia})
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Conecte a escola ativa a uma planilha de banco ou pastas já existentes no Drive.
                  </p>
                </div>
                <AjudaConfigFlutuante
                  id="ids-manuais"
                  abertoId={ajudaAbertaId}
                  onToggle={toggleAjuda}
                  titulo="Vincular Banco e Pastas Existentes"
                  oqueConfigurar="Preencha apenas os campos que desejar ajustar (link completo ou ID do Banco de Dados do Bolsa Família, Pasta do Ano, Pasta da Escola ou Pasta Raiz de Saída)."
                  oqueFaz="Aponta o sistema para planilhas e pastas já existentes no Google Drive em vez de criar novas, preservando históricos e vínculos NIS anteriores."
                  dica="Deixe em branco os campos que já estão corretos — eles permanecem inalterados."
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    ID ou Link do Banco de Dados (Bolsa Família)
                  </label>
                  <input
                    type="text"
                    value={manualBancoIdInput}
                    onChange={(e) => setManualBancoIdInput(e.target.value)}
                    placeholder="ID ou link do Google Sheets"
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs font-mono"
                  />
                  <p className="text-[10px] text-slate-500 mt-1 truncate">
                    Atual: <code>{config?.infoAnoAtivo?.bancoDadosId || 'Não vinculado'}</code>
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    ID ou Link da Pasta do Ano ({anoReferencia})
                  </label>
                  <input
                    type="text"
                    value={manualPastaAnoIdInput}
                    onChange={(e) => setManualPastaAnoIdInput(e.target.value)}
                    placeholder="ID ou link da pasta do ano"
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs font-mono"
                  />
                  <p className="text-[10px] text-slate-500 mt-1 truncate">
                    Atual: <code>{config?.infoAnoAtivo?.pastaAnoId || 'Não vinculada'}</code>
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    ID ou Link da Pasta da Escola
                  </label>
                  <input
                    type="text"
                    value={manualPastaEscolaIdInput}
                    onChange={(e) => setManualPastaEscolaIdInput(e.target.value)}
                    placeholder="ID ou link da pasta da escola"
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs font-mono"
                  />
                  <p className="text-[10px] text-slate-500 mt-1 truncate">
                    Atual: <code>{config?.escolaAtiva?.pastaEscolaId || 'Não vinculada'}</code>
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    ID ou Link da Pasta Raiz de Saída (Opcional)
                  </label>
                  <input
                    type="text"
                    value={manualPastaSaidaIdInput}
                    onChange={(e) => setManualPastaSaidaIdInput(e.target.value)}
                    placeholder="ID ou link da pasta raiz"
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs font-mono"
                  />
                  <p className="text-[10px] text-slate-500 mt-1 truncate">
                    Atual: <code>{config?.pastaSaidaDadosId || 'Não vinculada'}</code>
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleVincularIdsManuais}
                disabled={!!busyMessage}
                className="h-9 inline-flex items-center gap-1.5 px-4 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Vincular IDs
              </button>
            </div>
          )}
        </div>
      )}

      {/* =====================================================================
          ABA 2: ESCOLAS & VIRADA DE ANO
      ===================================================================== */}
      {activeTab === 'escolasAno' && (
        <div className="space-y-5">
          {/* Escolas */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 space-y-5 shadow-xs">
            <div className="border-b border-slate-100 pb-3 flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-slate-900">Escolas</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Cada escola mantém suas pastas e banco de dados separados no Google Drive.
                </p>
              </div>
              <AjudaConfigFlutuante
                id="escolas"
                abertoId={ajudaAbertaId}
                onToggle={toggleAjuda}
                titulo="Unidades Escolares"
                oqueConfigurar="Clique em uma escola para ativá-la, cadastre uma nova unidade em 'Nova Escola' ou altere o nome em 'Renomear Escola Ativa'."
                oqueFaz="Mantém isolados os ciclos do Bolsa Família, pastas de Diários, Listas Piloto, Chamada Escolar e vínculos NIS de cada escola."
                dica="Ao renomear a escola ativa, a pasta no Drive é atualizada mantendo todos os arquivos existentes."
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {escolasRegistradas.map((esc) => {
                const ativa = esc.id === escolaAtiva?.id;
                return (
                  <div
                    key={esc.id}
                    onClick={() => !ativa && handleAlternarEscola(esc.id)}
                    className={`p-3.5 rounded-xl border transition flex items-center justify-between gap-3 ${
                      ativa
                        ? 'border-emerald-600 bg-emerald-50/70'
                        : 'border-slate-200 hover:border-emerald-400 cursor-pointer bg-white'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-xs text-slate-900 flex items-center gap-1.5">
                        <School className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                        <span className="truncate">{esc.nome}</span>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-1 truncate">
                        Anos: {(esc.anosDisponiveis || [anoReferencia]).join(', ')}
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                        ativa ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {ativa ? 'Ativa' : 'Ativar'}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-slate-100">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <h4 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <Plus className="w-3.5 h-3.5 text-emerald-600" />
                  Nova Escola
                </h4>
                <input
                  type="text"
                  value={novaEscolaNome}
                  onChange={(e) => setNovaEscolaNome(e.target.value)}
                  placeholder="Nome da escola (ex: EM PROF MARIA)"
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs bg-white"
                />
                <input
                  type="text"
                  value={novaEscolaPastaDiarios}
                  onChange={(e) => setNovaEscolaPastaDiarios(e.target.value)}
                  placeholder="Link da pasta de diários (opcional)"
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs bg-white"
                />
                <button
                  type="button"
                  onClick={handleCriarNovaEscola}
                  disabled={!!busyMessage}
                  className="w-full h-9 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                >
                  Criar Escola
                </button>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3 flex flex-col justify-between">
                <div className="space-y-2.5">
                  <h4 className="text-xs font-bold text-slate-800">
                    Renomear Escola Ativa
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Atualiza o nome no sistema e na pasta do Google Drive mantendo todos os arquivos.
                  </p>
                  <input
                    type="text"
                    value={renomearEscolaInput}
                    onChange={(e) => setRenomearEscolaInput(e.target.value)}
                    placeholder={escolaAtiva?.nome || 'Novo nome'}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs bg-white"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleRenomearEscolaAtiva}
                  disabled={!!busyMessage || !renomearEscolaInput.trim()}
                  className="w-full h-9 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                >
                  Salvar Nome
                </button>
              </div>
            </div>
          </div>

          {/* Ano Letivo e Virada de Ano */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 space-y-5 shadow-xs">
            <div className="border-b border-slate-100 pb-3 flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-slate-900">Ano Letivo e Virada de Ano</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Trocar ou abrir um novo ano atualiza o banco do Bolsa Família e sincroniza o ano letivo da Chamada Escolar.
                </p>
              </div>
              <AjudaConfigFlutuante
                id="ano-letivo"
                abertoId={ajudaAbertaId}
                onToggle={toggleAjuda}
                titulo="Ano Letivo e Virada de Ano"
                oqueConfigurar="Selecione um ano existente ou informe um novo ano em 'Abrir novo ano letivo'. Use 'Zerar Ciclos' apenas se precisar recomeçar o ano ativo."
                oqueFaz="Cria ou alterna o banco de dados do Bolsa Família para o ano escolhido e atualiza automaticamente o ano de referência da Chamada Escolar."
                dica="Ao zerar ciclos, mantenha marcadas as opções de backup e de preservação de vínculos NIS memorizados."
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <h4 className="text-xs font-bold text-slate-800">Anos Disponíveis</h4>
                <div className="flex flex-wrap gap-2">
                  {anosDisponiveis.map((ano) => (
                    <button
                      key={ano}
                      type="button"
                      onClick={() => handleAlternarAnoLetivo(ano)}
                      className={`h-8 px-3 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                        Number(ano) === Number(anoReferencia)
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-white hover:bg-indigo-50 text-slate-800 border-slate-300'
                      }`}
                    >
                      {ano} {Number(ano) === Number(anoReferencia) ? '✓' : ''}
                    </button>
                  ))}
                </div>

                <div className="pt-2 border-t border-slate-200 space-y-2">
                  <label className="block text-[11px] font-semibold text-slate-600">
                    Abrir novo ano letivo:
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="number"
                      min="2020"
                      max="2100"
                      value={novoAnoInput}
                      onChange={(e) => setNovoAnoInput(Number(e.target.value))}
                      className="w-24 h-9 px-3 rounded-lg border border-slate-300 text-xs bg-white font-bold"
                    />
                    <button
                      type="button"
                      onClick={() => handleAlternarAnoLetivo(novoAnoInput)}
                      disabled={!!busyMessage}
                      className="flex-1 h-9 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                    >
                      Abrir Ano {novoAnoInput}
                    </button>
                  </div>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-rose-50/50 border border-rose-200 space-y-3 flex flex-col justify-between">
                <div className="space-y-2">
                  <h4 className="text-xs font-bold text-rose-900 flex items-center gap-1.5">
                    <RotateCcw className="w-3.5 h-3.5 text-rose-600" />
                    Zerar Ciclos ({anoReferencia})
                  </h4>
                  <p className="text-[11px] text-rose-800">
                    Remove os ciclos bimestrais processados no ano ativo para recomeçar do zero.
                  </p>
                  <label className="flex items-center gap-2 text-xs text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={arquivarBackupZerar}
                      onChange={(e) => setArquivarBackupZerar(e.target.checked)}
                    />
                    <span>Arquivar backup antes de zerar</span>
                  </label>
                  <label className="flex items-center gap-2 text-xs text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={manterVinculosZerar}
                      onChange={(e) => setManterVinculosZerar(e.target.checked)}
                    />
                    <span>Manter vínculos NIS memorizados</span>
                  </label>
                </div>

                <button
                  type="button"
                  onClick={handleZerarAnoLetivo}
                  disabled={!!busyMessage}
                  className="w-full h-9 px-4 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                >
                  Zerar Ciclos ({anoReferencia})
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          ABA 3: PERUAS ESCOLARES & TAGS (LISTA PILOTO)
      ===================================================================== */}
      {activeTab === 'peruasTags' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 space-y-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Peruas Escolares e Tags de Observação
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Configure peruas e marcadores (<code>TEG</code>, <code>@</code>, <code>TIO TIAGO</code>) usados nos filtros e impressão da Lista Piloto.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <AjudaConfigFlutuante
                id="peruas-tags"
                abertoId={ajudaAbertaId}
                onToggle={toggleAjuda}
                titulo="Peruas Escolares e Tags de Observação"
                oqueConfigurar="Cadastre a sigla exatamente como aparece na coluna OBSERVAÇÕES das Listas Piloto (ex.: TEG, @, TIO TIAGO) e escolha categoria e cor."
                oqueFaz="Cria atalhos de filtro rápido em 'Procurar Aluno' e checkboxes acumulativos ao editar alunos. O marcador '@' também ativa destaque automático na impressão da Lista Piloto."
                dica="Esses marcadores nunca apagam textos já escritos na coluna OBSERVAÇÕES da planilha."
              />
              <button
                type="button"
                onClick={restaurarTagsPadrao}
                className="h-8 px-3 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Restaurar Padrão
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {tagsObs.map((tag) => (
              <div
                key={tag.id}
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-semibold ${tag.corClasse}`}
              >
                <span>{tag.sigla}</span>
                <span className="opacity-75 font-normal">({tag.rotulo})</span>
                <button
                  type="button"
                  onClick={() => removerTag(tag.id)}
                  className="p-1.5 -mr-1 rounded-md hover:text-rose-700 hover:bg-black/5 cursor-pointer"
                  title="Remover tag"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>

          <form
            onSubmit={adicionarNovaTag}
            className="grid grid-cols-1 md:grid-cols-4 gap-3 pt-3 border-t border-slate-100"
          >
            <input
              type="text"
              value={novaTagSigla}
              onChange={(e) => setNovaTagSigla(e.target.value)}
              placeholder="Sigla (ex: TIA MARIA)"
              className="h-9 px-3 rounded-lg border border-slate-300 text-xs font-semibold uppercase"
            />
            <input
              type="text"
              value={novaTagRotulo}
              onChange={(e) => setNovaTagRotulo(e.target.value)}
              placeholder="Descrição (opcional)"
              className="h-9 px-3 rounded-lg border border-slate-300 text-xs"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={novaTagCategoria}
                onChange={(e) => setNovaTagCategoria(e.target.value as any)}
                className="w-full min-w-0 h-9 px-2.5 rounded-lg border border-slate-300 text-xs bg-white"
              >
                <option value="PERUA">Perua</option>
                <option value="TRANSPORTE">Transporte</option>
                <option value="SAIDA">Saída</option>
                <option value="OUTRO">Outro</option>
              </select>
              <select
                value={novaTagCor}
                onChange={(e) => setNovaTagCor(e.target.value)}
                className="w-full min-w-0 h-9 px-2.5 rounded-lg border border-slate-300 text-xs bg-white"
              >
                {CORES_TAGS_OPCOES.map((c) => (
                  <option key={c.classe} value={c.classe}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="submit"
              disabled={!novaTagSigla.trim()}
              className="h-9 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Adicionar Tag
            </button>
          </form>
        </div>
      )}

      {/* =====================================================================
          ABA 4: PARÂMETROS DO BOLSA FAMÍLIA & API GAS
      ===================================================================== */}
      {activeTab === 'sistemaApi' && (
        <div className="space-y-5">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 space-y-4 shadow-xs">
            <div className="flex items-start justify-between gap-2">
              <h3 className="text-base font-bold text-slate-900">
                Parâmetros de Similaridade (Bolsa Família)
              </h3>
              <AjudaConfigFlutuante
                id="parametros-bolsa"
                abertoId={ajudaAbertaId}
                onToggle={toggleAjuda}
                titulo="Parâmetros da Conferência Bolsa Família"
                oqueConfigurar="Defina o Limite de Similaridade (recomendado: 0.82) e o Máximo de Candidatos exibidos na fila de revisão manual."
                oqueFaz="Controla o rigor do pareamento automático entre o PDF oficial do Bolsa Família e os Diários no Drive. Nomes abaixo desse limite vão para 'Pendências' para conferência humana; o sistema também cruza atestados médicos da Chamada apenas de forma informativa."
                dica="Valores mais altos (ex.: 0.88) exigem nomes quase idênticos; valores menores aceitam pequenas variações de acento ou digitação."
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Limite de Similaridade (0.50 a 0.99)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.5"
                  max="0.99"
                  value={limiteSimilaridade}
                  onChange={(e) => setLimiteSimilaridade(Number(e.target.value))}
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Máximo de Candidatos na Revisão
                </label>
                <input
                  type="number"
                  min="1"
                  max="20"
                  value={maxCandidatos}
                  onChange={(e) => setMaxCandidatos(Number(e.target.value))}
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs"
                />
              </div>
            </div>
            <button
              type="button"
              onClick={async () => {
                setBusyMessage('Salvando parâmetros...');
                try {
                  await callGasConfigSave();
                  setSuccessBanner('Parâmetros salvos com sucesso!');
                } catch (e: any) {
                  setErrorMessage(e?.message || 'Erro ao salvar configuração.');
                } finally {
                  setBusyMessage('');
                }
              }}
              className="h-9 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
            >
              Salvar Parâmetros
            </button>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 space-y-4 shadow-xs">
            <div className="flex items-start justify-between gap-2">
              <h3 className="text-base font-bold text-slate-900">
                Conexão da API (Google Apps Script)
              </h3>
              <AjudaConfigFlutuante
                id="conexao-api"
                abertoId={ajudaAbertaId}
                onToggle={toggleAjuda}
                titulo="Conexão API e Manutenção"
                oqueConfigurar="Deixe a URL /exec vazia para usar o proxy padrão da Vercel ou informe uma URL publicada do Google Apps Script para testes diretos. Use 'Organizar Abas' ou 'Limpar Banco' apenas quando necessário."
                oqueFaz="A URL /exec conecta o site ao servidor no Google Drive que gerencia Lista Piloto, Chamada Escolar e Bolsa Família. 'Organizar Abas' oculta abas técnicas; 'Limpar Banco' remove caches antigos mantendo configurações e Listas Aprovadas."
                dica="Após atualizar o backend via clasp deploy no mesmo deployment ID, não é necessário alterar a URL aqui."
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                URL <code>/exec</code> do Web App (fallback direto)
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={gasUrlInput}
                  onChange={(e) => setGasUrlInput(e.target.value)}
                  className="flex-1 min-w-0 h-9 px-3 rounded-lg border border-slate-300 text-xs font-mono"
                />
                <button
                  type="button"
                  onClick={() => {
                    setGasDirectUrl(gasUrlInput);
                    setSuccessBanner('URL da API atualizada!');
                  }}
                  className="h-9 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shrink-0 cursor-pointer"
                >
                  Salvar URL
                </button>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={async () => {
                  setBusyMessage('Organizando abas do banco...');
                  try {
                    await gasApi.organizarAbas();
                    setSuccessBanner('Abas técnicas ocultadas com sucesso!');
                  } finally {
                    setBusyMessage('');
                  }
                }}
                className="h-9 px-4 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-semibold cursor-pointer"
              >
                Organizar Abas
              </button>

              <button
                type="button"
                onClick={async () => {
                  if (
                    !window.confirm(
                      'Deseja limpar os dados operacionais antigos do banco? (Configuração e Listas Aprovadas serão mantidas)'
                    )
                  ) {
                    return;
                  }
                  setBusyMessage('Limpando banco operacional...');
                  try {
                    await gasApi.limparBanco(`LIMPAR_${Date.now()}`);
                    setSuccessBanner('Banco operacional limpo com sucesso!');
                    await recarregarDadosCiclo('');
                  } finally {
                    setBusyMessage('');
                  }
                }}
                className="h-9 px-4 rounded-lg border border-rose-300 hover:bg-rose-50 text-rose-700 text-xs font-semibold cursor-pointer"
              >
                Limpar Banco
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
