/**
 * 累计正确率统计（localStorage，纯前端）。
 */

const STATS_KEY = 'dictate_stats';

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
    return '累计正确率：暂无记录';
  }
  const percent = getCumulativePercent(stats);
  return `累计正确率：${stats.totalCorrect}/${stats.totalAttempted}（${percent}%）· 已完成 ${stats.sessions} 次听写`;
}

export function resetStats() {
  saveStats(defaultStats());
}
