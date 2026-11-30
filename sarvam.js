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

// The 11 languages Sarvam can hear, translate and speak (short code → Sarvam code).
const SARVAM_LOCALES = {
  hi: 'hi-IN', te: 'te-IN', en: 'en-IN', ta: 'ta-IN', kn: 'kn-IN', ml: 'ml-IN',
  mr: 'mr-IN', bn: 'bn-IN', gu: 'gu-IN', pa: 'pa-IN', od: 'od-IN',
};

const SARVAM = {
  url: 'https://api.sarvam.ai/text-to-speech',
  translateUrl: 'https://api.sarvam.ai/translate',
  proxyTranslate: '/sarvam/translate',
  translateModel: 'mayura:v1',     // all 11 languages, with a conversational style
  transliterateUrl: 'https://api.sarvam.ai/transliterate',
  proxyTransliterate: '/sarvam/transliterate',
  visionUrl: 'https://api.sarvam.ai/v2/chat/completions',
  proxyVision: '/sarvam/v2/chat/completions',
  visionModel: 'gemma4',           // reads a form photo and lists its boxes
  translateMaxChars: 1000,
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
    translateRequests: [],   // every translation request body
    transliterateRequests: [],
    readRequests: [],        // every form-reading request: { language }
    helpRequests: [],        // every "what is this box?" request: { label, language }
    helpFail: null,
    readFail: null,          // set to an HTTP status to make reading fail
    translateFail: null,     // set to an HTTP status to make translations fail
    fail: null,       // set to an HTTP status (e.g. 403) to make the next calls fail
    sttFail: null,    // the same, for speech to text
  };
}

// ---------- The local proxy (server.mjs) ----------

const sarvamProxy = { checked: false, ready: false, lost: false };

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

// Is the local server still there? (A quick local request, not a Sarvam call.)
async function sarvamProxyAlive() {
  try {
    const res = await fetch('/sarvam/status', { cache: 'no-store' });
    const data = res.ok ? await res.json() : null;
    return Boolean(data && data.ready);
  } catch (e) {
    return false;
  }
}

// The local server stopped (its window was closed, or the Mac slept). Say so, use the
// device meanwhile, and switch back by itself as soon as the server is running again.
let sarvamProxyTimer = null;
function sarvamProxyLost() {
  if (sarvamProxy.lost) return;
  sarvamProxy.ready = false;
  sarvamProxy.lost = true;
  window.dispatchEvent(new CustomEvent('sarvam-proxy', { detail: { lost: true } }));
  clearInterval(sarvamProxyTimer);
  sarvamProxyTimer = setInterval(async () => {
    if (!(await sarvamProxyAlive())) return;
    clearInterval(sarvamProxyTimer);
    sarvamProxy.ready = true;
    sarvamProxy.lost = false;
    window.dispatchEvent(new CustomEvent('sarvam-proxy', { detail: { lost: false } }));
  }, 3000);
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
  const locale = SARVAM_LOCALES[lang] || 'en-IN';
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
// A dropped connection, a timeout, "too many requests" or a server error is tried again
// (twice, after a short pause) before giving up. If the local server itself has gone,
// this says so ('proxy_down') instead of a vague error.
const SARVAM_RETRY_MS = [600, 1500];
async function sarvamPost(proxyPath, directUrl, body, headers = {}, { timeoutMs = 30000 } = {}) {
  for (let attempt = 0; ; attempt++) {
    const viaProxy = sarvamProxy.ready;
    const key = viaProxy ? '' : getSarvamKey();
    if (!viaProxy && !key) throw new SarvamError(sarvamProxy.lost ? 'The local server stopped' : 'No Sarvam key', 0, sarvamProxy.lost ? 'proxy_down' : 'no_key');
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), timeoutMs);
    let res = null;
    try {
      res = viaProxy
        ? await fetch(proxyPath, { method: 'POST', headers, body, signal: ctl.signal })
        : await fetch(directUrl, { method: 'POST', headers: { ...headers, 'api-subscription-key': key }, body, signal: ctl.signal });
    } catch (e) {
      res = null;
    } finally {
      clearTimeout(timer);
    }
    const retryable = !res || res.status === 429 || res.status >= 500;
    if (!retryable) return res;
    if (attempt < SARVAM_RETRY_MS.length) {
      await new Promise((r) => setTimeout(r, SARVAM_RETRY_MS[attempt]));
      continue;
    }
    if (res) return res;
    // No answer at all: is the local server gone?
    if (viaProxy && !(await sarvamProxyAlive())) { sarvamProxyLost(); throw new SarvamError('The local server stopped', 0, 'proxy_down'); }
    throw new SarvamError('No connection to Sarvam', 0, 'network');
  }
}

async function sarvamError(res) {
  let code = '';
  try { code = ((await res.json()).error || {}).code || ''; } catch (e) { /* not JSON */ }
  return new SarvamError('Sarvam error ' + res.status, res.status, code);
}

// ---------- Speech to text ----------

