// VaaniForm — a voice translator and form filler for 11 Indian languages.
// Home offers two things: translating a conversation (this file) and filling a paper
// form by speaking (formfill.js).
//
// Person A and person B each have a language and a microphone. One of them taps their
// mic and speaks; Sarvam AI turns the speech into text, translates it into the other
// person's language, and (when the voice is on) speaks the translation. Tapping the mic
// again finishes early. Either person can type instead.
//
// Hearing: Sarvam speech to text when available, else the browser's recogniser.
// Translating: Sarvam (mayura:v1). Speaking: Sarvam's natural voice, else the device's.
// The conversation lives only in this page: it is never stored.

const params = new URLSearchParams(location.search);
const CONFIG = {
  silenceMs: Number(params.get('silence')) || 7000,   // nothing said for this long: stop
  idleMs: Number(params.get('idle')) || 1500,         // a pause this long ends a turn
};

const other = (who) => (who === 'a' ? 'b' : 'a');

const state = {
  screen: 'welcome',
  ui: UI_LANGS.includes(storeGet('ui', '')) ? storeGet('ui', '') : 'en',
  ...getLanguagePair(LANGUAGE_CODES),   // a, b, chosen
  messages: [],
  listeningWho: null,
  translatingWho: null,
  sttBusy: false,
  live: '',
  sideError: { a: '', b: '' },
  typingWho: null,
  micAvailable: true,
  clearArmed: false,
  noticeKey: '',
  style: storeGet('style', 'everyday') === 'formal' ? 'formal' : 'everyday',
};

const $ = (id) => document.getElementById(id);
const t = (key) => t0(key, state.ui);
const fmt = (key, vars) => t(key).replace(/\{(\w+)\}/g, (_, k) => (vars[k] == null ? '' : vars[k]));
const nativeName = (code) => langInfo(code).native;
// Words under each person's microphone are for that person: in their own language when the
// app has it (Hindi, Telugu, English), otherwise English. Person A's side follows the app language.
const sideUi = (who) => (who === 'a' ? state.ui : UI_LANGS.includes(state.b) ? state.b : 'en');
const ts = (who, key, vars = {}) => t0(key, sideUi(who)).replace(/\{(\w+)\}/g, (_, k) => (vars[k] == null ? '' : vars[k]));

// ---------- Voice ----------

const voicePrefs = getVoicePrefs();
if (params.get('voice') === 'on') voicePrefs.on = true;
if (params.get('voice') === 'off') voicePrefs.on = false;
const saveVoicePrefs = () => setVoicePrefs(voicePrefs);

const micManager = new MicPermissionManager();
const voiceManager = new VoiceManager({
  micManager,
  getPrefs: () => voicePrefs,
  getConfig: () => CONFIG,
  onListeningChange: (on) => { cue(on); renderDock(); if (window.FormFill) window.FormFill.renderDock(); },
  onSpeakingChange: () => renderDock(),
  onCaption: () => {},
  onLiveTranscript: (text) => { state.live = text; renderDock(); },
  onVisibilityPause: () => { state.listeningWho = null; renderDock(); },
  onSttProcessing: (on) => { state.sttBusy = on; renderDock(); if (window.FormFill) window.FormFill.renderDock(); if (window.Paper) window.Paper.renderMic(); },
  // How loud the microphone is right now: the listening button's ring grows with it.
  onLevel: (level) => document.documentElement.style.setProperty('--mic-level', level.toFixed(2)),
  onSttError: (err) => showNotice(err && (err.status === 401 || err.status === 403) ? 'sttBadKey'
    : err && err.status === 402 ? 'sarvamNoCredits' : err && err.code === 'proxy_down' ? 'helperStopped' : 'sttFailed'),
  onTtsError: (err) => showNotice(err && err.status === 402 ? 'sarvamNoCredits' : 'sarvamFailed'),
});

micManager.subscribe(() => {
  const available = micManager.isAvailable();
  if (available === state.micAvailable) return;
  state.micAvailable = available;
  if (!available) showNotice(micManager.insecureOrigin ? 'micInsecure' : micManager.isDenied() ? 'micDenied' : 'micUnavailable', { retry: micManager.isDenied() });
  else if (['micDenied', 'micUnavailable', 'micInsecure'].includes(state.noticeKey)) showNotice('');
  renderDock();
});

// ---------- Notices ----------

// Notices are about the conversation, so they show only on the conversation screen.
function showNotice(key, { retry = false } = {}) {
  state.noticeKey = key;
  state.noticeRetry = retry;
  const el = $('notice');
  el.hidden = !key || !noticesShown();
  $('notice-text').textContent = key ? noticeText(key) : '';
  const btn = $('btn-notice-retry');
  btn.hidden = !retry;
  btn.textContent = noticeText('micTryAgain');
}

// On a form screen, notices are in the language chosen for answering.
function noticeText(key) {
  return state.screen.startsWith('form-') && window.FormFill && window.FormFill.t ? window.FormFill.t(key) : t(key);
}

// The local server stopped, or came back.
window.addEventListener('sarvam-proxy', (e) => {
  if (e.detail.lost) showNotice('helperStopped');
  else if (['helperStopped', 'sttFailed', 'needSarvam'].includes(state.noticeKey)) showNotice('helperBack');
});

// Translation needs Sarvam (the local proxy, or a pasted key). Say so on the talk screen.
// Send a message on WhatsApp: it opens with the text ready, and you choose who gets it.
function sendWhatsApp(text) {
  window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank', 'noopener');
}

async function checkSarvam() {
  if (window.sarvamProxyCheck) await window.sarvamProxyCheck;
  if (location.protocol === 'file:') showNotice('fileOriginTip');
  else if (!sarvamReady()) showNotice('needSarvam');
  else if (state.noticeKey === 'needSarvam') showNotice('');
  // Safari: say once how to stop being asked for the microphone.
  if (location.protocol !== 'file:' && !permissionIsRemembered() && !window.fakeSpeech
      && !storeGet('safariTipShown', false) && !state.noticeKey) {
    storeSet('safariTipShown', true);
    showNotice('safariMicTip');
    setTimeout(() => { if (state.noticeKey === 'safariMicTip') showNotice(''); }, 15000);
  }
}

// ---------- Screens ----------

const SCREENS = ['welcome', 'home', 'details', 'setup', 'talk', 'letter-type', 'paper-upload', 'paper', 'message', 'form-lang', 'form-upload', 'form-check', 'form-fill', 'form-done'];
// Microphone notices only where a microphone is used; other notices on any working screen.
const MIC_NOTICES = ['micDenied', 'micUnavailable', 'micInsecure'];
const noticesShown = () => state.screen === 'talk' || state.screen === 'form-fill' || state.screen === 'paper' ||
  ((state.screen.startsWith('form-') || state.screen === 'message') &&!MIC_NOTICES.includes(state.noticeKey));

