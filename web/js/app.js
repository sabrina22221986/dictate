import { parseWords } from './parser.js';
import { shuffleIndices } from './shuffler.js';
import { SpeechPlayer } from './speech.js';
import { gradeAll, getDiffDisplay, normalize } from './grader.js';
import { validateWords, formatInvalidWordsMessage, formatValidationServiceError } from './dictionary.js';
import { fetchChineseMeaning, fetchMeanings } from './translation.js';
import {
  loadStats,
  recordSession,
  formatStatsSummary,
  resetStats,
  getCumulativePercent,
} from './stats.js';
import {
  loadWrongWords,
  addWrongWordsFromResults,
  clearWrongWords,
  getWrongWordList,
} from './wrong-words.js';

const STORAGE_KEY = 'dictate_word_list';

const screens = {
  setup: document.getElementById('screen-setup'),
  dictate: document.getElementById('screen-dictate'),
  result: document.getElementById('screen-result'),
};

const els = {
  wordInput: document.getElementById('word-input'),
  dedupe: document.getElementById('dedupe'),
  skipValidate: document.getElementById('skip-validate'),
  voiceLang: document.getElementById('voice-lang'),
  speechRate: document.getElementById('speech-rate'),
  setupError: document.getElementById('setup-error'),
  btnStart: document.getElementById('btn-start'),
  btnResetStats: document.getElementById('btn-reset-stats'),
  statsDisplay: document.getElementById('stats-display'),
  cumulativeStats: document.getElementById('cumulative-stats'),
  progressFill: document.getElementById('progress-fill'),
  progressText: document.getElementById('progress-text'),
  btnReplay: document.getElementById('btn-replay'),
  answerInput: document.getElementById('answer-input'),
  answerFeedback: document.getElementById('answer-feedback'),
  feedbackWord: document.getElementById('feedback-word'),
  feedbackMeaning: document.getElementById('feedback-meaning'),
  feedbackAnswer: document.getElementById('feedback-answer'),
  dictateError: document.getElementById('dictate-error'),
  btnNext: document.getElementById('btn-next'),
  scoreSummary: document.getElementById('score-summary'),
  resultBody: document.getElementById('result-body'),
  btnRetry: document.getElementById('btn-retry'),
  btnPracticeWrong: document.getElementById('btn-practice-wrong'),
  btnNew: document.getElementById('btn-new'),
  wrongTitle: document.getElementById('wrong-title'),
  wrongSummary: document.getElementById('wrong-summary'),
  wrongBody: document.getElementById('wrong-body'),
  wrongEmpty: document.getElementById('wrong-empty'),
  btnPracticeWrongAll: document.getElementById('btn-practice-wrong-all'),
  btnClearWrong: document.getElementById('btn-clear-wrong'),
};

const speech = new SpeechPlayer();

const session = {
  words: [],
  order: [],
  answers: [],
  meaningCache: new Map(),
  currentIndex: 0,
  answerConfirmed: false,
  phase: 'setup',
};

function renderWrongWordsPanel() {
  const items = loadWrongWords();
  els.wrongTitle.textContent = `错题集 (${items.length})`;
  els.wrongSummary.hidden = items.length === 0;
  els.wrongEmpty.hidden = items.length > 0;
  els.btnPracticeWrongAll.disabled = items.length === 0;
  els.btnClearWrong.disabled = items.length === 0;

  els.wrongBody.innerHTML = items
    .map(
      (item, i) => `
      <tr class="row-wrong">
        <td>${i + 1}</td>
        <td>${escapeHtml(item.word)}</td>
        <td>${item.count}</td>
        <td>${escapeHtml(item.lastInput || '（空）')}</td>
      </tr>`
    )
    .join('');
}

function startWrongWordsSession() {
  const words = getWrongWordList();
  if (words.length === 0) {
    showError(els.setupError, '错题集为空');
    return;
  }
  startSession(words);
}

function updateStatsDisplay() {
  els.statsDisplay.textContent = formatStatsSummary();
  renderWrongWordsPanel();
}

function showScreen(name) {
  Object.entries(screens).forEach(([key, el]) => {
    el.classList.toggle('active', key === name);
  });
  session.phase = name;
}

