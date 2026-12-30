import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Search,
  Users,
  ChevronRight,
  RefreshCw,
  AlertCircle,
  Calendar,
  CheckCircle2,
  Clock,
  CalendarOff,
  Loader2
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
  PERIOD_ORDER
} from '../utils/dateUtils';
import {
  calcularStatusDiarioTurmas,
  classificarEstadoDiaAula,
  formatarNomeTurmaPadronizado,
  normalizarChaveTurmaChamada,
  traduzirErroChamadaParaEscola
} from '../../services/chamadaHelpers';

export function ClassesPage() {
  const {
    classes,
    months,
    noClassDays,
    initialLoading,
    bootstrapping,
    loadingMessage,
    syncingPilot,
    syncError,
    retryBootstrap,
    syncPilotNow,
    openClassAttendance,
    escolaAtivaNome,
    anoAtivoSistema
  } = useApp();

  const [search, setSearch] = useState('');
  const [periodFilter, setPeriodFilter] = useState('ALL');
  const [monthAttendanceClasses, setMonthAttendanceClasses] = useState<any[] | null>(null);
  const [loadingTodayStatus, setLoadingTodayStatus] = useState<boolean>(false);
  const [todayStatusError, setTodayStatusError] = useState<string>('');

  const suggestedDate = useMemo(() => getNearestBusinessDay(), []);
  const currentMonthKey = useMemo(() => getMonthKeyFromDate(suggestedDate), [suggestedDate]);
  const monthExists = useMemo(
    () => months.some((m: any) => m.monthKey === currentMonthKey),
    [months, currentMonthKey]
  );

  const estadoDiaGeral = useMemo(
    () => classificarEstadoDiaAula(suggestedDate, noClassDays, ''),
    [suggestedDate, noClassDays]
  );

  const carregarResumoHoje = useCallback(async () => {
    if (bootstrapping) return;
    if (!monthExists || !currentMonthKey) {
      setMonthAttendanceClasses([]);
      setTodayStatusError('');
      setLoadingTodayStatus(false);
      return;
    }

    setLoadingTodayStatus(true);
    setTodayStatusError('');
    try {
      const res = await api.getAllMonthAttendance(currentMonthKey);
      setMonthAttendanceClasses(res?.classes || []);
      setTodayStatusError('');
    } catch (err: any) {
      setMonthAttendanceClasses(null);
      setTodayStatusError(traduzirErroChamadaParaEscola(err));
    } finally {
      setLoadingTodayStatus(false);
    }
  }, [bootstrapping, monthExists, currentMonthKey]);

  useEffect(() => {
    carregarResumoHoje();
  }, [carregarResumoHoje]);

  const resumoDiario = useMemo(
    () =>
      calcularStatusDiarioTurmas({
        classes,
        monthAttendanceClasses,
        dateIso: suggestedDate,
        noClassDays
      }),
    [classes, monthAttendanceClasses, suggestedDate, noClassDays]
  );

  const availablePeriods = useMemo(() => {
    const set = new Set<string>();
    classes.forEach((cls: any) => set.add(extractClassPeriod(cls.name)));
    return PERIOD_ORDER.filter((p) => set.has(p));
  }, [classes]);

  const filteredClasses = useMemo(() => {
    const q = normalizarChaveTurmaChamada(search);
    return classes.filter((cls: any) => {
      if (isAeeClass(cls.name)) return false;
      if (periodFilter !== 'ALL' && extractClassPeriod(cls.name) !== periodFilter) {
        return false;
      }
      if (q && !normalizarChaveTurmaChamada(cls.name).includes(q)) return false;
      return true;
    });
  }, [classes, search, periodFilter]);

  const aguardandoResumoHoje =
    bootstrapping ||
    loadingTodayStatus ||
    (monthExists && monthAttendanceClasses === null && !todayStatusError);

  const statusHojeDisponivel = !aguardandoResumoHoje && monthAttendanceClasses !== null;

  return (
    <div className="space-y-5">
      {/* Cabeçalho limpo */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Chamada Escolar</h1>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-slate-200 text-xs font-semibold text-slate-700 shadow-xs">
              <Calendar className="w-3.5 h-3.5 text-sky-600" />
              <span className="capitalize">{formatFullDateLabel(suggestedDate)}</span>
            </span>
          </div>
          <p className="text-xs text-slate-500">
            {escolaAtivaNome} • Ano letivo {anoAtivoSistema}
          </p>
        </div>

        {syncingPilot && (
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-sky-50 border border-sky-200 text-sky-800 text-xs font-semibold">
            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            <span>Atualizando turmas...</span>
          </div>
        )}
      </div>

      {/* Estado de Recesso / Feriado / Sem Aula do Dia (sem erro vermelho) */}
      {!initialLoading && estadoDiaGeral.tipo === 'SEM_AULA' && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 flex items-center gap-3">
          <CalendarOff className="w-5 h-5 text-amber-700 shrink-0" />
          <div className="text-xs sm:text-sm text-amber-950">
            <span className="font-bold">{estadoDiaGeral.rotulo}:</span> {estadoDiaGeral.motivo}.
            Não há chamada obrigatória para a escola hoje.
          </div>
        </div>
      )}

      {/* Resumo do Dia (somente após carregar sem contador zerado transitório) */}
      {!initialLoading && classes.length > 0 && estadoDiaGeral.tipo === 'AULA' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {aguardandoResumoHoje ? (
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
              <Loader2 className="w-4 h-4 text-sky-600 animate-spin" />
              <span>Verificando quais turmas já fizeram a chamada hoje...</span>
            </div>
          ) : todayStatusError ? (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 w-full">
              <div className="flex items-center gap-2 text-xs text-amber-900 font-medium">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>Não foi possível consultar o resumo de hoje. {todayStatusError}</span>
              </div>
              <button
                type="button"
                onClick={carregarResumoHoje}
                className="min-h-[40px] px-3.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold shrink-0 cursor-pointer"
              >
                Tentar novamente
              </button>
            </div>
          ) : (
            <>
              <div className="space-y-0.5">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Resumo de Hoje
                </div>
                <div className="text-sm font-bold text-slate-900">
                  {resumoDiario.turmasFeitas} de {resumoDiario.totalTurmas}{' '}
                  {resumoDiario.totalTurmas === 1 ? 'turma' : 'turmas'} com chamada feita hoje
                  {resumoDiario.turmasPendentes > 0 && (
                    <span className="text-amber-700">
                      {' '}
                      • {resumoDiario.turmasPendentes}{' '}
                      {resumoDiario.turmasPendentes === 1 ? 'pendente' : 'pendentes'}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                <span className="px-2.5 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800">
                  Presentes: {resumoDiario.presentesHoje}
                </span>
                <span className="px-2.5 py-1.5 rounded-xl bg-red-50 border border-red-200 text-red-800">
                  Faltas: {resumoDiario.faltasHoje}
                </span>
                <span className="px-2.5 py-1.5 rounded-xl bg-blue-50 border border-blue-200 text-blue-800">
                  Atestados: {resumoDiario.atestadosHoje}
                </span>
              </div>
            </>
          )}
        </div>
      )}

      {/* Filtros por Período + Busca */}
      {!initialLoading && classes.length > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          {availablePeriods.length > 1 && (
            <div className="inline-flex flex-wrap items-center gap-1 bg-white p-1 rounded-xl border border-slate-200 shadow-xs self-start">
              <button
                type="button"
                onClick={() => setPeriodFilter('ALL')}
                className={`min-h-[40px] px-3.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  periodFilter === 'ALL'
                    ? 'bg-sky-600 text-white'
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
                  className={`min-h-[40px] px-3.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                    periodFilter === p
                      ? 'bg-sky-600 text-white'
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
                className="w-full min-h-[44px] pl-10 pr-4 py-2 rounded-xl border border-slate-200 bg-white text-slate-900 text-sm font-medium shadow-xs focus:outline-none focus:ring-2 focus:ring-sky-500/25 focus:border-sky-500"
              />
            </div>
          )}
        </div>
      )}

      {/* Erro com linguagem simples e botão Tentar novamente (aparece sempre que houver falha) */}
      {syncError && !initialLoading && (
        <div
          role="alert"
          className="rounded-2xl border border-red-200 bg-red-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 text-red-900 text-xs sm:text-sm font-medium">
            <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
            <span>{syncError}</span>
          </div>
          <button
            type="button"
            onClick={() => retryBootstrap()}
            className="min-h-[44px] px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold shrink-0 cursor-pointer"
          >
            Tentar novamente
          </button>
        </div>
      )}

      {/* Carregamento inicial com texto de estado explícito (nunca silencioso/infinito) */}
      {initialLoading ? (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 px-4 py-3 flex items-center gap-2.5 text-xs sm:text-sm font-semibold text-slate-700">
            <Loader2 className="w-4 h-4 text-sky-600 animate-spin shrink-0" />
            <span>{loadingMessage || 'Carregando turmas da escola...'}</span>
          </div>
          <ClassCardsSkeleton count={6} />
        </div>
      ) : filteredClasses.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 sm:p-10 text-center space-y-3">
          <Users className="w-10 h-10 text-slate-300 mx-auto" />
          <h2 className="text-base font-bold text-slate-800">
            {search || periodFilter !== 'ALL'
              ? 'Nenhuma turma corresponde ao filtro.'
              : `Nenhuma turma carregada para ${anoAtivoSistema}.`}
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto">
            {search || periodFilter !== 'ALL'
              ? 'Limpe o filtro de turno ou a busca para ver todas as turmas da escola.'
              : 'Vincule a pasta das Listas Piloto em Configurações ou clique em Atualizar Turmas para carregar as salas deste ano.'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            {search || periodFilter !== 'ALL' ? (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setPeriodFilter('ALL');
                }}
                className="min-h-[44px] px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold cursor-pointer"
              >
                Limpar filtros
              </button>
            ) : (
              <button
                type="button"
                onClick={() => syncPilotNow({ silent: false })}
                disabled={syncingPilot}
                className="min-h-[44px] px-5 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:bg-slate-200 disabled:text-slate-500 text-white text-xs font-bold cursor-pointer"
              >
                Atualizar Turmas
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {filteredClasses.map((cls: any) => {
            const period = extractClassPeriod(cls.name);
            const chave = normalizarChaveTurmaChamada(cls.name);
            const statusTurma = resumoDiario.porTurma[chave];
            const ativos = statusTurma?.ativos ?? Math.max(0, (cls.studentCount || 0) - (cls.movedCount || 0));
            const total = statusTurma?.total ?? (cls.studentCount || ativos);
            const mov = statusTurma?.movimentados ?? (cls.movedCount || 0);

            return (
              <button
                key={cls.name}
                type="button"
                onClick={() => openClassAttendance(cls.name)}
                className="group min-h-[116px] text-left bg-white hover:border-sky-300 rounded-2xl border border-slate-200 shadow-xs hover:shadow-md p-4 sm:p-5 transition active:scale-[0.99] focus:outline-none focus:ring-2 focus:ring-sky-500/30 cursor-pointer"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {period !== 'Outros' && (
                        <span className="inline-block px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-xs font-semibold">
                          {period}
                        </span>
                      )}

                      {/* Selo claro de status de hoje (nunca exibe contador zerado transitório) */}
                      {statusTurma?.statusDia === 'SEM_AULA' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 text-xs font-bold">
                          <CalendarOff className="w-3.5 h-3.5" />
                          <span>{statusTurma.rotuloSemAula || 'Sem aula'}</span>
                        </span>
                      ) : statusTurma?.statusDia === 'FIM_DE_SEMANA' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-xs font-semibold">
                          Fim de semana
                        </span>
                      ) : aguardandoResumoHoje ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-500 text-xs font-medium">
                          Verificando hoje...
                        </span>
                      ) : statusHojeDisponivel && statusTurma?.statusDia === 'FEITA' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          <span>Chamada feita hoje</span>
                        </span>
                      ) : statusHojeDisponivel ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-900 text-xs font-bold">
                          <Clock className="w-3.5 h-3.5 shrink-0" />
                          <span>Pendente hoje</span>
                        </span>
                      ) : null}
                    </div>

                    <h2 className="text-base sm:text-lg font-bold text-slate-900 truncate">
                      {formatarNomeTurmaPadronizado(cls.name)}
                    </h2>
                  </div>

                  <div className="w-11 h-11 rounded-xl bg-slate-50 group-hover:bg-sky-600 group-hover:text-white text-slate-500 flex items-center justify-center shrink-0 transition">
                    <ChevronRight className="w-5 h-5 group-hover:translate-x-0.5 transition-transform" />
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
                  {statusHojeDisponivel && statusTurma?.statusDia === 'FEITA' ? (
                    <span className="font-bold text-emerald-700">
                      {statusTurma.C} {statusTurma.C === 1 ? 'presente' : 'presentes'} •{' '}
                      {statusTurma.F}F • {statusTurma.A}A
                    </span>
                  ) : (
                    <span className="font-semibold text-slate-700">{ativos} alunos ativos</span>
                  )}

                  <span className="text-slate-500 font-medium truncate">
                    {total} total{mov > 0 ? ` • ${mov} mov.` : ''}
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