function show(screen) {
  if (state.screen !== screen) { const s = document.querySelector('.screens'); if (s) s.scrollTop = 0; }
  state.screen = screen;
  for (const name of SCREENS) $('s-' + name).hidden = name !== screen;
  $('dock').hidden = screen !== 'talk';
  $('form-dock').hidden = screen !== 'form-fill';
  $('welcome-dock').hidden = screen !== 'welcome';
  if (screen !== 'welcome' && state.listeningWho === 'welcome') { listenRun++; voiceManager.stopListening(); state.listeningWho = null; }
  if (screen !== 'welcome') state.welcomeError = false;
  if (screen !== 'home' && state.listeningWho === 'home') { listenRun++; voiceManager.stopListening(); state.listeningWho = null; }
  if (screen !== 'home') state.homeError = '';
  if (screen !== 'paper' && screen !== 'paper-upload' && window.Paper && window.Paper.state.source) window.Paper.leave();
  if (screen !== 'message' && window.Message && window.Message.state.stage !== 'pick') window.Message.leave();
  if (screen !== 'talk') closeType();
  render();
  explainScreen();
}

function goHome() {
  listenRun++;
  voiceManager.stopListening();
  voiceManager.stopSpeaking();
  state.listeningWho = null;
  if (window.FormFill) window.FormFill.leave();
  if (window.Paper) window.Paper.leave();
  if (window.Message) window.Message.leave();
  if (window.Details) window.Details.stop();
  if (state.noticeKey === 'needSarvam' || state.noticeKey === 'fileOriginTip') showNotice('');
  show('home');
}

function render() {
  document.documentElement.lang = state.ui;
  document.querySelectorAll('[data-t]').forEach((el) => {
    const v = I18N[el.dataset.t];
    if (v) { el.textContent = v[state.ui] != null ? v[state.ui] : v.en; el.lang = state.ui; }
  });
  const sound = $('btn-sound');
  sound.querySelector('.pill-icon').textContent = voicePrefs.on ? '🔊' : '🔇';
  sound.querySelector('.pill-text').textContent = t(voicePrefs.on ? 'voiceBtnOn' : 'voiceBtnOff');
  sound.setAttribute('aria-pressed', String(voicePrefs.on));
  sound.title = t(voicePrefs.on ? 'voiceOnHint' : 'voiceOffHint');
  $('btn-settings').querySelector('.pill-text').textContent = t('settings');
  $('btn-settings').setAttribute('aria-label', t('settings'));
  $('btn-help').setAttribute('aria-label', t('helpLabel'));
  $('btn-help').title = t('helpLabel');
  $('notice').hidden = !state.noticeKey || !noticesShown();
  if (state.noticeKey) $('notice-text').textContent = noticeText(state.noticeKey);
  $('btn-notice-retry').textContent = noticeText('micTryAgain');
  if (state.screen === 'setup') renderSetup();
  if (state.screen === 'talk') { renderPair(); renderChat(); renderDock(); }
  if (state.screen.startsWith('form-') && window.FormFill) window.FormFill.render();
  if ((state.screen === 'home' || state.screen === 'details') && window.Details) window.Details.render();
  if (state.screen === 'home') renderHome();
  if (state.screen === 'welcome') renderWelcome();
  if (state.screen === 'letter-type' && window.Letters) window.Letters.render();
  if (state.screen === 'paper' && window.Paper) window.Paper.render();
  if (state.screen === 'message' && window.Message) window.Message.render();
}

// ---------- Home: Namaste, three big tiles, and choosing by voice ----------

state.homeError = '';   // '' | a word key shown under the home microphone

function renderHome() {
  const name = window.Details && window.Details.items().name;
  const hello = $('home-hello-name');
  hello.hidden = !(name && name.said);
  $('home-hello-comma').hidden = hello.hidden;
  hello.textContent = name && name.said ? name.said : '';
  // A form left half-way (page closed or refreshed) can be continued.
  const draft = window.FormFill && window.FormFill.draftInfo();
  $('home-resume').hidden = !draft;
  if (draft) $('home-resume-where').textContent = fmt('resumeWhere', { title: draft.title, n: draft.n, m: draft.m });
  $('btn-easy').setAttribute('aria-pressed', String(extras.big));
  $('easy-state').textContent = t(extras.big ? 'easyOn' : 'easyOff');
  $('home-lang-name').textContent = nativeName(state.ui);
  $('btn-home-lang').setAttribute('aria-label', t('changeLanguage') + ': ' + langInfo(state.ui).english);
  renderHomeDock();
}

function renderHomeDock() {
  const mic = $('home-mic');
  const listening = state.listeningWho === 'home' && voiceManager.listening;
  const busy = state.listeningWho === 'home' && state.sttBusy;
  mic.dataset.state = busy ? 'processing' : listening ? 'listening' : state.homeError ? 'error' : 'idle';
  mic.setAttribute('aria-pressed', String(listening));
  const status = $('home-mic-status');
  status.classList.toggle('error', Boolean(state.homeError));
  status.textContent = busy ? t('understanding') : listening ? t('homeListening') : state.homeError ? t(state.homeError) : t('homeTapSpeak');
  // An example of what to say, while nothing else is going on.
  $('home-example').hidden = busy || listening || Boolean(state.homeError);
  $('home-example').textContent = fmt('homeExample', { x: t('tileForm') });
  mic.setAttribute('aria-label', status.textContent);
}

