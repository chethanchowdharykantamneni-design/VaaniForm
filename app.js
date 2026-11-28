// VaaniForm — main application controller, explicit state machine, and screen coordination.
//
// Explicit states (APP_STATES):
//   Bill flow: WELCOME -> LANGUAGE -> HOME -> NAME -> CONSUMER_NUMBER -> MOBILE_NUMBER -> LOGIN -> REVIEW -> PAYMENT_SUCCESS -> SAVE_DETAILS
//   Paper flow: HOME -> DOCUMENT_UPLOAD -> DOCUMENT_ANALYSIS -> FORM_CONFIRMATION -> FIELD_COLLECTION -> PDF_PREVIEW -> DOWNLOAD
//   Utility: SAVED_DETAILS, HELP
//
// Voice interaction uses a single centralized MicPermissionManager and VoiceManager (voice.js).

const params = new URLSearchParams(location.search);
const CONFIG = {
  silenceMs: Number(params.get('silence')) || 6000,   // "I could not hear you" after this long
  idleMs: Number(params.get('idle')) || 2500,         // an answer is finished after this pause
  fingerprintMs: Number(params.get('fp')) || 900,     // the simulated fingerprint check
  minConfidence: 0.6,
  maxTries: 3,                                        // then show the keypad and text box
};

const APP_STATES = {
  WELCOME: 'WELCOME',
  LANGUAGE: 'LANGUAGE',
  HOME: 'HOME',
  NAME: 'NAME',
  CONSUMER_NUMBER: 'CONSUMER_NUMBER',
  MOBILE_NUMBER: 'MOBILE_NUMBER',
  LOGIN: 'LOGIN',
  REVIEW: 'REVIEW',
  PAYMENT_SUCCESS: 'PAYMENT_SUCCESS',
  SAVE_DETAILS: 'SAVE_DETAILS',
  DOCUMENT_UPLOAD: 'DOCUMENT_UPLOAD',
  DOCUMENT_ANALYSIS: 'DOCUMENT_ANALYSIS',
  FORM_CONFIRMATION: 'FORM_CONFIRMATION',
  FIELD_COLLECTION: 'FIELD_COLLECTION',
  PDF_PREVIEW: 'PDF_PREVIEW',
  DOWNLOAD: 'DOWNLOAD',
  SAVED_DETAILS: 'SAVED_DETAILS',
  HELP: 'HELP',
};

const freshBill = () => ({ name: '', nameHeard: '', consumer: '', mobile: '', login: null, paid: false });

const state = {
  appState: APP_STATES.WELCOME,
  lang: null,            // the language the person speaks (speech in and out)
  displayLang: null,     // the language text is shown in
  displayChosen: false,
  screen: 'welcome',
  kind: 'none',
  spec: { id: 'welcome' },
  view: { feedback: [], lines: [] },    // what the current question shows
  transcript: null,                     // { main, orig, live, translating }
  flash: null,                          // 'error' | 'success' for a moment
  progress: null,                       // { kind: 'step' | 'question', n, m }
  typeOpen: false,
  valueSpec: null,
  tries: 0,
  fallbackShown: false,
  micAvailable: true,
  micState: MIC_STATES.PERMISSION_NOT_REQUESTED,
  speaking: false,
  listening: false,
  listenLang: null,
  cycle: false,
  submitting: false,
  preview: '',
  typed: '',
  spellBuffer: '',
  bill: freshBill(),
  confirmedBill: freshBill(),
  fails: {},
  returnTo: null,
  history: [],
  paper: null,
};

const $ = (id) => document.getElementById(id);
const micEl = $('mic');
const micStatusEl = $('mic-status');
const inputEl = $('text-input');

// ---------- Explicit State Machine ----------

function canTransition(nextState) {
  switch (nextState) {
    case APP_STATES.CONSUMER_NUMBER:
      return Boolean(state.bill.name && state.bill.name.trim());
    case APP_STATES.MOBILE_NUMBER:
      return Boolean(state.bill.name) && validateConsumerNumber(state.bill.consumer);
    case APP_STATES.LOGIN:
    case APP_STATES.REVIEW:
      return Boolean(state.bill.name)
        && validateConsumerNumber(state.bill.consumer)
        && validateMobile(state.bill.mobile);
    case APP_STATES.PAYMENT_SUCCESS:
      return !state.bill.paid
        && Boolean(state.bill.name)
        && validateConsumerNumber(state.bill.consumer)
        && validateMobile(state.bill.mobile);
    case APP_STATES.SAVE_DETAILS:
      return Boolean(state.bill.paid);
    case APP_STATES.DOCUMENT_ANALYSIS:
      return Boolean(state.paper);
    case APP_STATES.FORM_CONFIRMATION:
    case APP_STATES.FIELD_COLLECTION:
    case APP_STATES.PDF_PREVIEW:
    case APP_STATES.DOWNLOAD:
      return Boolean(state.paper && validateFormDefinition(state.paper.form));
    default:
      return true;
  }
}

function transitionTo(nextState) {
  if (!canTransition(nextState)) return false;
  state.appState = nextState;
  return true;
}

// ---------- Two languages ----------

const SL = () => state.lang || 'en';
const DL = () => state.displayLang || state.lang || 'en';
const twoLanguages = () => Boolean(state.lang) && DL() !== SL();

function tl(key, lang) {
  const v = I18N[key];
  return v && v[lang] != null ? v[lang] : (v ? v.en : '');
}
const t = (key) => tl(key, state.lang ? DL() : 'en');

function inLang(v, lang) {
  if (typeof v === 'function') return v(lang);
  if (v && typeof v === 'object' && !Array.isArray(v)) return v[lang] != null ? v[lang] : v.en;
  return v;
}
function fl(key, vars, lang) {
  return tl(key, lang).replace(/\{(\w+)\}/g, (_, k) => (vars[k] == null ? '' : inLang(vars[k], lang)));
}

// A line: say is spoken aloud (speaking language); show is the text on screen
// (reading language); orig is the small text under it (speaking language).
const mk = (say, show = say, orig = say, lang) => ({ say, show, orig, lang });
const S = (key, vars = {}) => mk(fl(key, vars, SL()), fl(key, vars, DL()), fl(key, vars, SL()));
const E = (key, vars = {}) => ({ ...S(key, vars), tone: 'error' });   // a problem, shown in red
const SAY = (sayKey, showKey, vars = {}) => mk(fl(sayKey, vars, SL()), fl(showKey, vars, DL()), fl(showKey, vars, SL()));

function groupDigits(d) {
  d = String(d || '');
  if (d.length === 10) return d.slice(0, 5) + ' ' + d.slice(5);
  if (d.length === 12) return d.replace(/(\d{4})(\d{4})(\d{4})/, '$1 $2 $3');
  return d;
}
const digitWordsOf = (digits, lang) => String(digits).split('').map((d) => I18N.digitWords[lang][Number(d)]).join(' ');

