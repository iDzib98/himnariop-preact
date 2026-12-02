export type GameMode = 'ranked' | 'practice';

export interface GameContext {
  kind: 'hymn' | 'bible' | 'song';
  id: string;
  title: string;
  lines: string[];
}

export interface WordSearchPuzzle {
  size: number;
  grid: string[][];
  words: string[];
  placements: Array<{ word: string; row: number; col: number; dr: number; dc: number }>;
}

export interface GameScore {
  contextId: string;
  score: number;
  time: number; // seconds
  wordsFound: number;
  totalWords: number;
  hintsUsed: number;
  mode: GameMode;
  updatedAt: number;
}

export interface LeaderboardEntry {
  uid: string;
  displayName: string;
  score: number;
  time: number;
  hintsUsed: number;
  updatedAt: number;
}