// Transcribe one recorded answer. Returns { text, language }.
async function sarvamTranscribe(blob, lang) {
  const locale = SARVAM_LOCALES[lang] || 'unknown';
  if (FAKE_SARVAM) {
    window.fakeSarvam.sttRequests.push({ language_code: locale, model: SARVAM.sttModel, mode: 'transcribe', text: blob.fakeText || '' });
    await new Promise((r) => setTimeout(r, 5));
    if (window.fakeSarvam.sttFail) throw new SarvamError('Fake Sarvam STT error', window.fakeSarvam.sttFail);
    return { text: blob.fakeText || '', language: blob.fakeLanguage || locale, confidence: blob.fakeConfidence == null ? null : blob.fakeConfidence };
  }
  const ext = /mp4|aac/.test(blob.type) ? 'm4a' : /ogg/.test(blob.type) ? 'ogg' : /wav/.test(blob.type) ? 'wav' : 'webm';
  // Sarvam refuses a type with codecs ("audio/webm;codecs=opus"): send the plain type.
  const plain = (blob.type || '').split(';')[0].trim() || 'audio/webm';
  const form = new FormData();
  form.append('file', plain === blob.type ? blob : new Blob([blob], { type: plain }), 'answer.' + ext);
  form.append('model', SARVAM.sttModel);
  form.append('mode', 'transcribe');
  form.append('language_code', locale);
  const res = await sarvamPost(SARVAM.proxyStt, SARVAM.sttUrl, form);
  if (!res.ok) throw await sarvamError(res);
  const data = await res.json();
  const conf = Number(data.language_probability);
  return { text: String(data.transcript || '').trim(), language: data.language_code || locale, confidence: null, languageConfidence: Number.isFinite(conf) ? conf : null };
}

// ---------- Translation ----------

// Translate one spoken or typed line. Returns the translated text.
// style 'everyday': how people talk, with any English words ("bus stand") written in the
// reader's own script so they can read them. style 'formal': traditional words throughout.
async function sarvamTranslate(text, from, to, style = 'everyday') {
  const body = {
    input: String(text).slice(0, SARVAM.translateMaxChars),
    source_language_code: SARVAM_LOCALES[from] || 'auto',
    target_language_code: SARVAM_LOCALES[to] || 'en-IN',
    model: SARVAM.translateModel,
    mode: style === 'formal' ? 'formal' : 'modern-colloquial',
    numerals_format: 'international',
  };
  if (style !== 'formal' && to !== 'en') body.output_script = 'spoken-form-in-native';
  if (FAKE_SARVAM) {
    window.fakeSarvam.translateRequests.push(body);
    await new Promise((r) => setTimeout(r, 5));
    if (window.fakeSarvam.translateFail) throw new SarvamError('Fake translate error', window.fakeSarvam.translateFail);
    return '[' + body.target_language_code + '] ' + body.input;
  }
  const res = await sarvamPost(SARVAM.proxyTranslate, SARVAM.translateUrl, JSON.stringify(body), { 'content-type': 'application/json' });
  if (!res.ok) throw await sarvamError(res);
  const data = await res.json();
  return String(data.translated_text || '').trim();
}

// ---------- Transliteration (writing a name in another script) ----------

// "సీతా దేవి" → "Sita Devi". Sarvam does Indic ↔ English only, so Indic → Indic goes
// through English letters.
async function sarvamTransliterate(text, from, to) {
  if (from === to) return text;
  if (from !== 'en' && to !== 'en') return sarvamTransliterate(await sarvamTransliterate(text, from, 'en'), 'en', to);
  const body = {
    input: String(text).slice(0, 1000),
    source_language_code: SARVAM_LOCALES[from] || 'auto',
    target_language_code: SARVAM_LOCALES[to] || 'en-IN',
    numerals_format: 'international',
  };
  if (FAKE_SARVAM) {
    window.fakeSarvam.transliterateRequests.push(body);
    await new Promise((r) => setTimeout(r, window.fakeSarvam.transliterateDelay || 5));   // tests: a slow Sarvam
    return '{' + body.target_language_code + '} ' + body.input;
  }
  const res = await sarvamPost(SARVAM.proxyTransliterate, SARVAM.transliterateUrl, JSON.stringify(body), { 'content-type': 'application/json' });
  if (!res.ok) throw await sarvamError(res);
  const data = await res.json();
  return String(data.transliterated_text || '').trim();
}

// ---------- Reading a form photo ----------

const FORM_TYPES = ['name', 'text', 'address', 'number', 'phone', 'date', 'choice', 'checkbox', 'aadhaar', 'pan', 'account', 'signature', 'photo'];

