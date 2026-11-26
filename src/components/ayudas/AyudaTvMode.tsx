import { useState, useEffect, useCallback, useRef } from 'preact/hooks';
import type { AyudaLiturgica } from '../../types/himno';
import { ChevronLeftIcon, ChevronRightIcon, CloseIcon } from '../ui/Icons';
import styles from './AyudaTvMode.module.css';

interface AyudaTvModeProps {
  ayuda: AyudaLiturgica;
  onClose: () => void;
  color?: string;
  theme: string;
}

const SLIDE_WIDTH = 800;

const CHARS_PER_LINE = 20;
const MAX_LINES_PER_SLIDE = 8;
const UI_HIDE_DELAY = 1000;

export function AyudaTvMode({ ayuda, onClose, theme }: AyudaTvModeProps) {
  const [slide, setSlide] = useState(0);
  const [scale, setScale] = useState(1);
  const [uiVisible, setUiVisible] = useState(true);
  const uiTimer = useRef<number>(0);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const touchStartX = useRef(0);

  const estimateLines = (text: string): number => {
    if (!text) return 0;
    const words = text.split(' ');
    let lines = 1;
    let currentLineLength = 0;
    for (const word of words) {
      if (currentLineLength + word.length + 1 > CHARS_PER_LINE) {
        lines++;
        currentLineLength = word.length;
      } else {
        currentLineLength += word.length + 1;
      }
    }
    return lines;
  };

  const contentSlides: string[][] = [];
  const nonEmptyLines = ayuda.texto.filter(l => l.trim() !== '');

  // Check if a chunk is just a number followed by a period (e.g., "2." or "10.")
  const isLoneNumber = (text: string): boolean => {
    return /^\d+\.\s*$/.test(text.trim());
  };

  // Merge any chunks that are just a number + period with adjacent chunks
  const mergeLoneNumbers = (chunks: string[]): string[] => {
    const result: string[] = [];
    for (let i = 0; i < chunks.length; i++) {
      if (isLoneNumber(chunks[i])) {
        if (result.length > 0) {
          result[result.length - 1] = result[result.length - 1] + ' ' + chunks[i];
        } else if (i + 1 < chunks.length) {
          chunks[i + 1] = chunks[i] + ' ' + chunks[i + 1];
        } else {
          result.push(chunks[i]);
        }
      } else {
        result.push(chunks[i]);
      }
    }
    return result;
  };

  // Split a long paragraph into smaller chunks
  const splitLongText = (text: string): string[] => {
    const est = estimateLines(text);
    if (est <= MAX_LINES_PER_SLIDE) return [text];

    // Try splitting by sentences (periods)
    const sentences = text.match(/[^.!?]+[.!?]+/g);
    if (sentences && sentences.length > 1) {
      const result: string[] = [];
      for (const s of sentences) {
        const trimmed = s.trim();
        if (estimateLines(trimmed) > MAX_LINES_PER_SLIDE) {
          result.push(...splitByCharCount(trimmed));
        } else {
          result.push(trimmed);
        }
      }
      return mergeLoneNumbers(result);
    }

    // Try splitting by commas, colons, or semicolons
    const parts = text.split(/(?<=[,:;])\s+/);
    if (parts.length > 1) {
      const result: string[] = [];
      let current = '';
      for (const part of parts) {
        const combined = current ? current + ' ' + part : part;
        if (estimateLines(combined) > MAX_LINES_PER_SLIDE && current) {
          result.push(current.trim());
          current = part;
        } else {
          current = combined;
        }
      }
      if (current.trim()) result.push(current.trim());
      if (result.length > 1) {
        return mergeLoneNumbers(result);
      }
    }

    // Last resort: split by character count
    const charResult = splitByCharCount(text);
    return mergeLoneNumbers(charResult);
  };

  const splitByCharCount = (text: string): string[] => {
    const maxChars = MAX_LINES_PER_SLIDE * CHARS_PER_LINE;
    const result: string[] = [];
    const words = text.split(' ');
    let current = '';
    for (const word of words) {
      const combined = current ? current + ' ' + word : word;
      if (combined.length > maxChars && current) {
        result.push(current.trim());
        current = word;
      } else {
        current = combined;
      }
    }
    if (current.trim()) result.push(current.trim());
    return result.length > 0 ? result : [text];
  };

  const expandedLines: string[] = [];
  for (const line of nonEmptyLines) {
    const est = estimateLines(line);
    if (est > MAX_LINES_PER_SLIDE) {
      expandedLines.push(...splitLongText(line));
    } else {
      expandedLines.push(line);
    }
  }

  let currentChunk: string[] = [];
  let currentLineCount = 0;

  for (const line of expandedLines) {
    const lineEstimate = estimateLines(line);
    if (currentLineCount + lineEstimate > MAX_LINES_PER_SLIDE && currentChunk.length > 0) {
      contentSlides.push(currentChunk);
      currentChunk = [line];
      currentLineCount = lineEstimate;
    } else {
      currentChunk.push(line);
      currentLineCount += lineEstimate;
    }
  }
  if (currentChunk.length > 0) {
    contentSlides.push(currentChunk);
  }
  if (contentSlides.length === 0) contentSlides.push([]);

  const totalSlides = 1 + contentSlides.length;

  const showUi = useCallback(() => {
    setUiVisible(true);
    window.clearTimeout(uiTimer.current);
    uiTimer.current = window.setTimeout(() => setUiVisible(false), UI_HIDE_DELAY);
  }, []);

  const goNext = useCallback(() => {
    setSlide(s => Math.min(s + 1, totalSlides - 1));
    showUi();
  }, [totalSlides, showUi]);

  const goPrev = useCallback(() => {
    setSlide(s => Math.max(s - 1, 0));
    showUi();
  }, [showUi]);

  const exitFullscreen = useCallback(() => {
    if (document.fullscreenElement) {
      document.exitFullscreen?.();
    }
    onClose();
  }, [onClose]);

  useEffect(() => {
    const container = document.documentElement;
    const requestFs = () => {
      if (container.requestFullscreen) {
        container.requestFullscreen().catch(() => {});
      }
    };
    requestFs();

    const handleFsChange = () => {
      if (!document.fullscreenElement) {
        onClose();
      }
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleFsChange);
    };
  }, [onClose]);

  useEffect(() => {
    const calculateScale = () => {
      const scaleX = window.innerWidth / SLIDE_WIDTH;
      setScale(window.innerHeight > window.innerWidth ? Math.max(1, scaleX) : scaleX);
    };
    calculateScale();
    window.addEventListener('resize', calculateScale);
    return () => window.removeEventListener('resize', calculateScale);
  }, []);

  useEffect(() => {
    const handleMouseMove = () => showUi();
    window.addEventListener('mousemove', handleMouseMove);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.clearTimeout(uiTimer.current);
    };
  }, [showUi]);

  useEffect(() => {
    showUi();
  }, [slide, showUi]);

  const handleTouchStart = useCallback((e: TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
  }, []);

  const handleTouchEnd = useCallback((e: TouchEvent) => {
    const deltaX = e.changedTouches[0].clientX - touchStartX.current;
    const minSwipe = 50;
    if (Math.abs(deltaX) > minSwipe) {
      if (deltaX > 0) goPrev();
      else goNext();
    }
  }, [goNext, goPrev]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      switch (e.key) {
        case 'ArrowRight':
        case 'ArrowDown':
        case ' ':
          e.preventDefault();
          goNext();
          break;
        case 'ArrowLeft':
        case 'ArrowUp':
          e.preventDefault();
          goPrev();
          break;
        case 'Escape':
        case 'Home':
          exitFullscreen();
          break;
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [goNext, goPrev, exitFullscreen]);

  const renderSlide = () => {
    if (slide === 0) {
      return (
        <div class={`${styles.slide} ${styles.titleSlide}`}>
          <h1 class={styles.slideTitle}>{ayuda.titulo}</h1>
          {ayuda.referencia && <p class={styles.slideRef}>{ayuda.referencia}</p>}
        </div>
      );
    }

    const chunk = contentSlides[slide - 1];
    return (
      <div class={`${styles.slide} ${styles.verseSlide}`}>
        <div class={styles.verseContent}>
          {chunk.map((line, i) => {
            // Wrap mandamiento numbers (e.g., "2.", "10.") in nowrap span
            const match = line.match(/^(\d+\.\s*)(.*)/);
            if (match) {
              return (
                <p key={i} class={styles.slideLine}>
                  <span class={styles.mandamientoNum}>{match[1]}</span>
                  {match[2]}
                </p>
              );
            }
            return <p key={i} class={styles.slideLine}>{line}</p>;
          })}
        </div>
      </div>
    );
  };

  const uiClass = uiVisible ? '' : styles.hidden;

  return (
    <div class={styles.container} data-theme={theme} onMouseMove={showUi}>
      <div class={`${styles.topLeft} ${uiClass}`}>
        <button class={styles.exitBtn} onClick={(e) => { e.stopPropagation(); exitFullscreen(); }} title="Salir (Esc)">
          <CloseIcon size={22} />
        </button>
      </div>

      <main
        class={styles.main}
        onClick={goNext}
        onContextMenu={(e) => e.preventDefault()}
        onMouseUp={(e) => { if (e.button === 2) goPrev(); }}
        onWheel={(e) => { if (e.deltaY > 0) goNext(); else goPrev(); }}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        <div
          class={styles.slideWrapper}
          ref={wrapperRef}
          style={{ transform: `scale(${scale})` }}
        >
          {renderSlide()}
        </div>
      </main>

      <div class={`${styles.bottomCenter} ${uiClass}`}>
        <button class={styles.arrowBtn} onClick={(e) => { e.stopPropagation(); goPrev(); }} disabled={slide <= 0} title="Anterior">
          <ChevronLeftIcon size={22} />
        </button>
        {totalSlides > 20 ? (
          <span class={styles.slideCounter}>{slide + 1} / {totalSlides}</span>
        ) : (
          <div class={styles.progress}>
            {Array.from({ length: totalSlides }).map((_, i) => (
              <div
                key={i}
                class={`${styles.dot} ${i === slide ? styles.activeDot : ''}`}
                onClick={(e) => {
                  e.stopPropagation();
                  setSlide(i);
                  showUi();
                }}
              />
            ))}
          </div>
        )}
        <button class={styles.arrowBtn} onClick={(e) => { e.stopPropagation(); goNext(); }} disabled={slide >= totalSlides - 1} title="Siguiente">
          <ChevronRightIcon size={22} />
        </button>
      </div>
    </div>
  );
}