// What was said on Home, in Hindi, Telugu or English (either script) → which tile.
const HOME_WORDS = [
  ['message', ['message', 'sms', 'fraud', 'spam', 'scam', 'sandesh', 'dhokha', 'मैसेज', 'संदेश', 'धोखा', 'फ्रॉड', 'फ़्रॉड', 'स्पैम', 'మెసేజ్', 'సందేశం', 'మోసం', 'ఫ్రాడ్', 'స్పామ్']],
  ['letter', ['letter', 'patra', 'chitthi', 'lekha', 'uttaram', 'पत्र', 'चिट्ठी', 'लेटर', 'లేఖ', 'ఉత్తరం', 'లెటర్']],
  ['paper', ['paper', 'read', 'padh', 'kagaz', 'kaagaz', 'chaduv', 'bill', 'notice', 'काग़ज़', 'कागज', 'पढ़', 'पेपर', 'बिल', 'नोटिस', 'కాగితం', 'పేపర్', 'చదువ', 'చదివ', 'బిల్లు', 'నోటీసు']],
  ['details', ['detail', 'my info', 'saved', 'विवरण', 'जानकारी', 'डिटेल', 'వివరాల', 'వివరాలు', 'డీటెయిల్', 'సమాచారం', 'vivaral', 'jaankari', 'jankari']],
  ['form', ['form', 'farm', 'fill', 'application', 'फ़ॉर्म', 'फॉर्म', 'फार्म', 'फ़ार्म', 'फ़ॉम', 'फॉम', 'आवेदन', 'ఫారం', 'ఫారమ్', 'ఫామ్', 'ఫాం', 'ఫార్మ్', 'నింప', 'దరఖాస్తు']],
  ['talk', ['talk', 'translat', 'conversation', 'speak', 'baat', 'bat kar', 'matlad', 'बात', 'अनुवाद', 'ट्रांसलेट', 'बोल', 'మాట్లాడ', 'అనువాద', 'సంభాషణ', 'ట్రాన్స్లేట్']],
];
function homeChoice(text) {
  const s = String(text || '').normalize('NFC').toLowerCase();
  for (const [what, words] of HOME_WORDS) if (words.some((w) => s.includes(w))) return what;
  return null;
}
function openHomeChoice(what) {
  if (what === 'talk') $('btn-home-translate').click();
  else if (what === 'form') $('btn-home-form').click();
  else if (what === 'letter') $('btn-home-letter').click();
  else if (what === 'paper') $('btn-home-paper').click();
  else if (what === 'message') { window.Message.open('home'); checkSarvam(); }
  else if (what === 'details') $('btn-home-details').click();
}

// What was said on Home in another language: Sarvam puts it in English, then the same words apply.
async function homeChoiceAnyLanguage(text) {
  const what = homeChoice(text);
  if (what || ['en', 'hi', 'te'].includes(state.ui) || !sarvamReady()) return what;
  return homeChoice(await sarvamTranslate(text, state.ui, 'en').catch(() => ''));
}

async function onHomeMic() {
  if (state.listeningWho === 'home') { voiceManager.finishListening(); return; }
  const run = ++listenRun;
  voiceManager.stopSpeaking();
  await voiceManager.stopListening();
  if (run !== listenRun) return;
  state.homeError = '';
  state.listeningWho = 'home';
  renderHomeDock();
  const res = await voiceManager.listen({ lang: 'auto', free: true });
  if (run !== listenRun) return;
  state.listeningWho = null;
  if (res.status === 'ok' && res.text.trim()) {
    const what = await homeChoiceAnyLanguage(res.text);
    if (run !== listenRun) return;
    if (what) { openHomeChoice(what); return; }
    state.homeError = 'homeNotUnderstood';
  } else if (res.status === 'blocked' || res.status === 'unavailable') {
    state.micAvailable = false;
    state.homeError = micManager.isDenied() ? 'micDenied' : 'micUnavailable';
  } else if (res.status !== 'cancelled') state.homeError = res.reason === 'sayAgain' ? 'sayAgain' : 'heardNothing';
  renderHomeDock();
}
$('home-mic').addEventListener('click', onHomeMic);
$('btn-home-lang').addEventListener('click', () => show('welcome'));
$('btn-resume').addEventListener('click', () => window.FormFill.resume().then((ok) => { if (!ok) render(); }));
$('btn-resume-delete').addEventListener('click', () => { window.FormFill.clearDraft(); render(); });
$('btn-easy').addEventListener('click', () => setEasy(!extras.big));
$('btn-home-help').addEventListener('click', openHelp);

// ---------- Help on every screen ----------

const HELP_KEYS = {
  welcome: 'helpWelcome', home: 'helpHome', details: 'helpDetails', setup: 'helpSetup', talk: 'helpTalk', 'letter-type': 'helpLetter', 'paper-upload': 'helpPaper', paper: 'helpPaper', message: 'helpMessage',
  'form-lang': 'helpFormLang', 'form-upload': 'helpUpload', 'form-check': 'helpCheck', 'form-fill': 'helpFill', 'form-done': 'helpDone',
};
// On form screens, in the language the person is answering in.
const helpLang = () => (state.screen.startsWith('form-') && window.FormFill && window.FormFill.state.lang) || state.ui;
const helpText = (screen = state.screen) => noticeText(HELP_KEYS[screen] || 'helpHome');

function openHelp() {
  $('help-text').textContent = helpText();
  $('help-text').lang = scriptLang(helpLang());
  if (!$('help').open) $('help').showModal();
  if (extras.big) readHelp();
}
function readHelp() {
  if (state.listeningWho || (window.FormFill && window.FormFill.state.listening)) return;   // never over someone speaking
  voiceManager.speak([{ say: helpText(), lang: helpLang() }], { force: true });
}
$('btn-help').addEventListener('click', openHelp);
$('btn-help-read').addEventListener('click', readHelp);
$('btn-help-close').addEventListener('click', () => { voiceManager.stopSpeaking(); $('help').close(); });
$('btn-help-tour').addEventListener('click', () => { $('help').close(); openTour(); });

// Easy Mode: bigger text and buttons, stronger colours, fewer extras, and each screen
// explained aloud when it opens.
function setEasy(on) {
  extras.big = on;
  storeSet('big', on);
  applyBig();
  render();
  if (on) readHelp();
}
let lastExplained = '';
function explainScreen() {
  // Form filling already reads every question aloud.
  if (!extras.big || state.screen === 'form-fill' || lastExplained === state.screen) return;
  lastExplained = state.screen;
  setTimeout(readHelp, 400);
}

// ---------- The short introduction, the first time ----------

const TOUR = [['🌐', 'tour1T', 'tour1'], ['🎤', 'tour2T', 'tour2'], ['🗣️', 'tour3T', 'tour3'], ['✅', 'tour4T', 'tour4'], ['📄', 'tour5T', 'tour5']];
let tourStep = 0;
// Not over the automated tests (they ask for it with ?tour).
const tourAllowed = () => !new URLSearchParams(location.search).has('fakespeech') || new URLSearchParams(location.search).has('tour');
function openTour() {
  tourStep = 0;
  renderTour();
  if (!$('tour').open) $('tour').showModal();
}
function renderTour() {
  const [art, title, text] = TOUR[tourStep];
  $('tour-step').textContent = fmt('tourStep', { n: tourStep + 1, m: TOUR.length });
  $('tour-art').textContent = art;
  $('tour-title').textContent = t(title);
  $('tour-text').textContent = fmt(text, { lang: nativeName(state.ui) });
  $('tour-dots').textContent = '';
  TOUR.forEach((x, i) => { const d = document.createElement('span'); if (i === tourStep) d.className = 'on'; $('tour-dots').append(d); });
  $('btn-tour-next').textContent = t(tourStep === TOUR.length - 1 ? 'tourStart' : 'tourNext');
  $('btn-tour-skip').textContent = t('tourSkip');
  $('btn-tour-skip').hidden = tourStep === TOUR.length - 1;
  if (extras.big) voiceManager.speak([{ say: t(title) + '. ' + fmt(text, { lang: nativeName(state.ui) }), lang: state.ui }], { force: true });
}
function closeTour() {
  storeSet('tourDone', true);
  voiceManager.stopSpeaking();
  if ($('tour').open) $('tour').close();
}
$('btn-tour-next').addEventListener('click', () => { if (tourStep === TOUR.length - 1) closeTour(); else { tourStep++; renderTour(); } });
$('btn-tour-skip').addEventListener('click', closeTour);
$('tour').addEventListener('cancel', () => storeSet('tourDone', true));

