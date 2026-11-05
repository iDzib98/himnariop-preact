import { useState, useEffect, useRef } from 'preact/hooks';
import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { getExternalPdfUrl } from '../../services/api';
import {
  CloseIcon,
  ExpandIcon,
  CompressIcon,
  ZoomInIcon,
  ZoomOutIcon,
  DownloadIcon,
  PrintIcon,
  MoreIcon,
  CopyIcon,
  PdfIcon
} from '../ui/Icons';
import { AudioPlayer } from './AudioPlayer';
import styles from './PdfViewer.module.css';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorkerUrl;

const MIN_SCALE = 0.25;
const MAX_SCALE = 4;
const ZOOM_STEP = 0.25;

// Calidad de render. Se dibuja siempre por encima de la resolución de pantalla
// y el navegador se encarga de reducirla (con suavizado) al tamaño CSS.
const MIN_RENDER_SCALE = 1.5;
const RENDER_OVERSAMPLE = 1.25;
const MAX_DPR = 3;
const MAX_CANVAS_PIXELS = 12_000_000;
const MAX_CANVAS_DIMENSION = 8192;

const RENDER_DEBOUNCE_MS = 120;

interface PageSize {
  width: number;
  height: number;
}

interface PinchState {
  startDistance: number;
  startScale: number;
  startScrollLeft: number;
  startScrollTop: number;
  midX: number;
  midY: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function getRenderScale(displayScale: number, page: PageSize): number {
  const dpr = typeof window === 'undefined' ? 1 : Math.min(window.devicePixelRatio || 1, MAX_DPR);
  let renderScale = Math.max(displayScale * dpr * RENDER_OVERSAMPLE, MIN_RENDER_SCALE);

  // Evita canvases gigantes que pueden agotar la memoria en móviles.
  const maxByPixels = Math.sqrt(MAX_CANVAS_PIXELS / Math.max(page.width * page.height, 1));
  const maxByDimension = MAX_CANVAS_DIMENSION / Math.max(page.width, page.height, 1);
  renderScale = Math.min(renderScale, maxByPixels, maxByDimension);

  return renderScale;
}

interface PdfViewerProps {
  numero: number;
  onClose: () => void;
  color: string;
  theme: string;
}

export function PdfViewer({ numero, onClose, color, theme }: PdfViewerProps) {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [scale, setScale] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pageSizes, setPageSizes] = useState<PageSize[]>([]);
  const [visiblePages, setVisiblePages] = useState<number[]>([0]);
  const [isPrinting, setIsPrinting] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const canvasRefs = useRef<(HTMLCanvasElement | null)[]>([]);
  const pageRefs = useRef<(HTMLDivElement | null)[]>([]);
  const pdfDocRef = useRef<pdfjsLib.PDFDocumentProxy | null>(null);
  const loadingTaskRef = useRef<pdfjsLib.PDFDocumentLoadingTask | null>(null);
  const renderTasksRef = useRef<Record<number, pdfjsLib.RenderTask>>({});
  const renderGenerationRef = useRef(0);
  const scaleRef = useRef(scale);
  const pageSizesRef = useRef<PageSize[]>([]);
  const visiblePagesRef = useRef<number[]>([0]);

  const usePdfJs = theme === 'dark' || theme === 'oled' || theme === 'sepia';
  const invertColor = theme === 'dark' || theme === 'oled';
  const localPdfUrl = `/himnos/${numero}.pdf`;
  const pdfUrl = usePdfJs ? localPdfUrl : getExternalPdfUrl(numero);
  const googleViewerUrl = `https://docs.google.com/viewer?url=${encodeURIComponent(getExternalPdfUrl(numero))}&embedded=true`;

  useEffect(() => {
    scaleRef.current = scale;
  }, [scale]);

  useEffect(() => {
    pageSizesRef.current = pageSizes;
  }, [pageSizes]);

  useEffect(() => {
    visiblePagesRef.current = visiblePages;
  }, [visiblePages]);

