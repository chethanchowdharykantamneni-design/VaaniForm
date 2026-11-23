// VaaniForm — Step 2: language screen with speaking and listening.

const state = {
  lang: null,          // chosen language: 'hi' | 'te' | 'en'
  speaking: false,
  listening: false,
  listenLang: null,    // language the recognizer is currently using
  cycle: false,        // true while trying hi-IN → te-IN → en-IN
  micAvailable: true,
};

const captionEl = document.getElementById('caption');
const heardEl = document.getElementById('heard');
const noticeEl = document.getElementById('notice');
const micEl = document.getElementById('mic');
const micStatusEl = document.getElementById('mic-status');
const langButtons = document.querySelectorAll('.choice[data-lang]');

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
let afterSpeaking = null;    // callback waiting for speech to finish
const liveUtterances = [];   // keep references so Chrome fires 'end' reliably

function pickVoice(code) {
  if (!synth) return null;
  const voices = synth.getVoices();
  return voices.find((v) => v.lang === code)
      || voices.find((v) => v.lang.replace('_', '-').startsWith(code.slice(0, 2)))
      || null;
}

function speakOne(text, lang) {
  return new Promise((resolve) => {
    showCaption(text, lang);
    if (!synth) { setTimeout(() => resolve('ok'), 1500); return; }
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

// Speak lines one after another. lines: [{ text, lang }]
// Resolves to 'ok', 'cancelled' or 'blocked' (browser needs a tap first).
async function speak(lines) {
  const run = ++speakRun;
  if (synth) synth.cancel();
  setSpeaking(true);
  let outcome = 'ok';
  for (const line of lines) {
    if (run !== speakRun) { outcome = 'cancelled'; break; }
    const result = await speakOne(line.text, line.lang);
    if (result === 'not-allowed') { outcome = 'blocked'; break; }
    if (result === 'interrupted' || result === 'canceled') { outcome = 'cancelled'; break; }
  }
  if (run === speakRun) setSpeaking(false);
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
let recognizer = null;
let listenRun = 0;

function setListening(on) {
  state.listening = on;
  micEl.classList.toggle('listening', on);
  micEl.setAttribute('aria-pressed', String(on));
  updateMicStatus();
}

function updateMicStatus(text) {
  if (text) { micStatusEl.textContent = text; return; }
  if (!state.micAvailable) micStatusEl.textContent = 'Microphone off';
  else if (state.listening) micStatusEl.textContent = 'Listening… ' + I18N.nativeName[state.listenLang];
  else if (afterSpeaking || state.cycle) micStatusEl.textContent = 'Wait…';
  else micStatusEl.textContent = 'Tap to speak';
}

function micUnavailable() {
  state.micAvailable = false;
  stopListening();
  micEl.disabled = true;
  micEl.setAttribute('aria-disabled', 'true');
  showNotice(allLanguages('micUnavailable'));
  updateMicStatus();
}

// Find which language the heard text names, or null.
function matchLanguage(text) {
  const t = text.toLowerCase().normalize('NFC');
  for (const lang of I18N.order) {
    if (I18N.languageWords[lang].some((w) => t.includes(w.normalize('NFC')))) return lang;
  }
  return null;
}

// Try hi-IN, then te-IN, then en-IN until one recognizes a language name.
function startListening() {
  if (!state.micAvailable) return;
  if (state.speaking) {
    // Never listen while speaking: wait for the line to finish.
    afterSpeaking = startListening;
    updateMicStatus();
    return;
  }
  showNotice('');
  showHeard('');
  const run = ++listenRun;
  state.cycle = true;
  tryLanguage(0, run);
}

// Before listening in the next language, ask the user (in that language)
// to say it again, so they know a new try has started.
function askAgainThen(index, run) {
  if (run !== listenRun) return;
  if (index >= I18N.order.length) {
    state.cycle = false;
    setListening(false);
    showNotice(allLanguages('notUnderstood'));
    return;
  }
  const lang = I18N.order[index];
  speak([{ text: I18N.sayAgain[lang], lang }]).then((outcome) => {
    if (run !== listenRun || outcome === 'cancelled') return;
    tryLanguage(index, run);
  });
}

function tryLanguage(index, run) {
  if (run !== listenRun) return;

  const rec = new Recognition();
  recognizer = rec;
  rec.lang = I18N.speechCode[I18N.order[index]];
  rec.interimResults = false;
  rec.continuous = false;
  rec.maxAlternatives = 5;

  let matched = false;
  let fatal = false;

  rec.onstart = () => {
    if (run !== listenRun) return;
    state.listenLang = I18N.order[index];
    setListening(true);
  };

  rec.onresult = (event) => {
    if (run !== listenRun) return;
    const alternatives = Array.from(event.results[0]).map((a) => a.transcript);
    showHeard(alternatives[0]);
    for (const text of alternatives) {
      const lang = matchLanguage(text);
      if (lang) { matched = true; chooseLanguage(lang); return; }
    }
  };

  rec.onerror = (event) => {
    if (run !== listenRun) return;
    if (event.error === 'not-allowed' || event.error === 'service-not-allowed' || event.error === 'audio-capture') {
      fatal = true;
      micUnavailable();
    } else if (event.error === 'network') {
      fatal = true;
      state.cycle = false;
      setListening(false);
      showNotice(allLanguages('needsInternet'));
    }
    // 'no-speech' and 'no-match' fall through to onend, which tries the next language.
  };

  rec.onend = () => {
    if (recognizer === rec) recognizer = null;
    if (run !== listenRun || matched || fatal) {
      if (run === listenRun) setListening(false);
      return;
    }
    setListening(false);            // ring off while the prompt is spoken
    askAgainThen(index + 1, run);
  };

  try {
    rec.start();
  } catch (err) {
    state.cycle = false;
    setListening(false);
  }
}

function stopListening() {
  listenRun++;
  state.cycle = false;
  afterSpeaking = null;
  if (recognizer) { recognizer.abort(); recognizer = null; }
  setListening(false);
}

// ---------- Choosing a language ----------

function chooseLanguage(lang) {
  stopListening();
  stopSpeaking();
  state.lang = lang;
  document.documentElement.lang = lang;
  langButtons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lang === lang)));
  showNotice('');
  speak([{ text: I18N.languageSelected[lang], lang }]);
}

// ---------- Start ----------

function askLanguage() {
  return speak(I18N.order.map((lang) => ({ text: I18N.askLanguage[lang], lang })));
}

langButtons.forEach((btn) => {
  btn.addEventListener('click', () => chooseLanguage(btn.dataset.lang));
});

micEl.addEventListener('click', () => {
  if (state.listening || afterSpeaking || state.cycle) {
    const wasCycle = state.cycle;
    stopListening();
    if (wasCycle) stopSpeaking();   // also stop a "say it again" prompt
  } else {
    startListening();
  }
});

if (!Recognition) micUnavailable();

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