function formReaderSchema() {
  const S = { type: 'string' };
  return {
    type: 'object',
    additionalProperties: false,
    required: ['readable', 'title', 'title_user', 'form_language', 'fields'],
    properties: {
      readable: { type: 'boolean' },
      title: S,
      title_user: S,
      form_language: { type: 'string', enum: Object.keys(SARVAM_LOCALES) },
      fields: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['id', 'label', 'label_user', 'type', 'required', 'options', 'options_user', 'help_user', 'box'],
          properties: {
            id: S,
            label: S,
            label_user: S,
            type: { type: 'string', enum: FORM_TYPES },
            required: { type: 'boolean' },
            options: { type: 'array', items: S },
            options_user: { type: 'array', items: S },
            help_user: S,
            box: {
              type: 'object',
              additionalProperties: false,
              required: ['x', 'y', 'w', 'h'],
              properties: { x: { type: 'number' }, y: { type: 'number' }, w: { type: 'number' }, h: { type: 'number' } },
            },
          },
        },
      },
    },
  };
}

function formReaderPrompt(langName) {
  return [
    'This is a photo of a paper form from India. List every box a person must fill in, in reading order.',
    'For each box give: id (short, snake_case); label exactly as printed; label_user: the label in ' + langName + ', in simple everyday words;',
    'type; required (true if marked * or "required"); options and options_user (' + langName + ') for choice boxes, else empty arrays;',
    'help_user: ONE simple ' + langName + ' sentence explaining the box only if it uses a hard term (nominee, PAN, IFSC, KYC), else an empty string;',
    'box: the empty writing area as fractions 0-1 of the image width and height (x, y = top-left corner, w, h).',
    'Use type name for names of people, address for addresses, phone for phone or mobile numbers, date for dates,',
    'aadhaar, pan or account for those numbers, signature and photo for signature and photograph boxes.',
    'title as printed; title_user in ' + langName + '; form_language: the language the form is printed in.',
    'Never copy handwriting or values already written on the form: labels only.',
    'readable = false, with no fields, if the photo is too blurry, dark or cut off to read.',
  ].join(' ');
}

const LANG_NAMES = { hi: 'Hindi', te: 'Telugu', en: 'English', ta: 'Tamil', kn: 'Kannada', ml: 'Malayalam', mr: 'Marathi', bn: 'Bengali', gu: 'Gujarati', pa: 'Punjabi', od: 'Odia' };

// Read a form photo (a JPEG data URL). Returns the form in the app's shape:
// { readable, title, title_local: { [lang]: …, en: … }, form_language, fields: [...] }.
// ---------- The app's words in any language ----------

// { key: English text } → { key: text in lang }, in one call. {placeholders} are kept; any
// line that loses one, or comes back empty, stays in English.
async function sarvamTranslateUi(strings, lang) {
  const keys = Object.keys(strings);
  let out;
  if (FAKE_SARVAM) {
    window.fakeSarvam.uiRequests = (window.fakeSarvam.uiRequests || 0) + 1;
    await new Promise((r) => setTimeout(r, 5));
    out = Object.fromEntries(keys.map((k) => ['' + k, '[' + lang + '] ' + strings[k]]));
  } else {
    const body = {
      model: SARVAM.visionModel,
      temperature: 0.1,
      max_tokens: 6000,
      response_format: {
        type: 'json_schema',
        json_schema: {
          name: 'app_words', strict: true,
          schema: { type: 'object', properties: Object.fromEntries(keys.map((k) => [k, { type: 'string' }])), required: keys, additionalProperties: false },
        },
      },
      messages: [{
        role: 'user',
        content: 'Translate each value into ' + (LANG_NAMES[lang] || 'English') + ', written in its own script, for a simple voice app used by elderly people filling a form. ' +
          'Use short, plain, everyday words. Keep anything inside {curly braces} exactly as it is. Keep the names Sarvam AI, VaaniForm, PDF, Aadhaar and PAN. ' +
          'Return a JSON object with exactly the same keys.\n' + JSON.stringify(strings),
      }],
    };
    const res = await sarvamPost(SARVAM.proxyVision, SARVAM.visionUrl, JSON.stringify(body), { 'content-type': 'application/json' }, { timeoutMs: 60000 });
    if (!res.ok) throw await sarvamError(res);
    const data = await res.json();
    out = JSON.parse(data.choices[0].message.content);
  }
  const words = {};
  for (const k of keys) {
    const v = String((out && out[k]) || '').trim();
    const holes = (strings[k].match(/\{\w+\}/g) || []);
    if (v && holes.every((h) => v.includes(h))) words[k] = v;
  }
  return words;
}

// ---------- Writing a letter ----------

