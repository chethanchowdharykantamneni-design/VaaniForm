// VaaniForm — centralized Microphone Permission Manager and VoiceManager.
// Manages microphone permissions once per session, maintains a single reusable
// SpeechRecognition instance, coordinates SpeechSynthesis + SpeechRecognition
// mutual exclusion, handles browser tab visibility, and prevents restart loops.

const MIC_STATES = {
  PERMISSION_NOT_REQUESTED: 'permission-not-requested',
  PERMISSION_GRANTED: 'permission-granted',
  PERMISSION_DENIED: 'permission-denied',
  LISTENING: 'listening',
  PROCESSING: 'processing',
  STOPPED: 'stopped',
  UNAVAILABLE: 'unavailable',
};

const VOICE_LOCALES = {
  hi: 'hi-IN',
  te: 'te-IN',
  en: 'en-IN',
};

class MicPermissionManager {
  constructor() {
    this.permissionState = MIC_STATES.PERMISSION_NOT_REQUESTED;
    this.state = MIC_STATES.PERMISSION_NOT_REQUESTED;
    this.permissionRequestCount = 0;
    this.insecureOrigin = false;
    this._permStatus = null;
    this._initPromise = null;
    this._requestPromise = null;
    this._listeners = new Set();
    this._permChangeHandler = null;
  }

  subscribe(fn) {
    this._listeners.add(fn);
    return () => this._listeners.delete(fn);
  }

  _notify() {
    for (const fn of this._listeners) {
      try { fn(this.state, this.permissionState); } catch (e) { /* ignore listener errors */ }
    }
  }

  isFakeSpeech() {
    return Boolean(window.fakeSpeech);
  }

  isSecureOrigin() {
    if (this.isFakeSpeech()) return true;
    const h = location.hostname;
    return Boolean(
      window.isSecureContext
      || h === 'localhost'
      || h === '127.0.0.1'
      || h === '[::1]'
    );
  }

  hasSpeechRecognition() {
    return Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
  }

  getState() {
    return this.state;
  }

  getPermissionState() {
    return this.permissionState;
  }

  isAvailable() {
    return this.permissionState !== MIC_STATES.PERMISSION_DENIED
      && this.permissionState !== MIC_STATES.UNAVAILABLE;
  }

  isDenied() {
    return this.permissionState === MIC_STATES.PERMISSION_DENIED;
  }

  async init() {
    if (this._initPromise) return this._initPromise;
    this._initPromise = (async () => {
      if (!this.isSecureOrigin()) {
        this.insecureOrigin = true;
        this.permissionState = MIC_STATES.UNAVAILABLE;
        this.state = MIC_STATES.UNAVAILABLE;
        this._notify();
        return this.permissionState;
      }
      if (!this.hasSpeechRecognition()) {
        this.permissionState = MIC_STATES.UNAVAILABLE;
        this.state = MIC_STATES.UNAVAILABLE;
        this._notify();
        return this.permissionState;
      }
      if (this.isFakeSpeech()) {
        if (window.fakeSpeech.denyMic || new URLSearchParams(location.search).has('denymic')) {
          this.permissionState = MIC_STATES.PERMISSION_DENIED;
          this.state = MIC_STATES.PERMISSION_DENIED;
        }
        this._notify();
        return this.permissionState;
      }
      if (navigator.permissions && typeof navigator.permissions.query === 'function') {
        try {
          const status = await navigator.permissions.query({ name: 'microphone' });
          this._permStatus = status;
          this._applyBrowserPermission(status.state);
          if (!this._permChangeHandler) {
            this._permChangeHandler = () => {
              this._applyBrowserPermission(status.state);
            };
            if (status.addEventListener) status.addEventListener('change', this._permChangeHandler);
            else status.onchange = this._permChangeHandler;
          }
        } catch (e) {
          // Permissions API for 'microphone' is unsupported in some browsers; wait for first gesture.
        }
      }
      return this.permissionState;
    })();
    return this._initPromise;
  }

  _applyBrowserPermission(browserState) {
    if (browserState === 'granted') {
      this.permissionState = MIC_STATES.PERMISSION_GRANTED;
      if (this.state === MIC_STATES.PERMISSION_NOT_REQUESTED || this.state === MIC_STATES.PERMISSION_DENIED) {
        this.state = MIC_STATES.PERMISSION_GRANTED;
      }
    } else if (browserState === 'denied') {
      this.permissionState = MIC_STATES.PERMISSION_DENIED;
      this.state = MIC_STATES.PERMISSION_DENIED;
    } else {
      if (this.permissionState !== MIC_STATES.PERMISSION_GRANTED) {
        this.permissionState = MIC_STATES.PERMISSION_NOT_REQUESTED;
        this.state = MIC_STATES.PERMISSION_NOT_REQUESTED;
      }
    }
    this._notify();
  }

