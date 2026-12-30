import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  CheckCheck,
  FileText,
  CalendarOff,
  Save,
  Loader2,
  AlertTriangle,
  CalendarPlus,
  Search,
  Lock,
  Undo2
} from 'lucide-react';
import { chamadaApi as api } from '../services/chamadaApi';
import { useApp } from '../context/ChamadaContext';
import { useToast } from '../context/ToastContext';
import { StudentListSkeleton } from '../components/Skeletons';
import { ConfirmModal } from '../components/ConfirmModal';
import { CertificateModal } from '../components/CertificateModal';
import { NoClassDayModal } from '../components/NoClassDayModal';
import {
  formatDateBr,
  formatFullDateLabel,
  formatMonthLabel,
  formatNoClassScopeLabel,
  getMonthKeyFromDate,
  getNearestBusinessDay,
  getStudentKey,
  getTodayIso,
  isStudentBlockedOnDate,
  isWeekend,
  stepBusinessDay
} from '../utils/dateUtils';
import {
  classificarEstadoDiaAula,
  ehMesHistorico,
  formatarNomeTurmaPadronizado,
  LEGENDA_CODIGOS_CHAMADA,
  LEGENDA_SIGLAS_MOVIMENTACAO,
  normalizarChaveTurmaChamada,
  traduzirErroChamadaParaEscola,
  validarChamadaParaSalvar
} from '../../services/chamadaHelpers';

