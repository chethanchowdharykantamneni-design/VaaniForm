// VaaniForm — fake speech for automated tests. Does nothing unless the URL has ?fakespeech.
// Replaces SpeechRecognition and speechSynthesis with scripted versions:
//   fakeSpeech.queue  — what the "user" says next, in order. Each item is a string,
//                       { text, confidence }, { error }, or null for silence.
//   fakeSpeech.spoken — every line the app spoke, in order.
//   fakeSpeech.heardLangs — the recognizer language for each listen.

(function () {
  if (!new URLSearchParams(location.search).has('fakespeech')) return;

  const fake = {
    queue: [],
    spoken: [],
    heardLangs: [],
    listens: 0,
    creations: 0,
    activeCount: 0,
    maxConcurrent: 0,
    nextError: null,
    denyMic: new URLSearchParams(location.search).has('denymic'),
  };
  window.fakeSpeech = fake;
  const urlParams = new URLSearchParams(location.search);
  fake.silenceMs = Number(urlParams.get('silence')) || 6000;
  fake.answerGapMs = Number(urlParams.get('gap')) || 400;
  // In keep-alive mode the app runs one continuous session for many questions.
  const keepAlive = () => urlParams.has('keepalive');

  class FakeRecognition {
    constructor() {
      fake.creations++;
      this.lang = 'en-IN';
      this.continuous = false;
      this.interimResults = false;
      this.maxAlternatives = 1;
      this._ended = true;
      this._stopping = false;
      this._active = false;
      this._timers = [];
      this._session = 0;
    }

    _schedule(fn, ms) {
      const id = setTimeout(() => {
        const idx = this._timers.indexOf(id);
        if (idx >= 0) this._timers.splice(idx, 1);
        fn();
      }, ms);
      this._timers.push(id);
      return id;
    }

    _clearTimers() {
      while (this._timers.length) clearTimeout(this._timers.pop());
    }

    start() {
      if (this._active) {
        const err = new Error('recognition has already started');
        err.name = 'InvalidStateError';
        throw err;
      }
      this._clearTimers();
      this._results = [];
      this._ended = false;
      this._stopping = false;
      this._active = true;
      const session = ++this._session;

      fake.listens++;
      fake.activeCount++;
      if (fake.activeCount > fake.maxConcurrent) fake.maxConcurrent = fake.activeCount;
      fake.heardLangs.push(this.lang);

      if (fake.denyMic || new URLSearchParams(location.search).has('denymic')) {
        this._schedule(() => {
          if (session !== this._session || this._ended) return;
          this.onerror && this.onerror({ error: 'not-allowed' });
          this._finish(session);
        }, 5);
        return;
      }

      if (fake.nextError) {
        const code = fake.nextError;
        fake.nextError = null;
        this._schedule(() => {
          if (session !== this._session || this._ended) return;
          this.onerror && this.onerror({ error: code });
          this._finish(session);
        }, 5);
        return;
      }

      this._schedule(() => {
        if (session !== this._session || this._ended || this._stopping) return;
        this.onstart && this.onstart();

        const take = () => {
          if (session !== this._session || this._ended || this._stopping) return;
          if (!fake.queue.length) {
            this._schedule(take, 10);
            return;
          }
          const item = fake.queue.shift();
          // Keep-alive: one continuous session hears many answers. Silence just waits.
          if ((item === null || item === undefined) && keepAlive()) {
            this._schedule(take, fake.silenceMs + 100);
            return;
          }
          if (item === null || item === undefined) return;
          if (item && typeof item === 'object' && item.error) {
            this._schedule(() => {
              if (session !== this._session || this._ended) return;
              this.onerror && this.onerror({ error: item.error });
              this._finish(session);
            }, 5);
            return;
          }
          emit(item);
        };

        const emit = (item) => {
          const text = typeof item === 'string' ? item : item.text;
          const confidence = typeof item === 'string' ? 0.92 : item.confidence;
          this._schedule(() => {
            if (session !== this._session || this._ended || this._stopping) return;
            const alt = { transcript: text, confidence };
            const result = [alt];
            result.isFinal = true;
            if (keepAlive()) {
              // The session stays open; the next answer comes after a pause, like a person.
              this._results.push(result);
              this.onresult && this.onresult({ results: this._results, resultIndex: this._results.length - 1 });
              this._schedule(take, fake.answerGapMs);
              return;
            }
            const results = [result];
            this.onresult && this.onresult({ results, resultIndex: 0 });
            this._schedule(() => this._finish(session), 10);
          }, 10);
        };

        take();
      }, 5);
    }

    _finish(session = this._session) {
      if (session !== this._session || this._ended) return;
      this._clearTimers();
      this._ended = true;
      this._stopping = false;
      if (this._active) {
        this._active = false;
        fake.activeCount = Math.max(0, fake.activeCount - 1);
      }
      this.onend && this.onend();
    }

    stop() {
      if (this._ended || this._stopping) return;
      this._stopping = true;
      const session = this._session;
      this._schedule(() => this._finish(session), 5);
    }

    abort() {
      if (this._ended || this._stopping) return;
      this._stopping = true;
      const session = this._session;
      this.onerror && this.onerror({ error: 'aborted' });
      this._schedule(() => this._finish(session), 5);
    }
  }

  const fakeSynth = {
    speaking: false,
    getVoices: () => [],
    addEventListener: () => {},
    cancel() {
      const u = this._current;
      this._current = null;
      this.speaking = false;
      if (u && u.onerror) u.onerror({ error: 'interrupted' });
    },
    speak(u) {
      fake.spoken.push(u.text);
      (fake.spokenLangs = fake.spokenLangs || []).push(u.lang);
      this._current = u;
      this.speaking = true;
      setTimeout(() => {
        if (this._current !== u) return;
        this._current = null;
        this.speaking = false;
        u.onend && u.onend();
      }, 2);
    },
  };

  window.SpeechRecognition = FakeRecognition;
  window.webkitSpeechRecognition = FakeRecognition;
  Object.defineProperty(window, 'speechSynthesis', { value: fakeSynth, configurable: true });
})();
