// VaaniForm — saved details and saved logins in browser storage.
// Passwords are never stored: only a salted SHA-256 hash and the length,
// so the form can show the right number of dots.

const STORE = {
  // ?store=test keeps test runs away from real saved data.
  prefix: new URLSearchParams(location.search).get('store') === 'test' ? 'vaaniform-test.' : 'vaaniform.',
};

function storeGet(key, fallback) {
  try {
    const raw = localStorage.getItem(STORE.prefix + key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (e) { return fallback; }
}

function storeSet(key, value) {
  try { localStorage.setItem(STORE.prefix + key, JSON.stringify(value)); } catch (e) { /* storage full or blocked */ }
}

function storeClearAll() {
  try {
    Object.keys(localStorage).filter((k) => k.startsWith(STORE.prefix)).forEach((k) => localStorage.removeItem(k));
  } catch (e) { /* blocked */ }
}

// ---------- Saved details, under spoken labels ("my name") ----------

function getSavedDetails() {
  return storeGet('saved', {});
}

// details: { name, consumer, mobile }
function saveDetails(details) {
  const saved = getSavedDetails();
  for (const [k, v] of Object.entries(details)) if (v) saved[k] = { value: v, savedAt: Date.now() };
  storeSet('saved', saved);
}

// ---------- Saved logins ----------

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
  return storeGet('logins', []);
}

// Save a login. The plain password is hashed and then dropped.
async function saveLogin({ key, username, password }) {
  const salt = randomHex(16);
  const hash = await hashSecret(password, salt);
  const logins = getLogins().filter((l) => l.key !== key);
  logins.push({ key, username, secret: { salt, hash, length: String(password).length } });
  storeSet('logins', logins);
}

// Demo logins for "Home" and "College". They have no password at all,
// only a length for the dots, so nothing secret exists to leak.
function seedDemoLogins() {
  if (storeGet('seeded', false)) return;
  const logins = getLogins();
  if (!logins.some((l) => l.key === 'home')) logins.push({ key: 'home', username: 'home.demo', secret: { salt: '', hash: null, length: 10 } });
  if (!logins.some((l) => l.key === 'college')) logins.push({ key: 'college', username: 'college.demo', secret: { salt: '', hash: null, length: 12 } });
  storeSet('logins', logins);
  storeSet('seeded', true);
}