// The body of a formal request letter, from the writer's answers, in the letter's language and
// (to read back) in the writer's own. The account number is never sent: the answers hold the
// mark {ACCOUNT}, put back on the phone. Returns { subject, paragraphs, subject_own, paragraphs_own }.
async function sarvamWriteLetter({ letterLang, ownLang, purpose, to, facts }) {
  const same = letterLang === ownLang;
  const L = LANG_NAMES[letterLang] || 'English';
  const O = LANG_NAMES[ownLang] || 'English';
  const prompt =
    'You write formal request letters for people in India who cannot write them themselves, for example elderly people and farmers. ' +
    'Write the BODY of a letter in ' + L + ', in its own script, to ' + to + '. The letter is to ' + purpose + '.\n' +
    'Use ONLY these facts from the writer (question → answer):\n' + facts.map((f) => '- ' + f.q + ' → ' + f.a).join('\n') + '\n' +
    'How to write it:\n' +
    '- A polite, respectful, requesting tone, the way such letters are written in ' + L + '. Clear, simple sentences.\n' +
    '- 3 to 4 short paragraphs: first who the writer is and how they are connected (for example an account holder of this branch); ' +
    'then the situation, explained clearly with the facts; then the request, said clearly and politely; ' +
    'last, that the writer will give any documents or details needed, and thanks.\n' +
    '- Do NOT invent anything that is not in the facts: no dates, amounts, reasons, names, places, numbers or documents. ' +
    'If a fact is missing, leave it out. You may say the writer is ready to give documents if asked.\n' +
    '- Write the account number only as {ACCOUNT}, exactly like that, if you mention it.\n' +
    '- Write ONLY the body: no address block, no date, no "To", no greeting like "Respected Sir/Madam", no closing like "Yours faithfully", no name or signature at the end.\n' +
    '- Also write a short subject line (without the word "Subject").\n' +
    (same ? 'Give subject_own and paragraphs_own exactly the same as subject and paragraphs.'
      : 'Then give subject_own and paragraphs_own: the same subject and paragraphs in ' + O + ', in its own script, so the writer can understand what the letter says.');
  if (FAKE_SARVAM) {
    (window.fakeSarvam.letterRequests = window.fakeSarvam.letterRequests || []).push(prompt);
    await new Promise((r) => setTimeout(r, 30));
    if (window.fakeSarvam.letterFail) throw Object.assign(new Error('fake'), { status: window.fakeSarvam.letterFail });
    const facts1 = facts.map((f) => f.a).join(', ');
    return {
      subject: '[AI ' + letterLang + '] request', paragraphs: ['[AI ' + letterLang + '] ' + facts1, '[AI ' + letterLang + '] Please help. {ACCOUNT}'],
      subject_own: '[AI ' + ownLang + '] request', paragraphs_own: ['[AI ' + ownLang + '] ' + facts1, '[AI ' + ownLang + '] Please help. {ACCOUNT}'],
    };
  }
  const str = { type: 'string' };
  const list = { type: 'array', items: { type: 'string' } };
  const body = {
    model: SARVAM.visionModel,
    temperature: 0.3,
    max_tokens: 3000,
    response_format: {
      type: 'json_schema',
      json_schema: { name: 'letter', strict: true, schema: {
        type: 'object',
        properties: { subject: str, paragraphs: list, subject_own: str, paragraphs_own: list },
        required: ['subject', 'paragraphs', 'subject_own', 'paragraphs_own'], additionalProperties: false,
      } },
    },
    messages: [{ role: 'user', content: prompt }],
  };
  const res = await sarvamPost(SARVAM.proxyVision, SARVAM.visionUrl, JSON.stringify(body), { 'content-type': 'application/json' }, { timeoutMs: 60000 });
  if (!res.ok) throw await sarvamError(res);
  const data = await res.json();
  return JSON.parse(data.choices[0].message.content);
}

// ---------- "What is this box?" ----------

// One plain sentence about a form box, in the speaker's language. Cached per label and language.
const sarvamHelpCache = new Map();
async function sarvamExplain(label, formTitle, lang) {
  const key = [label, formTitle, lang].join('|');
  if (sarvamHelpCache.has(key)) return sarvamHelpCache.get(key);
  const job = (async () => {
    if (FAKE_SARVAM) {
      window.fakeSarvam.helpRequests.push({ label, language: lang });
      await new Promise((r) => setTimeout(r, 5));
      if (window.fakeSarvam.helpFail) throw new SarvamError('Fake help error', window.fakeSarvam.helpFail);
      return '[help ' + lang + '] ' + label;
    }
    const language = LANG_NAMES[lang] || 'English';
    const body = {
      model: SARVAM.visionModel,
      temperature: 0.2,
      max_tokens: 200,
      messages: [{
        role: 'user',
        content: 'A first-time user, possibly elderly, is filling a paper form' + (formTitle ? ' ("' + formTitle + '")' : '') +
          '. Explain what the box "' + label + '" asks for, in ONE short, simple sentence in ' + language +
          ', written in its own script. Start with the box name. Do not invent any personal details. Reply with the sentence only.',
      }],
    };
    const res = await sarvamPost(SARVAM.proxyVision, SARVAM.visionUrl, JSON.stringify(body), { 'content-type': 'application/json' }, { timeoutMs: 30000 });
    if (!res.ok) throw await sarvamError(res);
    const data = await res.json();
    const text = String((data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) || '')
      .replace(/<think>[\s\S]*?<\/think>/g, '').trim().split('\n').filter(Boolean)[0] || '';
    if (!text) throw new SarvamError('No explanation', 200, 'empty');
    return text.slice(0, 300);
  })();
  sarvamHelpCache.set(key, job);
  job.catch(() => sarvamHelpCache.delete(key));
  return job;
}