  useEffect(() => {
    if (!isMenuOpen) return;

    const handlePointerDown = (event: PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setIsMenuOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsMenuOpen(false);
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isMenuOpen]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (!usePdfJs) return;

    let cancelled = false;
    setLoading(true);
    setError(null);
    setPageSizes([]);
    setVisiblePages([0]);
    pageSizesRef.current = [];
    visiblePagesRef.current = [0];

    Object.values(renderTasksRef.current).forEach(task => task.cancel());
    renderTasksRef.current = {};

    const loadPdf = async () => {
      try {
        const loadingTask = pdfjsLib.getDocument({ url: pdfUrl });
        loadingTaskRef.current = loadingTask;
        const pdf = await loadingTask.promise;

        if (cancelled) {
          await loadingTask.destroy();
          return;
        }

        pdfDocRef.current = pdf;

        const sizes = await Promise.all(
          Array.from({ length: pdf.numPages }, async (_, index) => {
            const page = await pdf.getPage(index + 1);
            const viewport = page.getViewport({ scale: 1 });
            return { width: viewport.width, height: viewport.height };
          })
        );

        if (cancelled) return;

        pageSizesRef.current = sizes;
        setPageSizes(sizes);

        const container = containerRef.current;
        let availableWidth = window.innerWidth - 24;
        if (container) {
          const containerStyles = window.getComputedStyle(container);
          const paddingX =
            parseFloat(containerStyles.paddingLeft || '0') +
            parseFloat(containerStyles.paddingRight || '0');
          availableWidth = container.clientWidth - paddingX;
        }

        const firstPageWidth = sizes[0]?.width || 1;
        const initialScale = clamp(availableWidth / firstPageWidth, MIN_SCALE, MAX_SCALE);
        scaleRef.current = initialScale;
        setScale(initialScale);
        setLoading(false);
      } catch (err) {
        if (cancelled) return;
        console.error('[PdfViewer] Error loading PDF:', err);
        setError('No se pudo cargar la partitura');
        setLoading(false);
      }
    };

    loadPdf();

    return () => {
      cancelled = true;
      renderGenerationRef.current += 1;
      Object.values(renderTasksRef.current).forEach(task => task.cancel());
      renderTasksRef.current = {};
      loadingTaskRef.current?.destroy().catch(() => {});
      loadingTaskRef.current = null;
      pdfDocRef.current = null;
    };
  }, [pdfUrl, usePdfJs]);

  // Observa qué páginas están cerca del viewport para renderizarlas solo cuando
  // hacen falta (y no mantener todas en alta resolución a la vez).
  useEffect(() => {
    if (!usePdfJs || pageSizes.length === 0) return;

    const container = containerRef.current;
    if (!container) return;

    const observer = new IntersectionObserver(
      entries => {
        setVisiblePages(previous => {
          const next = new Set(previous);
          for (const entry of entries) {
            const index = Number((entry.target as HTMLElement).dataset.pageIndex);
            if (Number.isNaN(index)) continue;
            if (entry.isIntersecting) next.add(index);
            else next.delete(index);
          }

          const sorted = Array.from(next).sort((a, b) => a - b);
          if (sorted.length === previous.length && sorted.every((value, i) => value === previous[i])) {
            return previous;
          }
          return sorted;
        });
      },
      { root: container, rootMargin: '200px 0px', threshold: 0 }
    );

    pageRefs.current.forEach(page => {
      if (page) observer.observe(page);
    });

    return () => observer.disconnect();
  }, [pageSizes, usePdfJs]);

  // Renderiza las páginas visibles tras un pequeño debounce para no lanzar
  // trabajos de render en cada frame mientras se hace pellizco/zoom.
  useEffect(() => {
    if (!usePdfJs || !pdfDocRef.current || pageSizes.length === 0) return;

    const generation = ++renderGenerationRef.current;
    const timer = window.setTimeout(() => {
      void renderVisiblePages(generation);
    }, RENDER_DEBOUNCE_MS);

    return () => window.clearTimeout(timer);
  }, [scale, pageSizes, visiblePages, usePdfJs]);

