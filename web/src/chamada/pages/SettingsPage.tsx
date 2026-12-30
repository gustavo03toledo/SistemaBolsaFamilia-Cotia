import { useEffect, useState } from 'react';
import {
  FolderOpen,
  Save,
  RefreshCw,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Database,
  Calendar
} from 'lucide-react';
import { useApp } from '../context/ChamadaContext';
import { useToast } from '../context/ToastContext';
import { chamadaApi as api } from '../services/chamadaApi';
import { AjudaConfigFlutuante } from '../../components/AjudaConfigFlutuante';

function isValidDriveFolderInput(value) {
  const trimmed = String(value || '').trim();
  if (!trimmed) return false;
  if (/\/folders\/([a-zA-Z0-9_-]{15,})/.test(trimmed)) return true;
  if (/[?&]id=([a-zA-Z0-9_-]{15,})/.test(trimmed)) return true;
  if (/^[a-zA-Z0-9_-]{15,}$/.test(trimmed)) return true;
  return false;
}

export function SettingsPage() {
  const {
    config,
    classes,
    lastSyncedAt,
    syncingPilot,
    syncPilotNow,
    refreshConfig
  } = useApp();
  const { toast } = useToast();

  const [pilotFolderUrl, setPilotFolderUrl] = useState('');
  const [outputFolderUrl, setOutputFolderUrl] = useState('');
  const [pilotYear, setPilotYear] = useState(String(new Date().getFullYear()));
  const [saving, setSaving] = useState(false);
  const [ajudaAbertaId, setAjudaAbertaId] = useState<string | null>(null);
  const toggleAjuda = (id: string) =>
    setAjudaAbertaId((atual) => (atual === id ? null : id));

  useEffect(() => {
    if (config) {
      setPilotFolderUrl(config.pilotFolderUrl || '');
      setOutputFolderUrl(config.outputFolderUrl || '');
      setPilotYear(config.pilotYear || String(new Date().getFullYear()));
    }
  }, [config]);

  const pilotValid = isValidDriveFolderInput(pilotFolderUrl);
  const outputValid = isValidDriveFolderInput(outputFolderUrl);
  const yearValid = /^20\d{2}$/.test(String(pilotYear).trim());

  const hasChanges =
    (config?.pilotFolderUrl || '') !== pilotFolderUrl.trim() ||
    (config?.outputFolderUrl || '') !== outputFolderUrl.trim() ||
    String(config?.pilotYear || '') !== String(pilotYear).trim();

  async function handleSave(e) {
    e.preventDefault();
    if (!pilotValid) {
      toast.warning('Cole um link válido da pasta da Lista Piloto no Google Drive.');
      return;
    }
    if (!outputValid) {
      toast.warning('Cole um link válido da pasta onde as chamadas serão salvas.');
      return;
    }
    if (!yearValid) {
      toast.warning('Informe um ano letivo válido (ex: 2026 ou 2027).');
      return;
    }

    setSaving(true);
    try {
      await api.saveConfig({
        pilotFolderUrl: pilotFolderUrl.trim(),
        outputFolderUrl: outputFolderUrl.trim(),
        pilotYear: String(pilotYear).trim()
      });
      await refreshConfig();
      toast.success('Configurações salvas com sucesso!');
      // Já sincroniza as turmas da nova pasta automaticamente
      await syncPilotNow({ silent: false });
    } catch (err) {
      toast.error(err.message || 'Não foi possível salvar os links. Verifique o acesso às pastas.');
    } finally {
      setSaving(false);
    }
  }

  const lastSyncFormatted = lastSyncedAt
    ? new Date(lastSyncedAt).toLocaleString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      })
    : 'Ainda não sincronizado';

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Ajustes</h1>
        <AjudaConfigFlutuante
          id="chamada-ajustes"
          abertoId={ajudaAbertaId}
          onToggle={toggleAjuda}
          titulo="Ajustes da Chamada Escolar"
          oqueConfigurar="Informe o link da Pasta da Lista Piloto (de onde vêm turmas e alunos), a Pasta das Chamadas (onde são gravadas as planilhas mensais e atestados) e o Ano Letivo."
          oqueFaz="Conecta a Chamada Escolar às mesmas Listas Piloto do sistema, permitindo registrar frequência diária, dias sem aula e atestados médicos que também aparecem como aviso informativo no Bolsa Família."
          dica="Esses links também ficam sincronizados na tela central de Configurações."
        />
      </div>

      {/* Formulário de Links do Drive */}
      <form
        onSubmit={handleSave}
        className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-5"
      >
        {/* Pasta da Lista Piloto */}
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <FolderOpen className="w-4 h-4 text-blue-600 shrink-0" />
              <span>Pasta da Lista Piloto</span>
            </label>
            {config?.pilotFolderUrl && (
              <a
                href={config.pilotFolderUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 py-1 px-1.5 text-xs font-semibold text-blue-600 hover:underline"
              >
                <span>Abrir</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>

          <input
            type="text"
            value={pilotFolderUrl}
            onChange={(e) => setPilotFolderUrl(e.target.value)}
            placeholder="https://drive.google.com/drive/folders/..."
            className={`w-full px-3.5 py-2.5 rounded-xl border text-sm font-medium focus:outline-none focus:ring-2 ${
              pilotFolderUrl && !pilotValid
                ? 'border-red-300 focus:ring-red-500/20 bg-red-50/40'
                : 'border-slate-200 focus:ring-slate-900/15 bg-slate-50/50'
            }`}
            required
          />

          {pilotFolderUrl && !pilotValid && (
            <p className="text-xs font-medium text-red-600 flex items-center gap-1.5">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>Link inválido.</span>
            </p>
          )}
        </div>

        {/* Pasta de Destino */}
        <div className="space-y-1.5 pt-3 border-t border-slate-100">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <FolderOpen className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Pasta das Chamadas</span>
            </label>
            {config?.outputFolderUrl && (
              <a
                href={config.outputFolderUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 py-1 px-1.5 text-xs font-semibold text-emerald-600 hover:underline"
              >
                <span>Abrir</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>

          <input
            type="text"
            value={outputFolderUrl}
            onChange={(e) => setOutputFolderUrl(e.target.value)}
            placeholder="https://drive.google.com/drive/folders/..."
            className={`w-full px-3.5 py-2.5 rounded-xl border text-sm font-medium focus:outline-none focus:ring-2 ${
              outputFolderUrl && !outputValid
                ? 'border-red-300 focus:ring-red-500/20 bg-red-50/40'
                : 'border-slate-200 focus:ring-slate-900/15 bg-slate-50/50'
            }`}
            required
          />

          {outputFolderUrl && !outputValid && (
            <p className="text-xs font-medium text-red-600 flex items-center gap-1.5">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>Link inválido.</span>
            </p>
          )}
        </div>

        {/* Ano Letivo Ativo (protege o histórico de anos anteriores na virada de ano) */}
        <div className="space-y-1.5 pt-3 border-t border-slate-100">
          <label className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <Calendar className="w-4 h-4 text-slate-500" />
            <span>Ano Letivo da Lista Piloto</span>
          </label>
          <input
            type="number"
            min={2020}
            max={2099}
            value={pilotYear}
            onChange={(e) => setPilotYear(e.target.value)}
            className="w-full sm:w-36 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
            required
          />
        </div>

        {/* Botões de Ação */}
        <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => syncPilotNow({ silent: false })}
            disabled={syncingPilot || saving}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-60 text-slate-700 text-xs font-semibold transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncingPilot ? 'animate-spin text-blue-600' : ''}`} />
            <span>{syncingPilot ? 'Sincronizando...' : 'Sincronizar Turmas'}</span>
          </button>

          <button
            type="submit"
            disabled={saving || !pilotValid || !outputValid || !yearValid || !hasChanges}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:bg-slate-200 disabled:text-slate-500 text-white text-xs font-semibold transition"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span>{saving ? 'Salvando...' : 'Salvar'}</span>
          </button>
        </div>
      </form>

      {/* Status da Sincronização e Banco */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div>
            <p className="text-sm font-bold text-slate-900">
              {classes.length} {classes.length === 1 ? 'turma ativa sincronizada' : 'turmas ativas sincronizadas'}
            </p>
            <p className="text-xs text-slate-500 mt-0.5">
              Última atualização: {lastSyncFormatted}
            </p>
          </div>
        </div>

        {config?.dbSpreadsheetUrl && (
          <a
            href={config.dbSpreadsheetUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold shrink-0 transition"
          >
            <Database className="w-3.5 h-3.5" />
            <span>Planilha de Dados</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        )}
      </div>
    </div>
  );
}
