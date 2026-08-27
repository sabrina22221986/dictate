/**
 * Web Speech API wrapper.
 */
export class SpeechPlayer {
  constructor() {
    this.lang = 'en-US';
    this.rate = 0.9;
    this._voicesReady = false;
    this._onVoicesChanged = () => {
      this._voicesReady = true;
    };
    if ('speechSynthesis' in window) {
      speechSynthesis.addEventListener('voiceschanged', this._onVoicesChanged);
      if (speechSynthesis.getVoices().length > 0) {
        this._voicesReady = true;
      }
    }
  }

  isSupported() {
    return 'speechSynthesis' in window;
  }

  setOptions({ lang, rate }) {
    if (lang) this.lang = lang;
    if (rate != null) this.rate = Number(rate);
  }

  _pickVoice() {
    const voices = speechSynthesis.getVoices();
    const langPrefix = this.lang.split('-')[0];
    const exact = voices.find((v) => v.lang === this.lang);
    if (exact) return exact;
    const prefix = voices.find((v) => v.lang.startsWith(langPrefix));
    return prefix || voices[0] || null;
  }

  speak(word) {
    if (!this.isSupported()) {
      return Promise.reject(new Error('Speech synthesis is not supported in this browser'));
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
        if (e.error === 'interrupted') {
          resolve();
        } else {
          reject(new Error(`Speech playback failed: ${e.error}`));
        }
      };

      speechSynthesis.speak(utterance);
    });
  }

  cancel() {
    if (this.isSupported()) {
      speechSynthesis.cancel();
    }
  }
}
