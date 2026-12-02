import { useEffect } from 'preact/hooks';
import { GameIcon } from '../ui/Icons';
import styles from './GameModal.module.css';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: any;
}

export function GameModal({ isOpen, onClose, title, children }: Props) {
  useEffect(() => {
    if (!isOpen) return;
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', handler);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', handler);
      document.body.style.overflow = prev;
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div class={styles.backdrop} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div class={styles.modal} role="dialog" aria-modal="true" aria-label={title}>
        <header class={styles.header}>
          <div class={styles.titleWrap}>
            <GameIcon size={20} />
            <h2 class={styles.title}>{title}</h2>
          </div>
          <button class={styles.closeBtn} onClick={onClose} aria-label="Cerrar">✕</button>
        </header>
        <div class={styles.content}>{children}</div>
      </div>
    </div>
  );
}