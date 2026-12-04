import { useEffect, useMemo, useState } from 'react';
import { Printer, X, CheckSquare, Square, Loader2, Sun, Sunset, Moon, Clock } from 'lucide-react';
import { extractClassPeriod, PERIOD_ORDER } from '../utils/dateUtils';

const PERIOD_ICON = {
  Manhã: Sun,
  Tarde: Sunset,
  Noite: Moon,
  Integral: Clock,
  Outros: Clock
};

export function PrintOptionsModal({
  open,
  monthLabel,
  classes = [],
  currentClassName = '',
  loading = false,
  onClose,
  onConfirm
}) {
  const [selectedNames, setSelectedNames] = useState([]);

  useEffect(() => {
    if (open) {
      // Começa com a turma atual selecionada (ou todas se não houver atual)
      if (currentClassName && classes.some((c) => c.name === currentClassName)) {
        setSelectedNames([currentClassName]);
      } else {
        setSelectedNames(classes.map((c) => c.name));
      }
    }
  }, [open, classes, currentClassName]);

  // Agrupa turmas por período detectado no nome
  const periodsSummary = useMemo(() => {
    const groups = {};
    classes.forEach((cls) => {
      const period = extractClassPeriod(cls.name);
      if (!groups[period]) groups[period] = [];
      groups[period].push(cls.name);
    });
    return PERIOD_ORDER.filter((p) => groups[p]?.length > 0).map((period) => ({
      period,
      names: groups[period]
    }));
  }, [classes]);

  if (!open) return null;

  const selectedSet = new Set(selectedNames);

  function toggleClass(name) {
    setSelectedNames((prev) =>
      prev.includes(name) ? prev.filter((n) => n !== name) : [...prev, name]
    );
  }

  function selectAll() {
    setSelectedNames(classes.map((c) => c.name));
  }

  function selectPeriod(names) {
    setSelectedNames(names);
  }

  function clearSelection() {
    setSelectedNames([]);
  }

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-[1px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white w-full sm:max-w-lg max-h-[90vh] flex flex-col rounded-t-3xl sm:rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
        {/* Cabeçalho */}
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
              <Printer className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900">
                Escolher o que Imprimir
              </h2>
              <p className="text-xs text-slate-500 font-medium">{monthLabel} • 1 folha A4 por turma</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100"
            aria-label="Fechar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Corpo */}
        <div className="p-5 space-y-4 overflow-y-auto">
          {/* Atalhos por Período */}
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
              Seleção rápida por período
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={selectAll}
                className={`px-3 py-2 rounded-xl text-xs font-bold border transition ${
                  selectedNames.length === classes.length && classes.length > 0
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                }`}
              >
                Todas ({classes.length})
              </button>

              {periodsSummary.map(({ period, names }) => {
                const Icon = PERIOD_ICON[period] || Clock;
                const isExactMatch =
                  selectedNames.length === names.length &&
                  names.every((n) => selectedSet.has(n));
                return (
                  <button
                    key={period}
                    type="button"
                    onClick={() => selectPeriod(names)}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition ${
                      isExactMatch
                        ? 'bg-emerald-700 text-white border-emerald-700'
                        : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border-emerald-200'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>
                      {period} ({names.length})
                    </span>
                  </button>
                );
              })}

              {selectedNames.length > 0 && (
                <button
                  type="button"
                  onClick={clearSelection}
                  className="px-3 py-2 rounded-xl text-xs font-bold text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition"
                >
                  Limpar
                </button>
              )}
            </div>
          </div>

          {/* Lista de Turmas com Checkbox */}
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
              Ou marque as turmas desejadas ({selectedNames.length} de {classes.length})
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {classes.map((cls) => {
                const checked = selectedSet.has(cls.name);
                const period = extractClassPeriod(cls.name);
                return (
                  <button
                    key={cls.name}
                    type="button"
                    onClick={() => toggleClass(cls.name)}
                    className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl border text-left transition ${
                      checked
                        ? 'bg-slate-900/5 border-slate-900 text-slate-950'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {checked ? (
                      <CheckSquare className="w-4 h-4 text-slate-900 shrink-0" />
                    ) : (
                      <Square className="w-4 h-4 text-slate-300 shrink-0" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold truncate">{cls.name}</p>
                      <p className="text-[10px] font-semibold text-slate-500">{period}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Rodapé */}
        <div className="px-5 py-4 bg-slate-50 border-t border-slate-100 flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pb-safe">
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="w-full sm:w-auto px-4 py-3 sm:py-2.5 rounded-xl border border-slate-300 bg-white text-slate-700 font-semibold text-sm hover:bg-slate-100"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={loading || selectedNames.length === 0}
            onClick={() => onConfirm(selectedNames)}
            className="w-full sm:w-auto px-5 py-3 sm:py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 disabled:text-slate-500 text-white font-bold text-sm flex items-center justify-center gap-2 transition"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Printer className="w-4 h-4" />
            )}
            <span>
              {loading
                ? 'Preparando impressão...'
                : selectedNames.length === 1
                  ? 'Imprimir 1 turma'
                  : `Imprimir ${selectedNames.length} turmas`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
