import { useState, useEffect } from 'preact/hooks';
import { getLeaderboard } from '../../services/cloudGameService';
import type { LeaderboardEntry } from '../../types/game';
import styles from './Leaderboard.module.css';

interface Props {
  contextId: string;
}

export function Leaderboard({ contextId }: Props) {
  const [tab, setTab] = useState<'no' | 'yes'>('no');
  const [loading, setLoading] = useState(true);
  const [noHints, setNoHints] = useState<LeaderboardEntry[]>([]);
  const [withHints, setWithHints] = useState<LeaderboardEntry[]>([]);

  useEffect(() => {
    setLoading(true);
    getLeaderboard(contextId)
      .then((res) => {
        setNoHints(res.noHints);
        setWithHints(res.withHints);
      })
      .finally(() => setLoading(false));
  }, [contextId]);

  const list = tab === 'no' ? noHints : withHints;

  return (
    <div class={styles.container}>
      <h3 class={styles.title}>Ranking (Top 10)</h3>
      <div class={styles.tabs}>
        <button class={`${styles.tab} ${tab === 'no' ? styles.active : ''}`} onClick={() => setTab('no')}>Sin pistas</button>
        <button class={`${styles.tab} ${tab === 'yes' ? styles.active : ''}`} onClick={() => setTab('yes')}>Con pistas</button>
      </div>
      {loading ? (
        <div class={styles.loading}>Cargando...</div>
      ) : list.length === 0 ? (
        <div class={styles.empty}>Sin datos aún.</div>
      ) : (
        <table class={styles.table}>
          <thead>
            <tr>
              <th>#</th>
              <th>Jugador</th>
              <th>Pts</th>
              <th>Tiempo</th>
              {tab === 'yes' && <th>Pistas</th>}
            </tr>
          </thead>
          <tbody>
            {list.map((e, i) => (
              <tr key={e.uid}>
                <td>{i + 1}</td>
                <td class={styles.name}>{e.displayName}</td>
                <td>{e.score}</td>
                <td>{e.time}s</td>
                {tab === 'yes' && <td>{e.hintsUsed}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}