// ---------- Words that can be written another way ----------

// An answer said in an Indian language and written in English letters can often be written
// another way: another spelling of a name or place (Seeta → Sita, Seetha), or a word that was
// translated but could be kept as said, or the other way round (Salai → Road). Returns
// [{ word, options: [up to 2 other ways] }] for such words in the written answer. Cached.
const sarvamWordCache = new Map();
async function sarvamWordChoices(said, written, lang, what) {
  const key = [said, written, lang].join('|');
  if (sarvamWordCache.has(key)) return sarvamWordCache.get(key);
  const job = (async () => {
    if (FAKE_SARVAM) {
      await new Promise((r) => setTimeout(r, 5));
      return (window.fakeSarvam.wordChoices || {})[written] || [];
    }
    const body = {
      model: SARVAM.visionModel,
      temperature: 0.1,
      max_tokens: 600,
      response_format: {
        type: 'json_schema',
        json_schema: { name: 'word_choices', strict: true, schema: {
          type: 'object',
          properties: { words: { type: 'array', items: {
            type: 'object',
            properties: { word: { type: 'string' }, options: { type: 'array', items: { type: 'string' } } },
            required: ['word', 'options'], additionalProperties: false,
          } } },
          required: ['words'], additionalProperties: false,
        } },
      },
      messages: [{
        role: 'user',
        content: 'A person in India said this in ' + (LANG_NAMES[lang] || 'their language') + ': "' + said + '". It is ' + what +
          ', and it was written in English letters on a form as: "' + written + '".\n' +
          'Find the words in the written text that people in India often write another way, and for each give up to 2 other ways. Only these kinds:\n' +
          '- another common English spelling of the same name or place (Seeta → Sita, Seetha; Chethan → Chetan; Chowdhary → Choudhary, Chaudhary; Lakshmi → Laxmi; Pooja → Puja; Vijayawada → Vijayavada; Bengaluru → Bangalore). Check EVERY name in the text, not just one.\n' +
          '- a word that was translated but could be kept as said, or one kept as said that could be translated (Salai → Road; Marg → Road; Gali → Lane)\n' +
          'Each option is ONE word with the same meaning, and a way many people really write it: no rare or made-up spellings (not Devy, Devee, Margg). ' +
          'A word kept as said must be the word this person actually said, in English letters, not a word from another language. ' +
          'Never change the meaning, never add or drop words. Skip numbers, punctuation, small words and words with no common other way. ' +
          'Give each word exactly as it appears in the written text.',
      }],
    };
    const res = await sarvamPost(SARVAM.proxyVision, SARVAM.visionUrl, JSON.stringify(body), { 'content-type': 'application/json' }, { timeoutMs: 20000 });
    if (!res.ok) throw await sarvamError(res);
    const data = await res.json();
    const out = JSON.parse(data.choices[0].message.content);
    return Array.isArray(out.words) ? out.words : [];
  })();
  sarvamWordCache.set(key, job);
  job.catch(() => sarvamWordCache.delete(key));
  return job;
}

// ---------- Reading a paper aloud: what it is, what it says, what to do ----------

