// VaaniForm — voice flow: language, task, name, consumer number, mobile number.

const state = {
  lang: null,            // chosen language: 'hi' | 'te' | 'en'
  step: 'language',      // current step, see STEPS below
  data: { name: '', nameHeard: '', consumer: '', mobile: '' },
  preview: '',           // digits heard so far while a number is being spoken
  speaking: false,
  listening: false,
  listenLang: null,      // language the recognizer is using right now
  cycle: false,          // true while the language step tries hi → te → en
  micAvailable: true,
};

const $ = (id) => document.getElementById(id);
const captionEl = $('caption');
const heardEl = $('heard');
const noticeEl = $('notice');
const micEl = $('mic');
const micStatusEl = $('mic-status');
const langButtons = document.querySelectorAll('.choice[data-lang]');
const screens = { language: $('screen-language'), task: $('screen-task'), form: $('screen-form') };

// A line in the chosen language.
const t = (key) => I18N[key][state.lang || 'en'];
const line = (text, caption) => ({ text, lang: state.lang, caption });

// "9876543210" → "98765 43210" for easier reading.
const groupDigits = (d) => (d.length === 10 ? d.slice(0, 5) + ' ' + d.slice(5) : d);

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
let speakRun = 0;            // bumps on each new speak() so older sequences stop
let afterSpeaking = null;    // listening that waits for speech to finish
const liveUtterances = [];   // keep references so Chrome fires 'end' reliably

function pickVoice(code) {
  if (!synth) return null;
  const voices = synth.getVoices();
  return voices.find((v) => v.lang === code)
      || voices.find((v) => v.lang.replace('_', '-').startsWith(code.slice(0, 2)))
      || null;
}

// Speak one line. The caption shows `caption` if given, otherwise the spoken text.
function speakOne({ text, lang, caption }) {
  return new Promise((resolve) => {
    showCaption(caption != null ? caption : text, lang);
    if (!synth) { setTimeout(() => resolve('ok'), 1200); return; }
    const u = new SpeechSynthesisUtterance(text);
    u.lang = I18N.speechCode[lang];
    const voice = pickVoice(u.lang);
    if (voice) u.voice = voice;
    u.rate = 0.9;
    liveUtterances.push(u);
    const done = (result) => {
      liveUtterances.splice(liveUtterances.indexOf(u), 1);
      resolve(result);
    };
    u.onend = () => done('ok');
    u.onerror = (e) => done(e.error || 'error');
    synth.speak(u);
  });
}

// Speak lines one after another. lines: [{ text, lang, caption? }]
// Resolves to 'ok', 'cancelled' or 'blocked' (browser needs a tap first).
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
let currentHear = null;      // { cancel } for the recognizer that is running

function setListening(on, lang) {
  state.listening = on;
  state.listenLang = on ? lang : null;
  micEl.classList.toggle('listening', on);
  micEl.setAttribute('aria-pressed', String(on));
  updateMicStatus();
}

function updateMicStatus(text) {
  if (text) { micStatusEl.textContent = text; return; }
  const L = state.lang || 'en';
  if (!state.micAvailable) micStatusEl.textContent = I18N.micOff[L];
  else if (state.listening) {
    // Before a language is chosen, also show which language we are listening in.
    micStatusEl.textContent = I18N.listening[L] + (state.lang ? '' : ' ' + I18N.nativeName[state.listenLang]);
  }
  else if (state.speaking || afterSpeaking || state.cycle) micStatusEl.textContent = I18N.wait[L];
  else micStatusEl.textContent = I18N.tapToSpeak[L];
}

function micUnavailable() {
  state.micAvailable = false;
  stopListening();
  micEl.disabled = true;
  micEl.setAttribute('aria-disabled', 'true');
  showNotice(state.lang ? t('micUnavailable') : allLanguages('micUnavailable'));
  updateMicStatus();
}

