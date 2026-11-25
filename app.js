// VaaniForm — voice flow.
//
// Every question is one "step" shown with present(kind, spec):
//   choice  — pick one of spec.options (buttons, or say a word)
//   confirm — yes / no (spec.onYes, spec.onNo)
//   value   — free answer (spec.onValue); spec.digits > 0 listens across pauses for a number
//   spell   — one letter or digit at a time, each echoed
//   tap     — wait for the big Confirm button (stands in for a fingerprint)
//   info    — say something, then spec.then()
// Commands work at any step: repeat, go back, change it, skip, help (and spell).

const params = new URLSearchParams(location.search);
const CONFIG = {
  silenceMs: Number(params.get('silence')) || 6000,   // "I could not hear you" after this long
  idleMs: Number(params.get('idle')) || 2500,         // a number is finished after this pause
  minConfidence: 0.6,
  maxTries: 3,                                        // then show the keypad and text box
};

const freshBill = () => ({ name: '', nameHeard: '', consumer: '', mobile: '', login: null, paid: false });

const state = {
  lang: null,
  kind: 'language',
  spec: null,
  valueSpec: null,       // the last 'value' step, to re-ask after a wrong answer
  screen: 'language',
  tries: 0,              // silent or noisy tries at this question
  fallbackShown: false,
  micAvailable: true,
  speaking: false,
  listening: false,
  listenLang: null,
  cycle: false,
  preview: '',           // digits heard so far while a number is being spoken
  typed: '',             // keypad digits
  spellBuffer: '',
  bill: freshBill(),
  fails: {},             // field → times the person said "no" to it
  returnTo: null,        // after re-asking one field from the review, go back here
  history: [],           // [{ key, fn }] for "go back"
  paper: null,
};

const $ = (id) => document.getElementById(id);
const captionEl = $('caption');
const heardEl = $('heard');
const noticeEl = $('notice');
const micEl = $('mic');
const micStatusEl = $('mic-status');
const langButtons = document.querySelectorAll('.choice[data-lang]');

// ---------- Text helpers ----------

const t = (key) => {
  const v = I18N[key];
  return v[state.lang || 'en'] != null ? v[state.lang || 'en'] : v.en;
};
const fmt = (key, vars) => t(key).replace(/\{(\w+)\}/g, (_, k) => (vars[k] != null ? vars[k] : ''));
const local = (obj) => (typeof obj === 'string' ? obj : (obj && (obj[state.lang] || obj.en)) || '');
const L = (text, caption) => ({ text, lang: state.lang, caption });

// "9876543210" → "98765 43210"; 12 digits → "1234 5678 9012".
function groupDigits(d) {
  if (d.length === 10) return d.slice(0, 5) + ' ' + d.slice(5);
  if (d.length === 12) return d.replace(/(\d{4})(\d{4})(\d{4})/, '$1 $2 $3');
  return d;
}
const digitWordsOf = (digits) => digits.split('').map((d) => I18N.digitWords[state.lang][Number(d)]).join(' ');