const normalise = (s) => String(s).normalize('NFC').toLowerCase().replace(/़/g, '');
const wordsOf = (s) => normalise(s).split(/[\s.,!?;:।॥'"“”]+/).filter(Boolean);

function hasPhrase(words, phrase) {
  const pw = wordsOf(phrase);
  if (!pw.length) return false;
  if (pw.length === 1) return words.some((w) => w === pw[0] || (Array.from(pw[0]).length >= 3 && w.startsWith(pw[0])));
  const joined = ' ' + words.join(' ') + ' ';
  return joined.includes(' ' + pw.join(' ') + ' ');
}
const hasAny = (words, list) => list.some((p) => hasPhrase(words, p));

function matchYesNo(text) {
  const words = wordsOf(text);
  const has = (list) => list.some((w) => words.includes(normalise(w)));
  if (has(I18N.noWords)) return 'no';
  if (has(I18N.yesWords)) return 'yes';
  return null;
}

function matchCommand(text) {
  const words = wordsOf(text);
  if (!words.length || words.length > 4) return null;
  for (const [cmd, list] of Object.entries(I18N.commandWords)) {
    if (list.some((p) => hasPhrase(words, p) && (wordsOf(p).length > 1 || Array.from(wordsOf(p)[0]).length >= 3 || words.length === 1))) return cmd;
  }
  return null;
}

function matchOption(alternatives, options) {
  for (const alt of alternatives) {
    const words = wordsOf(alt);
    const found = options.find((o) => o.words && hasAny(words, o.words));
    if (found) return found;
  }
  return null;
}

function matchLanguage(text) {
  const tx = normalise(text);
  for (const lang of I18N.order) {
    if (I18N.languageWords[lang].some((w) => tx.includes(normalise(w)))) return lang;
  }
  return null;
}

const isLowConfidence = (c) => typeof c === 'number' && c > 0 && c < CONFIG.minConfidence;

const NAME_PREFIXES = ['my name is', 'my name', 'name is', 'i am', "i'm", 'this is', 'mera naam', 'मेरा नाम', 'नाम', 'मैं', 'నా పేరు', 'పేరు', 'నేను'];
const NAME_SUFFIXES = ['है जी', 'है', 'हूँ', 'हूं', 'hai', 'hoon', 'అండి', 'ని'];
function stripNamePhrases(text) {
  let words = String(text || '').replace(/[.,!?।]+/g, ' ').trim().split(/\s+/).filter(Boolean);
  const same = (a, b) => normaliseWord(a || '') === normaliseWord(b);
  for (const p of NAME_PREFIXES) {
    const pw = p.split(' ');
    if (words.length >= pw.length && pw.every((w, i) => same(words[i], w))) { words = words.slice(pw.length); break; }
  }
  for (const s of NAME_SUFFIXES) {
    const sw = s.split(' ');
    const start = words.length - sw.length;
    if (start >= 0 && sw.every((w, i) => same(words[start + i], w))) { words = words.slice(0, start); break; }
  }
  return words.join(' ');
}

const titleCase = (s) => String(s).toLowerCase().replace(/(^|\s)([a-z])/g, (m, sp, c) => sp + c.toUpperCase());

// ---------- Saved details ----------

function savedValue(key) {
  const s = getSavedDetails()[key];
  return s ? s.value : '';
}
const savedPhraseFor = (key, lang) => {
  const s = getSavedDetails()[key];
  return (s && s.label) || I18N.savedPhrase[key][lang];
};

// "my name", "मेरा नाम", or the person's own label for it.
function isSavedRequest(text, key) {
  const saved = getSavedDetails()[key];
  if (!saved) return false;
  const words = wordsOf(text);
  const extra = ['use', 'saved', 'the', 'इस्तेमाल', 'करो', 'करें', 'वाला', 'వాడు', 'వాడండి', 'దాచిన'];
  const phrases = [...Object.values(I18N.savedPhrase[key]), saved.label].filter(Boolean);
  return phrases.some((phrase) => {
    if (!hasPhrase(words, phrase)) return false;
    const rest = words.filter((w) => !wordsOf(phrase).includes(w) && !extra.includes(w) && !PARSER_LOOKUP.fillers.has(w));
    return rest.length === 0;
  });
}

function savedHintLine(key) {
  if (!savedValue(key)) return [];
  return [S('savedHint', { phrase: (lang) => savedPhraseFor(key, lang) })];
}

// ---------- What the screen shows ----------

function showNotice(text, { showRetry = false } = {}) {
  const wrap = $('notice-wrap');
  const el = $('notice');
  const retryBtn = $('btn-mic-retry');
  el.textContent = text || '';
  wrap.hidden = !text;
  retryBtn.hidden = !(text && showRetry);
  if (!retryBtn.hidden) {
    retryBtn.textContent = state.lang ? t('micTryAgain') : tl('micTryAgain', 'en');
  }
}

let flashTimer = null;
function flash(kind) {
  state.flash = kind;
  clearTimeout(flashTimer);
  flashTimer = setTimeout(() => { state.flash = null; updateMicStatus(); }, kind === 'success' ? 900 : 2200);
  updateMicStatus();
}

function showVoiceCaption(text, lang) {
  const el = $('voice-caption');
  if (!text) {
    el.hidden = true;
    $('vc-text').textContent = '';
    return;
  }
  const displayLang = state.lang ? DL() : (lang || 'en');
  $('vc-label').textContent = tl('voiceCaptionLabel', displayLang);
  $('vc-text').textContent = text;
  $('vc-text').lang = lang || displayLang;
  el.hidden = false;
}

// What the person said: shown in the transcript card.
function maskedText(text) {
  if (!/[0-9०-९౦-౯]/.test(text)) return text;   // "yes", "skip": nothing to hide
  const v = parseLettersAndDigits(text) || String(text).replace(/\s+/g, '');
  return maskValue(v);
}

function setTranscript(text, { sensitive = false } = {}) {
  state.transcript = { main: sensitive ? maskedText(text) : text, orig: '', translating: false };
  renderTranscript();
}

function setTranscriptTranslation(translated) {
  const tr = state.transcript;
  if (!tr) return;
  tr.translating = false;
  if (translated && translated.trim() !== tr.main.trim()) {
    tr.orig = '🎤 ' + tr.main;
    tr.main = translated;
  }
  renderTranscript();
}

let toldNoTranslation = false;
function translateAnswer(text) {
  if (!twoLanguages()) return;
  if (!aiEnabled()) {
    if (!toldNoTranslation) { toldNoTranslation = true; showNotice(t('translationNeedsKey')); }
    return;
  }
  const tr = state.transcript;
  tr.translating = true;
  renderTranscript();
  aiTranslate(text, SL(), DL())
    .then((out) => { if (state.transcript === tr) setTranscriptTranslation(out); })
    .catch(() => { tr.translating = false; renderTranscript(); });
}

// ---------- Centralized Voice & Microphone Management ----------

let afterSpeaking = null;
const voicePrefs = getVoicePrefs();
if (params.get('voice') === 'on') voicePrefs.on = true;
if (params.get('voice') === 'off') voicePrefs.on = false;
function saveVoicePrefs() {
  const { on, rate, pitch, volume, voices, style, engine, speaker, stt } = voicePrefs;
  setVoicePrefs({ on, rate, pitch, volume, voices, style, engine, speaker, stt });
}

const micManager = new MicPermissionManager();
const voiceManager = new VoiceManager({
  micManager,
  getPrefs: () => voicePrefs,
  getConfig: () => CONFIG,
  onListeningChange: (on, lang) => {
    state.listening = on;
    state.listenLang = on ? lang : null;
    micEl.setAttribute('aria-pressed', String(on));
    if (!on && state.transcript && state.transcript.live) {
      state.transcript = null;
      renderTranscript();
    }
    updateMicStatus();
  },
  onSpeakingChange: (on) => {
    state.speaking = on;
    if (!on && afterSpeaking) {
      const next = afterSpeaking;
      afterSpeaking = null;
      next();
    }
    updateMicStatus();
  },
  onCaption: (text, lang) => showVoiceCaption(text, lang),
  onLiveTranscript: (text, session) => {
    if (!(state.spec && state.spec.sensitive)) {
      state.transcript = { main: text, orig: '', live: true };
      renderTranscript();
    }
    if (session.digits) {
      state.preview = parseSpokenNumber(text).digits;
    }
  },
  onVisibilityPause: () => {
    afterSpeaking = null;
    state.cycle = false;
    updateMicStatus();
  },
  onSttProcessing: (on) => {
    state.sttBusy = on;
    updateMicStatus();
  },
  onSttError: (err) => {
    const key = err && (err.status === 401 || err.status === 403) ? 'sttBadKey'
      : err && err.status === 402 ? 'sarvamNoCredits' : 'sttFailed';
    ttsNoticeKey = key;
    showNotice(t(key));
  },
  onTtsError: (err) => {
    if (toldTtsError) return;
    toldTtsError = true;
    const key = err && (err.status === 401 || err.status === 403) ? 'sarvamBadKey'
      : err && err.status === 402 ? 'sarvamNoCredits' : 'sarvamFailed';
    ttsNoticeKey = key;
    showNotice(t(key));
  },
});
let toldTtsError = false;
let ttsNoticeKey = '';   // a natural-voice problem stays on screen until the settings change

const voicesFor = (code) => voiceManager.voicesFor(code);
// Lines without a language are in the speaking language (not English).
const speak = (lines, opts) => voiceManager.speak((lines || []).map((l) => (l && !l.lang ? { ...l, lang: SL() } : l)), opts);
const stopSpeaking = () => voiceManager.stopSpeaking();

micManager.subscribe((micSt, permSt) => {
  state.micState = micSt;
  const available = micManager.isAvailable();
  const changed = state.micAvailable !== available;
  state.micAvailable = available;
  if (!available) {
    micEl.disabled = true;
    showMicUnavailableNotice();
    if (changed) render();
  } else {
    micEl.disabled = false;
    if (changed && permSt === MIC_STATES.PERMISSION_GRANTED) {
      showNotice('');
      render();
    }
  }
  updateMicStatus();
});

function showMicUnavailableNotice() {
  let key = 'micUnavailable';
  let showRetry = false;
  if (micManager.insecureOrigin) {
    key = 'micInsecure';
  } else if (micManager.isDenied()) {
    key = 'micDenied';
    showRetry = true;
  }
  showNotice(state.lang ? t(key) : allLanguages(key), { showRetry });
}

function micState() {
  if (micManager.isDenied()) return MIC_STATES.PERMISSION_DENIED;
  if (!state.micAvailable) return MIC_STATES.UNAVAILABLE;
  if (state.listening) return 'listening';
  if (state.kind === 'busy' || state.sttBusy) return 'processing';
  if (state.speaking) return 'speaking';
  if (state.flash) return state.flash;
  return 'idle';
}

function updateMicStatus(text) {
  const st = micState();
  micEl.dataset.state = st;
  micEl.querySelector('.mic-state-icon').textContent = st === 'success' ? '✓' : '';
  micStatusEl.className = 'mic-status ' + st;
  if (text) { micStatusEl.textContent = text; return; }
  const lg = state.lang ? DL() : 'en';
  const say = (key) => tl(key, lg);
  let label;
  if (!state.micAvailable) label = say('micOff');
  else if (st === 'listening') label = say('listening') + (state.lang ? '' : ' ' + I18N.nativeName[state.listenLang]);
  else if (st === 'processing') label = say('processing');
  else if (st === 'speaking') label = say('speakingNow');
  else if (st === 'error') label = say('speakAgain');
  else if (st === 'success') label = say('answerGot');
  else if (afterSpeaking || state.cycle) label = say('wait');
  else label = say('tapToSpeak');
  micStatusEl.textContent = label;
  micEl.setAttribute('aria-label', label);
}

function micUnavailable() {
  state.micAvailable = false;
  stopListening();
  micEl.disabled = true;
  showMicUnavailableNotice();
  render();
}

let langCycleRun = 0;

function stopListening() {
  langCycleRun++;
  state.cycle = false;
  afterSpeaking = null;
  voiceManager.stopListening();
}

// ---------- Steps ----------

let flowRun = 0;

function checkpoint(key, fn) {
  if (state.returnTo) return;
  const i = state.history.findIndex((h) => h.key === key);
  if (i >= 0) state.history.length = i;
  state.history.push({ key, fn });
  state.atCheckpoint = flowRun + 1;
}

function restoreUnconfirmedBillField() {
  const field = state.spec && state.spec.field;
  if (field && (field === 'name' || field === 'consumer' || field === 'mobile')) {
    state.bill[field] = state.confirmedBill[field];
    if (field === 'name') state.bill.nameHeard = state.confirmedBill.nameHeard;
  }
}

function goBack() {
  if (state.returnTo) {
    restoreUnconfirmedBillField();
    const r = state.returnTo;
    state.returnTo = null;
    r();
    return;
  }
  const top = state.history[state.history.length - 1];
  if (top && state.spec !== state.checkpointSpec) {
    restoreUnconfirmedBillField();
    top.fn();
    return;
  }
  if (state.history.length <= 1) { present(state.kind, state.spec, { before: [S('firstQuestion')] }); return; }
  state.history.pop();
  state.history[state.history.length - 1].fn();
}

async function present(kind, spec, { before = [], instead = null } = {}) {
  langCycleRun++;
  state.cycle = false;
  afterSpeaking = null;
  const stopPromise = voiceManager.stopListening();

  const run = ++flowRun;
  const prev = state.spec;
  if (spec !== prev) { state.tries = 0; state.transcript = null; state.typeOpen = false; }
  if (!prev || !spec.field || spec.field !== prev.field || kind === 'spell') state.fallbackShown = false;
  state.kind = kind;
  state.spec = spec;
  state.screen = spec.screen || 'stage';
  if (state.atCheckpoint === run) state.checkpointSpec = spec;
  if (kind === 'value') state.valueSpec = spec;
  state.preview = '';
  state.typed = '';
  const lines = instead || (spec.ask ? spec.ask() : []);
  state.view = { feedback: before, lines };
  if (state.micAvailable) showNotice(ttsNoticeKey ? t(ttsNoticeKey) : '');
  render();
  await stopPromise;
  if (run !== flowRun) return;
  const outcome = await speak([...before, ...lines]);
  if (run !== flowRun) return;
  if (kind === 'info') { if (outcome !== 'cancelled') spec.then(); return; }
  if (outcome === 'cancelled') return;
  listenNow();
}

function retryValue(messageLine) {
  present('value', state.valueSpec, { before: [messageLine] });
}

async function listenNow() {
  const spec = state.spec;
  const kind = state.kind;
  if (!spec || ['info', 'busy', 'language', 'none'].includes(kind)) return;
  if (!state.micAvailable || !micManager.isAvailable()) { render(); return; }
  if (state.speaking) { afterSpeaking = listenNow; updateMicStatus(); return; }
  const run = flowRun;
  const lang = kind === 'spell' && spec.mode !== 'digits' ? 'en' : SL();
  const res = await voiceManager.listen({
    lang,
    digits: kind === 'value' && spec.digits ? spec.digits : 0,
    free: kind === 'ai',
    private: Boolean(spec.sensitive),   // Aadhaar, PAN, account numbers: heard by the device only
  });
  if (run !== flowRun) return;
  if (res.status === 'nothing' || res.status === 'error') { failedTry(); return; }
  if (res.status === 'blocked' || res.status === 'unavailable') { micUnavailable(); return; }
  if (res.status === 'network') {
    showNotice(t('needsInternet'));
    state.fallbackShown = true;
    voiceManager.markIdle();
    render();
    return;
  }
  if (res.status !== 'ok') return;
  onUserInput(res.text, res.alternatives, res.confidence);
}

async function failedTry() {
  state.tries++;
  const run = flowRun;
  flash('error');
  if (state.tries >= CONFIG.maxTries) {
    state.fallbackShown = true;
    voiceManager.markIdle();
    state.view = { ...state.view, feedback: [E('couldNotHear'), S('useKeypad')] };
    render();
    if (!$('fallback-keypad').hidden) $('key-done').focus(); else if (!$('type-area').hidden) inputEl.focus();
    await speak(state.view.feedback);
    return;
  }
  state.view = { ...state.view, feedback: [E('couldNotHear')] };
  renderQuestion();
  const outcome = await speak([E('couldNotHear')]);
  if (run !== flowRun || outcome === 'cancelled') return;
  listenNow();
}

function onUserInput(text, alternatives, confidence, { typed = false } = {}) {
  const spec = state.spec;
  const kind = state.kind;
  if (kind === 'language') {
    const lang = matchLanguage(text);
    if (lang) chooseLanguage(lang); else showNotice(allLanguages('notUnderstood'));
    return;
  }
  if (!spec || ['info', 'busy', 'none'].includes(kind)) return;
  const sensitive = Boolean(spec.sensitive);
  setTranscript(text, { sensitive });
  if (kind === 'ai') {
    if (matchCommand(text) === 'repeat') { present('ai', spec); return; }
    aiFormStep(text, { confidence });
    return;
  }
  if (!sensitive) translateAnswer(text);
  if (typed && kind === 'spell') { state.spellBuffer = ''; spec.onDone(text.trim()); return; }
  if (typed && kind === 'value') {
    const cmd = matchCommand(text);
    if (cmd) { runCommand(cmd); return; }
    spec.onValue(text, { low: false });
    return;
  }
  handleHeard(text, alternatives, confidence);
}

function checkHeard(value, accept) {
  const back = { kind: state.kind, spec: state.spec };
  present('confirm', {
    screen: back.spec.screen,
    field: back.spec.field,
    trusted: true,
    ask: () => [mk(fl('didYouSay', { value }, SL()), fl('didYouSay', { value }, DL()))],
    onYes: accept,
    onNo: () => present(back.kind, back.spec),
    help: 'helpConfirm',
  });
}

function handleHeard(text, alternatives, confidence) {
  const spec = state.spec;
  const kind = state.kind;
  const low = isLowConfidence(confidence) && !spec.trusted;

  if (kind === 'confirm') {
    const answer = alternatives.map(matchYesNo).find(Boolean);
    if (answer) {
      if (low) { checkHeard(tl(answer, SL()), () => (answer === 'yes' ? spec.onYes() : spec.onNo())); return; }
      answerConfirm(answer, spec);
      return;
    }
    const cmd = matchCommand(text);
    if (cmd) { runCommand(cmd); return; }
    present('confirm', spec, { before: [E('sayYesNo')] });
    return;
  }

  if (kind === 'choice') {
    const pick = matchOption(alternatives, spec.options);
    if (pick) {
      if (pick.action) { pick.action(); listenNow(); return; }
      if (low) { checkHeard(pick.label, () => spec.onPick(pick.id)); return; }
      if (!spec._answered) { spec._answered = true; spec.onPick(pick.id); }
      return;
    }
    const cmd = matchCommand(text);
    if (cmd) { runCommand(cmd); return; }
    if (spec.onYesNo) {
      const yn = alternatives.map(matchYesNo).find(Boolean);
      if (yn) { spec.onYesNo(yn); return; }
    }
    if (spec.onUnmatched) { spec.onUnmatched(text); return; }
    const line = spec.notUnderstood ? spec.notUnderstood()
      : E('choiceNotUnderstood', { options: spec.options.filter((o) => o.words).map((o) => o.label).join(', ') });
    present('choice', spec, { before: [line] });
    return;
  }

  if (kind === 'spell') { handleSpell(text); return; }

  if (kind === 'tap') {
    const cmd = matchCommand(text);
    if (cmd) { runCommand(cmd); return; }
    present('tap', spec, { before: [E('pleaseTapConfirm')] });
    return;
  }

  if (kind === 'value') {
    const cmd = matchCommand(text);
    if (cmd) { runCommand(cmd); return; }
    spec.onValue(text, { low });
  }
}

function answerConfirm(answer, spec = state.spec) {
  if (state.kind !== 'confirm' || state.spec !== spec || spec._answered) return;
  spec._answered = true;
  if (answer === 'yes') { flash('success'); spec.onYes(); } else spec.onNo();
}

function runCommand(cmd) {
  const spec = state.spec;
  const kind = state.kind;
  if (!spec || ['language', 'busy', 'none'].includes(kind)) return;
  if (kind === 'ai') {
    if (cmd === 'repeat') present('ai', spec);
    else aiFormStep({ back: 'go back', skip: 'skip', help: 'help', change: 'change it', spell: 'help' }[cmd]);
    return;
  }
  switch (cmd) {
    case 'repeat':
      present(kind, spec);
      break;
    case 'help': {
      const lines = [spec.helpLine ? spec.helpLine() : S(spec.help || 'helpGeneric')];
      if (spec.help || spec.helpLine) lines.push(S('helpGeneric'));
      present(kind, spec, { before: lines });
      break;
    }
    case 'back':
      if (spec.onBack) spec.onBack();
      else goBack();
      break;
    case 'skip':
      if (spec.onSkip) spec.onSkip();
      else present(kind, spec, { before: [S(spec.required ? 'cannotSkip' : 'helpGeneric')] });
      break;
    case 'change':
      if (kind === 'confirm') spec.onNo();
      else present(kind, spec);
      break;
    case 'spell':
      if (spec.spell) startSpell(spec.spell);
      else present(kind, spec, { before: [S('helpGeneric')] });
      break;
    default:
      break;
  }
}

// ---------- Spell mode ----------

function startSpell(spell) {
  state.spellBuffer = '';
  present('spell', {
    ...spell,
    screen: 'stage',
    qLabel: state.spec && state.spec.qLabel,
    ask: () => [S(spell.mode === 'digits' ? 'spellStartDigits' : 'spellStartLetters')],
    help: spell.mode === 'digits' ? 'spellStartDigits' : 'spellStartLetters',
  });
}

const DONE_WORDS = [...I18N.doneWords, 'ho gaya', 'hogaya', 'bas', 'khatam', 'aipoyindi', 'ayipoyindi'];
const DELETE_WORDS = [...I18N.deleteWords, 'mitao', 'hatao', 'teeseyi', 'tolaginchu'];
const spellShown = () => (state.spec && state.spec.sensitive ? 'X'.repeat(state.spellBuffer.length) : state.spellBuffer.replace(/ /g, '␣'));

function echoSpell(line) {
  present('spell', state.spec, { before: [line] });
}

function handleSpell(text) {
  const spec = state.spec;
  const words = wordsOf(text);
  if (hasAny(words, DONE_WORDS)) { finishSpell(); return; }
  if (hasAny(words, DELETE_WORDS)) {
    state.spellBuffer = state.spellBuffer.slice(0, -1);
    echoSpell(S('spellDeleted'));
    return;
  }
  const cmd = matchCommand(text);
  if (cmd && cmd !== 'spell') { runCommand(cmd); return; }
  const item = parseSpellItem(text, spec.mode);
  if (!item) { echoSpell(E('spellNotUnderstood')); return; }
  addSpellItem(item);
}

function addSpellItem(item) {
  const spec = state.spec;
  state.spellBuffer += item;
  if (spec.maxLen && state.spellBuffer.length >= spec.maxLen) { finishSpell(); return; }
  if (item === ' ') echoSpell(S('spellSpace'));
  else if (/\d/.test(item)) echoSpell({ ...mk(I18N.digitWords[SL()][Number(item)], spec.sensitive ? 'X' : item, spec.sensitive ? 'X' : item), private: Boolean(spec.sensitive) });
  else echoSpell(mk(item, item, item));
}

function finishSpell() {
  const spec = state.spec;
  const value = state.spellBuffer.trim();
  if (!value) { echoSpell(E('spellEmpty')); return; }
  state.spellBuffer = '';
  spec.onDone(value);
}

function offerSpell(spell, otherwise) {
  present('confirm', {
    field: spell.field,
    qLabel: state.spec && state.spec.qLabel,
    ask: () => [S('spellOffer')],
    onYes: () => startSpell(spell),
    onNo: otherwise,
    help: 'helpConfirm',
  });
}

function rejected(field) {
  state.fails[field] = (state.fails[field] || 0) + 1;
  return state.fails[field];
}

// ---------- 1–2. Welcome and language ----------

async function showLanguage({ listen = true } = {}) {
  await voiceManager.stopListening();
  transitionTo(APP_STATES.LANGUAGE);
  state.screen = 'language';
  state.kind = 'language';
  state.spec = { id: 'language' };
  state.progress = null;
  render();

  // Request microphone permission ONCE when the user first starts the voice experience.
  const perm = await micManager.ensurePermission();
  if (perm === MIC_STATES.PERMISSION_DENIED || perm === MIC_STATES.UNAVAILABLE) {
    micUnavailable();
  }

  const lines = I18N.order.map((lang) => mk(I18N.askLanguage[lang], '', '', lang));
  speak(lines).then((o) => {
    if (o === 'ok' && listen && state.kind === 'language' && micManager.isAvailable()) {
      listenForLanguage();
    }
  });
}

async function listenForLanguage() {
  if (!state.micAvailable || !micManager.isAvailable()) return;
  if (state.speaking) { afterSpeaking = listenForLanguage; updateMicStatus(); return; }
  const run = ++langCycleRun;
  state.cycle = true;
  showNotice('');
  for (let i = 0; i < I18N.order.length; i++) {
    const lang = I18N.order[i];
    if (i > 0) {
      flash('error');
      const outcome = await speak([mk(I18N.sayAgain[lang], '', '', lang)]);
      if (run !== langCycleRun || outcome !== 'ok') return;
    }
    const res = await voiceManager.listen({ lang, alternatives: 5 });
    if (run !== langCycleRun) return;
    if (res.status === 'ok') {
      const match = res.alternatives.map(matchLanguage).find(Boolean);
      if (match) { state.cycle = false; chooseLanguage(match); return; }
    } else if (res.status === 'blocked' || res.status === 'unavailable') {
      state.cycle = false; micUnavailable(); return;
    } else if (res.status === 'network') {
      state.cycle = false; showNotice(allLanguages('needsInternet')); updateMicStatus(); return;
    } else if (res.status === 'cancelled') {
      state.cycle = false; updateMicStatus(); return;
    }
  }
  state.cycle = false;
  updateMicStatus();
  showNotice(allLanguages('notUnderstood'));
}

function chooseLanguage(lang) {
  stopListening();
  stopSpeaking();
  state.lang = lang;
  if (!state.displayChosen) state.displayLang = lang;
  document.documentElement.lang = DL();
  if (state.micAvailable) showNotice(''); else showMicUnavailableNotice();
  state.history = [];
  flash('success');
  greet([mk(I18N.languageSelected[lang], '', '')]);
}

// ---------- 3. Home ----------

// Opened as a file (file://): the browser forgets the microphone "Allow" every time.
// Say so once, with the fix.
let toldFileOrigin = false;
function fileOriginTip() {
  if (location.protocol !== 'file:' || toldFileOrigin) return [];
  toldFileOrigin = true;
  return [S('fileOriginTip')];
}

function greet(before = []) {
  before = [...fileOriginTip(), ...before];
  transitionTo(APP_STATES.HOME);
  state.history = [];
  checkpoint('task', greet);
  state.progress = null;
  state.flow = null;
  state.submitting = false;
  present('choice', {
    id: 'greet',
    screen: 'home',
    ask: () => [S('homeHeading')],
    options: [
      { id: 'bill', label: t('homeBillTitle'), words: I18N.taskWords.bill },
      { id: 'paper', label: t('homeFormTitle'), words: I18N.taskWords.paper },
    ],
    helpLine: () => S('taskNotUnderstood'),
    onPick: (id) => (id === 'bill' ? openBill() : askPaper()),
    onUnmatched: intentFromAi,
  }, { before });
}

async function intentFromAi(text) {
  const spec = state.spec;
  if (!aiEnabled()) { present('choice', spec, { before: [E('taskNotUnderstood')] }); return; }
  stopListening();
  const run = ++flowRun;
  state.kind = 'busy';
  updateMicStatus();
  try {
    const r = await aiIntent(text, SL(), DL());
    if (run !== flowRun) return;
    if (r.intent === 'bill') openBill();
    else if (r.intent === 'form') askPaper();
    else present('choice', spec, { before: [mk(r.reply_spoken, r.reply_display, r.reply_spoken)] });
  } catch (e) {
    if (run === flowRun) present('choice', spec, { before: [E('taskNotUnderstood')] });
  }
}

function showStatic(screen) {
  stopListening();
  stopSpeaking();
  transitionTo(screen === 'saved' ? APP_STATES.SAVED_DETAILS : APP_STATES.HELP);
  state.screen = screen;
  state.kind = 'none';
  state.spec = { id: screen };
  state.progress = null;
  render();
}

// ---------- Bill: name, consumer number, mobile number ----------

const billStep = (n) => { state.flow = 'bill'; state.progress = { kind: 'step', n, m: 7 }; };

function openBill() {
  state.bill = freshBill();
  state.confirmedBill = freshBill();
  state.fails = {};
  state.submitting = false;
  askName([S('formOpened')]);
}

// The answer card: label and the recognised answer, then "Yes, that's correct" / "No, change it".
function confirmText({ field, label, spoken, shown, low, before = [], onYes, onNo, isPrivate = false }) {
  const q = (lang) => (low ? fl('didYouSay', { value: shown }, lang) : tl('isRight', lang));
  const line = { ...mk(low ? fl('didYouSay', { value: spoken }, SL()) : spoken + '. ' + tl('isRight', SL()), q(DL()), q(SL())), private: isPrivate };
  present('confirm', {
    field, qLabel: label, answer: { label, value: shown }, yesLabel: 'yesCorrect', noLabel: 'noChange',
    ask: () => [line], onYes, onNo, help: 'helpConfirm',
  }, { before });
}

// Read a number back one digit at a time (aloud), then ask "Is this right?".
function confirmDigits({ field, label, digits, low, before = [], onYes, onNo, shown, isPrivate = false }) {
  const display = shown || groupDigits(digits);
  const question = (lang) => (low ? fl('didYouSay', { value: display }, lang) : tl('isRight', lang));
  present('confirm', {
    field, qLabel: label, answer: { label, value: display, digits: true }, yesLabel: 'yesCorrect', noLabel: 'noChange',
    ask: () => [
      // One flowing sentence, digits separated by commas: "I heard: nine, eight, seven…"
      // Aadhaar, PAN and account numbers: private, so never sent to a cloud voice.
      { ...mk(tl('iHeard', SL()) + ' ' + digits.split('').map((d) => I18N.digitWords[SL()][Number(d)]).join(', ') + '.', '', ''), private: isPrivate },
      mk(question(SL()), question(DL()), question(SL())),
    ],
    onYes,
    onNo,
    help: 'helpConfirm',
  }, { before });
}

function afterBillField(field) {
  if (state.returnTo) { const r = state.returnTo; state.returnTo = null; r(); return; }
  if (field === 'name') askConsumer();
  else if (field === 'consumer') askMobile();
  else askLogin();
}

const nameSpell = () => ({ mode: 'letters', field: 'name', onDone: (v) => acceptName(titleCase(v), titleCase(v), false) });

function askName(before = []) {
  transitionTo(APP_STATES.NAME);
  checkpoint('name', askName);
  billStep(1);
  present('value', {
    field: 'name',
    qLabel: I18N.fieldName,
    required: true,
    ask: () => [S('askName'), ...savedHintLine('name')],
    help: 'helpName',
    spell: nameSpell(),
    onValue: (text, { low }) => {
      if (isSavedRequest(text, 'name')) {
        const v = savedValue('name');
        acceptName(v, v, false, [S('usingSaved', { label: I18N.fieldName })]);
        return;
      }
      const name = stripNamePhrases(text);
      if (!name) { retryValue(E('emptyAnswer')); return; }
      acceptName(name, toEnglishLetters(name), low);
    },
  }, { before });
}

function acceptName(heard, english, low, before = []) {
  state.bill.nameHeard = heard;
  state.bill.name = english;
  confirmText({
    field: 'name', label: I18N.fieldName, spoken: heard, shown: english, low, before,
    onYes: () => {
      state.confirmedBill.name = english;
      state.confirmedBill.nameHeard = heard;
      afterBillField('name');
    },
    onNo: () => {
      state.bill.name = state.confirmedBill.name;
      state.bill.nameHeard = state.confirmedBill.nameHeard;
      if (rejected('name') >= 2) offerSpell(nameSpell(), () => askName([S('okay')]));
      else askName([S('okay')]);
    },
  });
}

function askConsumer(before = []) {
  if (!transitionTo(APP_STATES.CONSUMER_NUMBER)) { askName(); return; }
  checkpoint('consumer', askConsumer);
  billStep(2);
  present('value', numberSpec('consumer'), { before });
}
function askMobile(before = []) {
  if (!transitionTo(APP_STATES.MOBILE_NUMBER)) { askConsumer(); return; }
  checkpoint('mobile', askMobile);
  billStep(3);
  present('value', numberSpec('mobile'), { before });
}
const askBillNumber = (field) => (field === 'consumer' ? askConsumer : askMobile);
const numberLabelKey = (field) => (field === 'consumer' ? 'fieldConsumer' : 'fieldMobile');
const numberLabel = (field) => (lang) => {
  const label = tl(numberLabelKey(field), lang);
  return lang === 'en' ? label.toLowerCase() : label;
};
const numberSpell = (field) => ({ mode: 'digits', maxLen: 10, field, onDone: (d) => takeNumber(field, d, false) });

function numberSpec(field) {
  return {
    field,
    qLabel: I18N[numberLabelKey(field)],
    digits: 10,
    required: true,
    help: 'helpNumber',
    ask: () => [S(field === 'consumer' ? 'askConsumer' : 'askMobile'), ...savedHintLine(field)],
    spell: numberSpell(field),
    onValue: (text, { low }) => {
      const { digits } = parseSpokenNumber(text);
      if (!digits && isSavedRequest(text, field)) {
        takeNumber(field, savedValue(field), false, [S('usingSaved', { label: I18N[numberLabelKey(field)] })]);
        return;
      }
      if (!digits) { retryValue(E('noDigits')); return; }
      takeNumber(field, digits, low);
    },
  };
}

function takeNumber(field, digits, low, before = []) {
  const valid = field === 'consumer' ? validateConsumerNumber(digits) : String(digits).length === 10;
  if (!valid) {
    if (state.kind === 'spell') state.valueSpec = numberSpec(field);
    retryValue(E('lengthWrong', { n: String(digits).length, m: 10, label: numberLabel(field) }));
    return;
  }
  if (field === 'mobile' && !validateMobile(digits)) { retryValue(E('mobileStart')); return; }
  state.bill[field] = digits;
  confirmDigits({
    field, label: I18N[numberLabelKey(field)], digits, low, before,
    onYes: () => {
      state.confirmedBill[field] = digits;
      afterBillField(field);
    },
    onNo: () => {
      if (rejected(field) >= 2) {
        offerSpell(numberSpell(field), () => askWhichPart(field));
      } else {
        askWhichPart(field);
      }
    },
  });
}

function askWhichPart(field) {
  const d = state.bill[field];
  present('choice', {
    field,
    qLabel: I18N[numberLabelKey(field)],
    ask: () => [S('whichPart')],
    help: 'helpChoice',
    options: [
      { id: 'first', label: t('partFirst'), sub: d.slice(0, 5), words: I18N.partWords.first },
      { id: 'last', label: t('partLast'), sub: d.slice(5), words: I18N.partWords.last },
      { id: 'all', label: t('partAll'), sub: groupDigits(d), words: I18N.partWords.all },
    ],
    onPick: (id) => {
      if (id === 'all') {
        state.bill[field] = state.confirmedBill[field];
        askBillNumber(field)([S('okay')]);
        return;
      }
      askPart(field, id);
    },
  });
}

function askPart(field, part) {
  const old = state.bill[field];
  const take = (digits, low) => {
    if (digits.length !== 5) { retryValue(E('lengthWrong', { n: digits.length, m: 5, label: I18N.partLabel })); return; }
    takeNumber(field, part === 'first' ? digits + old.slice(5) : old.slice(0, 5) + digits, low);
  };
  present('value', {
    field,
    qLabel: I18N[numberLabelKey(field)],
    digits: 5,
    help: 'helpNumber',
    ask: () => [S(part === 'first' ? 'askPartFirst' : 'askPartLast')],
    spell: { mode: 'digits', maxLen: 5, field, onDone: (d) => take(d, false) },
    onValue: (text, { low }) => {
      const { digits } = parseSpokenNumber(text);
      if (!digits) { retryValue(E('noDigits')); return; }
      take(digits, low);
    },
  });
}

// ---------- 6. Login ----------

const loginLabel = (key, lang = DL()) => (I18N.loginLabels[key] ? I18N.loginLabels[key][lang] : key);
const LOGIN_ICONS = { home: '🏠', college: '🎓' };

function askLogin(before = []) {
  if (!transitionTo(APP_STATES.LOGIN)) { askMobile(); return; }
  const logins = getLogins();
  if (!logins.length) { askReview(before); return; }
  checkpoint('login', askLogin);
  billStep(4);
  const labels = (lang) => logins.map((l) => loginLabel(l.key, lang)).join(', ');
  const spec = {
    screen: 'login',
    field: 'login',
    ask: () => [mk(fl('askLogin', { labels }, SL()), tl('chooseLogin', DL()), tl('chooseLogin', SL()))],
    help: 'helpChoice',
    options: logins.map((l) => ({
      id: l.key, label: loginLabel(l.key), sub: l.username, icon: LOGIN_ICONS[l.key] || '👤',
      words: I18N.loginLabelWords[l.key] || [l.key],
    })).concat([{ id: 'none', label: t('noLogin'), icon: '✕', words: [] }]),
    onPick: (id) => (id === 'none' ? skipLogin() : askLoginTap(id)),
    onYesNo: (yn) => {
      if (yn === 'no') skipLogin();
      else if (logins.length === 1) askLoginTap(logins[0].key);
      else present('choice', spec, { before: [S('whichLogin', { labels })] });
    },
    onSkip: () => skipLogin(),
  };
  present('choice', spec, { before });
}

function skipLogin() {
  state.bill.login = null;
  state.confirmedBill.login = null;
  askReview([S('loginSkipped')]);
}

function askLoginTap(key) {
  const fp = $('btn-fingerprint');
  fp.dataset.state = 'ready';
  fp.disabled = false;
  $('login-filled').hidden = true;
  present('tap', {
    screen: 'tap',
    field: 'login',
    loginKey: key,
    ask: () => [S('loginTap', { label: (lang) => loginLabel(key, lang) })],
    help: 'pleaseTapConfirm',
    onTap: () => fillLogin(key),
  });
}

// The big Confirm button: a simulated biometric check, then the credential reference fills.
function tapFingerprint() {
  const spec = state.spec;
  if (state.kind !== 'tap' || !spec || !spec.loginKey || spec._tapped) return;
  spec._tapped = true;
  stopListening();
  stopSpeaking();
  const fp = $('btn-fingerprint');
  fp.disabled = true;
  fp.dataset.state = 'scanning';
  $('fingerprint-label').textContent = t('fingerprintChecking');
  setTimeout(() => {
    if (state.spec !== spec) return;
    const login = getLogins().find((l) => l.key === spec.loginKey);
    if (!login) { askLogin(); return; }
    // Only the username, credentialRef and dot length are used: storage holds no plaintext password.
    state.bill.login = {
      key: login.key,
      username: login.username,
      credentialRef: login.credentialRef || ('cred_' + login.key),
      length: login.secret.length,
    };
    state.confirmedBill.login = state.bill.login;
    fp.dataset.state = 'done';
    $('fingerprint-label').textContent = '✓ ' + t('fingerprintDone');
    renderTap();
    flash('success');
    setTimeout(() => { if (state.spec === spec) spec.onTap(); }, 700);
  }, CONFIG.fingerprintMs);
}

function fillLogin(key) {
  askReview([S('loginFilled', { label: (lang) => loginLabel(key, lang) })]);
}

// ---------- 7–9. Review, success, save ----------

function askReview(before = []) {
  if (!transitionTo(APP_STATES.REVIEW)) { askMobile(); return; }
  checkpoint('review', askReview);
  billStep(5);
  const b = state.bill;
  const row = (labelKey, spokenValue) => mk(fl('reviewLine', { label: I18N[labelKey], value: spokenValue }, SL()), '', '');
  present('confirm', {
    screen: 'review',
    field: 'review',
    yesLabel: 'yesPayNow',
    noLabel: 'noGoBack',
    ask: () => [
      mk(tl('reviewIntro', SL()), '', ''),
      row('fieldName', b.nameHeard || b.name),
      row('fieldConsumer', digitWordsOf(b.consumer, SL())),
      row('fieldMobile', digitWordsOf(b.mobile, SL())),
      row('fieldAmount', tl('amountSpoken', SL())),
      S('askPay'),
    ],
    help: 'helpConfirm',
    required: true,
    onYes: pay,
    onNo: askWhichField,
  }, { before });
}

function askWhichField() {
  present('choice', {
    field: 'review',
    ask: () => [S('whichField')],
    help: 'helpChoice',
    options: ['name', 'consumer', 'mobile'].map((f) => ({
      id: f,
      label: t({ name: 'fieldName', consumer: 'fieldConsumer', mobile: 'fieldMobile' }[f]),
      sub: f === 'name' ? state.bill.name : groupDigits(state.bill[f]),
      words: I18N.fieldWords[f],
    })),
    onPick: (id) => {
      state.returnTo = askReview;
      ({ name: askName, consumer: askConsumer, mobile: askMobile })[id]([S('okay')]);
    },
  });
}

function pay() {
  if (state.bill.paid || state.submitting) return;
  if (!transitionTo(APP_STATES.PAYMENT_SUCCESS)) return;
  state.submitting = true;
  state.bill.paid = true;
  state.confirmedBill.paid = true;
  state.history = [];
  billStep(6);
  present('choice', {
    id: 'success',
    screen: 'success',
    ask: () => [mk(tl('paid', SL()), '', '')],
    options: [{ id: 'continue', label: t('continueBtn'), words: I18N.continueWords, primary: true }],
    onPick: () => askSave(),
  });
  state.submitting = false;
}

const SAVE_FIELDS = ['name', 'consumer', 'mobile'];

function askSave() {
  if (!transitionTo(APP_STATES.SAVE_DETAILS)) return;
  checkpoint('save', askSave);
  billStep(7);
  const b = state.bill;
  let savedOnce = false;
  const doSave = () => {
    if (savedOnce) return;
    savedOnce = true;
    const details = {};
    for (const key of SAVE_FIELDS) {
      const input = document.querySelector('#save-cards input[data-key="' + key + '"]');
      details[key] = { value: b[key], label: input ? input.value : '' };
    }
    saveDetails(details);
    finish([S('savedDone')]);
  };
  present('confirm', {
    screen: 'save',
    yesLabel: 'saveDetailsBtn',
    noLabel: 'notNow',
    ask: () => [S('saveHeading')],
    help: 'helpConfirm',
    onYes: doSave,
    onNo: () => finish([S('notSaved')]),
    onSkip: () => finish([S('notSaved')]),
  });
}

function finish(before = []) {
  clearSessionData();
  greet([...before, S('allDone')]);
}

// ---------- 10. Paper forms: getting the photo ----------

let photoUrl = null;

function clearPhoto() {
  const p = state.paper;
  if (p) {
    if (p.source && p.source.tagName === 'IMG') p.source.src = '';
    p.source = null;
    p.pdfBase64 = null;
    p.previewSrc = null;
    if (p.pdfUrl) { URL.revokeObjectURL(p.pdfUrl); p.pdfUrl = null; }
  }
  if (photoUrl) { URL.revokeObjectURL(photoUrl); photoUrl = null; }
  $('file-camera').value = '';
  $('file-upload').value = '';
  $('detected-preview').textContent = '';
  const wrap = $('overlay-wrap');
  wrap.textContent = '';
  delete wrap.dataset.built;
}

function newPaper(source, isSample) {
  return {
    source, isSample, isPdf: false, pdfBase64: null, form: null, answers: {}, shown: {}, boxChecked: {},
    skipped: new Set(), asked: [], index: -1, forWhom: 'me', mock: false, ai: false, chat: [], pdfUrl: null, previewSrc: null,
  };
}

function askPaper(before = []) {
  transitionTo(APP_STATES.DOCUMENT_UPLOAD);
  checkpoint('paper', askPaper);
  state.flow = 'paper';
  state.progress = null;
  clearPhoto();
  state.paper = null;
  const spec = {
    id: 'paper',
    screen: 'upload',
    ask: () => [SAY('askPaper', 'uploadHeading')],
    helpLine: () => S('askPaper'),
    options: [{ id: 'sample', label: t('menuSample'), words: I18N.sampleWords, ghost: true }],
    notUnderstood: () => E('pleaseTapPhoto'),
    onPick: () => useSample(),
    onYesNo: (yn) => (yn === 'no' ? goBack() : present('choice', spec, { before: [E('pleaseTapPhoto')] })),
  };
  present('choice', spec, { before });
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1]);
    r.onerror = reject;
    r.readAsDataURL(file);
  });
}

