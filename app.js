// VaaniForm — chat edition.
//
// The conversation is a chat. Every line the bot says becomes a message: large in the
// language the person reads ("Show in"), small in the language they speak ("I speak"),
// and spoken aloud in the language they speak. What the person says becomes their own
// message, translated into the reading language with the original underneath.
//
// Every question is one "step" shown with present(kind, spec):
//   choice  — pick one of spec.options (chips, or say a word)
//   confirm — yes / no (spec.onYes, spec.onNo)
//   value   — free answer (spec.onValue); spec.digits > 0 listens across pauses for a number
//   spell   — one letter or digit at a time, each echoed
//   tap     — wait for the big Confirm button (stands in for a fingerprint)
//   ai      — the AI is filling a form with the person; answers go to aiFormStep()
//   info    — say something, then spec.then()
// Commands work at any step: repeat, go back, change it, skip, help (and spell).

const params = new URLSearchParams(location.search);
const CONFIG = {
  silenceMs: Number(params.get('silence')) || 6000,   // "I could not hear you" after this long
  idleMs: Number(params.get('idle')) || 2500,         // an answer is finished after this pause
  minConfidence: 0.6,
  maxTries: 3,                                        // then show the keypad and put the cursor in the text box
};

const freshBill = () => ({ name: '', nameHeard: '', consumer: '', mobile: '', login: null, paid: false });

const state = {
  lang: null,            // the language the person speaks (speech in and out)
  displayLang: null,     // the language messages are shown in
  displayChosen: false,
  kind: 'language',
  spec: { id: 'language' },
  valueSpec: null,
  tries: 0,
  fallbackShown: false,
  micAvailable: true,
  speaking: false,
  listening: false,
  listenLang: null,
  cycle: false,
  preview: '',
  typed: '',
  spellBuffer: '',
  bill: freshBill(),
  fails: {},
  returnTo: null,
  history: [],
  paper: null,
};

const $ = (id) => document.getElementById(id);
const chatEl = $('chat');
const noticeEl = $('notice');
const liveEl = $('live');
const micEl = $('mic');
const micStatusEl = $('mic-status');
const inputEl = $('text-input');

// ---------- Two languages ----------

const SL = () => state.lang || 'en';
const DL = () => state.displayLang || state.lang || 'en';
const twoLanguages = () => Boolean(state.lang) && DL() !== SL();

function tl(key, lang) {
  const v = I18N[key];
  return v[lang] != null ? v[lang] : v.en;
}
const t = (key) => tl(key, DL());     // labels on buttons and the screen

// A value for one language: a function of the language, a { hi, te, en } map, or a plain string.
function inLang(v, lang) {
  if (typeof v === 'function') return v(lang);
  if (v && typeof v === 'object' && !Array.isArray(v)) return v[lang] != null ? v[lang] : v.en;
  return v;
}
function fl(key, vars, lang) {
  return tl(key, lang).replace(/\{(\w+)\}/g, (_, k) => (vars[k] == null ? '' : inLang(vars[k], lang)));
}

// A line the bot says. say: spoken aloud (speaking language). show: the message text
// (reading language). orig: the small text under it (speaking language).
const mk = (say, show = say, orig = say, lang) => ({ say, show, orig, lang });
const S = (key, vars = {}) => mk(fl(key, vars, SL()), fl(key, vars, DL()), fl(key, vars, SL()));

// "9876543210" → "98765 43210"; 12 digits → "1234 5678 9012".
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

function isSavedRequest(text, key) {
  if (!savedValue(key)) return false;
  const words = wordsOf(text);
  const extra = ['use', 'saved', 'the', 'इस्तेमाल', 'करो', 'करें', 'वाला', 'వాడు', 'వాడండి', 'దాచిన'];
  return Object.values(I18N.savedPhrase[key]).some((phrase) => {
    if (!hasPhrase(words, phrase)) return false;
    const rest = words.filter((w) => !wordsOf(phrase).includes(w) && !extra.includes(w) && !PARSER_LOOKUP.fillers.has(w));
    return rest.length === 0;
  });
}

function savedHintLine(key) {
  if (!savedValue(key)) return [];
  return [S('savedHint', { phrase: I18N.savedPhrase[key] })];
}

// ---------- Chat messages ----------

function scrollChat() {
  requestAnimationFrame(() => { chatEl.scrollTop = chatEl.scrollHeight; });
}

function addMessage(who, main, mainLang, small, smallLang) {
  const el = document.createElement('div');
  el.className = 'msg ' + who;
  const m = document.createElement('p');
  m.className = 'msg-main';
  m.textContent = main;
  if (mainLang) m.lang = mainLang;
  el.append(m);
  if (small) {
    const s = document.createElement('p');
    s.className = 'msg-orig';
    s.textContent = small;
    if (smallLang) s.lang = smallLang;
    el.append(s);
  }
  chatEl.append(el);
  scrollChat();
  return el;
}

function addCard(className) {
  const el = document.createElement('section');
  el.className = 'card ' + (className || '');
  chatEl.append(el);
  scrollChat();
  return el;
}

function addBotMessage(lines) {
  const sep = lines.some((l) => l.lang) ? '\n' : ' ';
  const show = lines.map((l) => l.show).filter(Boolean).join(sep);
  const orig = lines.map((l) => l.orig).filter(Boolean).join(sep);
  const el = addMessage('bot', show, state.lang ? DL() : null, twoLanguages() && orig !== show ? orig : '', SL());
  const r = document.createElement('button');
  r.type = 'button';
  r.className = 'replay';
  r.textContent = '🔊';
  r.setAttribute('aria-label', t('replay'));
  r.addEventListener('click', () => { stopListening(); speak(lines, { bubble: false }); });
  el.append(r);
  return el;
}

function addThinking() {
  const el = addMessage('bot thinking', t('thinking'), DL());
  return el;
}

// Aadhaar, PAN and account answers are never shown in full in a message.
function maskedText(text) {
  if (!/[0-9०-९౦-౯]/.test(text)) return text;   // "yes", "skip": nothing to hide
  const v = parseLettersAndDigits(text) || String(text).replace(/\s+/g, '');
  return maskValue(v);
}

function addUserMessage(text, { sensitive = false } = {}) {
  return addMessage('user', sensitive ? maskedText(text) : text, SL());
}

// Show the translation large and the person's own words small underneath.
function setUserTranslation(el, translated) {
  el.classList.remove('translating');
  const main = el.querySelector('.msg-main');
  const original = main.textContent;
  if (!translated || translated.trim() === original.trim()) return;
  main.textContent = translated;
  main.lang = DL();
  let small = el.querySelector('.msg-orig');
  if (!small) { small = document.createElement('p'); small.className = 'msg-orig'; el.append(small); }
  small.textContent = '🎤 ' + original;
  small.lang = SL();
}

let toldNoTranslation = false;
function translateUserMessage(el, text) {
  if (!twoLanguages()) return;
  if (!aiEnabled()) {
    if (!toldNoTranslation) { toldNoTranslation = true; addMessage('bot system', t('translationNeedsKey'), DL()); }
    return;
  }
  el.classList.add('translating');
  aiTranslate(text, SL(), DL()).then((tr) => setUserTranslation(el, tr)).catch(() => el.classList.remove('translating'));
}

function showNotice(text) {
  noticeEl.textContent = text || '';
  noticeEl.hidden = !text;
}

function showLive(text) {
  liveEl.textContent = text ? '🎤 ' + text : '';
  liveEl.hidden = !text;
}

// ---------- Speaking ----------

const synth = window.speechSynthesis || null;
let speakRun = 0;
let afterSpeaking = null;
const liveUtterances = [];

function pickVoice(code) {
  if (!synth) return null;
  const voices = synth.getVoices();
  return voices.find((v) => v.lang === code)
      || voices.find((v) => v.lang.replace('_', '-').startsWith(code.slice(0, 2)))
      || null;
}

function speakOne(text, lang) {
  return new Promise((resolve) => {
    if (!synth) { setTimeout(() => resolve('ok'), 600); return; }
    const u = new SpeechSynthesisUtterance(text);
    u.lang = I18N.speechCode[lang || 'en'];
    const voice = pickVoice(u.lang);
    if (voice) u.voice = voice;
    u.rate = 0.9;
    liveUtterances.push(u);
    const done = (result) => {
      const i = liveUtterances.indexOf(u);
      if (i >= 0) liveUtterances.splice(i, 1);
      resolve(result);
    };
    u.onend = () => done('ok');
    u.onerror = (e) => done(e.error || 'error');
    synth.speak(u);
  });
}