  const renderVisiblePages = async (generation: number) => {
    const pdf = pdfDocRef.current;
    const sizes = pageSizesRef.current;
    if (!pdf || sizes.length === 0) return;

    const displayScale = scaleRef.current;
    const indices = visiblePagesRef.current;

    for (const index of indices) {
      if (generation !== renderGenerationRef.current) return;

      const canvas = canvasRefs.current[index];
      const pageSize = sizes[index];
      if (!canvas || !pageSize) continue;

      const renderScale = getRenderScale(displayScale, pageSize);
      const width = Math.max(1, Math.round(pageSize.width * renderScale));
      const height = Math.max(1, Math.round(pageSize.height * renderScale));
      const renderKey = `${width}x${height}`;

      if (canvas.dataset.renderKey === renderKey && canvas.width === width && canvas.height === height) {
        continue;
      }

      const previousTask = renderTasksRef.current[index];
      if (previousTask) {
        try {
          previousTask.cancel();
          await previousTask.promise;
        } catch {
          // La cancelación de un render anterior es esperada.
        }
      }

      if (generation !== renderGenerationRef.current) return;

      try {
        const page = await pdf.getPage(index + 1);
        if (generation !== renderGenerationRef.current || !pdfDocRef.current) return;

        const viewport = page.getViewport({ scale: renderScale });
        canvas.width = width;
        canvas.height = height;

        const renderTask = page.render({ canvas, viewport, intent: 'display' });
        renderTasksRef.current[index] = renderTask;
        await renderTask.promise;

        canvas.dataset.renderKey = renderKey;
      } catch (err) {
        if (err instanceof pdfjsLib.RenderingCancelledException) return;
        console.error(`[PdfViewer] Error rendering page ${index + 1}:`, err);
      }
    }
  };

  const toggleFullscreen = () => {
    if (!isFullscreen) {
      document.documentElement.requestFullscreen?.();
    } else {
      document.exitFullscreen?.();
    }
    setIsFullscreen(!isFullscreen);
  };

  const zoomTo = (nextScale: number, anchorX?: number, anchorY?: number) => {
    const container = containerRef.current;
    const previousScale = scaleRef.current;
    const clampedScale = clamp(nextScale, MIN_SCALE, MAX_SCALE);
    if (clampedScale === previousScale) return;

    if (!container) {
      scaleRef.current = clampedScale;
      setScale(clampedScale);
      return;
    }

    const pointX = anchorX ?? container.clientWidth / 2;
    const pointY = anchorY ?? container.clientHeight / 2;
    const contentX = container.scrollLeft + pointX;
    const contentY = container.scrollTop + pointY;
    const ratio = clampedScale / previousScale;

    scaleRef.current = clampedScale;
    setScale(clampedScale);

    requestAnimationFrame(() => {
      container.scrollLeft = Math.max(0, contentX * ratio - pointX);
      container.scrollTop = Math.max(0, contentY * ratio - pointY);
    });
  };

  const zoomIn = () => zoomTo(scaleRef.current + ZOOM_STEP);
  const zoomOut = () => zoomTo(scaleRef.current - ZOOM_STEP);