async function loadFile(file) {
  if (!file || !state.lang) return;
  stopListening();
  stopSpeaking();
  clearPhoto();
  if (file.type === 'application/pdf') {
    if (!aiEnabled()) { askPaper([E('pdfNeedsKey')]); return; }
    const p = newPaper(null, false);
    p.isPdf = true;
    p.pdfBase64 = await fileToBase64(file);
    p.fileName = file.name;
    state.paper = p;
    askConsent();
    return;
  }
  photoUrl = URL.createObjectURL(file);
  const img = new Image();
  img.src = photoUrl;
  try { await img.decode(); } catch (e) { askPaper([E('readFailed')]); return; }
  usePhoto(img, false, photoUrl);
}

function useSample() {
  if (!state.lang) return;
  clearPhoto();
  const c = drawSampleForm();
  usePhoto(c, true, c.toDataURL('image/jpeg', 0.7));
}

function usePhoto(source, isSample, previewSrc) {
  state.paper = newPaper(source, isSample);
  state.paper.previewSrc = previewSrc;
  const q = checkPhotoQuality(source);
  if (!q.ok) {
    present('choice', {
      screen: 'detected',
      ask: () => [E('blurTip')],
      help: 'helpChoice',
      options: [
        { id: 'retake', label: t('retake'), icon: '📷', words: I18N.retakeWords },
        { id: 'anyway', label: t('useAnyway'), icon: '✓', words: I18N.anywayWords },
      ],
      onPick: (id) => (id === 'retake' ? askPaper() : askConsent()),
    });
    return;
  }
  askConsent();
}

