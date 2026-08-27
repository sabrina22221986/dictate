/**
 * Validate English words via online dictionary (frontend, requires internet).
 * Primary: dictionaryapi.dev; fallback: datamuse.com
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

  throw lastError ?? new Error('Request failed');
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
    /* try fallback */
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
    /* both failed */
  }

  if (dictionaryChecked) {
    const suggestions = await fetchSuggestions(word);
    return { valid: false, word, suggestions };
  }

  throw new Error(`Unable to validate "${word}": dictionary service unavailable`);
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
        ? `(Did you mean: ${suggestions.join(', ')}?)`
        : '(Not found in dictionary)';
    return `"${word}" ${hint}`;
  });

  const head =
    invalid.length === 1
      ? 'This word may be misspelled or does not exist:'
      : `These ${invalid.length} words may be misspelled or do not exist:`;

  return `${head}\n${lines.join('\n')}`;
}

export function formatValidationServiceError(err) {
  const msg = err?.message ?? '';
  if (msg.includes('unavailable') || msg.includes('Failed to fetch') || msg.includes('NetworkError')) {
    return `${msg}. This is usually an API outage, not your internet. Retry later, or check "Skip spelling check".`;
  }
  return `${msg}. Please retry, or check "Skip spelling check".`;
}