  // Request microphone permission ONCE when the user first starts the voice experience.
  // Subsequent questions reuse this permission state without calling getUserMedia() again.
  async ensurePermission() {
    await this.init();
    if (this.permissionState === MIC_STATES.PERMISSION_GRANTED) return MIC_STATES.PERMISSION_GRANTED;
    if (this.permissionState === MIC_STATES.PERMISSION_DENIED) return MIC_STATES.PERMISSION_DENIED;
    if (this.permissionState === MIC_STATES.UNAVAILABLE) return MIC_STATES.UNAVAILABLE;

    if (this._requestPromise) return this._requestPromise;

    this._requestPromise = (async () => {
      this.permissionRequestCount++;
      if (this.isFakeSpeech()) {
        if (window.fakeSpeech.denyMic || new URLSearchParams(location.search).has('denymic')) {
          this.markDenied();
          return this.permissionState;
        }
        this.markGranted();
        return this.permissionState;
      }

      if (navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function') {
        let stream = null;
        try {
          stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          // Immediately release hardware mic tracks so SpeechRecognition is not blocked on Android.
          stream.getTracks().forEach((track) => track.stop());
          this.markGranted();
          return this.permissionState;
        } catch (err) {
          const name = err && err.name;
          if (name === 'NotFoundError' || name === 'DevicesNotFoundError' || name === 'NotReadableError') {
            this.markUnavailable();
          } else {
            this.markDenied();
          }
          return this.permissionState;
        }
      }

      // If getUserMedia is absent, let SpeechRecognition handle the single browser prompt on start.
      this.markGranted();
      return this.permissionState;
    })();

    try {
      return await this._requestPromise;
    } finally {
      this._requestPromise = null;
    }
  }

  markGranted() {
    if (this.permissionState === MIC_STATES.UNAVAILABLE) return;
    this.permissionState = MIC_STATES.PERMISSION_GRANTED;
    if (this.state === MIC_STATES.PERMISSION_NOT_REQUESTED || this.state === MIC_STATES.PERMISSION_DENIED) {
      this.state = MIC_STATES.PERMISSION_GRANTED;
    }
    this._notify();
  }

  markDenied() {
    this.permissionState = MIC_STATES.PERMISSION_DENIED;
    this.state = MIC_STATES.PERMISSION_DENIED;
    this._notify();
  }

  markUnavailable() {
    this.permissionState = MIC_STATES.UNAVAILABLE;
    this.state = MIC_STATES.UNAVAILABLE;
    this._notify();
  }

  setActivity(activityState) {
    if (!this.isAvailable()) return;
    this.state = activityState;
    this._notify();
  }

  async recheckPermission() {
    this._initPromise = null;
    if (this.isFakeSpeech()) {
      window.fakeSpeech.denyMic = false;
    }
    if (this.permissionState === MIC_STATES.PERMISSION_DENIED) {
      this.permissionState = MIC_STATES.PERMISSION_NOT_REQUESTED;
      this.state = MIC_STATES.PERMISSION_NOT_REQUESTED;
    }
    await this.init();
    return this.ensurePermission();
  }

  destroy() {
    if (this._permStatus && this._permChangeHandler) {
      try {
        if (this._permStatus.removeEventListener) {
          this._permStatus.removeEventListener('change', this._permChangeHandler);
        } else {
          this._permStatus.onchange = null;
        }
      } catch (e) { /* ignore */ }
    }
    this._permStatus = null;
    this._permChangeHandler = null;
    if (this.isAvailable() && this.permissionState === MIC_STATES.PERMISSION_GRANTED) {
      this.state = MIC_STATES.STOPPED;
      this._notify();
    }
  }
}

