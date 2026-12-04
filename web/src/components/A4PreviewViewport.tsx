import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Maximize2, Printer, ZoomIn, ZoomOut } from 'lucide-react';

// Largura padrão de uma folha A4 (210mm) em pixels CSS (96 DPI)
const A4_WIDTH_PX = 793.7;
const A4_MIN_HEIGHT_PX = 1122.5;

interface A4PreviewViewportProps {
  children: React.ReactNode;
  title?: string;
  onPrint?: () => void;
  printLabel?: string;
  printDisabled?: boolean;
  /** Chave que muda quando a quantidade de folhas muda (ex.: lote de conclusão) */
  contentKey?: string | number;
}

export const A4PreviewViewport: React.FC<A4PreviewViewportProps> = ({
  children,
  title = 'Pré-visualização A4',
  onPrint,
  printLabel = 'Imprimir / PDF',
  printDisabled = false,
  contentKey
}) => {
  const outerRef = useRef<HTMLDivElement | null>(null);
  const scalerRef = useRef<HTMLDivElement | null>(null);

  const [containerWidth, setContainerWidth] = useState<number>(A4_WIDTH_PX);
  const [contentHeight, setContentHeight] = useState<number>(A4_MIN_HEIGHT_PX);
  const [zoomMode, setZoomMode] = useState<'fit' | 'custom'>('fit');
  const [customScale, setCustomScale] = useState<number>(1);

  // Mede a largura disponível do container (subtraindo o padding horizontal interno)
  useLayoutEffect(() => {
    const outer = outerRef.current;
    if (!outer) return;

    const updateWidth = () => {
      if (outer.clientWidth <= 0) return;
      const style = window.getComputedStyle(outer);
      const padX =
        (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
      const available = Math.max(240, outer.clientWidth - padX);
      setContainerWidth(available);
    };

    updateWidth();

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(updateWidth);
      ro.observe(outer);
      return () => ro.disconnect();
    }

    window.addEventListener('resize', updateWidth);
    return () => window.removeEventListener('resize', updateWidth);
  }, []);

  // Mede a altura natural (não escalada) das folhas A4 renderizadas
  useEffect(() => {
    const scaler = scalerRef.current;
    if (!scaler) return;

    const updateHeight = () => {
      const h = scaler.scrollHeight || scaler.offsetHeight;
      if (!h) return;
      setContentHeight(Math.max(A4_MIN_HEIGHT_PX, h));
    };

    updateHeight();

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(updateHeight);
      ro.observe(scaler);
      return () => ro.disconnect();
    }
  }, [contentKey]);

  const fitScale = Math.min(1, Number((containerWidth / A4_WIDTH_PX).toFixed(4)));
  const effectiveScale = zoomMode === 'fit' ? fitScale : customScale;
  const isScaled = effectiveScale < 0.999;
  const showMobileBar = fitScale < 0.99 || zoomMode === 'custom';
  const zoomPercent = Math.round(effectiveScale * 100);

  function handleZoomIn() {
    const next = Math.min(1.25, Number((effectiveScale + 0.15).toFixed(2)));
    setZoomMode('custom');
    setCustomScale(next);
  }

  function handleZoomOut() {
    const minScale = Math.max(0.3, Number((fitScale * 0.85).toFixed(2)));
    const next = Math.max(minScale, Number((effectiveScale - 0.15).toFixed(2)));
    setZoomMode('custom');
    setCustomScale(next);
  }

  function handleFit() {
    setZoomMode('fit');
  }

  function handleFullSize() {
    setZoomMode('custom');
    setCustomScale(1);
  }

  const stageWidth = Math.ceil(A4_WIDTH_PX * effectiveScale);
  const stageHeight = Math.ceil(contentHeight * effectiveScale);

  return (
    <div className="space-y-2.5 print:space-y-0">
      {/* Barra de Visualização Mobile / Zoom (oculta na impressão) */}
      {showMobileBar && (
        <div className="no-print bg-white rounded-2xl border border-slate-200 px-3 py-2.5 shadow-xs flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-xs font-bold text-slate-800 truncate">{title}</span>
            <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-bold tabular-nums shrink-0">
              {zoomPercent}%
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5">
              <button
                type="button"
                onClick={handleZoomOut}
                className="h-7 w-7 rounded-md hover:bg-white text-slate-700 inline-flex items-center justify-center cursor-pointer"
                title="Diminuir zoom"
                aria-label="Diminuir zoom"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleFit}
                className={`h-7 px-2 rounded-md text-[11px] font-bold inline-flex items-center gap-1 transition cursor-pointer ${
                  zoomMode === 'fit'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-700 hover:bg-white'
                }`}
                title="Ajustar folha inteira à largura da tela"
              >
                <Maximize2 className="w-3 h-3" />
                Ajustar
              </button>
              <button
                type="button"
                onClick={handleFullSize}
                className={`h-7 px-2 rounded-md text-[11px] font-bold transition cursor-pointer ${
                  zoomMode === 'custom' && Math.abs(customScale - 1) < 0.02
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-700 hover:bg-white'
                }`}
                title="Visualizar em tamanho real (100%)"
              >
                100%
              </button>
              <button
                type="button"
                onClick={handleZoomIn}
                className="h-7 w-7 rounded-md hover:bg-white text-slate-700 inline-flex items-center justify-center cursor-pointer"
                title="Aumentar zoom"
                aria-label="Aumentar zoom"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>

            {onPrint && (
              <button
                type="button"
                onClick={onPrint}
                disabled={printDisabled}
                className="h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs transition cursor-pointer disabled:opacity-50"
              >
                <Printer className="w-3.5 h-3.5" />
                {printLabel}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Moldura com escala automática na tela e 100% original (210mm x 297mm) na impressão */}
      <div
        ref={outerRef}
        className="a4-preview-outer w-full overflow-x-auto rounded-2xl bg-slate-200/60 border border-slate-200/90 p-2 sm:p-4 lg:bg-transparent lg:border-0 lg:p-0 lg:rounded-none print:overflow-visible print:p-0 print:bg-transparent print:border-0"
      >
        <div
          className="a4-preview-stage mx-auto relative print:w-full print:h-auto print:m-0"
          style={
            isScaled || zoomMode === 'custom'
              ? {
                  width: `${stageWidth}px`,
                  height: `${stageHeight}px`
                }
              : undefined
          }
        >
          <div
            ref={scalerRef}
            className="a4-preview-scaler print:transform-none print:w-full"
            style={
              isScaled || zoomMode === 'custom'
                ? {
                    width: '210mm',
                    transform: `scale(${effectiveScale})`,
                    transformOrigin: 'top left'
                  }
                : {
                    width: '210mm',
                    margin: '0 auto'
                  }
            }
          >
            {children}
          </div>
        </div>
      </div>
    </div>
  );
};
