/**
 * Grading logic and spelling diff highlighting.
 */

export function normalize(text) {
  return text.trim().toLowerCase();
}

export function gradeWord(correct, userInput) {
  const normalizedCorrect = normalize(correct);
  const normalizedUser = normalize(userInput);
  const correctFlag = normalizedUser === normalizedCorrect;

  return {
    word: correct,
    userInput: userInput.trim(),
    correct: correctFlag,
    diffHtml: correctFlag
      ? escapeHtml(correct)
      : buildDiffHtml(normalizedCorrect, normalizedUser, userInput.trim()),
  };
}

export function gradeAll(words, order, answers) {
  const results = order.map((wordIndex, i) =>
    gradeWord(words[wordIndex], answers[i] ?? '')
  );
  const correctCount = results.filter((r) => r.correct).length;
  return {
    results,
    total: results.length,
    correctCount,
    percent: results.length ? Math.round((correctCount / results.length) * 100) : 0,
  };
}

function buildDiffHtml(normalizedCorrect, normalizedUser, displayUser) {
  if (!displayUser) {
    return '<span class="empty-input">(no answer)</span>';
  }

  let userHtml = '';
  for (let i = 0; i < displayUser.length; i++) {
    const u = normalizedUser[i] ?? '';
    const c = normalizedCorrect[i] ?? '';
    const ch = displayUser[i];
    if (u === c) {
      userHtml += escapeHtml(ch);
    } else {
      userHtml += `<span class="diff-wrong">${escapeHtml(ch)}</span>`;
    }
  }

  if (displayUser.length < normalizedCorrect.length) {
    userHtml += `<span class="diff-missing">(${normalizedCorrect.length - displayUser.length} character(s) missing)</span>`;
  }

  return userHtml;
}

export function getDiffDisplay(result) {
  if (result.correct) {
    return escapeHtml(result.word);
  }
  if (!result.userInput) {
    return '<span class="empty-input">(no answer)</span>';
  }
  return result.diffHtml;
}

function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
