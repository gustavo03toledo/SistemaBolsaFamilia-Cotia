import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Printer,
  Save,
  FileText,
  CalendarOff,
  Search,
  Loader2,
  RotateCcw,
  Trash2,
  Users,
  TrendingUp,
  AlertCircle,
  ExternalLink,
  CalendarPlus,
  Sun,
  Sunset,
  Moon,
  Clock,
  SlidersHorizontal,
  ChevronDown,
  Lock,
  Undo2
} from 'lucide-react';
import { chamadaApi as api } from '../services/chamadaApi';
import { useApp } from '../context/ChamadaContext';
import { useToast } from '../context/ToastContext';
import { ConfirmModal } from '../components/ConfirmModal';
import { CertificateModal } from '../components/CertificateModal';
import { NoClassDayModal } from '../components/NoClassDayModal';
import { PrintOptionsModal } from '../components/PrintOptionsModal';
import {
  extractClassPeriod,
  formatDateBr,
  formatDayMonth,
  formatMonthLabel,
  formatNoClassScopeLabel,
  getMonthKeyFromDate,
  getNearestBusinessDay,
  getStudentKey,
  getTodayIso,
  isAeeClass,
  isStudentBlockedOnDate,
  PERIOD_ORDER
} from '../utils/dateUtils';
import {
  ehMesHistorico,
  formatarNomeTurmaPadronizado,
  LEGENDA_CODIGOS_CHAMADA,
  LEGENDA_SIGLAS_MOVIMENTACAO,
  normalizarChaveTurmaChamada,
  selecionarMesInicialGrade,
  traduzirErroChamadaParaEscola
} from '../../services/chamadaHelpers';

const CYCLE_ORDER = ['', 'C', 'F', 'A'];

function nextCycleCode(current) {
  const idx = CYCLE_ORDER.indexOf(current || '');
  return CYCLE_ORDER[(idx + 1) % CYCLE_ORDER.length];
}

