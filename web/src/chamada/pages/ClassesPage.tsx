import { useEffect, useMemo, useState } from 'react';
import {
  Search,
  Users,
  ChevronRight,
  RefreshCw,
  AlertCircle,
  Calendar,
  CheckCircle2
} from 'lucide-react';
import { useApp } from '../context/ChamadaContext';
import { chamadaApi as api } from '../services/chamadaApi';
import { ClassCardsSkeleton } from '../components/Skeletons';
import {
  extractClassPeriod,
  formatFullDateLabel,
  getMonthKeyFromDate,
  getNearestBusinessDay,
  isAeeClass,
  isStudentBlockedOnDate,
  normalizeText,
  PERIOD_ORDER
} from '../utils/dateUtils';

export function ClassesPage() {
  const {
    classes,
    months,
    initialLoading,
    bootstrapping,
    syncingPilot,
    syncError,
    syncPilotNow,
    openClassAttendance
  } = useApp();

  const [search, setSearch] = useState('');
  const [periodFilter, setPeriodFilter] = useState('ALL');
  const [todaySummaryByClass, setTodaySummaryByClass] = useState({});

  const suggestedDate = useMemo(() => getNearestBusinessDay(), []);
  const currentMonthKey = useMemo(() => getMonthKeyFromDate(suggestedDate), [suggestedDate]);
  const monthExists = useMemo(
    () => months.some((m) => m.monthKey === currentMonthKey),
    [months, currentMonthKey]
  );

  // Busca em background quantos presentes cada turma já tem hoje (somente após bootstrap concluir)
  useEffect(() => {
    if (bootstrapping || !monthExists || !currentMonthKey) {
      if (!monthExists || !currentMonthKey) setTodaySummaryByClass({});
      return;
    }

    let cancelled = false;
    api
      .getAllMonthAttendance(currentMonthKey)
      .then((res) => {
        if (cancelled) return;
        const map = {};
        (res?.classes || []).forEach((cls) => {
          if (isAeeClass(cls.className)) return;
          let C = 0;
          let F = 0;
          let A = 0;
          (cls.students || []).forEach((st) => {
            if (isStudentBlockedOnDate(st, suggestedDate)) return;
            const code = st.records?.[suggestedDate] || '';
            if (code === 'C') C++;
            else if (code === 'F') F++;
            else if (code === 'A') A++;
          });
          map[normalizeText(cls.className)] = {
            C,
            F,
            A,
            done: C + F + A > 0
          };
        });
        setTodaySummaryByClass(map);
      })
      .catch(() => {
        // Silencioso: não atrapalha a tela inicial se falhar
      });

    return () => {
      cancelled = true;
    };
  }, [bootstrapping, monthExists, currentMonthKey, suggestedDate]);

  const availablePeriods = useMemo(() => {
    const set = new Set();
    classes.forEach((cls) => set.add(extractClassPeriod(cls.name)));
    return PERIOD_ORDER.filter((p) => set.has(p));
  }, [classes]);

  const filteredClasses = useMemo(() => {
    const q = search.trim().toLowerCase();
    return classes.filter((cls) => {
      if (isAeeClass(cls.name)) return false;
      if (periodFilter !== 'ALL' && extractClassPeriod(cls.name) !== periodFilter) {
        return false;
      }
      if (q && !cls.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [classes, search, periodFilter]);

  return (
    <div className="space-y-5">
      {/* Cabeçalho minimalista */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Turmas</h1>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-slate-200/80 text-xs font-medium text-slate-600 shadow-sm">
            <Calendar className="w-3.5 h-3.5 text-slate-400" />
            <span className="capitalize">{formatFullDateLabel(suggestedDate)}</span>
          </span>
        </div>

        {syncingPilot && (
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 border border-blue-200/80 text-blue-700 text-xs font-semibold">
            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            <span>Atualizando</span>
          </div>
        )}
      </div>

      {/* Filtros por Período + Busca */}
      {!initialLoading && classes.length > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          {availablePeriods.length > 1 && (
            <div className="inline-flex flex-wrap items-center gap-1 bg-white p-1 rounded-xl border border-slate-200/80 shadow-sm self-start">
              <button
                type="button"
                onClick={() => setPeriodFilter('ALL')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                  periodFilter === 'ALL'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Todas
              </button>
              {availablePeriods.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPeriodFilter(p)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                    periodFilter === p
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          )}

          {classes.length > 4 && (
            <div className="relative flex-1 max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar turma..."
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200/80 bg-white text-slate-900 text-sm font-medium shadow-sm focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-400"
              />
            </div>
          )}
        </div>
      )}

      {/* Erro */}
      {syncError && !initialLoading && classes.length === 0 && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-red-800 text-sm font-medium">
            <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
            <span>{syncError}</span>
          </div>
          <button
            type="button"
            onClick={() => syncPilotNow({ silent: false })}
            className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold shrink-0"
          >
            Tentar novamente
          </button>
        </div>
      )}

      {/* Grid de Turmas */}
      {initialLoading ? (
        <ClassCardsSkeleton count={6} />
      ) : filteredClasses.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-10 text-center space-y-3">
          <Users className="w-9 h-9 text-slate-300 mx-auto" />
          <p className="text-sm font-semibold text-slate-600">Nenhuma turma encontrada.</p>
          {(search || periodFilter !== 'ALL') && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setPeriodFilter('ALL');
              }}
              className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold"
            >
              Limpar filtros
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {filteredClasses.map((cls) => {
            const period = extractClassPeriod(cls.name);
            const activeCount = Math.max(0, (cls.studentCount || 0) - (cls.movedCount || 0));
            const todayInfo = todaySummaryByClass[normalizeText(cls.name)];

            return (
              <button
                key={cls.name}
                type="button"
                onClick={() => openClassAttendance(cls.name)}
                className="group text-left bg-white hover:border-slate-300 rounded-2xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:shadow-md p-4 sm:p-5 transition active:scale-[0.99] focus:outline-none focus:ring-2 focus:ring-slate-900/20"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1.5">
                    {period !== 'Outros' && (
                      <span className="inline-block px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[11px] font-semibold">
                        {period}
                      </span>
                    )}
                    <h2 className="text-base sm:text-lg font-bold text-slate-900 truncate">
                      {cls.name}
                    </h2>
                  </div>

                  <div className="w-9 h-9 rounded-xl bg-slate-50 group-hover:bg-slate-900 group-hover:text-white text-slate-400 flex items-center justify-center shrink-0 transition">
                    <ChevronRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
                  {todayInfo?.done ? (
                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 font-bold">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {todayInfo.C} {todayInfo.C === 1 ? 'presente' : 'presentes'}
                      </span>
                    </span>
                  ) : (
                    <span className="font-semibold text-slate-500">{activeCount} ativos</span>
                  )}

                  <span className="text-slate-400 font-medium truncate">
                    {todayInfo?.done
                      ? `${todayInfo.F}F • ${todayInfo.A}A`
                      : `${cls.studentCount} total${cls.movedCount > 0 ? ` • ${cls.movedCount} mov.` : ''}`}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