function showError(el, message) {
  if (message) {
    el.textContent = message;
    el.hidden = false;
  } else {
    el.textContent = '';
    el.hidden = true;
  }
}

function saveWordList(text) {
  try {
    localStorage.setItem(STORAGE_KEY, text);
  } catch {
    /* ignore quota errors */
  }
}

function loadWordList() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) els.wordInput.value = saved;
  } catch {
    /* ignore */
  }
}

function getSpeechOptions() {
  return {
    lang: els.voiceLang.value,
    rate: els.speechRate.value,
  };
}

function hideAnswerFeedback() {
  els.answerFeedback.hidden = true;
  session.answerConfirmed = false;
  els.btnNext.textContent =
    session.currentIndex >= session.order.length - 1 ? '确认并完成' : '确认';
}

async function prefetchMeanings(words) {
  session.meaningCache.clear();
  try {
    const results = await fetchMeanings(words, { concurrency: 3 });
    for (const item of results) {
      session.meaningCache.set(item.word.toLowerCase(), item);
    }
  } catch {
    /* 预加载失败时，提交后再单独请求 */
  }
}

function startSession(words) {
  session.words = words;
  session.order = shuffleIndices(words.length);
  session.answers = new Array(words.length).fill('');
  session.meaningCache = new Map();
  session.currentIndex = 0;
  session.answerConfirmed = false;

  speech.setOptions(getSpeechOptions());
  showScreen('dictate');
  updateProgress();
  els.answerInput.value = '';
  els.answerInput.disabled = false;
  hideAnswerFeedback();
  showError(els.dictateError, null);
  els.answerInput.focus();

  prefetchMeanings(words);
  playCurrentWord();
}

function currentWord() {
  const wordIndex = session.order[session.currentIndex];
  return session.words[wordIndex];
}

function updateProgress() {
  const total = session.order.length;
  const current = session.currentIndex + 1;
  const pct = total ? (current / total) * 100 : 0;
  els.progressFill.style.width = `${pct}%`;
  els.progressText.textContent = `${current} / ${total}`;

  if (!session.answerConfirmed) {
    els.btnNext.textContent =
      session.currentIndex >= total - 1 ? '确认并完成' : '确认';
  } else {
    els.btnNext.textContent =
      session.currentIndex >= total - 1 ? '完成听写' : '下一题';
  }
}

async function playCurrentWord() {
  showError(els.dictateError, null);
  try {
    await speech.speak(currentWord());
  } catch (err) {
    showError(els.dictateError, err.message);
  }
}

function saveCurrentAnswer() {
  session.answers[session.currentIndex] = els.answerInput.value;
}

async function showAnswerFeedback() {
  const word = currentWord();
  const userInput = els.answerInput.value.trim();
  const isCorrect = normalize(userInput) === normalize(word);

  els.answerFeedback.hidden = false;
  els.feedbackWord.textContent = word;
  els.feedbackAnswer.innerHTML = isCorrect
    ? `<span class="feedback-ok">${escapeHtml(userInput || '（空）')} ✓</span>`
    : `<span class="feedback-wrong">${escapeHtml(userInput || '（空）')} ✗</span>`;
  els.feedbackMeaning.textContent = '加载中…';

  session.answerConfirmed = true;
  els.answerInput.disabled = true;
  updateProgress();

  let meaningData = session.meaningCache.get(word.toLowerCase());
  if (!meaningData) {
    try {
      meaningData = await fetchChineseMeaning(word);
      session.meaningCache.set(word.toLowerCase(), meaningData);
    } catch {
      meaningData = { meaning: '加载失败，请检查网络', source: 'none' };
    }
  }

  const note = meaningData.source === 'en' ? '（英文释义）' : '';
  els.feedbackMeaning.textContent = `${meaningData.meaning}${note}`;
}