// ---------- The first screen: choose your language ----------
// Tapping a language makes the whole app speak it, and makes it this person's own language in
// the translator, in forms and in saved details. It is remembered: next time the app opens on Home.

state.welcomeError = false;

function renderWelcome() {
  const grid = $('welcome-langs');
  if (!grid.children.length) {
    for (const l of LANGUAGES) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'pick-lang';
      b.dataset.lang = l.code;
      b.lang = l.code;
      const nat = document.createElement('span');
      nat.className = 'pick-native';
      nat.textContent = l.native;
      b.append(nat);
      if (l.code !== 'en') {
        const en = document.createElement('span');
        en.className = 'pick-en';
        en.lang = 'en';
        en.textContent = l.english;
        b.append(en);
      }
      b.addEventListener('click', () => chooseLanguage(l.code));
      grid.append(b);
    }
  }
  const chosen = storeGet('ui', '');
  for (const b of grid.children) {
    const on = b.dataset.lang === chosen;
    b.classList.toggle('selected', on);
    b.setAttribute('aria-pressed', String(on));
  }
  renderWelcomeDock();
}

function renderWelcomeDock() {
  const mic = $('welcome-mic');
  const listening = state.listeningWho === 'welcome' && voiceManager.listening;
  const busy = state.listeningWho === 'welcome' && state.sttBusy;
  mic.dataset.state = busy ? 'processing' : listening ? 'listening' : state.welcomeError ? 'error' : 'idle';
  mic.setAttribute('aria-pressed', String(listening));
  const status = $('welcome-mic-status');
  status.classList.toggle('error', state.welcomeError);
  // Nobody has chosen a language yet, so this line is in a few at once.
  status.textContent = busy ? '…' : listening ? 'Say your language · अपनी भाषा बोलें · మీ భాష చెప్పండి'
    : state.welcomeError ? 'Please tap your language · अपनी भाषा दबाएँ · మీ భాషపై నొక్కండి'
    : 'Or tap and say your language · या बोलें · లేదా చెప్పండి';
  mic.setAttribute('aria-label', status.textContent);
}

function chooseLanguage(code) {
  state.ui = code;
  storeSet('ui', code);
  try { sessionStorage.setItem(STORE.prefix + 'languageThisVisit', '1'); } catch (e) { /* blocked */ }
  if (state.a !== code) {
    if (state.b === code) state.b = state.a;
    state.a = code;
    setLanguagePair(state.a, state.b);
  }
  show('home');
  if (!storeGet('tourDone', false) && tourAllowed()) openTour();
}

// A language name said in any language or script, or else the language it was said in.
const LANGUAGE_WORDS = {
  hi: ['hindi', 'हिंदी', 'हिन्दी', 'హిందీ', 'ஹிந்தி', 'इंदी'],
  en: ['english', 'इंग्लिश', 'अंग्रेजी', 'अंग्रेज़ी', 'ఇంగ్లీష్', 'ఇంగ్లిష్', 'ஆங்கிலம்'],
  te: ['telugu', 'తెలుగు', 'तेलुगु', 'तेलुगू', 'தெலுங்கு'],
  ta: ['tamil', 'தமிழ்', 'तमिल', 'తమిళం', 'తమిళ'],
  kn: ['kannada', 'ಕನ್ನಡ', 'कन्नड़', 'कन्नड', 'కన్నడ'],
  ml: ['malayalam', 'മലയാളം', 'मलयालम', 'మలయాళం'],
  mr: ['marathi', 'मराठी', 'మరాఠీ'],
  bn: ['bengali', 'bangla', 'বাংলা', 'বাঙালি', 'बंगाली', 'बांग्ला'],
  gu: ['gujarati', 'ગુજરાતી', 'गुजराती'],
  pa: ['punjabi', 'panjabi', 'ਪੰਜਾਬੀ', 'पंजाबी'],
  od: ['odia', 'oriya', 'ଓଡ଼ିଆ', 'ଓଡିଆ', 'उड़िया', 'ओड़िया'],
};
function languageSaid(text, locale) {
  const s = String(text || '').normalize('NFC').toLowerCase();
  for (const [code, words] of Object.entries(LANGUAGE_WORDS)) if (words.some((w) => s.includes(w.normalize('NFC')))) return code;
  return codeForLocale(locale);
}

async function onWelcomeMic() {
  if (state.listeningWho === 'welcome') { voiceManager.finishListening(); return; }
  const run = ++listenRun;
  await voiceManager.stopListening();
  if (run !== listenRun) return;
  state.welcomeError = false;
  state.listeningWho = 'welcome';
  renderWelcomeDock();
  const res = await voiceManager.listen({ lang: 'auto', free: true });
  if (run !== listenRun) return;
  state.listeningWho = null;
  const code = res.status === 'ok' && res.text.trim() ? languageSaid(res.text, res.language) : null;
  if (code) { chooseLanguage(code); return; }
  state.welcomeError = res.status !== 'cancelled';
  renderWelcomeDock();
}
$('welcome-mic').addEventListener('click', onWelcomeMic);

// ---------- 2. Choosing the two languages ----------

// One person's list is open at a time; the other shows just their chosen language.
function renderSetup() {
  for (const who of ['a', 'b']) {
    const open = state.pickOpen === who;
    const head = $('head-' + who);
    head.setAttribute('aria-expanded', String(open));
    $('current-' + who).textContent = nativeName(state[who]) + ' · ' + langInfo(state[who]).english;
    $('current-' + who).lang = scriptLang(state[who]);
    const grid = $('pick-' + who);
    grid.hidden = !open;
    grid.textContent = '';
    for (const l of LANGUAGES) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'lang-option';
      b.setAttribute('role', 'radio');
      b.dataset.lang = l.code;
      b.setAttribute('aria-checked', String(state[who] === l.code));
      const taken = state[other(who)] === l.code;
      if (taken) b.setAttribute('aria-disabled', 'true');
      b.innerHTML = '<span class="ln"></span><span class="le"></span>';
      b.querySelector('.ln').textContent = l.native;
      b.querySelector('.ln').lang = l.code === 'od' ? 'or' : l.code;
      b.querySelector('.le').textContent = l.english;
      b.addEventListener('click', () => {
        if (taken) return;
        state[who] = l.code;
        // Chose your language: now choose theirs. Chose theirs: both are set.
        state.pickOpen = who === 'a' ? 'b' : null;
        renderSetup();
      });
      grid.append(b);
    }
  }
}

