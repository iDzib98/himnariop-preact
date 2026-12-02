import type { GameScore } from '../types/game';

const KEY = 'game_scores_v1';

function normalizeScore(raw: any): GameScore | null {
  if (!raw || typeof raw !== 'object' || typeof raw.contextId !== 'string') return null;
  return {
    contextId: raw.contextId,
    score: Number(raw.score) || 0,
    time: Number(raw.time) || 0,
    wordsFound: Number(raw.wordsFound) || 0,
    totalWords: Number(raw.totalWords) || 0,
    hintsUsed: Number(raw.hintsUsed) || 0,
    mode: raw.mode === 'practice' ? 'practice' : 'ranked',
    updatedAt: Number(raw.updatedAt) || Date.now(),
  };
}

function readAll(): Record<string, GameScore> {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    const out: Record<string, GameScore> = {};
    for (const [k, v] of Object.entries(parsed)) {
      const n = normalizeScore(v);
      if (n) out[k] = n;
    }
    return out;
  } catch {
    return {};
  }
}

function writeAll(data: Record<string, GameScore>): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    // ignore
  }
}

export function getBestScore(contextId: string): GameScore | null {
  return readAll()[contextId] || null;
}

function isBetter(next: GameScore, prev: GameScore): boolean {
  if (next.score !== prev.score) return next.score > prev.score;
  if (next.time !== prev.time) return next.time < prev.time;
  return next.hintsUsed < prev.hintsUsed;
}

export function saveBestScore(score: GameScore): GameScore {
  const all = readAll();
  const prev = all[score.contextId];
  if (!prev || isBetter(score, prev)) {
    all[score.contextId] = score;
    writeAll(all);
    return score;
  }
  return prev;
}