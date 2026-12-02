import { useState, useEffect, useRef, useCallback } from 'preact/hooks';
import type { WordSearchPuzzle } from '../../services/gameGenerator';
import type { GameMode, GameScore } from '../../types/game';
import styles from './WordSearchGame.module.css';

interface Props {
  puzzle: WordSearchPuzzle;
  contextId: string;
  mode: GameMode;
  bestScore: { score: number; time: number; hintsUsed?: number } | null;
  onScore: (score: GameScore) => void;
  onNewPractice: () => void;
  onPlayRanked: () => void;
  onShowLeaderboard: () => void;
}

interface Cell { r: number; c: number; }

function key(r: number, c: number) { return `${r},${c}`; }

function pathBetween(start: Cell, end: Cell): Cell[] | null {
  const dr = Math.sign(end.r - start.r);
  const dc = Math.sign(end.c - start.c);
  const stepsR = Math.abs(end.r - start.r);
  const stepsC = Math.abs(end.c - start.c);
  if (!(dr === 0 || dc === 0 || stepsR === stepsC)) return null;
  const steps = Math.max(stepsR, stepsC);
  const out: Cell[] = [];
  for (let i = 0; i <= steps; i++) out.push({ r: start.r + dr * i, c: start.c + dc * i });
  return out;
}

