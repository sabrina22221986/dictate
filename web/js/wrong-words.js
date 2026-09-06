/**
 * 错词集：累计保存所有听写错误的单词（localStorage）。
 */

export const WRONG_WORDS_KEY = 'dictate_wrong_words';

export function loadWrongWords() {
  try {
    const raw = localStorage.getItem(WRONG_WORDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveWrongWords(items) {
  try {
    localStorage.setItem(WRONG_WORDS_KEY, JSON.stringify(items));
  } catch {
    /* ignore */
  }
}

export function addWrongWordsFromResults(results) {
  const wrongResults = results.filter((r) => !r.correct);
  if (wrongResults.length === 0) return loadWrongWords();

  const map = new Map(
    loadWrongWords().map((item) => [item.word.toLowerCase(), { ...item }])
  );

  for (const r of wrongResults) {
    const key = r.word.toLowerCase();
    const existing = map.get(key);
    if (existing) {
      existing.count += 1;
      existing.lastInput = r.userInput || '';
    } else {
      map.set(key, {
        word: r.word,
        count: 1,
        lastInput: r.userInput || '',
      });
    }
  }

  const updated = Array.from(map.values()).sort((a, b) =>
    a.word.localeCompare(b.word)
  );
  saveWrongWords(updated);
  return updated;
}

export function clearWrongWords() {
  saveWrongWords([]);
}

export function getWrongWordList() {
  return loadWrongWords().map((item) => item.word);
}