class VoiceManager {
  constructor({ micManager, getPrefs, getConfig, onListeningChange, onSpeakingChange, onCaption, onLiveTranscript, onVisibilityPause }) {
    this.mic = micManager || new MicPermissionManager();
    this.getPrefs = getPrefs || (() => ({ on: false, rate: 0.85, pitch: 1, volume: 0.7, voices: {} }));
    this.getConfig = getConfig || (() => ({ silenceMs: 6000, idleMs: 2500 }));
    this.onListeningChange = onListeningChange || (() => {});
    this.onSpeakingChange = onSpeakingChange || (() => {});
    this.onCaption = onCaption || (() => {});
    this.onLiveTranscript = onLiveTranscript || (() => {});
    this.onVisibilityPause = onVisibilityPause || (() => {});

    this.synth = window.speechSynthesis || null;
    this.Recognition = window.SpeechRecognition || window.webkitSpeechRecognition || null;

    this.speaking = false;
    this.listening = false;
    this.listenLang = null;

    this._speakRun = 0;
    this._liveUtterances = [];
    this._speakWatchdog = null;

    // Single reusable SpeechRecognition instance and lifecycle lock.
    this._rec = null;
    this._recLifecycle = 'idle'; // 'idle' | 'starting' | 'listening' | 'stopping'
    this._activeSession = null;
    this._listenSerial = 0;
    this._endWaiters = [];
    this.recognitionCreations = 0;

    this._onVisibilityChange = () => {
      if (document.hidden) {
        const wasActive = this.listening || this.speaking;
        this.stopListening();
        this.stopSpeaking();
        if (wasActive) this.onVisibilityPause();
      }
    };
    document.addEventListener('visibilitychange', this._onVisibilityChange);
  }

  getLocale(lang) {
    return VOICE_LOCALES[lang] || 'en-IN';
  }

  voicesFor(code) {
    if (!this.synth) return [];
    const prefix = code.slice(0, 2);
    return this.synth.getVoices().filter((v) => {
      const l = v.lang.replace('_', '-');
      return l === code || l.startsWith(prefix);
    });
  }

  pickVoice(code) {
    if (!this.synth) return null;
    const voices = this.synth.getVoices();
    const prefs = this.getPrefs();
    const chosen = prefs.voices && prefs.voices[code];
    if (chosen) {
      const v = voices.find((x) => x.name === chosen);
      if (v) return v;
    }
    const prefix = code.slice(0, 2);
    return voices.find((v) => v.lang.replace('_', '-') === code)
      || voices.find((v) => v.lang.replace('_', '-').startsWith(prefix))
      || null;
  }

  speakOne(text, lang) {
    return new Promise((resolve) => {
      if (!text) { resolve('ok'); return; }
      this.onCaption(text, lang || 'en');
      if (!this.synth) {
        setTimeout(() => resolve('ok'), 450);
        return;
      }
      const prefs = this.getPrefs();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = this.getLocale(lang || 'en');
      const voice = this.pickVoice(u.lang);
      if (voice) u.voice = voice;
      u.rate = prefs.rate;
      u.pitch = prefs.pitch;
      u.volume = prefs.volume;
      this._liveUtterances.push(u);

      let finished = false;
      const watchdogMs = window.fakeSpeech ? 3000 : Math.max(5000, text.length * 180);
      const watchdog = setTimeout(() => done('ok'), watchdogMs);

      const done = (result) => {
        if (finished) return;
        finished = true;
        clearTimeout(watchdog);
        const i = this._liveUtterances.indexOf(u);
        if (i >= 0) this._liveUtterances.splice(i, 1);
        resolve(result);
      };

      u.onend = () => done('ok');
      u.onerror = (e) => done((e && e.error) || 'error');
      try {
        this.synth.speak(u);
      } catch (e) {
        done('error');
      }
    });
  }

  // Stop any ongoing listening or speech before speaking new lines.
  async speak(lines, { force = false } = {}) {
    const run = ++this._speakRun;
    if (this.listening || this._activeSession) {
      await this.stopListening();
    }
    if (this.synth) {
      try { this.synth.cancel(); } catch (e) { /* ignore */ }
    }
    const prefs = this.getPrefs();
    if (!prefs.on && !force) {
      this._setSpeaking(false);
      this.onCaption('', null);
      return 'ok';
    }
    this._setSpeaking(true);
    let outcome = 'ok';
    for (const l of lines || []) {
      if (run !== this._speakRun) { outcome = 'cancelled'; break; }
      if (!l || !l.say) continue;
      const result = await this.speakOne(l.say, l.lang || 'en');
      if (result === 'not-allowed') { outcome = 'blocked'; break; }
      if (result === 'interrupted' || result === 'canceled') { outcome = 'cancelled'; break; }
    }
    if (run === this._speakRun) {
      this._setSpeaking(false);
      this.onCaption('', null);
    } else if (outcome === 'ok') {
      outcome = 'cancelled';
    }
    return outcome;
  }

  stopSpeaking() {
    this._speakRun++;
    if (this.synth) {
      try { this.synth.cancel(); } catch (e) { /* ignore */ }
    }
    this._setSpeaking(false);
    this.onCaption('', null);
  }

