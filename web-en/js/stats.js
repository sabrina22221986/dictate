/**
 * Cumulative accuracy stats (localStorage, frontend only).
 */

const STATS_KEY = 'dictate_stats_en';

const defaultStats = () => ({
  totalCorrect: 0,
  totalAttempted: 0,
  sessions: 0,
});

export function loadStats() {
  try {
    const raw = localStorage.getItem(STATS_KEY);
    if (!raw) return defaultStats();
    const parsed = JSON.parse(raw);
    return {
      totalCorrect: Number(parsed.totalCorrect) || 0,
      totalAttempted: Number(parsed.totalAttempted) || 0,
      sessions: Number(parsed.sessions) || 0,
    };
  } catch {
    return defaultStats();
  }
}

function saveStats(stats) {
  try {
    localStorage.setItem(STATS_KEY, JSON.stringify(stats));
  } catch {
    /* ignore quota errors */
  }
}

export function recordSession(correctCount, total) {
  const stats = loadStats();
  stats.totalCorrect += correctCount;
  stats.totalAttempted += total;
  stats.sessions += 1;
  saveStats(stats);
  return stats;
}

export function getCumulativePercent(stats) {
  if (!stats.totalAttempted) return null;
  return Math.round((stats.totalCorrect / stats.totalAttempted) * 100);
}

export function formatStatsSummary(stats = loadStats()) {
  if (!stats.sessions) {
    return 'Overall accuracy: no data yet';
  }
  const percent = getCumulativePercent(stats);
  return `Overall accuracy: ${stats.totalCorrect}/${stats.totalAttempted} (${percent}%) · ${stats.sessions} sessions completed`;
}

export function resetStats() {
  saveStats(defaultStats());
}
