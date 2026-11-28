// VaaniForm — natural voice from Sarvam AI (Bulbul text-to-speech).
//
// POST https://api.sarvam.ai/text-to-speech with header api-subscription-key.
// Body: { text, language_code, model, speaker, pace, output_audio_codec }.
// Reply: { request_id, audios: [base64, …] } in the chosen codec.
// Sarvam allows browser calls (CORS: Access-Control-Allow-Origin *).
//
// Privacy: only lines the app marks as not private are sent. Aadhaar, PAN and account
// numbers are always spoken by the device's own voice.
// With ?fakesarvam the calls are answered by window.fakeSarvam (for tests.html).

const SARVAM = {
  url: 'https://api.sarvam.ai/text-to-speech',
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
    fail: null,       // set to an HTTP status (e.g. 403) to make the next calls fail
  };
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
  return Boolean(getSarvamKey());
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
    const key = getSarvamKey();
    if (!key) throw new SarvamError('No Sarvam key', 0, 'no_key');
    const res = await fetch(SARVAM.url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'api-subscription-key': key },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      let code = '';
      try { code = ((await res.json()).error || {}).code || ''; } catch (e) { /* not JSON */ }
      throw new SarvamError('Sarvam error ' + res.status, res.status, code);
    }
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

window.SARVAM = SARVAM;
window.getSarvamKey = getSarvamKey;
window.setSarvamKey = setSarvamKey;
window.sarvamKeyRemembered = sarvamKeyRemembered;
window.sarvamReady = sarvamReady;
window.sarvamGender = sarvamGender;
window.sarvamSpeakerFor = sarvamSpeakerFor;
window.sarvamAudio = sarvamAudio;
