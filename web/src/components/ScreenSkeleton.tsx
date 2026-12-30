import React from 'react';

interface ScreenSkeletonProps {
  titulo?: string;
  subtitulo?: string;
  cards?: number;
}

/**
 * Esqueleto não bloqueante exibido durante o carregamento inicial de cada módulo,
 * substituindo o modal bloqueante "Processando, aguarde..." na abertura da tela.
 */
export const ScreenSkeleton: React.FC<ScreenSkeletonProps> = ({
  titulo = 'Carregando módulo...',
  subtitulo = 'Buscando dados da escola selecionada',
  cards = 4
}) => {
  return (
    <div className="space-y-5" role="status" aria-live="polite" aria-busy="true">
      <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1.5">
          <div className="text-sm font-bold text-slate-800">{titulo}</div>
          <div className="text-xs text-slate-500">{subtitulo}</div>
        </div>
        <div className="flex items-center gap-2">
          <div className="h-9 w-24 rounded-xl bg-slate-100 animate-pulse" />
          <div className="h-9 w-28 rounded-xl bg-slate-200/80 animate-pulse" />
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {Array.from({ length: cards }).map((_, idx) => (
          <div
            key={idx}
            className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5 animate-pulse"
          >
            <div className="h-3.5 w-24 bg-slate-200 rounded" />
            <div className="h-7 w-16 bg-slate-200 rounded-lg" />
            <div className="h-3 w-32 bg-slate-100 rounded" />
          </div>
        ))}
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 animate-pulse">
        <div className="h-4 w-48 bg-slate-200 rounded" />
        <div className="h-12 w-full bg-slate-100 rounded-xl" />
        <div className="h-12 w-full bg-slate-100 rounded-xl" />
        <div className="h-12 w-3/4 bg-slate-100 rounded-xl" />
      </div>
    </div>
  );
};
