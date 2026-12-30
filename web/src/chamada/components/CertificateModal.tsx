import { useEffect, useMemo, useState } from 'react';
import { FileText, X, CalendarCheck2, AlertCircle, Loader2, Search } from 'lucide-react';
import { chamadaApi as api } from '../services/chamadaApi';
import { useToast } from '../context/ToastContext';
import {
  formatDateBr,
  getStudentKey,
  previewCertificatePeriod
} from '../utils/dateUtils';
import {
  calcularResumoDatasAtestado,
  filtrarAlunosAtestado,
  traduzirErroChamadaParaEscola
} from '../../services/chamadaHelpers';

export function CertificateModal({
  open,
  className,
  students = [],
  defaultDate,
  noClassDays = [],
  onClose,
  onSuccess
}: any) {
  const { toast } = useToast();
  const [selectedStudentKey, setSelectedStudentKey] = useState('');
  const [studentQuery, setStudentQuery] = useState('');
  const [startDate, setStartDate] = useState(defaultDate || '');
  const [daysCount, setDaysCount] = useState(1);
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Nunca pré-seleciona um aluno automaticamente ao abrir o modal
  useEffect(() => {
    if (open) {
      setStartDate(defaultDate || '');
      setDaysCount(1);
      setNote('');
      setStudentQuery('');
      setSelectedStudentKey('');
    }
  }, [open, defaultDate]);

  const filteredStudents = useMemo(
    () => filtrarAlunosAtestado(students, studentQuery),
    [students, studentQuery]
  );

  const selectedStudent = useMemo(
    () => students.find((s: any) => getStudentKey(s) === selectedStudentKey) || null,
    [students, selectedStudentKey]
  );

  const preview = useMemo(
    () =>
      previewCertificatePeriod({
        startDate,
        daysCount: Number(daysCount),
        student: selectedStudent,
        className,
        noClassDays
      }),
    [startDate, daysCount, selectedStudent, className, noClassDays]
  );

  const resumoDatas = useMemo(
    () =>
      calcularResumoDatasAtestado({
        startDate,
        daysCount: Number(daysCount),
        appliedDates: preview.applied
      }),
    [startDate, daysCount, preview.applied]
  );

  if (!open) return null;

  async function handleSubmit(e) {
    e.preventDefault();
    if (!selectedStudent) {
      toast.warning('Selecione um aluno.');
      return;
    }
    if (!startDate) {
      toast.warning('Informe a data de início do atestado.');
      return;
    }
    if (preview.applied.length === 0) {
      toast.warning('Nenhum dia letivo válido encontrado nesse período.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await api.addCertificate({
        className,
        studentNumber: selectedStudent.number,
        studentName: selectedStudent.name,
        startDate,
        daysCount: Number(daysCount),
        note: note.trim()
      });

      const count = result?.appliedDates?.length || preview.applied.length;
      toast.success(
        `Atestado lançado para ${selectedStudent.name} (${count} ${count === 1 ? 'dia marcado' : 'dias marcados'}).`
      );
      if (result?.warnings?.length) {
        toast.warning(result.warnings[0], 6000);
      }
      onSuccess?.(result);
      onClose();
    } catch (err: any) {
      toast.error(traduzirErroChamadaParaEscola(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-[1px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <form
        onSubmit={handleSubmit}
        className="bg-white w-full sm:max-w-lg max-h-[92vh] flex flex-col rounded-t-3xl sm:rounded-2xl shadow-2xl border border-slate-200 overflow-hidden"
      >
        {/* Cabeçalho */}
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900">Lançar Atestado</h2>
              <p className="text-xs text-slate-500 font-medium">{className}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100"
            aria-label="Fechar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Corpo rolável */}
        <div className="p-5 space-y-4 overflow-y-auto">
          {/* Aluno com busca (sem pré-seleção) */}
          <div className="space-y-2">
            <label className="block text-sm font-semibold text-slate-700">
              Aluno
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={studentQuery}
                onChange={(e) => setStudentQuery(e.target.value)}
                placeholder="Buscar aluno por nome ou número..."
                className="w-full min-h-[44px] pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <select
              value={selectedStudentKey}
              onChange={(e) => setSelectedStudentKey(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              required
            >
              <option value="">Selecione um aluno...</option>
              {filteredStudents.map((st: any) => {
                const stKey = getStudentKey(st);
                return (
                  <option key={stKey} value={stKey}>
                    {st.number}. {st.name}
                    {st.movLabel ? ` (${st.movLabel})` : ''}
                  </option>
                );
              })}
            </select>
          </div>

          {/* Data inicial + Quantidade de dias */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                Data de início
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full px-3.5 py-3 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-blue-500"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                Dias corridos
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDaysCount((d) => Math.max(1, Number(d) - 1))}
                  className="w-11 h-11 rounded-xl border border-slate-300 bg-slate-50 text-slate-800 font-bold text-lg hover:bg-slate-100 active:scale-95"
                  aria-label="Diminuir dias"
                >
                  −
                </button>
                <input
                  type="number"
                  min={1}
                  max={180}
                  value={daysCount}
                  onChange={(e) => setDaysCount(Math.max(1, Math.min(180, Number(e.target.value) || 1)))}
                  className="flex-1 text-center px-2 py-3 rounded-xl border border-slate-300 bg-white text-slate-900 text-base font-bold focus:outline-none focus:ring-2 focus:ring-blue-500"
                  required
                />
                <button
                  type="button"
                  onClick={() => setDaysCount((d) => Math.min(180, Number(d) + 1))}
                  className="w-11 h-11 rounded-xl border border-slate-300 bg-slate-50 text-slate-800 font-bold text-lg hover:bg-slate-100 active:scale-95"
                  aria-label="Aumentar dias"
                >
                  +
                </button>
              </div>
            </div>
          </div>

          {/* Observação opcional */}
          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1.5">
              Observação <span className="text-slate-400 font-normal">(opcional)</span>
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ex: Atestado médico entregue na secretaria"
              maxLength={140}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Prévia inteligente: Dias corridos x Dias letivos + Data final em destaque */}
          {startDate && (
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-3">
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl bg-white border border-slate-200 p-2">
                  <div className="text-xs text-slate-500 font-medium">Dias corridos</div>
                  <div className="text-sm font-extrabold text-slate-900">
                    {resumoDatas.diasCorridos}
                  </div>
                </div>
                <div className="rounded-xl bg-blue-50 border border-blue-200 p-2">
                  <div className="text-xs text-blue-700 font-semibold">Dias letivos (A)</div>
                  <div className="text-sm font-extrabold text-blue-800">
                    {resumoDatas.diasLetivos}
                  </div>
                </div>
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-2">
                  <div className="text-xs text-emerald-800 font-semibold">Data final</div>
                  <div className="text-sm font-extrabold text-emerald-900">
                    {resumoDatas.dataFinalCorridaBr || '—'}
                  </div>
                </div>
              </div>

              <div className="text-xs text-slate-600">
                Período corrido: <strong>{formatDateBr(startDate)}</strong> até{' '}
                <strong>{resumoDatas.dataFinalCorridaBr || '—'}</strong> (somente dias letivos
                recebem marcação <strong>A</strong>).
              </div>

              {preview.applied.length > 0 ? (
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-blue-700 mb-2">
                    <CalendarCheck2 className="w-4 h-4" />
                    <span>
                      Dias letivos marcados com <strong>A</strong> ({preview.applied.length}):
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {preview.applied.map((d) => (
                      <span
                        key={d.date}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-100 text-blue-800 text-xs font-bold"
                      >
                        {d.label}
                        <span className="font-normal text-blue-600">{d.weekday}</span>
                      </span>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="flex items-start gap-2 text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl p-3">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    Nenhum dia letivo válido será marcado nesse período. Ajuste a data ou a
                    quantidade de dias.
                  </span>
                </div>
              )}

              {preview.skipped.length > 0 && (
                <div className="pt-2 border-t border-slate-200">
                  <p className="text-xs font-semibold text-slate-600 mb-1.5">
                    Ignorados automaticamente ({preview.skipped.length}):
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {preview.skipped.map((d) => (
                      <span
                        key={d.date}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-200/80 text-slate-700 text-xs font-medium"
                      >
                        {d.label} — {d.reason}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Rodapé */}
        <div className="px-5 py-4 bg-slate-50 border-t border-slate-100 flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pb-safe">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="w-full sm:w-auto px-4 py-3 sm:py-2.5 rounded-xl border border-slate-300 bg-white text-slate-700 font-semibold text-sm hover:bg-slate-100"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={submitting || preview.applied.length === 0 || !selectedStudent}
            title={!selectedStudent ? 'Selecione um aluno antes de confirmar' : undefined}
            className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed text-white font-semibold text-sm flex items-center justify-center gap-2 active:scale-[0.99] transition cursor-pointer"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{submitting ? 'Salvando...' : 'Confirmar Atestado'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