  // Pellizcar para acercar/alejar y Ctrl + rueda (pinch en trackpad).
  useEffect(() => {
    if (!usePdfJs) return;

    const container = containerRef.current;
    if (!container) return;

    let pinch: PinchState | null = null;
    let scrollFrame = 0;

    const getDistance = (touches: TouchList) => {
      const [a, b] = [touches[0], touches[1]];
      return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1;
    };

    const handleTouchStart = (event: TouchEvent) => {
      if (event.touches.length !== 2) {
        pinch = null;
        return;
      }

      event.preventDefault();
      const [a, b] = [event.touches[0], event.touches[1]];
      const rect = container.getBoundingClientRect();
      pinch = {
        startDistance: getDistance(event.touches),
        startScale: scaleRef.current,
        startScrollLeft: container.scrollLeft,
        startScrollTop: container.scrollTop,
        midX: (a.clientX + b.clientX) / 2 - rect.left,
        midY: (a.clientY + b.clientY) / 2 - rect.top
      };
    };

    const handleTouchMove = (event: TouchEvent) => {
      if (!pinch || event.touches.length !== 2) return;

      event.preventDefault();
      const ratio = getDistance(event.touches) / pinch.startDistance;
      const nextScale = clamp(pinch.startScale * ratio, MIN_SCALE, MAX_SCALE);
      const scaleRatio = nextScale / pinch.startScale;

      scaleRef.current = nextScale;
      setScale(nextScale);

      const contentX = pinch.startScrollLeft + pinch.midX;
      const contentY = pinch.startScrollTop + pinch.midY;
      const nextScrollLeft = Math.max(0, contentX * scaleRatio - pinch.midX);
      const nextScrollTop = Math.max(0, contentY * scaleRatio - pinch.midY);

      cancelAnimationFrame(scrollFrame);
      scrollFrame = requestAnimationFrame(() => {
        container.scrollLeft = nextScrollLeft;
        container.scrollTop = nextScrollTop;
      });
    };

    const handleTouchEnd = (event: TouchEvent) => {
      if (event.touches.length < 2) pinch = null;
    };

    const handleWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;

      event.preventDefault();
      const rect = container.getBoundingClientRect();
      const factor = Math.exp(-event.deltaY * 0.002);
      zoomTo(scaleRef.current * factor, event.clientX - rect.left, event.clientY - rect.top);
    };

    container.addEventListener('touchstart', handleTouchStart, { passive: false });
    container.addEventListener('touchmove', handleTouchMove, { passive: false });
    container.addEventListener('touchend', handleTouchEnd);
    container.addEventListener('touchcancel', handleTouchEnd);
    container.addEventListener('wheel', handleWheel, { passive: false });

    return () => {
      cancelAnimationFrame(scrollFrame);
      container.removeEventListener('touchstart', handleTouchStart);
      container.removeEventListener('touchmove', handleTouchMove);
      container.removeEventListener('touchend', handleTouchEnd);
      container.removeEventListener('touchcancel', handleTouchEnd);
      container.removeEventListener('wheel', handleWheel);
    };
  }, [usePdfJs]);

  const handlePrint = async () => {
    if (isPrinting) return;
    setIsPrinting(true);

    // Se abre la ventana de inmediato (dentro del gesto del usuario) para que
    // el navegador no la bloquee mientras se generan las imágenes.
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      setIsPrinting(false);
      window.alert('No se pudo abrir la ventana de impresión. Revisa el bloqueador de ventanas emergentes.');
      return;
    }

    printWindow.document.write(
      '<!doctype html><html><head><meta charset="utf-8"><title>Preparando partitura...</title></head>' +
        '<body style="font-family: sans-serif; padding: 24px;">Preparando partitura...</body></html>'
    );
    printWindow.document.close();

    let temporaryLoadingTask: pdfjsLib.PDFDocumentLoadingTask | null = null;

    try {
      let pdf = pdfDocRef.current;
      if (!pdf) {
        temporaryLoadingTask = pdfjsLib.getDocument({ url: localPdfUrl });
        pdf = await temporaryLoadingTask.promise;
      }

      const printScale = 2;
      const pages: string[] = [];

      for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
        const page = await pdf.getPage(pageNumber);
        const viewport = page.getViewport({ scale: printScale });
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(viewport.width);
        canvas.height = Math.round(viewport.height);

        const context = canvas.getContext('2d');
        if (!context) continue;

        context.fillStyle = '#ffffff';
        context.fillRect(0, 0, canvas.width, canvas.height);

        await page.render({ canvas, viewport, intent: 'print' }).promise;
        pages.push(`<img src="${canvas.toDataURL('image/jpeg', 0.95)}" alt="Página ${pageNumber}">`);

        // Libera la memoria del canvas temporal.
        canvas.width = 0;
        canvas.height = 0;
      }

      if (printWindow.closed) return;

      printWindow.document.open();
      printWindow.document.write(
        '<!doctype html><html><head><meta charset="utf-8">' +
          `<title>Himno ${numero}</title>` +
          '<style>' +
          '@page { size: auto; margin: 8mm; }' +
          'html, body { margin: 0; padding: 0; background: #fff; }' +
          'img { display: block; width: 100%; height: auto; page-break-after: always; break-after: page; }' +
          'img:last-child { page-break-after: auto; break-after: auto; }' +
          '</style></head><body>' +
          pages.join('') +
          '</body></html>'
      );
      printWindow.document.close();

      const images = Array.from(printWindow.document.images);
      await Promise.all(
        images.map(image =>
          image.complete
            ? Promise.resolve()
            : new Promise<void>(resolve => {
                image.addEventListener('load', () => resolve(), { once: true });
                image.addEventListener('error', () => resolve(), { once: true });
              })
        )
      );

      if (printWindow.closed) return;
      printWindow.focus();
      printWindow.print();
    } catch (err) {
      console.error('[PdfViewer] Error printing PDF:', err);
      if (!printWindow.closed) printWindow.close();
      window.alert('No se pudo preparar la partitura para imprimir.');
    } finally {
      temporaryLoadingTask?.destroy().catch(() => {});
      setIsPrinting(false);
    }
  };

  const handleCopyLink = async () => {
    setIsMenuOpen(false);
    const link = new URL(localPdfUrl, window.location.origin).toString();

    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard no disponible');
      await navigator.clipboard.writeText(link);
      setToast('Enlace copiado');
    } catch {
      window.prompt('Copia el enlace de la partitura:', link);
    }
  };

  return (
    <div class={styles.container}>
      <header class={`${styles.header} ${styles[color]}`}>
        <button class={styles.closeBtn} onClick={onClose}>
          <CloseIcon size={24} />
        </button>
        <div class={styles.zoomControls}>
          {usePdfJs && (
            <>
              <button class={styles.controlBtn} onClick={zoomOut} title="Alejar">
                <ZoomOutIcon size={20} />
              </button>
              <span class={styles.scaleInfo}>{Math.round(scale * 100)}%</span>
              <button class={styles.controlBtn} onClick={zoomIn} title="Acercar">
                <ZoomInIcon size={20} />
              </button>
            </>
          )}
        </div>
        <div class={styles.headerActions}>
          <div ref={menuRef} class={styles.menuContainer}>
            <button
              class={styles.controlBtn}
              onClick={() => setIsMenuOpen(open => !open)}
              title="Más opciones"
              aria-haspopup="menu"
              aria-expanded={isMenuOpen}
            >
              <MoreIcon size={20} />
            </button>

            {isMenuOpen && (
              <div class={styles.menu} role="menu">
                <a
                  class={styles.menuItem}
                  href={localPdfUrl}
                  download={`Himno-${numero}.pdf`}
                  role="menuitem"
                  onClick={() => setIsMenuOpen(false)}
                >
                  <DownloadIcon size={18} />
                  <span>Descargar PDF</span>
                </a>
                <button
                  class={styles.menuItem}
                  onClick={() => {
                    setIsMenuOpen(false);
                    void handlePrint();
                  }}
                  disabled={isPrinting}
                  role="menuitem"
                >
                  <PrintIcon size={18} />
                  <span>{isPrinting ? 'Preparando impresión...' : 'Imprimir'}</span>
                </button>
                <a
                  class={styles.menuItem}
                  href={localPdfUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  role="menuitem"
                  onClick={() => setIsMenuOpen(false)}
                >
                  <PdfIcon size={18} />
                  <span>Abrir PDF en nueva pestaña</span>
                </a>
                <button class={styles.menuItem} onClick={handleCopyLink} role="menuitem">
                  <CopyIcon size={18} />
                  <span>Copiar enlace</span>
                </button>
              </div>
            )}
          </div>

          <button
            class={styles.controlBtnFullscreen}
            onClick={toggleFullscreen}
            title={isFullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'}
          >
            {isFullscreen ? <CompressIcon size={20} /> : <ExpandIcon size={20} />}
          </button>
        </div>
      </header>

      <main class={styles.main}>
        {usePdfJs ? (
          <div
            ref={containerRef}
            class={`${styles.pdfJsContainer} ${
              theme === 'oled' ? styles.oled : theme === 'sepia' ? styles.sepia : styles.dark
            }`}
          >
            {loading && <div class={styles.loading}>Cargando partitura...</div>}
            {error && <div class={styles.error}>{error}</div>}
            {!loading && !error && (
              <div class={styles.pages}>
                {pageSizes.map((pageSize, index) => (
                  <div
                    key={index}
                    ref={element => {
                      pageRefs.current[index] = element;
                    }}
                    class={styles.pageWrapper}
                    data-page-index={index}
                    style={{
                      width: `${pageSize.width * scale}px`,
                      height: `${pageSize.height * scale}px`
                    }}
                  >
                    <canvas
                      ref={element => {
                        canvasRefs.current[index] = element;
                      }}
                      class={`${styles.canvas} ${invertColor ? styles.inverted : ''}`}
                      aria-label={`Página ${index + 1} de ${pageSizes.length}`}
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div
            class={`${styles.iframeContainer} ${
              theme === 'oled' ? styles.oled : theme === 'sepia' ? styles.sepia : theme === 'dark' ? styles.dark : ''
            }`}
          >
            <iframe
              src={googleViewerUrl}
              class={styles.iframe}
              title={`Partitura Himno ${numero}`}
              allowFullScreen
            />
          </div>
        )}
      </main>

      <AudioPlayer himnoNumero={numero} color={color} theme={theme} />

      {toast && (
        <div class={styles.toast} role="status">
          {toast}
        </div>
      )}
    </div>
  );
}