function askConsent() {
  if (!transitionTo(APP_STATES.DOCUMENT_ANALYSIS)) { askPaper(); return; }
  present('confirm', {
    screen: 'detected',
    ask: () => [S(aiEnabled() ? 'askConsentAi' : 'askConsentLocal')],
    help: 'helpConfirm',
    onYes: readPaper,
    onNo: () => { clearPhoto(); state.paper = null; askPaper([S('consentNo')]); },
  });
}

async function readPaper() {
  stopListening();
  const run = ++flowRun;
  state.kind = 'busy';
  state.view = { feedback: [], lines: [S('reading')] };
  render();
  speak([S('reading')]);
  const p = state.paper;
  if (!p) { askPaper(); return; }
  let form;
  try {
    if (p.isSample) {
      form = mockReadForm();
    } else if (aiEnabled()) {
      form = await aiReadForm(p.isPdf ? { pdfBase64: p.pdfBase64 } : p.source, SL(), DL());
      p.pdfBase64 = null;
    } else {
      // The demo reader does not read the person's photo: delete it now and put the
      // answers on the sample form the boxes belong to.
      form = mockReadForm();
      clearPhoto();
      p.source = drawSampleForm();
      p.previewSrc = p.source.toDataURL('image/jpeg', 0.7);
      p.mock = true;
    }
  } catch (e) {
    console.warn(e);
    if (run !== flowRun) return;
    present('choice', {
      screen: 'detected',
      ask: () => [E('aiUnavailable')],
      help: 'helpChoice',
      options: [
        { id: 'retry', label: t('retry'), icon: '↻', words: I18N.retakeWords },
        { id: 'sample', label: t('useSampleInstead'), icon: '📄', words: I18N.sampleWords },
      ],
      onPick: (id) => (id === 'retry' ? readPaper() : useSample()),
      onBack: () => askPaper(),
    });
    return;
  }
  if (run !== flowRun) return;
  if (!validateFormDefinition(form)) { askPaper([E('blurTip')]); return; }
  p.form = form;
  p.ai = aiEnabled() && !p.mock;
  askFormTitle(p.mock ? [S('mockNotice')] : []);
}

