/**
 * 获取英文单词的中文释义（纯前端，需联网）。
 * 主用 MyMemory 翻译；失败时回退到词典英文释义。
 */

const TRANSLATE_API = 'https://api.mymemory.translated.net/get';
const DICT_API = 'https://api.dictionaryapi.dev/api/v2/entries/en';
const FETCH_TIMEOUT_MS = 12000;

async function fetchWithTimeout(url) {
  return fetch(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
}

export async function fetchChineseMeaning(word) {
  const meaning = await tryMyMemory(word);
  if (meaning) {
    return { word, meaning, source: 'zh' };
  }

  const english = await tryEnglishDefinition(word);
  if (english) {
    return { word, meaning: english, source: 'en' };
  }

  return { word, meaning: '暂无释义（词典服务暂时不可用）', source: 'none' };
}

async function tryMyMemory(word) {
  try {
    const url = `${TRANSLATE_API}?q=${encodeURIComponent(word)}&langpair=en|zh-CN`;
    const res = await fetchWithTimeout(url);
    if (!res.ok) return null;

    const data = await res.json();
    const text = data?.responseData?.translatedText?.trim();
    if (!text) return null;

    const normalized = text.toLowerCase();
    if (normalized === word.toLowerCase()) return null;
    if (normalized.includes('invalid') || normalized.includes('query length')) {
      return null;
    }

    return text;
  } catch {
    return null;
  }
}

async function tryEnglishDefinition(word) {
  try {
    const res = await fetchWithTimeout(
      `${DICT_API}/${encodeURIComponent(word.toLowerCase())}`
    );
    if (!res.ok) return null;

    const data = await res.json();
    const definition =
      data?.[0]?.meanings?.[0]?.definitions?.[0]?.definition;
    return definition ? `（英文）${definition}` : null;
  } catch {
    return null;
  }
}

export async function fetchMeanings(words, { onProgress, concurrency = 2 } = {}) {
  const results = [];
  let done = 0;

  for (let i = 0; i < words.length; i += concurrency) {
    const batch = words.slice(i, i + concurrency);
    const batchResults = await Promise.all(
      batch.map((word) => fetchChineseMeaning(word))
    );
    results.push(...batchResults);
    done += batch.length;
    onProgress?.(done, words.length);
  }

  return results;
}