function showResults() {
  const { results, total, correctCount, percent } = gradeAll(
    session.words,
    session.order,
    session.answers
  );

  recordSession(correctCount, total);
  addWrongWordsFromResults(results);
  updateStatsDisplay();

  let summaryClass = 'pass';
  if (percent < 60) summaryClass = 'fail';
  else if (percent < 100) summaryClass = 'partial';

  els.scoreSummary.className = `score-summary ${summaryClass}`;
  els.scoreSummary.textContent = `本次：${correctCount} / ${total} 正确（${percent}%）`;

  const stats = loadStats();
  const cumulativePercent = getCumulativePercent(stats);
  els.cumulativeStats.textContent = `累计：${stats.totalCorrect}/${stats.totalAttempted} 正确（${cumulativePercent}%）· 已完成 ${stats.sessions} 次听写`;

  els.resultBody.innerHTML = results
    .map((r, i) => {
      const rowClass = r.correct ? 'row-correct' : 'row-wrong';
      const badge = r.correct
        ? '<span class="badge badge-ok">✓ 正确</span>'
        : '<span class="badge badge-fail">✗ 错误</span>';
      const userCell = r.correct
        ? escapeHtml(r.userInput || r.word)
        : getDiffDisplay(r);

      return `
        <tr class="${rowClass}">
          <td>${i + 1}</td>
          <td>${escapeHtml(r.word)}</td>
          <td>${userCell}</td>
          <td>${badge}</td>
        </tr>`;
    })
    .join('');

  showScreen('result');
}

function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function goToNextQuestion() {
  if (session.currentIndex >= session.order.length - 1) {
    speech.cancel();
    showResults();
    return;
  }

  session.currentIndex += 1;
  els.answerInput.value = session.answers[session.currentIndex] ?? '';
  els.answerInput.disabled = false;
  hideAnswerFeedback();
  updateProgress();
  showError(els.dictateError, null);
  els.answerInput.focus();
  playCurrentWord();
}

async function onDictateAction() {
  if (!session.answerConfirmed) {
    saveCurrentAnswer();
    await showAnswerFeedback();
    return;
  }

  goToNextQuestion();
}

function setStartButtonLoading(loading, progressText = '') {
  els.btnStart.disabled = loading;
  els.btnStart.textContent = loading
    ? progressText || '校验单词中…'
    : '开始听写';
}

async function onStart() {
  showError(els.setupError, null);

  if (!speech.isSupported()) {
    showError(els.setupError, '当前浏览器不支持语音合成，请使用 Chrome / Edge / Safari');
    return;
  }

  const { words, error } = parseWords(els.wordInput.value, {
    dedupe: els.dedupe.checked,
  });

  if (error) {
    showError(els.setupError, error);
    return;
  }

  setStartButtonLoading(true, '校验单词中…');

  if (els.skipValidate.checked) {
    saveWordList(els.wordInput.value);
    startSession(words);
    setStartButtonLoading(false);
    return;
  }

  try {
    const { valid, invalid } = await validateWords(words, {
      onProgress(done, total) {
        setStartButtonLoading(true, `校验单词中… ${done}/${total}`);
      },
    });

    if (!valid) {
      showError(els.setupError, formatInvalidWordsMessage(invalid));
      return;
    }

    saveWordList(els.wordInput.value);
    startSession(words);
  } catch (err) {
    showError(els.setupError, formatValidationServiceError(err));
  } finally {
    setStartButtonLoading(false);
  }
}

function onRetry() {
  startSession(session.words);
}

function onNewList() {
  speech.cancel();
  showScreen('setup');
  els.wordInput.focus();
  renderWrongWordsPanel();
}

function onResetStats() {
  if (!confirm('确定要重置累计正确率统计吗？')) return;
  resetStats();
  updateStatsDisplay();
  els.cumulativeStats.textContent = '';
}

els.btnStart.addEventListener('click', onStart);
els.btnResetStats.addEventListener('click', onResetStats);
els.btnReplay.addEventListener('click', () => {
  if (!session.answerConfirmed) playCurrentWord();
});
els.btnNext.addEventListener('click', onDictateAction);
els.btnRetry.addEventListener('click', onRetry);
els.btnPracticeWrong.addEventListener('click', startWrongWordsSession);
els.btnNew.addEventListener('click', onNewList);
els.btnPracticeWrongAll.addEventListener('click', startWrongWordsSession);
els.btnClearWrong.addEventListener('click', () => {
  if (!confirm('确定要清空错题集吗？')) return;
  clearWrongWords();
  renderWrongWordsPanel();
});

els.answerInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    onDictateAction();
  }
});

loadWordList();
updateStatsDisplay();

if (!speech.isSupported()) {
  showError(els.setupError, '当前浏览器不支持语音合成，请使用 Chrome / Edge / Safari');
}
