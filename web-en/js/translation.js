/**
 * Fetch English definitions for words (frontend, requires internet).
 */

const DICT_API = 'https://api.dictionaryapi.dev/api/v2/entries/en';

export async function fetchWordDefinition(word) {
  try {
    const res = await fetch(
      `${DICT_API}/${encodeURIComponent(word.toLowerCase())}`
    );
    if (!res.ok) {
      return { word, meaning: 'No definition found', source: 'none' };
    }

    const data = await res.json();
    const definition =
      data?.[0]?.meanings?.[0]?.definitions?.[0]?.definition;
    return {
      word,
      meaning: definition || 'No definition found',
      source: definition ? 'en' : 'none',
    };
  } catch {
    return { word, meaning: 'Failed to load definition', source: 'none' };
  }
}

export async function fetchMeanings(words, { onProgress, concurrency = 3 } = {}) {
  const results = [];
  let done = 0;

  for (let i = 0; i < words.length; i += concurrency) {
    const batch = words.slice(i, i + concurrency);
    const batchResults = await Promise.all(
      batch.map((word) => fetchWordDefinition(word))
    );
    results.push(...batchResults);
    done += batch.length;
    onProgress?.(done, words.length);
  }

  return results;
}