const formTitle = (lang = DL()) => inLang(state.paper.form.title_local, lang) || state.paper.form.title;

function askFormTitle(before = []) {
  if (!transitionTo(APP_STATES.FORM_CONFIRMATION)) { askPaper(); return; }
  checkpoint('formTitle', askFormTitle);
  present('confirm', {
    screen: 'detected',
    ask: () => [S('askFormIs', { title: (lang) => formTitle(lang) })],
    help: 'helpConfirm',
    onYes: () => askPurpose(),
    onNo: () => present('value', {
      screen: 'stage',
      field: 'title',
      ask: () => [S('askFormName')],
      onValue: (text) => {
        state.paper.form.title_local = { [SL()]: text, [DL()]: text, en: text };
        askPurpose([S('okay')]);
      },
      onSkip: () => askPurpose(),
    }),
  }, { before });
}

function askPurpose(before = []) {
  checkpoint('purpose', askPurpose);
  present('choice', {
    ask: () => [S('askPurpose')],
    help: 'helpChoice',
    options: [
      { id: 'me', label: t('forMe'), icon: '🙋', words: I18N.purposeWords.me },
      { id: 'other', label: t('forOther'), icon: '👥', words: I18N.purposeWords.other },
    ],
    onPick: (id) => {
      state.paper.forWhom = id;
      transitionTo(APP_STATES.FIELD_COLLECTION);
      if (state.paper.ai) aiFormStep('');
      else askField(0);
    },
  }, { before });
}

// ---------- 11. Paper forms: the AI asks the questions ----------

const fieldById = (id) => state.paper && state.paper.form.fields.find((f) => f.id === id);
const fieldIndex = (f) => state.paper.form.fields.indexOf(f);
const isBlankType = (f) => f.type === 'signature' || f.type === 'photo';

function markAsked(id) {
  const p = state.paper;
  if (!p.asked.includes(id)) p.asked.push(id);
}

// "Question 3 of 8": counts the boxes the person answers (not signature or photo).
function questionProgress(f) {
  const fillable = state.paper.form.fields.filter((x) => !isBlankType(x));
  const n = fillable.indexOf(f) + 1;
  state.progress = n > 0 ? { kind: 'question', n, m: fillable.length } : null;
}

function answersForAi() {
  const p = state.paper;
  const out = {};
  for (const f of p.form.fields) {
    if (isBlankType(f)) out[f.id] = '(left blank for the person to sign or paste)';
    else if (p.skipped.has(f.id)) out[f.id] = '(skipped)';
    else if (isSensitive(f)) out[f.id] = p.answers[f.id] ? '(filled on the phone)' : '';
    else out[f.id] = p.answers[f.id] || '';
  }
  return out;
}

function checkValue(f, raw) {
  const v = String(raw == null ? '' : raw).trim();
  if (!v) return { ok: false, reason: 'it is empty' };
  if (f.type === 'phone') {
    const d = parseSpokenNumber(v).digits;
    return validateMobile(d) ? { ok: true, value: d, shown: groupDigits(d) } : { ok: false, reason: 'a mobile number has 10 digits and starts with 6, 7, 8 or 9' };
  }
  if (f.type === 'number') {
    const d = parseSpokenNumber(v).digits;
    return d ? { ok: true, value: d, shown: d } : { ok: false, reason: 'it is not a number' };
  }
  if (f.type === 'date') {
    const m = v.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
    const d = m ? parseSpokenDate(m[1] + ' ' + m[2] + ' ' + m[3]) : parseSpokenDate(v);
    return d ? { ok: true, value: d, shown: d } : { ok: false, reason: 'it is not a real date in DD/MM/YYYY' };
  }
  if (f.type === 'choice') {
    const k = (f.options || []).findIndex((o) => normalise(o) === normalise(v));
    if (k < 0) return { ok: false, reason: 'it must be one of: ' + (f.options || []).join(', ') };
    const labels = optionLabels(f, DL());
    return { ok: true, value: f.options[k], shown: labels[k] || f.options[k] };
  }
  if (f.type === 'checkbox') {
    const yes = /^(yes|true|✓|y)$/i.test(v);
    return { ok: true, value: yes ? '✓' : '', shown: yes ? t('yes') : t('no') };
  }
  return { ok: true, value: v, shown: v };
}

async function aiFormStep(userText, { confidence = null, notes = [], retried = false } = {}) {
  const p = state.paper;
  if (!p || !p.form) return;
  stopListening();
  stopSpeaking();
  const run = ++flowRun;
  state.kind = 'busy';
  render();
  const payload = {
    spoken: SL(),
    display: DL(),
    form: {
      title: p.form.title,
      for_whom: p.forWhom === 'other' ? 'someone else' : 'the person themselves',
      fields: p.form.fields.map((f) => ({
        id: f.id, label: f.label, label_spoken: inLang(f.label_local, SL()) || f.label, type: f.type,
        required: Boolean(f.required), options: f.options || [], help: inLang(f.help_local, SL()) || '', confidence: f.confidence,
      })),
    },
    answers: answersForAi(),
    conversation: p.chat.slice(-12),
    latest_message: userText || '',
    speech_confidence: confidence,
    app_notes: notes,
  };
  let r;
  try {
    r = await aiFormTurn(payload);
  } catch (e) {
    console.warn(e);
    if (run !== flowRun) return;
    p.ai = false;
    const i = p.form.fields.findIndex((f) => !isBlankType(f) && !p.answers[f.id] && !p.skipped.has(f.id));
    askField(i < 0 ? p.form.fields.length : i, [E('aiError')]);
    return;
  }
  if (run !== flowRun) return;
  if (userText && r.user_message_display && state.transcript) setTranscriptTranslation(r.user_message_display);
  if (userText) p.chat.push({ from: 'person', text: userText });

  const appNotes = [];
  for (const u of r.updates || []) {
    const f = fieldById(u.field_id);
    if (!f) continue;
    if (isBlankType(f)) { appNotes.push(f.id + ': signature and photo boxes are never filled.'); continue; }
    if (isSensitive(f)) { appNotes.push(f.id + ': this number is recorded on the phone only. Set awaiting_field_id to "' + f.id + '" and ask for it.'); continue; }
    const v = checkValue(f, u.value);
    if (v.ok) { p.answers[f.id] = v.value; p.shown[f.id] = v.shown; p.skipped.delete(f.id); markAsked(f.id); }
    else appNotes.push(f.id + ': "' + u.value + '" was not filled because ' + v.reason + '. Ask again.');
  }
  for (const id of r.skipped || []) {
    const f = fieldById(id);
    if (f && !isBlankType(f)) { p.answers[id] = ''; p.shown[id] = ''; p.skipped.add(id); markAsked(id); }
  }
  if (appNotes.length && !retried) { aiFormStep('', { notes: appNotes, retried: true }); return; }
  p.chat.push({ from: 'assistant', text: r.reply_spoken });

  const reply = mk(r.reply_spoken, r.reply_display, r.reply_spoken);
  const awaiting = fieldById(r.awaiting_field_id);
  if (awaiting) { markAsked(awaiting.id); questionProgress(awaiting); }
  if (r.done) { present('info', { ask: () => [reply], then: showOverlay }); return; }
  if (awaiting && isSensitive(awaiting)) { askFieldValue(fieldIndex(awaiting), [], { instead: [reply] }); return; }
  present('ai', {
    id: 'ai',
    field: awaiting ? awaiting.id : null,
    qLabel: awaiting ? fieldLabel(awaiting) : null,
    ask: () => [reply],
    quickReplies: r.quick_replies || [],
  });
}

function afterPaperField(i, before = []) {
  const p = state.paper;
  const f = p.form.fields[i];
  if (p.ai && f) {
    const note = p.skipped.has(f.id) ? f.id + ' was skipped by the person.'
      : f.id + ' was filled on the phone. Do not ask for it again.';
    aiFormStep('', { notes: [note] });
    return;
  }
  askField(i + 1, before);
}

// ---------- 11. Paper forms: the app asks the questions (no AI) ----------

const fieldLabel = (f) => (lang) => inLang(f.label_local, lang) || f.label;
const optionLabels = (f, lang) => (f.options_local ? inLang(f.options_local, lang) : f.options) || f.options;
const DIGIT_TYPES = { phone: 10, aadhaar: 12, account: 18, number: 0 };

function askField(i, before = []) {
  transitionTo(APP_STATES.FIELD_COLLECTION);
  const p = state.paper;
  const fields = p.form.fields;
  if (i >= fields.length) { showOverlay(before); return; }
  const f = fields[i];
  p.index = i;

  if (isBlankType(f)) {
    p.answers[f.id] = '';
    state.progress = null;
    present('info', {
      field: f.id,
      qLabel: fieldLabel(f),
      ask: () => [...before, S(f.type === 'signature' ? 'signatureBlank' : 'photoBlank')],
      then: () => askField(i + 1),
    });
    return;
  }

  checkpoint('field:' + f.id, () => askField(i));
  markAsked(f.id);
  questionProgress(f);

  if (f.confidence < CONFIG.minConfidence && !p.boxChecked[f.id]) {
    present('confirm', {
      field: f.id,
      qLabel: fieldLabel(f),
      ask: () => [S('askBoxIs', { label: fieldLabel(f) })],
      help: 'helpConfirm',
      onYes: () => { p.boxChecked[f.id] = true; askFieldValue(i); },
      onNo: () => { p.answers[f.id] = ''; askField(i + 1, [S('boxLeftBlank')]); },
      onSkip: () => skipField(i),
    }, { before });
    return;
  }
  askFieldValue(i, before);
}

function skipField(i) {
  const p = state.paper;
  const f = p.form.fields[i];
  p.answers[f.id] = '';
  p.shown[f.id] = '';
  p.skipped.add(f.id);
  afterPaperField(i, [S(f.required ? 'requiredSkipped' : 'fieldSkipped')]);
}