function swapLanguages() {
  [state.a, state.b] = [state.b, state.a];
  setLanguagePair(state.a, state.b);
}

function startTalking() {
  setLanguagePair(state.a, state.b);
  state.chosen = true;
  // Person A is the one holding the phone: the app is in their language, as on the first screen.
  if (state.ui !== state.a) { state.ui = state.a; storeSet('ui', state.a); }
  show('talk');
  checkSarvam();
}

// ---------- 3. Conversation ----------

function renderPair() {
  $('pair-a').textContent = nativeName(state.a);
  $('pair-b').textContent = nativeName(state.b);
  $('btn-pair').setAttribute('aria-label', t('changeLanguages') + ': ' + langInfo(state.a).english + ' ⇄ ' + langInfo(state.b).english);
}

const scriptLang = (code) => (code === 'od' ? 'or' : code);

function renderChat() {
  const list = $('chat');
  list.textContent = '';
  $('chat-empty').hidden = state.messages.length > 0;
  const clear = $('btn-clear');
  clear.hidden = !state.messages.length;
  clear.textContent = t(state.clearArmed ? 'clearAgain' : 'clear');
  for (const m of state.messages) {
    const li = document.createElement('li');
    li.className = 'msg from-' + m.who;
    li.dataset.id = m.id;

    const said = document.createElement('p');
    said.className = 'msg-said';
    const who = document.createElement('span');
    who.className = 'who';
    who.textContent = fmt('saidBy', { lang: nativeName(m.from) }) + ': ';
    const orig = document.createElement('span');
    orig.className = 'orig';
    orig.lang = scriptLang(m.from);
    orig.textContent = m.original;
    said.append(who, orig);

    const tr = document.createElement('p');
    tr.className = 'msg-tr';
    tr.lang = scriptLang(m.to);
    if (m.status === 'done') tr.textContent = m.translated;
    else if (m.status === 'pending') { tr.textContent = t('translating'); tr.classList.add('pending'); tr.lang = state.ui; }
    else { tr.textContent = t(m.reason || 'translateFailed'); tr.classList.add('failed'); tr.lang = state.ui; }

    const actions = document.createElement('div');
    actions.className = 'msg-actions';
    if (m.status === 'done') {
      const play = document.createElement('button');
      play.type = 'button';
      play.className = 'play';
      play.innerHTML = '<span aria-hidden="true">🔊</span> ';
      play.append(document.createTextNode(t('play') + ' · ' + nativeName(m.to)));
      play.addEventListener('click', () => speakMessage(m, true));
      const copy = document.createElement('button');
      copy.type = 'button';
      copy.className = 'copy';
      copy.textContent = m.copied ? '✓ ' + t('copied') : t('copy');
      copy.addEventListener('click', async () => {
        try { await navigator.clipboard.writeText(m.translated); } catch (e) { /* clipboard blocked */ }
        m.copied = true;
        renderChat();
        setTimeout(() => { m.copied = false; renderChat(); }, 1500);
      });
      const again = document.createElement('button');
      again.type = 'button';
      again.className = 'again';
      again.innerHTML = '<span aria-hidden="true">↻</span> ';
      again.append(document.createTextNode(t('translateAgain')));
      again.addEventListener('click', () => translateMessage(m));
      actions.append(play, again, copy);
    } else if (m.status === 'failed') {
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.className = 'retry';
      retry.textContent = t('retry');
      retry.addEventListener('click', () => translateMessage(m));
      actions.append(retry);
    }
    li.append(said, tr);
    if (actions.children.length) li.append(actions);
    list.append(li);
  }
  requestAnimationFrame(() => { const s = document.querySelector('.screens'); s.scrollTop = s.scrollHeight; });
}

function sideState(who) {
  if (!state.micAvailable) return 'idle';
  if (state.listeningWho === who && state.sttBusy) return 'processing';
  if (state.listeningWho === who && voiceManager.listening) return 'listening';
  if (state.translatingWho === who) return 'processing';
  if (state.sideError[who]) return 'error';
  return 'idle';
}

function renderDock() {
  if (state.screen === 'home') renderHomeDock();
  if (state.screen === 'welcome') renderWelcomeDock();
  if (state.screen !== 'talk') return;
  renderOneMic();
  for (const who of ['a', 'b']) {
    const st = sideState(who);
    const mic = $('mic-' + who);
    mic.dataset.state = st;
    mic.disabled = !state.micAvailable;
    mic.setAttribute('aria-pressed', String(st === 'listening'));
    const lang = nativeName(state[who]);
    $('lang-' + who).textContent = lang;
    $('lang-' + who).lang = scriptLang(state[who]);
    const status = $('status-' + who);
    status.lang = sideUi(who);
    status.classList.toggle('error', st === 'error');
    if (st === 'listening') status.textContent = state.live ? '“' + state.live.slice(-40) + '”' : ts(who, 'tapToFinish');
    else if (st === 'processing') status.textContent = ts(who, state.translatingWho === who ? 'translating' : 'understanding');
    else if (st === 'error') status.textContent = ts(who, state.sideError[who]);
    else status.textContent = ts(who, 'speakIn', { lang });
    mic.setAttribute('aria-label', st === 'listening' ? ts(who, 'tapToFinish') : ts(who, 'speakIn', { lang }));
    const type = document.querySelector('.side-' + who + ' .side-type [data-t="type"]');
    if (type) { type.textContent = ts(who, 'type'); type.lang = sideUi(who); }
  }
}

let listenRun = 0;

// ---------- One microphone for both people ----------
// Either person speaks; Sarvam works out the language, and the message goes to whoever
// speaks it. If it is neither language, the app asks who spoke.

state.oneMic = storeGet('oneMic', false);
state.whoAsk = null;   // { text } waiting for "who spoke?"

const codeForLocale = (locale) => Object.keys(SARVAM_LOCALES).find((k) => SARVAM_LOCALES[k] === locale) || null;

function oneMicOn() { return state.oneMic && sarvamReady() && state.micAvailable; }

