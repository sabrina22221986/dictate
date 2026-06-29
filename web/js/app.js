import { parseWords } from './parser.js';
import { shuffleIndices } from './shuffler.js';
import { SpeechPlayer } from './speech.js';
import { gradeAll, getDiffDisplay } from './grader.js';

const STORAGE_KEY = 'dictate_word_list';

const screens = {
  setup: document.getElementById('screen-setup'),
  dictate: document.getElementById('screen-dictate'),
  result: document.getElementById('screen-result'),
};

const els = {
  wordInput: document.getElementById('word-input'),
  dedupe: document.getElementById('dedupe'),
  voiceLang: document.getElementById('voice-lang'),
  speechRate: document.getElementById('speech-rate'),
  setupError: document.getElementById('setup-error'),
  btnStart: document.getElementById('btn-start'),
  progressFill: document.getElementById('progress-fill'),
  progressText: document.getElementById('progress-text'),
  btnReplay: document.getElementById('btn-replay'),
  answerInput: document.getElementById('answer-input'),
  dictateError: document.getElementById('dictate-error'),
  btnNext: document.getElementById('btn-next'),
  scoreSummary: document.getElementById('score-summary'),
  resultBody: document.getElementById('result-body'),
  btnRetry: document.getElementById('btn-retry'),
  btnNew: document.getElementById('btn-new'),
};

const speech = new SpeechPlayer();

const session = {
  words: [],
  order: [],
  answers: [],
  currentIndex: 0,
  phase: 'setup',
};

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

function startSession(words) {
  session.words = words;
  session.order = shuffleIndices(words.length);
  session.answers = new Array(words.length).fill('');
  session.currentIndex = 0;

  speech.setOptions(getSpeechOptions());
  showScreen('dictate');
  updateProgress();
  els.answerInput.value = '';
  showError(els.dictateError, null);
  els.answerInput.focus();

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
  els.btnNext.textContent =
    session.currentIndex >= total - 1 ? '完成听写' : '下一题';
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

function showResults() {
  const { results, total, correctCount, percent } = gradeAll(
    session.words,
    session.order,
    session.answers
  );

  let summaryClass = 'pass';
  if (percent < 60) summaryClass = 'fail';
  else if (percent < 100) summaryClass = 'partial';

  els.scoreSummary.className = `score-summary ${summaryClass}`;
  els.scoreSummary.textContent = `${correctCount} / ${total} 正确（${percent}%）`;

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

function goNext() {
  saveCurrentAnswer();
  if (session.currentIndex >= session.order.length - 1) {
    speech.cancel();
    showResults();
    return;
  }
  session.currentIndex += 1;
  els.answerInput.value = session.answers[session.currentIndex] ?? '';
  updateProgress();
  showError(els.dictateError, null);
  els.answerInput.focus();
  playCurrentWord();
}

function onStart() {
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

  saveWordList(els.wordInput.value);
  startSession(words);
}

function onRetry() {
  startSession(session.words);
}

function onNewList() {
  speech.cancel();
  showScreen('setup');
  els.wordInput.focus();
}

els.btnStart.addEventListener('click', onStart);
els.btnReplay.addEventListener('click', () => playCurrentWord());
els.btnNext.addEventListener('click', goNext);
els.btnRetry.addEventListener('click', onRetry);
els.btnNew.addEventListener('click', onNewList);

els.answerInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    goNext();
  }
});

loadWordList();

if (!speech.isSupported()) {
  showError(els.setupError, '当前浏览器不支持语音合成，请使用 Chrome / Edge / Safari');
}
