import { collection, doc, getDoc, getDocs, limit, orderBy, query, setDoc, Timestamp, where } from 'firebase/firestore';
import { getFirebaseDb } from './firebase';
import { getCurrentUser } from './authService';
import type { GameScore, LeaderboardEntry } from '../types/game';

function isBetterScore(next: { score: number; time: number; hintsUsed: number }, prev: { score: number; time: number; hintsUsed: number }): boolean {
  if (next.score !== prev.score) return next.score > prev.score;
  if (next.time !== prev.time) return next.time < prev.time;
  return next.hintsUsed < prev.hintsUsed;
}

export async function getCloudBestScore(contextId: string): Promise<GameScore | null> {
  const user = getCurrentUser();
  if (!user) return null;
  try {
    const db = getFirebaseDb();
    const snap = await getDoc(doc(db, 'usuarios', user.uid, 'gameScores', contextId));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      contextId,
      score: d.score ?? 0,
      time: d.time ?? 0,
      wordsFound: d.wordsFound ?? 0,
      totalWords: d.totalWords ?? 0,
      hintsUsed: d.hintsUsed ?? 0,
      mode: d.mode === 'practice' ? 'practice' : 'ranked',
      updatedAt: d.updatedAt?.toMillis?.() ?? Date.now(),
    };
  } catch {
    return null;
  }
}

export async function submitRankedScore(score: GameScore): Promise<void> {
  const user = getCurrentUser();
  if (!user || score.mode !== 'ranked') return;
  try {
    const db = getFirebaseDb();

    // Personal best
    const personalRef = doc(db, 'users', user.uid, 'gameScores', score.contextId);
    const prevSnap = await getDoc(personalRef);
    const prev = prevSnap.exists() ? prevSnap.data() : null;
    const prevBest = prev ? { score: prev.score ?? 0, time: prev.time ?? 0, hintsUsed: prev.hintsUsed ?? 0 } : null;
    const nextBest = { score: score.score, time: score.time, hintsUsed: score.hintsUsed };
    if (!prevBest || isBetterScore(nextBest, prevBest)) {
      await setDoc(personalRef, {
        score: score.score,
        time: score.time,
        wordsFound: score.wordsFound,
        totalWords: score.totalWords,
        hintsUsed: score.hintsUsed,
        mode: 'ranked',
        updatedAt: Timestamp.now(),
      }, { merge: true });
    }

    // Leaderboard entry (best per user per context, ranked only)
    const lbRef = doc(db, 'gameLeaderboards', score.contextId, 'entries', user.uid);
    const lbPrev = await getDoc(lbRef);
    const lbPrevData = lbPrev.exists() ? lbPrev.data() : null;
    const lbPrevBest = lbPrevData ? { score: lbPrevData.score ?? 0, time: lbPrevData.time ?? 0, hintsUsed: lbPrevData.hintsUsed ?? 0 } : null;
    if (!lbPrevBest || isBetterScore(nextBest, lbPrevBest)) {
      await setDoc(lbRef, {
        uid: user.uid,
        displayName: user.displayName || 'Anónimo',
        score: score.score,
        time: score.time,
        hintsUsed: score.hintsUsed,
        updatedAt: Timestamp.now(),
      }, { merge: true });
    }
  } catch (err) {
    console.warn('[cloudGameService] submitRankedScore failed', err);
  }
}

async function fetchLeaderboard(contextId: string, withHints: boolean): Promise<LeaderboardEntry[]> {
  const db = getFirebaseDb();
  const col = collection(db, 'gameLeaderboards', contextId, 'entries');
  const q = withHints
    ? query(col, where('hintsUsed', '>', 0), orderBy('hintsUsed', 'asc'), orderBy('score', 'desc'), orderBy('time', 'asc'), limit(10))
    : query(col, where('hintsUsed', '==', 0), orderBy('score', 'desc'), orderBy('time', 'asc'), limit(10));
  try {
    const snap = await getDocs(q);
    return snap.docs.map(d => {
      const data = d.data();
      return {
        uid: data.uid ?? d.id,
        displayName: data.displayName ?? 'Anónimo',
        score: data.score ?? 0,
        time: data.time ?? 0,
        hintsUsed: data.hintsUsed ?? 0,
        updatedAt: data.updatedAt?.toMillis?.() ?? Date.now(),
      } as LeaderboardEntry;
    });
  } catch (err) {
    console.warn('[cloudGameService] leaderboard query failed', err);
    return [];
  }
}

export async function getLeaderboard(contextId: string): Promise<{ noHints: LeaderboardEntry[]; withHints: LeaderboardEntry[] }> {
  const [noHints, withHints] = await Promise.all([
    fetchLeaderboard(contextId, false),
    fetchLeaderboard(contextId, true),
  ]);
  return { noHints, withHints };
}