export function AttendancePage() {
  const { toast } = useToast();
  const {
    classes,
    months,
    noClassDays,
    refreshMonths,
    refreshNoClassDays,
    selectedClassName,
    goBackToClasses
  } = useApp();
  const className = selectedClassName || '';

  const [selectedDate, setSelectedDate] = useState(() => getNearestBusinessDay(getTodayIso()));
  const monthKey = useMemo(() => getMonthKeyFromDate(selectedDate), [selectedDate]);

  const [loadingSheet, setLoadingSheet] = useState(true);
  const [creatingMonth, setCreatingMonth] = useState(false);
  const [saving, setSaving] = useState(false);
  const [monthMissing, setMonthMissing] = useState(false);
  const [loadError, setLoadError] = useState('');

  // Dados da turma/mês carregados do backend
  const [students, setStudents] = useState([]);
  const [savedStatuses, setSavedStatuses] = useState({});
  const [draftStatuses, setDraftStatuses] = useState({});
  const [studentSearch, setStudentSearch] = useState('');

  // Modais
  const [certModalOpen, setCertModalOpen] = useState(false);
  const [noClassModalOpen, setNoClassModalOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<any>(null); // { type: 'back' | 'date', nextDate?: string }
  const [incompleteSaveConfirm, setIncompleteSaveConfirm] = useState<string>('');
  const [showLegendSiglas, setShowLegendSiglas] = useState<boolean>(false);

  const todayIso = useMemo(() => getTodayIso(), []);
  const isHistoricalMonth = useMemo(
    () => ehMesHistorico(monthKey, todayIso),
    [monthKey, todayIso]
  );

  const pilotClass = useMemo(() => {
    const alvo = normalizarChaveTurmaChamada(className);
    return (
      classes.find((c: any) => normalizarChaveTurmaChamada(c.name) === alvo) || null
    );
  }, [classes, className]);

  const weekend = useMemo(() => isWeekend(selectedDate), [selectedDate]);

  const estadoDia = useMemo(
    () => classificarEstadoDiaAula(selectedDate, noClassDays, className),
    [noClassDays, selectedDate, className]
  );

  const noClassEntry = estadoDia.tipo === 'SEM_AULA' ? estadoDia.registro : null;

  const monthExists = useMemo(
    () => months.some((m) => m.monthKey === monthKey),
    [months, monthKey]
  );

  // Detecta alterações não salvas comparando rascunho com salvo
  const hasUnsavedChanges = useMemo(() => {
    const keys = new Set([...Object.keys(savedStatuses), ...Object.keys(draftStatuses)]);
    for (const k of keys) {
      if ((savedStatuses[k] || '') !== (draftStatuses[k] || '')) {
        return true;
      }
    }
    return false;
  }, [savedStatuses, draftStatuses]);

  // Avisa se o usuário tentar fechar/recarregar a aba do navegador sem salvar
  useEffect(() => {
    if (!hasUnsavedChanges) return;
    const handler = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [hasUnsavedChanges]);

  /**
   * Carrega os dados de chamada do mês/turma para a data selecionada.
   */
  const loadAttendanceForMonth = useCallback(
    async (targetMonthKey, targetDate) => {
      if (!className || !targetMonthKey) return;
      setLoadingSheet(true);
      setLoadError('');
      setMonthMissing(false);

      try {
        const data = await api.getAttendance(targetMonthKey, className);
        const list = data?.students || [];
        const dayMap = {};

        list.forEach((st) => {
          dayMap[getStudentKey(st)] = st.records?.[targetDate] || '';
        });

        setStudents(list);
        setSavedStatuses(dayMap);
        setDraftStatuses(dayMap);
      } catch (err: any) {
        if (err?.code === 'MONTH_NOT_FOUND') {
          setMonthMissing(true);
          setLoadError('');
          // Usa os alunos da Lista Piloto apenas para exibir prévia
          setStudents(pilotClass?.students || []);
          setSavedStatuses({});
          setDraftStatuses({});
        } else {
          setLoadError(traduzirErroChamadaParaEscola(err));
        }
      } finally {
        setLoadingSheet(false);
      }
    },
    [className, pilotClass]
  );

  useEffect(() => {
    loadAttendanceForMonth(monthKey, selectedDate);
  }, [monthKey, selectedDate, loadAttendanceForMonth]);

  // Alunos filtrados por busca
  const visibleStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (s) => s.name.toLowerCase().includes(q) || String(s.number).includes(q)
    );
  }, [students, studentSearch]);

  // Contadores em tempo real (barra inferior)
  const summary = useMemo(() => {
    let C = 0;
    let F = 0;
    let A = 0;
    let blocked = 0;
    let pending = 0;

    students.forEach((st) => {
      if (isStudentBlockedOnDate(st, selectedDate)) {
        blocked++;
        return;
      }
      const val = draftStatuses[getStudentKey(st)] || '';
      if (val === 'C') C++;
      else if (val === 'F') F++;
      else if (val === 'A') A++;
      else pending++;
    });

    return { C, F, A, blocked, pending, active: students.length - blocked };
  }, [students, draftStatuses, selectedDate]);

  const isDayLocked =
    weekend || !!noClassEntry || monthMissing || loadingSheet || isHistoricalMonth;

  const validacaoSalvar = useMemo(
    () =>
      validarChamadaParaSalvar({
        students,
        draftStatuses,
        dateIso: selectedDate,
        getStudentKeyFn: getStudentKey
      }),
    [students, draftStatuses, selectedDate]
  );

  const motivoSalvarDesativado = useMemo(() => {
    if (saving) return 'Salvando chamada...';
    if (isHistoricalMonth) return 'Mês histórico em modo somente leitura';
    if (weekend) return 'Não há chamada em fins de semana';
    if (noClassEntry) return 'Dia marcado como sem aula';
    if (monthMissing) return 'O mês precisa ser aberto antes de registrar';
    if (validacaoSalvar.bloqueado) return 'Marque ao menos um aluno ou use "Todos Presentes (C)"';
    return '';
  }, [saving, isHistoricalMonth, weekend, noClassEntry, monthMissing, validacaoSalvar.bloqueado]);

  function requestDateChange(nextDate) {
    if (!nextDate || nextDate === selectedDate) return;
    if (hasUnsavedChanges) {
      setPendingAction({ type: 'date', nextDate });
      return;
    }
    setSelectedDate(nextDate);
  }

  function requestGoBack() {
    if (hasUnsavedChanges) {
      setPendingAction({ type: 'back' });
      return;
    }
    goBackToClasses();
  }

  function confirmPendingAction() {
    const act = pendingAction;
    setPendingAction(null);
    if (!act) return;
    if (act.type === 'back') {
      goBackToClasses();
    } else if (act.type === 'date' && act.nextDate) {
      setSelectedDate(act.nextDate);
    }
  }

  function handleToggleStatus(student, code) {
    if (isDayLocked || isStudentBlockedOnDate(student, selectedDate)) return;
    const key = getStudentKey(student);
    setDraftStatuses((prev) => ({
      ...prev,
      [key]: prev[key] === code ? '' : code
    }));
  }

  function handleMarkAllPresent() {
    if (isDayLocked) return;
    let marked = 0;
    let ignored = 0;
    const next = { ...draftStatuses };

    students.forEach((st) => {
      if (isStudentBlockedOnDate(st, selectedDate)) {
        ignored++;
        return;
      }
      const key = getStudentKey(st);
      // Preserva quem já tem Atestado ('A') para não sobrescrever acidentalmente
      if (next[key] === 'A') return;
      next[key] = 'C';
      marked++;
    });

    setDraftStatuses(next);
    toast.info(
      ignored > 0
        ? `${marked} alunos marcados como Presentes (${ignored} movimentados ignorados).`
        : `${marked} alunos marcados como Presentes.`
    );
  }

  async function executarGravacaoChamada() {
    if (isDayLocked || saving) return;

    const records = students
      .filter((st: any) => !isStudentBlockedOnDate(st, selectedDate))
      .map((st: any) => ({
        studentNumber: st.number,
        studentName: st.name,
        status: draftStatuses[getStudentKey(st)] || ''
      }));

    setSaving(true);
    setLoadError('');
    try {
      const res = await api.saveAttendance({
        monthKey,
        className,
        date: selectedDate,
        records
      });

      setSavedStatuses({ ...draftStatuses });
      toast.success(
        `Chamada salva (${res?.savedCount ?? records.length} registros em ${formatDateBr(selectedDate)}).`
      );
    } catch (err: any) {
      const msg = traduzirErroChamadaParaEscola(err);
      setLoadError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveAttendance() {
    if (isDayLocked || saving) return;

    if (validacaoSalvar.bloqueado) {
      toast.warning(validacaoSalvar.mensagem);
      return;
    }

    if (validacaoSalvar.nivel === 'AVISO_INCOMPLETA') {
      setIncompleteSaveConfirm(validacaoSalvar.mensagem);
      return;
    }

    await executarGravacaoChamada();
  }

  async function handleCreateMonthNow() {
    if (isHistoricalMonth) {
      toast.info('Meses anteriores ficam em modo somente leitura.');
      return;
    }
    setCreatingMonth(true);
    setLoadError('');
    try {
      const res = await api.createMonth(monthKey, { syncPilot: true, returnExisting: true });
      await refreshMonths();
      const linkedCerts = res?.appliedCertificatesCount || 0;
      toast.success(
        linkedCerts > 0
          ? `${formatMonthLabel(monthKey)} aberto (${linkedCerts} ${linkedCerts === 1 ? 'atestado vinculado' : 'atestados vinculados'})!`
          : `${formatMonthLabel(monthKey)} aberto com sucesso!`
      );
      await loadAttendanceForMonth(monthKey, selectedDate);
    } catch (err: any) {
      toast.error(traduzirErroChamadaParaEscola(err));
    } finally {
      setCreatingMonth(false);
    }
  }

  async function handleRemoveNoClassDay() {
    if (!noClassEntry?.id || isHistoricalMonth) return;
    try {
      await api.removeNoClassDay({ id: noClassEntry.id });
      await refreshNoClassDays();
      toast.success('Marcação de Dia Sem Aula removida.');
    } catch (err: any) {
      toast.error(traduzirErroChamadaParaEscola(err));
    }
  }

  const todayBusiness = getNearestBusinessDay(getTodayIso());

  return (
    <div className="space-y-4">
      {/* Barra superior da Turma */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={requestGoBack}
            className="min-w-[44px] min-h-[44px] rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 flex items-center justify-center shrink-0 shadow-xs active:scale-95 transition cursor-pointer"
            aria-label="Voltar para turmas"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <h1 className="text-lg sm:text-2xl font-extrabold text-slate-900 truncate">
              {formatarNomeTurmaPadronizado(className)}
            </h1>
            <p className="text-xs text-slate-500 font-medium">
              {summary.active} ativos • {students.length} total
              {summary.blocked > 0 ? ` • ${summary.blocked} movimentados` : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isHistoricalMonth && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-200 text-slate-700 text-xs font-bold">
              <Lock className="w-3.5 h-3.5" />
              Somente leitura
            </span>
          )}
          {hasUnsavedChanges && !isHistoricalMonth && (
            <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 text-xs font-bold">
              Alterações não salvas
            </span>
          )}
        </div>
      </div>

      {/* Seletor de Data */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-3.5 sm:p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => requestDateChange(stepBusinessDay(selectedDate, -1))}
            className="w-11 h-11 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 flex items-center justify-center shrink-0 active:scale-95 transition"
            aria-label="Dia útil anterior"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>

          <div className="flex-1 min-w-0 text-center">
            <label className="block relative cursor-pointer">
              <span className="block text-sm sm:text-base font-extrabold text-slate-900 capitalize">
                {formatFullDateLabel(selectedDate)}
              </span>
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => requestDateChange(e.target.value)}
                className="mt-1 px-3 py-1 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </label>
          </div>

          <button
            type="button"
            onClick={() => requestDateChange(stepBusinessDay(selectedDate, 1))}
            className="w-11 h-11 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 flex items-center justify-center shrink-0 active:scale-95 transition"
            aria-label="Próximo dia útil"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>

        {/* Ações rápidas do dia */}
        <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-2">
          {selectedDate !== todayBusiness && (
            <button
              type="button"
              onClick={() => requestDateChange(todayBusiness)}
              className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition"
            >
              Ir para hoje
            </button>
          )}

          <button
            type="button"
            onClick={() => setCertModalOpen(true)}
            disabled={students.length === 0 || isHistoricalMonth}
            title={
              isHistoricalMonth
                ? 'Meses históricos ficam em modo somente leitura'
                : 'Lançar atestado para um aluno desta turma'
            }
            className="flex-1 sm:flex-none min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-700 text-xs font-bold transition active:scale-[0.98] disabled:bg-slate-100 disabled:border-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed cursor-pointer"
          >
            <FileText className="w-4 h-4" />
            <span>Atestado</span>
          </button>

          <button
            type="button"
            onClick={() => setNoClassModalOpen(true)}
            disabled={weekend || isHistoricalMonth}
            title={
              isHistoricalMonth
                ? 'Meses históricos ficam em modo somente leitura'
                : weekend
                ? 'Fins de semana já não possuem aula'
                : 'Registrar feriado, recesso ou dia sem aula'
            }
            className="flex-1 sm:flex-none min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 text-xs font-bold transition active:scale-[0.98] disabled:bg-slate-100 disabled:border-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed cursor-pointer"
          >
            <CalendarOff className="w-4 h-4" />
            <span>Sem Aula</span>
          </button>
        </div>
      </div>

      {/* Alertas de estado do dia (Recesso / Feriado / Sem aula / Mês histórico — nunca com erro vermelho junto) */}
      {isHistoricalMonth && (
        <div className="rounded-xl border border-slate-200 bg-slate-100 px-4 py-3 flex items-center gap-2.5 text-xs sm:text-sm font-semibold text-slate-700">
          <Lock className="w-4 h-4 text-slate-500 shrink-0" />
          <span>
            {formatMonthLabel(monthKey)} é um mês histórico e está aberto apenas para consulta
            (somente leitura).
          </span>
        </div>
      )}

      {weekend && (
        <div className="rounded-xl border border-slate-200 bg-slate-100 px-4 py-3 flex items-center gap-2.5 text-xs sm:text-sm font-semibold text-slate-700">
          <AlertTriangle className="w-4 h-4 text-slate-500 shrink-0" />
          <span>Fim de semana — selecione um dia útil para lançar ou consultar a chamada.</span>
        </div>
      )}

      {!weekend && noClassEntry && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <CalendarOff className="w-4 h-4 text-amber-700 shrink-0" />
            <p className="text-xs sm:text-sm font-semibold text-amber-950">
              {estadoDia.rotulo}: {noClassEntry.reason}
              <span className="font-normal text-amber-800">
                {' '}• {formatNoClassScopeLabel(noClassEntry)}
              </span>
            </p>
          </div>
          {!isHistoricalMonth && (
            <button
              type="button"
              onClick={handleRemoveNoClassDay}
              className="min-h-[40px] inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white border border-amber-200 hover:bg-amber-100 text-amber-900 text-xs font-semibold shrink-0 cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span>Remover marcação</span>
            </button>
          )}
        </div>
      )}

      {!weekend && !noClassEntry && monthMissing && !isHistoricalMonth && (
        <div className="rounded-xl border border-sky-200 bg-sky-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <CalendarPlus className="w-5 h-5 text-sky-700 shrink-0" />
            <p className="text-xs sm:text-sm font-semibold text-sky-950">
              {formatMonthLabel(monthKey)} ainda não foi aberto para lançamento.
            </p>
          </div>
          <button
            type="button"
            onClick={handleCreateMonthNow}
            disabled={creatingMonth}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:bg-slate-200 disabled:text-slate-500 text-white text-xs font-bold shrink-0 cursor-pointer"
          >
            {creatingMonth ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <CalendarPlus className="w-4 h-4" />
            )}
            <span>{creatingMonth ? 'Abrindo mês...' : `Abrir ${formatMonthLabel(monthKey)}`}</span>
          </button>
        </div>
      )}

      {!weekend && !noClassEntry && monthMissing && isHistoricalMonth && (
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs sm:text-sm text-slate-600 font-medium">
          Não há registros de chamada salvos para {formatMonthLabel(monthKey)}.
        </div>
      )}

      {loadError && !weekend && !noClassEntry && (
        <div
          role="alert"
          className="rounded-2xl border border-red-200 bg-red-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <p className="text-xs sm:text-sm font-semibold text-red-800">{loadError}</p>
          <button
            type="button"
            onClick={() => loadAttendanceForMonth(monthKey, selectedDate)}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold shrink-0 cursor-pointer"
          >
            Tentar novamente
          </button>
        </div>
      )}

      {/* Legenda visível de códigos C / F / A e siglas de movimentação */}
      <div className="bg-white rounded-2xl border border-slate-200 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-bold text-slate-600">Legenda:</span>
          {LEGENDA_CODIGOS_CHAMADA.map((item) => (
            <span
              key={item.codigo}
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border font-semibold ${item.classeCor}`}
            >
              <strong>{item.codigo}</strong> = {item.titulo}
            </span>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setShowLegendSiglas((v) => !v)}
          className="text-xs font-semibold text-sky-700 hover:underline cursor-pointer"
        >
          {showLegendSiglas ? 'Ocultar siglas de movimentação' : 'Ver siglas de movimentação'}
        </button>
        {showLegendSiglas && (
          <div className="w-full pt-2 mt-1 border-t border-slate-100 flex flex-wrap gap-2 text-xs text-slate-600">
            {LEGENDA_SIGLAS_MOVIMENTACAO.map((s) => (
              <span
                key={s.sigla}
                className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-medium"
              >
                <strong>{s.sigla}</strong>: {s.significado}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Barra de Produtividade + Busca de Aluno */}
      {!loadingSheet && students.length > 0 && !monthMissing && (
        <div className="flex flex-col sm:flex-row gap-2.5">
          <button
            type="button"
            onClick={handleMarkAllPresent}
            disabled={isDayLocked}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-400 text-white text-sm font-semibold shadow-sm active:scale-[0.99] transition"
          >
            <CheckCheck className="w-4 h-4" />
            <span>Todos Presentes (C)</span>
          </button>

          {students.length > 10 && (
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={studentSearch}
                onChange={(e) => setStudentSearch(e.target.value)}
                placeholder="Buscar aluno..."
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200/80 bg-white text-sm font-medium focus:outline-none focus:ring-2 focus:ring-slate-900/15"
              />
            </div>
          )}
        </div>
      )}

      {/* Lista de Alunos */}
      {loadingSheet ? (
        <StudentListSkeleton count={8} />
      ) : visibleStudents.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm font-semibold text-slate-500">
          Nenhum aluno encontrado.
        </div>
      ) : (
        <div className="space-y-2">
          {visibleStudents.map((st) => {
            const blocked = isStudentBlockedOnDate(st, selectedDate);
            const currentCode = draftStatuses[getStudentKey(st)] || '';

            return (
              <div
                key={`${st.number}_${st.name}`}
                className={`rounded-2xl border p-3 sm:p-3.5 flex items-center justify-between gap-2.5 transition ${
                  blocked
                    ? 'bg-slate-100/90 border-slate-200'
                    : currentCode === 'F'
                      ? 'bg-red-50/40 border-red-200'
                      : currentCode === 'A'
                        ? 'bg-blue-50/40 border-blue-200'
                        : 'bg-white border-slate-200'
                }`}
              >
                {/* Número + Nome + Badge de movimentação */}
                <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
                  <span
                    className={`w-8 h-8 rounded-full text-xs font-extrabold flex items-center justify-center shrink-0 ${
                      blocked
                        ? 'bg-slate-200 text-slate-500'
                        : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {st.number}
                  </span>
                  <div className="min-w-0">
                    <p
                      className={`text-sm font-bold leading-snug break-words ${
                        blocked ? 'text-slate-500 line-through decoration-slate-400/70' : 'text-slate-900'
                      }`}
                    >
                      {st.name}
                    </p>
                    {st.movLabel && (
                      <div className="mt-0.5 flex items-center gap-1">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-bold ${
                            blocked
                              ? 'bg-slate-200 text-slate-600'
                              : 'bg-amber-100 text-amber-900'
                          }`}
                        >
                          {blocked && <Lock className="w-3 h-3" />}
                          {st.movLabel}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Botões C / F / A */}
                <div className="flex items-center gap-1.5 shrink-0">
                  <AttendanceButton
                    code="C"
                    label="Presente"
                    active={currentCode === 'C'}
                    disabled={isDayLocked || blocked}
                    onClick={() => handleToggleStatus(st, 'C')}
                  />
                  <AttendanceButton
                    code="F"
                    label="Falta"
                    active={currentCode === 'F'}
                    disabled={isDayLocked || blocked}
                    onClick={() => handleToggleStatus(st, 'F')}
                  />
                  <AttendanceButton
                    code="A"
                    label="Atestado"
                    active={currentCode === 'A'}
                    disabled={isDayLocked || blocked}
                    onClick={() => handleToggleStatus(st, 'A')}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Barra Fixa Inferior: Resumo em Tempo Real + Botão Salvar Chamada */}
      {!monthMissing && !isHistoricalMonth && (
        <div className="fixed bottom-0 inset-x-0 lg:left-64 z-30 bg-white/95 backdrop-blur border-t border-slate-200 shadow-[0_-4px_20px_rgba(15,23,42,0.08)] bottom-bar-safe">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex flex-wrap items-center justify-between gap-3">
            {/* Contadores */}
            <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm font-extrabold">
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200">
                C: {summary.C}
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-50 text-red-800 border border-red-200">
                F: {summary.F}
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 text-blue-800 border border-blue-200">
                A: {summary.A}
              </span>
              {summary.pending > 0 && !isDayLocked && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 text-amber-900 border border-amber-200 font-bold">
                  Faltam: {summary.pending}
                </span>
              )}
            </div>

            {/* Botão Salvar com validação de chamada zerada/incompleta */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleSaveAttendance}
                disabled={
                  isDayLocked ||
                  saving ||
                  validacaoSalvar.bloqueado ||
                  (!monthExists && monthMissing)
                }
                title={motivoSalvarDesativado || 'Salvar chamada do dia'}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 sm:px-6 py-2.5 rounded-xl font-bold text-sm text-white shadow-md active:scale-[0.98] transition bg-sky-600 hover:bg-sky-700 disabled:bg-slate-200 disabled:text-slate-500 disabled:shadow-none disabled:cursor-not-allowed cursor-pointer"
              >
                {saving ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Save className="w-4 h-4" />
                )}
                <span>{saving ? 'Salvando...' : 'Salvar Chamada'}</span>
              </button>
            </div>
          </div>
          {validacaoSalvar.bloqueado && !isDayLocked && (
            <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pb-2 text-xs text-slate-500 font-medium">
              {validacaoSalvar.mensagem}
            </div>
          )}
        </div>
      )}

      <ConfirmModal
        open={!!incompleteSaveConfirm}
        title="Chamada incompleta"
        description={incompleteSaveConfirm}
        confirmLabel="Salvar mesmo assim"
        cancelLabel="Voltar e completar"
        onConfirm={async () => {
          setIncompleteSaveConfirm('');
          await executarGravacaoChamada();
        }}
        onCancel={() => setIncompleteSaveConfirm('')}
      />

      {/* Modais */}
      <CertificateModal
        open={certModalOpen}
        className={className}
        students={students}
        defaultDate={selectedDate}
        noClassDays={noClassDays}
        onClose={() => setCertModalOpen(false)}
        onSuccess={() => loadAttendanceForMonth(monthKey, selectedDate)}
      />

      <NoClassDayModal
        open={noClassModalOpen}
        date={selectedDate}
        className={className}
        onClose={() => setNoClassModalOpen(false)}
        onSuccess={async () => {
          await refreshNoClassDays();
        }}
      />

      <ConfirmModal
        open={!!pendingAction}
        title="Alterações não salvas"
        description="Você fez alterações na chamada que ainda não foram salvas. Deseja sair mesmo assim?"
        confirmLabel="Sair sem salvar"
        cancelLabel="Continuar editando"
        danger
        onConfirm={confirmPendingAction}
        onCancel={() => setPendingAction(null)}
      />
    </div>
  );
}

function AttendanceButton({ code, label, active, disabled, onClick }) {
  const styles = {
    C: active
      ? 'bg-emerald-600 border-emerald-700 text-white shadow-sm'
      : 'bg-white border-slate-200 text-slate-700 hover:border-emerald-300 hover:bg-emerald-50',
    F: active
      ? 'bg-red-600 border-red-700 text-white shadow-sm'
      : 'bg-white border-slate-200 text-slate-700 hover:border-red-300 hover:bg-red-50',
    A: active
      ? 'bg-blue-600 border-blue-700 text-white shadow-sm'
      : 'bg-white border-slate-200 text-slate-700 hover:border-blue-300 hover:bg-blue-50'
  };

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      aria-pressed={active}
      className={`w-11 h-11 sm:w-12 sm:h-11 rounded-xl border-2 font-extrabold text-sm sm:text-base flex items-center justify-center transition active:scale-95 disabled:opacity-35 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:border-slate-200 disabled:text-slate-400 ${styles[code]}`}
    >
      {code}
    </button>
  );
}
