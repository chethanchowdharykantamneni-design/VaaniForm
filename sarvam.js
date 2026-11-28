// VaaniForm — natural voice from Sarvam AI (Bulbul text-to-speech).
//
// POST https://api.sarvam.ai/text-to-speech with header api-subscription-key.
// Body: { text, language_code, model, speaker, pace, output_audio_codec }.
// Reply: { request_id, audios: [base64, …] } in the chosen codec.
// Sarvam allows browser calls (CORS: Access-Control-Allow-Origin *).
//
// Two ways to reach Sarvam:
//  1. The local proxy (server.mjs, started by start.command) adds the key from .env, so
//     the key never reaches the browser. Used whenever /sarvam/status says ready.
//  2. Directly, with a key pasted in Settings (when the app is not served by server.mjs).
//
// Speech to text: POST /speech-to-text, multipart { file, model: saaras:v4, mode, language_code },
// reply { transcript, language_code, language_probability }. Max 30 s of audio per call.
//
// Privacy: only lines the app marks as not private are sent. Aadhaar, PAN and account
// numbers are always spoken and heard by the device itself.
// With ?fakesarvam the calls are answered by window.fakeSarvam (for tests.html).

const SARVAM = {
  url: 'https://api.sarvam.ai/text-to-speech',
  sttUrl: 'https://api.sarvam.ai/speech-to-text',
  proxyTts: '/sarvam/text-to-speech',
  proxyStt: '/sarvam/speech-to-text',
  sttModel: 'saaras:v4',
  maxRecordMs: 25000,           // Sarvam's REST limit is 30 s; stop a little before
  model: 'bulbul:v3',
  maxChars: 2500,
  keyName: 'vaaniform.sarvamKey',
  codec: 'mp3',
  // bulbul:v3 speakers. Sarvam's docs do not give genders; these are inferred from the names.
  speakers: {
    female: ['priya', 'kavya', 'ritu', 'shreya', 'neha', 'pooja', 'simran', 'ishita', 'roopa', 'tanya', 'shruti', 'suhani', 'kavitha', 'rupali'],
    male: ['shubh', 'aditya', 'rahul', 'rohan', 'kabir', 'amit', 'dev', 'varun', 'anand', 'advait', 'ashutosh', 'tarun', 'vijay', 'mohit', 'manan', 'sumit', 'ratan', 'aayan', 'sunny', 'mani', 'gokul', 'rehan', 'soham'],
  },
  // Used when the person has not picked a speaker: Sarvam's own default, or by style.
  defaultSpeaker: { auto: 'shubh', male: 'shubh', female: 'priya' },
};

const FAKE_SARVAM = new URLSearchParams(location.search).has('fakesarvam');
if (FAKE_SARVAM) {
  window.fakeSarvam = {
    requests: [],     // every request body sent
    played: [],       // every text played with the Sarvam voice
    sttRequests: [],  // every speech-to-text request: { language_code, model, mode }
    fail: null,       // set to an HTTP status (e.g. 403) to make the next calls fail
    sttFail: null,    // the same, for speech to text
  };
}

// ---------- The local proxy (server.mjs) ----------

const sarvamProxy = { checked: false, ready: false };

// Ask the local server once whether it holds a key. On file:// or a plain file server
// this just fails quietly and the app uses a pasted key (or the device) instead.
const sarvamProxyCheck = (async () => {
  // Tests (scripted speech) never use the real proxy, so they cannot spend credits.
  if (FAKE_SARVAM || window.fakeSpeech || !/^https?:$/.test(location.protocol)) { sarvamProxy.checked = true; return false; }
  try {
    const res = await fetch('/sarvam/status', { cache: 'no-store' });
    const data = res.ok ? await res.json() : null;
    sarvamProxy.ready = Boolean(data && data.ready);
  } catch (e) {
    sarvamProxy.ready = false;
  }
  sarvamProxy.checked = true;
  return sarvamProxy.ready;
})();

function sarvamUsesProxy() {
  return sarvamProxy.ready;
}

// ---------- Key: this tab only, unless the person asks to remember it ----------

function getSarvamKey() {
  if (FAKE_SARVAM) return 'fake-key';
  try { return sessionStorage.getItem(SARVAM.keyName) || localStorage.getItem(SARVAM.keyName) || ''; } catch (e) { return ''; }
}

function setSarvamKey(key, remember) {
  try {
    sessionStorage.removeItem(SARVAM.keyName);
    localStorage.removeItem(SARVAM.keyName);
    const k = String(key || '').trim();
    if (!k) return;
    (remember ? localStorage : sessionStorage).setItem(SARVAM.keyName, k);
  } catch (e) { /* storage blocked */ }
}

function sarvamKeyRemembered() {
  try { return Boolean(localStorage.getItem(SARVAM.keyName)); } catch (e) { return false; }
}

function sarvamReady() {
  return sarvamProxy.ready || Boolean(getSarvamKey());
}

function sarvamGender(speaker) {
  if (SARVAM.speakers.female.includes(speaker)) return 'female';
  if (SARVAM.speakers.male.includes(speaker)) return 'male';
  return 'unknown';
}

