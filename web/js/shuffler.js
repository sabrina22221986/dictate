/**
 * Fisher-Yates 洗牌，返回打乱后的索引数组。
 */
export function shuffleIndices(length) {
  const indices = Array.from({ length }, (_, i) => i);
  for (let i = length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [indices[i], indices[j]] = [indices[j], indices[i]];
  }
  return indices;
}
