/**
 * Parse word list input (one per line, comma, or space separated).
 */
export function parseWords(text, { dedupe = true } = {}) {
  if (!text || !text.trim()) {
    return { words: [], error: 'Please enter at least one word' };
  }

  const raw = text
    .split(/[\n,\s]+/)
    .map((w) => w.trim())
    .filter(Boolean);

  if (raw.length === 0) {
    return { words: [], error: 'Please enter at least one word' };
  }

  const invalid = raw.filter((w) => !/^[\p{L}\p{N}'-]+$/u.test(w));
  if (invalid.length > 0) {
    return {
      words: [],
      error: `Invalid input (letters, numbers, hyphens, apostrophes only): ${invalid.slice(0, 3).join(', ')}${invalid.length > 3 ? '…' : ''}`,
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