  _setSpeaking(on) {
    if (this.speaking === on) return;
    this.speaking = on;
    this.onSpeakingChange(on);
  }

  // Initialize SpeechRecognition ONCE and attach event listeners ONCE.
  _ensureRecognition() {
    if (this._rec) return this._rec;
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition || this.Recognition || null;
    if (!Recognition) return null;
    const rec = new Recognition();
    this.recognitionCreations++;

    rec.onstart = () => {
      const s = this._activeSession;
      if (!s) return;
      this._recLifecycle = 'listening';
      this.mic.markGranted();
      this.mic.setActivity(MIC_STATES.LISTENING);
      this._setListening(true, s.lang);
      const cfg = this.getConfig();
      clearTimeout(s.silenceTimer);
      s.silenceTimer = setTimeout(() => {
        if (this._activeSession !== s || s.heardSomething) return;
        s.problem = 'nothing';
        this._abortActive();
      }, cfg.silenceMs);
    };

    rec.onresult = (event) => {
      const s = this._activeSession;
      if (!s) return;
      s.heardSomething = true;
      clearTimeout(s.silenceTimer);

      if (!s.continuous) {
        const r = event.results[0];
        if (r) {
          s.alts = Array.from(r).map((a) => a.transcript);
          s.confidence = r[0] ? r[0].confidence : null;
        }
        return;
      }

      s.finals = [];
      s.finalConf = [];
      s.interim = '';
      for (let i = 0; i < event.results.length; i++) {
        const r = event.results[i];
        if (!r || !r[0]) continue;
        if (r.isFinal) {
          s.finals.push(r[0].transcript);
          s.finalConf.push(r[0].confidence);
        } else {
          s.interim += r[0].transcript;
        }
      }
      const text = (s.finals.join(' ') + ' ' + s.interim).trim();
      this.onLiveTranscript(text, s);
      if (s.digits && typeof window.parseSpokenNumber === 'function') {
        const finalDigits = window.parseSpokenNumber(s.finals.join(' ')).digits;
        if (finalDigits.length >= s.digits) {
          this._stopActive();
          return;
        }
      }
      const cfg = this.getConfig();
      clearTimeout(s.idleTimer);
      s.idleTimer = setTimeout(() => {
        if (this._activeSession === s) this._stopActive();
      }, cfg.idleMs);
    };

    rec.onerror = (event) => {
      const s = this._activeSession;
      const e = event && event.error;
      if (e === 'not-allowed' || e === 'service-not-allowed') {
        this.mic.markDenied();
        if (s) s.problem = 'blocked';
      } else if (e === 'audio-capture') {
        this.mic.markUnavailable();
        if (s) s.problem = 'unavailable';
      } else if (e === 'network') {
        if (s) s.problem = 'network';
      } else if (e === 'aborted') {
        if (s) s.problem = s.problem || 'cancelled';
      } else if (e === 'no-speech' || e === 'no-match') {
        if (s) s.problem = 'nothing';
      } else if (s) {
        s.problem = 'error';
      }
    };

    rec.onend = () => {
      const s = this._activeSession;
      this._recLifecycle = 'idle';
      this._activeSession = null;

      if (s) {
        clearTimeout(s.idleTimer);
        clearTimeout(s.silenceTimer);
      }

      this._setListening(false, null);
      if (this.mic.isAvailable()) {
        this.mic.setActivity(s && s.problem !== 'cancelled' ? MIC_STATES.PROCESSING : MIC_STATES.STOPPED);
      }

      this._resolveEndWaiters();

      if (!s) return;
      const text = s.continuous
        ? (s.finals.join(' ') + ' ' + s.interim).trim()
        : (s.alts[0] || '').trim();
      let confidence = s.confidence;
      if (s.continuous) {
        const known = s.finalConf.filter((c) => typeof c === 'number' && c > 0);
        confidence = known.length ? Math.min(...known) : null;
      }

      if (s.problem === 'cancelled' || s.problem === 'blocked' || s.problem === 'unavailable' || s.problem === 'network') {
        s.resolve({ status: s.problem });
      } else if (text) {
        s.resolve({ status: 'ok', text, alternatives: s.continuous ? [text] : s.alts, confidence });
      } else {
        s.resolve({ status: s.problem || 'nothing' });
      }
    };

    this._rec = rec;
    return rec;
  }

  _setListening(on, lang) {
    this.listening = on;
    this.listenLang = on ? lang : null;
    this.onListeningChange(on, lang);
  }

  _resolveEndWaiters() {
    while (this._endWaiters.length) {
      const r = this._endWaiters.shift();
      r();
    }
  }