export function WordSearchGame({ puzzle, contextId, mode, bestScore, onScore, onNewPractice, onPlayRanked, onShowLeaderboard }: Props) {
  const [found, setFound] = useState<Set<string>>(new Set());
  const [foundCells, setFoundCells] = useState<Set<string>>(new Set());
  const [path, setPath] = useState<Cell[]>([]);
  const [dragging, setDragging] = useState(false);
  const startRef = useRef<Cell | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [running, setRunning] = useState(true);
  const [message, setMessage] = useState('');
  const [hintsUsed, setHintsUsed] = useState(0);
  const [completed, setCompleted] = useState<GameScore | null>(null);
  const completedRef = useRef(false);
  const gridRef = useRef<HTMLDivElement>(null);

  const total = puzzle.words.length;

  useEffect(() => {
    if (!running || completedRef.current) return;
    const id = setInterval(() => setSeconds(s => s + 1), 1000);
    return () => clearInterval(id);
  }, [running]);

  const finish = useCallback((foundCount: number, hintCount: number, secs: number) => {
    if (completedRef.current) return;
    completedRef.current = true;
    setRunning(false);
    const score = Math.max(0, total * 100 + Math.max(0, 300 - secs) - hintCount * 50);
    const gs: GameScore = {
      contextId,
      score,
      time: secs,
      wordsFound: foundCount,
      totalWords: total,
      hintsUsed: hintCount,
      mode,
      updatedAt: Date.now(),
    };
    setCompleted(gs);
    onScore(gs);
  }, [contextId, mode, onScore, total]);

  useEffect(() => {
    if (total > 0 && found.size === total && !completedRef.current) {
      finish(found.size, hintsUsed, seconds);
    }
  }, [found, total, hintsUsed, seconds, finish]);

  const markWordFound = useCallback((word: string) => {
    const placement = puzzle.placements.find(p => p.word === word);
    if (!placement) return;
    setFound(prev => {
      if (prev.has(word)) return prev;
      const next = new Set(prev);
      next.add(word);
      return next;
    });
    setFoundCells(prev => {
      const next = new Set(prev);
      for (let i = 0; i < placement.word.length; i++) {
        next.add(key(placement.row + placement.dr * i, placement.col + placement.dc * i));
      }
      return next;
    });
  }, [puzzle]);

  const handleDown = useCallback((r: number, c: number, e: PointerEvent) => {
    if (completedRef.current) return;
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    setDragging(true);
    startRef.current = { r, c };
    setPath([{ r, c }]);
  }, []);

  const handleMove = useCallback((e: PointerEvent) => {
    if (!startRef.current) return;
    const el = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
    const cell = el?.closest?.('[data-r][data-c]') as HTMLElement | null;
    if (!cell) return;
    const r = Number(cell.dataset.r);
    const c = Number(cell.dataset.c);
    if (Number.isNaN(r) || Number.isNaN(c)) return;
    const p = pathBetween(startRef.current, { r, c });
    if (p) setPath(p);
  }, []);

  const handleUp = useCallback(() => {
    if (!dragging) return;
    setDragging(false);
    if (path.length < 2) { setPath([]); startRef.current = null; return; }
    const word = path.map(cell => puzzle.grid[cell.r][cell.c]).join('');
    const rev = word.split('').reverse().join('');
    const match = puzzle.words.find((w: string) => (w === word || w === rev) && !found.has(w));
    if (match) {
      markWordFound(match);
      setMessage(`Encontrada: ${match}`);
      if (navigator.vibrate) navigator.vibrate(10);
    } else {
      const already = puzzle.words.find((w: string) => w === word || w === rev);
      setMessage(already ? 'Ya encontrada' : '');
    }
    setPath([]);
    startRef.current = null;
  }, [dragging, path, puzzle, found, markWordFound]);

  useEffect(() => {
    const up = () => { if (dragging) handleUp(); };
    window.addEventListener('pointerup', up);
    return () => window.removeEventListener('pointerup', up);
  }, [dragging, handleUp]);

  const useHint = useCallback(() => {
    if (completedRef.current) return;
    const remaining = puzzle.words.filter(w => !found.has(w));
    if (remaining.length === 0) return;
    const pick = remaining[Math.floor(Math.random() * remaining.length)];
    setHintsUsed(h => h + 1);
    markWordFound(pick);
    setMessage(`Pista: ${pick}`);
  }, [puzzle.words, found, markWordFound]);

  if (total === 0) {
    return <div class={styles.empty}>No hay suficientes palabras para generar el juego.</div>;
  }

  const isSelected = (r: number, c: number) => path.some(cell => cell.r === r && cell.c === c);
  const isFoundCell = (r: number, c: number) => foundCells.has(key(r, c));

  const linePoints = (() => {
    if (path.length < 2) return null;
    const s = path[0];
    const e = path[path.length - 1];
    const toPct = (r: number, c: number) => ({ x: ((c + 0.5) / puzzle.size) * 100, y: ((r + 0.5) / puzzle.size) * 100 });
    const a = toPct(s.r, s.c);
    const b = toPct(e.r, e.c);
    return { x1: a.x, y1: a.y, x2: b.x, y2: b.y };
  })();

  return (
    <div class={styles.container}>
      <div class={styles.topBar}>
        <div class={styles.stats}>
          <span class={styles.stat}>Palabras: {found.size}/{total}</span>
          <span class={styles.stat}>Tiempo: {seconds}s</span>
          <span class={styles.stat}>Pistas: {hintsUsed}</span>
          {mode === 'practice' && <span class={`${styles.stat} ${styles.practiceBadge}`}>Práctica (no rankea)</span>}
        </div>
        <div class={styles.actions}>
          <button class={styles.actionBtn} onClick={useHint} disabled={completedRef.current || found.size === total}>Pista</button>
          <button class={styles.actionBtn} onClick={onNewPractice}>Práctica</button>
          <button class={styles.actionBtn} onClick={onShowLeaderboard}>Ranking</button>
        </div>
      </div>

      {bestScore && !completed && (
        <div class={styles.best}>Mejor: {bestScore.score} pts · {bestScore.time}s{bestScore.hintsUsed ? ` · ${bestScore.hintsUsed} pistas` : ''}</div>
      )}
      <div class={styles.message}>{message}</div>

      <div class={styles.playArea}>
        <div class={styles.gridWrap}>
          <div
            class={styles.gridContainer}
            ref={gridRef}
            onPointerMove={handleMove}
            onPointerCancel={() => { setDragging(false); setPath([]); startRef.current = null; }}
          >
            <div class={styles.grid} style={{ gridTemplateColumns: `repeat(${puzzle.size}, 1fr)` }}>
              {puzzle.grid.map((row: string[], r: number) =>
                row.map((letter: string, c: number) => (
                  <div
                    key={`${r}-${c}`}
                    data-r={r}
                    data-c={c}
                    class={`${styles.cell} ${isSelected(r, c) ? styles.selected : ''} ${isFoundCell(r, c) ? styles.found : ''}`}
                    onPointerDown={(e) => { e.preventDefault(); handleDown(r, c, e); }}
                  >
                    {letter}
                  </div>
                ))
              )}
            </div>
            {linePoints && (
              <svg class={styles.dragLine} viewBox="0 0 100 100" preserveAspectRatio="none">
                <line x1={linePoints.x1} y1={linePoints.y1} x2={linePoints.x2} y2={linePoints.y2}
                  stroke="var(--primary, #6366f1)" stroke-width="2.5" stroke-linecap="round" opacity="0.45" />
              </svg>
            )}
          </div>
        </div>

        <div class={styles.wordList}>
          {puzzle.words.map((w: string) => (
            <span key={w} class={`${styles.word} ${found.has(w) ? styles.wordFound : ''}`}>{w}</span>
          ))}
        </div>
      </div>

      {completed && (
        <div class={styles.victory}>
          <h3 class={styles.victoryTitle}>¡Completado!</h3>
          <div class={styles.victoryStats}>
            <div><strong>{completed.score}</strong> pts</div>
            <div>{completed.time}s</div>
            <div>{completed.wordsFound}/{completed.totalWords} palabras</div>
            <div>{completed.hintsUsed} pista{completed.hintsUsed !== 1 ? 's' : ''}</div>
          </div>
          {completed.mode === 'practice' && <div class={styles.practiceNote}>Partida de práctica: no se envía al ranking.</div>}
          {bestScore && <div class={styles.bestNote}>Mejor personal: {bestScore.score} pts · {bestScore.time}s</div>}
          <div class={styles.victoryActions}>
            <button class={styles.primaryBtn} onClick={onPlayRanked}>Jugar Reto</button>
            <button class={styles.secondaryBtn} onClick={onNewPractice}>Práctica nueva</button>
            <button class={styles.secondaryBtn} onClick={onShowLeaderboard}>Ver ranking</button>
          </div>
        </div>
      )}
    </div>
  );
}