/**
 * 解析用户输入的词表文本。
 * 支持：每行一个、逗号分隔、空格分隔。
 */
export function parseWords(text, { dedupe = true } = {}) {
  if (!text || !text.trim()) {
    return { words: [], error: '请输入至少一个单词' };
  }

  const raw = text
    .split(/[\n,，\s]+/)
    .map((w) => w.trim())
    .filter(Boolean);

  if (raw.length === 0) {
    return { words: [], error: '请输入至少一个单词' };
  }

  const invalid = raw.filter((w) => !/^[\p{L}\p{N}'-]+$/u.test(w));
  if (invalid.length > 0) {
    return {
      words: [],
      error: `以下输入无效（仅支持字母、数字、连字符、撇号）：${invalid.slice(0, 3).join('、')}${invalid.length > 3 ? '…' : ''}`,
    };
  }

  let words = raw;
  if (dedupe) {
    const seen = new Set();
    words = raw.filter((w) => {
      const key = w.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  return { words, error: null };
}