// Read a photo of any paper (a bill, a notice, a letter, a message) and explain it in plain
// words in the reader's language. Only what is on the paper; numbers like Aadhaar and bank
// accounts are given with their last 4 digits only. Returns
// { readable, what, from, points[], action, facts[{ label, value }], warning, is_form, needs_reply, content }.
async function sarvamReadPaper(imageDataUrl, lang) {
  if (FAKE_SARVAM) {
    (window.fakeSarvam.paperRequests = window.fakeSarvam.paperRequests || []).push({ language: lang, image: imageDataUrl.length });
    await new Promise((r) => setTimeout(r, 20));
    if (window.fakeSarvam.paperFail) throw new SarvamError('Fake paper error', window.fakeSarvam.paperFail);
    return window.fakeSarvam.paper || {
      readable: true, what: '[paper ' + lang + '] Electricity bill', from: 'Power company',
      points: ['[paper ' + lang + '] Units used: 142', '[paper ' + lang + '] Amount due: ₹1,240'],
      action: '[paper ' + lang + '] Pay ₹1,240 before 15-12-2026', facts: [{ label: 'Amount', value: '₹1,240' }, { label: 'Pay by', value: '15-12-2026' }],
      warning: '', is_form: false, needs_reply: false, content: 'Electricity bill. Amount due Rs 1,240. Due date 15-12-2026.',
      deadline: '15-12-2026', deadline_what: '[paper ' + lang + '] Pay ₹1,240',
    };
  }
  const language = LANG_NAMES[lang] || 'English';
  const str = { type: 'string' };
  const body = {
    model: SARVAM.visionModel,
    temperature: 0.1,
    max_tokens: 3000,
    response_format: {
      type: 'json_schema',
      json_schema: { name: 'paper', strict: true, schema: {
        type: 'object',
        properties: {
          readable: { type: 'boolean' }, what: str, from: str,
          points: { type: 'array', items: str }, action: str,
          facts: { type: 'array', items: { type: 'object', properties: { label: str, value: str }, required: ['label', 'value'], additionalProperties: false } },
          warning: str, is_form: { type: 'boolean' }, needs_reply: { type: 'boolean' }, content: str, deadline: str, deadline_what: str,
        },
        required: ['readable', 'what', 'from', 'points', 'action', 'facts', 'warning', 'is_form', 'needs_reply', 'content', 'deadline', 'deadline_what'],
        additionalProperties: false,
      } },
    },
    messages: [{
      role: 'user',
      content: [
        { type: 'text', text:
          'You help elderly people and first-time readers in India understand a paper they have received: a bill, a bank or government notice, a letter, a receipt, or a phone message. ' +
          'Read the photo and explain it in ' + language + ', in its own script, in very simple, everyday words, as you would to an elderly person.\n' +
          '- readable: false if the photo is not a paper or cannot be read; then leave the rest empty.\n' +
          '- what: what this paper is, in a few words (for example "An electricity bill").\n' +
          '- from: who sent it (a company, bank or office name as written on it), or empty.\n' +
          '- points: 3 to 5 short sentences on what it says that matters to the reader.\n' +
          '- action: what the reader needs to do and by when, in one or two sentences; empty if nothing.\n' +
          '- facts: the important amounts, dates, phone numbers and places, each with a short label in ' + language + ' and the value as written on the paper (dates as DD-MM-YYYY, money with ₹).\n' +
          '- warning: if this looks like a fraud or scam (asks for an OTP, PIN, password or card details, asks to click a link or pay to a person, threatens to block an account today, offers a prize or lottery), ' +
          'one short sentence in ' + language + ' that it may be a fraud and that banks never ask for an OTP or PIN. Otherwise empty. ' +
          'For such a message, action is how to stay safe: do not click the link, do not call the number, never share an OTP or PIN, and ask at your own bank branch.\n' +
          '- is_form: true if this paper is a form with boxes to fill in.\n' +
          '- needs_reply: true if it asks the reader to write or send a letter or application.\n' +
          '- content: the paper\'s important text in English, faithfully, at most 1200 characters, to answer questions later.\n' +
          '- deadline: the last date by which the reader must do something (pay, visit, reply), as DD-MM-YYYY, exactly as on the paper; empty if there is none or it is a fraud.\n' +
          '- deadline_what: what must be done by then, in a few words in ' + language + ' (for example "Pay the electricity bill ₹1,240"); empty if no deadline.\n' +
          'Rules: use ONLY what is on the paper; never guess or invent amounts, dates, names or offices; if a part cannot be read, say so. ' +
          'Write any Aadhaar, PAN, bank account or card number with only its last 4 digits, like XXXX 1234. ' +
          'Do not give legal, medical or money advice beyond what the paper says.' },
        { type: 'image_url', image_url: { url: imageDataUrl } },
      ],
    }],
  };
  const res = await sarvamPost(SARVAM.proxyVision, SARVAM.visionUrl, JSON.stringify(body), { 'content-type': 'application/json' }, { timeoutMs: 90000 });
  if (!res.ok) throw await sarvamError(res);
  const data = await res.json();
  const choice = data.choices && data.choices[0];
  if (!choice || choice.finish_reason === 'length') throw new SarvamError('The paper reader stopped early', 200, 'length');
  return JSON.parse(choice.message.content);
}

// Answer a spoken question about a paper already read, from its text only, in the reader's language.
async function sarvamAskPaper(question, paper, lang) {
  if (FAKE_SARVAM) {
    (window.fakeSarvam.askRequests = window.fakeSarvam.askRequests || []).push({ question, language: lang });
    await new Promise((r) => setTimeout(r, 10));
    if (window.fakeSarvam.askFail) throw new SarvamError('Fake ask error', window.fakeSarvam.askFail);
    return '[answer ' + lang + '] ' + question;
  }
  const language = LANG_NAMES[lang] || 'English';
  const body = {
    model: SARVAM.visionModel,
    temperature: 0.2,
    max_tokens: 400,
    messages: [{
      role: 'user',
      content: 'An elderly person in India received this paper: ' + (paper.what || '') + (paper.from ? ' from ' + paper.from : '') + '.\n' +
        'What the paper says (in English):\n' + (paper.content || '') + '\n' +
        'Important facts: ' + (paper.facts || []).map((f) => f.label + ': ' + f.value).join('; ') + '\n' +
        (paper.warning ? 'Note: this may be a fraud message.\n' : '') +
        'They ask: "' + question + '"\n' +
        'Answer in ' + language + ', in its own script, in one to three short, simple sentences, using ONLY what the paper says. ' +
        'If the paper does not say, answer that the paper does not say this, and suggest asking the office or bank that sent it. ' +
        'Never ask for or repeat an OTP, PIN or full account number. Reply with the answer only.',
    }],
  };
  const res = await sarvamPost(SARVAM.proxyVision, SARVAM.visionUrl, JSON.stringify(body), { 'content-type': 'application/json' }, { timeoutMs: 30000 });
  if (!res.ok) throw await sarvamError(res);
  const data = await res.json();
  const text = String((data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) || '')
    .replace(/<think>[\s\S]*?<\/think>/g, '').trim();
  if (!text) throw new SarvamError('No answer', 200, 'empty');
  return text.slice(0, 600);
}