function sarvamSpeakerFor(prefs) {
  const all = [...SARVAM.speakers.female, ...SARVAM.speakers.male];
  if (prefs.speaker && all.includes(prefs.speaker)) return prefs.speaker;
  return SARVAM.defaultSpeaker[prefs.style] || SARVAM.defaultSpeaker.auto;
}

// ---------- Audio, cached so a repeated line costs nothing ----------

const sarvamCache = new Map();   // cache key → Promise<Blob>

class SarvamError extends Error {
  constructor(message, status, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function base64ToBytes(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

// Returns a Promise<Blob> of audio for one line.
function sarvamAudio(text, lang, prefs) {
  const speaker = sarvamSpeakerFor(prefs);
  const pace = Math.min(2, Math.max(0.5, Number(prefs.rate) || 1));
  const locale = { hi: 'hi-IN', te: 'te-IN', en: 'en-IN' }[lang] || 'en-IN';
  const body = {
    text: String(text).slice(0, SARVAM.maxChars),
    language_code: locale,
    model: SARVAM.model,
    speaker,
    pace,
    output_audio_codec: SARVAM.codec,
  };
  const cacheKey = [speaker, locale, pace, body.text].join('|');
  if (sarvamCache.has(cacheKey)) return sarvamCache.get(cacheKey);

  const job = (async () => {
    if (FAKE_SARVAM) {
      window.fakeSarvam.requests.push(body);
      await new Promise((r) => setTimeout(r, 5));
      if (window.fakeSarvam.fail) throw new SarvamError('Fake Sarvam error', window.fakeSarvam.fail);
      const blob = new Blob([new Uint8Array([0])], { type: 'audio/mpeg' });
      blob.fakeText = body.text;
      return blob;
    }
    const res = await sarvamPost(SARVAM.proxyTts, SARVAM.url, JSON.stringify(body), { 'content-type': 'application/json' });
    if (!res.ok) throw await sarvamError(res);
    const data = await res.json();
    const parts = (data.audios || []).map(base64ToBytes);
    if (!parts.length) throw new SarvamError('Sarvam returned no audio', 200, 'empty');
    return new Blob(parts, { type: 'audio/mpeg' });
  })();

  // Keep successes; forget failures so the next try asks again.
  sarvamCache.set(cacheKey, job);
  job.catch(() => sarvamCache.delete(cacheKey));
  if (sarvamCache.size > 150) sarvamCache.delete(sarvamCache.keys().next().value);
  return job;
}

// POST to Sarvam through the proxy when it is ready, else directly with the pasted key.
async function sarvamPost(proxyPath, directUrl, body, headers = {}) {
  if (sarvamProxy.ready) return fetch(proxyPath, { method: 'POST', headers, body });
  const key = getSarvamKey();
  if (!key) throw new SarvamError('No Sarvam key', 0, 'no_key');
  return fetch(directUrl, { method: 'POST', headers: { ...headers, 'api-subscription-key': key }, body });
}

async function sarvamError(res) {
  let code = '';
  try { code = ((await res.json()).error || {}).code || ''; } catch (e) { /* not JSON */ }
  return new SarvamError('Sarvam error ' + res.status, res.status, code);
}

// ---------- Speech to text ----------

// Transcribe one recorded answer. Returns { text, language }.
async function sarvamTranscribe(blob, lang) {
  const locale = { hi: 'hi-IN', te: 'te-IN', en: 'en-IN' }[lang] || 'unknown';
  if (FAKE_SARVAM) {
    window.fakeSarvam.sttRequests.push({ language_code: locale, model: SARVAM.sttModel, mode: 'transcribe', text: blob.fakeText || '' });
    await new Promise((r) => setTimeout(r, 5));
    if (window.fakeSarvam.sttFail) throw new SarvamError('Fake Sarvam STT error', window.fakeSarvam.sttFail);
    return { text: blob.fakeText || '', language: locale };
  }
  const ext = /mp4|aac/.test(blob.type) ? 'm4a' : /ogg/.test(blob.type) ? 'ogg' : /wav/.test(blob.type) ? 'wav' : 'webm';
  const form = new FormData();
  form.append('file', blob, 'answer.' + ext);
  form.append('model', SARVAM.sttModel);
  form.append('mode', 'transcribe');
  form.append('language_code', locale);
  const res = await sarvamPost(SARVAM.proxyStt, SARVAM.sttUrl, form);
  if (!res.ok) throw await sarvamError(res);
  const data = await res.json();
  return { text: String(data.transcript || '').trim(), language: data.language_code || locale };
}

window.SARVAM = SARVAM;
window.sarvamProxy = sarvamProxy;
window.sarvamProxyCheck = sarvamProxyCheck;
window.sarvamUsesProxy = sarvamUsesProxy;
window.sarvamTranscribe = sarvamTranscribe;
window.getSarvamKey = getSarvamKey;
window.setSarvamKey = setSarvamKey;
window.sarvamKeyRemembered = sarvamKeyRemembered;
window.sarvamReady = sarvamReady;
window.sarvamGender = sarvamGender;
window.sarvamSpeakerFor = sarvamSpeakerFor;
window.sarvamAudio = sarvamAudio;
