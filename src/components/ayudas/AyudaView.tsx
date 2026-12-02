import { useState, useEffect } from 'preact/hooks';
import { AYUDAS_LITURGICAS } from '../../data/ayudasLiturgicas';
import type { AyudaLiturgica } from '../../types/himno';
import { useSettings } from '../../hooks/useSettings';
import { AyudaTvMode } from './AyudaTvMode';
import {
  PrintIcon,
  TvIcon,
  CloseIcon
} from '../ui/Icons';
import styles from './AyudaView.module.css';

interface AyudaViewProps {
  id: string;
  onNavigateHome?: () => void;
  returnTo?: string;
  onClose?: () => void;
}

export function AyudaView({ id, onNavigateHome, returnTo, onClose }: AyudaViewProps) {
  const [ayuda, setAyuda] = useState<AyudaLiturgica | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showTv, setShowTv] = useState(false);
  const { color, theme } = useSettings();

  useEffect(() => {
    const found = AYUDAS_LITURGICAS.find(a => a.id === id);
    if (found) {
      setAyuda(found);
    } else {
      setError(`Ayuda litúrgica no encontrada`);
    }
    setLoading(false);
  }, [id]);

  const handlePrint = () => {
    window.print();
  };

  if (loading) {
    return (
      <div class={styles.container} data-theme={theme}>
        <div class={styles.loading}>Cargando...</div>
      </div>
    );
  }

  if (error || !ayuda) {
    return (
      <div class={styles.container} data-theme={theme}>
        <div class={styles.error}>
          <p>{error || 'Ayuda no encontrada'}</p>
          <button class={`${styles.actionBtn} ${styles[color]}`} onClick={onNavigateHome}>
            Volver
          </button>
        </div>
      </div>
    );
  }

  const isOverlay = !!onClose;

  return (
    <div class={`${styles.container} ${isOverlay ? styles.overlay : ''}`} data-theme={theme}>
      <header class={`${styles.header} ${styles[color]}`}>
        <div class={styles.headerLeft}>
          <button class={styles.iconBtn} onClick={() => onClose ? onClose() : (returnTo ? (window.location.hash = returnTo) : onNavigateHome?.())} title="Cerrar">
            <CloseIcon size={24} />
          </button>
        </div>
        <div class={styles.headerCenter}>
          <span class={styles.headerTitle}>{ayuda.titulo}</span>
        </div>
        <div class={styles.headerRight}>
          <button class={styles.iconBtn} onClick={() => setShowTv(true)} title="Modo TV">
            <TvIcon size={24} />
          </button>
          <button class={styles.iconBtn} onClick={handlePrint} title="Imprimir">
            <PrintIcon size={24} />
          </button>
        </div>
      </header>

      <main class={styles.main}>
        <h1 class={styles.title}>{ayuda.titulo}</h1>
        {ayuda.referencia && (
          <p class={styles.reference}>{ayuda.referencia}</p>
        )}

        <div class={styles.text}>
          {ayuda.texto.map((linea, i) => {
            const match = linea.match(/^(\d+\.\s*)(.*)/);
            if (linea === '') {
              return <div key={i} class={styles.spacer} />;
            }
            if (match) {
              return (
                <p key={i} class={styles.line}>
                  <span class={styles.mandamientoNum}>{match[1]}</span>
                  {match[2]}
                </p>
              );
            }
            return <p key={i} class={styles.line}>{linea}</p>;
          })}
        </div>
      </main>

      {showTv && (
        <AyudaTvMode ayuda={ayuda} onClose={() => setShowTv(false)} theme={theme} />
      )}
    </div>
  );
}
