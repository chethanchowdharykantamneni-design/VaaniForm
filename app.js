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
  onListeningChange: () => { renderDock(); if (window.FormFill) window.FormFill.renderDock(); },
  onSpeakingChange: () => renderDock(),
  onCaption: () => {},
  onLiveTranscript: (text) => { state.live = text; renderDock(); },
  onVisibilityPause: () => { state.listeningWho = null; renderDock(); },
  onSttProcessing: (on) => { state.sttBusy = on; renderDock(); if (window.FormFill) window.FormFill.renderDock(); },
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
  $('notice-text').textContent = key ? t(key) : '';
  const btn = $('btn-notice-retry');
  btn.hidden = !retry;
  btn.textContent = t('micTryAgain');
}

// The local server stopped, or came back.
window.addEventListener('sarvam-proxy', (e) => {
  if (e.detail.lost) showNotice('helperStopped');
  else if (['helperStopped', 'sttFailed', 'needSarvam'].includes(state.noticeKey)) showNotice('helperBack');
});

// Translation needs Sarvam (the local proxy, or a pasted key). Say so on the talk screen.
async function checkSarvam() {
  if (window.sarvamProxyCheck) await window.sarvamProxyCheck;
  if (location.protocol === 'file:') showNotice('fileOriginTip');
  else if (!sarvamReady()) showNotice('needSarvam');
  else if (state.noticeKey === 'needSarvam') showNotice('');
}

// ---------- Screens ----------

const SCREENS = ['welcome', 'home', 'setup', 'talk', 'form-lang', 'form-upload', 'form-check', 'form-fill', 'form-done'];
// Microphone notices only where a microphone is used; other notices on any working screen.
const MIC_NOTICES = ['micDenied', 'micUnavailable', 'micInsecure'];
const noticesShown = () => state.screen === 'talk' || state.screen === 'form-fill' ||
  (state.screen.startsWith('form-') && !MIC_NOTICES.includes(state.noticeKey));

function show(screen) {
  if (state.screen !== screen) { const s = document.querySelector('.screens'); if (s) s.scrollTop = 0; }
  state.screen = screen;
  for (const name of SCREENS) $('s-' + name).hidden = name !== screen;
  $('dock').hidden = screen !== 'talk';
  $('form-dock').hidden = screen !== 'form-fill';
  if (screen !== 'talk') closeType();
  render();
}

function goHome() {
  listenRun++;
  voiceManager.stopListening();
  voiceManager.stopSpeaking();
  state.listeningWho = null;
  if (window.FormFill) window.FormFill.leave();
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
  $('notice').hidden = !state.noticeKey || !noticesShown();
  if (state.noticeKey) $('notice-text').textContent = t(state.noticeKey);
  $('btn-notice-retry').textContent = t('micTryAgain');
  if (state.screen === 'setup') renderSetup();
  if (state.screen === 'talk') { renderPair(); renderChat(); renderDock(); }
  if (state.screen.startsWith('form-') && window.FormFill) window.FormFill.render();
}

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
  // The app speaks to person A in their language when it can (Hindi, Telugu or English).
  if (UI_LANGS.includes(state.a) && !storeGet('ui', '')) state.ui = state.a;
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
      actions.append(play, copy);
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
  if (state.screen !== 'talk') return;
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
  saveVoicePrefs();
  if (!on) voiceManager.stopSpeaking();
  render();
  $('voice-on').checked = on;
}

// ---------- Wiring ----------

$('btn-get-started').addEventListener('click', () => show('home'));
$('btn-home').addEventListener('click', () => { if (state.screen !== 'welcome') goHome(); });
$('btn-home-translate').addEventListener('click', () => { state.pickOpen = 'a'; show('setup'); });
// "Go back" at the top of the setup and form screens.
document.querySelectorAll('[data-back]').forEach((b) => b.addEventListener('click', () => {
  if (b.dataset.back === 'setup') goHome(); else window.FormFill.goBack();
}));
$('btn-home-form').addEventListener('click', () => window.FormFill.start());
document.querySelectorAll('.pick-head').forEach((h) => h.addEventListener('click', () => {
  state.pickOpen = state.pickOpen === h.dataset.who ? null : h.dataset.who;
  renderSetup();
}));
$('btn-swap-setup').addEventListener('click', () => { swapLanguages(); renderSetup(); });
$('btn-start').addEventListener('click', startTalking);
$('btn-pair').addEventListener('click', () => { voiceManager.stopListening(); state.pickOpen = 'a'; show('setup'); });
$('btn-swap').addEventListener('click', () => { swapLanguages(); render(); });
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
show('welcome');

// For tests.html.
window.VF = { state, voiceManager, micManager, voicePrefs, CONFIG };
// Shared with formfill.js.
window.App = { state, show, goHome, render, showNotice, checkSarvam, voiceManager, micManager, voicePrefs, t, fmt, scriptLang, nativeName, $ };