function renderOneMic() {
  const on = oneMicOn();
  $('btn-onemic').setAttribute('aria-pressed', String(state.oneMic));
  $('btn-onemic').classList.toggle('on', state.oneMic);
  $('dock').classList.toggle('one-mic', on);
  document.querySelector('.side-one').hidden = !on;
  for (const who of ['a', 'b']) document.querySelector('.side-' + who).hidden = on;
  if (!on) return;
  const mic = $('mic-one');
  const listening = state.listeningWho === 'one' && voiceManager.listening;
  const busy = state.listeningWho === 'one' && state.sttBusy;
  mic.dataset.state = busy ? 'processing' : listening ? 'listening' : state.sideError.one ? 'error' : 'idle';
  mic.setAttribute('aria-pressed', String(listening));
  $('lang-one').textContent = nativeName(state.a) + ' · ' + nativeName(state.b);
  const status = $('status-one');
  status.classList.toggle('error', Boolean(state.sideError.one));
  status.textContent = listening ? t('tapToFinish') : busy ? t('understanding') : state.sideError.one ? t(state.sideError.one) : t('oneMicHint');
  mic.setAttribute('aria-label', status.textContent);
  $('who-ask').hidden = !state.whoAsk;
  $('who-a').textContent = nativeName(state.a);
  $('who-b').textContent = nativeName(state.b);
}

async function onOneMic() {
  if (state.listeningWho === 'one') { voiceManager.finishListening(); return; }
  const run = ++listenRun;
  voiceManager.stopSpeaking();
  await voiceManager.stopListening();
  if (run !== listenRun) return;
  closeType();
  state.sideError = { a: '', b: '', one: '' };
  state.whoAsk = null;
  state.listeningWho = 'one';
  renderDock();
  const res = await voiceManager.listen({ lang: 'auto', free: true });
  if (run !== listenRun) return;
  state.listeningWho = null;
  if (res.status === 'ok' && res.text.trim()) {
    const code = codeForLocale(res.language);
    const who = code === state.a ? 'a' : code === state.b ? 'b' : null;
    if (who) addMessage(who, res.text.trim());
    else state.whoAsk = { text: res.text.trim() };
  } else if (res.status === 'error' && res.reason === 'sayAgain') state.sideError.one = 'sayAgain';
  else if (res.status === 'blocked' || res.status === 'unavailable') {
    state.micAvailable = false;
    showNotice(micManager.isDenied() ? 'micDenied' : 'micUnavailable', { retry: micManager.isDenied() });
  } else state.sideError.one = 'heardNothing';
  renderDock();
}

function answerWho(who) {
  if (!state.whoAsk) return;
  const text = state.whoAsk.text;
  state.whoAsk = null;
  addMessage(who, text);
  renderDock();
}

async function onMic(who) {
  // Tapped again while listening: finish now and use what was said.
  if (state.listeningWho === who) { voiceManager.finishListening(); return; }
  const run = ++listenRun;
  voiceManager.stopSpeaking();
  await voiceManager.stopListening();
  if (run !== listenRun) return;
  closeType();
  state.sideError = { a: '', b: '' };
  state.listeningWho = who;
  state.live = '';
  renderDock();
  const res = await voiceManager.listen({ lang: state[who], free: true });
  if (run !== listenRun) return;
  state.listeningWho = null;
  state.live = '';
  if (res.status === 'ok' && res.text.trim()) addMessage(who, res.text.trim());
  else if (res.status === 'error' && res.reason === 'sayAgain') state.sideError[who] = 'sayAgain';
  else if (res.status === 'nothing' || res.status === 'error' || (res.status === 'ok' && !res.text.trim())) state.sideError[who] = 'heardNothing';
  else if (res.status === 'network') showNotice('needsInternet');
  else if (res.status === 'blocked' || res.status === 'unavailable') {
    state.micAvailable = false;
    showNotice(micManager.isDenied() ? 'micDenied' : 'micUnavailable', { retry: micManager.isDenied() });
  }
  renderDock();
}

let messageId = 0;

function addMessage(who, text) {
  const m = { id: ++messageId, who, from: state[who], to: state[other(who)], original: text, translated: '', status: 'pending' };
  state.messages.push(m);
  state.clearArmed = false;
  renderChat();
  translateMessage(m);
}

async function translateMessage(m) {
  if (!sarvamReady()) {
    m.status = 'failed';
    m.reason = 'needSarvam';
    renderChat();
    checkSarvam();
    return;
  }
  m.status = 'pending';
  m.reason = '';
  state.translatingWho = m.who;
  renderChat();
  renderDock();
  try {
    m.translated = await sarvamTranslate(m.original, m.from, m.to, state.style);
    m.status = m.translated ? 'done' : 'failed';
  } catch (err) {
    m.status = 'failed';
    if (err && err.code === 'proxy_down') { m.reason = 'helperStopped'; showNotice('helperStopped'); }
    else if (err && (err.status === 401 || err.status === 403)) { m.reason = 'sttBadKey'; showNotice('sttBadKey'); }
    else if (err && err.status === 402) { m.reason = 'sarvamNoCredits'; showNotice('sarvamNoCredits'); }
  }
  if (state.translatingWho === m.who) state.translatingWho = null;
  renderChat();
  renderDock();
  if (m.status === 'done' && voicePrefs.on) speakMessage(m, false);
}

// Read a translation aloud in the listener's language.
function speakMessage(m, force) {
  if (state.listeningWho) return;   // never talk over someone who is speaking
  voiceManager.speak([{ say: m.translated, lang: m.to }], { force });
}

function clearConversation() {
  if (!state.clearArmed) {
    state.clearArmed = true;
    renderChat();
    setTimeout(() => { if (state.clearArmed) { state.clearArmed = false; renderChat(); } }, 3000);
    return;
  }
  voiceManager.stopSpeaking();
  state.messages = [];
  state.clearArmed = false;
  renderChat();
}

// ---------- Typing instead of speaking ----------

function openType(who) {
  voiceManager.stopListening();
  state.listeningWho = null;
  state.typingWho = who;
  const box = $('type-box');
  box.hidden = false;
  box.dataset.who = who;
  $('type-label').textContent = ts(who, 'typeIn', { lang: nativeName(state[who]) });
  $('type-label').lang = sideUi(who);
  $('type-send').textContent = ts(who, 'send');
  $('type-cancel').textContent = ts(who, 'cancel');
  const input = $('type-input');
  input.value = '';
  input.lang = scriptLang(state[who]);
  input.focus();
  renderDock();
}

function closeType() {
  state.typingWho = null;
  $('type-box').hidden = true;
}

// ---------- Settings ----------

