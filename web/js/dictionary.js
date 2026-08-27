/**
 * 通过在线词典校验英文单词是否存在（纯前端，需联网）。
 * 主词典：dictionaryapi.dev；备用：datamuse.com；拼写建议：datamuse.com
 */

const DICT_API = 'https://api.dictionaryapi.dev/api/v2/entries/en';
const DATAMUSE_WORDS_API = 'https://api.datamuse.com/words';
const SUGGEST_API = 'https://api.datamuse.com/sug';
const FETCH_TIMEOUT_MS = 12000;
const MAX_RETRIES = 3;

async function fetchWithRetry(url, { retries = MAX_RETRIES } = {}) {
  let lastError;

  for (let attempt = 0; attempt < retries; attempt += 1) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
      if (res.status === 429 || res.status >= 500) {
        lastError = new Error(`HTTP ${res.status}`);
        await delay(400 * (attempt + 1));
        continue;
      }
      return res;
    } catch (err) {
      lastError = err;
      if (attempt < retries - 1) {
        await delay(400 * (attempt + 1));
      }
    }
  }

  throw lastError ?? new Error('请求失败');
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function checkWordViaDictionary(word) {
  const normalized = word.toLowerCase();
  const res = await fetchWithRetry(
    `${DICT_API}/${encodeURIComponent(normalized)}`
  );

  if (res.ok) return { valid: true, source: 'dictionary' };
  if (res.status === 404) return { valid: false, source: 'dictionary' };
  throw new Error(`HTTP ${res.status}`);
}

async function checkWordViaDatamuse(word) {
  const res = await fetchWithRetry(
    `${DATAMUSE_WORDS_API}?sp=${encodeURIComponent(word)}&max=10`
  );
  if (!res.ok) throw new Error(`HTTP ${res.status}`);

  const data = await res.json();
  const normalized = word.toLowerCase();
  const matched = data.some((item) => item.word?.toLowerCase() === normalized);
  return { valid: matched, source: 'datamuse' };
}

async function fetchSuggestions(word) {
  try {
    const res = await fetch(`${SUGGEST_API}?s=${encodeURIComponent(word)}&max=3`, {
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!res.ok) return [];
    const data = await res.json();
    return data.map((item) => item.word);
  } catch {
    return [];
  }
}

export async function checkWordExists(word) {
  let dictionaryChecked = false;

  try {
    const dictResult = await checkWordViaDictionary(word);
    dictionaryChecked = true;
    if (dictResult.valid) {
      return { valid: true, word };
    }
  } catch {
    /* 主词典不可用时尝试备用源 */
  }

  try {
    const datamuseResult = await checkWordViaDatamuse(word);
    if (datamuseResult.valid) {
      return { valid: true, word };
    }
    if (dictionaryChecked) {
      const suggestions = await fetchSuggestions(word);
      return { valid: false, word, suggestions };
    }
  } catch {
    /* 两个来源都失败 */
  }

  if (dictionaryChecked) {
    const suggestions = await fetchSuggestions(word);
    return { valid: false, word, suggestions };
  }

  throw new Error(`无法校验「${word}」：词典服务暂时不可用`);
}

export async function validateWords(words, { onProgress, concurrency = 2 } = {}) {
  const invalid = [];
  let done = 0;

  for (let i = 0; i < words.length; i += concurrency) {
    const batch = words.slice(i, i + concurrency);
    const results = await Promise.all(batch.map((w) => checkWordExists(w)));

    for (const result of results) {
      if (!result.valid) invalid.push(result);
    }

    done += batch.length;
    onProgress?.(done, words.length);
  }

  return { valid: invalid.length === 0, invalid };
}

export function formatInvalidWordsMessage(invalid) {
  if (invalid.length === 0) return '';

  const lines = invalid.map(({ word, suggestions }) => {
    const hint =
      suggestions.length > 0
        ? `（你是不是想输入：${suggestions.join('、')}？）`
        : '（词典中未找到该词）';
    return `「${word}」${hint}`;
  });

  const head =
    invalid.length === 1
      ? '以下单词拼写可能有误或不存在：'
      : `以下 ${invalid.length} 个单词拼写可能有误或不存在：`;

  return `${head}\n${lines.join('\n')}`;
}

export function formatValidationServiceError(err) {
  const msg = err?.message ?? '';
  if (msg.includes('词典服务暂时不可用') || msg.includes('Failed to fetch') || msg.includes('NetworkError')) {
    return `${msg}。这不是你的网络问题，而是免费词典 API 偶尔不稳定。请稍后重试，或勾选「跳过拼写校验」直接开始。`;
  }
  return `${msg}。请稍后重试，或勾选「跳过拼写校验」。`;
}