// Show the lines as one message and speak them. Resolves 'ok', 'cancelled' or 'blocked'.
async function speak(lines, { bubble = true } = {}) {
  const run = ++speakRun;
  if (synth) synth.cancel();
  setSpeaking(true);
  if (bubble && lines.length) addBotMessage(lines);
  let outcome = 'ok';
  for (const l of lines) {
    if (run !== speakRun) { outcome = 'cancelled'; break; }
    if (!l.say) continue;
    const result = await speakOne(l.say, l.lang || SL());
    if (result === 'not-allowed') { outcome = 'blocked'; break; }
    if (result === 'interrupted' || result === 'canceled') { outcome = 'cancelled'; break; }
  }
  if (run === speakRun) setSpeaking(false);
  else if (outcome === 'ok') outcome = 'cancelled';
  return outcome;
}

function stopSpeaking() {
  speakRun++;
  if (synth) synth.cancel();
  setSpeaking(false);
}

function setSpeaking(on) {
  state.speaking = on;
  if (!on && afterSpeaking) {
    const next = afterSpeaking;
    afterSpeaking = null;
    next();
  }
  updateMicStatus();
}

// ---------- Listening ----------

const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition || null;
let currentHear = null;

function setListening(on, lang) {
  state.listening = on;
  state.listenLang = on ? lang : null;
  micEl.classList.toggle('listening', on);
  micEl.setAttribute('aria-pressed', String(on));
  if (!on) showLive('');
  updateMicStatus();
}

function updateMicStatus(text) {
  if (text) { micStatusEl.textContent = text; return; }
  const lg = state.lang ? DL() : 'en';
  if (!state.micAvailable) micStatusEl.textContent = I18N.micOff[lg];
  else if (state.listening) micStatusEl.textContent = I18N.listening[lg] + (state.lang ? '' : ' ' + I18N.nativeName[state.listenLang]);
  else if (state.speaking || afterSpeaking || state.cycle || state.kind === 'busy') micStatusEl.textContent = I18N.wait[lg];
  else micStatusEl.textContent = I18N.tapToSpeak[lg];
}

function micUnavailable() {
  state.micAvailable = false;
  stopListening();
  micEl.classList.add('no-mic');
  showNotice(state.lang ? t('micUnavailable') : allLanguages('micUnavailable'));
  renderDock();
}

// Listen once. digits > 0: keep listening across pauses until that many digits are
// heard or the person pauses. free: keep listening across pauses until they pause.
// Gives up after CONFIG.silenceMs of silence.
function hear({ lang, digits = 0, free = false, alternatives = 3 }) {
  return new Promise((resolve) => {
    if (!Recognition) { resolve({ status: 'blocked' }); return; }
    const continuous = digits > 0 || free;
    const rec = new Recognition();
    rec.lang = I18N.speechCode[lang];
    rec.maxAlternatives = alternatives;
    rec.continuous = continuous;
    rec.interimResults = continuous;

    let finals = [];
    let finalConf = [];
    let interim = '';
    let alts = [];
    let confidence = null;
    let problem = null;
    let idleTimer = null;
    let silenceTimer = null;
    let heardSomething = false;
    let stopped = false;

    const stop = () => { if (!stopped) { stopped = true; try { rec.stop(); } catch (e) { /* already stopped */ } } };
    const textSoFar = () => (finals.join(' ') + ' ' + interim).trim();

    rec.onstart = () => {
      setListening(true, lang);
      silenceTimer = setTimeout(() => {
        if (heardSomething) return;
        problem = 'nothing';
        try { rec.abort(); } catch (e) { /* ended */ }
      }, CONFIG.silenceMs);
    };

    rec.onresult = (event) => {
      heardSomething = true;
      clearTimeout(silenceTimer);
      if (!continuous) {
        const r = event.results[0];
        alts = Array.from(r).map((a) => a.transcript);
        confidence = r[0].confidence;
        return;
      }
      finals = []; finalConf = []; interim = '';
      for (let i = 0; i < event.results.length; i++) {
        const r = event.results[i];
        if (r.isFinal) { finals.push(r[0].transcript); finalConf.push(r[0].confidence); } else interim += r[0].transcript;
      }
      const text = textSoFar();
      if (!(state.spec && state.spec.sensitive)) showLive(text);
      if (digits) {
        state.preview = parseSpokenNumber(text).digits;
        renderCards();
        if (parseSpokenNumber(finals.join(' ')).digits.length >= digits) { stop(); return; }
      }
      clearTimeout(idleTimer);
      idleTimer = setTimeout(stop, CONFIG.idleMs);
    };

    rec.onerror = (event) => {
      const e = event.error;
      if (e === 'not-allowed' || e === 'service-not-allowed' || e === 'audio-capture') problem = 'blocked';
      else if (e === 'network') problem = 'network';
      else if (e === 'aborted') problem = problem || 'cancelled';
      else if (e === 'no-speech' || e === 'no-match') problem = 'nothing';
      else problem = 'error';
    };

    rec.onend = () => {
      clearTimeout(idleTimer);
      clearTimeout(silenceTimer);
      if (currentHear && currentHear.rec === rec) currentHear = null;
      setListening(false);
      const text = continuous ? textSoFar() : (alts[0] || '').trim();
      if (continuous) {
        const known = finalConf.filter((c) => c > 0);
        confidence = known.length ? Math.min(...known) : null;
      }
      if (problem === 'cancelled' || problem === 'blocked' || problem === 'network') resolve({ status: problem });
      else if (text) resolve({ status: 'ok', text, alternatives: continuous ? [text] : alts, confidence });
      else resolve({ status: problem || 'nothing' });
    };

    currentHear = { rec, cancel: () => { problem = 'cancelled'; try { rec.abort(); } catch (e) { /* ended */ } } };
    try { rec.start(); } catch (err) { currentHear = null; resolve({ status: 'error' }); }
  });
}

let langCycleRun = 0;

