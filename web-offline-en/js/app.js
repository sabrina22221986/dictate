(function () {
  'use strict';

  const STORAGE_KEY = 'dictate_word_list_offline_en';
  const STATS_KEY = 'dictate_stats_offline_en';
  const WRONG_WORDS_KEY = 'dictate_wrong_words_offline_en';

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
    btnExportWrong: document.getElementById('btn-export-wrong'),
    btnImportWrong: document.getElementById('btn-import-wrong'),
    importWrongFile: document.getElementById('import-wrong-file'),
  };

  const session = {
    words: [],
    order: [],
    answers: [],
    currentIndex: 0,
    answerConfirmed: false,
  };

  const speech = {
    lang: 'en-US',
    rate: 0.9,
    isSupported() {
      return 'speechSynthesis' in window;
    },
    setOptions({ lang, rate }) {
      if (lang) this.lang = lang;
      if (rate != null) this.rate = Number(rate);
    },
    _pickVoice() {
      const voices = speechSynthesis.getVoices();
      const langPrefix = this.lang.split('-')[0];
      return (
        voices.find((v) => v.lang === this.lang) ||
        voices.find((v) => v.lang.startsWith(langPrefix)) ||
        voices[0] ||
        null
      );
    },
    speak(word) {
      if (!this.isSupported()) {
        return Promise.reject(new Error('Speech synthesis is not supported. Please use Chrome, Edge, or Safari.'));
      }
      return new Promise((resolve, reject) => {
        speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(word);
        utterance.lang = this.lang;
        utterance.rate = this.rate;
        const voice = this._pickVoice();
        if (voice) utterance.voice = voice;
        utterance.onend = () => resolve();
        utterance.onerror = (e) => {
          if (e.error === 'interrupted') resolve();
          else reject(new Error(`Speech playback failed: ${e.error}`));
        };
        speechSynthesis.speak(utterance);
      });
    },
    cancel() {
      if (this.isSupported()) speechSynthesis.cancel();
    },
  };

  function normalize(text) {
    return text.trim().toLowerCase();
  }

  function escapeHtml(str) {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function parseWords(text, dedupe) {
    if (!text || !text.trim()) {
      return { words: [], error: 'Please enter at least one word' };
    }
    const raw = text
      .split(/[\n,，\s]+/)
      .map((w) => w.trim())
      .filter(Boolean);
    if (raw.length === 0) {
      return { words: [], error: 'Please enter at least one word' };
    }
    const invalid = raw.filter((w) => !/^[\p{L}\p{N}'-]+$/u.test(w));
    if (invalid.length > 0) {
      return {
        words: [],
        error: `Invalid input: ${invalid.slice(0, 3).join(', ')}${invalid.length > 3 ? '…' : ''}`,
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

  function shuffleIndices(length) {
    const indices = Array.from({ length }, (_, i) => i);
    for (let i = length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [indices[i], indices[j]] = [indices[j], indices[i]];
    }
    return indices;
  }

  function loadStats() {
    try {
      const raw = localStorage.getItem(STATS_KEY);
      if (!raw) return { totalCorrect: 0, totalAttempted: 0, sessions: 0 };
      const parsed = JSON.parse(raw);
      return {
        totalCorrect: Number(parsed.totalCorrect) || 0,
        totalAttempted: Number(parsed.totalAttempted) || 0,
        sessions: Number(parsed.sessions) || 0,
      };
    } catch {
      return { totalCorrect: 0, totalAttempted: 0, sessions: 0 };
    }
  }

  function saveStats(stats) {
    try {
      localStorage.setItem(STATS_KEY, JSON.stringify(stats));
    } catch { /* ignore */ }
  }

  function recordSession(correctCount, total) {
    const stats = loadStats();
    stats.totalCorrect += correctCount;
    stats.totalAttempted += total;
    stats.sessions += 1;
    saveStats(stats);
    return stats;
  }

  function formatStatsSummary() {
    const stats = loadStats();
    if (!stats.sessions) return 'Overall accuracy: no data yet';
    const percent = Math.round((stats.totalCorrect / stats.totalAttempted) * 100);
    return `Overall accuracy: ${stats.totalCorrect}/${stats.totalAttempted} (${percent}%) · ${stats.sessions} session${stats.sessions === 1 ? '' : 's'} completed`;
  }

  function gradeAll(words, order, answers) {
    const results = order.map((wordIndex, i) => {
      const word = words[wordIndex];
      const userInput = (answers[i] ?? '').trim();
      const correct = normalize(userInput) === normalize(word);
      return { word, userInput, correct };
    });
    const correctCount = results.filter((r) => r.correct).length;
    return {
      results,
      total: results.length,
      correctCount,
      percent: results.length ? Math.round((correctCount / results.length) * 100) : 0,
    };
  }

  function getDiffDisplay(result) {
    if (!result.userInput) return '<span class="empty-input">(no answer)</span>';
    const nc = normalize(result.word);
    const nu = normalize(result.userInput);
    let html = '';
    for (let i = 0; i < result.userInput.length; i++) {
      const ch = result.userInput[i];
      html += nu[i] === nc[i]
        ? escapeHtml(ch)
        : `<span class="diff-wrong">${escapeHtml(ch)}</span>`;
    }
    if (result.userInput.length < result.word.length) {
      html += `<span class="diff-missing">(${result.word.length - result.userInput.length} character${result.word.length - result.userInput.length === 1 ? '' : 's'} missing)</span>`;
    }
    return html;
  }

  function showScreen(name) {
    Object.entries(screens).forEach(([key, el]) => {
      el.classList.toggle('active', key === name);
    });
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

  function loadWrongWords() {
    try {
      const raw = localStorage.getItem(WRONG_WORDS_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveWrongWords(items) {
    try {
      localStorage.setItem(WRONG_WORDS_KEY, JSON.stringify(items));
    } catch { /* ignore */ }
  }

  function addWrongWordsFromResults(results) {
    const wrongResults = results.filter((r) => !r.correct);
    if (wrongResults.length === 0) return loadWrongWords();

    const map = new Map(
      loadWrongWords().map((item) => [item.word.toLowerCase(), { ...item }])
    );

    for (const r of wrongResults) {
      const key = r.word.toLowerCase();
      const existing = map.get(key);
      if (existing) {
        existing.count += 1;
        existing.lastInput = r.userInput || '';
      } else {
        map.set(key, {
          word: r.word,
          count: 1,
          lastInput: r.userInput || '',
        });
      }
    }

    const updated = Array.from(map.values()).sort((a, b) =>
      a.word.localeCompare(b.word)
    );
    saveWrongWords(updated);
    return updated;
  }

  function clearWrongWords() {
    saveWrongWords([]);
  }

  function getWrongWordList() {
    return loadWrongWords().map((item) => item.word);
  }

  function getLocalMeaning(word) {
    const { meaning, source } = window.lookupLocalMeaning(word);
    return source === 'local' ? meaning : '—';
  }

  function renderWrongWordsPanel() {
    const items = loadWrongWords();
    els.wrongTitle.textContent = `Wrong words (${items.length})`;
    els.wrongSummary.hidden = items.length === 0;
    els.wrongEmpty.hidden = items.length > 0;
    els.btnPracticeWrongAll.disabled = items.length === 0;
    els.btnClearWrong.disabled = items.length === 0;
    els.btnExportWrong.disabled = items.length === 0;

    els.wrongBody.innerHTML = items
      .map(
        (item, i) => `
        <tr class="row-wrong">
          <td>${i + 1}</td>
          <td>${escapeHtml(item.word)}</td>
          <td>${escapeHtml(getLocalMeaning(item.word))}</td>
          <td>${item.count}</td>
          <td>${escapeHtml(item.lastInput || '(empty)')}</td>
        </tr>`
      )
      .join('');
  }

  function exportWrongWordsToFile() {
    const items = loadWrongWords();
    if (items.length === 0) {
      alert('Wrong words list is empty — nothing to export');
      return;
    }
    const lines = items.map(
      (item) =>
        `${item.word}\t${getLocalMeaning(item.word)}\t${item.count}\t${item.lastInput || ''}`
    );
    const header = '# Dictation wrong words (offline)\n# Format: word\\tdefinition\\terror count\\tlast wrong input\n';
    const blob = new Blob([header + lines.join('\n')], {
      type: 'text/plain;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'wrong-words.txt';
    a.click();
    URL.revokeObjectURL(url);
  }

  function importWrongWordsFromText(text) {
    const map = new Map(
      loadWrongWords().map((item) => [item.word.toLowerCase(), { ...item }])
    );

    text.split('\n').forEach((line) => {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) return;

      let word = trimmed;
      let count = 1;
      let lastInput = '';

      if (trimmed.includes('\t')) {
        const parts = trimmed.split('\t');
        word = parts[0]?.trim() || '';
        count = Math.max(1, parseInt(parts[2], 10) || 1);
        lastInput = parts[3]?.trim() || '';
      }

      if (!word || !/^[\p{L}\p{N}'-]+$/u.test(word)) return;

      const key = word.toLowerCase();
      const existing = map.get(key);
      if (existing) {
        existing.count = Math.max(existing.count, count);
        if (lastInput) existing.lastInput = lastInput;
      } else {
        map.set(key, { word, count, lastInput });
      }
    });

    const updated = Array.from(map.values()).sort((a, b) =>
      a.word.localeCompare(b.word)
    );
    saveWrongWords(updated);
    return updated.length;
  }

  function startWrongWordsSession() {
    const words = getWrongWordList();
    if (words.length === 0) {
      showError(els.setupError, 'Wrong words list is empty');
      return;
    }
    startSession(words);
  }

  function updateStatsDisplay() {
    els.statsDisplay.textContent = formatStatsSummary();
    renderWrongWordsPanel();
  }

  function hideAnswerFeedback() {
    els.answerFeedback.hidden = true;
    session.answerConfirmed = false;
    els.btnNext.textContent =
      session.currentIndex >= session.order.length - 1 ? 'Confirm & finish' : 'Confirm';
  }

  function currentWord() {
    return session.words[session.order[session.currentIndex]];
  }

  function updateProgress() {
    const total = session.order.length;
    const current = session.currentIndex + 1;
    els.progressFill.style.width = `${total ? (current / total) * 100 : 0}%`;
    els.progressText.textContent = `${current} / ${total}`;
    if (!session.answerConfirmed) {
      els.btnNext.textContent = session.currentIndex >= total - 1 ? 'Confirm & finish' : 'Confirm';
    } else {
      els.btnNext.textContent = session.currentIndex >= total - 1 ? 'Finish dictation' : 'Next';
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

  function showAnswerFeedback() {
    const word = currentWord();
    const userInput = els.answerInput.value.trim();
    const isCorrect = normalize(userInput) === normalize(word);
    const { meaning } = window.lookupLocalMeaning(word);

    els.answerFeedback.hidden = false;
    els.feedbackWord.textContent = word;
    els.feedbackMeaning.textContent = meaning;
    els.feedbackAnswer.innerHTML = isCorrect
      ? `<span class="feedback-ok">${escapeHtml(userInput || '(empty)')} ✓</span>`
      : `<span class="feedback-wrong">${escapeHtml(userInput || '(empty)')} ✗</span>`;

    session.answerConfirmed = true;
    els.answerInput.disabled = true;
    updateProgress();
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
    els.scoreSummary.textContent = `This session: ${correctCount} / ${total} correct (${percent}%)`;

    const stats = loadStats();
    const cumulativePercent = Math.round((stats.totalCorrect / stats.totalAttempted) * 100);
    els.cumulativeStats.textContent = `Overall: ${stats.totalCorrect}/${stats.totalAttempted} correct (${cumulativePercent}%) · ${stats.sessions} session${stats.sessions === 1 ? '' : 's'} completed`;

    els.resultBody.innerHTML = results
      .map((r, i) => {
        const rowClass = r.correct ? 'row-correct' : 'row-wrong';
        const badge = r.correct
          ? '<span class="badge badge-ok">✓ Correct</span>'
          : '<span class="badge badge-fail">✗ Wrong</span>';
        const userCell = r.correct ? escapeHtml(r.userInput || r.word) : getDiffDisplay(r);
        return `<tr class="${rowClass}"><td>${i + 1}</td><td>${escapeHtml(r.word)}</td><td>${userCell}</td><td>${badge}</td></tr>`;
      })
      .join('');

    showScreen('result');
  }

  function startSession(words) {
    session.words = words;
    session.order = shuffleIndices(words.length);
    session.answers = new Array(words.length).fill('');
    session.currentIndex = 0;
    session.answerConfirmed = false;

    speech.setOptions({ lang: els.voiceLang.value, rate: els.speechRate.value });
    showScreen('dictate');
    updateProgress();
    els.answerInput.value = '';
    els.answerInput.disabled = false;
    hideAnswerFeedback();
    showError(els.dictateError, null);
    els.answerInput.focus();
    playCurrentWord();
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

  function onDictateAction() {
    if (!session.answerConfirmed) {
      session.answers[session.currentIndex] = els.answerInput.value;
      showAnswerFeedback();
      return;
    }
    goToNextQuestion();
  }

  function onStart() {
    showError(els.setupError, null);
    if (!speech.isSupported()) {
      showError(els.setupError, 'Speech synthesis is not supported. Please use Chrome, Edge, or Safari.');
      return;
    }
    const { words, error } = parseWords(els.wordInput.value, els.dedupe.checked);
    if (error) {
      showError(els.setupError, error);
      return;
    }
    try {
      localStorage.setItem(STORAGE_KEY, els.wordInput.value);
    } catch { /* ignore */ }
    startSession(words);
  }

  els.btnStart.addEventListener('click', onStart);
  els.btnResetStats.addEventListener('click', () => {
    if (!confirm('Reset cumulative accuracy stats?')) return;
    saveStats({ totalCorrect: 0, totalAttempted: 0, sessions: 0 });
    updateStatsDisplay();
    els.cumulativeStats.textContent = '';
  });
  els.btnReplay.addEventListener('click', () => {
    if (!session.answerConfirmed) playCurrentWord();
  });
  els.btnNext.addEventListener('click', onDictateAction);
  els.btnRetry.addEventListener('click', () => startSession(session.words));
  els.btnPracticeWrong.addEventListener('click', startWrongWordsSession);
  els.btnNew.addEventListener('click', () => {
    speech.cancel();
    showScreen('setup');
    els.wordInput.focus();
  });
  els.btnPracticeWrongAll.addEventListener('click', startWrongWordsSession);
  els.btnClearWrong.addEventListener('click', () => {
    if (!confirm('Clear all wrong words?')) return;
    clearWrongWords();
    renderWrongWordsPanel();
  });
  els.btnExportWrong.addEventListener('click', exportWrongWordsToFile);
  els.btnImportWrong.addEventListener('click', () => els.importWrongFile.click());
  els.importWrongFile.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        let count = 0;
        const text = reader.result;
        if (file.name.endsWith('.json')) {
          const data = JSON.parse(text);
          const items = Array.isArray(data) ? data : data.words || [];
          saveWrongWords(
            items
              .filter((item) => item.word)
              .map((item) => ({
                word: item.word,
                count: item.count || 1,
                lastInput: item.lastInput || '',
              }))
          );
          count = loadWrongWords().length;
        } else {
          count = importWrongWordsFromText(text);
        }
        renderWrongWordsPanel();
        alert(`Imported — ${count} wrong word${count === 1 ? '' : 's'} in list`);
      } catch {
        alert('Import failed — please check the file format');
      }
      e.target.value = '';
    };
    reader.readAsText(file, 'UTF-8');
  });

  els.answerInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      onDictateAction();
    }
  });

  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) els.wordInput.value = saved;
  } catch { /* ignore */ }

  updateStatsDisplay();

  if (!speech.isSupported()) {
    showError(els.setupError, 'Speech synthesis is not supported. Please use Chrome, Edge, or Safari.');
  }
})();