const normalise = (s) => String(s).normalize('NFC').toLowerCase().replace(/़/g, '');
const wordsOf = (s) => normalise(s).split(/[\s.,!?;:।॥'"“”]+/).filter(Boolean);

// Does the phrase appear in the words? Single words also match as a prefix
// when 3+ letters long, so Telugu endings (బిల్లును) still match బిల్లు.
function hasPhrase(words, phrase) {
  const pw = wordsOf(phrase);
  if (!pw.length) return false;
  if (pw.length === 1) return words.some((w) => w === pw[0] || (Array.from(pw[0]).length >= 3 && w.startsWith(pw[0])));
  const joined = ' ' + words.join(' ') + ' ';
  return joined.includes(' ' + pw.join(' ') + ' ');
}
const hasAny = (words, list) => list.some((p) => hasPhrase(words, p));

// 'yes', 'no' or null. Exact words only. "No" words win, so "not right" is no.
function matchYesNo(text) {
  const words = wordsOf(text);
  const has = (list) => list.some((w) => words.includes(normalise(w)));
  if (has(I18N.noWords)) return 'no';
  if (has(I18N.yesWords)) return 'yes';
  return null;
}

// A command, only for short utterances, so a name or address is never taken as one.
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

// "मेरा नाम राम कुमार है" → "राम कुमार"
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

// ---------- Saved details ----------

function savedValue(key) {
  const s = getSavedDetails()[key];
  return s ? s.value : '';
}

// "my name", "मेरा नाम", "use my consumer number" … in any of the three languages.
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
  return [L(fmt('savedHint', { phrase: I18N.savedPhrase[key][state.lang] }))];
}

// ---------- Captions ----------

function showCaption(text, lang) {
  captionEl.textContent = text;
  captionEl.lang = lang || 'en';
}
function showHeard(text) {
  heardEl.textContent = text ? '“' + text + '”' : '';
  heardEl.hidden = !text;
}
function showNotice(text) {
  noticeEl.textContent = text || '';
  noticeEl.hidden = !text;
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

function speakOne({ text, lang, caption }) {
  return new Promise((resolve) => {
    showCaption(caption != null ? caption : text, lang);
    if (!synth) { setTimeout(() => resolve('ok'), 1200); return; }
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

// Speak lines one after another. Resolves 'ok', 'cancelled' or 'blocked'.
async function speak(lines) {
  const run = ++speakRun;
  if (synth) synth.cancel();
  setSpeaking(true);
  let outcome = 'ok';
  for (const l of lines) {
    if (run !== speakRun) { outcome = 'cancelled'; break; }
    const result = await speakOne(l);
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
  updateMicStatus();
}

function updateMicStatus(text) {
  if (text) { micStatusEl.textContent = text; return; }
  const lg = state.lang || 'en';
  if (!state.micAvailable) micStatusEl.textContent = I18N.micOff[lg];
  else if (state.listening) micStatusEl.textContent = I18N.listening[lg] + (state.lang ? '' : ' ' + I18N.nativeName[state.listenLang]);
  else if (state.speaking || afterSpeaking || state.cycle) micStatusEl.textContent = I18N.wait[lg];
  else micStatusEl.textContent = I18N.tapToSpeak[lg];
}

function micUnavailable() {
  state.micAvailable = false;
  stopListening();
  micEl.disabled = true;
  micEl.setAttribute('aria-disabled', 'true');
  showNotice(state.lang ? t('micUnavailable') : allLanguages('micUnavailable'));
  render();
}

// Listen once. digits > 0: keep listening across pauses until that many digits
// are heard or the person pauses. Gives up after CONFIG.silenceMs of silence.
// Resolves { status: 'ok', text, alternatives, confidence } or
// { status: 'nothing' | 'cancelled' | 'blocked' | 'network' | 'error' }.
function hear({ lang, digits = 0, alternatives = 3 }) {
  return new Promise((resolve) => {
    if (!Recognition) { resolve({ status: 'blocked' }); return; }
    const rec = new Recognition();
    rec.lang = I18N.speechCode[lang];
    rec.maxAlternatives = alternatives;
    rec.continuous = digits > 0;
    rec.interimResults = digits > 0;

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
      if (!digits) {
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
      showHeard(text);
      state.preview = parseSpokenNumber(text).digits;
      renderForms();
      if (parseSpokenNumber(finals.join(' ')).digits.length >= digits) { stop(); return; }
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
      const text = digits ? textSoFar() : (alts[0] || '').trim();
      if (digits) {
        const known = finalConf.filter((c) => c > 0);
        confidence = known.length ? Math.min(...known) : null;
      }
      if (problem === 'cancelled' || problem === 'blocked' || problem === 'network') resolve({ status: problem });
      else if (text) resolve({ status: 'ok', text, alternatives: digits ? [text] : alts, confidence });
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

// "Go back" history. A key already in the history cuts everything after it.
function checkpoint(key, fn) {
  if (state.returnTo) return;   // re-asking one field from the review: keep history as it is
  const i = state.history.findIndex((h) => h.key === key);
  if (i >= 0) state.history.length = i;
  state.history.push({ key, fn });
  state.atCheckpoint = flowRun + 1;   // the next present() is this checkpoint's own question
}

function goBack() {
  if (state.returnTo) { const r = state.returnTo; state.returnTo = null; r(); return; }
  const top = state.history[state.history.length - 1];
  // In a sub-question (like "Is this right?"), go back to its main question first.
  if (top && state.spec !== state.checkpointSpec) { top.fn(); return; }
  if (state.history.length <= 1) { present(state.kind, state.spec, { before: [L(t('firstQuestion'))] }); return; }
  state.history.pop();
  state.history[state.history.length - 1].fn();
}

// Show a step: speak its question, then listen.
// opts.before: lines said first; opts.instead: lines said in place of the question.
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
  if (spec.screen) state.screen = spec.screen;
  state.preview = '';
  state.typed = '';
  showHeard('');
  if (state.micAvailable) showNotice('');
  render();
  const outcome = await speak([...before, ...(instead || (spec.ask ? spec.ask() : []))]);
  if (run !== flowRun) return;
  if (kind === 'info') { if (outcome !== 'cancelled') spec.then(); return; }
  if (outcome === 'cancelled') return;
  listenNow();
}

// Re-ask the last value question, saying why.
function retryValue(message) {
  present('value', state.valueSpec, { instead: [L(message), ...state.valueSpec.ask()] });
}

async function listenNow() {
  const spec = state.spec;
  const kind = state.kind;
  if (!spec || kind === 'info' || kind === 'busy' || kind === 'language') return;
  if (!state.micAvailable) { render(); return; }
  if (state.speaking) { afterSpeaking = listenNow; updateMicStatus(); return; }
  const run = flowRun;
  const lang = kind === 'spell' && spec.mode !== 'digits' ? 'en' : state.lang;
  const res = await hear({ lang, digits: kind === 'value' && spec.digits ? spec.digits : 0 });
  if (run !== flowRun) return;
  if (res.status === 'nothing' || res.status === 'error') { failedTry(); return; }
  if (res.status === 'blocked') { micUnavailable(); return; }
  if (res.status === 'network') { showNotice(t('needsInternet')); state.fallbackShown = true; render(); return; }
  if (res.status !== 'ok') return;
  showHeard(res.text);
  handleHeard(res.text, res.alternatives, res.confidence);
}

// Silence or noise: ask again; after 3 tries show the keypad and text box.
async function failedTry() {
  state.tries++;
  state.preview = '';
  renderForms();
  const run = flowRun;
  if (state.tries >= CONFIG.maxTries) {
    state.fallbackShown = true;
    render();
    await speak([L(t('couldNotHear')), L(t('useKeypad'))]);
    return;   // wait for typing, a tap, or the mic button
  }
  const outcome = await speak([L(t('couldNotHear'))]);
  if (run !== flowRun || outcome === 'cancelled') return;
  listenNow();
}

// Before accepting a low-confidence answer: "Did you say …?"
function checkHeard(value, accept) {
  const back = { kind: state.kind, spec: state.spec };
  present('confirm', {
    screen: state.screen,
    field: back.spec.field,
    trusted: true,
    ask: () => [L(fmt('didYouSay', { value }))],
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
      if (low) { checkHeard(answer === 'yes' ? t('yes') : t('no'), () => (answer === 'yes' ? spec.onYes() : spec.onNo())); return; }
      answerConfirm(answer, spec);
      return;
    }
    const cmd = matchCommand(text);
    if (cmd) { runCommand(cmd); return; }
    present('confirm', spec, { instead: [L(t('sayYesNo'))] });
    return;
  }

  if (kind === 'choice') {
    const pick = matchOption(alternatives, spec.options);
    if (pick) {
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
    const msg = spec.notUnderstood ? spec.notUnderstood() : fmt('choiceNotUnderstood', { options: spec.options.map((o) => o.label).join(', ') });
    present('choice', spec, { instead: [L(msg)] });
    return;
  }

  if (kind === 'spell') { handleSpell(text); return; }

  if (kind === 'tap') {
    const cmd = matchCommand(text);
    if (cmd) { runCommand(cmd); return; }
    present('tap', spec, { instead: [L(t('pleaseTapConfirm'))] });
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
  if (!spec) return;
  switch (cmd) {
    case 'repeat':
      present(kind, spec);
      break;
    case 'help': {
      const helpText = spec.helpText ? spec.helpText() : t(spec.help || 'helpGeneric');
      const lines = [L(helpText)];
      if (spec.help !== undefined || spec.helpText) lines.push(L(t('helpGeneric')));
      present(kind, spec, { before: lines });
      break;
    }
    case 'back':
      goBack();
      break;
    case 'skip':
      if (spec.onSkip) spec.onSkip();
      else present(kind, spec, { before: [L(t(spec.required ? 'cannotSkip' : 'helpGeneric'))] });
      break;
    case 'change':
      if (kind === 'confirm') spec.onNo();
      else present(kind, spec);
      break;
    case 'spell':
      if (spec.spell) startSpell(spec.spell);
      else present(kind, spec, { before: [L(t('helpGeneric'))] });
      break;
    default:
      break;
  }
}

// ---------- Spell mode ----------

// spell: { mode: 'letters' | 'digits' | 'mixed', maxLen?, field, onDone(value) }
function startSpell(spell) {
  state.spellBuffer = '';
  present('spell', {
    ...spell,
    screen: state.screen,
    ask: () => [L(t(spell.mode === 'digits' ? 'spellStartDigits' : 'spellStartLetters'))],
    help: spell.mode === 'digits' ? 'spellStartDigits' : 'spellStartLetters',
  });
}

const DONE_WORDS = [...I18N.doneWords, 'ho gaya', 'hogaya', 'bas', 'khatam', 'aipoyindi', 'ayipoyindi'];
const DELETE_WORDS = [...I18N.deleteWords, 'mitao', 'hatao', 'teeseyi', 'tolaginchu'];

function echoSpell(sayLine) {
  const spec = state.spec;
  present('spell', spec, { instead: [L(sayLine, state.spellBuffer || '…')] });
}

function handleSpell(text) {
  const spec = state.spec;
  const words = wordsOf(text);
  if (hasAny(words, DONE_WORDS)) { finishSpell(); return; }
  if (hasAny(words, DELETE_WORDS)) {
    state.spellBuffer = state.spellBuffer.slice(0, -1);
    renderSpell();
    echoSpell(t('spellDeleted'));
    return;
  }
  const cmd = matchCommand(text);
  if (cmd && cmd !== 'spell') { runCommand(cmd); return; }
  const item = parseSpellItem(text, spec.mode);
  if (!item) { echoSpell(t('spellNotUnderstood')); return; }
  addSpellItem(item);
}

function addSpellItem(item) {
  const spec = state.spec;
  state.spellBuffer += item;
  renderSpell();
  if (spec.maxLen && state.spellBuffer.length >= spec.maxLen) { finishSpell(); return; }
  const say = item === ' ' ? t('spellSpace') : /\d/.test(item) ? I18N.digitWords[state.lang][Number(item)] : item;
  echoSpell(say);
}

function finishSpell() {
  const spec = state.spec;
  const value = state.spellBuffer.trim();
  if (!value) { echoSpell(t('spellEmpty')); return; }
  state.spellBuffer = '';
  spec.onDone(value);
}

// After two "no"s for the same answer, offer to spell it.
function offerSpell(spell, otherwise) {
  present('confirm', {
    screen: state.screen,
    field: spell.field,
    ask: () => [L(t('spellOffer'))],
    onYes: () => startSpell(spell),
    onNo: otherwise,
    help: 'helpConfirm',
  });
}

function rejected(field) {
  state.fails[field] = (state.fails[field] || 0) + 1;
  return state.fails[field];
}

// ---------- Language step ----------

async function listenForLanguage() {
  if (!state.micAvailable) return;
  if (state.speaking) { afterSpeaking = listenForLanguage; updateMicStatus(); return; }
  const run = ++langCycleRun;
  state.cycle = true;
  showNotice('');
  showHeard('');
  for (let i = 0; i < I18N.order.length; i++) {
    const lang = I18N.order[i];
    if (i > 0) {
      const outcome = await speak([{ text: I18N.sayAgain[lang], lang }]);
      if (run !== langCycleRun || outcome !== 'ok') return;
    }
    const res = await hear({ lang, alternatives: 5 });
    if (run !== langCycleRun) return;
    if (res.status === 'ok') {
      showHeard(res.text);
      const match = res.alternatives.map(matchLanguage).find(Boolean);
      if (match) { state.cycle = false; chooseLanguage(match); return; }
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
  document.documentElement.lang = lang;
  langButtons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lang === lang)));
  if (state.micAvailable) showNotice(''); else showNotice(t('micUnavailable'));
  state.history = [];
  askTask([{ text: I18N.languageSelected[lang], lang }]);
}

function askLanguage() {
  return speak(I18N.order.map((lang) => ({ text: I18N.askLanguage[lang], lang })));
}

// ---------- Start: what would you like to do? ----------

function askTask(before = []) {
  checkpoint('task', askTask);
  present('choice', {
    screen: 'none',
    ask: () => [L(t('askTask'))],
    options: [
      { id: 'bill', label: t('taskBill'), words: I18N.taskWords.bill },
      { id: 'paper', label: t('taskPaper'), words: I18N.taskWords.paper },
    ],
    notUnderstood: () => t('taskNotUnderstood'),
    helpText: () => t('taskNotUnderstood'),
    onPick: (id) => (id === 'bill' ? openBill() : askPaper()),
  }, { before });
}

// ---------- Bill: name, consumer number, mobile number ----------

function openBill() {
  state.bill = freshBill();
  state.fails = {};
  askName([L(t('formOpened'))]);
}

function confirmText({ field, spoken, shown, low, before = [], onYes, onNo, screen }) {
  const q = low ? fmt('didYouSay', { value: spoken }) : spoken + '. ' + t('isRight');
  const qc = shown + '\n' + (low ? fmt('didYouSay', { value: shown }) : t('isRight'));
  present('confirm', { screen: screen || state.screen, field, ask: () => [L(q, qc)], onYes, onNo, help: 'helpConfirm' }, { before });
}

// Read a number back one digit at a time, then ask "Is this right?".
function confirmDigits({ field, digits, low, before = [], onYes, onNo, screen }) {
  const shown = groupDigits(digits);
  const words = I18N.digitWords[state.lang];
  const question = low ? fmt('didYouSay', { value: shown }) : t('isRight');
  present('confirm', {
    screen: screen || state.screen,
    field,
    ask: () => [
      L(t('iHeard'), shown),
      ...digits.split('').map((d) => L(words[Number(d)], shown)),
      L(question, shown + '\n' + question),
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

// "RAVI KUMAR" → "Ravi Kumar"
const titleCase = (s) => String(s).toLowerCase().replace(/(^|\s)([a-z])/g, (m, sp, c) => sp + c.toUpperCase());
const nameSpell = () => ({ mode: 'letters', field: 'name', onDone: (v) => acceptName(titleCase(v), titleCase(v), false) });

function askName(before = []) {
  checkpoint('name', askName);
  present('value', {
    screen: 'bill',
    field: 'name',
    required: true,
    ask: () => [L(t('askName')), ...savedHintLine('name')],
    help: 'helpName',
    spell: nameSpell(),
    onValue: (text, { low }) => {
      if (isSavedRequest(text, 'name')) {
        const v = savedValue('name');
        acceptName(v, v, false, [L(fmt('usingSaved', { label: t('fieldName') }))]);
        return;
      }
      const name = stripNamePhrases(text);
      if (!name) { retryValue(t('emptyAnswer')); return; }
      acceptName(name, toEnglishLetters(name), low);
    },
  }, { before });
}

function acceptName(heard, english, low, before = []) {
  state.bill.nameHeard = heard;
  state.bill.name = english;
  confirmText({
    field: 'name', spoken: heard, shown: english, low, before, screen: 'bill',
    onYes: () => afterBillField('name'),
    onNo: () => {
      state.bill.name = ''; state.bill.nameHeard = '';
      if (rejected('name') >= 2) offerSpell(nameSpell(), () => askName([L(t('okay'))]));
      else askName([L(t('okay'))]);
    },
  });
}

function askConsumer(before = []) { checkpoint('consumer', askConsumer); present('value', numberSpec('consumer'), { before }); }
function askMobile(before = []) { checkpoint('mobile', askMobile); present('value', numberSpec('mobile'), { before }); }
const askBillNumber = (field) => (field === 'consumer' ? askConsumer : askMobile);
const numberLabel = (field) => {
  const label = t(field === 'consumer' ? 'fieldConsumer' : 'fieldMobile');
  return state.lang === 'en' ? label.toLowerCase() : label;
};
const numberSpell = (field) => ({ mode: 'digits', maxLen: 10, field, onDone: (d) => takeNumber(field, d, false) });

function numberSpec(field) {
  return {
    screen: 'bill',
    field,
    digits: 10,
    required: true,
    help: 'helpNumber',
    ask: () => [L(t(field === 'consumer' ? 'askConsumer' : 'askMobile')), ...savedHintLine(field)],
    spell: numberSpell(field),
    onValue: (text, { low }) => {
      const { digits } = parseSpokenNumber(text);
      if (!digits && isSavedRequest(text, field)) {
        takeNumber(field, savedValue(field), false, [L(fmt('usingSaved', { label: t(field === 'consumer' ? 'fieldConsumer' : 'fieldMobile') }))]);
        return;
      }
      if (!digits) { retryValue(t('noDigits')); return; }
      takeNumber(field, digits, low);
    },
  };
}

function takeNumber(field, digits, low, before = []) {
  if (digits.length !== 10) {
    if (state.kind === 'spell') state.valueSpec = numberSpec(field);
    retryValue(fmt('lengthWrong', { n: digits.length, m: 10, label: numberLabel(field) }));
    return;
  }
  if (field === 'mobile' && !validateMobile(digits)) { retryValue(t('mobileStart')); return; }
  state.bill[field] = digits;
  confirmDigits({
    field, digits, low, before, screen: 'bill',
    onYes: () => afterBillField(field),
    onNo: () => {
      if (rejected(field) >= 2) offerSpell(numberSpell(field), () => askWhichPart(field));
      else askWhichPart(field);
    },
  });
}

// "No" to a number: re-ask only the wrong part.
function askWhichPart(field) {
  present('choice', {
    screen: 'bill',
    field,
    ask: () => [L(t('whichPart'))],
    help: 'helpChoice',
    options: [
      { id: 'first', label: t('partFirst'), words: I18N.partWords.first },
      { id: 'last', label: t('partLast'), words: I18N.partWords.last },
      { id: 'all', label: t('partAll'), words: I18N.partWords.all },
    ],
    onPick: (id) => {
      if (id === 'all') { state.bill[field] = ''; askBillNumber(field)([L(t('okay'))]); return; }
      askPart(field, id);
    },
  });
}

function askPart(field, part) {
  const old = state.bill[field];
  const take = (digits, low) => {
    if (digits.length !== 5) { retryValue(fmt('lengthWrong', { n: digits.length, m: 5, label: t('partLabel') })); return; }
    takeNumber(field, part === 'first' ? digits + old.slice(5) : old.slice(0, 5) + digits, low);
  };
  present('value', {
    screen: 'bill',
    field,
    digits: 5,
    help: 'helpNumber',
    ask: () => [L(t(part === 'first' ? 'askPartFirst' : 'askPartLast'))],
    spell: { mode: 'digits', maxLen: 5, field, onDone: (d) => take(d, false) },
    onValue: (text, { low }) => {
      const { digits } = parseSpokenNumber(text);
      if (!digits) { retryValue(t('noDigits')); return; }
      take(digits, low);
    },
  });
}

// ---------- Bill: login ----------

const loginLabel = (key) => (I18N.loginLabels[key] ? I18N.loginLabels[key][state.lang] : key);

function askLogin(before = []) {
  const logins = getLogins();
  if (!logins.length) { askReview(before); return; }
  checkpoint('login', askLogin);
  const labels = logins.map((l) => loginLabel(l.key)).join(', ');
  const spec = {
    screen: 'bill',
    field: 'login',
    ask: () => [L(fmt('askLogin', { labels }))],
    help: 'helpChoice',
    options: logins.map((l) => ({ id: l.key, label: loginLabel(l.key), words: I18N.loginLabelWords[l.key] || [l.key] }))
      .concat([{ id: 'none', label: t('noLogin'), words: [] }]),
    onPick: (id) => (id === 'none' ? skipLogin() : askLoginTap(id)),
    onYesNo: (yn) => {
      if (yn === 'no') skipLogin();
      else if (logins.length === 1) askLoginTap(logins[0].key);
      else present('choice', { ...spec, ask: () => [L(fmt('whichLogin', { labels }))] });
    },
    onSkip: () => skipLogin(),
  };
  present('choice', spec, { before });
}

function skipLogin() {
  state.bill.login = null;
  askReview([L(t('loginSkipped'))]);
}

function askLoginTap(key) {
  const label = loginLabel(key);
  present('tap', {
    screen: 'tap',
    field: 'login',
    loginKey: key,
    ask: () => [L(fmt('loginTap', { label }))],
    help: 'pleaseTapConfirm',
    onTap: () => fillLogin(key),
  });
}

function fillLogin(key) {
  const login = getLogins().find((l) => l.key === key);
  if (!login) { askLogin(); return; }
  // Only the username and the length are used. The password itself never leaves storage
  // (and storage holds only a hash).
  state.bill.login = { key, username: login.username, length: login.secret.length };
  askReview([L(fmt('loginFilled', { label: loginLabel(key) }))]);
}

// ---------- Bill: review, pay, save ----------

function askReview(before = []) {
  checkpoint('review', askReview);
  const b = state.bill;
  const line = (labelKey, spoken, shown) => L(fmt('reviewLine', { label: t(labelKey), value: spoken }), fmt('reviewLine', { label: t(labelKey), value: shown }));
  present('confirm', {
    screen: 'bill',
    field: 'review',
    ask: () => [
      L(t('reviewIntro')),
      line('fieldName', b.nameHeard || b.name, b.name),
      line('fieldConsumer', digitWordsOf(b.consumer), groupDigits(b.consumer)),
      line('fieldMobile', digitWordsOf(b.mobile), groupDigits(b.mobile)),
      line('fieldAmount', t('amountSpoken'), t('amountShown')),
      L(t('askPay')),
    ],
    help: 'helpConfirm',
    required: true,
    onYes: pay,
    onNo: askWhichField,
  }, { before });
}

function askWhichField() {
  present('choice', {
    screen: 'bill',
    field: 'review',
    ask: () => [L(t('whichField'))],
    help: 'helpChoice',
    options: ['name', 'consumer', 'mobile'].map((f) => ({
      id: f, label: t({ name: 'fieldName', consumer: 'fieldConsumer', mobile: 'fieldMobile' }[f]), words: I18N.fieldWords[f],
    })),
    onPick: (id) => {
      state.returnTo = askReview;
      ({ name: askName, consumer: askConsumer, mobile: askMobile })[id]([L(t('okay'))]);
    },
  });
}

function pay() {
  state.bill.paid = true;
  state.history = [];   // no going back into a paid bill
  present('info', { screen: 'bill', ask: () => [L(t('paid'), t('paidBanner'))], then: askSave });
}

function askSave() {
  checkpoint('save', askSave);
  const b = state.bill;
  present('confirm', {
    screen: 'bill',
    ask: () => [L(t('askSave'))],
    help: 'helpConfirm',
    onYes: () => { saveDetails({ name: b.name, consumer: b.consumer, mobile: b.mobile }); finish([L(t('savedDone'))]); },
    onNo: () => finish([L(t('notSaved'))]),
    onSkip: () => finish([L(t('notSaved'))]),
  });
}

function finish(before = []) {
  state.history = [];
  checkpoint('done', () => finish());
  present('choice', {
    screen: 'done',
    ask: () => [L(t('allDone'))],
    help: 'helpChoice',
    options: [
      { id: 'again', label: t('startAgain'), words: ['start', 'again', 'new', 'शुरू', 'फिर', 'नया', 'మొదలు', 'మళ్ళీ', 'కొత్త'] },
      { id: 'paper', label: t('taskPaper'), words: I18N.taskWords.paper },
      { id: 'bill', label: t('taskBill'), words: I18N.taskWords.bill },
    ],
    onPick: (id) => {
      if (id === 'paper') { state.history = []; checkpoint('task', askTask); askPaper(); return; }
      if (id === 'bill') { state.history = []; checkpoint('task', askTask); openBill(); return; }
      state.history = [];
      askTask();
    },
  }, { before });
}

// ---------- Paper forms ----------

let photoUrl = null;

function clearPhoto() {
  const p = state.paper;
  if (p) {
    if (p.source && p.source.tagName === 'IMG') p.source.src = '';
    p.source = null;
    if (p.pdfUrl) { URL.revokeObjectURL(p.pdfUrl); p.pdfUrl = null; }
  }
  if (photoUrl) { URL.revokeObjectURL(photoUrl); photoUrl = null; }
  $('file-camera').value = '';
  $('file-upload').value = '';
  $('overlay-wrap').textContent = '';
  const link = $('pdf-link');
  link.hidden = true;
  link.removeAttribute('href');
}

function askPaper(before = []) {
  checkpoint('paper', askPaper);
  clearPhoto();
  state.paper = null;
  const spec = {
    screen: 'paper',
    ask: () => [L(t('askPaper'))],
    helpText: () => t('askPaper'),
    options: [{ id: 'sample', label: t('useSample'), words: I18N.sampleWords }],
    notUnderstood: () => t('pleaseTapPhoto'),
    onPick: () => usePhoto(drawSampleForm(), true),
    onYesNo: (yn) => (yn === 'no' ? goBack() : present('choice', spec, { instead: [L(t('pleaseTapPhoto'))] })),
  };
  present('choice', spec, { before });
}

async function loadPhotoFile(file) {
  if (!file || state.screen !== 'paper') return;
  clearPhoto();
  photoUrl = URL.createObjectURL(file);
  const img = new Image();
  img.src = photoUrl;
  try { await img.decode(); } catch (e) { askPaper([L(t('readFailed'))]); return; }
  usePhoto(img, false);
}

function usePhoto(source, isSample) {
  state.paper = {
    source, isSample, form: null, answers: {}, shown: {}, boxChecked: {}, asked: [], index: -1,
    forWhom: 'me', mock: false, pdfUrl: null,
  };
  const q = checkPhotoQuality(source);
  if (!q.ok) {
    present('choice', {
      screen: 'paper',
      ask: () => [L(t('blurTip'))],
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
  const sends = Boolean(getApiKey()) && !state.paper.isSample;
  present('confirm', {
    screen: 'paper',
    ask: () => [L(t(sends ? 'askConsentSend' : 'askConsentLocal'))],
    help: 'helpConfirm',
    onYes: readPaper,
    onNo: () => { clearPhoto(); state.paper = null; askPaper([L(t('consentNo'))]); },
  });
}

async function readPaper() {
  stopListening();
  const run = ++flowRun;
  state.kind = 'busy';
  state.spec = { screen: 'paper' };
  render();
  speak([L(t('reading'))]);
  const p = state.paper;
  let form;
  try {
    const key = getApiKey();
    if (key && !p.isSample) {
      form = await aiReadForm(p.source, state.lang, key);
    } else {
      form = mockReadForm();
      if (!p.isSample) {
        // The demo reader does not read the person's photo: drop it now and
        // show the answers on the sample form the boxes belong to.
        clearPhoto();
        p.source = drawSampleForm();
        p.mock = true;
      }
    }
  } catch (e) {
    console.warn(e);
    if (run === flowRun) askPaper([L(t('readFailed'))]);
    return;
  }
  if (run !== flowRun) return;
  if (!form.readable || !form.fields.length) { askPaper([L(t('blurTip'))]); return; }
  p.form = form;
  askFormTitle(p.mock ? [L(t('mockNotice'))] : []);
}

const formTitle = () => local(state.paper.form.title_local) || state.paper.form.title;

function askFormTitle(before = []) {
  checkpoint('formTitle', askFormTitle);
  present('confirm', {
    screen: 'paperform',
    ask: () => [L(fmt('askFormIs', { title: formTitle() }))],
    help: 'helpConfirm',
    onYes: () => askPurpose(),
    onNo: () => present('value', {
      screen: 'paperform',
      field: 'title',
      ask: () => [L(t('askFormName'))],
      onValue: (text) => { state.paper.form.title_local = { [state.lang]: text, en: text }; askPurpose([L(t('okay'))]); },
      onSkip: () => askPurpose(),
    }),
  }, { before });
}

function askPurpose(before = []) {
  checkpoint('purpose', askPurpose);
  present('choice', {
    screen: 'paperform',
    ask: () => [L(t('askPurpose'))],
    help: 'helpChoice',
    options: [
      { id: 'me', label: t('forMe'), words: I18N.purposeWords.me },
      { id: 'other', label: t('forOther'), words: I18N.purposeWords.other },
    ],
    onPick: (id) => { state.paper.forWhom = id; askField(0); },
  }, { before });
}

const fieldLabel = (f) => local(f.label_local) || f.label;
const optionLabels = (f) => (f.options_local ? local(f.options_local) : f.options) || f.options;
const DIGIT_TYPES = { phone: 10, aadhaar: 12, account: 18, number: 0 };

function askField(i, before = []) {
  const p = state.paper;
  const fields = p.form.fields;
  if (i >= fields.length) { showOverlay(before); return; }
  const f = fields[i];
  p.index = i;

  if (f.type === 'signature' || f.type === 'photo') {
    p.answers[f.id] = '';   // never filled in: the person signs and pastes a photo
    present('info', {
      screen: 'paperform',
      field: f.id,
      ask: () => [...before, L(t(f.type === 'signature' ? 'signatureBlank' : 'photoBlank'))],
      then: () => askField(i + 1),
    });
    return;
  }

  checkpoint('field:' + f.id, () => askField(i));
  if (!p.asked.includes(f.id)) p.asked.push(f.id);

  // A box the reader was unsure about: check the label first.
  if (f.confidence < CONFIG.minConfidence && !p.boxChecked[f.id]) {
    present('confirm', {
      screen: 'paperform',
      field: f.id,
      ask: () => [L(fmt('askBoxIs', { label: fieldLabel(f) }))],
      help: 'helpConfirm',
      onYes: () => { p.boxChecked[f.id] = true; askFieldValue(i); },
      onNo: () => { p.answers[f.id] = ''; askField(i + 1, [L(t('boxLeftBlank'))]); },
      onSkip: () => skipField(i),
    }, { before });
    return;
  }
  askFieldValue(i, before);
}

function skipField(i) {
  const f = state.paper.form.fields[i];
  state.paper.answers[f.id] = '';
  state.paper.shown[f.id] = '';
  askField(i + 1, [L(t(f.required ? 'requiredSkipped' : 'fieldSkipped'))]);
}

function askFieldValue(i, before = []) {
  const p = state.paper;
  const f = p.form.fields[i];
  const label = fieldLabel(f);
  const helpLine = local(f.help_local);
  const lines = (question) => () => [...(helpLine ? [L(helpLine)] : []), L(question)];
  const common = { screen: 'paperform', field: f.id, onSkip: () => skipField(i), helpText: () => helpLine || t('helpGeneric') };

  if (f.type === 'choice') {
    const labels = optionLabels(f);
    present('choice', {
      ...common,
      ask: lines(fmt('askFieldChoice', { label, options: labels.join(', ') })),
      options: labels.map((lbl, k) => ({ id: String(k), label: lbl, words: [...((f.option_words && f.option_words[k]) || []), lbl, f.options[k]] })),
      onPick: (k) => { p.answers[f.id] = f.options[Number(k)]; p.shown[f.id] = labels[Number(k)]; askField(i + 1); },
    }, { before });
    return;
  }

  if (f.type === 'checkbox') {
    present('confirm', {
      ...common,
      ask: lines(fmt('askFieldCheck', { label })),
      onYes: () => { p.answers[f.id] = '✓'; p.shown[f.id] = t('yes'); askField(i + 1); },
      onNo: () => { p.answers[f.id] = ''; p.shown[f.id] = t('no'); askField(i + 1); },
    }, { before });
    return;
  }

  const isDigits = f.type in DIGIT_TYPES;
  const spellMode = isDigits || f.type === 'date' ? 'digits' : f.type === 'pan' ? 'mixed' : 'letters';
  present('value', {
    ...common,
    digits: isDigits ? DIGIT_TYPES[f.type] : 0,
    keypad: isDigits,
    ask: lines(fmt(p.forWhom === 'other' ? 'askFieldOther' : 'askFieldYou', { label })),
    help: isDigits ? 'helpNumber' : undefined,
    spell: { mode: spellMode, maxLen: f.type === 'pan' ? 10 : isDigits && DIGIT_TYPES[f.type] <= 12 ? DIGIT_TYPES[f.type] || undefined : undefined, field: f.id, onDone: (v) => takeFieldValue(i, v, false) },
    onValue: (text, { low }) => takeFieldValue(i, text, low),
  }, { before });
}

// Check one paper-form answer, then read it back for "Is this right?".
function takeFieldValue(i, raw, low) {
  const p = state.paper;
  const f = p.form.fields[i];
  const label = fieldLabel(f);
  const retry = (msg) => {
    if (state.kind === 'spell') { askFieldValue(i, [L(msg)]); return; }
    retryValue(msg);
  };
  const lengthMsg = (n, m) => fmt('lengthWrong', { n, m, label: state.lang === 'en' ? label.toLowerCase() : label });
  let value;
  let spoken;
  let digitsReadBack = false;

  if (f.type in DIGIT_TYPES) {
    const d = parseSpokenNumber(raw).digits;
    if (!d) { retry(t('noDigits')); return; }
    if (f.type === 'phone') {
      if (d.length !== 10) { retry(lengthMsg(d.length, 10)); return; }
      if (!validateMobile(d)) { retry(t('mobileStart')); return; }
    } else if (f.type === 'aadhaar') {
      if (d.length !== 12) { retry(lengthMsg(d.length, 12)); return; }
      if (!validateAadhaar(d)) { retry(t('aadhaarInvalid')); return; }
    } else if (f.type === 'account' && (d.length < 9 || d.length > 18)) {
      retry(lengthMsg(d.length, '9–18'));
      return;
    }
    value = d;
    digitsReadBack = true;
  } else if (f.type === 'date') {
    value = parseSpokenDate(raw);
    if (!value) { retry(t('dateInvalid')); return; }
    spoken = value;
  } else if (f.type === 'pan') {
    value = parseLettersAndDigits(raw);
    if (!validatePan(value)) {
      if (state.kind !== 'spell' && rejected(f.id) >= 2) { offerSpell(state.valueSpec.spell, () => askFieldValue(i)); return; }
      retry(t('panInvalid'));
      return;
    }
    spoken = value.split('').join(' ');
  } else {
    const text = String(raw || '').trim();
    if (!text) { retry(t('emptyAnswer')); return; }
    value = toEnglishLetters(text);
    spoken = text;
  }

  const shownNow = digitsReadBack ? groupDigits(value) : value;
  const onYes = () => { p.answers[f.id] = value; p.shown[f.id] = shownNow; askField(i + 1); };
  const onNo = () => {
    const spell = { mode: digitsReadBack || f.type === 'date' ? 'digits' : f.type === 'pan' ? 'mixed' : 'letters', field: f.id, onDone: (v) => takeFieldValue(i, v, false) };
    if (rejected(f.id) >= 2) offerSpell(spell, () => askFieldValue(i, [L(t('okay'))]));
    else askFieldValue(i, [L(t('okay'))]);
  };
  // The confirm caption shows the full value once, so it can be checked;
  // everywhere else Aadhaar, PAN and account numbers are masked.
  if (digitsReadBack) confirmDigits({ field: f.id, digits: value, low, onYes, onNo, screen: 'paperform' });
  else confirmText({ field: f.id, spoken, shown: shownNow, low, onYes, onNo, screen: 'paperform' });
}

function showOverlay(before = []) {
  checkpoint('overlay', showOverlay);
  present('confirm', {
    screen: 'overlay',
    ask: () => [L(t('overlayIntro'))],
    help: 'helpConfirm',
    onYes: makePdf,
    onNo: askFinishPaper,
  }, { before });
}

function makePdf() {
  const p = state.paper;
  const canvas = composeFilledForm(p.source, p.form.fields, p.answers, t('pdfFooter'));
  const blob = canvasToPdfBlob(canvas);
  if (p.pdfUrl) URL.revokeObjectURL(p.pdfUrl);
  p.pdfUrl = URL.createObjectURL(blob);
  p.pdfSize = blob.size;
  const link = $('pdf-link');
  link.href = p.pdfUrl;
  link.download = 'vaaniform-filled-form.pdf';
  link.textContent = t('downloadPdf');
  link.hidden = false;
  askFinishPaper([L(t('pdfReady'))]);
}

function askFinishPaper(before = []) {
  present('choice', {
    screen: 'overlay',
    ask: () => [L(t('askFinish'))],
    help: 'helpChoice',
    options: [{ id: 'finish', label: t('finishPaper'), words: DONE_WORDS }],
    onPick: finishPaper,
    onYesNo: (yn) => (yn === 'yes' ? finishPaper() : present('choice', state.spec)),
  }, { before });
}

function finishPaper() {
  clearPhoto();
  state.paper = null;
  finish([L(t('photoDeleted'))]);
}

// ---------- Screen ----------

const SCREENS = ['language', 'bill', 'tap', 'paper', 'paperform', 'overlay'];

function render() {
  const s = state.screen;
  for (const name of SCREENS) $('screen-' + name).hidden = s !== name;
  renderChoices();
  renderFallback();
  renderCommands();
  renderSpell();
  renderForms();
  if (s === 'tap') renderTap();
  if (s === 'paper') renderPaper();
  if (s === 'overlay') renderOverlay();
  updateMicStatus();
}

function makeButton(label, onClick, cls = 'choice') {
  const b = document.createElement('button');
  b.className = cls;
  b.textContent = label;
  if (state.lang) b.lang = state.lang;
  b.addEventListener('click', onClick);
  return b;
}

function renderChoices() {
  const box = $('choices');
  box.textContent = '';
  const spec = state.spec;
  const kind = state.kind;
  const act = (fn) => () => { if (state.spec !== spec) return; stopListening(); stopSpeaking(); fn(); };
  if (kind === 'confirm') {
    box.classList.add('confirm');
    box.append(
      makeButton(t('yes'), act(() => answerConfirm('yes', spec)), 'choice yes'),
      makeButton(t('no'), act(() => answerConfirm('no', spec)), 'choice no'),
    );
  } else if (kind === 'choice') {
    box.classList.remove('confirm');
    for (const o of spec.options) {
      const b = makeButton(o.label, act(() => spec.onPick(o.id)));
      b.dataset.option = o.id;
      box.append(b);
    }
  } else if (kind === 'spell') {
    box.classList.add('confirm');
    box.append(
      makeButton(t('btnDelete'), act(() => { state.spellBuffer = state.spellBuffer.slice(0, -1); renderSpell(); echoSpell(t('spellDeleted')); })),
      makeButton(t('btnDone'), act(finishSpell), 'choice yes'),
    );
  }
  box.hidden = !box.children.length;
}

function renderFallback() {
  const spec = state.spec;
  const kind = state.kind;
  const wanted = (kind === 'value' || kind === 'spell') && (state.fallbackShown || !state.micAvailable);
  $('fallback').hidden = !wanted;
  if (!wanted) return;
  const digitsOnly = kind === 'spell' ? spec.mode === 'digits' : Boolean(spec.digits || spec.keypad);
  $('fallback-keypad').hidden = !digitsOnly;
  $('fallback-text').hidden = digitsOnly;
  $('keypad').setAttribute('aria-label', t('keypadLabel'));
  $('key-del').setAttribute('aria-label', t('btnDelete'));
  $('key-done').setAttribute('aria-label', t('btnDone'));
  $('keypad-display').textContent = state.typed ? groupDigits(state.typed) : '—';
  const input = $('text-input');
  input.placeholder = t('typeHere');
  input.setAttribute('aria-label', t('typeHere'));
  $('text-done').textContent = t('btnDone');
}

function renderCommands() {
  const nav = $('commands');
  const kind = state.kind;
  const spec = state.spec;
  const show = Boolean(state.lang) && ['value', 'choice', 'confirm', 'spell', 'tap'].includes(kind);
  nav.hidden = !show;
  if (!show) return;
  const labels = { repeat: 'btnRepeat', back: 'btnBack', skip: 'btnSkip', spell: 'btnSpell', help: 'btnHelp' };
  nav.querySelectorAll('button').forEach((b) => {
    const cmd = b.dataset.cmd;
    b.textContent = t(labels[cmd]);
    b.lang = state.lang;
    b.hidden = (cmd === 'spell' && !(spec && spec.spell)) || (cmd === 'skip' && !(spec && spec.onSkip));
  });
}

function renderSpell() {
  const el = $('spell-buffer');
  el.hidden = state.kind !== 'spell';
  el.textContent = state.spellBuffer.replace(/ /g, '␣') || '…';
}

function renderForms() {
  renderBill();
  renderPaperForm();
}

function renderBill() {
  if (!state.lang || state.screen !== 'bill') return;
  const s = state.spec || {};
  const b = state.bill;
  $('bill-title').textContent = t('formTitle');
  $('label-name').textContent = t('fieldName');
  $('label-consumer').textContent = t('fieldConsumer');
  $('label-mobile').textContent = t('fieldMobile');
  $('label-login').textContent = t('fieldLogin');
  $('label-password').textContent = t('fieldPassword') + ':';
  $('label-amount').textContent = t('fieldAmount');
  $('value-amount').textContent = t('amountShown');

  for (const field of ['name', 'consumer', 'mobile', 'login', 'amount']) {
    const row = document.querySelector('#screen-bill .field[data-field="' + field + '"]');
    const active = s.field === field;
    row.classList.toggle('active', active);
    if (active) row.setAttribute('aria-current', 'step'); else row.removeAttribute('aria-current');
  }
  for (const field of ['name', 'consumer', 'mobile']) {
    const value = $('value-' + field);
    const preview = s.field === field && state.kind === 'value' && field !== 'name' && state.preview;
    const v = preview ? state.preview : b[field];
    value.textContent = field === 'name' ? v : groupDigits(v);
    value.classList.toggle('preview', Boolean(preview));
  }
  const login = b.login;
  $('row-login').hidden = !login;
  if (login) {
    $('value-login').textContent = loginLabel(login.key) + ' — ' + login.username;
    const dots = $('value-password');
    dots.textContent = '●'.repeat(login.length);
    dots.setAttribute('aria-label', t('passwordHidden'));
  }
  const banner = $('paid-banner');
  banner.hidden = !b.paid;
  banner.textContent = b.paid ? '✓ ' + t('paidBanner') : '';
}

function renderTap() {
  const spec = state.spec;
  if (!spec || state.kind !== 'tap') return;
  $('fingerprint-label').textContent = t('confirmButton') + ' — ' + loginLabel(spec.loginKey);
  $('fingerprint-note').textContent = t('fingerprintNote');
}

function renderPaper() {
  $('lbl-take').textContent = t('takePhoto');
  $('lbl-upload').textContent = t('uploadPhoto');
  $('ai-summary').textContent = t('aiSettings');
  $('api-key-label').textContent = t('aiKeyLabel');
  $('api-key-save').textContent = t('aiKeySave');
  $('api-key-clear').textContent = t('aiKeyClear');
  $('ai-mode').textContent = t(getApiKey() ? 'aiModeLive' : 'aiModeMock');
}

function displayAnswer(f) {
  const p = state.paper;
  const v = p.shown[f.id] != null && p.shown[f.id] !== '' ? p.shown[f.id] : p.answers[f.id];
  if (!v) return '';
  return isSensitive(f) ? maskValue(p.answers[f.id], f.type) : v;
}

function renderPaperForm() {
  const p = state.paper;
  if (!state.lang || state.screen !== 'paperform' || !p || !p.form) return;
  $('paper-title').textContent = formTitle();
  const mock = $('paper-mock');
  mock.hidden = !p.mock;
  mock.textContent = t('mockNotice');
  const list = $('paper-fields');
  list.textContent = '';
  const activeId = state.spec && state.spec.field;
  for (const f of p.form.fields) {
    const row = document.createElement('div');
    row.className = 'field' + (f.id === activeId ? ' active' : '');
    row.dataset.field = f.id;
    if (f.id === activeId) row.setAttribute('aria-current', 'step');
    const dt = document.createElement('dt');
    dt.textContent = fieldLabel(f) + (f.required ? ' *' : '');
    const dd = document.createElement('dd');
    const blank = f.type === 'signature' || f.type === 'photo';
    dd.textContent = blank ? t('blank') : displayAnswer(f);
    if (blank) dd.classList.add('preview');
    row.append(dt, dd);
    list.append(row);
  }
}

function renderOverlay() {
  const p = state.paper;
  const wrap = $('overlay-wrap');
  if (!p || !p.source) { wrap.textContent = ''; return; }
  if (wrap.dataset.built === String(flowRun)) return;
  wrap.textContent = '';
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
    tag.className = 'overlay-answer';
    tag.dataset.field = f.id;
    tag.style.left = f.box.x * 100 + '%';
    tag.style.top = f.box.y * 100 + '%';
    tag.style.width = f.box.w * 100 + '%';
    tag.style.height = f.box.h * 100 + '%';
    const blank = f.type === 'signature' || f.type === 'photo';
    tag.textContent = blank ? '' : displayAnswer(f);
    if (blank) tag.classList.add('blank');
    tag.setAttribute('aria-label', fieldLabel(f) + ': ' + (tag.textContent || t('blank')));
    wrap.append(tag);
  }
  wrap.dataset.built = String(flowRun);
}

// ---------- Typing fallback ----------

function submitTyped(value) {
  const spec = state.spec;
  const v = String(value || '').trim();
  if (!v || !spec) return;
  stopListening();
  stopSpeaking();
  state.typed = '';
  $('text-input').value = '';
  showHeard(v);
  if (state.kind === 'spell') { state.spellBuffer = ''; spec.onDone(v); return; }
  if (state.kind === 'value') spec.onValue(v, { low: false });
}

$('keypad').addEventListener('click', (e) => {
  const key = e.target.closest('button');
  if (!key) return;
  const k = key.dataset.key;
  if (k === 'del') state.typed = state.typed.slice(0, -1);
  else if (k === 'done') { submitTyped(state.typed); return; }
  else state.typed += k;
  $('keypad-display').textContent = state.typed ? groupDigits(state.typed) : '—';
});
$('text-done').addEventListener('click', () => submitTyped($('text-input').value));
$('text-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') submitTyped(e.target.value); });

// ---------- Buttons ----------

langButtons.forEach((btn) => btn.addEventListener('click', () => chooseLanguage(btn.dataset.lang)));

$('btn-fingerprint').addEventListener('click', () => {
  const spec = state.spec;
  if (state.kind !== 'tap' || !spec) return;
  stopListening();
  stopSpeaking();
  spec.onTap();
});

$('commands').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-cmd]');
  if (!b) return;
  stopListening();
  stopSpeaking();
  runCommand(b.dataset.cmd);
});

$('file-camera').addEventListener('change', (e) => loadPhotoFile(e.target.files[0]));
$('file-upload').addEventListener('change', (e) => loadPhotoFile(e.target.files[0]));
$('api-key-save').addEventListener('click', () => { setApiKey($('api-key').value); $('api-key').value = ''; renderPaper(); });
$('api-key-clear').addEventListener('click', () => { setApiKey(''); $('api-key').value = ''; renderPaper(); });

micEl.addEventListener('click', () => {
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
    // Chrome may block speech until the page is tapped once.
    setSpeaking(false);
    showCaption(allLanguages('askLanguage'));
    updateMicStatus(allLanguages('tapScreenToHear'));
    const onFirstTap = (event) => {
      document.removeEventListener('pointerdown', onFirstTap, true);
      document.removeEventListener('keydown', onFirstTap, true);
      if (state.lang || event.target.closest('button')) { updateMicStatus(); return; }
      askLanguage().then((o) => { if (o === 'ok' && !state.lang) listenForLanguage(); });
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
window.VF = { state, CONFIG, submitTyped, runCommand };
