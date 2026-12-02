import type { WordSearchPuzzle } from '../types/game';
export type { WordSearchPuzzle };

const STOPWORDS = new Set([
  'QUE', 'DE', 'LA', 'EL', 'EN', 'Y', 'A', 'LOS', 'DEL', 'SE', 'LAS', 'POR', 'UN', 'PARA', 'CON', 'NO', 'UNA', 'SU', 'AL', 'LO', 'COMO', 'MAS', 'PERO', 'SUS', 'LE', 'YA', 'O', 'ESTE', 'SI', 'PORQUE', 'ESTA', 'ENTRE', 'CUANDO', 'MUY', 'SIN', 'SOBRE', 'TAMBIEN', 'ME', 'HASTA', 'HAY', 'DONDE', 'QUIEN', 'CUAL', 'SER', 'SON', 'ES', 'ESTAN', 'FUE', 'ERA', 'ERAN', 'HA', 'HAN', 'HE', 'SIDO', 'TODO', 'TODOS', 'TODAS', 'OTRO', 'OTRA', 'OTROS', 'OTRAS', 'MI', 'TU', 'TE', 'NOS', 'VOS', 'LES', 'YO', 'ELLA', 'ELLOS', 'ELLAS', 'USTED', 'USTEDES', 'DIJO', 'DIOS', 'SENOR', // SENOR common but keep? better not filter DIOS/SENOR - they are meaningful in bible; remove from stopwords
]);

// Remove overly meaningful biblical words from stopwords
STOPWORDS.delete('DIOS');
STOPWORDS.delete('SENOR');

function normalizeWord(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z]/g, '');
}

function collect(lines: string[], minLen: number): Map<string, number> {
  const counts = new Map<string, number>();
  for (const line of lines) {
    const tokens = line.split(/[\s,.;:!?¿¡()«»"“”'’\-–—/]+/);
    for (const t of tokens) {
      const w = normalizeWord(t);
      if (w.length < minLen || w.length > 12) continue;
      if (STOPWORDS.has(w)) continue;
      counts.set(w, (counts.get(w) || 0) + 1);
    }
  }
  return counts;
}

function pickTop(counts: Map<string, number>, max: number): string[] {
  const sorted = [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || b[0].length - a[0].length || a[0].localeCompare(b[0]))
    .map(([w]) => w);
  const unique: string[] = [];
  const seen = new Set<string>();
  for (const w of sorted) {
    if (seen.has(w)) continue;
    seen.add(w);
    unique.push(w);
    if (unique.length >= max) break;
  }
  return unique;
}

export function extractKeywords(lines: string[], max = 12): string[] {
  // 1) Normal: >=4
  let counts = collect(lines, 4);
  let picked = pickTop(counts, max);
  if (picked.length >= 6) return picked;

  // 2) Relax: >=3
  counts = collect(lines, 3);
  picked = pickTop(counts, max);
  if (picked.length >= 4) return picked;

  // 3) Last resort: include any alpha token >=3 even if stopword-ish, still filter very common
  const lastResort = new Map<string, number>();
  for (const line of lines) {
    const tokens = line.split(/[\s,.;:!?¿¡()«»"“”'’\-–—/]+/);
    for (const t of tokens) {
      const w = normalizeWord(t);
      if (w.length < 3 || w.length > 12) continue;
      if (['QUE', 'DEL', 'LOS', 'LAS', 'POR', 'CON', 'UNA', 'PARA'].includes(w)) continue;
      lastResort.set(w, (lastResort.get(w) || 0) + 1);
    }
  }
  picked = pickTop(lastResort, max);
  return picked;
}

function hashSeed(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(a: number): () => number {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t >>> 0) / 4294967296);
  };
}

const DIRECTIONS = [
  [0, 1], [1, 0], [1, 1], [1, -1],
  [0, -1], [-1, 0], [-1, -1], [-1, 1],
];

export function generateWordSearch(words: string[], seed: string): WordSearchPuzzle {
  const cleaned = [...new Set(words.map(normalizeWord).filter(w => w.length >= 3 && w.length <= 12))];
  if (cleaned.length === 0) {
    return { size: 8, grid: Array.from({ length: 8 }, () => Array(8).fill('A')), words: [], placements: [] };
  }

  const longest = Math.max(...cleaned.map(w => w.length));
  // Deterministic by content - fair for ranking across devices
  const size = Math.min(14, Math.max(8, longest + 2, Math.ceil(Math.sqrt(cleaned.reduce((a, w) => a + w.length, 0) * 1.6))));
  const grid: string[][] = Array.from({ length: size }, () => Array(size).fill(''));
  const placements: WordSearchPuzzle['placements'] = [];
  const rnd = mulberry32(hashSeed(seed));

  const canPlace = (word: string, r: number, c: number, dr: number, dc: number): boolean => {
    for (let i = 0; i < word.length; i++) {
      const rr = r + dr * i;
      const cc = c + dc * i;
      if (rr < 0 || rr >= size || cc < 0 || cc >= size) return false;
      const cell = grid[rr][cc];
      if (cell !== '' && cell !== word[i]) return false;
    }
    return true;
  };

  const placeWord = (word: string, r: number, c: number, dr: number, dc: number): void => {
    for (let i = 0; i < word.length; i++) {
      grid[r + dr * i][c + dc * i] = word[i];
    }
    placements.push({ word, row: r, col: c, dr, dc });
  };

  const ordered = [...cleaned].sort((a, b) => b.length - a.length);
  for (const word of ordered) {
    let placed = false;
    for (let attempt = 0; attempt < 200 && !placed; attempt++) {
      const dir = DIRECTIONS[Math.floor(rnd() * DIRECTIONS.length)];
      const r = Math.floor(rnd() * size);
      const c = Math.floor(rnd() * size);
      if (canPlace(word, r, c, dir[0], dir[1])) {
        placeWord(word, r, c, dir[0], dir[1]);
        placed = true;
      }
    }
  }

  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (grid[r][c] === '') grid[r][c] = letters[Math.floor(rnd() * letters.length)];
    }
  }

  return { size, grid, words: placements.map(p => p.word), placements };
}