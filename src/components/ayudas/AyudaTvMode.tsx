import { useState, useEffect, useCallback, useRef } from 'preact/hooks';
import type { AyudaLiturgica } from '../../types/himno';
import { CloseIcon, ChevronLeftIcon, ChevronRightIcon } from '../ui/Icons';
import styles from './AyudaTvMode.module.css';

interface AyudaTvModeProps {
  ayuda: AyudaLiturgica;
  onClose: () => void;
  color: string;
  theme: string;
}

const SLIDE_WIDTH = 800;
const UI_HIDE_DELAY = 1000;

export function AyudaTvMode({ ayuda, onClose, color, theme }: AyudaTvModeProps) {
  const [slide, setSlide] = useState(0);
  const [scale, setScale] = useState(1);
  const [uiVisible, setUiVisible] = useState(true);
  const uiTimer = useRef<number>(0);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const touchStartX = useRef(0);

  // Split text into chunks of max 8 lines for projection
  const chunks: string[][] = [];
  const lines = ayuda.texto.filter(l => l !== '');
  for (let i = 0; i < lines.length; i += 8) {
    chunks.push(lines.slice(i, i + 8));
  }
  if (chunks.length === 0) chunks.push([]);

  const totalSlides = 1 + chunks.length; // title slide + content slides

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

    const chunk = chunks[slide - 1];
    return (
      <div class={`${styles.slide} ${styles.verseSlide}`}>
        {chunk.map((line, i) => (
          <p key={i} class={styles.slideLine}>{line}</p>
        ))}
      </div>
    );
  };

  return (
    <div class={`${styles.container} ${styles[color]}`} data-theme={theme}>
      <div class={styles.wrapper} ref={wrapperRef} onTouchStart={handleTouchStart} onTouchEnd={handleTouchEnd}>
        <div class={styles.slideContainer} style={{ transform: `scale(${scale})`, transformOrigin: 'top center' }}>
          {renderSlide()}
        </div>
      </div>

      <div class={`${styles.controls} ${uiVisible ? styles.visible : styles.hidden}`}>
        <button class={styles.controlBtn} onClick={goPrev} disabled={slide === 0}>
          <ChevronLeftIcon size={24} />
        </button>
        <span class={styles.slideInfo}>{slide + 1} / {totalSlides}</span>
        <button class={styles.controlBtn} onClick={goNext} disabled={slide === totalSlides - 1}>
          <ChevronRightIcon size={24} />
        </button>
        <button class={styles.controlBtn} onClick={exitFullscreen}>
          <CloseIcon size={24} />
        </button>
      </div>
    </div>
  );
}