// Is this message a fraud? Checks a phone message (pasted text, or a screenshot) and explains
// it in the reader's language. The verdict is "fraud", "suspicious" or "no_signs" (never
// "safe": a clever fraud can be missed). Long numbers in pasted text are hidden before sending.
// Returns { readable, verdict, what, claims_from, reasons[], action }.
async function sarvamCheckMessage(message, lang) {
  if (FAKE_SARVAM) {
    (window.fakeSarvam.messageRequests = window.fakeSarvam.messageRequests || []).push({ language: lang, text: message.text || '', image: message.image ? message.image.length : 0 });
    await new Promise((r) => setTimeout(r, 20));
    if (window.fakeSarvam.messageFail) throw new SarvamError('Fake message error', window.fakeSarvam.messageFail);
    if (window.fakeSarvam.message) return window.fakeSarvam.message;
    const bad = /otp|kyc|block|lottery|prize|http/i.test(message.text || '') || Boolean(message.image);
    return bad
      ? { readable: true, verdict: 'fraud', what: '[message ' + lang + '] Asks you to update KYC', claims_from: 'A bank',
        reasons: ['[message ' + lang + '] Asks for an OTP', '[message ' + lang + '] Says the account will be blocked today'],
        action: '[message ' + lang + '] Do not click the link or share the OTP' }
      : { readable: true, verdict: 'no_signs', what: '[message ' + lang + '] Money taken from your account', claims_from: 'Your bank',
        reasons: ['[message ' + lang + '] It only gives information'], action: '' };
  }
  const language = LANG_NAMES[lang] || 'English';
  const str = { type: 'string' };
  const prompt =
    'You help elderly people and first-time phone users in India decide whether a message they received (SMS, WhatsApp or email) is a fraud. ' +
    'Explain in ' + language + ', in its own script, in very simple, everyday words, as you would to an elderly person.\n' +
    '- readable: false if there is no message to check; then leave the rest empty.\n' +
    '- verdict: "fraud" if it clearly shows signs of a scam: asks for an OTP, PIN, password, CVV or card details; asks to click a link to update KYC, unblock an account or claim money; ' +
    'threatens to block an account, cut electricity or arrest today ("digital arrest"); offers a prize, lottery, refund, loan or job for a fee; asks to pay or send money to a person or UPI ID; ' +
    'asks to install an app or share the screen; comes from a personal mobile number while claiming to be a bank, company or government office; urgent pressure; spelling mistakes in a company name or web address. ' +
    '"suspicious" if some signs are there but it is not clear. "no_signs" if it only gives information (for example a bank debit alert, a delivery update or an OTP they asked for themselves) and asks for nothing risky.\n' +
    '- what: what the message says or wants, in one short sentence.\n' +
    '- claims_from: who the message says it is from (a bank, a company, an office, a person), or empty.\n' +
    '- reasons: 2 to 4 short sentences on why you decided this; for fraud, name the exact warning signs in this message.\n' +
    '- action: what the reader should do, in one or two short sentences. For fraud or suspicious: do not click the link, do not reply or call the number in the message, never share an OTP or PIN, ' +
    'and check by calling the number on your bank card or passbook, or ask at your branch. For no_signs: empty, or a short helpful step if the message asks for one.\n' +
    'Rules: use ONLY what is in the message; never invent details. Write any Aadhaar, PAN, account or card number with its last 4 digits only. ' +
    'Never say the message is "safe" or "real": you can only say that you found no signs of fraud.';
  const content = message.image
    ? [{ type: 'text', text: prompt + '\nThe message is in this screenshot or photo.' }, { type: 'image_url', image_url: { url: message.image } }]
    : prompt + '\nThe message:\n"""\n' + String(message.text || '').slice(0, 3000) + '\n"""';
  const body = {
    model: SARVAM.visionModel,
    temperature: 0.1,
    max_tokens: 2000,
    response_format: {
      type: 'json_schema',
      json_schema: { name: 'message_check', strict: true, schema: {
        type: 'object',
        properties: {
          readable: { type: 'boolean' }, verdict: { type: 'string', enum: ['fraud', 'suspicious', 'no_signs'] },
          what: str, claims_from: str, reasons: { type: 'array', items: str }, action: str,
        },
        required: ['readable', 'verdict', 'what', 'claims_from', 'reasons', 'action'],
        additionalProperties: false,
      } },
    },
    messages: [{ role: 'user', content }],
  };
  const res = await sarvamPost(SARVAM.proxyVision, SARVAM.visionUrl, JSON.stringify(body), { 'content-type': 'application/json' }, { timeoutMs: 90000 });
  if (!res.ok) throw await sarvamError(res);
  const data = await res.json();
  const choice = data.choices && data.choices[0];
  if (!choice || choice.finish_reason === 'length') throw new SarvamError('The message check stopped early', 200, 'length');
  return JSON.parse(choice.message.content);
}

