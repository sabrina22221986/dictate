/**
 * 通过在线词典校验英文单词是否存在（纯前端，需联网）。
 * 词典：dictionaryapi.dev；拼写建议：datamuse.com
 */

const DICT_API = 'https://api.dictionaryapi.dev/api/v2/entries/en';
const SUGGEST_API = 'https://api.datamuse.com/sug';

export async function checkWordExists(word) {
  const normalized = word.toLowerCase();
  const res = await fetch(`${DICT_API}/${encodeURIComponent(normalized)}`);

  if (res.ok) {
    return { valid: true, word };
  }

  if (res.status === 404) {
    const suggestions = await fetchSuggestions(word);
    return { valid: false, word, suggestions };
  }

  throw new Error(`校验「${word}」时出错（HTTP ${res.status}）`);
}

async function fetchSuggestions(word) {
  try {
    const res = await fetch(
      `${SUGGEST_API}?s=${encodeURIComponent(word)}&max=3`
    );
    if (!res.ok) return [];
    const data = await res.json();
    return data.map((item) => item.word);
  } catch {
    return [];
  }
}

export async function validateWords(words, { onProgress, concurrency = 5 } = {}) {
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
