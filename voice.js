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

// Browser speech locales (Chrome writes Odia as or-IN; Sarvam uses od-IN).
const VOICE_LOCALES = {
  hi: 'hi-IN',
  te: 'te-IN',
  en: 'en-IN',
  ta: 'ta-IN',
  kn: 'kn-IN',
  ml: 'ml-IN',
  mr: 'mr-IN',
  bn: 'bn-IN',
  gu: 'gu-IN',
  pa: 'pa-IN',
  od: 'or-IN',
};

// Some browsers do not remember a microphone "Allow" between recognition sessions:
// Chrome for pages opened as files (file://), and Safari / iOS. Starting a new
// SpeechRecognition for every question then shows the permission prompt again and
// again. In those browsers VaniForm keeps ONE continuous session running and hands
// its results to whichever question is waiting ("keep-alive" mode).
// ?keepalive / ?nokeepalive force it on or off (tests, debugging).
function permissionIsRemembered() {
  const p = new URLSearchParams(location.search);
  if (p.has('keepalive')) return false;
  if (p.has('nokeepalive')) return true;
  if (location.protocol === 'file:') return false;
  const ua = navigator.userAgent || '';
  const appleWebKit = /iPhone|iPad|iPod/.test(ua)
    || (/Safari\//.test(ua) && !/Chrome\/|Chromium\/|CriOS\/|Edg\/|OPR\/|Android/.test(ua));
  return !appleWebKit;
}

// ---------- Choosing a pleasant voice ----------
// Browsers list many voices; some are robotic or novelty voices. Score each one and
// use the smoothest for the language, honouring the person's style choice
// ('auto' | 'female' | 'male').

const NOVELTY_VOICE_RE = /^(Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Fred|Good News|Jester|Junior|Kathy|Organ|Ralph|Superstar|Trinoids|Whisper|Wobble|Zarvox)\b/i;
// Apple's older "Eloquence" voices: understandable but flat.
const FLAT_VOICE_RE = /^(Eddy|Flo|Reed|Rocko|Sandy|Shelley|Grandma|Grandpa)\b/i;
const FEMALE_VOICE_RE = /female|lekha|kiyara|geeta|veena|isha|neerja|swara|shruti|aditi|raveena|priya|kajal|heera|samantha|karen|moira|tessa|serena|fiona|victoria|allison|\bava\b|susan|zoe|nicky|kate|sandy|shelley|flo\b|grandma|google हिन्दी|google తెలుగు/i;
const MALE_VOICE_RE = /\bmale\b|rishi|neel|madhur|hemant|prabhat|ravi\b|aarav|daniel|aaron|arthur|oliver|\btom\b|\balex\b|eddy|reed|rocko|grandpa|thomas|google uk english male/i;

function voiceGender(v) {
  const n = (v && v.name) || '';
  if (FEMALE_VOICE_RE.test(n)) return 'female';
  if (MALE_VOICE_RE.test(n)) return 'male';
  return 'unknown';
}

// Higher is smoother. -Infinity: not this language.
function voiceScore(v, code, style = 'auto') {
  const lang = (v.lang || '').replace('_', '-');
  let score;
  if (lang === code) score = 100;
  else if (lang.slice(0, 2) === code.slice(0, 2)) score = 60;
  else return -Infinity;
  const n = v.name || '';
  if (/premium/i.test(n)) score += 60;
  else if (/enhanced|neural|natural|wavenet|studio|siri/i.test(n)) score += 45;
  else if (/^google\b/i.test(n)) score += 35;          // Chrome's online voices are smooth
  else if (/microsoft/i.test(n) && /online/i.test(n)) score += 40;
  if (NOVELTY_VOICE_RE.test(n)) score -= 200;
  else if (FLAT_VOICE_RE.test(n)) score -= 25;
  if (style === 'female' || style === 'male') {
    const g = voiceGender(v);
    if (g === style) score += 30;
    else if (g !== 'unknown') score -= 30;
  }
  return score;
}

// "Smooth" badge in the voice list.
function isSmoothVoice(v) {
  return /premium|enhanced|neural|natural|wavenet|studio|siri|^google\b/i.test(v.name || '')
    || (/microsoft/i.test(v.name || '') && /online/i.test(v.name || ''));
}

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

      // Where the browser does not remember the grant, a getUserMedia() check would just be
      // an extra prompt before the recognition session's own prompt. Skip it.
      if (!permissionIsRemembered()) {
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

// Join neighbouring lines in the same language into one utterance, so the voice
// flows ("I heard: nine, eight, seven… Is this right?") instead of stopping and
// starting between short pieces.
function mergeLines(lines) {
  const out = [];
  for (const l of lines || []) {
    if (!l || !l.say) continue;
    const lang = l.lang || 'en';
    const isPrivate = Boolean(l.private);
    const last = out[out.length - 1];
    if (last && last.lang === lang && last.private === isPrivate) {
      const sep = /[.!?।,:;…]$/.test(last.say.trim()) ? ' ' : '. ';
      last.say = last.say.trim() + sep + l.say.trim();
    } else {
      out.push({ say: l.say.trim(), lang, private: isPrivate });
    }
  }
  return out;
}

class VoiceManager {
  constructor({ micManager, getPrefs, getConfig, onListeningChange, onSpeakingChange, onCaption, onLiveTranscript, onVisibilityPause, onTtsError, onSttError, onSttProcessing, onLevel }) {
    this.mic = micManager || new MicPermissionManager();
    this.onTtsError = onTtsError || (() => {});
    this.onSttError = onSttError || (() => {});
    this.onSttProcessing = onSttProcessing || (() => {});
    this.onLevel = onLevel || (() => {});   // 0–1 while Sarvam records
    this._stream = null;         // one microphone stream, kept open while Sarvam listens
    this._audioCtx = null;
    this._sttBroken = false;     // Sarvam refused the key or ran out of credits: stop trying
    this.sarvamListens = 0;
    this._audio = null;          // the Sarvam clip playing now
    this._audioDone = null;      // resolves it early when speech is stopped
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
    this.recognitionStarts = 0;

    // Keep-alive: one continuous session reused across questions.
    this.keepAlive = !permissionIsRemembered();
    this._kaLocale = null;      // locale of the running keep-alive session
    this._kaResultCount = 0;    // results seen so far in that session

    this._onVisibilityChange = () => {
      if (document.hidden) {
        const wasActive = this.listening || this.speaking;
        this.stopListening();
        this.stopSpeaking();
        this._shutdownKeepAlive();   // never leave the microphone on in a hidden tab
        // Where the browser remembers "Allow", close the microphone. Where it does not
        // (Safari, file://), closing it means asking again, so mute it instead: nothing is
        // heard or recorded while the tab is hidden.
        if (permissionIsRemembered()) this._releaseStream();
        else if (this._stream) this._stream.getAudioTracks().forEach((t) => { t.enabled = false; });
        if (wasActive) this.onVisibilityPause();
      }
    };
    document.addEventListener('visibilitychange', this._onVisibilityChange);
  }

  getLocale(lang) {
    return VOICE_LOCALES[lang] || 'en-IN';
  }

  // Voices for a language, smoothest first (novelty voices left out).
  voicesFor(code) {
    if (!this.synth) return [];
    const style = this.getPrefs().style || 'auto';
    return this.synth.getVoices()
      .map((v) => ({ v, s: voiceScore(v, code, style) }))
      .filter((x) => x.s > 0)
      .sort((a, b) => b.s - a.s)
      .map((x) => x.v);
  }

  // The person's chosen voice, else the smoothest one for the language and style.
  pickVoice(code) {
    if (!this.synth) return null;
    const voices = this.synth.getVoices();
    const prefs = this.getPrefs();
    const chosen = prefs.voices && prefs.voices[code];
    if (chosen) {
      const v = voices.find((x) => x.name === chosen);
      if (v) return v;
    }
    return this.voicesFor(code)[0] || null;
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
    this._stopAudio();
    this._setSpeaking(true);
    let outcome = 'ok';
    const merged = mergeLines(lines);
    // Natural voice: ask Sarvam for every line at once (in parallel), then play them in
    // order. Private lines (Aadhaar, PAN, account numbers) never go to Sarvam.
    // 'auto' and 'sarvam' both use the natural voice when Sarvam is available.
    const useSarvam = prefs.engine !== 'device' && typeof window.sarvamReady === 'function' && window.sarvamReady();
    const clips = merged.map((l) => (useSarvam && !l.private
      ? window.sarvamAudio(l.say, l.lang, prefs).catch((err) => { this.onTtsError(err); return null; })
      : null));
    for (let k = 0; k < merged.length; k++) {
      const l = merged[k];
      if (run !== this._speakRun) { outcome = 'cancelled'; break; }
      let result = null;
      if (clips[k]) {
        const blob = await clips[k];
        if (run !== this._speakRun) { outcome = 'cancelled'; break; }
        if (blob) result = await this._playClip(blob, l.say, l.lang);
      }
      // No clip, or it could not play: the device voice says it instead.
      if (result === null || result === 'error') result = await this.speakOne(l.say, l.lang || 'en');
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

  // Play one Sarvam clip. Resolves 'ok', 'interrupted' (stopped) or 'error'.
  _playClip(blob, text, lang) {
    return new Promise((resolve) => {
      this.onCaption(text, lang || 'en');
      let finished = false;
      let watchdog = null;
      const done = (result) => {
        if (finished) return;
        finished = true;
        clearTimeout(watchdog);
        if (this._audioDone === done) this._audioDone = null;
        if (this._audio && this._audio.__blobUrl) URL.revokeObjectURL(this._audio.__blobUrl);
        this._audio = null;
        resolve(result);
      };
      this._audioDone = done;
      if (window.fakeSarvam) {
        // Tests: "play" the clip without sound.
        window.fakeSarvam.played.push(blob.fakeText || text);
        watchdog = setTimeout(() => done('ok'), 5);
        return;
      }
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      audio.__blobUrl = url;
      this._audio = audio;
      audio.onended = () => done('ok');
      audio.onerror = () => done('error');
      watchdog = setTimeout(() => done('ok'), Math.max(8000, String(text).length * 250));
      const p = audio.play();
      if (p && p.catch) p.catch(() => done('error'));   // e.g. autoplay blocked: fall back
    });
  }

  _stopAudio() {
    if (this._audio) {
      try { this._audio.pause(); } catch (e) { /* ignore */ }
    }
    if (this._audioDone) this._audioDone('interrupted');
  }

  stopSpeaking() {
    this._speakRun++;
    this._stopAudio();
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
      if (this.keepAlive) { this._kaOnStart(); return; }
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
      if (this.keepAlive) { this._kaOnResult(event); return; }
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
      if (this.keepAlive) { this._kaOnError(event); return; }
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
      if (this.keepAlive) { this._kaOnEnd(); return; }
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
    if (this._activeSession && this._activeSession.kind === 'sarvam') {
      this._activeSession.cancel();
      this._setListening(false, null);
      if (this.mic.isAvailable()) this.mic.setActivity(MIC_STATES.STOPPED);
      return;
    }
    if (this.keepAlive) {
      // Detach the waiting question; the session itself keeps running (no new prompt).
      const s = this._activeSession;
      if (s) this._kaResolve(s, { status: 'cancelled' });
      this._setListening(false, null);
      if (this.mic.isAvailable()) this.mic.setActivity(MIC_STATES.STOPPED);
      return;
    }
    if (this._activeSession) {
      this._activeSession.problem = 'cancelled';
      this._abortActive();
      await this._waitForIdle();
    } else {
      this._setListening(false, null);
    }
    if (this.mic.isAvailable()) this.mic.setActivity(MIC_STATES.STOPPED);
  }

  // Sarvam speech to text is used when chosen (or 'auto' and available), except for
  // private answers (Aadhaar, PAN, account numbers), which the device hears itself.
  useSarvamStt(isPrivate = false) {
    if (isPrivate || this._sttBroken) return false;
    const prefs = this.getPrefs();
    if (prefs.stt === 'device') return false;
    return typeof window.sarvamReady === 'function' && window.sarvamReady()
      && (Boolean(window.fakeSarvam) || (typeof MediaRecorder !== 'undefined' && navigator.mediaDevices && navigator.mediaDevices.getUserMedia));
  }

  async listen({ lang = 'en', digits = 0, free = false, alternatives = 3, private: isPrivate = false } = {}) {
    const serial = ++this._listenSerial;

    // Never allow microphone to listen while assistant is speaking.
    if (this.speaking) {
      this.stopSpeaking();
    }

    if (this._activeSession && this._activeSession.kind === 'sarvam') this._activeSession.cancel();
    // Know whether the local Sarvam proxy is there before choosing (a quick, one-time check).
    if (window.sarvamProxyCheck) { await window.sarvamProxyCheck; if (serial !== this._listenSerial) return { status: 'cancelled' }; }
    if (this.useSarvamStt(isPrivate)) {
      const res = await this._sarvamListen({ serial, lang });
      if (res.status !== 'fallback') return res;
      if (serial !== this._listenSerial) return { status: 'cancelled' };
      // Sarvam could not be used for this answer: the browser listens instead.
    }
    // An open recording stream can block the browser's recogniser on Android: release it
    // there only. Elsewhere, closing it would make Safari ask for the microphone again.
    if (this._stream && /Android/.test(navigator.userAgent || '')) this._releaseStream();

    const perm = await this.mic.ensurePermission();
    if (serial !== this._listenSerial) return { status: 'cancelled' };
    if (perm === MIC_STATES.PERMISSION_DENIED) return { status: 'blocked' };
    if (perm === MIC_STATES.UNAVAILABLE) return { status: 'unavailable' };

    if (this.keepAlive) return this._kaListen({ serial, lang, digits });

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
        this.recognitionStarts++;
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

  // Stop listening now but keep what was said (the person tapped the mic again).
  finishListening() {
    const s = this._activeSession;
    if (!s) return;
    if (s.kind === 'sarvam') { s.finishNow(); return; }
    if (s.keepAlive) { this._kaFinish(s); return; }
    this._stopActive();
  }

  // ---------- Sarvam speech to text: record one answer, then transcribe it ----------

  async _getStream() {
    const micId = this.getPrefs().micId || '';
    if (this._stream && this._streamMicId !== micId) this._releaseStream();
    if (this._stream && this._stream.getAudioTracks().some((t) => t.readyState === 'live')) {
      this._stream.getAudioTracks().forEach((t) => { t.enabled = true; });   // un-mute after a hidden tab
      return this._stream;
    }
    const audio = { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true };
    try {
      try {
        this._stream = await navigator.mediaDevices.getUserMedia({ audio: micId ? { ...audio, deviceId: { exact: micId } } : audio });
      } catch (err) {
        // The chosen microphone is unplugged: use the default one.
        if (!micId || !err || !['OverconstrainedError', 'NotFoundError', 'NotReadableError'].includes(err.name)) throw err;
        this._stream = await navigator.mediaDevices.getUserMedia({ audio });
      }
      this._streamMicId = micId;
      this.mic.markGranted();
      return this._stream;
    } catch (err) {
      const name = err && err.name;
      if (name === 'NotAllowedError' || name === 'SecurityError') { this.mic.markDenied(); return 'blocked'; }
      if (name === 'NotFoundError' || name === 'NotReadableError') { this.mic.markUnavailable(); return 'unavailable'; }
      return null;
    }
  }

  // The one microphone stream, for the microphone test in Settings (no second prompt).
  openMicrophone() { return this._getStream(); }

  _releaseStream() {
    if (this._activeSession && this._activeSession.kind === 'sarvam') this._activeSession.cancel();
    if (this._stream) {
      this._stream.getTracks().forEach((t) => t.stop());
      this._stream = null;
    }
  }

  // Resolves like listen(): { status: 'ok', text, alternatives } | 'nothing' | 'cancelled' |
  // 'blocked' | 'unavailable' | 'fallback' (use the browser for this answer).
  async _sarvamListen({ serial, lang }) {
    this.sarvamListens++;
    if (window.fakeSarvam && window.fakeSpeech) return this._fakeSarvamListen({ serial, lang });
    const stream = await this._getStream();
    if (serial !== this._listenSerial) return { status: 'cancelled' };
    if (stream === 'blocked' || stream === 'unavailable') return { status: stream };
    if (!stream) return { status: 'fallback' };

    const audio = await new Promise((resolve) => {
      const cfg = this.getConfig();
      const ctx = this._audioCtx || (this._audioCtx = new (window.AudioContext || window.webkitAudioContext)());
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      source.connect(analyser);
      const samples = new Float32Array(analyser.fftSize);

      const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus']
        .find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(m)) || '';
      let recorder;
      try { recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined); } catch (e) { resolve({ status: 'fallback' }); return; }
      const chunks = [];
      recorder.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };

      const startedAt = Date.now();
      let floor = 0;
      let floorSamples = 0;
      let speechMs = 0;
      let heard = false;
      let lastVoiceAt = 0;
      let outcome = null;
      const endPause = Math.min(cfg.idleMs || 2000, 2000);   // a pause this long ends the answer

      const cleanup = () => {
        clearInterval(timer);
        this.onLevel(0);
        try { source.disconnect(); } catch (e) { /* ignore */ }
        if (this._activeSession === session) this._activeSession = null;
      };
      const finish = (status) => {
        if (outcome) return;
        outcome = status;
        if (recorder.state !== 'inactive') {
          recorder.onstop = () => {
            cleanup();
            resolve(status === 'done' ? { status: 'done', blob: new Blob(chunks, { type: recorder.mimeType || mime || 'audio/webm' }) } : { status });
          };
          try { recorder.stop(); } catch (e) { cleanup(); resolve({ status }); }
        } else {
          cleanup();
          resolve({ status });
        }
      };
      const session = {
        kind: 'sarvam',
        cancel: () => finish('cancelled'),
        // Tap the mic again: stop now and use what was said so far.
        finishNow: () => finish(heard || Date.now() - startedAt > 600 ? 'done' : 'nothing'),
      };
      this._activeSession = session;

      // A simple voice detector: measure the room for a moment, then treat sound well
      // above that as speech. The answer ends after a short pause.
      const timer = setInterval(() => {
        analyser.getFloatTimeDomainData(samples);
        let sum = 0;
        for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i];
        const rms = Math.sqrt(sum / samples.length);
        const now = Date.now();
        this.onLevel(Math.min(1, rms / 0.12));
        // The first 0.3 s measures the room. Anything louder than a quiet room is already
        // speech (people often start talking as they tap), so it is not counted as the room.
        if (now - startedAt < 300) {
          if (rms < 0.02) { floor += rms; floorSamples++; } else { speechMs += 50; lastVoiceAt = now; }
          return;
        }
        // Speech is sound well above the room, but never needs to be loud: a quiet laptop
        // microphone still counts.
        const threshold = Math.min(0.03, Math.max(0.01, (floorSamples ? floor / floorSamples : 0) * 3));
        if (rms > threshold) {
          speechMs += 50;
          lastVoiceAt = now;
          if (speechMs >= 150 && !heard) heard = true;
        }
        if (heard && now - lastVoiceAt > endPause) finish('done');
        else if (!heard && now - startedAt > cfg.silenceMs) finish('nothing');
        else if (now - startedAt > SARVAM.maxRecordMs) finish(heard ? 'done' : 'nothing');
      }, 50);

      recorder.start(250);
      this._setListening(true, lang);
      this.mic.setActivity(MIC_STATES.LISTENING);
    });

    this._setListening(false, null);
    if (audio.status !== 'done') return audio;
    if (serial !== this._listenSerial) return { status: 'cancelled' };
    return this._sarvamTranscribe(audio.blob, lang, serial);
  }

  async _sarvamTranscribe(blob, lang, serial) {
    this.mic.setActivity(MIC_STATES.PROCESSING);
    this.onSttProcessing(true);
    try {
      const { text, language, confidence } = await window.sarvamTranscribe(blob, lang);
      if (serial !== this._listenSerial) return { status: 'cancelled' };
      this._sttFailures = 0;
      return text ? { status: 'ok', text, alternatives: [text], confidence: confidence == null ? null : confidence, language } : { status: 'nothing' };
    } catch (err) {
      if (serial !== this._listenSerial) return { status: 'cancelled' };
      // The person has already finished speaking, so the browser cannot hear it now.
      // Ask them to say it again. Wrong key, no credits, or failing twice in a row: the
      // browser listens from the next tap (until the page is reloaded).
      this._sttFailures = (this._sttFailures || 0) + 1;
      if (err && (err.status === 401 || err.status === 403 || err.status === 402 || this._sttFailures >= 2)) this._sttBroken = true;
      this.onSttError(err);
      return { status: 'error', reason: 'sayAgain' };
    } finally {
      this.onSttProcessing(false);
    }
  }

  // Tests: take the scripted answer from fakeSpeech.queue instead of recording.
  _fakeSarvamListen({ serial, lang }) {
    return new Promise((resolve) => {
      const fake = window.fakeSpeech;
      let done = false;
      const finish = (res) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        if (this._activeSession === session) this._activeSession = null;
        this._setListening(false, null);
        resolve(res);
      };
      const session = { kind: 'sarvam', cancel: () => finish({ status: 'cancelled' }), finishNow: () => {} };
      this._activeSession = session;
      this._setListening(true, lang);
      let timer = null;
      const take = () => {
        if (done) return;
        if (!fake.queue.length) { timer = setTimeout(take, 10); return; }
        const item = fake.queue.shift();
        if (item === null || item === undefined) {
          timer = setTimeout(() => finish({ status: 'nothing' }), this.getConfig().silenceMs);
          return;
        }
        const text = typeof item === 'string' ? item : item.text;
        timer = setTimeout(async () => {
          if (done) return;
          done = true;
          if (this._activeSession === session) this._activeSession = null;
          this._setListening(false, null);
          const blob = new Blob([new Uint8Array([0])], { type: 'audio/webm' });
          blob.fakeText = text;
          if (item && typeof item === 'object') { blob.fakeConfidence = item.confidence; blob.fakeLanguage = item.language; }
          resolve(await this._sarvamTranscribe(blob, lang, serial));
        }, 10);
      };
      timer = setTimeout(take, 5);
    });
  }

  // ---------- Keep-alive mode ----------

  // Hand the next answer from the running session to this question, starting the
  // session only if none is running (or the language changed).
  async _kaListen({ serial, lang, digits, restarts = 0 }) {
    const locale = this.getLocale(lang);
    const rec = this._ensureRecognition();
    if (!rec) {
      this.mic.markUnavailable();
      return { status: 'unavailable' };
    }
    if (this._activeSession) this._kaResolve(this._activeSession, { status: 'cancelled' });
    if (this._recLifecycle === 'stopping') {
      await this._waitForIdle(800);
      if (serial !== this._listenSerial) return { status: 'cancelled' };
    }

    // A session in another language cannot be switched: end it and start a new one.
    if (this._recLifecycle !== 'idle' && this._kaLocale !== locale) {
      this._recLifecycle = 'stopping';
      try { rec.abort(); } catch (e) { /* ended */ }
      await this._waitForIdle(800);
      if (serial !== this._listenSerial) return { status: 'cancelled' };
    }

    return new Promise((resolve) => {
      const session = {
        resolve,
        lang,
        digits,
        keepAlive: true,
        continuous: true,
        offset: this._kaResultCount,   // ignore anything heard before this question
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
        restarts,
        startedAt: Date.now(),
      };
      this._activeSession = session;

      if (this._recLifecycle === 'listening') {
        this._kaAttach(session);
        return;
      }
      if (this._recLifecycle === 'starting') return;   // onstart will attach it

      this._kaLocale = locale;
      this._kaResultCount = 0;
      session.offset = 0;
      rec.lang = locale;
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = 1;
      this._recLifecycle = 'starting';
      try {
        this.recognitionStarts++;
        rec.start();
      } catch (err) {
        this._activeSession = null;
        this._recLifecycle = 'idle';
        this._kaLocale = null;
        if (err && err.name === 'NotAllowedError') {
          this.mic.markDenied();
          resolve({ status: 'blocked' });
        } else {
          resolve({ status: 'error' });
        }
      }
    });
  }

  // The session is running and a question is waiting: show "Listening" and start the silence timer.
  _kaAttach(s) {
    this._setListening(true, s.lang);
    this.mic.setActivity(MIC_STATES.LISTENING);
    const cfg = this.getConfig();
    clearTimeout(s.silenceTimer);
    s.silenceTimer = setTimeout(() => {
      if (this._activeSession !== s || s.heardSomething) return;
      this._kaResolve(s, { status: 'nothing' });
    }, cfg.silenceMs);
  }

  _kaResolve(s, result) {
    if (!s || s.stopped) return;
    s.stopped = true;
    clearTimeout(s.idleTimer);
    clearTimeout(s.silenceTimer);
    if (this._activeSession === s) this._activeSession = null;
    this._setListening(false, null);
    if (this.mic.isAvailable()) this.mic.setActivity(result.status === 'cancelled' ? MIC_STATES.STOPPED : MIC_STATES.PROCESSING);
    s.resolve(result);
  }

  _kaText(s) {
    return (s.finals.join(' ') + ' ' + s.interim).trim();
  }

  _kaFinish(s) {
    const text = this._kaText(s);
    const known = s.finalConf.filter((c) => typeof c === 'number' && c > 0);
    const confidence = known.length ? Math.min(...known) : null;
    if (text) this._kaResolve(s, { status: 'ok', text, alternatives: [text], confidence });
    else this._kaResolve(s, { status: 'nothing' });
  }

  _kaOnStart() {
    this._recLifecycle = 'listening';
    this.mic.markGranted();
    const s = this._activeSession;
    if (s) this._kaAttach(s);
  }

  _kaOnResult(event) {
    this._kaResultCount = event.results.length;
    const s = this._activeSession;
    // Nobody is waiting (for example while the app is speaking): ignore what was heard.
    if (!s || s.stopped) return;
    s.finals = [];
    s.finalConf = [];
    s.interim = '';
    for (let i = s.offset; i < event.results.length; i++) {
      const r = event.results[i];
      if (!r || !r[0]) continue;
      if (r.isFinal) {
        s.finals.push(r[0].transcript);
        s.finalConf.push(r[0].confidence);
      } else {
        s.interim += r[0].transcript;
      }
    }
    const text = this._kaText(s);
    if (!text) return;
    s.heardSomething = true;
    clearTimeout(s.silenceTimer);
    this.onLiveTranscript(text, s);
    if (s.digits && typeof window.parseSpokenNumber === 'function') {
      if (window.parseSpokenNumber(s.finals.join(' ')).digits.length >= s.digits) { this._kaFinish(s); return; }
    }
    const cfg = this.getConfig();
    clearTimeout(s.idleTimer);
    s.idleTimer = setTimeout(() => {
      if (this._activeSession === s) this._kaFinish(s);
    }, cfg.idleMs);
  }

  _kaOnError(event) {
    const e = event && event.error;
    const s = this._activeSession;
    if (e === 'not-allowed' || e === 'service-not-allowed') {
      this.mic.markDenied();
      if (s) s.problem = 'blocked';
    } else if (e === 'audio-capture') {
      this.mic.markUnavailable();
      if (s) s.problem = 'unavailable';
    } else if (e === 'network') {
      if (s) s.problem = 'network';
    }
    // no-speech / aborted: the session ends; the waiting question is answered in onend.
  }

  // The browser ended the session (silence for a long time, an error, or we aborted it).
  // The next question starts a new one; a waiting question gets what was heard so far.
  _kaOnEnd() {
    this._recLifecycle = 'idle';
    this._kaLocale = null;
    this._kaResultCount = 0;
    this._resolveEndWaiters();
    const s = this._activeSession;
    if (!s || s.stopped) return;
    if (s.problem === 'blocked' || s.problem === 'unavailable' || s.problem === 'network') {
      this._kaResolve(s, { status: s.problem });
      return;
    }
    if (this._kaText(s)) { this._kaFinish(s); return; }
    // Ended with nothing heard while a question waits: start again for it, but only
    // once or twice, so a browser that keeps ending the session cannot cause a loop
    // of permission prompts.
    if (s.restarts >= 2 || Date.now() - s.startedAt < 1000) {
      this._kaResolve(s, { status: 'nothing' });
      return;
    }
    this._activeSession = null;
    clearTimeout(s.silenceTimer);
    this._kaListen({ serial: this._listenSerial, lang: s.lang, digits: s.digits, restarts: s.restarts + 1 }).then(s.resolve);
  }

  _shutdownKeepAlive() {
    if (!this.keepAlive || !this._rec) return;
    if (this._activeSession) this._kaResolve(this._activeSession, { status: 'cancelled' });
    if (this._recLifecycle !== 'idle') {
      this._recLifecycle = 'stopping';
      try { this._rec.abort(); } catch (e) { /* ended */ }
    }
  }

  markIdle() {
    if (this.mic.isAvailable() && !this.listening && !this.speaking) {
      this.mic.setActivity(MIC_STATES.STOPPED);
    }
  }

  destroy() {
    this._releaseStream();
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

window.permissionIsRemembered = permissionIsRemembered;
window.voiceScore = voiceScore;
window.voiceGender = voiceGender;
window.isSmoothVoice = isSmoothVoice;
window.mergeLines = mergeLines;
window.MIC_STATES = MIC_STATES;
window.VOICE_LOCALES = VOICE_LOCALES;
window.MicPermissionManager = MicPermissionManager;
window.VoiceManager = VoiceManager;
