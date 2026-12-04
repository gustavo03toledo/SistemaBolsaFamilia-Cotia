import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FileText,
  Printer,
  CalendarCheck2,
  AlertCircle,
  Loader2,
  Trash2,
  Search,
  PlusCircle,
  Users,
  Calendar
} from 'lucide-react';
import { chamadaApi as api } from '../services/chamadaApi';
import { useApp } from '../context/ChamadaContext';
import { useToast } from '../context/ToastContext';
import { ConfirmModal } from '../components/ConfirmModal';
import {
  formatDateBr,
  formatDayMonth,
  formatMonthLabel,
  getMonthKeyFromDate,
  getNearestBusinessDay,
  getStudentKey,
  getTodayIso,
  isStudentBlockedOnDate,
  previewCertificatePeriod
} from '../utils/dateUtils';

export function CertificatesPage() {
  const { classes, months, noClassDays, bootstrapping } = useApp();
  const { toast } = useToast();

  // Estado do formulário de novo atestado
  const [formClassName, setFormClassName] = useState('');
  const [formStudentKey, setFormStudentKey] = useState('');
  const [startDate, setStartDate] = useState(() => getNearestBusinessDay(getTodayIso()));
  const [daysCount, setDaysCount] = useState(1);
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Estado do relatório mensal de atestados
  const [reportMonth, setReportMonth] = useState(() => getMonthKeyFromDate(getTodayIso()));
  const [filterClass, setFilterClass] = useState('ALL');
  const [search, setSearch] = useState('');
  const [certificates, setCertificates] = useState([]);
  const [loadingList, setLoadingList] = useState(true);
  const [certToDelete, setCertToDelete] = useState(null);

  // Seleciona a primeira turma automaticamente quando as turmas carregam
  useEffect(() => {
    if (!formClassName && classes.length > 0) {
      setFormClassName(classes[0].name);
    }
  }, [classes, formClassName]);

  // Alunos da turma selecionada no formulário
  const formStudents = useMemo(() => {
    const cls = classes.find((c) => c.name === formClassName);
    return cls?.students || [];
  }, [classes, formClassName]);

  // Atualiza aluno selecionado ao trocar a turma
  useEffect(() => {
    if (formStudents.length === 0) {
      setFormStudentKey('');
      return;
    }
    const stillExists = formStudents.some((s) => getStudentKey(s) === formStudentKey);
    if (!stillExists) {
      const firstActive = formStudents.find((s) => !isStudentBlockedOnDate(s, startDate));
      const initial = firstActive || formStudents[0];
      setFormStudentKey(initial ? getStudentKey(initial) : '');
    }
  }, [formStudents, formStudentKey, startDate]);

  const selectedStudent = useMemo(
    () => formStudents.find((s) => getStudentKey(s) === formStudentKey) || null,
    [formStudents, formStudentKey]
  );

  // Prévia inteligente em tempo real
  const preview = useMemo(
    () =>
      previewCertificatePeriod({
        startDate,
        daysCount: Number(daysCount),
        student: selectedStudent,
        className: formClassName,
        noClassDays
      }),
    [startDate, daysCount, selectedStudent, formClassName, noClassDays]
  );

  // Meses disponíveis para filtro (meses gerados + mês atual)
  const availableMonths = useMemo(() => {
    const set = new Set([getMonthKeyFromDate(getTodayIso())]);
    months.forEach((m) => {
      if (m.monthKey) set.add(m.monthKey);
    });
    if (reportMonth) set.add(reportMonth);
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [months, reportMonth]);

  // Carrega todos os atestados do mês selecionado
  const fetchCertificates = useCallback(async (mk) => {
    if (!mk) return;
    setLoadingList(true);
    try {
      const list = await api.listCertificates({ monthKey: mk });
      setCertificates(list || []);
    } catch (err) {
      toast.error(err.message || 'Erro ao carregar atestados do mês.');
    } finally {
      setLoadingList(false);
    }
  }, [toast]);

  useEffect(() => {
    if (bootstrapping) return;
    fetchCertificates(reportMonth);
  }, [reportMonth, bootstrapping, fetchCertificates]);

  // Lista filtrada e ordenada (por Turma natural -> Data de início -> Aluno)
  const filteredCertificates = useMemo(() => {
    const q = search.trim().toLowerCase();
    return certificates
      .filter((c) => {
        if (filterClass !== 'ALL' && c.className !== filterClass) return false;
        if (
          q &&
          !c.studentName.toLowerCase().includes(q) &&
          !c.className.toLowerCase().includes(q) &&
          !(c.note || '').toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        const clsCmp = a.className.localeCompare(b.className, 'pt-BR', {
          numeric: true,
          sensitivity: 'base'
        });
        if (clsCmp !== 0) return clsCmp;
        if (a.startDate !== b.startDate) return a.startDate.localeCompare(b.startDate);
        return a.studentName.localeCompare(b.studentName, 'pt-BR');
      });
  }, [certificates, filterClass, search]);

  // Estatísticas do mês
  const stats = useMemo(() => {
    const uniqueClasses = new Set();
    let totalAppliedDays = 0;
    filteredCertificates.forEach((c) => {
      uniqueClasses.add(c.className);
      totalAppliedDays += (c.appliedDates || []).length;
    });
    return {
      totalCerts: filteredCertificates.length,
      totalClasses: uniqueClasses.size,
      totalAppliedDays
    };
  }, [filteredCertificates]);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!formClassName) {
      toast.warning('Selecione a turma.');
      return;
    }
    if (!selectedStudent) {
      toast.warning('Selecione o aluno.');
      return;
    }
    if (!startDate) {
      toast.warning('Informe a data de início.');
      return;
    }
    if (preview.applied.length === 0) {
      toast.warning('Nenhum dia letivo válido encontrado nesse período.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.addCertificate({
        className: formClassName,
        studentNumber: selectedStudent.number,
        studentName: selectedStudent.name,
        startDate,
        daysCount: Number(daysCount),
        note: note.trim()
      });

      const count = res?.appliedDates?.length || preview.applied.length;
      toast.success(
        `Atestado lançado para ${selectedStudent.name} (${count} ${count === 1 ? 'dia marcado' : 'dias marcados'}).`
      );
      if (res?.warnings?.length) {
        toast.warning(res.warnings[0], 6000);
      }

      setDaysCount(1);
      setNote('');

      // Atualiza relatório para o mês do atestado recém-lançado
      const targetMonth = getMonthKeyFromDate(startDate);
      if (targetMonth && targetMonth !== reportMonth) {
        setReportMonth(targetMonth);
      } else {
        await fetchCertificates(reportMonth);
      }
    } catch (err) {
      toast.error(err.message || 'Erro ao lançar atestado.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteCertificate() {
    if (!certToDelete?.id) return;
    try {
      await api.deleteCertificate({ id: certToDelete.id, clearCells: true });
      toast.success('Atestado removido com sucesso.');
      setCertToDelete(null);
      await fetchCertificates(reportMonth);
    } catch (err) {
      toast.error(err.message || 'Erro ao remover atestado.');
    }
  }

  return (
    <div className="space-y-6">
      {/* Cabeçalho exclusivo da Impressão */}
      <div className="print-only border-b-2 border-slate-900 pb-2 mb-3">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-[9px] font-bold uppercase tracking-wider text-slate-600">
              EM Jardim Panorama — Controle de Frequência Escolar
            </p>
            <h1 className="text-base font-extrabold text-slate-950 leading-tight mt-0.5">
              RELATÓRIO DE ATESTADOS — {formatMonthLabel(reportMonth).toUpperCase()}
              {filterClass !== 'ALL' ? ` • ${filterClass.toUpperCase()}` : ' • TODAS AS TURMAS'}
            </h1>
          </div>
          <div className="text-right text-[9px] text-slate-700">
            <p className="font-bold">Emitido em: {formatDateBr(getTodayIso())}</p>
            <p>
              Total: <strong>{stats.totalCerts}</strong>{' '}
              {stats.totalCerts === 1 ? 'atestado' : 'atestados'} ({stats.totalAppliedDays}{' '}
              {stats.totalAppliedDays === 1 ? 'dia letivo' : 'dias letivos'})
            </p>
          </div>
        </div>
      </div>

      {/* Cabeçalho Tela (no-print) */}
      <div className="no-print flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Atestados</h1>

        <button
          type="button"
          onClick={() => window.print()}
          disabled={loadingList || filteredCertificates.length === 0}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:bg-slate-200 disabled:text-slate-500 text-white text-xs font-semibold shadow-sm transition"
        >
          <Printer className="w-4 h-4" />
          <span>Imprimir</span>
        </button>
      </div>

      {/* SEÇÃO 1: FORMULÁRIO DIRETO DE LANÇAMENTO (no-print) */}
      <form
        onSubmit={handleSubmit}
        className="no-print bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-4"
      >
        <div className="flex items-center gap-2 text-slate-900 font-bold text-sm">
          <PlusCircle className="w-4 h-4 text-blue-600" />
          <h2>Novo Atestado</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Turma */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
              Turma
            </label>
            <select
              value={formClassName}
              onChange={(e) => setFormClassName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
              required
            >
              {classes.length === 0 ? (
                <option value="">Carregando turmas...</option>
              ) : (
                classes.map((cls) => (
                  <option key={cls.name} value={cls.name}>
                    {cls.name}
                  </option>
                ))
              )}
            </select>
          </div>

          {/* Aluno */}
          <div className="lg:col-span-2">
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
              Aluno
            </label>
            <select
              value={formStudentKey}
              onChange={(e) => setFormStudentKey(e.target.value)}
              disabled={formStudents.length === 0}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
              required
            >
              {formStudents.length === 0 ? (
                <option value="">Nenhum aluno na turma</option>
              ) : (
                formStudents.map((st) => {
                  const stKey = getStudentKey(st);
                  return (
                    <option key={stKey} value={stKey}>
                      {st.number}. {st.name}
                      {st.movLabel ? ` (${st.movLabel})` : ''}
                    </option>
                  );
                })
              )}
            </select>
          </div>

          {/* Data de início */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
              Data de início
            </label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
              required
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
          {/* Dias corridos */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
              Dias corridos
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setDaysCount((d) => Math.max(1, Number(d) - 1))}
                className="w-10 h-10 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800 font-bold text-lg"
                aria-label="Diminuir dias"
              >
                −
              </button>
              <input
                type="number"
                min={1}
                max={180}
                value={daysCount}
                onChange={(e) =>
                  setDaysCount(Math.max(1, Math.min(180, Number(e.target.value) || 1)))
                }
                className="flex-1 min-w-0 text-center px-2 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-extrabold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                required
              />
              <button
                type="button"
                onClick={() => setDaysCount((d) => Math.min(180, Number(d) + 1))}
                className="w-10 h-10 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800 font-bold text-lg"
                aria-label="Aumentar dias"
              >
                +
              </button>
            </div>
          </div>

          {/* Observação */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
              Observação <span className="font-normal lowercase text-slate-400">(opcional)</span>
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ex: Atestado médico entregue na secretaria"
              maxLength={140}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Botão Salvar */}
          <button
            type="submit"
            disabled={submitting || preview.applied.length === 0 || !selectedStudent}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-500 text-white text-sm font-bold shadow-sm transition"
          >
            {submitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <FileText className="w-4 h-4" />
            )}
            <span>{submitting ? 'Salvando...' : 'Registrar'}</span>
          </button>
        </div>

        {/* Prévia inteligente dos dias */}
        {startDate && selectedStudent && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2">
            {preview.applied.length > 0 ? (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 text-xs font-bold text-blue-700 mr-1">
                  <CalendarCheck2 className="w-4 h-4" />
                  Marcados com A ({preview.applied.length}):
                </span>
                {preview.applied.map((d) => (
                  <span
                    key={d.date}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-blue-100 text-blue-800 text-xs font-bold"
                  >
                    {d.label} <span className="font-normal text-blue-600">{d.weekday}</span>
                  </span>
                ))}
              </div>
            ) : (
              <div className="flex items-center gap-2 text-xs font-semibold text-red-700">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>
                  Nenhum dia letivo válido será marcado nesse período (fim de semana, sem aula ou
                  aluno movimentado).
                </span>
              </div>
            )}

            {preview.skipped.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1.5 border-t border-slate-200/80">
                <span className="text-[11px] font-semibold text-slate-500 mr-1">
                  Ignorados ({preview.skipped.length}):
                </span>
                {preview.skipped.map((d) => (
                  <span
                    key={d.date}
                    className="px-2 py-0.5 rounded-md bg-slate-200/80 text-slate-600 text-[11px] font-medium"
                  >
                    {d.label} — {d.reason}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}
      </form>

      {/* SEÇÃO 2: CONTROLES DO RELATÓRIO MENSAL (no-print) */}
      <div className="no-print space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 flex-1">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
                Mês do Relatório
              </label>
              <select
                value={reportMonth}
                onChange={(e) => setReportMonth(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm font-bold text-slate-900"
              >
                {availableMonths.map((mk) => (
                  <option key={mk} value={mk}>
                    {formatMonthLabel(mk)} ({mk})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
                Filtrar Turma
              </label>
              <select
                value={filterClass}
                onChange={(e) => setFilterClass(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm font-bold text-slate-900"
              >
                <option value="ALL">Todas as turmas</option>
                {classes.map((cls) => (
                  <option key={cls.name} value={cls.name}>
                    {cls.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
                Buscar aluno
              </label>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Nome do aluno ou obs..."
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-900"
                />
              </div>
            </div>
          </div>

          {/* Resumo compacto */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-blue-50 border border-blue-200 text-blue-800 text-xs font-bold">
              <FileText className="w-3.5 h-3.5" />
              {stats.totalCerts} {stats.totalCerts === 1 ? 'atestado' : 'atestados'}
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 border border-slate-200 text-slate-700 text-xs font-bold">
              <Users className="w-3.5 h-3.5" />
              {stats.totalClasses} {stats.totalClasses === 1 ? 'turma' : 'turmas'}
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 border border-slate-200 text-slate-700 text-xs font-bold">
              <Calendar className="w-3.5 h-3.5" />
              {stats.totalAppliedDays} {stats.totalAppliedDays === 1 ? 'dia' : 'dias'}
            </span>
          </div>
        </div>
      </div>

      {/* TABELA DE ATESTADOS DO MÊS (Tela + Impressão) */}
      {loadingList ? (
        <div className="no-print bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 text-center space-y-2">
          <Loader2 className="w-6 h-6 text-slate-400 animate-spin mx-auto" />
          <p className="text-sm font-semibold text-slate-500">Carregando atestados...</p>
        </div>
      ) : filteredCertificates.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 text-center space-y-2">
          <FileText className="w-9 h-9 text-slate-300 mx-auto no-print" />
          <p className="text-sm font-bold text-slate-700">
            Nenhum atestado registrado em {formatMonthLabel(reportMonth)}
            {filterClass !== 'ALL' ? ` para ${filterClass}` : ''}.
          </p>
        </div>
      ) : (
        <>
          {/* Cards Mobile: Lista de Atestados */}
          <div className="md:hidden no-print space-y-2.5">
            {filteredCertificates.map((cert) => (
              <div
                key={cert.id}
                className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-xs space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded-md bg-slate-900 text-white text-[10px] font-bold">
                        {cert.className}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200 text-[11px] font-extrabold">
                        {cert.daysCount} {cert.daysCount === 1 ? 'dia' : 'dias'}
                      </span>
                    </div>
                    <p className="font-bold text-sm text-slate-900 mt-1.5 leading-snug">
                      {cert.studentNumber ? `${cert.studentNumber}. ` : ''}
                      {cert.studentName}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCertToDelete(cert)}
                    className="p-2 rounded-xl text-slate-400 hover:text-red-600 hover:bg-red-50 transition shrink-0"
                    title="Remover atestado"
                    aria-label="Remover atestado"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="text-xs text-slate-600 space-y-1 pt-1 border-t border-slate-100">
                  <div>
                    <span className="font-semibold text-slate-500">Início:</span>{' '}
                    <span className="font-bold text-slate-800">
                      {cert.startDateBr || formatDateBr(cert.startDate)}
                    </span>
                  </div>
                  <div>
                    <span className="font-semibold text-slate-500">Datas (A):</span>{' '}
                    <span className="font-bold text-blue-800">
                      {(cert.appliedDatesBr || (cert.appliedDates || []).map(formatDayMonth)).join(
                        ', '
                      )}
                    </span>
                  </div>
                  {cert.note && (
                    <div className="text-slate-600">
                      <span className="font-semibold text-slate-500">Obs.:</span> {cert.note}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="hidden md:block print:block bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden print-table-wrapper">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs sm:text-sm print-table">
              <thead>
                <tr className="bg-slate-900 text-white print:bg-slate-200 print:text-slate-950">
                  <th className="px-3 py-2.5 text-left font-bold">Turma</th>
                  <th className="px-3 py-2.5 text-left font-bold">Aluno</th>
                  <th className="px-3 py-2.5 text-center font-bold whitespace-nowrap">Início</th>
                  <th className="px-3 py-2.5 text-center font-bold whitespace-nowrap">Dias</th>
                  <th className="px-3 py-2.5 text-left font-bold">Datas Marcadas (A)</th>
                  <th className="px-3 py-2.5 text-left font-bold">Observação</th>
                  <th className="no-print px-2 py-2.5 text-center font-bold w-12">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredCertificates.map((cert, idx) => (
                  <tr
                    key={cert.id}
                    className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/70'}
                  >
                    <td className="px-3 py-2.5 font-extrabold text-slate-900 whitespace-nowrap">
                      {cert.className}
                    </td>
                    <td className="px-3 py-2.5 font-semibold text-slate-900">
                      {cert.studentNumber ? `${cert.studentNumber}. ` : ''}
                      {cert.studentName}
                    </td>
                    <td className="px-3 py-2.5 text-center font-semibold text-slate-700 whitespace-nowrap">
                      {cert.startDateBr || formatDateBr(cert.startDate)}
                    </td>
                    <td className="px-3 py-2.5 text-center font-extrabold text-blue-700 whitespace-nowrap">
                      {cert.daysCount} {cert.daysCount === 1 ? 'dia' : 'dias'}
                    </td>
                    <td className="px-3 py-2.5 font-bold text-blue-800">
                      {(cert.appliedDatesBr || (cert.appliedDates || []).map(formatDayMonth)).join(
                        ', '
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-slate-600">{cert.note || '—'}</td>
                    <td className="no-print px-2 py-2.5 text-center">
                      <button
                        type="button"
                        onClick={() => setCertToDelete(cert)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition"
                        title="Remover atestado"
                        aria-label="Remover atestado"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        </>
      )}

      {/* Rodapé de assinatura exclusivo da impressão */}
      {filteredCertificates.length > 0 && (
        <div className="print-only mt-8 pt-6 grid grid-cols-2 gap-16 text-center text-[10px] text-slate-700 print-avoid-break">
          <div>
            <div className="border-t border-slate-500 pt-1">Responsável pelos Lançamentos</div>
          </div>
          <div>
            <div className="border-t border-slate-500 pt-1">Secretaria / Direção Escolar</div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={!!certToDelete}
        title="Remover atestado"
        description={
          certToDelete
            ? `Deseja remover o atestado de ${certToDelete.studentName} (${certToDelete.className}) e limpar as marcações "A" na planilha?`
            : ''
        }
        confirmLabel="Remover"
        cancelLabel="Cancelar"
        danger
        onConfirm={handleDeleteCertificate}
        onCancel={() => setCertToDelete(null)}
      />
    </div>
  );
}