async function sarvamReadForm(imageDataUrl, lang) {
  if (FAKE_SARVAM) {
    window.fakeSarvam.readRequests.push({ language: lang });
    await new Promise((r) => setTimeout(r, 5));
    if (window.fakeSarvam.readFail) throw new SarvamError('Fake read error', window.fakeSarvam.readFail);
    return window.fakeSarvam.form || null;   // null: the app uses its sample form
  }
  const body = {
    model: SARVAM.visionModel,
    temperature: 0.1,
    max_tokens: 6000,
    response_format: { type: 'json_schema', json_schema: { name: 'form_fields', strict: true, schema: formReaderSchema() } },
    messages: [{
      role: 'user',
      content: [
        { type: 'text', text: formReaderPrompt(LANG_NAMES[lang] || 'English') },
        { type: 'image_url', image_url: { url: imageDataUrl } },
      ],
    }],
  };
  const res = await sarvamPost(SARVAM.proxyVision, SARVAM.visionUrl, JSON.stringify(body), { "content-type": "application/json" }, { timeoutMs: 90000 });
  if (!res.ok) throw await sarvamError(res);
  const data = await res.json();
  const choice = data.choices && data.choices[0];
  if (!choice || choice.finish_reason === 'length') throw new SarvamError('The form reader stopped early', 200, 'length');
  const raw = JSON.parse(choice.message.content);
  return normaliseReadForm(raw, lang);
}

// Check and tidy what the reader returned; keep only what the app can use.
function normaliseReadForm(raw, lang) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.fields)) throw new SarvamError('Unexpected form reader reply', 200, 'bad_json');
  const clamp = (n) => Math.min(1, Math.max(0, Number(n) || 0));
  const seen = new Set();
  const fields = [];
  for (const f of raw.fields) {
    if (!f || typeof f.label !== 'string' || !f.label.trim()) continue;
    let id = String(f.id || '').replace(/[^a-z0-9_]/gi, '_').toLowerCase() || 'box';
    while (seen.has(id)) id += '_2';
    seen.add(id);
    let type = FORM_TYPES.includes(f.type) ? f.type : 'text';
    // A "number" box that is a phone or mobile number is checked as one.
    if (type === 'number' && /mobile|phone|फ़ोन|फोन|मोबाइल|ఫోన్|మొబైల్/i.test(f.label)) type = 'phone';
    const box = f.box && typeof f.box === 'object' ? { x: clamp(f.box.x), y: clamp(f.box.y), w: clamp(f.box.w), h: clamp(f.box.h) } : null;
    const options = Array.isArray(f.options) ? f.options.map(String).filter(Boolean) : [];
    const optionsUser = Array.isArray(f.options_user) ? f.options_user.map(String) : [];
    fields.push({
      id,
      label: f.label.trim(),
      label_local: { [lang]: String(f.label_user || f.label).trim(), en: f.label.trim() },
      type,
      required: Boolean(f.required),
      confidence: 1,
      options,
      options_local: options.length ? { [lang]: options.map((o, k) => optionsUser[k] || o), en: options } : undefined,
      help_local: f.help_user ? { [lang]: String(f.help_user) } : undefined,
      box: box && box.w > 0 && box.h > 0 ? box : null,
    });
  }
  return {
    readable: Boolean(raw.readable) && fields.length > 0,
    title: String(raw.title || '').trim(),
    title_local: { [lang]: String(raw.title_user || raw.title || '').trim(), en: String(raw.title || '').trim() },
    form_language: SARVAM_LOCALES[raw.form_language] ? raw.form_language : 'en',
    fields,
  };
}

window.sarvamTransliterate = sarvamTransliterate;
window.sarvamReadForm = sarvamReadForm;
window.sarvamReadPaper = sarvamReadPaper;
window.sarvamAskPaper = sarvamAskPaper;
window.sarvamCheckMessage = sarvamCheckMessage;
window.normaliseReadForm = normaliseReadForm;
window.SARVAM_LOCALES = SARVAM_LOCALES;
window.sarvamTranslate = sarvamTranslate;
window.SARVAM = SARVAM;
window.sarvamProxy = sarvamProxy;
window.sarvamProxyCheck = sarvamProxyCheck;
window.sarvamProxyLost = sarvamProxyLost;
window.sarvamUsesProxy = sarvamUsesProxy;
window.sarvamTranscribe = sarvamTranscribe;
window.getSarvamKey = getSarvamKey;
window.setSarvamKey = setSarvamKey;
window.sarvamKeyRemembered = sarvamKeyRemembered;
window.sarvamReady = sarvamReady;
window.sarvamGender = sarvamGender;
window.sarvamSpeakerFor = sarvamSpeakerFor;
window.sarvamAudio = sarvamAudio;