function askFieldValue(i, before = [], { instead = null } = {}) {
  const p = state.paper;
  const f = p.form.fields[i];
  questionProgress(f);
  const label = fieldLabel(f);
  const help = (lang) => inLang(f.help_local, lang) || '';
  const lines = (key, vars) => () => [...(help(SL()) ? [mk(help(SL()), help(DL()), help(SL()))] : []), S(key, vars)];
  const common = {
    field: f.id,
    qLabel: label,
    sensitive: isSensitive(f),
    onSkip: () => skipField(i),
    onBack: p.ai ? () => aiFormStep('go back') : undefined,
    helpLine: () => (help(SL()) ? mk(help(SL()), help(DL()), help(SL())) : S('helpGeneric')),
  };
  const opts = { before, instead };

  if (f.type === 'choice') {
    const labelsShown = optionLabels(f, DL());
    present('choice', {
      ...common,
      ask: lines('askFieldChoice', { label, options: (lang) => optionLabels(f, lang).join(', ') }),
      options: labelsShown.map((lbl, k) => ({
        id: String(k),
        label: lbl,
        words: [...((f.option_words && f.option_words[k]) || []), lbl, f.options[k], ...(optionLabels(f, SL()) ? [optionLabels(f, SL())[k]] : [])].filter(Boolean),
      })),
      onPick: (k) => { p.answers[f.id] = f.options[Number(k)]; p.shown[f.id] = labelsShown[Number(k)]; flash('success'); afterPaperField(i); },
    }, opts);
    return;
  }

  if (f.type === 'checkbox') {
    present('confirm', {
      ...common,
      ask: lines('askFieldCheck', { label }),
      onYes: () => { p.answers[f.id] = '✓'; p.shown[f.id] = t('yes'); afterPaperField(i); },
      onNo: () => { p.answers[f.id] = ''; p.shown[f.id] = t('no'); afterPaperField(i); },
    }, opts);
    return;
  }

  const isDigits = f.type in DIGIT_TYPES;
  const spellMode = isDigits || f.type === 'date' ? 'digits' : f.type === 'pan' ? 'mixed' : 'letters';
  const maxLen = f.type === 'pan' ? 10 : isDigits && DIGIT_TYPES[f.type] && DIGIT_TYPES[f.type] <= 12 ? DIGIT_TYPES[f.type] : undefined;
  present('value', {
    ...common,
    digits: isDigits ? DIGIT_TYPES[f.type] : 0,
    keypad: isDigits,
    ask: lines(p.forWhom === 'other' ? 'askFieldOther' : 'askFieldYou', { label }),
    help: isDigits ? 'helpNumber' : undefined,
    spell: { mode: spellMode, maxLen, field: f.id, sensitive: isSensitive(f), onDone: (v) => takeFieldValue(i, v, false) },
    onValue: (text, { low }) => takeFieldValue(i, text, low),
  }, opts);
}

function takeFieldValue(i, raw, low) {
  const p = state.paper;
  const f = p.form.fields[i];
  const label = fieldLabel(f);
  const retry = (line) => {
    if (state.kind === 'spell') { askFieldValue(i, [line]); return; }
    retryValue(line);
  };
  const lengthLine = (n, m) => E('lengthWrong', { n, m, label: (lang) => (lang === 'en' ? label(lang).toLowerCase() : label(lang)) });
  let value;
  let spoken;
  let digitsReadBack = false;

  if (f.type in DIGIT_TYPES) {
    const d = parseSpokenNumber(raw).digits;
    if (!d) { retry(E('noDigits')); return; }
    if (f.type === 'phone') {
      if (d.length !== 10) { retry(lengthLine(d.length, 10)); return; }
      if (!validateMobile(d)) { retry(E('mobileStart')); return; }
    } else if (f.type === 'aadhaar') {
      if (d.length !== 12) { retry(lengthLine(d.length, 12)); return; }
      if (!validateAadhaar(d)) { retry(E('aadhaarInvalid')); return; }
    } else if (f.type === 'account' && (d.length < 9 || d.length > 18)) {
      retry(lengthLine(d.length, '9–18'));
      return;
    }
    value = d;
    digitsReadBack = true;
  } else if (f.type === 'date') {
    value = parseSpokenDate(raw);
    if (!value) { retry(E('dateInvalid')); return; }
    spoken = value;
  } else if (f.type === 'pan') {
    value = parseLettersAndDigits(raw);
    if (!validatePan(value)) {
      if (state.kind !== 'spell' && rejected(f.id) >= 2) { offerSpell(state.valueSpec.spell, () => askFieldValue(i)); return; }
      retry(E('panInvalid'));
      return;
    }
    spoken = value.split('').join(' ');
  } else {
    const text = String(raw || '').trim();
    if (!text) { retry(E('emptyAnswer')); return; }
    value = toEnglishLetters(text);
    spoken = text;
  }

  // On screen, Aadhaar, PAN and account numbers stay masked even while checking them;
  // they are read aloud in full (when the voice is on) so the person can check by ear.
  const shownNow = isSensitive(f) ? maskValue(value, f.type) : digitsReadBack ? groupDigits(value) : value;
  const onYes = () => { p.answers[f.id] = value; p.shown[f.id] = shownNow; p.skipped.delete(f.id); afterPaperField(i); };
  const onNo = () => {
    const spell = { mode: digitsReadBack || f.type === 'date' ? 'digits' : f.type === 'pan' ? 'mixed' : 'letters', field: f.id, sensitive: isSensitive(f), onDone: (v) => takeFieldValue(i, v, false) };
    if (rejected(f.id) >= 2) offerSpell(spell, () => askFieldValue(i, [S('okay')]));
    else askFieldValue(i, [S('okay')]);
  };
  if (digitsReadBack) confirmDigits({ field: f.id, label, digits: value, low, onYes, onNo, shown: shownNow, isPrivate: isSensitive(f) });
  else confirmText({ field: f.id, label, spoken, shown: shownNow, low, onYes, onNo, isPrivate: isSensitive(f) });
}

// ---------- 12. The completed form ----------

function displayAnswer(f) {
  const p = state.paper;
  if (!p.answers[f.id]) return '';
  if (isSensitive(f)) return maskValue(p.answers[f.id], f.type);
  return p.shown[f.id] || p.answers[f.id];
}

function buildPdfCanvas() {
  const p = state.paper;
  return p.isPdf || !p.source
    ? composeAnswerSheet(
      fl('answerSheetTitle', { title: (lang) => formTitle(lang) }, DL()),
      p.form.fields.map((f) => ({ label: f.label, value: isBlankType(f) ? '' : p.answers[f.id] || '' })),
      tl('answerSheetNote', DL()),
    )
    : composeFilledForm(p.source, p.form.fields, p.answers, tl('pdfFooter', DL()));
}

function ensurePdf() {
  const p = state.paper;
  if (p.pdfUrl) return p.pdfUrl;
  const blob = canvasToPdfBlob(buildPdfCanvas());
  p.pdfUrl = URL.createObjectURL(blob);
  p.pdfSize = blob.size;
  return p.pdfUrl;
}

function downloadPdf() {
  transitionTo(APP_STATES.DOWNLOAD);
  const a = document.createElement('a');
  a.href = ensurePdf();
  a.download = 'vaaniform-filled-form.pdf';
  document.body.append(a);
  a.click();
  a.remove();
}

function previewPdf() {
  transitionTo(APP_STATES.PDF_PREVIEW);
  window.open(ensurePdf(), '_blank', 'noopener');
}

// Print the filled form as an image page (works without a PDF viewer).
function printForm() {
  transitionTo(APP_STATES.DOWNLOAD);
  const url = buildPdfCanvas().toDataURL('image/jpeg', 0.92);
  const frame = document.createElement('iframe');
  frame.style.cssText = 'position:fixed;width:0;height:0;border:0;';
  frame.srcdoc = '<!doctype html><title>VaaniForm</title><style>@page{margin:10mm}body{margin:0}img{width:100%}</style><img src="' + url + '">';
  frame.onload = () => {
    try { frame.contentWindow.focus(); frame.contentWindow.print(); } catch (e) { previewPdf(); }
    setTimeout(() => frame.remove(), 60000);
  };
  document.body.append(frame);
}

function showOverlay(before = []) {
  transitionTo(APP_STATES.PDF_PREVIEW);
  checkpoint('overlay', showOverlay);
  state.progress = null;
  present('choice', {
    id: 'complete',
    screen: 'complete',
    ask: () => [mk(tl('completeAsk', SL()), '', '')],
    help: 'helpChoice',
    options: [
      { id: 'preview', label: t('previewPdf'), icon: '👁', words: I18N.previewWords, action: previewPdf },
      { id: 'download', label: t('downloadPdf'), icon: '⬇', words: I18N.downloadWords, action: downloadPdf },
      { id: 'print', label: t('printForm'), icon: '🖨', words: I18N.printWords, action: printForm },
      { id: 'finish', label: t('finishPaper'), icon: '✓', words: DONE_WORDS, primary: true },
    ],
    onPick: () => finishPaper(),
    onYesNo: (yn) => (yn === 'yes' ? finishPaper() : listenNow()),
  }, { before });
}

function finishPaper() {
  clearPhoto();
  state.paper = null;
  finish([S('photoDeleted')]);
}

// ---------- Rendering ----------

const SCREENS = ['welcome', 'language', 'home', 'stage', 'login', 'tap', 'review', 'success', 'save', 'upload', 'detected', 'complete', 'saved', 'help'];
const NO_DOCK = new Set(['welcome', 'saved', 'help']);
const NO_COMMANDS = new Set(['welcome', 'language', 'home', 'saved', 'help', 'success', 'complete']);

function render() {
  const s = state.screen;
  for (const name of SCREENS) {
    const el = $('s-' + name);
    const show = name === s;
    if (show && el.hidden) { el.hidden = false; $('screens').scrollTop = 0; } else if (!show) el.hidden = true;
  }
  updateStaticLabels();
  renderProgress();
  renderQuestion();
  renderAnswers();
  renderStage();
  renderTranscript();
  const extra = {
    tap: renderTap, review: renderReview, save: renderSave, detected: renderDetected,
    complete: renderComplete, saved: renderSaved, help: renderHelp, language: renderLanguage,
  }[s];
  if (extra) extra();
  renderDock();
}

function updateStaticLabels() {
  const lg = state.lang ? DL() : 'en';
  document.querySelectorAll('[data-t]').forEach((el) => {
    const v = I18N[el.dataset.t];
    if (v && typeof v[lg] === 'string') { el.textContent = v[lg]; el.lang = lg; }
  });
  const L = (key) => tl(key, lg);
  const sound = $('btn-sound');
  sound.querySelector('.pill-icon').textContent = voicePrefs.on ? '🔊' : '🔇';
  sound.querySelector('.pill-text').textContent = L(voicePrefs.on ? 'voiceBtnOn' : 'voiceBtnOff');
  sound.setAttribute('aria-pressed', String(voicePrefs.on));
  sound.title = L(voicePrefs.on ? 'voiceOn' : 'voiceOff');
  $('btn-settings').querySelector('.pill-text').textContent = L('settings');
  $('settings-title').textContent = L('settings');
  $('voice-heading').textContent = L('voiceHeading');
  $('voice-on-label').textContent = L('voiceReadAloud');
  $('voice-select-label').textContent = L('voiceChoice');
  $('voice-style-label').textContent = L('voiceStyle');
  $('voice-engine-label').textContent = L('voiceEngine');
  $('voice-engine').querySelector('[value="device"]').textContent = L('engineDevice');
  $('voice-engine').querySelector('[value="sarvam"]').textContent = L('engineSarvam');
  $('sarvam-key-label').textContent = L('sarvamKeyLabel');
  $('stt-heading').textContent = L('sttHeading');
  $('stt-label').textContent = L('sttLabel');
  $('stt-engine').querySelector('[value="auto"]').textContent = L('sttAuto');
  $('stt-engine').querySelector('[value="sarvam"]').textContent = L('sttSarvam');
  $('stt-engine').querySelector('[value="device"]').textContent = L('sttDevice');
  $('sarvam-remember-label').textContent = L('sarvamRemember');
  $('sarvam-key-save').textContent = L('aiKeySave');
  $('sarvam-key-clear').textContent = L('aiKeyClear');
  $('sarvam-speaker-label').textContent = L('sarvamSpeaker');
  $('sarvam-get-key').textContent = L('sarvamGetKey');
  $('sarvam-privacy').textContent = L('sarvamPrivacy');
  $('voice-style').querySelector('[value="auto"]').textContent = L('styleAuto');
  $('voice-style').querySelector('[value="female"]').textContent = L('styleFemale');
  $('voice-style').querySelector('[value="male"]').textContent = L('styleMale');
  $('voice-tip').textContent = L('voiceMacTip');
  $('voice-rate-label').textContent = L('voiceSpeed');
  $('voice-pitch-label').textContent = L('voicePitch');
  $('voice-volume-label').textContent = L('voiceVolume');
  $('voice-test').textContent = '▶ ' + L('voiceTest');
  $('lang-heading').textContent = L('langHeading');
  $('lbl-speak').textContent = L('speakLabel');
  $('lbl-show').textContent = L('showTextIn');
  $('ai-heading').textContent = L('aiHeading');
  $('api-key-label').textContent = L('aiKeyLabel');
  $('api-key-save').textContent = L('aiKeySave');
  $('api-key-clear').textContent = L('aiKeyClear');
  $('settings-close').textContent = L('close');
  $('ai-mode').textContent = L(aiEnabled() ? 'aiModeLive' : 'aiModeMock');
  $('ai-proxy-note').textContent = L('aiProxyNote');
  $('keypad').setAttribute('aria-label', L('keypadLabel'));
  $('key-del').setAttribute('aria-label', L('btnDelete'));
  $('key-done').setAttribute('aria-label', L('btnDone'));
  inputEl.placeholder = L('typeHere');
  inputEl.setAttribute('aria-label', L('typeHere'));
  if (state.lang) $('sel-speak').value = state.lang;
  $('sel-show').value = DL();
  document.querySelectorAll('.hear-text').forEach((el) => { el.textContent = L('hearLanguage'); });
  const retryBtn = $('btn-mic-retry');
  if (!retryBtn.hidden) retryBtn.textContent = L('micTryAgain');
}

