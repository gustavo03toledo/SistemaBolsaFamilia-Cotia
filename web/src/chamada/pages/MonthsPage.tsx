import { useMemo, useState } from 'react';
import {
  CalendarPlus,
  ExternalLink,
  Loader2,
  CalendarRange,
  CalendarOff,
  Table2,
  RefreshCw,
  Trash2,
  Building2,
  Users,
  Clock,
  Plus
} from 'lucide-react';
import { useApp } from '../context/ChamadaContext';
import { useToast } from '../context/ToastContext';
import { chamadaApi as api } from '../services/chamadaApi';
import { ConfirmModal } from '../components/ConfirmModal';
import {
  formatDateBr,
  formatMonthLabel,
  getMonthKeyFromDate,
  getNearestBusinessDay,
  getTodayIso,
  isWeekend
} from '../utils/dateUtils';
import {
  ehMesHistorico,
  traduzirErroChamadaParaEscola
} from '../../services/chamadaHelpers';

const QUICK_REASONS = [
  'Feriado',
  'Ponto Facultativo',
  'Reunião Pedagógica',
  'Conselho de Classe'
];

export function MonthsPage() {
  const {
    config,
    months,
    classes,
    noClassDays,
    refreshMonths,
    refreshNoClassDays,
    openMonthlyGrid
  } = useApp();
  const { toast } = useToast();

  // Estado: Gerar Novo Mês
  const [newMonthKey, setNewMonthKey] = useState(() => getMonthKeyFromDate(getTodayIso()));
  const [creatingMonth, setCreatingMonth] = useState(false);
  const [syncingMonthKey, setSyncingMonthKey] = useState('');
  const [yearFilter, setYearFilter] = useState('ALL');

  // Estado: Dias Sem Aula
  const [ncDate, setNcDate] = useState(() => getNearestBusinessDay(getTodayIso()));
  const [ncScope, setNcScope] = useState('GERAL');
  const [ncPeriod, setNcPeriod] = useState('Manhã');
  const [ncClassName, setNcClassName] = useState('');
  const [ncReason, setNcReason] = useState('');
  const [savingNoClass, setSavingNoClass] = useState(false);

  // Filtros de Dias Sem Aula
  const [filterMonth, setFilterMonth] = useState('ALL');
  const [filterScope, setFilterScope] = useState('ALL');
  const [itemToRemove, setItemToRemove] = useState(null);

  const todayIso = useMemo(() => getTodayIso(), []);
  const isSelectedNewMonthHistorical = useMemo(
    () => ehMesHistorico(newMonthKey, todayIso),
    [newMonthKey, todayIso]
  );

  const monthExistsAlready = useMemo(
    () => months.some((m: any) => m.monthKey === newMonthKey),
    [months, newMonthKey]
  );

  const availableYears = useMemo(() => {
    const set = new Set<string>();
    months.forEach((m) => {
      if (m.monthKey) set.add(String(m.monthKey).substring(0, 4));
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [months]);

  const visibleMonths = useMemo(() => {
    if (yearFilter === 'ALL') return months;
    return months.filter((m) => m.monthKey.startsWith(yearFilter));
  }, [months, yearFilter]);

  const availableNoClassMonths = useMemo(() => {
    const set = new Set<string>(months.map((m) => String(m.monthKey)));
    noClassDays.forEach((nc) => {
      if (nc.monthKey) set.add(String(nc.monthKey));
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [months, noClassDays]);

  const filteredNoClassDays = useMemo(() => {
    return noClassDays.filter((item) => {
      if (filterMonth !== 'ALL' && item.monthKey !== filterMonth) return false;
      if (filterScope !== 'ALL' && item.scope !== filterScope) return false;
      return true;
    });
  }, [noClassDays, filterMonth, filterScope]);

  async function handleCreateMonth(e: any) {
    e.preventDefault();
    if (!newMonthKey) return;
    if (isSelectedNewMonthHistorical) {
      toast.info('Meses anteriores ficam em modo somente leitura.');
      return;
    }
    if (monthExistsAlready) {
      toast.warning(`O mês ${formatMonthLabel(newMonthKey)} já foi aberto.`);
      return;
    }

    setCreatingMonth(true);
    try {
      const res = await api.createMonth(newMonthKey, { syncPilot: true });
      await refreshMonths();
      const linkedCerts = res?.appliedCertificatesCount || 0;
      toast.success(
        linkedCerts > 0
          ? `${formatMonthLabel(newMonthKey)} aberto com ${res?.classesCreated ?? classes.length} turmas e ${linkedCerts} ${linkedCerts === 1 ? 'atestado vinculado' : 'atestados vinculados'}!`
          : `${formatMonthLabel(newMonthKey)} aberto com ${res?.classesCreated ?? classes.length} turmas!`
      );
    } catch (err: any) {
      toast.error(traduzirErroChamadaParaEscola(err));
    } finally {
      setCreatingMonth(false);
    }
  }

  async function handleSyncMonthStudents(monthKey: string) {
    setSyncingMonthKey(monthKey);
    try {
      await api.syncMonthStudents(monthKey);
      toast.success(`Alunos e movimentações atualizados em ${formatMonthLabel(monthKey)}.`);
    } catch (err: any) {
      toast.error(traduzirErroChamadaParaEscola(err));
    } finally {
      setSyncingMonthKey('');
    }
  }

  async function handleAddNoClassDay(e) {
    e.preventDefault();
    if (!ncDate) {
      toast.warning('Escolha uma data.');
      return;
    }
    if (isWeekend(ncDate)) {
      toast.warning('Fins de semana já não têm aula. Escolha um dia útil.');
      return;
    }
    if (!ncReason.trim()) {
      toast.warning('Informe o motivo do Dia Sem Aula.');
      return;
    }
    if (ncScope === 'TURMA' && !ncClassName) {
      toast.warning('Selecione a turma.');
      return;
    }

    setSavingNoClass(true);
    try {
      await api.setNoClassDay({
        date: ncDate,
        scope: ncScope,
        className: ncScope === 'TURMA' ? ncClassName : '',
        period: ncScope === 'PERIODO' ? ncPeriod : '',
        reason: ncReason.trim()
      });
      await refreshNoClassDays();
      setNcReason('');
      toast.success('Dia Sem Aula salvo com sucesso.');
    } catch (err) {
      toast.error(err.message || 'Erro ao salvar Dia Sem Aula.');
    } finally {
      setSavingNoClass(false);
    }
  }

  async function handleConfirmRemoveNoClass() {
    if (!itemToRemove?.id) return;
    try {
      await api.removeNoClassDay({ id: itemToRemove.id });
      await refreshNoClassDays();
      toast.success('Dia Sem Aula removido.');
      setItemToRemove(null);
    } catch (err) {
      toast.error(err.message || 'Erro ao remover Dia Sem Aula.');
    }
  }

  return (
    <div className="space-y-8">
      {/* Cabeçalho */}
      <h1 className="text-2xl font-bold tracking-tight text-slate-900">Meses & Calendário</h1>

      {/* SEÇÃO 1: GERAR NOVO MÊS */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-slate-700 font-bold text-sm">
            <CalendarRange className="w-4 h-4 text-slate-500" />
            <h2>Planilhas Mensais</h2>
          </div>

          {availableYears.length > 1 && (
            <div className="inline-flex flex-wrap rounded-xl border border-slate-200 bg-white p-0.5 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setYearFilter('ALL')}
                className={`px-2.5 py-1 rounded-lg transition ${
                  yearFilter === 'ALL' ? 'bg-slate-900 text-white' : 'text-slate-600'
                }`}
              >
                Todos
              </button>
              {availableYears.map((yr) => (
                <button
                  key={yr}
                  type="button"
                  onClick={() => setYearFilter(yr)}
                  className={`px-2.5 py-1 rounded-lg transition ${
                    yearFilter === yr ? 'bg-slate-900 text-white' : 'text-slate-600'
                  }`}
                >
                  {yr}
                </button>
              ))}
            </div>
          )}
        </div>

        <form
          onSubmit={handleCreateMonth}
          className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-3"
        >
          <div className="flex flex-col sm:flex-row sm:items-end gap-3">
            <div className="flex-1 sm:max-w-xs">
              <label className="block text-xs font-medium text-slate-500 mb-1">Mês</label>
              <input
                type="month"
                value={newMonthKey}
                onChange={(e) => setNewMonthKey(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50/70 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                required
              />
            </div>

            <button
              type="submit"
              disabled={creatingMonth || monthExistsAlready || isSelectedNewMonthHistorical}
              title={
                isSelectedNewMonthHistorical
                  ? 'Meses anteriores ficam em modo somente leitura'
                  : monthExistsAlready
                  ? 'Este mês já foi aberto'
                  : undefined
              }
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed text-white text-xs font-bold transition cursor-pointer"
            >
              {creatingMonth ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <CalendarPlus className="w-4 h-4" />
              )}
              <span>
                {creatingMonth
                  ? 'Abrindo mês...'
                  : isSelectedNewMonthHistorical
                  ? 'Mês histórico (somente leitura)'
                  : monthExistsAlready
                  ? 'Mês já aberto'
                  : `Abrir ${formatMonthLabel(newMonthKey)}`}
              </span>
            </button>
          </div>

          {creatingMonth && (
            <div className="rounded-xl bg-blue-50 border border-blue-200/80 px-3 py-2 text-xs font-medium text-blue-800 flex items-center gap-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              <span>Criando planilha e abas das turmas...</span>
            </div>
          )}
        </form>

        {/* Lista de Meses Criados */}
        {visibleMonths.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-2">
            <CalendarRange className="w-9 h-9 text-slate-300 mx-auto" />
            <p className="text-sm font-bold text-slate-700">Nenhum mês gerado ainda.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {visibleMonths.map((m: any) => {
              const isSyncingThis = syncingMonthKey === m.monthKey;
              const isHistorical = ehMesHistorico(m.monthKey, todayIso);
              return (
                <div
                  key={m.monthKey}
                  className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-base font-extrabold text-slate-900">{m.label}</h3>
                      <p className="text-xs text-slate-500 font-medium">
                        {isHistorical ? 'Consulta histórica (somente leitura)' : 'Mês ativo'}
                      </p>
                    </div>
                    {isHistorical && (
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-xs font-semibold">
                        Somente leitura
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => openMonthlyGrid(m.monthKey)}
                      className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold transition cursor-pointer"
                    >
                      <Table2 className="w-3.5 h-3.5" />
                      <span>Ver Grade</span>
                    </button>

                    {m.spreadsheetUrl && (
                      <a
                        href={m.spreadsheetUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition"
                      >
                        <span>Planilha</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}

                    {!isHistorical && (
                      <button
                        type="button"
                        onClick={() => handleSyncMonthStudents(m.monthKey)}
                        disabled={isSyncingThis}
                        title="Atualizar novos alunos e movimentações da Lista Piloto neste mês"
                        className="sm:ml-auto min-h-[40px] inline-flex items-center gap-1 px-2.5 py-2 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 text-xs font-semibold transition disabled:opacity-50 cursor-pointer"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${isSyncingThis ? 'animate-spin' : ''}`} />
                        <span>Atualizar alunos</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* SEÇÃO 2: DIAS SEM AULA */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-slate-900 font-extrabold text-base">
            <CalendarOff className="w-5 h-5 text-amber-600" />
            <h2>Dias Sem Aula</h2>
          </div>

          {/* Filtros */}
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={filterMonth}
              onChange={(e) => setFilterMonth(e.target.value)}
              className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700"
            >
              <option value="ALL">Todos os meses</option>
              {availableNoClassMonths.map((mk) => (
                <option key={mk} value={mk}>
                  {formatMonthLabel(mk)}
                </option>
              ))}
            </select>

            <div className="inline-flex rounded-xl border border-slate-200 bg-white p-0.5 text-xs font-bold">
              {[
                { id: 'ALL', label: 'Todos' },
                { id: 'GERAL', label: 'Geral' },
                { id: 'PERIODO', label: 'Período' },
                { id: 'TURMA', label: 'Turma' }
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setFilterScope(opt.id)}
                  className={`px-2.5 py-1 rounded-lg transition ${
                    filterScope === opt.id
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Formulário de Novo Dia Sem Aula */}
        <form
          onSubmit={handleAddNoClassDay}
          className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-sm space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase mb-1">
                Data
              </label>
              <input
                type="date"
                value={ncDate}
                onChange={(e) => setNcDate(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase mb-1">
                Escopo
              </label>
              <select
                value={ncScope}
                onChange={(e) => {
                  setNcScope(e.target.value);
                  if (e.target.value === 'TURMA' && !ncClassName && classes.length > 0) {
                    setNcClassName(classes[0].name);
                  }
                }}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
              >
                <option value="GERAL">Geral (Escola toda)</option>
                <option value="PERIODO">Período (Manhã / Tarde...)</option>
                <option value="TURMA">Turma específica</option>
              </select>
            </div>

            {ncScope === 'PERIODO' && (
              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase mb-1">
                  Período
                </label>
                <select
                  value={ncPeriod}
                  onChange={(e) => setNcPeriod(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                  required
                >
                  <option value="Manhã">Manhã</option>
                  <option value="Tarde">Tarde</option>
                  <option value="Noite">Noite</option>
                  <option value="Integral">Integral</option>
                </select>
              </div>
            )}

            {ncScope === 'TURMA' && (
              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase mb-1">
                  Turma
                </label>
                <select
                  value={ncClassName}
                  onChange={(e) => setNcClassName(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                  required
                >
                  {classes.map((cls) => (
                    <option key={cls.name} value={cls.name}>
                      {cls.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className={ncScope === 'GERAL' ? 'lg:col-span-2' : ''}>
              <label className="block text-xs font-bold text-slate-500 uppercase mb-1">
                Motivo
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={ncReason}
                  onChange={(e) => setNcReason(e.target.value)}
                  placeholder="Ex: Feriado, Reunião Pedagógica..."
                  maxLength={80}
                  className="flex-1 min-w-0 px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  required
                />
                <button
                  type="submit"
                  disabled={savingNoClass}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white text-sm font-bold shrink-0 transition"
                >
                  {savingNoClass ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Plus className="w-4 h-4" />
                  )}
                  <span>Adicionar</span>
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {QUICK_REASONS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setNcReason(preset)}
                className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition"
              >
                {preset}
              </button>
            ))}
          </div>
        </form>

        {/* Lista de Dias Sem Aula */}
        {filteredNoClassDays.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center text-sm text-slate-500 font-medium">
            Nenhum dia sem aula cadastrado para este filtro.
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100 shadow-sm overflow-hidden">
            {filteredNoClassDays.map((item) => (
              <div
                key={item.id}
                className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/70 transition"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="px-2.5 py-1 rounded-lg bg-amber-100 text-amber-900 text-xs font-extrabold shrink-0">
                    {formatDateBr(item.date)}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900 truncate">{item.reason}</p>
                    <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                      {item.scope === 'GERAL' ? (
                        <>
                          <Building2 className="w-3.5 h-3.5 text-slate-400" />
                          <span>Escola toda (Geral)</span>
                        </>
                      ) : item.scope === 'PERIODO' ? (
                        <>
                          <Clock className="w-3.5 h-3.5 text-amber-500" />
                          <span>Período: {item.period || item.className}</span>
                        </>
                      ) : (
                        <>
                          <Users className="w-3.5 h-3.5 text-slate-400" />
                          <span>Turma: {item.className}</span>
                        </>
                      )}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setItemToRemove(item)}
                  className="p-2 rounded-xl text-slate-400 hover:text-red-600 hover:bg-red-50 transition shrink-0"
                  title="Remover Dia Sem Aula"
                  aria-label="Remover Dia Sem Aula"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      <ConfirmModal
        open={!!itemToRemove}
        title="Remover Dia Sem Aula"
        description={
          itemToRemove
            ? `Deseja remover "${itemToRemove.reason}" do dia ${formatDateBr(itemToRemove.date)}? A chamada voltará a ficar liberada nessa data.`
            : ''
        }
        confirmLabel="Remover"
        cancelLabel="Cancelar"
        danger
        onConfirm={handleConfirmRemoveNoClass}
        onCancel={() => setItemToRemove(null)}
      />
    </div>
  );
}