export function MonthlyGridPage() {
  const { toast } = useToast();
  const {
    config,
    months,
    classes,
    noClassDays,
    initialLoading,
    refreshMonths,
    refreshNoClassDays,
    gridMonthParam,
    setGridMonthParam,
    gridClassParam,
    setGridClassParam,
    escolaAtivaNome
  } = useApp();

  const todayIso = useMemo(() => getTodayIso(), []);
  const [selectedMonth, setSelectedMonth] = useState(
    () => gridMonthParam || ''
  );
  const [selectedClass, setSelectedClass] = useState(
    () => gridClassParam || ''
  );

  const [loadingGrid, setLoadingGrid] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState('');

  // Dados carregados da API
  const [gridData, setGridData] = useState<any>(null);
  // Mapa de edições pendentes: key `${studentKey}__${dateIso}` -> 'C' | 'F' | 'A' | ''
  const [pendingEdits, setPendingEdits] = useState<Record<string, string>>({});
  // Pilha para desfazer alterações passo a passo
  const [editHistory, setEditHistory] = useState<Array<{ key: string; prevValue: string | undefined }>>([]);
  const [confirmSaveGridOpen, setConfirmSaveGridOpen] = useState(false);

  // Filtros Desktop e estado Mobile
  const [search, setSearch] = useState('');
  const [quickFilter, setQuickFilter] = useState('all'); // 'all' | 'absences' | 'certificates' | 'moved'
  const [expandedStudentName, setExpandedStudentName] = useState('');

  // Modais e Impressão em lote / Resumo por Período
  const [certModalOpen, setCertModalOpen] = useState(false);
  const [noClassModalOpen, setNoClassModalOpen] = useState(false);
  const [printModalOpen, setPrintModalOpen] = useState(false);
  const [pendingSwitch, setPendingSwitch] = useState(null);
  const [certToDelete, setCertToDelete] = useState(null);
  const [printMode, setPrintMode] = useState('single'); // 'single' | 'custom'
  const [loadingPrintAll, setLoadingPrintAll] = useState(false);
  const [allMonthClasses, setAllMonthClasses] = useState([]);
  const [loadingAllMonth, setLoadingAllMonth] = useState(false);
  const [customPrintClasses, setCustomPrintClasses] = useState([]);
  const [summaryDay, setSummaryDay] = useState('');

  useEffect(() => {
    const onAfterPrint = () => {
      setPrintMode('single');
    };
    window.addEventListener('afterprint', onAfterPrint);
    return () => window.removeEventListener('afterprint', onAfterPrint);
  }, []);

  // Lista de turmas reais da planilha do mês selecionado (permite consultar anos anteriores mesmo quando a Lista Piloto muda no ano seguinte!)
  const monthClassOptions = useMemo(() => {
    if (allMonthClasses.length > 0) {
      return allMonthClasses.map((c) => ({
        name: c.className,
        studentCount: (c.students || []).length
      }));
    }
    return classes;
  }, [allMonthClasses, classes]);

  // Mês histórico (qualquer mês anterior ao mês atual ou ano anterior) é somente leitura
  const isHistoricalMonth = useMemo(() => {
    if (!selectedMonth) return false;
    if (ehMesHistorico(selectedMonth, todayIso)) return true;
    if (config?.pilotYear && selectedMonth.substring(0, 4) !== String(config.pilotYear)) {
      return true;
    }
    return false;
  }, [selectedMonth, todayIso, config]);

  // Define mês inicial sempre no MÊS ATUAL (nunca pula para um mês futuro)
  useEffect(() => {
    if (!selectedMonth && months.length > 0) {
      const inicial = selecionarMesInicialGrade(months, todayIso);
      if (inicial) setSelectedMonth(inicial);
    }
  }, [months, selectedMonth, todayIso]);

  useEffect(() => {
    if (monthClassOptions.length === 0) return;
    const alvoNorm = normalizarChaveTurmaChamada(selectedClass);
    const achada = monthClassOptions.find(
      (c: any) => normalizarChaveTurmaChamada(c.name) === alvoNorm
    );
    if (!selectedClass || !achada) {
      setSelectedClass(monthClassOptions[0].name);
    } else if (achada.name !== selectedClass) {
      setSelectedClass(achada.name);
    }
  }, [monthClassOptions, selectedClass]);

  // Sincroniza mês/turma selecionados no contexto da Chamada
  useEffect(() => {
    if (selectedMonth) setGridMonthParam(selectedMonth);
    if (selectedClass) setGridClassParam(selectedClass);
  }, [selectedMonth, selectedClass, setGridMonthParam, setGridClassParam]);

  const dirtyCount = Object.keys(pendingEdits).length;

  useEffect(() => {
    if (dirtyCount === 0) return;
    const handler = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [dirtyCount]);

  const fetchGrid = useCallback(async (monthKey: string, className: string) => {
    if (!monthKey || !className) return;
    // Limpa imediatamente dados anteriores para nunca exibir dado do mês passado durante a troca
    setGridData(null);
    setLoadingGrid(true);
    setLoadError('');
    setPendingEdits({});
    setEditHistory([]);

    try {
      const data = await api.getAttendance(monthKey, className);
      setGridData(data);
      setLoadError('');
    } catch (err: any) {
      setGridData(null);
      setLoadError(traduzirErroChamadaParaEscola(err));
    } finally {
      setLoadingGrid(false);
    }
  }, []);

  useEffect(() => {
    if (selectedMonth && selectedClass) {
      fetchGrid(selectedMonth, selectedClass);
    }
  }, [selectedMonth, selectedClass, fetchGrid]);

  // Carrega dados de todas as turmas do mês em background (limpando o mês anterior na troca)
  const fetchAllMonthClasses = useCallback(async (monthKey: string) => {
    if (!monthKey) return [];
    setAllMonthClasses([]);
    setLoadingAllMonth(true);
    try {
      const res = await api.getAllMonthAttendance(monthKey);
      const list = (res?.classes || []).filter((c: any) => !isAeeClass(c.className));
      setAllMonthClasses(list);
      return list;
    } catch {
      setAllMonthClasses([]);
      return [];
    } finally {
      setLoadingAllMonth(false);
    }
  }, []);

  useEffect(() => {
    if (selectedMonth) {
      fetchAllMonthClasses(selectedMonth);
    } else {
      setAllMonthClasses([]);
    }
  }, [selectedMonth, fetchAllMonthClasses]);

  // Alunos com registros mesclados (original + edições pendentes) e totais recalculados
  const computedStudents = useMemo(() => {
    if (!gridData?.students) return [];
    const days = gridData.businessDays || [];

    return gridData.students.map((st) => {
      let presences = 0;
      let absences = 0;
      let certificates = 0;
      const mergedRecords = {};
      const stKey = getStudentKey(st);

      for (const d of days) {
        const key = `${stKey}__${d.date}`;
        const val =
          pendingEdits[key] !== undefined
            ? pendingEdits[key]
            : st.records?.[d.date] || '';
        if (val) mergedRecords[d.date] = val;
        if (val === 'C') presences++;
        else if (val === 'F') absences++;
        else if (val === 'A') certificates++;
      }

      return {
        ...st,
        studentKey: stKey,
        mergedRecords,
        computedTotals: { presences, absences, certificates }
      };
    });
  }, [gridData, pendingEdits]);

  // Aplica filtros discretos na visão Desktop (na impressão, mostramos todos os alunos da turma)
  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return computedStudents.filter((st) => {
      if (q && !st.name.toLowerCase().includes(q) && !String(st.number).includes(q)) {
        return false;
      }
      if (quickFilter === 'absences') return st.computedTotals.absences >= 3;
      if (quickFilter === 'certificates') return st.computedTotals.certificates > 0;
      if (quickFilter === 'moved') return !!st.movCode;
      return true;
    });
  }, [computedStudents, search, quickFilter]);

  // Cards de resumo da turma no mês
  const classStats = useMemo(() => {
    let totalC = 0;
    let totalF = 0;
    let totalA = 0;
    let movedCount = 0;

    computedStudents.forEach((st) => {
      totalC += st.computedTotals.presences;
      totalF += st.computedTotals.absences;
      totalA += st.computedTotals.certificates;
      if (st.movCode) movedCount++;
    });

    const totalMarks = totalC + totalF + totalA;
    const rate = totalMarks > 0 ? Math.round(((totalC + totalA) / totalMarks) * 100) : null;

    return {
      totalStudents: computedStudents.length,
      activeStudents: Math.max(0, computedStudents.length - movedCount),
      movedCount,
      totalC,
      totalF,
      totalA,
      rate
    };
  }, [computedStudents]);

  function requestSwitch(field, value) {
    if (dirtyCount > 0) {
      setPendingSwitch({ field, value });
      return;
    }
    if (field === 'month') setSelectedMonth(value);
    if (field === 'class') setSelectedClass(value);
  }

  function confirmSwitch() {
    if (!pendingSwitch) return;
    const { field, value } = pendingSwitch;
    setPendingSwitch(null);
    setPendingEdits({});
    setEditHistory([]);
    if (field === 'month') {
      setGridData(null);
      setAllMonthClasses([]);
      setSelectedMonth(value);
    }
    if (field === 'class') {
      setGridData(null);
      setSelectedClass(value);
    }
  }

  function handleCellClick(student: any, day: any) {
    if (isHistoricalMonth) {
      toast.info('Mês histórico em modo somente leitura: a grade não pode ser editada.');
      return;
    }
    if (day.isNoClass || isStudentBlockedOnDate(student, day.date)) return;

    const key = `${getStudentKey(student)}__${day.date}`;
    const original = student.records?.[day.date] || '';
    const prevValue = pendingEdits[key];
    const current = prevValue !== undefined ? prevValue : original;
    const next = nextCycleCode(current);

    setEditHistory((hist) => [...hist, { key, prevValue }]);
    setPendingEdits((prev) => {
      const copy = { ...prev };
      if (next === original) {
        delete copy[key];
      } else {
        copy[key] = next;
      }
      return copy;
    });
  }

  function handleUndoLastEdit() {
    if (editHistory.length === 0) return;
    const last = editHistory[editHistory.length - 1];
    setEditHistory((hist) => hist.slice(0, -1));
    setPendingEdits((prev) => {
      const copy = { ...prev };
      if (last.prevValue === undefined) {
        delete copy[last.key];
      } else {
        copy[last.key] = last.prevValue;
      }
      return copy;
    });
  }

  async function handleSaveEdits() {
    if (dirtyCount === 0 || saving || !gridData || isHistoricalMonth) return;

    const studentByKey: Record<string, any> = {};
    gridData.students.forEach((st: any) => {
      studentByKey[getStudentKey(st)] = st;
    });

    const updates = Object.entries(pendingEdits).map(([key, status]) => {
      const [stKey, date] = key.split('__');
      const st = studentByKey[stKey];
      return {
        studentNumber: st?.number,
        studentName: st?.name,
        date,
        status
      };
    });

    setSaving(true);
    try {
      const res = await api.saveAttendance({
        monthKey: selectedMonth,
        className: selectedClass,
        updates
      });
      toast.success(
        `${res?.savedCount ?? updates.length} ${
          (res?.savedCount ?? updates.length) === 1 ? 'alteração salva' : 'alterações salvas'
        } com sucesso.`
      );
      setEditHistory([]);
      await fetchGrid(selectedMonth, selectedClass);
      fetchAllMonthClasses(selectedMonth);
    } catch (err: any) {
      toast.error(traduzirErroChamadaParaEscola(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteCertificate() {
    if (!certToDelete?.id) return;
    try {
      await api.deleteCertificate({ id: certToDelete.id, clearCells: true });
      toast.success('Atestado removido com sucesso.');
      setCertToDelete(null);
      await fetchGrid(selectedMonth, selectedClass);
    } catch (err) {
      toast.error(err.message || 'Erro ao remover atestado.');
    }
  }

  function handlePrint() {
    if (dirtyCount > 0) {
      toast.warning('Salve as alterações pendentes antes de imprimir para manter a planilha sincronizada.');
    }
    setPrintMode('single');
    setTimeout(() => window.print(), 60);
  }

  async function handleConfirmCustomPrint(selectedClassNames) {
    if (!selectedMonth || !selectedClassNames.length || loadingPrintAll) return;
    if (dirtyCount > 0) {
      toast.warning('Salve as alterações pendentes antes de imprimir.');
    }

    // Se selecionou apenas a turma já aberta, imprime diretamente sem nova requisição
    if (
      selectedClassNames.length === 1 &&
      selectedClassNames[0] === selectedClass &&
      gridData
    ) {
      setPrintModalOpen(false);
      setPrintMode('single');
      setTimeout(() => window.print(), 80);
      return;
    }

    setLoadingPrintAll(true);
    try {
      const sourceList =
        allMonthClasses.length > 0
          ? allMonthClasses
          : await fetchAllMonthClasses(selectedMonth);

      const selectedSet = new Set(selectedClassNames);
      const filtered = sourceList.filter((c) => selectedSet.has(c.className));

      if (filtered.length === 0) {
        toast.warning('Nenhuma das turmas selecionadas foi encontrada neste mês.');
        return;
      }

      setCustomPrintClasses(filtered);
      setPrintMode('custom');
      setPrintModalOpen(false);
      setTimeout(() => {
        window.print();
      }, 150);
    } catch (err) {
      toast.error(err.message || 'Erro ao preparar a impressão.');
    } finally {
      setLoadingPrintAll(false);
    }
  }

  const businessDays = gridData?.businessDays || [];
  const certificates = gridData?.certificates || [];
  const monthNoClassDays = gridData?.noClassDays || [];
  const defaultModalDate = useMemo(() => {
    const today = getNearestBusinessDay(getTodayIso());
    if (selectedMonth && getMonthKeyFromDate(today) === selectedMonth) {
      return today;
    }
    return businessDays[0]?.date || today;
  }, [selectedMonth, businessDays]);

  // Define o dia padrão do painel "Presentes por Período no Dia"
  useEffect(() => {
    if (businessDays.length === 0) return;
    const existsInMonth = businessDays.some((d) => d.date === summaryDay);
    if (!existsInMonth) {
      setSummaryDay(defaultModalDate);
    }
  }, [businessDays, defaultModalDate, summaryDay]);

  // Calcula presentes, faltas e atestados por período no dia escolhido
  const dailyPeriodSummary = useMemo(() => {
    if (!summaryDay || allMonthClasses.length === 0) {
      return { periods: [], totals: { C: 0, F: 0, A: 0, classesWithMarks: 0, totalClasses: 0 } };
    }

    const byPeriod = {};
    let totalC = 0;
    let totalF = 0;
    let totalA = 0;
    let totalClassesWithMarks = 0;

    allMonthClasses.forEach((cls) => {
      const period = extractClassPeriod(cls.className);
      if (!byPeriod[period]) {
        byPeriod[period] = {
          period,
          C: 0,
          F: 0,
          A: 0,
          classesWithMarks: 0,
          totalClasses: 0
        };
      }
      byPeriod[period].totalClasses++;

      let classHasAny = false;
      (cls.students || []).forEach((st) => {
        if (isStudentBlockedOnDate(st, summaryDay)) return;
        const code = st.records?.[summaryDay] || '';
        if (code === 'C') {
          byPeriod[period].C++;
          totalC++;
          classHasAny = true;
        } else if (code === 'F') {
          byPeriod[period].F++;
          totalF++;
          classHasAny = true;
        } else if (code === 'A') {
          byPeriod[period].A++;
          totalA++;
          classHasAny = true;
        }
      });

      if (classHasAny) {
        byPeriod[period].classesWithMarks++;
        totalClassesWithMarks++;
      }
    });

    const periods = PERIOD_ORDER.filter((p) => byPeriod[p]).map((p) => byPeriod[p]);
    return {
      periods,
      totals: {
        C: totalC,
        F: totalF,
        A: totalA,
        classesWithMarks: totalClassesWithMarks,
        totalClasses: allMonthClasses.length
      }
    };
  }, [allMonthClasses, summaryDay]);

  return (
    <div className="space-y-4">
      {/* Cabeçalho e Controles Desktop (ocultos na impressão) */}
      <div className="no-print flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Grade Mensal</h1>
          {isHistoricalMonth && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-200 text-slate-700 text-xs font-bold">
              <Lock className="w-3.5 h-3.5" />
              Mês histórico • somente leitura
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isHistoricalMonth && (
            <>
              <button
                type="button"
                onClick={() => setCertModalOpen(true)}
                disabled={!gridData}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-blue-50 border border-slate-200 hover:border-blue-200 text-blue-700 text-xs font-semibold shadow-xs transition disabled:bg-slate-100 disabled:text-slate-400 cursor-pointer"
              >
                <FileText className="w-4 h-4" />
                <span>Atestado</span>
              </button>

              <button
                type="button"
                onClick={() => setNoClassModalOpen(true)}
                disabled={!selectedMonth}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-amber-50 border border-slate-200 hover:border-amber-200 text-amber-800 text-xs font-semibold shadow-xs transition disabled:bg-slate-100 disabled:text-slate-400 cursor-pointer"
              >
                <CalendarOff className="w-4 h-4" />
                <span>Sem Aula</span>
              </button>
            </>
          )}

          {gridData?.month?.spreadsheetUrl && (
            <a
              href={gridData.month.spreadsheetUrl}
              target="_blank"
              rel="noreferrer"
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-semibold shadow-xs transition"
            >
              <ExternalLink className="w-4 h-4 text-slate-400" />
              <span>Planilha</span>
            </a>
          )}

          <button
            type="button"
            onClick={handlePrint}
            disabled={!gridData || loadingPrintAll}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 disabled:bg-slate-100 disabled:text-slate-400 text-slate-800 text-xs font-semibold shadow-xs transition cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>Imprimir Turma</span>
          </button>

          <button
            type="button"
            onClick={() => setPrintModalOpen(true)}
            disabled={!selectedMonth || months.length === 0 || classes.length === 0}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:bg-slate-200 disabled:text-slate-500 text-white text-xs font-bold shadow-xs transition cursor-pointer"
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span>Imprimir Lote</span>
          </button>
        </div>
      </div>

      {/* Seletores de Mês e Turma + Barra de Salvamento (no-print) */}
      <div className="no-print bg-white rounded-2xl border border-slate-200/80 p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex flex-col lg:flex-row lg:items-end gap-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 flex-1">
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Mês</label>
            <select
              value={selectedMonth}
              onChange={(e) => requestSwitch('month', e.target.value)}
              disabled={months.length === 0}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50/70 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
            >
              {months.length === 0 ? (
                <option value="">Nenhum mês</option>
              ) : (
                months.map((m) => (
                  <option key={m.monthKey} value={m.monthKey}>
                    {m.label}
                  </option>
                ))
              )}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Turma</label>
            <select
              value={selectedClass}
              onChange={(e) => requestSwitch('class', e.target.value)}
              disabled={monthClassOptions.length === 0}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50/70 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
            >
              {monthClassOptions.length === 0 ? (
                <option value="">Carregando...</option>
              ) : (
                monthClassOptions.map((cls) => (
                  <option key={cls.name} value={cls.name}>
                    {cls.name} ({cls.studentCount})
                  </option>
                ))
              )}
            </select>
          </div>
        </div>

        {dirtyCount > 0 && !isHistoricalMonth && (
          <div className="flex flex-wrap items-center gap-2 pt-2 lg:pt-0 border-t lg:border-t-0 border-slate-100">
            <button
              type="button"
              onClick={handleUndoLastEdit}
              disabled={saving || editHistory.length === 0}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition cursor-pointer disabled:opacity-50"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span>Desfazer última</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setPendingEdits({});
                setEditHistory([]);
              }}
              disabled={saving}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Descartar tudo</span>
            </button>
            <button
              type="button"
              onClick={() => setConfirmSaveGridOpen(true)}
              disabled={saving}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:bg-slate-200 disabled:text-slate-500 text-white text-xs font-bold shadow-xs transition cursor-pointer"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              <span>{saving ? 'Salvando...' : `Confirmar e Salvar (${dirtyCount})`}</span>
            </button>
          </div>
        )}
      </div>

      {/* Estado sem meses criados */}
      {!initialLoading && months.length === 0 && (
        <div className="no-print bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-3">
          <CalendarPlus className="w-10 h-10 text-slate-300 mx-auto" />
          <h2 className="text-base font-bold text-slate-900">Nenhum mês gerado ainda</h2>
          <p className="text-sm text-slate-500 max-w-md mx-auto">
            Acesse a aba <strong>Meses</strong> para criar a planilha do mês atual e começar a
            visualizar a grade completa.
          </p>
        </div>
      )}

      {/* Erro ao carregar grade */}
      {loadError && (
        <div className="no-print rounded-2xl border border-red-200 bg-red-50 p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-red-800 text-sm font-semibold">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <span>{loadError}</span>
          </div>
          <button
            type="button"
            onClick={() => fetchGrid(selectedMonth, selectedClass)}
            className="px-3.5 py-2 rounded-xl bg-red-600 text-white text-xs font-bold shrink-0"
          >
            Tentar novamente
          </button>
        </div>
      )}

      {/* Painel: Presentes por Período no Dia Escolhido (no-print) */}
      {selectedMonth && businessDays.length > 0 && (
        <div className="no-print bg-white rounded-2xl border border-slate-200/80 p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Presentes no Dia
            </h2>

            <select
              value={summaryDay}
              onChange={(e) => setSummaryDay(e.target.value)}
              className="px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
            >
              {businessDays.map((d) => (
                <option key={d.date} value={d.date}>
                  {d.label} ({d.weekday}){d.isNoClass ? ' • Sem aula' : ''}
                </option>
              ))}
            </select>
          </div>

          {loadingAllMonth ? (
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 py-2">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Calculando presentes por período...</span>
            </div>
          ) : dailyPeriodSummary.periods.length === 0 ? (
            <p className="text-xs text-slate-500">Sem dados carregados para este mês.</p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
              {dailyPeriodSummary.periods.map((p) => {
                const Icon =
                  p.period === 'Manhã'
                    ? Sun
                    : p.period === 'Tarde'
                      ? Sunset
                      : p.period === 'Noite'
                        ? Moon
                        : Clock;
                return (
                  <div
                    key={p.period}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-3"
                  >
                    <div className="flex items-center justify-between text-xs font-bold text-slate-600">
                      <span>{p.period}</span>
                      <Icon className="w-4 h-4 text-emerald-600" />
                    </div>
                    <p className="text-xl font-extrabold text-emerald-700 mt-1">
                      {p.C}{' '}
                      <span className="text-xs font-semibold text-slate-500">presentes</span>
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {p.F} F • {p.A} A • {p.classesWithMarks}/{p.totalClasses} turmas
                    </p>
                  </div>
                );
              })}

              {/* Total Geral da Escola no Dia */}
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
                <div className="flex items-center justify-between text-xs font-bold text-emerald-900">
                  <span>Total Escola</span>
                  <Users className="w-4 h-4 text-emerald-700" />
                </div>
                <p className="text-xl font-extrabold text-emerald-800 mt-1">
                  {dailyPeriodSummary.totals.C}{' '}
                  <span className="text-xs font-semibold text-emerald-700">presentes</span>
                </p>
                <p className="text-[11px] text-emerald-800/80 mt-0.5">
                  {dailyPeriodSummary.totals.F} F • {dailyPeriodSummary.totals.A} A •{' '}
                  {dailyPeriodSummary.totals.classesWithMarks}/
                  {dailyPeriodSummary.totals.totalClasses} turmas
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Cards Resumidos + Filtros Discretos (no-print) */}
      {gridData && !loadingGrid && (
        <>
          <div className="no-print grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-sm">
              <div className="flex items-center justify-between text-xs font-bold text-slate-500">
                <span>Alunos</span>
                <Users className="w-4 h-4 text-slate-400" />
              </div>
              <p className="text-2xl font-extrabold text-slate-900 mt-1">
                {classStats.totalStudents}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {classStats.activeStudents} ativos
                {classStats.movedCount > 0 ? ` • ${classStats.movedCount} mov.` : ''}
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-sm">
              <div className="flex items-center justify-between text-xs font-bold text-slate-500">
                <span>Frequência</span>
                <TrendingUp className="w-4 h-4 text-emerald-500" />
              </div>
              <p className="text-2xl font-extrabold text-emerald-700 mt-1">
                {classStats.rate !== null ? `${classStats.rate}%` : '—'}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {classStats.totalC} presenças registradas
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-red-100 p-3.5 shadow-sm">
              <div className="flex items-center justify-between text-xs font-bold text-red-700">
                <span>Faltas (F)</span>
                <span className="w-2.5 h-2.5 rounded-full bg-red-500" />
              </div>
              <p className="text-2xl font-extrabold text-red-700 mt-1">{classStats.totalF}</p>
              <p className="text-[11px] text-slate-500 mt-0.5">Total no mês</p>
            </div>

            <div className="bg-white rounded-2xl border border-blue-100 p-3.5 shadow-sm">
              <div className="flex items-center justify-between text-xs font-bold text-blue-700">
                <span>Atestados (A)</span>
                <span className="w-2.5 h-2.5 rounded-full bg-blue-500" />
              </div>
              <p className="text-2xl font-extrabold text-blue-700 mt-1">{classStats.totalA}</p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {certificates.length}{' '}
                {certificates.length === 1 ? 'registro de atestado' : 'registros de atestado'}
              </p>
            </div>
          </div>

          {/* Barra de Filtros Discretos */}
          <div className="no-print flex flex-col md:flex-row md:items-center justify-between gap-2.5">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar aluno por nome ou nº..."
                className="w-full pl-9 pr-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { id: 'all', label: 'Todos' },
                { id: 'absences', label: '3+ Faltas' },
                { id: 'certificates', label: 'Com Atestados' },
                { id: 'moved', label: 'Movimentados' }
              ].map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setQuickFilter(chip.id)}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold transition ${
                    quickFilter === chip.id
                      ? 'bg-slate-900 text-white'
                      : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {chip.label}
                </button>
              ))}
            </div>
          </div>
        </>
      )}

      {/* Loading da Grade */}
      {loadingGrid && (
        <div className="no-print bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-2">
          <Loader2 className="w-7 h-7 text-slate-400 animate-spin mx-auto" />
          <p className="text-sm font-semibold text-slate-600">Carregando grade mensal...</p>
        </div>
      )}

      {/* Grade Mensal Interativa: Cards expansíveis no Mobile (md:hidden) + Tabela no Desktop (hidden md:block) */}
      {gridData && !loadingGrid && (
        <div className="no-print space-y-4">
          {/* VISÃO MOBILE DEDICADA (não altera o Desktop) */}
          <div className="md:hidden space-y-2">
            {filteredStudents.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200/80 p-8 text-center text-sm font-medium text-slate-500">
                Nenhum aluno encontrado.
              </div>
            ) : (
              filteredStudents.map((st) => {
                const stKey = st.studentKey || getStudentKey(st);
                const isExpanded = expandedStudentName === stKey;
                return (
                  <div
                    key={`mob_${stKey}`}
                    className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedStudentName((prev) => (prev === stKey ? '' : stKey))
                      }
                      className="w-full px-3.5 py-3 flex items-center justify-between gap-2.5 text-left active:bg-slate-50 transition"
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <span className="w-7 h-7 rounded-full bg-slate-100 text-slate-700 text-xs font-bold flex items-center justify-center shrink-0">
                          {st.number}
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 truncate">
                            {st.name}
                          </p>
                          {st.movLabel && (
                            <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-semibold">
                              {st.movLabel}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <span className="px-1.5 py-0.5 rounded-md bg-emerald-50 text-emerald-700 text-[11px] font-bold">
                          {st.computedTotals.presences}C
                        </span>
                        <span className="px-1.5 py-0.5 rounded-md bg-red-50 text-red-700 text-[11px] font-bold">
                          {st.computedTotals.absences}F
                        </span>
                        <span className="px-1.5 py-0.5 rounded-md bg-blue-50 text-blue-700 text-[11px] font-bold">
                          {st.computedTotals.certificates}A
                        </span>
                        <ChevronDown
                          className={`w-4 h-4 text-slate-400 ml-0.5 transition-transform ${
                            isExpanded ? 'rotate-180 text-slate-700' : ''
                          }`}
                        />
                      </div>
                    </button>

                    {isExpanded && (
                      <div className="px-3 pb-3 pt-2 border-t border-slate-100 bg-slate-50/60">
                        <div className="grid grid-cols-5 gap-1.5">
                          {businessDays.map((day) => {
                            const blocked = isStudentBlockedOnDate(st, day.date);
                            const key = `${st.studentKey || getStudentKey(st)}__${day.date}`;
                            const isDirty = pendingEdits[key] !== undefined;
                            const code = st.mergedRecords[day.date] || '';

                            let btnClass =
                              'bg-white border-slate-200 text-slate-500 active:scale-95';
                            if (day.isNoClass) {
                              btnClass =
                                'bg-amber-50 border-amber-200 text-amber-800 opacity-80';
                            } else if (blocked) {
                              btnClass =
                                'bg-slate-200/70 border-slate-200 text-slate-400';
                            } else if (code === 'F') {
                              btnClass =
                                'bg-red-50 border-red-300 text-red-700 active:scale-95';
                            } else if (code === 'A') {
                              btnClass =
                                'bg-blue-50 border-blue-300 text-blue-700 active:scale-95';
                            } else if (code === 'C') {
                              btnClass =
                                'bg-emerald-50 border-emerald-300 text-emerald-700 active:scale-95';
                            }

                            return (
                              <button
                                key={day.date}
                                type="button"
                                disabled={day.isNoClass || blocked}
                                onClick={() => handleCellClick(st, day)}
                                className={`rounded-xl border py-1.5 px-1 flex flex-col items-center justify-center transition ${btnClass} ${
                                  isDirty ? 'ring-2 ring-slate-900/40' : ''
                                }`}
                              >
                                <span className="text-[10px] font-medium opacity-75 leading-none">
                                  {day.label}
                                </span>
                                <span className="text-xs font-extrabold mt-1 leading-none">
                                  {day.isNoClass ? 'S/A' : blocked ? '×' : code || '—'}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Barra flutuante de salvar no Mobile quando há alterações pendentes */}
          {dirtyCount > 0 && !isHistoricalMonth && (
            <div className="md:hidden fixed bottom-16 inset-x-0 z-30 px-3 pb-2 pointer-events-none">
              <div className="pointer-events-auto bg-slate-900 text-white rounded-2xl shadow-xl px-3.5 py-2.5 flex items-center justify-between gap-2">
                <span className="text-xs font-semibold">
                  {dirtyCount} {dirtyCount === 1 ? 'alteração' : 'alterações'}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleUndoLastEdit}
                    disabled={saving || editHistory.length === 0}
                    className="min-h-[40px] px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold"
                  >
                    Desfazer
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmSaveGridOpen(true)}
                    disabled={saving}
                    className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-sky-500 hover:bg-sky-600 text-white text-xs font-bold"
                  >
                    {saving ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Save className="w-3.5 h-3.5" />
                    )}
                    <span>Salvar</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Legenda visível da Grade Mensal */}
          <div className="bg-white rounded-2xl border border-slate-200 px-3.5 py-2.5 flex flex-wrap items-center gap-2 text-xs">
            <span className="font-bold text-slate-600">Legenda:</span>
            {LEGENDA_CODIGOS_CHAMADA.map((item) => (
              <span
                key={item.codigo}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border font-semibold ${item.classeCor}`}
              >
                <strong>{item.codigo}</strong> = {item.titulo}
              </span>
            ))}
            <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 font-semibold">
              Amarelo = Sem aula / Feriado
            </span>
            <span className="px-2 py-0.5 rounded-md bg-slate-200 text-slate-700 font-semibold">
              Cinza = Movimentado ({LEGENDA_SIGLAS_MOVIMENTACAO.map((s) => s.sigla).join(', ')})
            </span>
            <span className="ml-auto text-slate-500 font-medium hidden md:inline">
              {isHistoricalMonth
                ? 'Modo histórico: somente leitura'
                : 'Clique em uma célula para editar e depois confirme em Salvar'}
            </span>
          </div>

          {/* VISÃO DESKTOP com sinalização de rolagem e destaque no dia atual */}
          <div className="hidden md:block bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden print-table-wrapper">
            <div className="px-3.5 py-1.5 bg-slate-50 border-b border-slate-200 text-xs text-slate-500 flex items-center justify-between">
              <span>
                Turma: <strong className="text-slate-800">{formatarNomeTurmaPadronizado(selectedClass)}</strong>
              </span>
              <span>← Role horizontalmente para ver todos os dias e totais →</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs print-table">
                <thead>
                  <tr className="bg-slate-900 text-white print:bg-slate-200 print:text-slate-950">
                    <th className="sticky left-0 z-20 bg-slate-900 print:static print:bg-slate-200 px-2 py-2.5 text-center font-bold border-r border-slate-700 w-9">
                      Nº
                    </th>
                    <th className="sticky left-9 z-20 bg-slate-900 print:static print:bg-slate-200 px-3 py-2.5 text-left font-bold border-r border-slate-700 min-w-[200px] print:min-w-[140px]">
                      ALUNO
                    </th>
                    <th className="px-2 py-2.5 text-center font-bold border-r border-slate-700 min-w-[96px] print:min-w-[68px]">
                      MOV
                    </th>
                    {businessDays.map((day: any) => {
                      const isToday = day.date === todayIso;
                      return (
                        <th
                          key={day.date}
                          title={
                            day.isNoClass
                              ? `Sem aula: ${day.noClassReason}`
                              : isToday
                              ? `Hoje (${day.label})`
                              : `${day.label} (${day.weekday})`
                          }
                          className={`px-1 py-1.5 text-center font-bold border-r border-slate-700 min-w-[40px] print:min-w-0 ${
                            day.isNoClass
                              ? 'bg-amber-600 text-white print:bg-amber-200 print:text-amber-950'
                              : isToday
                              ? 'bg-sky-600 text-white'
                              : ''
                          }`}
                        >
                          <div className="leading-tight">{day.label}</div>
                          <div className="text-xs print:text-[7.5px] font-normal opacity-90">
                            {isToday ? 'hoje' : day.weekday}
                          </div>
                        </th>
                      );
                    })}
                    <th className="px-2 py-2 text-center font-bold bg-blue-700 text-white print:bg-blue-100 print:text-blue-900 border-r border-blue-800 w-14">
                      ATEST.
                    </th>
                    <th className="px-2 py-2 text-center font-bold bg-emerald-700 text-white print:bg-emerald-100 print:text-emerald-900 border-r border-emerald-800 w-14">
                      PRES.
                    </th>
                    <th className="px-2 py-2 text-center font-bold bg-red-700 text-white print:bg-red-100 print:text-red-900 w-14">
                      FALTAS
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-200">
                  {/* Na tela respeita filtro; na impressão mostramos filteredStudents (se o usuário não filtrou, são todos) */}
                  {filteredStudents.length === 0 ? (
                    <tr>
                      <td
                        colSpan={businessDays.length + 6}
                        className="p-8 text-center text-slate-500 font-semibold"
                      >
                        Nenhum aluno corresponde ao filtro selecionado.
                      </td>
                    </tr>
                  ) : (
                    filteredStudents.map((st, rowIdx) => {
                      const zebra = rowIdx % 2 === 0 ? 'bg-white' : 'bg-slate-50/70';

                      return (
                        <tr key={`${st.number}_${st.name}`} className={zebra}>
                          <td
                            className={`sticky left-0 z-10 ${zebra} print:static px-2 py-1.5 text-center font-bold text-slate-600 border-r border-slate-200`}
                          >
                            {st.number}
                          </td>

                          <td
                            className={`sticky left-9 z-10 ${zebra} print:static px-3 py-1.5 font-semibold text-slate-900 border-r border-slate-200 whitespace-nowrap`}
                          >
                            {st.name}
                          </td>

                          <td
                            className={`px-2 py-1.5 text-center border-r border-slate-200 whitespace-nowrap ${
                              st.movLabel ? 'bg-slate-100 text-slate-700 font-bold text-xs' : 'text-slate-300'
                            }`}
                          >
                            {st.movLabel || '—'}
                          </td>

                          {businessDays.map((day) => {
                            const blocked = isStudentBlockedOnDate(st, day.date);
                            const key = `${st.studentKey || getStudentKey(st)}__${day.date}`;
                            const isDirty = pendingEdits[key] !== undefined;
                            const code = st.mergedRecords[day.date] || '';

                            let cellClass = isHistoricalMonth
                              ? 'text-slate-400 cursor-default'
                              : 'text-slate-400 hover:bg-slate-100 cursor-pointer';
                            if (day.isNoClass) {
                              cellClass = 'bg-amber-100/80 text-amber-800 cursor-not-allowed';
                            } else if (blocked) {
                              cellClass = 'bg-slate-200/80 text-slate-400 cursor-not-allowed';
                            } else if (code === 'F') {
                              cellClass = isHistoricalMonth
                                ? 'bg-red-50 text-red-700 font-extrabold cursor-default'
                                : 'bg-red-50 text-red-700 font-extrabold hover:bg-red-100 cursor-pointer';
                            } else if (code === 'A') {
                              cellClass = isHistoricalMonth
                                ? 'bg-blue-50 text-blue-700 font-extrabold cursor-default'
                                : 'bg-blue-50 text-blue-700 font-extrabold hover:bg-blue-100 cursor-pointer';
                            } else if (code === 'C') {
                              cellClass = isHistoricalMonth
                                ? 'bg-emerald-50/50 text-emerald-700 font-bold cursor-default'
                                : 'bg-emerald-50/50 text-emerald-700 font-bold hover:bg-emerald-100/70 cursor-pointer';
                            }

                            return (
                              <td
                                key={day.date}
                                onClick={() => handleCellClick(st, day)}
                                title={
                                  day.isNoClass
                                    ? `Sem aula: ${day.noClassReason}`
                                    : blocked
                                      ? `Bloqueado (${st.movLabel})`
                                      : isHistoricalMonth
                                        ? `${st.name} — ${day.label} (mês histórico somente leitura)`
                                        : `${st.name} — ${day.label}: clique para alternar`
                                }
                                className={`px-1 py-1.5 text-center border-r border-slate-200 select-none transition ${cellClass} ${
                                  isDirty ? 'ring-2 ring-inset ring-slate-900/50 print:ring-0' : ''
                                }`}
                              >
                                {day.isNoClass ? (
                                  <span className="text-xs font-bold opacity-70">—</span>
                                ) : blocked ? (
                                  <span className="text-xs opacity-50">×</span>
                                ) : (
                                  code
                                )}
                              </td>
                            );
                          })}

                          <td className="px-2 py-1.5 text-center font-extrabold text-blue-700 bg-blue-50/60 border-r border-slate-200">
                            {st.computedTotals.certificates}
                          </td>
                          <td className="px-2 py-1.5 text-center font-extrabold text-emerald-700 bg-emerald-50/60 border-r border-slate-200">
                            {st.computedTotals.presences}
                          </td>
                          <td className="px-2 py-1.5 text-center font-extrabold text-red-700 bg-red-50/60">
                            {st.computedTotals.absences}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Bloco de Observações de Atestados e Dias Sem Aula (Desktop + Rodapé da Impressão) */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 print:grid-cols-2 print:gap-3 print:mt-3 print-avoid-break">
            {/* Atestados do Mês */}
            <div className="lg:col-span-2 print:col-span-1 bg-white rounded-2xl border border-slate-200 p-4 print:p-2.5 print:rounded-none print:border-slate-400 shadow-sm print:shadow-none">
              <div className="flex items-center justify-between gap-2 pb-2 mb-2.5 border-b border-slate-100 print:border-slate-300">
                <h2 className="text-sm print:text-[10px] font-extrabold text-slate-900 flex items-center gap-2">
                  <FileText className="w-4 h-4 text-blue-600 no-print" />
                  <span>Observações de Atestados ({certificates.length})</span>
                </h2>
              </div>

              {certificates.length === 0 ? (
                <p className="text-xs print:text-[9px] text-slate-500">
                  Nenhum atestado registrado para esta turma neste mês.
                </p>
              ) : (
                <ul className="divide-y divide-slate-100 print:divide-slate-200">
                  {certificates.map((cert) => (
                    <li
                      key={cert.id}
                      className="py-2 print:py-1 flex items-start justify-between gap-2 text-xs print:text-[8.5px]"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900">
                          {cert.studentName}{' '}
                          <span className="font-semibold text-blue-700">
                            ({cert.daysCount} {cert.daysCount === 1 ? 'dia' : 'dias'} a partir de{' '}
                            {cert.startDateBr || formatDateBr(cert.startDate)})
                          </span>
                        </p>
                        <p className="text-slate-600 mt-0.5">
                          Dias marcados:{' '}
                          <strong className="text-slate-800">
                            {(cert.appliedDatesBr || (cert.appliedDates || []).map(formatDayMonth)).join(', ')}
                          </strong>
                          {cert.note ? ` — Obs: ${cert.note}` : ''}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => setCertToDelete(cert)}
                        className="no-print p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 shrink-0 transition"
                        title="Remover atestado"
                        aria-label="Remover atestado"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Dias Sem Aula do Mês */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 print:p-2.5 print:rounded-none print:border-slate-400 shadow-sm print:shadow-none">
              <div className="flex items-center justify-between gap-2 pb-2 mb-2.5 border-b border-slate-100 print:border-slate-300">
                <h2 className="text-sm print:text-[10px] font-extrabold text-slate-900 flex items-center gap-2">
                  <CalendarOff className="w-4 h-4 text-amber-600 no-print" />
                  <span>Dias Sem Aula ({monthNoClassDays.length})</span>
                </h2>
              </div>

              {monthNoClassDays.length === 0 ? (
                <p className="text-xs print:text-[9px] text-slate-500">
                  Nenhum dia sem aula registrado neste mês.
                </p>
              ) : (
                <ul className="space-y-1.5 text-xs print:text-[8.5px]">
                  {monthNoClassDays.map((nc) => (
                    <li key={nc.id} className="flex items-start gap-2">
                      <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 font-bold shrink-0">
                        {formatDayMonth(nc.date)}
                      </span>
                      <span className="text-slate-700">
                        <strong>{nc.reason}</strong>{' '}
                        <span className="text-slate-500">
                          ({formatNoClassScopeLabel(nc)})
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

        </div>
      )}

      {/* Template Unificado de Impressão A4 Paisagem (usado tanto para 1 turma quanto para seleção de período/turmas) */}
      {((printMode === 'custom' && customPrintClasses.length > 0) ||
        (printMode === 'single' && gridData)) && (
        <div className="print-only">
          {(printMode === 'custom'
            ? customPrintClasses
            : [
                {
                  className: selectedClass,
                  businessDays: businessDays,
                  students: computedStudents.map((st) => ({
                    ...st,
                    records: st.mergedRecords,
                    totals: st.computedTotals
                  })),
                  certificates: certificates,
                  noClassDays: monthNoClassDays
                }
              ]
          ).map((clsData, clsIdx, list) => {
            const isLast = clsIdx === list.length - 1;
            const clsDays = clsData.businessDays || [];
            const clsStudents = clsData.students || [];
            const clsCerts = clsData.certificates || [];
            const clsNoClass = clsData.noClassDays || [];

            return (
              <section
                key={clsData.className}
                className={isLast ? '' : 'print-page-break'}
              >
                <div className="border-b-2 border-slate-900 pb-2 mb-2.5">
                  <div className="flex items-end justify-between gap-4">
                    <div>
                      <p className="text-[9px] font-bold uppercase tracking-wider text-slate-600">
                        {escolaAtivaNome} — Controle de Frequência Escolar
                      </p>
                      <h1 className="text-base font-extrabold text-slate-950 leading-tight mt-0.5">
                        TURMA: {clsData.className} &nbsp;•&nbsp;{' '}
                        {formatMonthLabel(selectedMonth).toUpperCase()}
                      </h1>
                    </div>
                    <div className="text-right text-[9px] text-slate-700">
                      <p className="font-bold">
                        Emitido em: {formatDateBr(getTodayIso())}
                        {list.length > 1 ? ` | Turma ${clsIdx + 1}/${list.length}` : ''}
                      </p>
                      <p>
                        Legenda:{' '}
                        <strong className="text-emerald-800">C</strong> = Presença &nbsp;|&nbsp;{' '}
                        <strong className="text-red-700">F</strong> = Falta &nbsp;|&nbsp;{' '}
                        <strong className="text-blue-700">A</strong> = Atestado &nbsp;|&nbsp; Cinza =
                        Movimentado &nbsp;|&nbsp; Amarelo = Sem Aula
                      </p>
                    </div>
                  </div>
                </div>

                <table className="w-full border-collapse print-table">
                  <thead>
                    <tr className="bg-slate-200 text-slate-950">
                      <th className="px-1.5 py-1 text-center font-bold w-7">Nº</th>
                      <th className="px-2 py-1 text-left font-bold min-w-[140px]">ALUNO</th>
                      <th className="px-1.5 py-1 text-center font-bold min-w-[66px]">MOV</th>
                      {clsDays.map((day) => (
                        <th
                          key={day.date}
                          className={`px-0.5 py-1 text-center font-bold ${
                            day.isNoClass ? 'bg-amber-200 text-amber-950' : ''
                          }`}
                        >
                          <div>{day.label}</div>
                          <div className="text-[7px] font-normal opacity-80">{day.weekday}</div>
                        </th>
                      ))}
                      <th className="px-1 py-1 text-center font-bold bg-blue-100 text-blue-900">
                        ATEST.
                      </th>
                      <th className="px-1 py-1 text-center font-bold bg-emerald-100 text-emerald-900">
                        PRES.
                      </th>
                      <th className="px-1 py-1 text-center font-bold bg-red-100 text-red-900">
                        FALTAS
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {clsStudents.map((st, rowIdx) => (
                      <tr
                        key={`${st.number}_${st.name}`}
                        className={rowIdx % 2 === 0 ? 'bg-white' : 'bg-slate-50'}
                      >
                        <td className="text-center font-bold text-slate-700">{st.number}</td>
                        <td className="font-semibold text-slate-900 whitespace-nowrap">{st.name}</td>
                        <td
                          className={`text-center whitespace-nowrap ${
                            st.movLabel ? 'bg-slate-100 text-slate-700 font-bold' : 'text-slate-300'
                          }`}
                        >
                          {st.movLabel || '—'}
                        </td>
                        {clsDays.map((day) => {
                          const blocked = isStudentBlockedOnDate(st, day.date);
                          const code = st.records?.[day.date] || '';
                          let clsCell = '';
                          if (day.isNoClass) clsCell = 'bg-amber-100 text-amber-800';
                          else if (blocked) clsCell = 'bg-slate-200 text-slate-400';
                          else if (code === 'F') clsCell = 'bg-red-50 text-red-700 font-extrabold';
                          else if (code === 'A') clsCell = 'bg-blue-50 text-blue-700 font-extrabold';
                          else if (code === 'C') clsCell = 'bg-emerald-50 text-emerald-700 font-bold';

                          return (
                            <td key={day.date} className={`text-center ${clsCell}`}>
                              {day.isNoClass ? '—' : blocked ? '×' : code}
                            </td>
                          );
                        })}
                        <td className="text-center font-extrabold text-blue-700 bg-blue-50">
                          {st.totals?.certificates || 0}
                        </td>
                        <td className="text-center font-extrabold text-emerald-700 bg-emerald-50">
                          {st.totals?.presences || 0}
                        </td>
                        <td className="text-center font-extrabold text-red-700 bg-red-50">
                          {st.totals?.absences || 0}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                <div className="grid grid-cols-2 gap-3 mt-2.5 print-avoid-break">
                  <div className="border border-slate-400 p-2">
                    <h2 className="text-[9.5px] font-extrabold text-slate-900 border-b border-slate-300 pb-1 mb-1">
                      Observações de Atestados ({clsCerts.length})
                    </h2>
                    {clsCerts.length === 0 ? (
                      <p className="text-[8.5px] text-slate-500">Nenhum atestado registrado neste mês.</p>
                    ) : (
                      <ul className="space-y-0.5 text-[8px]">
                        {clsCerts.map((cert) => (
                          <li key={cert.id}>
                            <strong>{cert.studentName}</strong> ({cert.daysCount}{' '}
                            {cert.daysCount === 1 ? 'dia' : 'dias'} a partir de{' '}
                            {cert.startDateBr || formatDateBr(cert.startDate)}) — Datas:{' '}
                            <strong>
                              {(cert.appliedDatesBr || (cert.appliedDates || []).map(formatDayMonth)).join(', ')}
                            </strong>
                            {cert.note ? ` — Obs: ${cert.note}` : ''}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="border border-slate-400 p-2">
                    <h2 className="text-[9.5px] font-extrabold text-slate-900 border-b border-slate-300 pb-1 mb-1">
                      Dias Sem Aula ({clsNoClass.length})
                    </h2>
                    {clsNoClass.length === 0 ? (
                      <p className="text-[8.5px] text-slate-500">Nenhum dia sem aula neste mês.</p>
                    ) : (
                      <ul className="space-y-0.5 text-[8px]">
                        {clsNoClass.map((nc) => (
                          <li key={nc.id}>
                            <strong>{formatDayMonth(nc.date)}</strong> — {nc.reason} (
                            {formatNoClassScopeLabel(nc)})
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>

                <div className="mt-4 pt-3 grid grid-cols-2 gap-12 text-center text-[9px] text-slate-700 print-avoid-break">
                  <div>
                    <div className="border-t border-slate-500 pt-1">Professor(a) Responsável</div>
                  </div>
                  <div>
                    <div className="border-t border-slate-500 pt-1">Secretaria / Direção Escolar</div>
                  </div>
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Modais */}
      <PrintOptionsModal
        open={printModalOpen}
        monthLabel={formatMonthLabel(selectedMonth)}
        classes={monthClassOptions}
        currentClassName={selectedClass}
        loading={loadingPrintAll}
        onClose={() => setPrintModalOpen(false)}
        onConfirm={handleConfirmCustomPrint}
      />

      <CertificateModal
        open={certModalOpen}
        className={selectedClass}
        students={gridData?.students || []}
        defaultDate={defaultModalDate}
        noClassDays={noClassDays}
        onClose={() => setCertModalOpen(false)}
        onSuccess={() => {
          fetchGrid(selectedMonth, selectedClass);
          fetchAllMonthClasses(selectedMonth);
        }}
      />

      <NoClassDayModal
        open={noClassModalOpen}
        date={defaultModalDate}
        className={selectedClass}
        onClose={() => setNoClassModalOpen(false)}
        onSuccess={async () => {
          await refreshNoClassDays();
          await fetchGrid(selectedMonth, selectedClass);
          fetchAllMonthClasses(selectedMonth);
        }}
      />

      <ConfirmModal
        open={!!pendingSwitch}
        title="Alterações não salvas"
        description="Você editou células na grade mensal sem salvar. Deseja descartar essas alterações?"
        confirmLabel="Descartar e trocar"
        cancelLabel="Continuar editando"
        danger
        onConfirm={confirmSwitch}
        onCancel={() => setPendingSwitch(null)}
      />

      <ConfirmModal
        open={confirmSaveGridOpen}
        title="Confirmar alterações na Grade Mensal"
        description={`Você editou ${dirtyCount} ${
          dirtyCount === 1 ? 'célula' : 'células'
        } na grade de ${formatarNomeTurmaPadronizado(selectedClass)} (${formatMonthLabel(
          selectedMonth
        )}). Deseja salvar essas alterações agora?`}
        confirmLabel="Salvar alterações"
        cancelLabel="Voltar e revisar"
        onConfirm={async () => {
          setConfirmSaveGridOpen(false);
          await handleSaveEdits();
        }}
        onCancel={() => setConfirmSaveGridOpen(false)}
      />

      <ConfirmModal
        open={!!certToDelete}
        title="Remover atestado"
        description={
          certToDelete
            ? `Deseja remover o atestado de ${certToDelete.studentName} e limpar as marcações "A" correspondentes na planilha?`
            : ''
        }
        confirmLabel="Remover atestado"
        cancelLabel="Cancelar"
        danger
        onConfirm={handleDeleteCertificate}
        onCancel={() => setCertToDelete(null)}
      />
    </div>
  );
}