function renderProgress() {
  const pr = state.progress;
  const show = Boolean(pr && state.lang && !['home', 'welcome', 'language', 'saved', 'help'].includes(state.screen));
  $('progress').hidden = !show;
  if (!show) return;
  const label = fl(pr.kind === 'question' ? 'questionOf' : 'stepOf', { n: pr.n, m: pr.m }, DL());
  const pct = Math.round((pr.n / pr.m) * 100);
  $('progress-label').textContent = label;
  $('progress-fill').style.width = pct + '%';
  const bar = document.querySelector('.progress-bar');
  bar.setAttribute('aria-valuenow', String(pct));
  bar.setAttribute('aria-valuetext', label);
}

// The assistant's question in the visible screen: label, feedback, question, small original, Listen.
function renderQuestion() {
  const box = document.querySelector('#s-' + state.screen + ' [data-question]');
  if (!box) return;
  box.textContent = '';
  const spec = state.spec || {};
  const add = (tag, cls, text, lang) => {
    const el = document.createElement(tag);
    el.className = cls;
    el.textContent = text;
    if (lang) el.lang = lang;
    box.append(el);
    return el;
  };
  if (spec.qLabel && state.screen === 'stage') add('p', 'q-label', inLang(spec.qLabel, DL()), DL());
  for (const l of state.view.feedback || []) {
    if (!l.show) continue;
    add('p', 'q-feedback' + (l.tone === 'error' ? ' error' : ''), l.show, DL());
  }
  const lines = state.view.lines || [];
  const main = lines.map((l) => l.show).filter(Boolean).join(' ');
  const orig = lines.map((l) => l.orig).filter(Boolean).join(' ');
  if (main) add('h1', 'q-main', main, DL());
  if (main && twoLanguages() && orig && orig !== main) add('p', 'q-orig', orig, SL());
  if (main && state.kind !== 'busy') {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'q-listen';
    b.innerHTML = '<span aria-hidden="true">🔊</span> ';
    b.append(document.createTextNode(t('listenAgain')));
    b.addEventListener('click', async () => {
      stopListening();
      const run = flowRun;
      const o = await speak([...(state.view.feedback || []), ...(state.view.lines || [])], { force: true });
      if (o === 'ok' && run === flowRun) listenNow();
    });
    box.append(b);
  }
}

function button(label, cls, onClick, { icon, sub } = {}) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = cls;
  b.lang = state.lang ? DL() : 'en';
  if (icon) {
    const i = document.createElement('span');
    i.className = 'option-icon';
    i.setAttribute('aria-hidden', 'true');
    i.textContent = icon;
    b.append(i);
  }
  const text = document.createElement('span');
  text.textContent = label;
  if (sub) {
    const s = document.createElement('small');
    s.textContent = sub;
    text.append(s);
  }
  b.append(text);
  b.addEventListener('click', onClick);
  return b;
}

// Answer buttons for the current step, in the visible screen.
function renderAnswers() {
  document.querySelectorAll('[data-answers]').forEach((el) => { el.textContent = ''; el.classList.remove('two'); });
  const box = document.querySelector('#s-' + state.screen + ' [data-answers]');
  const spec = state.spec || {};
  const kind = state.kind;
  const act = (label, fn) => () => {
    if (state.spec !== spec || spec._acted) return;
    spec._acted = true;
    stopListening();
    stopSpeaking();
    if (label) setTranscript(label);
    fn();
  };
  if (!box) return;
  if (kind === 'confirm') {
    const yes = t(spec.yesLabel || 'yes');
    const no = t(spec.noLabel || 'no');
    box.append(
      button(yes, 'btn ' + (spec.answer ? 'btn-success' : 'btn-primary') + ' btn-block', act(yes, () => answerConfirm('yes', spec))),
      button(no, 'btn btn-secondary btn-block', act(no, () => answerConfirm('no', spec))),
    );
    box.firstChild.dataset.answer = 'yes';
    box.lastChild.dataset.answer = 'no';
    if (!spec.answer && (yes.length + no.length < 14 || ['review', 'save'].includes(state.screen))) box.classList.add('two');
  } else if (kind === 'choice' && state.screen !== 'home') {
    for (const o of spec.options) {
      let b;
      if (o.action) b = button(o.label, 'btn btn-secondary btn-block', () => o.action(), {});
      else if (o.primary) b = button(o.label, 'btn btn-primary btn-block', act(o.label, () => spec.onPick(o.id)));
      else if (o.ghost) b = button(o.label, 'btn btn-ghost btn-block', act(o.label, () => spec.onPick(o.id)));
      else b = button(o.label, 'option-btn', act(o.label, () => spec.onPick(o.id)), { icon: o.icon, sub: o.sub });
      b.dataset.option = o.id;
      box.append(b);
    }
  } else if (kind === 'spell') {
    box.classList.add('two');
    box.append(
      button(t('btnDelete'), 'btn btn-secondary', () => { stopListening(); stopSpeaking(); state.spellBuffer = state.spellBuffer.slice(0, -1); echoSpell(S('spellDeleted')); }),
      button(t('btnDone'), 'btn btn-primary', () => { stopListening(); stopSpeaking(); finishSpell(); }),
    );
  } else if (kind === 'ai') {
    for (const q of spec.quickReplies || []) {
      box.append(button(q.display, 'option-btn', () => {
        if (state.spec !== spec || spec._acted) return;
        spec._acted = true;
        state.transcript = { main: q.display, orig: twoLanguages() && q.spoken !== q.display ? '🎤 ' + q.spoken : '' };
        aiFormStep(q.spoken);
      }));
    }
  }
}

function renderStage() {
  if (state.screen !== 'stage') return;
  const spec = state.spec || {};
  const kind = state.kind;
  const ans = spec.answer;
  $('answer-card').hidden = !(kind === 'confirm' && ans);
  if (kind === 'confirm' && ans) {
    $('answer-label').textContent = inLang(ans.label, DL()) || '';
    const v = $('answer-value');
    v.textContent = ans.value;
    v.classList.toggle('digits', Boolean(ans.digits));
  }
  $('transcript').hidden = kind === 'confirm' && Boolean(ans);

  const typing = kind === 'value' || kind === 'spell' || kind === 'ai';
  const digitsStep = (kind === 'value' && Boolean(spec.digits || spec.keypad)) || (kind === 'spell' && spec.mode === 'digits');
  const open = typing && (state.typeOpen || state.fallbackShown || !state.micAvailable);
  $('type-area').hidden = !open;
  $('fallback-keypad').hidden = !(open && digitsStep);
  $('type-form').hidden = !open || digitsStep;
  $('keypad-display').textContent = state.typed ? groupDigits(state.typed) : '—';
  inputEl.inputMode = digitsStep ? 'numeric' : 'text';
  $('btn-type').hidden = !typing || open;
  const skip = $('btn-skip');
  skip.hidden = !spec.onSkip || kind === 'tap';
  skip.textContent = t('btnSkip');
  const spell = $('btn-spell');
  spell.hidden = !spec.spell;
  spell.textContent = t('btnSpell');
  const buf = $('spell-buffer');
  buf.hidden = kind !== 'spell';
  buf.textContent = spellShown() || '…';
}

function renderTranscript() {
  if (state.screen !== 'stage') return;
  const tr = state.transcript;
  const card = $('transcript');
  const main = $('transcript-main');
  const orig = $('transcript-orig');
  card.classList.toggle('has-text', Boolean(tr));
  card.classList.toggle('live', Boolean(tr && tr.live));
  if (!tr) {
    main.textContent = t('transcriptEmpty');
    main.classList.add('placeholder');
    orig.hidden = true;
    return;
  }
  main.classList.remove('placeholder');
  main.textContent = tr.main + (tr.translating ? ' …' : '');
  main.lang = tr.orig ? DL() : SL();
  orig.hidden = !tr.orig;
  orig.textContent = tr.orig || '';
  orig.lang = SL();
}

function renderDock() {
  const s = state.screen;
  $('dock').hidden = NO_DOCK.has(s);
  const cmds = $('commands');
  cmds.hidden = NO_COMMANDS.has(s) || !state.lang;
  if (!cmds.hidden) {
    const labels = { repeat: 'btnRepeat', back: 'btnBack', help: 'btnHelp' };
    cmds.querySelectorAll('button').forEach((b) => {
      b.querySelector('.cmd-text').textContent = t(labels[b.dataset.cmd]);
      b.lang = DL();
    });
  }
  micEl.disabled = !state.micAvailable;
  updateMicStatus();
}

function renderLanguage() {
  document.querySelectorAll('.lang-card').forEach((c) => c.classList.toggle('selected', c.dataset.lang === state.lang));
}

function renderTap() {
  const spec = state.spec || {};
  const key = spec.loginKey;
  const fp = $('btn-fingerprint');
  if (key && fp.dataset.state === 'ready') $('fingerprint-label').textContent = t('confirmButton') + ' — ' + loginLabel(key);
  $('fingerprint-note').textContent = t('fingerprintNote');
  const login = state.bill.login;
  $('login-filled').hidden = !(login && fp.dataset.state === 'done');
  if (login) {
    $('lf-user-label').textContent = loginLabel(login.key);
    $('lf-user').textContent = login.username;
    $('lf-pass-label').textContent = t('fieldPassword');
    const dots = $('lf-dots');
    dots.textContent = '●'.repeat(login.length);
    dots.setAttribute('aria-label', t('passwordHidden'));
  }
}

function renderReview() {
  const b = state.bill;
  $('rv-name').textContent = b.name;
  $('rv-consumer').textContent = groupDigits(b.consumer);
  $('rv-mobile').textContent = groupDigits(b.mobile);
  $('rv-login-row').hidden = !b.login;
  if (b.login) $('rv-login').textContent = (LOGIN_ICONS[b.login.key] || '') + ' ' + loginLabel(b.login.key);
}

let saveCardsFor = null;
function renderSave() {
  const box = $('save-cards');
  if (saveCardsFor === state.spec && box.children.length) return;   // keep what the person typed
  saveCardsFor = state.spec;
  box.textContent = '';
  const b = state.bill;
  for (const key of SAVE_FIELDS) {
    const card = document.createElement('div');
    card.className = 'save-card';
    const h = document.createElement('h3');
    h.textContent = titleCase(savedPhraseFor(key, DL()));
    const v = document.createElement('p');
    v.className = 'save-value' + (key === 'name' ? '' : ' digits');
    v.textContent = key === 'name' ? b.name : groupDigits(b[key]);
    const lab = document.createElement('label');
    lab.textContent = t('spokenLabel');
    const input = document.createElement('input');
    input.dataset.key = key;
    input.value = savedPhraseFor(key, SL());
    input.lang = SL();
    lab.append(input);
    card.append(h, v, lab);
    box.append(card);
  }
}

function renderPreview(box) {
  const p = state.paper;
  box.textContent = '';
  if (!p) return;
  if (p.isPdf) {
    const d = document.createElement('p');
    d.className = 'pdf-icon';
    d.textContent = '📄 ' + (p.fileName || t('pdfChosen'));
    box.append(d);
    return;
  }
  if (p.previewSrc) {
    const img = document.createElement('img');
    img.src = p.previewSrc;
    img.alt = t('formPreview');
    box.append(img);
  }
}

function renderDetected() {
  const p = state.paper;
  renderPreview($('detected-preview'));
  const title = $('detected-title');
  const list = $('detected-fields');
  title.textContent = '';
  list.textContent = '';
  if (!p || !p.form) return;
  const small = document.createElement('span');
  small.textContent = t('detectedForm');
  const strong = document.createElement('strong');
  strong.textContent = formTitle();
  title.append(small, strong);
  const count = document.createElement('p');
  count.className = 'muted';
  count.textContent = fl('boxesFound', { n: p.form.fields.length }, DL());
  list.append(count);
  for (const f of p.form.fields) {
    const card = document.createElement('div');
    card.className = 'field-card';
    const name = document.createElement('span');
    name.className = 'fc-name';
    name.textContent = fieldLabel(f)(DL());
    const meta = document.createElement('span');
    meta.className = 'fc-meta';
    meta.textContent = isBlankType(f) ? t('leaveBlank') : f.required ? t('required') : '';
    name.append(meta);
    card.append(name);
    list.append(card);
  }
}

function renderComplete() {
  const p = state.paper;
  const wrap = $('overlay-wrap');
  if (!p || wrap.dataset.built) return;
  wrap.textContent = '';
  if (p.isPdf || !p.source) {
    const list = document.createElement('div');
    list.className = 'field-cards';
    for (const f of p.form.fields) {
      const card = document.createElement('div');
      card.className = 'field-card' + (p.answers[f.id] ? ' filled' : '');
      card.dataset.field = f.id;
      const name = document.createElement('span');
      name.className = 'fc-name';
      name.textContent = fieldLabel(f)(DL());
      const val = document.createElement('span');
      val.className = 'fc-value';
      val.textContent = isBlankType(f) ? t('blank') : displayAnswer(f) || t('blank');
      card.append(name, val);
      list.append(card);
    }
    wrap.append(list);
  } else {
    const c = document.createElement('canvas');
    c.width = p.source.naturalWidth || p.source.width;
    c.height = p.source.naturalHeight || p.source.height;
    c.getContext('2d').drawImage(p.source, 0, 0, c.width, c.height);
    c.setAttribute('role', 'img');
    c.setAttribute('aria-label', formTitle());
    wrap.append(c);
    for (const f of p.form.fields) {
      if (!f.box) continue;
      const tag = document.createElement('span');
      tag.className = 'overlay-answer' + (isBlankType(f) ? ' blank' : '');
      tag.dataset.field = f.id;
      tag.style.left = f.box.x * 100 + '%';
      tag.style.top = f.box.y * 100 + '%';
      tag.style.width = f.box.w * 100 + '%';
      tag.style.height = f.box.h * 100 + '%';
      tag.textContent = isBlankType(f) ? '' : displayAnswer(f);
      tag.setAttribute('aria-label', fieldLabel(f)(DL()) + ': ' + (tag.textContent || t('blank')));
      wrap.append(tag);
    }
  }
  wrap.dataset.built = '1';
}