  _waitForIdle(timeoutMs = 500) {
    if (this._recLifecycle === 'idle' && !this._activeSession) return Promise.resolve();
    return new Promise((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        resolve();
      };
      const timer = setTimeout(() => {
        // Safety release if browser fails to fire onend after abort.
        if (this._activeSession) {
          const stale = this._activeSession;
          this._activeSession = null;
          clearTimeout(stale.idleTimer);
          clearTimeout(stale.silenceTimer);
          stale.resolve({ status: 'cancelled' });
        }
        this._recLifecycle = 'idle';
        this._setListening(false, null);
        finish();
      }, timeoutMs);
      this._endWaiters.push(finish);
    });
  }

  _stopActive() {
    const s = this._activeSession;
    if (!s || s.stopped) return;
    s.stopped = true;
    this._recLifecycle = 'stopping';
    try { this._rec && this._rec.stop(); } catch (e) { /* already stopped */ }
  }

  _abortActive() {
    const s = this._activeSession;
    if (!s || s.stopped) return;
    s.stopped = true;
    s.problem = s.problem || 'cancelled';
    this._recLifecycle = 'stopping';
    try { this._rec && this._rec.abort(); } catch (e) { /* already stopped */ }
  }

  async stopListening() {
    this._listenSerial++;
    if (this._activeSession) {
      this._activeSession.problem = 'cancelled';
      this._abortActive();
      await this._waitForIdle();
    } else {
      this._setListening(false, null);
    }
    if (this.mic.isAvailable()) this.mic.setActivity(MIC_STATES.STOPPED);
  }

  async listen({ lang = 'en', digits = 0, free = false, alternatives = 3 } = {}) {
    const serial = ++this._listenSerial;

    // Never allow microphone to listen while assistant is speaking.
    if (this.speaking) {
      this.stopSpeaking();
    }

    const perm = await this.mic.ensurePermission();
    if (serial !== this._listenSerial) return { status: 'cancelled' };
    if (perm === MIC_STATES.PERMISSION_DENIED) return { status: 'blocked' };
    if (perm === MIC_STATES.UNAVAILABLE) return { status: 'unavailable' };

    // Wait for any prior recognition session to finish before starting a new one.
    if (this._recLifecycle !== 'idle' || this._activeSession) {
      this._abortActive();
      await this._waitForIdle();
      if (serial !== this._listenSerial) return { status: 'cancelled' };
    }

    const rec = this._ensureRecognition();
    if (!rec) {
      this.mic.markUnavailable();
      return { status: 'unavailable' };
    }

    return new Promise((resolve) => {
      if (serial !== this._listenSerial) {
        resolve({ status: 'cancelled' });
        return;
      }
      const continuous = digits > 0 || free;
      const session = {
        resolve,
        lang,
        digits,
        continuous,
        finals: [],
        finalConf: [],
        interim: '',
        alts: [],
        confidence: null,
        problem: null,
        idleTimer: null,
        silenceTimer: null,
        heardSomething: false,
        stopped: false,
      };
      this._activeSession = session;
      this._recLifecycle = 'starting';

      rec.lang = this.getLocale(lang);
      rec.maxAlternatives = alternatives;
      rec.continuous = continuous;
      rec.interimResults = continuous;

      try {
        rec.start();
      } catch (err) {
        this._activeSession = null;
        this._recLifecycle = 'idle';
        this._setListening(false, null);
        if (err && err.name === 'NotAllowedError') {
          this.mic.markDenied();
          resolve({ status: 'blocked' });
        } else {
          resolve({ status: 'error' });
        }
      }
    });
  }

  markIdle() {
    if (this.mic.isAvailable() && !this.listening && !this.speaking) {
      this.mic.setActivity(MIC_STATES.STOPPED);
    }
  }

  destroy() {
    this.stopSpeaking();
    this._listenSerial++;
    if (this._activeSession) {
      this._activeSession.problem = 'cancelled';
      try { this._rec && this._rec.abort(); } catch (e) { /* ignore */ }
      this._activeSession = null;
    }
    this._recLifecycle = 'idle';
    if (this._rec) {
      this._rec.onstart = null;
      this._rec.onresult = null;
      this._rec.onerror = null;
      this._rec.onend = null;
      this._rec = null;
    }
    document.removeEventListener('visibilitychange', this._onVisibilityChange);
    this.mic.destroy();
  }
}

window.MIC_STATES = MIC_STATES;
window.VOICE_LOCALES = VOICE_LOCALES;
window.MicPermissionManager = MicPermissionManager;
window.VoiceManager = VoiceManager;