// Listen once. lang: 'hi' | 'te' | 'en'.
// digits > 0: keep listening across pauses (numbers said in groups) until that
// many digits are heard or the user pauses for 2.5 seconds.
// Resolves to { status: 'ok', text, alternatives } or
// { status: 'nothing' | 'cancelled' | 'blocked' | 'network' | 'error' }.
function hear({ lang, digits = 0, alternatives = 3 }) {
  return new Promise((resolve) => {
    const rec = new Recognition();
    rec.lang = I18N.speechCode[lang];
    rec.maxAlternatives = alternatives;
    rec.continuous = digits > 0;
    rec.interimResults = digits > 0;

    let finals = [];
    let interim = '';
    let alts = [];
    let problem = null;
    let idleTimer = null;
    let stopped = false;

    const stop = () => { if (!stopped) { stopped = true; try { rec.stop(); } catch (e) { /* already stopped */ } } };
    const textSoFar = () => (finals.join(' ') + ' ' + interim).trim();

    rec.onstart = () => setListening(true, lang);

    rec.onresult = (event) => {
      if (!digits) {
        alts = Array.from(event.results[0]).map((a) => a.transcript);
        return;
      }
      finals = [];
      interim = '';
      for (let i = 0; i < event.results.length; i++) {
        const r = event.results[i];
        if (r.isFinal) finals.push(r[0].transcript);
        else interim += r[0].transcript;
      }
      const text = textSoFar();
      showHeard(text);
      state.preview = parseSpokenNumber(text).digits;
      renderForm();
      if (parseSpokenNumber(finals.join(' ')).digits.length >= digits) { stop(); return; }
      clearTimeout(idleTimer);
      idleTimer = setTimeout(stop, 2500);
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
      if (currentHear && currentHear.rec === rec) currentHear = null;
      setListening(false);
      const text = digits ? textSoFar() : (alts[0] || '').trim();
      if (problem === 'cancelled' || problem === 'blocked' || problem === 'network') resolve({ status: problem });
      else if (text) resolve({ status: 'ok', text, alternatives: digits ? [text] : alts });
      else resolve({ status: problem || 'nothing' });
    };

    currentHear = { rec, cancel: () => { problem = 'cancelled'; rec.abort(); } };
    try {
      rec.start();
    } catch (err) {
      currentHear = null;
      resolve({ status: 'error' });
    }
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

function handleHearProblem(status) {
  if (status === 'blocked') micUnavailable();
  else if (status === 'network') showNotice(state.lang ? t('needsInternet') : allLanguages('needsInternet'));
  // 'nothing' or 'cancelled': wait for the user to tap the mic again.
  updateMicStatus();
}

// ---------- Matching what was heard ----------

const normalise = (s) => String(s).normalize('NFC').toLowerCase().replace(/़/g, '');
const wordsOf = (s) => normalise(s).split(/[\s.,!?;:।॥'"]+/).filter(Boolean);

function matchLanguage(text) {
  const tx = normalise(text);
  for (const lang of I18N.order) {
    if (I18N.languageWords[lang].some((w) => tx.includes(normalise(w)))) return lang;
  }
  return null;
}

function matchTask(text) {
  const tx = normalise(text);
  return I18N.taskWords.some((w) => tx.includes(normalise(w)));
}

// 'yes', 'no' or null. "No" words win, so "not right" and "सही नहीं" count as no.
function matchYesNo(text) {
  const words = wordsOf(text);
  const has = (list) => list.some((w) => words.includes(normalise(w)));
  if (has(I18N.noWords)) return 'no';
  if (has(I18N.yesWords)) return 'yes';
  return null;
}

// ---------- Steps ----------

// ask: lines spoken when the step starts.
// listen: how to listen after asking (absent = do not listen).
// onHeard: what to do with what was heard.
const STEPS = {
  task: {
    ask: () => [line(t('askTask'))],
    listen: {},
    onHeard: (text) => (matchTask(text) ? openForm() : enterStep('task', { instead: [line(t('taskNotUnderstood'))] })),
  },
  name: {
    ask: () => [line(t('askName'))],
    listen: {},
    onHeard: (text) => {
      state.data.nameHeard = text;
      state.data.name = toEnglishLetters(text);
      enterStep('nameConfirm');
    },
  },
  nameConfirm: {
    // Speak the name as heard (better pronunciation); show it in English letters.
    ask: () => [line(state.data.nameHeard + '. ' + t('isRight'), state.data.name + '\n' + t('isRight'))],
    listen: {},
    onHeard: (text, alts) => confirmAnswer(alts),
  },
  consumer: {
    ask: () => [line(t('askConsumer'))],
    listen: { digits: 10 },
    onHeard: (text) => takeNumber('consumer', text),
  },
  consumerConfirm: {
    ask: () => readBack(state.data.consumer),
    listen: {},
    onHeard: (text, alts) => confirmAnswer(alts),
  },
  mobile: {
    ask: () => [line(t('askMobile'))],
    listen: { digits: 10 },
    onHeard: (text) => takeNumber('mobile', text),
  },
  mobileConfirm: {
    ask: () => readBack(state.data.mobile),
    listen: {},
    onHeard: (text, alts) => confirmAnswer(alts),
  },
  filled: {
    ask: () => [line(t('detailsFilled'))],
  },
};

// What comes after a confirmed field, and which field a confirm step is about.
const NEXT_AFTER_YES = { nameConfirm: 'consumer', consumerConfirm: 'mobile', mobileConfirm: 'filled' };
const FIELD_OF = { nameConfirm: 'name', consumerConfirm: 'consumer', mobileConfirm: 'mobile' };

let flowRun = 0;   // bumps on every step change so older steps stop

// Start a step: speak its question (or `instead` lines), then listen.
async function enterStep(step, { before = [], instead = null } = {}) {
  stopListening();
  const run = ++flowRun;
  state.step = step;
  state.preview = '';
  showHeard('');
  render();
  const outcome = await speak([...before, ...(instead || STEPS[step].ask())]);
  if (run !== flowRun || outcome !== 'ok') return;
  listenForStep();
}

async function listenForStep() {
  const step = STEPS[state.step];
  if (!step || !step.listen || !state.micAvailable) return;
  if (state.speaking) { afterSpeaking = listenForStep; updateMicStatus(); return; }
  const run = flowRun;
  showNotice('');
  const res = await hear({ lang: state.lang, digits: step.listen.digits || 0 });
  if (run !== flowRun) return;
  if (res.status !== 'ok') { state.preview = ''; renderForm(); handleHearProblem(res.status); return; }
  if (!step.listen.digits) showHeard(res.text);
  step.onHeard(res.text, res.alternatives);
}

function openForm() {
  enterStep('name', { before: [line(t('formOpened'))] });
}

function takeNumber(field, text) {
  const { digits } = parseSpokenNumber(text);
  const valid = field === 'consumer' ? validateConsumerNumber(digits) : validateMobile(digits);
  if (valid) {
    state.data[field] = digits;
    enterStep(field + 'Confirm');
  } else {
    enterStep(field, { instead: [line(t(field + 'Invalid'))] });
  }
}

// Read a number back one digit at a time, then ask "Is this right?".
function readBack(digits) {
  const shown = groupDigits(digits);
  const words = I18N.digitWords[state.lang];
  return [
    line(t('iHeard'), shown),
    ...digits.split('').map((d) => line(words[Number(d)], shown)),
    line(t('isRight'), shown + '\n' + t('isRight')),
  ];
}

function confirmAnswer(alternatives) {
  const answer = alternatives.map(matchYesNo).find(Boolean) || null;
  answerConfirm(answer);
}

function answerConfirm(answer) {
  const step = state.step;
  if (!FIELD_OF[step]) return;   // only confirm steps take yes or no
  if (answer === 'yes') {
    enterStep(NEXT_AFTER_YES[step]);
  } else if (answer === 'no') {
    const field = FIELD_OF[step];
    state.data[field] = '';
    if (field === 'name') state.data.nameHeard = '';
    enterStep(field, { before: [line(t('okay'))] });
  } else {
    enterStep(step, { instead: [line(t('sayYesNo'))] });
  }
}

// ---------- Language step ----------

// Try hi-IN, then te-IN, then en-IN until a language name is recognised.
// Before each new try, ask (in that language) to say it again.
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
    } else if (res.status !== 'nothing') {
      state.cycle = false;
      handleHearProblem(res.status);
      return;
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
  showNotice('');
  enterStep('task', { before: [{ text: I18N.languageSelected[lang], lang }] });
}

function askLanguage() {
  return speak(I18N.order.map((lang) => ({ text: I18N.askLanguage[lang], lang })));
}

// ---------- Screen ----------

function render() {
  const s = state.step;
  screens.language.hidden = s !== 'language';
  screens.task.hidden = s !== 'task';
  screens.form.hidden = s === 'language' || s === 'task';
  if (state.lang) {
    $('task-bill').textContent = t('taskButton');
    $('task-bill').lang = state.lang;
  }
  renderForm();
  updateMicStatus();
}

function renderForm() {
  if (!state.lang) return;
  const s = state.step;
  $('form-title').textContent = t('formTitle');
  $('label-name').textContent = t('fieldName');
  $('label-consumer').textContent = t('fieldConsumer');
  $('label-mobile').textContent = t('fieldMobile');

  const active = FIELD_OF[s] || (['name', 'consumer', 'mobile'].includes(s) ? s : null);
  for (const field of ['name', 'consumer', 'mobile']) {
    const row = document.querySelector('.field[data-field="' + field + '"]');
    const value = $('value-' + field);
    const isActive = field === active;
    row.classList.toggle('active', isActive);
    if (isActive) row.setAttribute('aria-current', 'step'); else row.removeAttribute('aria-current');

    const showPreview = isActive && s === field && field !== 'name' && state.preview;
    const v = showPreview ? state.preview : state.data[field];
    value.textContent = field === 'name' ? v : groupDigits(v);
    value.classList.toggle('preview', Boolean(showPreview));
  }

  const confirming = Boolean(FIELD_OF[s]);
  $('confirm-buttons').hidden = !confirming;
  $('btn-yes').textContent = t('yes');
  $('btn-no').textContent = t('no');
}

// ---------- Buttons ----------

langButtons.forEach((btn) => {
  btn.addEventListener('click', () => chooseLanguage(btn.dataset.lang));
});

$('task-bill').addEventListener('click', openForm);
$('btn-yes').addEventListener('click', () => answerConfirm('yes'));
$('btn-no').addEventListener('click', () => answerConfirm('no'));

micEl.addEventListener('click', () => {
  if (state.listening || afterSpeaking || state.cycle) {
    const wasCycle = state.cycle;
    stopListening();
    if (wasCycle) stopSpeaking();   // also stop a "say it again" prompt
    return;
  }
  if (state.step === 'language') listenForLanguage();
  else listenForStep();
});

// ---------- Start ----------

if (!Recognition) micUnavailable();
render();

// Chrome may block speech until the user has tapped the page once.
// If so, the first tap anywhere (other than a button) plays the question.
function speakQuestionOnLoad() {
  askLanguage().then((outcome) => {
    if (outcome !== 'blocked') return;
    setSpeaking(false);
    showCaption(allLanguages('askLanguage'));
    updateMicStatus('Tap the screen to hear the question');
    const onFirstTap = (event) => {
      document.removeEventListener('pointerdown', onFirstTap, true);
      document.removeEventListener('keydown', onFirstTap, true);
      if (state.lang || event.target.closest('button')) { updateMicStatus(); return; }
      askLanguage();
    };
    document.addEventListener('pointerdown', onFirstTap, true);
    document.addEventListener('keydown', onFirstTap, true);
  });
}

// Voices load asynchronously in Chrome; wait briefly for them.
if (synth && synth.getVoices().length === 0) {
  let started = false;
  const go = () => { if (!started) { started = true; speakQuestionOnLoad(); } };
  synth.addEventListener('voiceschanged', go, { once: true });
  setTimeout(go, 1000);
} else {
  speakQuestionOnLoad();
}
