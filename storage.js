// VaaniForm — centralized application data store, safe local persistence,
// and temporary session management.
//
// SECURITY MODEL:
// - Never store plaintext passwords, payment PINs, CVVs, card details,
//   Aadhaar numbers, PAN numbers, bank account numbers, or uploaded document images.
// - Demo logins use a simulated credential reference + salted SHA-256 hash + length
//   (no real banking credentials are ever stored or transmitted).
// - Non-sensitive saved convenience details (name, consumer number, mobile) and
//   voice preferences live in localStorage.
// - Temporary session state (and demo API key if provided) lives in sessionStorage
//   only and is cleared on session end.

const STORE = {
  // ?store=test keeps test runs away from real saved data.
  prefix: new URLSearchParams(location.search).get('store') === 'test' ? 'vaaniform-test.' : 'vaaniform.',
};

const ALLOWED_SAVED_KEYS = new Set(['name', 'consumer', 'mobile']);
const FORBIDDEN_SECRET_KEY_RE = /pass(word|code)?|pin|cvv|card|aadha?ar|pan|account|secret|token|apiKey/i;

function storeGet(key, fallback) {
  try {
    const raw = localStorage.getItem(STORE.prefix + key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (e) { return fallback; }
}

function storeSet(key, value) {
  try { localStorage.setItem(STORE.prefix + key, JSON.stringify(value)); } catch (e) { /* storage full or blocked */ }
}

function sessionGet(key, fallback) {
  try {
    const raw = sessionStorage.getItem(STORE.prefix + key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (e) { return fallback; }
}

function sessionSet(key, value) {
  try {
    if (FORBIDDEN_SECRET_KEY_RE.test(key)) return;
    sessionStorage.setItem(STORE.prefix + key, JSON.stringify(value));
  } catch (e) { /* storage full or blocked */ }
}

function sessionRemove(key) {
  try { sessionStorage.removeItem(STORE.prefix + key); } catch (e) { /* blocked */ }
}

function clearSessionData() {
  try {
    Object.keys(sessionStorage)
      .filter((k) => k.startsWith(STORE.prefix) && k !== STORE.prefix + 'apiKey')
      .forEach((k) => sessionStorage.removeItem(k));
  } catch (e) { /* blocked */ }
}

function storeClearAll() {
  try {
    Object.keys(localStorage).filter((k) => k.startsWith(STORE.prefix)).forEach((k) => localStorage.removeItem(k));
    Object.keys(sessionStorage).filter((k) => k.startsWith(STORE.prefix)).forEach((k) => sessionStorage.removeItem(k));
  } catch (e) { /* blocked */ }
}

// ---------- Saved details, under spoken labels ("my name") ----------

function getSavedDetails() {
  const raw = storeGet('saved', {});
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const clean = {};
  for (const [k, v] of Object.entries(raw)) {
    if (!ALLOWED_SAVED_KEYS.has(k) || !v || typeof v !== 'object') continue;
    if (typeof v.value !== 'string' || !v.value.trim()) continue;
    clean[k] = {
      value: v.value.trim(),
      label: typeof v.label === 'string' ? v.label.trim() : '',
      savedAt: typeof v.savedAt === 'number' ? v.savedAt : Date.now(),
    };
  }
  return clean;
}

// details: { name: 'Ravi', consumer: '…' } or { name: { value: 'Ravi', label: 'my name' } }.
// label is the phrase the person says to use it again (their own words, optional).
function saveDetails(details) {
  if (!details || typeof details !== 'object') return;
  const saved = getSavedDetails();
  for (const [k, v] of Object.entries(details)) {
    if (!ALLOWED_SAVED_KEYS.has(k) || FORBIDDEN_SECRET_KEY_RE.test(k)) continue;
    const rawVal = v && typeof v === 'object' ? v.value : v;
    const value = typeof rawVal === 'string' ? rawVal.trim() : '';
    const label = v && typeof v === 'object' && typeof v.label === 'string' ? v.label.trim() : '';
    if (!value) continue;
    if (k === 'consumer' && !/^[0-9]{10}$/.test(value)) continue;
    if (k === 'mobile' && !/^[6-9][0-9]{9}$/.test(value)) continue;
    saved[k] = { value, label, savedAt: Date.now() };
  }
  storeSet('saved', saved);
}

function deleteSavedDetail(key) {
  const saved = getSavedDetails();
  delete saved[key];
  storeSet('saved', saved);
}

// ---------- Voice preferences ----------
// Silent by default: messages are shown, not read aloud, until the person turns the voice on.

// rate 0.95 sounds natural; slower made voices sound dragged out.
const VOICE_DEFAULTS = { on: false, rate: 0.95, pitch: 1, volume: 0.8, voices: {}, style: 'auto', engine: 'device', speaker: '', stt: 'auto', version: 2 };
const VOICE_STYLES = new Set(['auto', 'female', 'male']);

function getVoicePrefs() {
  const stored = storeGet('voice', {});
  const merged = { ...VOICE_DEFAULTS, ...(stored && typeof stored === 'object' ? stored : {}) };
  merged.on = Boolean(merged.on);
  merged.rate = typeof merged.rate === 'number' ? Math.min(1.3, Math.max(0.5, merged.rate)) : VOICE_DEFAULTS.rate;
  merged.pitch = typeof merged.pitch === 'number' ? Math.min(1.5, Math.max(0.5, merged.pitch)) : VOICE_DEFAULTS.pitch;
  merged.volume = typeof merged.volume === 'number' ? Math.min(1, Math.max(0.1, merged.volume)) : VOICE_DEFAULTS.volume;
  merged.voices = merged.voices && typeof merged.voices === 'object' ? merged.voices : {};
  merged.style = VOICE_STYLES.has(merged.style) ? merged.style : 'auto';
  merged.engine = merged.engine === 'sarvam' ? 'sarvam' : 'device';
  merged.stt = ['auto', 'sarvam', 'device'].includes(merged.stt) ? merged.stt : 'auto';
  merged.speaker = typeof merged.speaker === 'string' ? merged.speaker : '';
  // Saved before version 2: the old slow default (0.85) and the first-listed voice.
  // Move to the smoother defaults unless the person changed them.
  if (!stored || stored.version !== 2) {
    if (merged.rate === 0.85) merged.rate = VOICE_DEFAULTS.rate;
    if (merged.volume === 0.7) merged.volume = VOICE_DEFAULTS.volume;
    merged.version = 2;
  }
  return merged;
}

function setVoicePrefs(prefs) {
  if (!prefs || typeof prefs !== 'object') return;
  const { on, rate, pitch, volume, voices, style, engine, speaker, stt } = prefs;
  storeSet('voice', {
    on: Boolean(on),
    rate: Number(rate) || VOICE_DEFAULTS.rate,
    pitch: Number(pitch) || VOICE_DEFAULTS.pitch,
    volume: Number(volume) || VOICE_DEFAULTS.volume,
    voices: voices && typeof voices === 'object' ? voices : {},
    style: VOICE_STYLES.has(style) ? style : 'auto',
    engine: engine === 'sarvam' ? 'sarvam' : 'device',
    stt: ['auto', 'sarvam', 'device'].includes(stt) ? stt : 'auto',
    speaker: typeof speaker === 'string' ? speaker : '',
    version: 2,
  });
}

// ---------- Saved logins (simulated credential references only) ----------

function randomHex(bytes) {
  const a = new Uint8Array(bytes);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('');
}

async function hashSecret(secret, salt) {
  if (!(window.crypto && crypto.subtle)) return null;   // not a secure context: keep no hash at all
  const data = new TextEncoder().encode(salt + ':' + secret);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

function getLogins() {
  const raw = storeGet('logins', []);
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((l) => l && typeof l.key === 'string' && typeof l.username === 'string')
    .map((l) => ({
      key: l.key,
      username: l.username,
      credentialRef: l.credentialRef || ('cred_' + l.key),
      simulated: true,
      secret: {
        salt: l.secret && typeof l.secret.salt === 'string' ? l.secret.salt : '',
        hash: l.secret && typeof l.secret.hash === 'string' ? l.secret.hash : null,
        length: l.secret && typeof l.secret.length === 'number' ? l.secret.length : 8,
      },
    }));
}

// Save a login using a simulated credential reference and salted SHA-256 hash.
// The plaintext password is never persisted or returned.
async function saveLogin({ key, username, password }) {
  const salt = randomHex(16);
  const length = String(password || '').length;
  const hash = await hashSecret(String(password || ''), salt);
  const logins = getLogins().filter((l) => l.key !== key);
  logins.push({
    key,
    username: String(username || '').trim(),
    credentialRef: 'cred_' + randomHex(8),
    simulated: true,
    secret: { salt, hash, length },
  });
  storeSet('logins', logins);
}

// Demo logins for "Home" and "College". They have no password at all,
// only a simulated credential reference and dot length, so nothing secret exists to leak.
function seedDemoLogins() {
  if (storeGet('seeded', false)) return;
  const logins = getLogins();
  if (!logins.some((l) => l.key === 'home')) {
    logins.push({
      key: 'home',
      username: 'home.demo',
      credentialRef: 'demo_ref_home',
      simulated: true,
      secret: { salt: '', hash: null, length: 10 },
    });
  }
  if (!logins.some((l) => l.key === 'college')) {
    logins.push({
      key: 'college',
      username: 'college.demo',
      credentialRef: 'demo_ref_college',
      simulated: true,
      secret: { salt: '', hash: null, length: 12 },
    });
  }
  storeSet('logins', logins);
  storeSet('seeded', true);
}

window.AppStore = {
  getSavedDetails,
  saveDetails,
  deleteSavedDetail,
  getVoicePrefs,
  setVoicePrefs,
  getLogins,
  saveLogin,
  seedDemoLogins,
  sessionGet,
  sessionSet,
  sessionRemove,
  clearSessionData,
  storeClearAll,
};