function fillSettings() {
  $('sel-ui').value = state.ui;
  $('voice-on').checked = voicePrefs.on;
  $('voice-engine').value = voicePrefs.engine;
  $('voice-style').value = voicePrefs.style;
  $('stt-engine').value = voicePrefs.stt;
  $('opt-sounds').checked = extras.sounds;
  $('opt-big').checked = extras.big;
  fillMicList();
  $('tr-style').value = state.style;
  $('voice-rate').value = voicePrefs.rate;
  $('voice-rate-out').textContent = Math.round(voicePrefs.rate * 100) + '%';
  const sel = $('sarvam-speaker');
  sel.textContent = '';
  for (const g of voicePrefs.style === 'male' ? ['male', 'female'] : ['female', 'male']) {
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
  sel.value = sarvamSpeakerFor(voicePrefs);
  const proxy = sarvamUsesProxy();
  const ready = sarvamReady();
  $('sarvam-status').textContent = t(proxy ? 'sarvamProxyReady' : ready ? 'sarvamReady' : 'sarvamNeedKey');
  $('sarvam-status').classList.toggle('ok', ready);
  $('sarvam-key-fields').hidden = proxy;
  $('sarvam-remember').checked = sarvamKeyRemembered();
}

function previewVoice() {
  const lang = UI_LANGS.includes(state.b) ? state.b : state.ui;
  voiceManager.speak([{ say: t0('voiceSample', lang), lang }], { force: true });
}

function setVoiceOn(on) {
  voicePrefs.on = on;
  // On a form screen this is the form's reading aloud; elsewhere, the translator's voice.
  if (state.screen.startsWith('form-')) storeSet('formVoice', on); else saveVoicePrefs();
  if (!on) voiceManager.stopSpeaking();
  render();
  $('voice-on').checked = on;
}

// ---------- Wiring ----------

$('btn-home').addEventListener('click', () => { if (state.screen !== 'welcome') goHome(); });
$('btn-home-translate').addEventListener('click', () => { state.pickOpen = 'a'; show('setup'); });
// "Go back" at the top of the setup and form screens.
document.querySelectorAll('[data-back]').forEach((b) => b.addEventListener('click', () => {
  if (b.dataset.back === 'setup' || b.dataset.back === 'details') goHome();
  else if (b.dataset.back.startsWith('paper')) window.Paper.goBack();
  else if (b.dataset.back === 'message') window.Message.goBack();
  else window.FormFill.goBack();
}));
$('btn-home-form').addEventListener('click', () => window.FormFill.start());
$('btn-home-letter').addEventListener('click', () => window.Letters.open());
$('btn-home-paper').addEventListener('click', () => { window.Paper.open(); checkSarvam(); });
$('btn-paper-message').addEventListener('click', () => window.Message.open('paper'));
document.querySelectorAll('.pick-head').forEach((h) => h.addEventListener('click', () => {
  state.pickOpen = state.pickOpen === h.dataset.who ? null : h.dataset.who;
  renderSetup();
}));
$('btn-swap-setup').addEventListener('click', () => { swapLanguages(); renderSetup(); });
$('btn-start').addEventListener('click', startTalking);
state.chatBig = storeGet('chatBig', false);
function renderChatBig() {
  $('chat').classList.toggle('big', state.chatBig);
  $('btn-chat-big').setAttribute('aria-pressed', String(state.chatBig));
}
$('btn-chat-big').addEventListener('click', () => { state.chatBig = !state.chatBig; storeSet('chatBig', state.chatBig); renderChatBig(); });
renderChatBig();
$('btn-pair').addEventListener('click', () => { voiceManager.stopListening(); state.pickOpen = 'a'; show('setup'); });
$('btn-swap').addEventListener('click', () => { swapLanguages(); render(); });
$('btn-onemic').addEventListener('click', () => {
  state.oneMic = !state.oneMic;
  storeSet('oneMic', state.oneMic);
  if (state.oneMic && !sarvamReady()) showNotice('oneMicNeedsSarvam');
  render();
});
$('mic-one').addEventListener('click', onOneMic);
$('who-a').addEventListener('click', () => answerWho('a'));
$('who-b').addEventListener('click', () => answerWho('b'));
$('btn-clear').addEventListener('click', clearConversation);
$('mic-a').addEventListener('click', () => onMic('a'));
$('mic-b').addEventListener('click', () => onMic('b'));
document.querySelectorAll('.side-type').forEach((b) => b.addEventListener('click', () => openType(b.dataset.who)));
$('type-cancel').addEventListener('click', closeType);
$('type-box').addEventListener('submit', (e) => {
  e.preventDefault();
  const text = $('type-input').value.trim();
  const who = state.typingWho;
  if (!text || !who) return;
  closeType();
  addMessage(who, text);
});
$('type-input').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('type-box').requestSubmit(); }
});
$('btn-notice-retry').addEventListener('click', async () => {
  const perm = await micManager.recheckPermission();
  if (perm === MIC_STATES.PERMISSION_GRANTED) { state.micAvailable = true; showNotice(''); renderDock(); }
});

$('btn-sound').addEventListener('click', () => setVoiceOn(!voicePrefs.on));
$('btn-settings').addEventListener('click', () => { fillSettings(); $('settings').showModal(); });
$('sel-ui').addEventListener('change', (e) => { state.ui = e.target.value; storeSet('ui', state.ui); render(); fillSettings(); });
$('voice-on').addEventListener('change', (e) => setVoiceOn(e.target.checked));
$('voice-engine').addEventListener('change', (e) => { voicePrefs.engine = e.target.value; saveVoicePrefs(); previewVoice(); });
$('voice-style').addEventListener('change', (e) => { voicePrefs.style = e.target.value; voicePrefs.speaker = ''; voicePrefs.voices = {}; saveVoicePrefs(); fillSettings(); previewVoice(); });
$('sarvam-speaker').addEventListener('change', (e) => { voicePrefs.speaker = e.target.value; saveVoicePrefs(); previewVoice(); });
$('voice-rate').addEventListener('input', (e) => {
  voicePrefs.rate = Number(e.target.value);
  $('voice-rate-out').textContent = Math.round(voicePrefs.rate * 100) + '%';
  saveVoicePrefs();
});
$('voice-test').addEventListener('click', previewVoice);
$('stt-engine').addEventListener('change', (e) => { voicePrefs.stt = e.target.value; saveVoicePrefs(); });

// ---------- Sounds and vibration: "I am listening" / "I stopped" ----------
// A soft rising beep and a short buzz when listening starts, a falling beep when it stops,
// so people who cannot see the screen know when to speak. Made with Web Audio (no files).

const extras = { sounds: storeGet('sounds', true), big: storeGet('big', false) };
let cueCtx = null;
let cueWasOn = false;
const cues = [];   // what was played (tests)