function stopListening() {
  langCycleRun++;
  state.cycle = false;
  afterSpeaking = null;
  if (currentHear) currentHear.cancel();
  setListening(false);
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

function goBack() {
  if (state.returnTo) { const r = state.returnTo; state.returnTo = null; r(); return; }
  const top = state.history[state.history.length - 1];
  if (top && state.spec !== state.checkpointSpec) { top.fn(); return; }
  if (state.history.length <= 1) { present(state.kind, state.spec, { before: [S('firstQuestion')] }); return; }
  state.history.pop();
  state.history[state.history.length - 1].fn();
}

async function present(kind, spec, { before = [], instead = null } = {}) {
  stopListening();
  const run = ++flowRun;
  const prev = state.spec;
  if (spec !== prev) state.tries = 0;
  if (!prev || !spec.field || spec.field !== prev.field || kind === 'spell') state.fallbackShown = false;
  state.kind = kind;
  state.spec = spec;
  if (state.atCheckpoint === run) state.checkpointSpec = spec;
  if (kind === 'value') state.valueSpec = spec;
  state.preview = '';
  state.typed = '';
  if (state.micAvailable) showNotice('');
  render();
  const outcome = await speak([...before, ...(instead || (spec.ask ? spec.ask() : []))]);
  if (run !== flowRun) return;
  if (kind === 'info') { if (outcome !== 'cancelled') spec.then(); return; }
  if (outcome === 'cancelled') return;
  listenNow();
}

function retryValue(messageLine) {
  present('value', state.valueSpec, { instead: [messageLine, ...state.valueSpec.ask()] });
}

async function listenNow() {
  const spec = state.spec;
  const kind = state.kind;
  if (!spec || kind === 'info' || kind === 'busy' || kind === 'language') return;
  if (!state.micAvailable) { renderDock(); return; }
  if (state.speaking) { afterSpeaking = listenNow; updateMicStatus(); return; }
  const run = flowRun;
  const lang = kind === 'spell' && spec.mode !== 'digits' ? 'en' : SL();
  const res = await hear({ lang, digits: kind === 'value' && spec.digits ? spec.digits : 0, free: kind === 'ai' });
  if (run !== flowRun) return;
  if (res.status === 'nothing' || res.status === 'error') { failedTry(); return; }
  if (res.status === 'blocked') { micUnavailable(); return; }
  if (res.status === 'network') { showNotice(t('needsInternet')); state.fallbackShown = true; renderDock(); return; }
  if (res.status !== 'ok') return;
  onUserInput(res.text, res.alternatives, res.confidence);
}

async function failedTry() {
  state.tries++;
  state.preview = '';
  renderCards();
  const run = flowRun;
  if (state.tries >= CONFIG.maxTries) {
    state.fallbackShown = true;
    renderDock();
    if (!$('fallback-keypad').hidden) $('key-done').focus(); else inputEl.focus();
    await speak([S('couldNotHear'), S('useKeypad')]);
    return;
  }
  const outcome = await speak([S('couldNotHear')]);
  if (run !== flowRun || outcome === 'cancelled') return;
  listenNow();
}

// Something the person said or typed.
function onUserInput(text, alternatives, confidence, { typed = false } = {}) {
  const spec = state.spec;
  const kind = state.kind;
  if (kind === 'language') {
    addUserMessage(text);
    const lang = matchLanguage(text);
    if (lang) chooseLanguage(lang); else showNotice(allLanguages('notUnderstood'));
    return;
  }
  if (!spec || kind === 'info' || kind === 'busy') return;
  const sensitive = Boolean(spec.sensitive);
  const el = addUserMessage(text, { sensitive });
  if (kind === 'ai') {
    if (matchCommand(text) === 'repeat') { present('ai', spec); return; }
    aiFormStep(text, { confidence, bubble: el });
    return;
  }
  if (!sensitive) translateUserMessage(el, text);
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
    present('confirm', spec, { instead: [S('sayYesNo')] });
    return;
  }

  if (kind === 'choice') {
    const pick = matchOption(alternatives, spec.options);
    if (pick) {
      if (pick.click) { present('choice', spec, { instead: [S('pleaseTapPhoto')] }); return; }
      if (low) { checkHeard(pick.label, () => spec.onPick(pick.id)); return; }
      spec.onPick(pick.id);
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
      : S('choiceNotUnderstood', { options: spec.options.map((o) => o.label).join(', ') });
    present('choice', spec, { instead: [line] });
    return;
  }

  if (kind === 'spell') { handleSpell(text); return; }

  if (kind === 'tap') {
    const cmd = matchCommand(text);
    if (cmd) { runCommand(cmd); return; }
    present('tap', spec, { instead: [S('pleaseTapConfirm')] });
    return;
  }

  if (kind === 'value') {
    const cmd = matchCommand(text);
    if (cmd) { runCommand(cmd); return; }
    spec.onValue(text, { low });
  }
}

function answerConfirm(answer, spec = state.spec) {
  if (state.kind !== 'confirm' || state.spec !== spec) return;
  if (answer === 'yes') spec.onYes();
  else spec.onNo();
}

function runCommand(cmd) {
  const spec = state.spec;
  const kind = state.kind;
  if (!spec || kind === 'language' || kind === 'busy') return;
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
    ask: () => [S(spell.mode === 'digits' ? 'spellStartDigits' : 'spellStartLetters')],
    help: spell.mode === 'digits' ? 'spellStartDigits' : 'spellStartLetters',
  });
}

const DONE_WORDS = [...I18N.doneWords, 'ho gaya', 'hogaya', 'bas', 'khatam', 'aipoyindi', 'ayipoyindi'];
const DELETE_WORDS = [...I18N.deleteWords, 'mitao', 'hatao', 'teeseyi', 'tolaginchu'];

const spellShown = () => (state.spec && state.spec.sensitive ? 'X'.repeat(state.spellBuffer.length) : state.spellBuffer.replace(/ /g, '␣'));

function echoSpell(line) {
  const buf = spellShown() || '…';
  present('spell', state.spec, { instead: [mk(line.say, line.show + ' — ' + buf, line.orig + ' — ' + buf)] });
}

function handleSpell(text) {
  const spec = state.spec;
  const words = wordsOf(text);
  if (hasAny(words, DONE_WORDS)) { finishSpell(); return; }
  if (hasAny(words, DELETE_WORDS)) {
    state.spellBuffer = state.spellBuffer.slice(0, -1);
    renderDock();
    echoSpell(S('spellDeleted'));
    return;
  }
  const cmd = matchCommand(text);
  if (cmd && cmd !== 'spell') { runCommand(cmd); return; }
  const item = parseSpellItem(text, spec.mode);
  if (!item) { echoSpell(S('spellNotUnderstood')); return; }
  addSpellItem(item);
}

function addSpellItem(item) {
  const spec = state.spec;
  state.spellBuffer += item;
  renderDock();
  if (spec.maxLen && state.spellBuffer.length >= spec.maxLen) { finishSpell(); return; }
  if (item === ' ') echoSpell(S('spellSpace'));
  else if (/\d/.test(item)) echoSpell(mk(I18N.digitWords[SL()][Number(item)], item, item));
  else echoSpell(mk(item, item, item));
}

function finishSpell() {
  const spec = state.spec;
  const value = state.spellBuffer.trim();
  if (!value) { echoSpell(S('spellEmpty')); return; }
  state.spellBuffer = '';
  spec.onDone(value);
}

