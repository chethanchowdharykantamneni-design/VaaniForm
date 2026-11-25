// VaaniForm — fake speech for automated tests. Does nothing unless the URL has ?fakespeech.
// Replaces SpeechRecognition and speechSynthesis with scripted versions:
//   fakeSpeech.queue  — what the "user" says next, in order. Each item is a string,
//                       { text, confidence }, or null for silence.
//   fakeSpeech.spoken — every line the app spoke, in order.
//   fakeSpeech.heardLangs — the recognizer language for each listen.

(function () {
  if (!new URLSearchParams(location.search).has('fakespeech')) return;

  const fake = { queue: [], spoken: [], heardLangs: [], listens: 0 };
  window.fakeSpeech = fake;

  class FakeRecognition {
    constructor() {
      this.lang = 'en-IN';
      this.continuous = false;
      this.interimResults = false;
      this.maxAlternatives = 1;
      this._ended = false;
    }
    start() {
      fake.listens++;
      fake.heardLangs.push(this.lang);
      if (new URLSearchParams(location.search).has('denymic')) {
        // Microphone permission denied.
        setTimeout(() => { this.onerror && this.onerror({ error: 'not-allowed' }); this._finish(); }, 5);
        return;
      }
      setTimeout(() => {
        if (this._ended || this._stopping) return;
        this.onstart && this.onstart();
        // Wait for the test to script the next answer. null means silence:
        // the app's own silence timer then ends the listen.
        const take = () => {
          if (this._ended || this._stopping) return;
          if (!fake.queue.length) { setTimeout(take, 10); return; }
          const item = fake.queue.shift();
          if (item === null || item === undefined) return;
          emit(item);
        };
        const emit = (item) => {
        const text = typeof item === 'string' ? item : item.text;
        const confidence = typeof item === 'string' ? 0.92 : item.confidence;
        setTimeout(() => {
          if (this._ended || this._stopping) return;
          const alt = { transcript: text, confidence };
          const result = [alt];
          result.isFinal = true;
          const results = [result];
          this.onresult && this.onresult({ results, resultIndex: 0 });
          setTimeout(() => this._finish(), 10);
        }, 10);
        };
        take();
      }, 5);
    }
    _finish() {
      if (this._ended) return;
      this._ended = true;
      this.onend && this.onend();
    }
    stop() { this._stopping = true; setTimeout(() => this._finish(), 5); }
    abort() {
      if (this._ended || this._stopping) return;
      this._stopping = true;
      this.onerror && this.onerror({ error: 'aborted' });
      setTimeout(() => this._finish(), 5);
    }
  }

  const fakeSynth = {
    speaking: false,
    getVoices: () => [],
    addEventListener: () => {},
    cancel() {
      const u = this._current;
      this._current = null;
      if (u && u.onerror) u.onerror({ error: 'interrupted' });
    },
    speak(u) {
      fake.spoken.push(u.text);
      this._current = u;
      setTimeout(() => {
        if (this._current !== u) return;
        this._current = null;
        u.onend && u.onend();
      }, 2);
    },
  };

  window.SpeechRecognition = FakeRecognition;
  window.webkitSpeechRecognition = FakeRecognition;
  Object.defineProperty(window, 'speechSynthesis', { value: fakeSynth, configurable: true });
})();