function renderSaved() {
  const box = $('saved-list');
  box.textContent = '';
  const saved = getSavedDetails();
  const keys = Object.keys(saved);
  if (!keys.length) {
    const p = document.createElement('p');
    p.className = 'muted';
    p.textContent = t('savedEmpty');
    box.append(p);
    return;
  }
  for (const key of keys) {
    const card = document.createElement('div');
    card.className = 'save-card';
    const h = document.createElement('h3');
    h.textContent = '“' + (saved[key].label || savedPhraseFor(key, DL())) + '”';
    const v = document.createElement('p');
    v.className = 'save-value' + (key === 'name' ? '' : ' digits');
    v.textContent = key === 'name' ? saved[key].value : groupDigits(saved[key].value);
    const del = button(t('deleteBtn'), 'btn btn-danger btn-block', () => { deleteSavedDetail(key); renderSaved(); });
    card.append(h, v, del);
    box.append(card);
  }
}

function renderHelp() {
  const ul = $('help-list');
  ul.textContent = '';
  for (const line of tl('helpBody', DL())) {
    const li = document.createElement('li');
    li.textContent = line;
    li.lang = DL();
    ul.append(li);
  }
}

// ---------- Typing ----------

$('type-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const v = inputEl.value.trim();
  if (!v) return;
  inputEl.value = '';
  stopListening();
  stopSpeaking();
  onUserInput(v, [v], 1, { typed: true });
});

$('keypad').addEventListener('click', (e) => {
  const key = e.target.closest('button');
  if (!key) return;
  const k = key.dataset.key;
  if (k === 'del') state.typed = state.typed.slice(0, -1);
  else if (k === 'done') {
    const v = state.typed;
    state.typed = '';
    if (v) { stopListening(); stopSpeaking(); onUserInput(v, [v], 1, { typed: true }); }
    return;
  } else state.typed += k;
  $('keypad-display').textContent = state.typed ? groupDigits(state.typed) : '—';
});

$('btn-type').addEventListener('click', () => {
  stopListening();
  state.typeOpen = true;
  renderStage();
  if (!$('fallback-keypad').hidden) $('keypad').querySelector('button').focus(); else inputEl.focus();
});

// ---------- Buttons ----------

$('btn-get-started').addEventListener('click', () => showLanguage());
document.querySelectorAll('.lang-pick').forEach((b) => b.addEventListener('click', () => chooseLanguage(b.dataset.lang)));
document.querySelectorAll('.lang-hear').forEach((b) => b.addEventListener('click', () => {
  stopListening();
  const lang = b.dataset.hear;
  speak([mk(I18N.nativeName[lang] + '. ' + I18N.askLanguage[lang], '', '', lang)], { force: true });
}));
$('btn-speak-language').addEventListener('click', async () => {
  stopSpeaking();
  const perm = await micManager.ensurePermission();
  if (perm === MIC_STATES.PERMISSION_DENIED || perm === MIC_STATES.UNAVAILABLE) {
    micUnavailable();
    return;
  }
  listenForLanguage();
});

document.querySelectorAll('#s-home [data-option]').forEach((b) => b.addEventListener('click', () => {
  const spec = state.spec;
  if (state.kind !== 'choice' || spec.id !== 'greet' || spec._acted) return;
  spec._acted = true;
  stopListening();
  stopSpeaking();
  spec.onPick(b.dataset.option);
}));
$('btn-saved').addEventListener('click', () => showStatic('saved'));
$('btn-help').addEventListener('click', () => showStatic('help'));
$('btn-saved-back').addEventListener('click', () => greet());
$('btn-help-back').addEventListener('click', () => greet());

$('btn-fingerprint').addEventListener('click', tapFingerprint);

$('file-camera').addEventListener('change', (e) => loadFile(e.target.files[0]));
$('file-upload').addEventListener('change', (e) => loadFile(e.target.files[0]));

document.querySelectorAll('[data-cmd]').forEach((b) => b.addEventListener('click', () => {
  stopListening();
  stopSpeaking();
  runCommand(b.dataset.cmd);
}));

$('btn-mic-retry').addEventListener('click', async () => {
  const perm = await micManager.recheckPermission();
  if (perm === MIC_STATES.PERMISSION_GRANTED) {
    showNotice('');
    render();
    if (state.kind === 'language') listenForLanguage();
    else listenNow();
  } else {
    micUnavailable();
  }
});

micEl.addEventListener('click', async () => {
  if (state.listening || afterSpeaking || state.cycle) {
    const wasCycle = state.cycle;
    stopListening();
    if (wasCycle) stopSpeaking();
    return;
  }
  stopSpeaking();
  state.tries = 0;
  const perm = await micManager.ensurePermission();
  if (perm === MIC_STATES.PERMISSION_DENIED || perm === MIC_STATES.UNAVAILABLE) {
    micUnavailable();
    return;
  }
  if (state.kind === 'language') listenForLanguage();
  else listenNow();
});

// ---------- Settings ----------

$('btn-settings').addEventListener('click', () => { updateStaticLabels(); fillVoiceSettings(); $('settings').showModal(); });
$('api-key-save').addEventListener('click', () => { setApiKey($('api-key').value); $('api-key').value = ''; updateStaticLabels(); });
$('api-key-clear').addEventListener('click', () => { setApiKey(''); $('api-key').value = ''; updateStaticLabels(); });

$('sel-speak').addEventListener('change', (e) => {
  const lang = e.target.value;
  if (!state.lang) { $('settings').close(); chooseLanguage(lang); return; }
  state.lang = lang;
  render();
  fillVoiceSettings();
});
$('sel-show').addEventListener('change', (e) => {
  state.displayLang = e.target.value;
  state.displayChosen = true;
  document.documentElement.lang = DL();
  render();
});

function setVoiceOn(on) {
  voicePrefs.on = on;
  saveVoicePrefs();
  if (!on) stopSpeaking();
  updateStaticLabels();
  $('voice-on').checked = on;
}

function fillVoiceSettings() {
  const code = I18N.speechCode[SL()];
  const sel = $('voice-select');
  sel.textContent = '';
  const def = document.createElement('option');
  def.value = '';
  def.textContent = t('voiceDefault');
  sel.append(def);
  const best = voicesFor(code)[0];
  if (best) def.textContent = t('voiceAutoBest') + ' — ' + best.name;
  for (const v of voicesFor(code)) {
    const o = document.createElement('option');
    o.value = v.name;
    const gender = voiceGender(v);
    o.textContent = (isSmoothVoice(v) ? '⭐ ' : '') + v.name
      + (gender === 'female' ? ' · ' + t('styleFemaleShort') : gender === 'male' ? ' · ' + t('styleMaleShort') : '')
      + (v.localService ? '' : ' ☁');
    sel.append(o);
  }
  sel.value = voicePrefs.voices[code] || '';
  $('voice-style').value = voicePrefs.style || 'auto';
  fillSarvamSettings();
  // No smooth voice for this language on this device: say how to get one.
  $('voice-tip').hidden = voicesFor(code).some(isSmoothVoice);
  $('voice-on').checked = voicePrefs.on;
  for (const k of ['rate', 'pitch', 'volume']) {
    $('voice-' + k).value = voicePrefs[k];
    $('voice-' + k + '-out').textContent = Math.round(voicePrefs[k] * 100) + '%';
  }
}

$('btn-sound').addEventListener('click', () => setVoiceOn(!voicePrefs.on));
$('voice-on').addEventListener('change', (e) => setVoiceOn(e.target.checked));
$('voice-style').addEventListener('change', (e) => {
  voicePrefs.style = e.target.value;
  // A new style means "pick for me again" in every language, and for the Sarvam speaker.
  voicePrefs.voices = {};
  voicePrefs.speaker = '';
  saveVoicePrefs();
  fillVoiceSettings();
  stopListening();
  speak([S(state.lang ? 'askName' : 'askLanguage')], { force: true });
});
// ---------- Natural voice (Sarvam AI) ----------

// Where the Sarvam key comes from: the local proxy (.env), a pasted key, or nowhere.
function sarvamKeySource() {
  if (sarvamUsesProxy()) return 'proxy';
  return getSarvamKey() ? 'pasted' : 'none';
}

function fillSttSettings() {
  $('stt-engine').value = voicePrefs.stt || 'auto';
  const source = sarvamKeySource();
  const usingSarvam = voiceManager.useSarvamStt(false);
  $('stt-status').textContent = usingSarvam
    ? t(source === 'proxy' ? 'sttStatusProxy' : 'sttStatusKey')
    : t(voicePrefs.stt === 'device' ? 'sttStatusDevice' : 'sttStatusNone');
  $('stt-status').classList.toggle('ok', usingSarvam);
}

function fillSarvamSettings() {
  fillSttSettings();
  const sarvam = voicePrefs.engine === 'sarvam';
  $('voice-engine').value = sarvam ? 'sarvam' : 'device';
  $('sarvam-box').hidden = !sarvam;
  $('device-voice-box').hidden = sarvam;
  if (!sarvam) return;
  const ready = sarvamReady();
  const proxy = sarvamUsesProxy();
  $('sarvam-status').textContent = t(proxy ? 'sarvamProxyReady' : ready ? 'sarvamReady' : 'sarvamNeedKey');
  $('sarvam-status').classList.toggle('ok', ready);
  $('sarvam-key-fields').hidden = proxy;   // the .env key is used: nothing to paste
  $('sarvam-remember').checked = sarvamKeyRemembered();
  const sel = $('sarvam-speaker');
  const current = sarvamSpeakerFor(voicePrefs);
  sel.textContent = '';
  const groups = voicePrefs.style === 'male' ? ['male', 'female'] : ['female', 'male'];
  for (const g of groups) {
    const og = document.createElement('optgroup');
    og.label = t(g === 'female' ? 'styleFemale' : 'styleMale');
    for (const name of SARVAM.speakers[g]) {
      const o = document.createElement('option');
      o.value = name;
      o.textContent = name.charAt(0).toUpperCase() + name.slice(1);
      og.append(o);
    }
    sel.append(og);
  }
  sel.value = current;
}

function previewVoice() {
  stopListening();
  speak([S(state.lang ? 'askName' : 'askLanguage')], { force: true });
}

$('stt-engine').addEventListener('change', (e) => {
  voicePrefs.stt = ['auto', 'sarvam', 'device'].includes(e.target.value) ? e.target.value : 'auto';
  ttsNoticeKey = '';
  showNotice('');
  saveVoicePrefs();
  fillSttSettings();
});
$('voice-engine').addEventListener('change', (e) => {
  voicePrefs.engine = e.target.value === 'sarvam' ? 'sarvam' : 'device';
  toldTtsError = false;
  ttsNoticeKey = '';
  showNotice('');
  saveVoicePrefs();
  fillVoiceSettings();
  if (voicePrefs.engine === 'device' || sarvamReady()) previewVoice();
});
$('sarvam-key-save').addEventListener('click', () => {
  setSarvamKey($('sarvam-key').value, $('sarvam-remember').checked);
  $('sarvam-key').value = '';
  toldTtsError = false;
  ttsNoticeKey = '';
  showNotice('');
  fillVoiceSettings();
  if (sarvamReady()) previewVoice();
});
$('sarvam-key-clear').addEventListener('click', () => {
  setSarvamKey('', false);
  $('sarvam-key').value = '';
  fillVoiceSettings();
});
$('sarvam-remember').addEventListener('change', (e) => {
  const key = getSarvamKey();
  if (key) setSarvamKey(key, e.target.checked);
});
$('sarvam-speaker').addEventListener('change', (e) => {
  voicePrefs.speaker = e.target.value;
  saveVoicePrefs();
  previewVoice();
});

$('voice-select').addEventListener('change', (e) => {
  voicePrefs.voices[I18N.speechCode[SL()]] = e.target.value;
  saveVoicePrefs();
});
for (const k of ['rate', 'pitch', 'volume']) {
  $('voice-' + k).addEventListener('input', (e) => {
    voicePrefs[k] = Number(e.target.value);
    $('voice-' + k + '-out').textContent = Math.round(voicePrefs[k] * 100) + '%';
    saveVoicePrefs();
  });
}
$('voice-test').addEventListener('click', () => {
  stopListening();
  speak([S(state.lang ? 'askName' : 'askLanguage')], { force: true });
});
if (voiceManager.synth && voiceManager.synth.addEventListener) {
  voiceManager.synth.addEventListener('voiceschanged', () => { if ($('settings').open) fillVoiceSettings(); });
}

// Temporary document photos and voice resources are cleaned up when the session ends.
window.addEventListener('pagehide', () => {
  clearPhoto();
  clearSessionData();
  voiceManager.destroy();
});

// ---------- Start ----------

seedDemoLogins();
micManager.init().then(() => {
  if (!micManager.isAvailable()) micUnavailable();
});
render();

// For tests.html and inspection.
window.VF = {
  state,
  APP_STATES,
  MIC_STATES,
  CONFIG,
  runCommand,
  micManager,
  voiceManager,
  transitionTo,
};