function cue(on) {
  if (on === cueWasOn) return;
  cueWasOn = on;
  if (!extras.sounds) return;
  cues.push(on ? 'start' : 'stop');
  try {
    // Only after a real tap: browsers refuse (and log an error) before that.
    if (on && navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate(40);
    cueCtx = cueCtx || new (window.AudioContext || window.webkitAudioContext)();
    if (cueCtx.state === 'suspended') cueCtx.resume().catch(() => {});
    const now = cueCtx.currentTime;
    const osc = cueCtx.createOscillator();
    const gain = cueCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(on ? 520 : 780, now);
    osc.frequency.exponentialRampToValueAtTime(on ? 780 : 480, now + 0.16);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.09, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);
    osc.connect(gain).connect(cueCtx.destination);
    osc.start(now);
    osc.stop(now + 0.22);
  } catch (e) { /* no audio: the screen still shows it */ }
}

// Large text and high contrast.
function applyBig() { document.documentElement.classList.toggle('big', extras.big); }
applyBig();

$('opt-sounds').addEventListener('change', (e) => { extras.sounds = e.target.checked; storeSet('sounds', extras.sounds); });
$('opt-big').addEventListener('change', (e) => setEasy(e.target.checked));

// ---------- Install as an app ----------
// The service worker keeps the app's own files for when the network is weak (never Sarvam
// calls). "Add to home screen" is offered once, where the browser supports it.

if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol) && !window.fakeSpeech) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
let installPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  if (storeGet('installHidden', false)) return;
  installPrompt = e;
  $('install-card').hidden = false;
});
window.addEventListener('appinstalled', () => { storeSet('installHidden', true); $('install-card').hidden = true; });
$('btn-install').addEventListener('click', async () => {
  $('install-card').hidden = true;
  storeSet('installHidden', true);
  if (installPrompt) { installPrompt.prompt(); installPrompt = null; }
});
$('btn-install-no').addEventListener('click', () => { $('install-card').hidden = true; storeSet('installHidden', true); });

// ---------- Settings: which microphone ----------

async function fillMicList() {
  const sel = $('mic-device');
  let mics = [];
  try {
    mics = (await navigator.mediaDevices.enumerateDevices())
      .filter((d) => d.kind === 'audioinput' && d.deviceId && d.deviceId !== 'default' && d.deviceId !== 'communications');
  } catch (e) { /* no device list */ }
  sel.textContent = '';
  const first = document.createElement('option');
  first.value = '';
  first.textContent = t('micDefault');
  sel.append(first);
  mics.forEach((d, i) => {
    const o = document.createElement('option');
    o.value = d.deviceId;
    o.textContent = d.label || fmt('micNumbered', { n: i + 1 });
    sel.append(o);
  });
  // A chosen microphone that is not plugged in now is shown as the default.
  sel.value = mics.some((d) => d.deviceId === voicePrefs.micId) ? voicePrefs.micId : '';
}

$('mic-device').addEventListener('change', (e) => {
  voicePrefs.micId = e.target.value;
  saveVoicePrefs();
  voiceManager._releaseStream();   // the next answer opens the chosen microphone
});
if (navigator.mediaDevices && navigator.mediaDevices.addEventListener) {
  navigator.mediaDevices.addEventListener('devicechange', () => { if ($('settings').open) fillMicList(); });
}

// Five seconds of the chosen microphone, with a level bar and a plain verdict.
let micTestRun = 0;
$('mic-test').addEventListener('click', async () => {
  const run = ++micTestRun;
  const out = $('mic-test-result');
  const meter = $('mic-test-meter');
  const bar = $('mic-test-level');
  // The same microphone stream the app listens with, so testing never asks again.
  const stream = await voiceManager.openMicrophone();
  if (!stream || typeof stream === 'string') {
    out.textContent = t('micTestFailed');
    return;
  }
  fillMicList();   // names appear once the microphone is allowed
  out.textContent = t('micTesting');
  meter.hidden = false;
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 1024;
  ctx.createMediaStreamSource(stream).connect(analyser);
  const samples = new Float32Array(analyser.fftSize);
  let loudest = 0;
  const started = Date.now();
  await new Promise((done) => {
    const tick = () => {
      if (run !== micTestRun || Date.now() - started > 5000 || !$('settings').open) { done(); return; }
      analyser.getFloatTimeDomainData(samples);
      let sum = 0;
      for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i];
      const rms = Math.sqrt(sum / samples.length);
      loudest = Math.max(loudest, rms);
      bar.style.width = Math.round(Math.min(1, rms / 0.12) * 100) + '%';
      requestAnimationFrame(tick);
    };
    tick();
  });
  ctx.close().catch(() => {});   // the stream stays open for the next answer
  if (run !== micTestRun) return;
  meter.hidden = true;
  bar.style.width = '0';
  out.textContent = t(loudest > 0.03 ? 'micTestGood' : loudest > 0.008 ? 'micTestQuiet' : 'micTestNone');
});
$('tr-style').addEventListener('change', (e) => { state.style = e.target.value === 'formal' ? 'formal' : 'everyday'; storeSet('style', state.style); });
$('sarvam-key-save').addEventListener('click', () => {
  setSarvamKey($('sarvam-key').value, $('sarvam-remember').checked);
  $('sarvam-key').value = '';
  fillSettings();
  checkSarvam();
});
$('sarvam-key-clear').addEventListener('click', () => { setSarvamKey('', false); fillSettings(); checkSarvam(); });

window.addEventListener('pagehide', () => voiceManager.destroy());

// ---------- Start ----------

micManager.init().then(() => {
  if (!micManager.isAvailable()) {
    state.micAvailable = false;
    showNotice(micManager.insecureOrigin ? 'micInsecure' : micManager.isDenied() ? 'micDenied' : 'micUnavailable', { retry: micManager.isDenied() });
    renderDock();
  }
});
// Every visit starts on the language screen (the last choice is ticked, so one tap goes on).
// A refresh during the same visit stays on Home.
const VISIT_KEY = STORE.prefix + 'languageThisVisit';
const chosenThisVisit = () => { try { return sessionStorage.getItem(VISIT_KEY) === '1'; } catch (e) { return false; } };
show(storeGet('ui', '') && chosenThisVisit() ? 'home' : 'welcome');

// For tests.html.
window.VF = { state, voiceManager, micManager, voicePrefs, CONFIG, cues };
// Shared with formfill.js.
window.App = { sendWhatsApp, state, homeChoice, languageSaid, chooseLanguage, show, goHome, render, showNotice, checkSarvam, voiceManager, micManager, voicePrefs, t, fmt, scriptLang, nativeName, $ };
