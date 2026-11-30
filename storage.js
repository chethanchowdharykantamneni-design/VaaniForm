// VaaniForm translator — settings kept in browser storage.
//
// Only preferences are stored: voice settings and the chosen language pair.
// The conversation itself is never stored, and nothing here is ever sent anywhere.

const STORE = {
  // ?store=test keeps test runs away from real settings.
  prefix: new URLSearchParams(location.search).get('store') === 'test' ? 'vaaniform-test.' : 'vaaniform.',
};

// ?fresh starts over as if VaaniForm had never been opened in this browser: saved details,
// language, settings and any form in progress are deleted (only VaaniForm's own data).
if (new URLSearchParams(location.search).has('fresh')) {
  try {
    for (const s of [localStorage, sessionStorage]) {
      Object.keys(s).filter((k) => k.startsWith(STORE.prefix)).forEach((k) => s.removeItem(k));
    }
  } catch (e) { /* storage blocked */ }
  const clean = new URLSearchParams(location.search);
  clean.delete('fresh');
  history.replaceState(null, '', location.pathname + (clean.size ? '?' + clean : '') + location.hash);
}

function storeGet(key, fallback) {
  try {
    const raw = localStorage.getItem(STORE.prefix + key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (e) { return fallback; }
}

function storeSet(key, value) {
  try { localStorage.setItem(STORE.prefix + key, JSON.stringify(value)); } catch (e) { /* storage full or blocked */ }
}

// ---------- Voice preferences ----------
// Silent by default: translations are shown, and read aloud only when the person turns the
// voice on (or taps a message's play button).
// engine: 'auto' (Sarvam's natural voice when available) | 'sarvam' | 'device'.
// stt:    'auto' (Sarvam listening when available) | 'sarvam' | 'device'.

const VOICE_DEFAULTS = { on: false, rate: 0.95, pitch: 1, volume: 0.8, voices: {}, style: 'auto', engine: 'auto', speaker: '', stt: 'auto', micId: '', version: 3 };
const VOICE_STYLES = new Set(['auto', 'female', 'male']);
const ENGINES = ['auto', 'sarvam', 'device'];

function getVoicePrefs() {
  const stored = storeGet('voice', {});
  const merged = { ...VOICE_DEFAULTS, ...(stored && typeof stored === 'object' ? stored : {}) };
  merged.on = Boolean(merged.on);
  merged.rate = typeof merged.rate === 'number' ? Math.min(1.3, Math.max(0.5, merged.rate)) : VOICE_DEFAULTS.rate;
  merged.pitch = typeof merged.pitch === 'number' ? Math.min(1.5, Math.max(0.5, merged.pitch)) : VOICE_DEFAULTS.pitch;
  merged.volume = typeof merged.volume === 'number' ? Math.min(1, Math.max(0.1, merged.volume)) : VOICE_DEFAULTS.volume;
  merged.voices = merged.voices && typeof merged.voices === 'object' ? merged.voices : {};
  merged.style = VOICE_STYLES.has(merged.style) ? merged.style : 'auto';
  merged.engine = ENGINES.includes(merged.engine) ? merged.engine : 'auto';
  merged.stt = ENGINES.includes(merged.stt) ? merged.stt : 'auto';
  merged.speaker = typeof merged.speaker === 'string' ? merged.speaker : '';
  merged.micId = typeof merged.micId === 'string' ? merged.micId : '';
  if (!stored || stored.version !== 3) {
    // Older versions: slow default speed, and the device voice as the default engine.
    if (merged.rate === 0.85) merged.rate = VOICE_DEFAULTS.rate;
    if (merged.volume === 0.7) merged.volume = VOICE_DEFAULTS.volume;
    if (merged.engine === 'device') merged.engine = 'auto';
    merged.version = 3;
  }
  return merged;
}

function setVoicePrefs(prefs) {
  if (!prefs || typeof prefs !== 'object') return;
  const { on, rate, pitch, volume, voices, style, engine, speaker, stt, micId } = prefs;
  storeSet('voice', {
    on: Boolean(on),
    rate: Number(rate) || VOICE_DEFAULTS.rate,
    pitch: Number(pitch) || VOICE_DEFAULTS.pitch,
    volume: Number(volume) || VOICE_DEFAULTS.volume,
    voices: voices && typeof voices === 'object' ? voices : {},
    style: VOICE_STYLES.has(style) ? style : 'auto',
    engine: ENGINES.includes(engine) ? engine : 'auto',
    stt: ENGINES.includes(stt) ? stt : 'auto',
    speaker: typeof speaker === 'string' ? speaker : '',
    micId: typeof micId === 'string' ? micId : '',
    version: 3,
  });
}

// ---------- The language pair ----------

const PAIR_DEFAULTS = { a: 'hi', b: 'en' };

function getLanguagePair(allowed) {
  const p = storeGet('pair', {});
  const ok = (l) => typeof l === 'string' && (!allowed || allowed.includes(l));
  const a = ok(p.a) ? p.a : PAIR_DEFAULTS.a;
  let b = ok(p.b) ? p.b : PAIR_DEFAULTS.b;
  if (b === a) b = a === 'en' ? 'hi' : 'en';
  return { a, b, chosen: ok(p.a) && ok(p.b) };
}

function setLanguagePair(a, b) {
  storeSet('pair', { a, b });
}