function offerSpell(spell, otherwise) {
  present('confirm', {
    field: spell.field,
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

// ---------- Language ----------

async function listenForLanguage() {
  if (!state.micAvailable) return;
  if (state.speaking) { afterSpeaking = listenForLanguage; updateMicStatus(); return; }
  const run = ++langCycleRun;
  state.cycle = true;
  showNotice('');
  for (let i = 0; i < I18N.order.length; i++) {
    const lang = I18N.order[i];
    if (i > 0) {
      const outcome = await speak([mk(I18N.sayAgain[lang], I18N.sayAgain[lang], '', lang)]);
      if (run !== langCycleRun || outcome !== 'ok') return;
    }
    const res = await hear({ lang, alternatives: 5 });
    if (run !== langCycleRun) return;
    if (res.status === 'ok') {
      const match = res.alternatives.map(matchLanguage).find(Boolean);
      if (match) { state.cycle = false; addUserMessage(res.text); chooseLanguage(match); return; }
    } else if (res.status === 'blocked') {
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
  if (state.micAvailable) showNotice(''); else showNotice(t('micUnavailable'));
  state.history = [];
  // "हिन्दी चुनी गई।" is said and shown in the chosen language; in another reading
  // language the message just shows the language name with a tick.
  const selected = DL() === lang ? I18N.languageSelected[lang] : I18N.nativeName[lang] + ' ✓';
  greet([mk(I18N.languageSelected[lang], selected, I18N.languageSelected[lang])]);
}

function askLanguage() {
  return speak(I18N.order.map((lang) => mk(I18N.askLanguage[lang], I18N.askLanguage[lang], '', lang)));
}

// ---------- Start ----------

function greet(before = []) {
  checkpoint('task', greet);
  present('choice', {
    id: 'greet',
    ask: () => [S('greeting')],
    options: [
      { id: 'bill', label: t('taskBill'), words: I18N.taskWords.bill },
      { id: 'paper', label: t('taskPaper'), words: I18N.taskWords.paper },
    ],
    helpLine: () => S('taskNotUnderstood'),
    onPick: (id) => (id === 'bill' ? openBill() : askPaper()),
    onUnmatched: intentFromAi,
  }, { before });
}

// Words that match neither task: let the AI work out what the person wants.
async function intentFromAi(text) {
  const spec = state.spec;
  if (!aiEnabled()) { present('choice', spec, { instead: [S('taskNotUnderstood')] }); return; }
  stopListening();
  const run = ++flowRun;
  state.kind = 'busy';
  renderDock();
  const thinking = addThinking();
  try {
    const r = await aiIntent(text, SL(), DL());
    thinking.remove();
    if (run !== flowRun) return;
    if (r.intent === 'bill') openBill();
    else if (r.intent === 'form') askPaper();
    else present('choice', spec, { instead: [mk(r.reply_spoken, r.reply_display, r.reply_spoken)] });
  } catch (e) {
    thinking.remove();
    if (run === flowRun) present('choice', spec, { instead: [S('taskNotUnderstood')] });
  }
}

// ---------- Bill: name, consumer number, mobile number ----------

let billEls = null;

function addBillCard() {
  const card = addCard('bill-card');
  card.innerHTML = `
    <div class="paid-banner" role="status" hidden></div>
    <h2></h2>
    <dl class="fields">
      <div class="field" data-field="name"><dt></dt><dd></dd></div>
      <div class="field" data-field="consumer"><dt></dt><dd class="digits"></dd></div>
      <div class="field" data-field="mobile"><dt></dt><dd class="digits"></dd></div>
      <div class="field" data-field="login" hidden><dt></dt>
        <dd><span class="login-user"></span><span class="pw-row"><span class="pw-label"></span> <span class="password-dots" role="img"></span></span></dd></div>
      <div class="field" data-field="amount"><dt></dt><dd></dd></div>
    </dl>`;
  billEls = card;
  renderBill();
}

function openBill() {
  state.bill = freshBill();
  state.fails = {};
  addBillCard();
  askName([S('formOpened')]);
}

function confirmText({ field, spoken, shown, low, before = [], onYes, onNo }) {
  const q = (lang, v) => (low ? fl('didYouSay', { value: v }, lang) : v + '\n' + tl('isRight', lang));
  const line = mk(low ? fl('didYouSay', { value: spoken }, SL()) : spoken + '. ' + tl('isRight', SL()), q(DL(), shown), q(SL(), shown));
  present('confirm', { field, ask: () => [line], onYes, onNo, help: 'helpConfirm' }, { before });
}

// Read a number back one digit at a time (aloud), then ask "Is this right?".
function confirmDigits({ field, digits, low, before = [], onYes, onNo, shown }) {
  const display = shown || groupDigits(digits);
  const question = (lang) => (low ? fl('didYouSay', { value: display }, lang) : tl('isRight', lang));
  const head = (lang) => tl('iHeard', lang) + ' ' + display + '\n' + question(lang);
  present('confirm', {
    field,
    ask: () => [
      mk(tl('iHeard', SL()), head(DL()), head(SL())),
      ...digits.split('').map((d) => mk(I18N.digitWords[SL()][Number(d)], '', '')),
      mk(question(SL()), '', ''),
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
  checkpoint('name', askName);
  present('value', {
    field: 'name',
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
      if (!name) { retryValue(S('emptyAnswer')); return; }
      acceptName(name, toEnglishLetters(name), low);
    },
  }, { before });
}

function acceptName(heard, english, low, before = []) {
  state.bill.nameHeard = heard;
  state.bill.name = english;
  confirmText({
    field: 'name', spoken: heard, shown: english, low, before,
    onYes: () => afterBillField('name'),
    onNo: () => {
      state.bill.name = ''; state.bill.nameHeard = '';
      if (rejected('name') >= 2) offerSpell(nameSpell(), () => askName([S('okay')]));
      else askName([S('okay')]);
    },
  });
}

function askConsumer(before = []) { checkpoint('consumer', askConsumer); present('value', numberSpec('consumer'), { before }); }
function askMobile(before = []) { checkpoint('mobile', askMobile); present('value', numberSpec('mobile'), { before }); }
const askBillNumber = (field) => (field === 'consumer' ? askConsumer : askMobile);
const numberLabel = (field) => (lang) => {
  const label = tl(field === 'consumer' ? 'fieldConsumer' : 'fieldMobile', lang);
  return lang === 'en' ? label.toLowerCase() : label;
};
const numberSpell = (field) => ({ mode: 'digits', maxLen: 10, field, onDone: (d) => takeNumber(field, d, false) });

function numberSpec(field) {
  return {
    field,
    digits: 10,
    required: true,
    help: 'helpNumber',
    ask: () => [S(field === 'consumer' ? 'askConsumer' : 'askMobile'), ...savedHintLine(field)],
    spell: numberSpell(field),
    onValue: (text, { low }) => {
      const { digits } = parseSpokenNumber(text);
      if (!digits && isSavedRequest(text, field)) {
        takeNumber(field, savedValue(field), false, [S('usingSaved', { label: I18N[field === 'consumer' ? 'fieldConsumer' : 'fieldMobile'] })]);
        return;
      }
      if (!digits) { retryValue(S('noDigits')); return; }
      takeNumber(field, digits, low);
    },
  };
}

function takeNumber(field, digits, low, before = []) {
  if (digits.length !== 10) {
    if (state.kind === 'spell') state.valueSpec = numberSpec(field);
    retryValue(S('lengthWrong', { n: digits.length, m: 10, label: numberLabel(field) }));
    return;
  }
  if (field === 'mobile' && !validateMobile(digits)) { retryValue(S('mobileStart')); return; }
  state.bill[field] = digits;
  renderBill();
  confirmDigits({
    field, digits, low, before,
    onYes: () => afterBillField(field),
    onNo: () => {
      if (rejected(field) >= 2) offerSpell(numberSpell(field), () => askWhichPart(field));
      else askWhichPart(field);
    },
  });
}

function askWhichPart(field) {
  present('choice', {
    field,
    ask: () => [S('whichPart')],
    help: 'helpChoice',
    options: [
      { id: 'first', label: t('partFirst'), words: I18N.partWords.first },
      { id: 'last', label: t('partLast'), words: I18N.partWords.last },
      { id: 'all', label: t('partAll'), words: I18N.partWords.all },
    ],
    onPick: (id) => {
      if (id === 'all') { state.bill[field] = ''; renderBill(); askBillNumber(field)([S('okay')]); return; }
      askPart(field, id);
    },
  });
}

function askPart(field, part) {
  const old = state.bill[field];
  const take = (digits, low) => {
    if (digits.length !== 5) { retryValue(S('lengthWrong', { n: digits.length, m: 5, label: I18N.partLabel })); return; }
    takeNumber(field, part === 'first' ? digits + old.slice(5) : old.slice(0, 5) + digits, low);
  };
  present('value', {
    field,
    digits: 5,
    help: 'helpNumber',
    ask: () => [S(part === 'first' ? 'askPartFirst' : 'askPartLast')],
    spell: { mode: 'digits', maxLen: 5, field, onDone: (d) => take(d, false) },
    onValue: (text, { low }) => {
      const { digits } = parseSpokenNumber(text);
      if (!digits) { retryValue(S('noDigits')); return; }
      take(digits, low);
    },
  });
}

// ---------- Bill: login ----------

const loginLabel = (key, lang = DL()) => (I18N.loginLabels[key] ? I18N.loginLabels[key][lang] : key);

function askLogin(before = []) {
  const logins = getLogins();
  if (!logins.length) { askReview(before); return; }
  checkpoint('login', askLogin);
  const labels = (lang) => logins.map((l) => loginLabel(l.key, lang)).join(', ');
  const spec = {
    field: 'login',
    ask: () => [S('askLogin', { labels })],
    help: 'helpChoice',
    options: logins.map((l) => ({ id: l.key, label: loginLabel(l.key), words: I18N.loginLabelWords[l.key] || [l.key] }))
      .concat([{ id: 'none', label: t('noLogin'), words: [] }]),
    onPick: (id) => (id === 'none' ? skipLogin() : askLoginTap(id)),
    onYesNo: (yn) => {
      if (yn === 'no') skipLogin();
      else if (logins.length === 1) askLoginTap(logins[0].key);
      else present('choice', { ...spec, ask: () => [S('whichLogin', { labels })] });
    },
    onSkip: () => skipLogin(),
  };
  present('choice', spec, { before });
}

function skipLogin() {
  state.bill.login = null;
  askReview([S('loginSkipped')]);
}

function askLoginTap(key) {
  const card = addCard('tap-card');
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'fingerprint';
  btn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 2a9 9 0 0 0-9 9v2h2v-2a7 7 0 0 1 14 0v3h2v-3a9 9 0 0 0-9-9zm0 4a5 5 0 0 0-5 5v4h2v-4a3 3 0 0 1 6 0v6h2v-6a5 5 0 0 0-5-5zm-1 5v9h2v-9h-2z"/></svg><span></span><small></small>';
  btn.querySelector('span').textContent = t('confirmButton') + ' — ' + loginLabel(key);
  btn.querySelector('small').textContent = t('fingerprintNote');
  card.append(btn);
  const spec = {
    field: 'login',
    loginKey: key,
    ask: () => [S('loginTap', { label: (lang) => loginLabel(key, lang) })],
    help: 'pleaseTapConfirm',
    onTap: () => fillLogin(key),
  };
  btn.addEventListener('click', () => {
    if (state.kind !== 'tap' || state.spec !== spec) return;
    btn.disabled = true;
    stopListening();
    stopSpeaking();
    addUserMessage('✓ ' + t('confirmButton'));
    spec.onTap();
  });
  present('tap', spec);
}

function fillLogin(key) {
  const login = getLogins().find((l) => l.key === key);
  if (!login) { askLogin(); return; }
  // Only the username and the length are used; storage holds no password, only a hash.
  state.bill.login = { key, username: login.username, length: login.secret.length };
  renderBill();
  askReview([S('loginFilled', { label: (lang) => loginLabel(key, lang) })]);
}

// ---------- Bill: review, pay, save ----------

function askReview(before = []) {
  checkpoint('review', askReview);
  const b = state.bill;
  const row = (labelKey, spokenValue, shownValue) => mk(
    fl('reviewLine', { label: I18N[labelKey], value: spokenValue }, SL()),
    fl('reviewLine', { label: I18N[labelKey], value: shownValue }, DL()) + '\n',
    fl('reviewLine', { label: I18N[labelKey], value: shownValue }, SL()) + '\n',
  );
  present('confirm', {
    field: 'review',
    ask: () => [
      mk(tl('reviewIntro', SL()), tl('reviewIntro', DL()) + '\n', tl('reviewIntro', SL()) + '\n'),
      row('fieldName', b.nameHeard || b.name, b.name),
      row('fieldConsumer', digitWordsOf(b.consumer, SL()), groupDigits(b.consumer)),
      row('fieldMobile', digitWordsOf(b.mobile, SL()), groupDigits(b.mobile)),
      row('fieldAmount', tl('amountSpoken', SL()), tl('amountShown', DL())),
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
      id: f, label: t({ name: 'fieldName', consumer: 'fieldConsumer', mobile: 'fieldMobile' }[f]), words: I18N.fieldWords[f],
    })),
    onPick: (id) => {
      state.returnTo = askReview;
      ({ name: askName, consumer: askConsumer, mobile: askMobile })[id]([S('okay')]);
    },
  });
}

function pay() {
  state.bill.paid = true;
  state.history = [];
  renderBill();
  present('info', { ask: () => [S('paid')], then: askSave });
}

function askSave() {
  checkpoint('save', askSave);
  const b = state.bill;
  present('confirm', {
    ask: () => [S('askSave')],
    help: 'helpConfirm',
    onYes: () => { saveDetails({ name: b.name, consumer: b.consumer, mobile: b.mobile }); finish([S('savedDone')]); },
    onNo: () => finish([S('notSaved')]),
    onSkip: () => finish([S('notSaved')]),
  });
}

function finish(before = []) {
  state.history = [];
  checkpoint('done', () => finish());
  present('choice', {
    id: 'done',
    ask: () => [S('allDone')],
    help: 'helpChoice',
    options: [
      { id: 'paper', label: t('taskPaper'), words: I18N.taskWords.paper },
      { id: 'bill', label: t('taskBill'), words: I18N.taskWords.bill },
      { id: 'again', label: t('startAgain'), words: ['start', 'again', 'new', 'शुरू', 'फिर', 'नया', 'మొదలు', 'మళ్ళీ', 'కొత్త'] },
    ],
    onPick: (id) => {
      state.history = [];
      if (id === 'paper') { checkpoint('task', greet); askPaper(); return; }
      if (id === 'bill') { checkpoint('task', greet); openBill(); return; }
      greet();
    },
  }, { before });
}

// ---------- Paper forms: getting the photo ----------

let photoUrl = null;
const photoMessages = [];

function clearPhoto() {
  const p = state.paper;
  if (p) {
    if (p.source && p.source.tagName === 'IMG') p.source.src = '';
    p.source = null;
    p.pdfBase64 = null;
    if (p.pdfUrl) { URL.revokeObjectURL(p.pdfUrl); p.pdfUrl = null; }
  }
  if (photoUrl) { URL.revokeObjectURL(photoUrl); photoUrl = null; }
  $('file-camera').value = '';
  $('file-upload').value = '';
  // Remove every copy of the photo from the chat.
  for (const el of photoMessages.splice(0)) {
    const img = el.querySelector('img');
    if (img) { img.src = ''; img.remove(); }
    el.querySelector('.msg-main').textContent = t('photoDeletedBubble');
  }
  document.querySelectorAll('.overlay-wrap').forEach((w) => { w.textContent = t('photoDeletedBubble'); });
  document.querySelectorAll('.pdf-link').forEach((a) => { a.removeAttribute('href'); a.textContent = t('photoDeletedBubble'); a.classList.add('gone'); });
}

function addPhotoMessage(src, caption) {
  const el = addMessage('user', caption || '');
  const img = document.createElement('img');
  img.className = 'thumb';
  img.alt = caption || t('plusLabel');
  img.addEventListener('load', scrollChat, { once: true });   // it grows the chat after it loads
  img.src = src;
  el.prepend(img);
  photoMessages.push(el);
  return el;
}

function newPaper(source, isSample) {
  return {
    source, isSample, isPdf: false, pdfBase64: null, form: null, answers: {}, shown: {}, boxChecked: {},
    skipped: new Set(), asked: [], index: -1, forWhom: 'me', mock: false, ai: false, chat: [], pdfUrl: null,
  };
}

function askPaper(before = []) {
  checkpoint('paper', askPaper);
  clearPhoto();
  state.paper = null;
  const spec = {
    id: 'paper',
    ask: () => [S('askPaperChat')],
    helpLine: () => S('askPaperChat'),
    options: [
      { id: 'camera', label: t('menuCamera'), click: () => $('file-camera').click() },
      { id: 'upload', label: t('menuUpload'), click: () => $('file-upload').click() },
      { id: 'sample', label: t('useSample'), words: I18N.sampleWords },
    ],
    notUnderstood: () => S('pleaseTapPhoto'),
    onPick: () => useSample(),
    onYesNo: (yn) => (yn === 'no' ? goBack() : present('choice', spec, { instead: [S('pleaseTapPhoto')] })),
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
  closePlusMenu();
  if (!file || !state.lang) return;
  stopListening();
  stopSpeaking();
  clearPhoto();
  state.history = [{ key: 'task', fn: greet }];
  if (file.type === 'application/pdf') {
    addUserMessage('📄 ' + file.name);
    if (!aiEnabled()) { askPaper([S('pdfNeedsKey')]); return; }
    const p = newPaper(null, false);
    p.isPdf = true;
    p.pdfBase64 = await fileToBase64(file);
    state.paper = p;
    askConsent();
    return;
  }
  photoUrl = URL.createObjectURL(file);
  const img = new Image();
  img.src = photoUrl;
  try { await img.decode(); } catch (e) { askPaper([S('readFailed')]); return; }
  addPhotoMessage(photoUrl);
  usePhoto(img, false);
}

function useSample() {
  closePlusMenu();
  if (!state.lang) return;
  if (state.kind !== 'choice' || state.spec.id !== 'paper') state.history = [{ key: 'task', fn: greet }];
  clearPhoto();
  const c = drawSampleForm();
  addPhotoMessage(c.toDataURL('image/jpeg', 0.6), t('useSample'));
  usePhoto(c, true);
}

function usePhoto(source, isSample) {
  state.paper = newPaper(source, isSample);
  const q = checkPhotoQuality(source);
  if (!q.ok) {
    present('choice', {
      ask: () => [S('blurTip')],
      help: 'helpChoice',
      options: [
        { id: 'retake', label: t('retake'), words: I18N.retakeWords },
        { id: 'anyway', label: t('useAnyway'), words: I18N.anywayWords },
      ],
      onPick: (id) => (id === 'retake' ? askPaper() : askConsent()),
    });
    return;
  }
  askConsent();
}

function askConsent() {
  present('confirm', {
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
  renderDock();
  speak([S('reading')]);
  const p = state.paper;
  let form;
  try {
    if (p.isSample) {
      form = mockReadForm();
    } else if (aiEnabled()) {
      form = await aiReadForm(p.isPdf ? { pdfBase64: p.pdfBase64 } : p.source, SL(), DL());
      p.pdfBase64 = null;   // no longer needed
    } else {
      // The demo reader does not read the person's photo: delete it now and put the
      // answers on the sample form the boxes belong to.
      form = mockReadForm();
      clearPhoto();
      p.source = drawSampleForm();
      p.mock = true;
    }
  } catch (e) {
    console.warn(e);
    if (run === flowRun) askPaper([S('readFailed')]);
    return;
  }
  if (run !== flowRun) return;
  if (!form.readable || !form.fields.length) { askPaper([S('blurTip')]); return; }
  p.form = form;
  p.ai = aiEnabled() && !p.mock;
  addPaperCard();
  askFormTitle(p.mock ? [S('mockNotice')] : []);
}

const formTitle = (lang = DL()) => inLang(state.paper.form.title_local, lang) || state.paper.form.title;

function askFormTitle(before = []) {
  checkpoint('formTitle', askFormTitle);
  present('confirm', {
    ask: () => [S('askFormIs', { title: (lang) => formTitle(lang) })],
    help: 'helpConfirm',
    onYes: () => askPurpose(),
    onNo: () => present('value', {
      field: 'title',
      ask: () => [S('askFormName')],
      onValue: (text) => {
        state.paper.form.title_local = { [SL()]: text, [DL()]: text, en: text };
        renderPaperForm();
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
      { id: 'me', label: t('forMe'), words: I18N.purposeWords.me },
      { id: 'other', label: t('forOther'), words: I18N.purposeWords.other },
    ],
    onPick: (id) => {
      state.paper.forWhom = id;
      if (state.paper.ai) aiFormStep('');
      else askField(0);
    },
  }, { before });
}

// ---------- Paper forms: the AI asks the questions ----------

const fieldById = (id) => state.paper && state.paper.form.fields.find((f) => f.id === id);
const fieldIndex = (f) => state.paper.form.fields.indexOf(f);
const isBlankType = (f) => f.type === 'signature' || f.type === 'photo';

function markAsked(id) {
  const p = state.paper;
  if (!p.asked.includes(id)) p.asked.push(id);
}

// What the AI sees of the answers: sensitive numbers never leave the phone.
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

// Check a value the AI wants to fill. Returns { ok, value, shown } or { ok: false, reason }.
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

// One turn of the form-filling conversation.
async function aiFormStep(userText, { confidence = null, bubble = null, notes = [], retried = false } = {}) {
  const p = state.paper;
  if (!p || !p.form) return;
  stopListening();
  stopSpeaking();
  const run = ++flowRun;
  state.kind = 'busy';
  state.spec = { id: 'ai-busy' };
  renderDock();
  const thinking = addThinking();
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
    thinking.remove();
    if (run !== flowRun) return;
    p.ai = false;
    const i = p.form.fields.findIndex((f) => !isBlankType(f) && !p.answers[f.id] && !p.skipped.has(f.id));
    askField(i < 0 ? p.form.fields.length : i, [S('aiError')]);
    return;
  }
  thinking.remove();
  if (run !== flowRun) return;
  if (bubble && r.user_message_display) setUserTranslation(bubble, r.user_message_display);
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
  renderPaperForm();
  if (appNotes.length && !retried) { aiFormStep('', { notes: appNotes, retried: true }); return; }
  p.chat.push({ from: 'assistant', text: r.reply_spoken });

  const reply = mk(r.reply_spoken, r.reply_display, r.reply_spoken);
  const awaiting = fieldById(r.awaiting_field_id);
  if (awaiting) markAsked(awaiting.id);
  if (r.done) { present('info', { ask: () => [reply], then: showOverlay }); return; }
  if (awaiting && isSensitive(awaiting)) { askFieldValue(fieldIndex(awaiting), [], { instead: [reply] }); return; }
  present('ai', { id: 'ai', field: awaiting ? awaiting.id : null, ask: () => [reply], quickReplies: r.quick_replies || [] });
}

// After a box the app handled itself (a sensitive number, a skip, a blank box).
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

// ---------- Paper forms: the app asks the questions (no AI) ----------

const fieldLabel = (f) => (lang) => inLang(f.label_local, lang) || f.label;
const optionLabels = (f, lang) => (f.options_local ? inLang(f.options_local, lang) : f.options) || f.options;
const DIGIT_TYPES = { phone: 10, aadhaar: 12, account: 18, number: 0 };

function askField(i, before = []) {
  const p = state.paper;
  const fields = p.form.fields;
  if (i >= fields.length) { showOverlay(before); return; }
  const f = fields[i];
  p.index = i;

  if (isBlankType(f)) {
    p.answers[f.id] = '';
    present('info', {
      field: f.id,
      ask: () => [...before, S(f.type === 'signature' ? 'signatureBlank' : 'photoBlank')],
      then: () => askField(i + 1),
    });
    return;
  }

  checkpoint('field:' + f.id, () => askField(i));
  markAsked(f.id);

  if (f.confidence < CONFIG.minConfidence && !p.boxChecked[f.id]) {
    present('confirm', {
      field: f.id,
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
  renderPaperForm();
  afterPaperField(i, [S(f.required ? 'requiredSkipped' : 'fieldSkipped')]);
}

function askFieldValue(i, before = [], { instead = null } = {}) {
  const p = state.paper;
  const f = p.form.fields[i];
  const label = fieldLabel(f);
  const help = (lang) => inLang(f.help_local, lang) || '';
  const lines = (key, vars) => () => [...(help(SL()) ? [mk(help(SL()), help(DL()), help(SL()))] : []), S(key, vars)];
  const common = {
    field: f.id,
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
      onPick: (k) => { p.answers[f.id] = f.options[Number(k)]; p.shown[f.id] = labelsShown[Number(k)]; renderPaperForm(); afterPaperField(i); },
    }, opts);
    return;
  }

  if (f.type === 'checkbox') {
    present('confirm', {
      ...common,
      ask: lines('askFieldCheck', { label }),
      onYes: () => { p.answers[f.id] = '✓'; p.shown[f.id] = t('yes'); renderPaperForm(); afterPaperField(i); },
      onNo: () => { p.answers[f.id] = ''; p.shown[f.id] = t('no'); renderPaperForm(); afterPaperField(i); },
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
  const lengthLine = (n, m) => S('lengthWrong', { n, m, label: (lang) => (lang === 'en' ? label(lang).toLowerCase() : label(lang)) });
  let value;
  let spoken;
  let digitsReadBack = false;

  if (f.type in DIGIT_TYPES) {
    const d = parseSpokenNumber(raw).digits;
    if (!d) { retry(S('noDigits')); return; }
    if (f.type === 'phone') {
      if (d.length !== 10) { retry(lengthLine(d.length, 10)); return; }
      if (!validateMobile(d)) { retry(S('mobileStart')); return; }
    } else if (f.type === 'aadhaar') {
      if (d.length !== 12) { retry(lengthLine(d.length, 12)); return; }
      if (!validateAadhaar(d)) { retry(S('aadhaarInvalid')); return; }
    } else if (f.type === 'account' && (d.length < 9 || d.length > 18)) {
      retry(lengthLine(d.length, '9–18'));
      return;
    }
    value = d;
    digitsReadBack = true;
  } else if (f.type === 'date') {
    value = parseSpokenDate(raw);
    if (!value) { retry(S('dateInvalid')); return; }
    spoken = value;
  } else if (f.type === 'pan') {
    value = parseLettersAndDigits(raw);
    if (!validatePan(value)) {
      if (state.kind !== 'spell' && rejected(f.id) >= 2) { offerSpell(state.valueSpec.spell, () => askFieldValue(i)); return; }
      retry(S('panInvalid'));
      return;
    }
    spoken = value.split('').join(' ');
  } else {
    const text = String(raw || '').trim();
    if (!text) { retry(S('emptyAnswer')); return; }
    value = toEnglishLetters(text);
    spoken = text;
  }

  const sensitive = isSensitive(f);
  // On screen, Aadhaar, PAN and account numbers are masked even while checking them;
  // they are read aloud in full so the person can check by ear.
  const shownNow = sensitive ? maskValue(value, f.type) : digitsReadBack ? groupDigits(value) : value;
  const onYes = () => { p.answers[f.id] = value; p.shown[f.id] = shownNow; p.skipped.delete(f.id); renderPaperForm(); afterPaperField(i); };
  const onNo = () => {
    const spell = { mode: digitsReadBack || f.type === 'date' ? 'digits' : f.type === 'pan' ? 'mixed' : 'letters', field: f.id, onDone: (v) => takeFieldValue(i, v, false) };
    if (rejected(f.id) >= 2) offerSpell(spell, () => askFieldValue(i, [S('okay')]));
    else askFieldValue(i, [S('okay')]);
  };
  if (digitsReadBack) confirmDigits({ field: f.id, digits: value, low, onYes, onNo, shown: shownNow });
  else confirmText({ field: f.id, spoken, shown: shownNow, low, onYes, onNo });
}

// ---------- Paper forms: the filled form ----------

function displayAnswer(f) {
  const p = state.paper;
  if (!p.answers[f.id]) return '';
  if (isSensitive(f)) return maskValue(p.answers[f.id], f.type);
  return p.shown[f.id] || p.answers[f.id];
}

function addOverlayCard() {
  const p = state.paper;
  const card = addCard('overlay-card');
  const wrap = document.createElement('div');
  wrap.className = 'overlay-wrap';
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
  card.append(wrap);
  return card;
}

function showOverlay(before = []) {
  const p = state.paper;
  checkpoint('overlay', showOverlay);
  if (!p.isPdf && p.source) addOverlayCard();
  present('confirm', {
    id: 'overlay',
    ask: () => [S(p.isPdf ? 'pdfAnswersIntro' : 'overlayIntro')],
    help: 'helpConfirm',
    onYes: makePdf,
    onNo: askFinishPaper,
  }, { before });
}

function makePdf() {
  const p = state.paper;
  const canvas = p.isPdf
    ? composeAnswerSheet(
      fl('answerSheetTitle', { title: (lang) => formTitle(lang) }, DL()),
      p.form.fields.map((f) => ({ label: f.label, value: isBlankType(f) ? '' : p.answers[f.id] || '' })),
      tl('answerSheetNote', DL()),
    )
    : composeFilledForm(p.source, p.form.fields, p.answers, tl('pdfFooter', DL()));
  const blob = canvasToPdfBlob(canvas);
  if (p.pdfUrl) URL.revokeObjectURL(p.pdfUrl);
  p.pdfUrl = URL.createObjectURL(blob);
  p.pdfSize = blob.size;
  const card = addCard('pdf-card');
  const link = document.createElement('a');
  link.className = 'pdf-link';
  link.href = p.pdfUrl;
  link.download = 'vaaniform-filled-form.pdf';
  link.textContent = '⬇ ' + t('downloadPdf');
  card.append(link);
  askFinishPaper([S('pdfReady')]);
}

function askFinishPaper(before = []) {
  present('choice', {
    id: 'finishPaper',
    ask: () => [S('askFinish')],
    help: 'helpChoice',
    options: [{ id: 'finish', label: t('finishPaper'), words: DONE_WORDS }],
    onPick: finishPaper,
    onYesNo: (yn) => (yn === 'yes' ? finishPaper() : present('choice', state.spec)),
  }, { before });
}

function finishPaper() {
  clearPhoto();
  state.paper = null;
  finish([S('photoDeleted')]);
}

// ---------- Screen ----------

function render() {
  renderDock();
  renderCards();
}

function renderCards() {
  renderBill();
  renderPaperForm();
}

function updateStaticLabels() {
  const lg = state.lang ? DL() : 'en';
  const L = (key) => tl(key, lg);
  $('lbl-speak').textContent = L('speakLabel');
  $('lbl-show').textContent = L('showLabel');
  $('btn-settings').setAttribute('aria-label', L('settings'));
  $('plus').setAttribute('aria-label', L('plusLabel'));
  $('menu-camera').textContent = '📷 ' + L('menuCamera');
  $('menu-upload').textContent = '📁 ' + L('menuUpload');
  $('menu-sample').textContent = '📝 ' + L('menuSample');
  $('menu-bill').textContent = '⚡ ' + L('menuBill');
  inputEl.placeholder = L('typeOrSpeak');
  inputEl.setAttribute('aria-label', L('typeOrSpeak'));
  $('settings-title').textContent = L('settings');
  $('api-key-label').textContent = L('aiKeyLabel');
  $('api-key-save').textContent = L('aiKeySave');
  $('api-key-clear').textContent = L('aiKeyClear');
  $('settings-close').textContent = L('close');
  $('ai-mode').textContent = L(aiEnabled() ? 'aiModeLive' : 'aiModeMock');
  $('keypad').setAttribute('aria-label', L('keypadLabel'));
  $('key-del').setAttribute('aria-label', L('btnDelete'));
  $('key-done').setAttribute('aria-label', L('btnDone'));
  if (state.lang) $('sel-speak').value = state.lang;
  if (state.displayLang) $('sel-show').value = state.displayLang;
  updateMicIcon();
}

function chip(label, onClick, cls = '') {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'chip ' + cls;
  b.textContent = label;
  b.lang = state.lang ? DL() : 'en';
  b.addEventListener('click', onClick);
  return b;
}

function renderChips() {
  const box = $('chips');
  box.textContent = '';
  const spec = state.spec;
  const kind = state.kind;
  // A tap answers the current question, and shows up in the chat like a spoken answer.
  const act = (label, fn) => () => {
    if (state.spec !== spec) return;
    stopListening();
    stopSpeaking();
    addUserMessage(label);
    fn();
  };
  if (kind === 'language') {
    for (const lang of I18N.order) {
      const b = chip(I18N.nativeName[lang], act(I18N.nativeName[lang], () => chooseLanguage(lang)));
      b.lang = lang;
      b.dataset.lang = lang;
      box.append(b);
    }
  } else if (kind === 'confirm') {
    box.append(
      chip(t('yes'), act(t('yes'), () => answerConfirm('yes', spec)), 'yes'),
      chip(t('no'), act(t('no'), () => answerConfirm('no', spec)), 'no'),
    );
  } else if (kind === 'choice') {
    for (const o of spec.options) {
      const b = o.click ? chip(o.label, o.click) : chip(o.label, act(o.label, () => spec.onPick(o.id)));
      b.dataset.option = o.id;
      box.append(b);
    }
  } else if (kind === 'spell') {
    box.append(
      chip(t('btnDelete'), () => { stopListening(); stopSpeaking(); state.spellBuffer = state.spellBuffer.slice(0, -1); renderDock(); echoSpell(S('spellDeleted')); }),
      chip(t('btnDone'), () => { stopListening(); stopSpeaking(); finishSpell(); }, 'yes'),
    );
  } else if (kind === 'ai') {
    for (const q of spec.quickReplies || []) {
      box.append(chip(q.display, () => {
        if (state.spec !== spec) return;
        const el = addMessage('user', q.display, DL(), twoLanguages() && q.spoken !== q.display ? '🎤 ' + q.spoken : '', SL());
        aiFormStep(q.spoken, { bubble: el });
      }));
    }
  }
  box.hidden = !box.children.length;
}

function renderDock() {
  const spec = state.spec || {};
  const kind = state.kind;
  updateStaticLabels();
  renderChips();

  const digitsStep = (kind === 'value' && Boolean(spec.digits || spec.keypad)) || (kind === 'spell' && spec.mode === 'digits');
  const showKeypad = digitsStep && (state.fallbackShown || !state.micAvailable);
  $('fallback-keypad').hidden = !showKeypad;
  $('keypad-display').textContent = state.typed ? groupDigits(state.typed) : '—';
  inputEl.inputMode = digitsStep ? 'numeric' : 'text';

  const nav = $('commands');
  const showCommands = Boolean(state.lang) && ['value', 'choice', 'confirm', 'spell', 'tap', 'ai'].includes(kind);
  nav.hidden = !showCommands;
  if (showCommands) {
    const labels = { repeat: 'btnRepeat', back: 'btnBack', skip: 'btnSkip', spell: 'btnSpell', help: 'btnHelp' };
    nav.querySelectorAll('button').forEach((b) => {
      const cmd = b.dataset.cmd;
      b.textContent = t(labels[cmd]);
      b.lang = DL();
      b.hidden = (cmd === 'spell' && !spec.spell) || (cmd === 'skip' && !spec.onSkip && kind !== 'ai');
    });
  }

  const buf = $('spell-buffer');
  buf.hidden = kind !== 'spell';
  buf.textContent = spellShown() || '…';
  updateMicStatus();
}

function renderBill() {
  if (!billEls || !state.lang) return;
  const card = billEls;
  const s = state.spec || {};
  const b = state.bill;
  const q = (sel) => card.querySelector(sel);
  q('h2').textContent = t('formTitle');
  const labels = { name: 'fieldName', consumer: 'fieldConsumer', mobile: 'fieldMobile', login: 'fieldLogin', amount: 'fieldAmount' };
  for (const [field, key] of Object.entries(labels)) {
    const row = q('.field[data-field="' + field + '"]');
    row.querySelector('dt').textContent = t(key);
    const active = s.field === field;
    row.classList.toggle('active', active);
    if (active) row.setAttribute('aria-current', 'step'); else row.removeAttribute('aria-current');
  }
  for (const field of ['name', 'consumer', 'mobile']) {
    const dd = q('.field[data-field="' + field + '"] dd');
    const preview = s.field === field && state.kind === 'value' && field !== 'name' && state.preview;
    const v = preview ? state.preview : b[field];
    dd.textContent = field === 'name' ? v : groupDigits(v);
    dd.classList.toggle('preview', Boolean(preview));
  }
  q('.field[data-field="amount"] dd').textContent = t('amountShown');
  const loginRow = q('.field[data-field="login"]');
  loginRow.hidden = !b.login;
  if (b.login) {
    q('.login-user').textContent = loginLabel(b.login.key) + ' — ' + b.login.username;
    q('.pw-label').textContent = t('fieldPassword') + ':';
    const dots = q('.password-dots');
    dots.textContent = '●'.repeat(b.login.length);
    dots.setAttribute('aria-label', t('passwordHidden'));
  }
  const banner = q('.paid-banner');
  banner.hidden = !b.paid;
  banner.textContent = b.paid ? '✓ ' + t('paidBanner') : '';
}

let paperCard = null;

function addPaperCard() {
  paperCard = addCard('paper-card');
  paperCard.innerHTML = '<h2></h2><p class="muted mock-note" hidden></p><dl class="fields"></dl>';
  renderPaperForm();
}

function renderPaperForm() {
  const p = state.paper;
  if (!paperCard || !p || !p.form || !state.lang) return;
  paperCard.querySelector('h2').textContent = formTitle();
  const mock = paperCard.querySelector('.mock-note');
  mock.hidden = !p.mock;
  mock.textContent = t('mockNotice');
  const list = paperCard.querySelector('.fields');
  list.textContent = '';
  const activeId = state.spec && state.spec.field;
  for (const f of p.form.fields) {
    const row = document.createElement('div');
    row.className = 'field' + (f.id === activeId ? ' active' : '');
    row.dataset.field = f.id;
    if (f.id === activeId) row.setAttribute('aria-current', 'step');
    const dt = document.createElement('dt');
    dt.textContent = fieldLabel(f)(DL()) + (f.required ? ' *' : '');
    const dd = document.createElement('dd');
    const blank = isBlankType(f) || p.skipped.has(f.id);
    dd.textContent = isBlankType(f) ? t('blank') : displayAnswer(f) || (p.skipped.has(f.id) ? t('blank') : '');
    if (blank) dd.classList.add('preview');
    row.append(dt, dd);
    list.append(row);
  }
}

// ---------- Typing ----------

function updateMicIcon() {
  const typing = Boolean(inputEl.value.trim());
  micEl.classList.toggle('send', typing);
  const lg = state.lang ? DL() : 'en';
  micEl.setAttribute('aria-label', typing ? tl('send', lg) : 'Microphone');
  micEl.disabled = !typing && !state.micAvailable;
}

$('composer').addEventListener('submit', (e) => {
  e.preventDefault();
  const v = inputEl.value.trim();
  if (!v) return;
  inputEl.value = '';
  updateMicIcon();
  stopListening();
  stopSpeaking();
  onUserInput(v, [v], 1, { typed: true });
});
inputEl.addEventListener('input', updateMicIcon);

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

// ---------- Buttons ----------

micEl.addEventListener('click', () => {
  if (inputEl.value.trim()) { $('composer').requestSubmit(); return; }
  if (state.listening || afterSpeaking || state.cycle) {
    const wasCycle = state.cycle;
    stopListening();
    if (wasCycle) stopSpeaking();
    return;
  }
  stopSpeaking();
  state.tries = 0;
  if (state.kind === 'language') listenForLanguage();
  else listenNow();
});

$('commands').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-cmd]');
  if (!b) return;
  stopListening();
  stopSpeaking();
  runCommand(b.dataset.cmd);
});

function closePlusMenu() {
  $('plus-menu').hidden = true;
  $('plus').setAttribute('aria-expanded', 'false');
}
$('plus').addEventListener('click', () => {
  const open = $('plus-menu').hidden;
  $('plus-menu').hidden = !open;
  $('plus').setAttribute('aria-expanded', String(open));
});
$('file-camera').addEventListener('change', (e) => loadFile(e.target.files[0]));
$('file-upload').addEventListener('change', (e) => loadFile(e.target.files[0]));
$('menu-sample').addEventListener('click', () => { stopListening(); stopSpeaking(); useSample(); });
$('menu-bill').addEventListener('click', () => {
  closePlusMenu();
  if (!state.lang) return;
  stopListening();
  stopSpeaking();
  state.history = [{ key: 'task', fn: greet }];
  openBill();
});

$('sel-speak').addEventListener('change', (e) => {
  const lang = e.target.value;
  if (!state.lang) { chooseLanguage(lang); return; }
  state.lang = lang;
  render();
  if (['value', 'choice', 'confirm', 'spell', 'tap', 'ai'].includes(state.kind)) present(state.kind, state.spec);
});
$('sel-show').addEventListener('change', (e) => {
  state.displayLang = e.target.value;
  state.displayChosen = true;
  document.documentElement.lang = DL();
  render();
});

$('btn-settings').addEventListener('click', () => { updateStaticLabels(); $('settings').showModal(); });
$('api-key-save').addEventListener('click', () => { setApiKey($('api-key').value); $('api-key').value = ''; updateStaticLabels(); });
$('api-key-clear').addEventListener('click', () => { setApiKey(''); $('api-key').value = ''; updateStaticLabels(); });

// The photo never outlives the page.
window.addEventListener('pagehide', clearPhoto);

// ---------- Start ----------

seedDemoLogins();
if (!Recognition) micUnavailable();
render();

function speakQuestionOnLoad() {
  askLanguage().then((outcome) => {
    if (outcome === 'ok') { if (!state.lang) listenForLanguage(); return; }
    if (outcome !== 'blocked') return;
    setSpeaking(false);
    updateMicStatus(allLanguages('tapScreenToHear'));
    const onFirstTap = (event) => {
      document.removeEventListener('pointerdown', onFirstTap, true);
      document.removeEventListener('keydown', onFirstTap, true);
      if (state.lang || event.target.closest('button, select, input')) { updateMicStatus(); return; }
      speak(I18N.order.map((lang) => mk(I18N.askLanguage[lang], '', '', lang)), { bubble: false })
        .then((o) => { if (o === 'ok' && !state.lang) listenForLanguage(); });
    };
    document.addEventListener('pointerdown', onFirstTap, true);
    document.addEventListener('keydown', onFirstTap, true);
  });
}

if (synth && synth.getVoices().length === 0 && !window.fakeSpeech) {
  let started = false;
  const go = () => { if (!started) { started = true; speakQuestionOnLoad(); } };
  synth.addEventListener('voiceschanged', go, { once: true });
  setTimeout(go, 1000);
} else {
  speakQuestionOnLoad();
}

// For tests.html.
window.VF = { state, CONFIG, runCommand };
