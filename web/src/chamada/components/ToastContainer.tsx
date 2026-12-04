import { CheckCircle2, AlertCircle, AlertTriangle, Info, X } from 'lucide-react';
import { useToast } from '../context/ToastContext';

const STYLES = {
  success: {
    container: 'bg-emerald-600 text-white border-emerald-700',
    Icon: CheckCircle2
  },
  error: {
    container: 'bg-red-600 text-white border-red-700',
    Icon: AlertCircle
  },
  warning: {
    container: 'bg-amber-500 text-slate-950 border-amber-600',
    Icon: AlertTriangle
  },
  info: {
    container: 'bg-slate-800 text-white border-slate-900',
    Icon: Info
  }
};

export function ToastContainer() {
  const { toasts, removeToast } = useToast();

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="no-print fixed top-4 right-4 left-4 sm:left-auto sm:w-96 z-50 flex flex-col gap-2 pointer-events-none"
    >
      {toasts.map((item) => {
        const cfg = STYLES[item.type] || STYLES.info;
        const Icon = cfg.Icon;
        return (
          <div
            key={item.id}
            className={`pointer-events-auto flex items-start gap-3 px-4 py-3 rounded-xl border shadow-lg text-sm font-medium transition-all ${cfg.container}`}
          >
            <Icon className="w-5 h-5 shrink-0 mt-0.5" />
            <p className="flex-1 leading-snug">{item.message}</p>
            <button
              type="button"
              onClick={() => removeToast(item.id)}
              className="opacity-80 hover:opacity-100 p-0.5 rounded-lg"
              aria-label="Fechar aviso"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
