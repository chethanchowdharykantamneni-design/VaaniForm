// VaaniForm — paper forms: photo check, form reading (AI or mock), masking, overlay and PDF.
// No DOM state lives here; app.js owns the flow.

const PAPER = {
  model: 'claude-opus-5-5',
  apiUrl: 'https://api.anthropic.com/v1/messages',
  keyStorage: 'vaaniform.apiKey',   // sessionStorage only: gone when the tab closes
  blurThreshold: 40,                // variance of the Laplacian below this = blurry
};

// ---------- API key (kept for this tab only) ----------

function getApiKey() {
  try { return sessionStorage.getItem(PAPER.keyStorage) || ''; } catch (e) { return ''; }
}
function setApiKey(key) {
  try {
    if (key) sessionStorage.setItem(PAPER.keyStorage, key.trim());
    else sessionStorage.removeItem(PAPER.keyStorage);
  } catch (e) { /* storage blocked */ }
}

// ---------- Sensitive numbers ----------

const SENSITIVE_TYPES = new Set(['aadhaar', 'pan', 'account']);

function isSensitive(field) {
  if (SENSITIVE_TYPES.has(field.type)) return true;
  return /aadha?ar|आधार|ఆధార్|\bpan\b|पैन|పాన్|account|खाता|ఖాతా/i.test(field.label + ' ' + (field.label_local || ''));
}

// Keep only the last 4 characters: "123456789012" → "XXXX XXXX 9012".
function maskValue(value, type) {
  const v = String(value || '').replace(/\s+/g, '');
  if (v.length <= 4) return 'X'.repeat(v.length);
  const masked = 'X'.repeat(v.length - 4) + v.slice(-4);
  if (type === 'aadhaar' && v.length === 12) return masked.replace(/(.{4})(.{4})(.{4})/, '$1 $2 $3');
  return masked;
}

// ---------- Photo quality ----------

// Returns { sharpness, brightness, ok }. Sharpness is the variance of a Laplacian
// filter on a small grey copy of the image: low means blurry.
function checkPhotoQuality(source) {
  const w = 400;
  const h = Math.max(1, Math.round((source.height / source.width) * w));
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(source, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);
  const grey = new Float32Array(w * h);
  let sum = 0;
  for (let i = 0; i < w * h; i++) {
    const g = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
    grey[i] = g; sum += g;
  }
  let lapSum = 0; let lapSq = 0; let n = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const lap = grey[i - w] + grey[i + w] + grey[i - 1] + grey[i + 1] - 4 * grey[i];
      lapSum += lap; lapSq += lap * lap; n++;
    }
  }
  const mean = lapSum / n;
  const sharpness = lapSq / n - mean * mean;
  const brightness = sum / (w * h);
  return { sharpness, brightness, ok: sharpness >= PAPER.blurThreshold && brightness > 40 };
}

// ---------- Sample form (used by the mock reader and the "Sample form" button) ----------

// Boxes are fractions of the image: { x, y, w, h }.
const MOCK_FORM = {
  readable: true,
  title: 'Savings Bank Account Opening Form',
  title_local: {
    hi: 'बचत बैंक खाता खोलने का फ़ॉर्म',
    te: 'సేవింగ్స్ బ్యాంక్ ఖాతా తెరిచే ఫారం',
    en: 'Savings Bank Account Opening Form',
  },
  language: 'en',
  fields: [
    {
      id: 'full_name', label: 'Full name', type: 'text', required: true, confidence: 0.95,
      label_local: { hi: 'पूरा नाम', te: 'పూర్తి పేరు', en: 'full name' },
      box: { x: 0.30, y: 0.165, w: 0.62, h: 0.045 },
    },
    {
      id: 'relative_name', label: "Father's / Spouse's name", type: 'text', required: true, confidence: 0.45,
      label_local: { hi: 'पिता या पति/पत्नी का नाम', te: 'తండ్రి లేదా భర్త/భార్య పేరు', en: "father's or spouse's name" },
      box: { x: 0.30, y: 0.235, w: 0.62, h: 0.045 },
    },
    {
      id: 'dob', label: 'Date of birth', type: 'date', required: true, confidence: 0.92,
      label_local: { hi: 'जन्म तिथि', te: 'పుట్టిన తేదీ', en: 'date of birth' },
      box: { x: 0.30, y: 0.305, w: 0.30, h: 0.045 },
    },
    {
      id: 'gender', label: 'Gender', type: 'choice', required: true, confidence: 0.9,
      label_local: { hi: 'लिंग', te: 'లింగం', en: 'gender' },
      options: ['Male', 'Female', 'Other'],
      options_local: {
        hi: ['पुरुष', 'महिला', 'अन्य'], te: ['పురుషుడు', 'స్త్రీ', 'ఇతరులు'], en: ['Male', 'Female', 'Other'],
      },
      option_words: [
        ['male', 'man', 'पुरुष', 'आदमी', 'मर्द', 'पुरूष', 'పురుషుడు', 'మగ', 'మగవారు'],
        ['female', 'woman', 'lady', 'महिला', 'औरत', 'स्त्री', 'స్త్రీ', 'ఆడ', 'ఆడవారు', 'మహిళ'],
        ['other', 'अन्य', 'दूसरा', 'ఇతరులు', 'ఇతర'],
      ],
      box: { x: 0.70, y: 0.305, w: 0.22, h: 0.045 },
    },
    {
      id: 'mobile', label: 'Mobile number', type: 'phone', required: true, confidence: 0.93,
      label_local: { hi: 'मोबाइल नंबर', te: 'మొబైల్ నంబర్', en: 'mobile number' },
      box: { x: 0.30, y: 0.375, w: 0.62, h: 0.045 },
    },
    {
      id: 'aadhaar', label: 'Aadhaar number', type: 'aadhaar', required: true, confidence: 0.9,
      label_local: { hi: 'आधार नंबर', te: 'ఆధార్ నంబర్', en: 'Aadhaar number' },
      help_local: {
        hi: 'आधार आपका 12 अंकों का पहचान नंबर है, जो आधार कार्ड पर छपा होता है।',
        te: 'ఆధార్ అంటే మీ ఆధార్ కార్డు మీద ఉండే 12 అంకెల గుర్తింపు నంబర్.',
        en: 'Aadhaar is your 12-digit identity number, printed on your Aadhaar card.',
      },
      box: { x: 0.30, y: 0.445, w: 0.62, h: 0.045 },
    },
    {
      id: 'pan', label: 'PAN', type: 'pan', required: false, confidence: 0.88,
      label_local: { hi: 'पैन नंबर', te: 'పాన్ నంబర్', en: 'PAN' },
      help_local: {
        hi: 'पैन आयकर विभाग का 10 अक्षरों वाला नंबर है, जो पैन कार्ड पर छपा होता है।',
        te: 'పాన్ అంటే ఆదాయపు పన్ను శాఖ ఇచ్చే 10 అక్షరాల నంబర్, పాన్ కార్డు మీద ఉంటుంది.',
        en: 'PAN is the 10-character tax number printed on your PAN card.',
      },
      box: { x: 0.30, y: 0.515, w: 0.40, h: 0.045 },
    },
    {
      id: 'address', label: 'Address', type: 'text', required: true, confidence: 0.9,
      label_local: { hi: 'पता', te: 'చిరునామా', en: 'address' },
      box: { x: 0.30, y: 0.585, w: 0.62, h: 0.08 },
    },
    {
      id: 'nominee', label: 'Nominee name', type: 'text', required: false, confidence: 0.9,
      label_local: { hi: 'नॉमिनी का नाम', te: 'నామినీ పేరు', en: 'nominee name' },
      help_local: {
        hi: 'नॉमिनी वह व्यक्ति है जिसे आपके बाद इस खाते का पैसा मिलेगा।',
        te: 'నామినీ అంటే మీ తర్వాత ఈ ఖాతాలోని డబ్బు అందుకునే వ్యక్తి.',
        en: 'A nominee is the person who gets the money in this account after you.',
      },
      box: { x: 0.30, y: 0.69, w: 0.62, h: 0.045 },
    },
    {
      id: 'signature', label: 'Signature', type: 'signature', required: true, confidence: 0.95,
      label_local: { hi: 'हस्ताक्षर', te: 'సంతకం', en: 'signature' },
      box: { x: 0.08, y: 0.80, w: 0.45, h: 0.10 },
    },
    {
      id: 'photo', label: 'Photograph', type: 'photo', required: true, confidence: 0.95,
      label_local: { hi: 'फ़ोटो', te: 'ఫోటో', en: 'photograph' },
      box: { x: 0.66, y: 0.78, w: 0.26, h: 0.14 },
    },
  ],
};

// Draw the sample form as an image, with boxes where MOCK_FORM says they are.
function drawSampleForm() {
  const W = 1000; const H = 1400;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fbfaf5'; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = '#222'; ctx.lineWidth = 3; ctx.strokeRect(20, 20, W - 40, H - 40);
  ctx.fillStyle = '#111';
  ctx.font = 'bold 40px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('DEMO BANK OF INDIA (fictional)', W / 2, 90);
  ctx.font = 'bold 32px sans-serif';
  ctx.fillText('Savings Bank Account Opening Form', W / 2, 145);
  ctx.textAlign = 'left';
  ctx.lineWidth = 2;
  for (const f of MOCK_FORM.fields) {
    const b = f.box;
    const x = b.x * W; const y = b.y * H; const w = b.w * W; const h = b.h * H;
    ctx.strokeRect(x, y, w, h);
    ctx.font = '20px sans-serif';
    ctx.fillStyle = '#111';
    if (f.type === 'signature' || f.type === 'photo') {
      ctx.fillText(f.label, x + 10, y + h + 30);
    } else {
      const labelX = f.id === 'gender' ? 0.62 * W : 60;
      ctx.fillText(f.label + (f.required ? ' *' : ''), labelX, y + h / 2 + 8);
    }
    if (f.id === 'gender') {
      ctx.font = '18px sans-serif';
      ctx.fillText('M / F / O', x + 8, y + h + 22);
    }
  }
  ctx.font = '20px sans-serif';
  ctx.fillText('* required. Fill in CAPITAL letters. Do not write outside the boxes.', 60, H - 60);
  return c;
}

// The mock reader, in the user's language.
function mockReadForm() {
  return JSON.parse(JSON.stringify(MOCK_FORM));
}

// ---------- AI reader ----------

const FORM_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['readable', 'title', 'title_local', 'language', 'fields'],
  properties: {
    readable: { type: 'boolean' },
    title: { type: 'string' },
    title_local: { type: 'string' },
    language: { type: 'string' },
    fields: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'label', 'label_local', 'type', 'required', 'options', 'options_local', 'help_local', 'confidence', 'box'],
        properties: {
          id: { type: 'string' },
          label: { type: 'string' },
          label_local: { type: 'string' },
          type: { type: 'string', enum: ['text', 'number', 'phone', 'date', 'choice', 'checkbox', 'aadhaar', 'pan', 'account', 'signature', 'photo'] },
          required: { type: 'boolean' },
          options: { type: 'array', items: { type: 'string' } },
          options_local: { type: 'array', items: { type: 'string' } },
          help_local: { type: 'string' },
          confidence: { type: 'number' },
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

function readerPrompt(langName) {
  return [
    'This is a photo of a paper form from India. List the boxes a person must fill in, top to bottom.',
    'For each box give: a short id; the printed label; label_local, the label in ' + langName + ' in simple everyday words;',
    'type; required (true if marked with * or "required"); options and options_local for choice boxes (else empty arrays);',
    'help_local: ONE simple sentence in ' + langName + ' explaining the box only if it uses a hard term such as nominee, IFSC, PAN or KYC, else an empty string;',
    'confidence from 0 to 1 that you read the label correctly; box as fractions (0 to 1) of the image width and height for the writing area.',
    'Use type aadhaar, pan or account for those numbers, signature and photo for signature and photograph boxes.',
    'title is the form name; title_local is that name in ' + langName + '.',
    'Never copy any handwriting or values already written on the form. Return labels only.',
    'Set readable to false, with an empty fields list, if the photo is too blurry, too dark or cut off to read.',
  ].join(' ');
}

// Resize and encode the photo as JPEG base64 (no "data:" prefix).
function photoToJpegBase64(source, maxSide = 1600, quality = 0.85) {
  const scale = Math.min(1, maxSide / Math.max(source.width, source.height));
  const c = document.createElement('canvas');
  c.width = Math.round(source.width * scale);
  c.height = Math.round(source.height * scale);
  c.getContext('2d').drawImage(source, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', quality).split(',')[1];
}

// Ask Claude to read the form. Plain fetch: this app has no build step for the SDK.
// Returns the parsed form JSON, or throws.
async function aiReadForm(source, lang, apiKey) {
  const langName = { hi: 'Hindi', te: 'Telugu', en: 'simple English' }[lang] || 'simple English';
  const body = {
    model: PAPER.model,
    max_tokens: 16000,
    fallbacks: 'default',
    output_config: { format: { type: 'json_schema', schema: FORM_SCHEMA } },
    messages: [{
      role: 'user',
      content: [
        { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: photoToJpegBase64(source) } },
        { type: 'text', text: readerPrompt(langName) },
      ],
    }],
  };
  const res = await fetch(PAPER.apiUrl, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2026-10-21',
      'anthropic-beta': 'server-side-fallback-2026-07-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error('Form reader error ' + res.status);
  const msg = await res.json();
  if (msg.stop_reason === 'refusal') throw new Error('The form reader declined this photo');
  const text = (msg.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('');
  const form = JSON.parse(text);
  // Local labels come back as plain strings: wrap them to match the mock's shape.
  return normaliseAiForm(form, lang);
}

function normaliseAiForm(form, lang) {
  const wrap = (s, fallback) => ({ [lang]: s || fallback, en: fallback || s });
  return {
    readable: Boolean(form.readable),
    title: form.title,
    title_local: wrap(form.title_local, form.title),
    language: form.language,
    fields: (form.fields || []).map((f, i) => ({
      id: f.id || 'field_' + i,
      label: f.label,
      label_local: wrap(f.label_local, f.label),
      type: f.type,
      required: Boolean(f.required),
      confidence: typeof f.confidence === 'number' ? f.confidence : 1,
      options: f.options || [],
      options_local: f.options && f.options.length ? wrap(f.options_local && f.options_local.length ? f.options_local : f.options, f.options) : undefined,
      option_words: (f.options || []).map((o, k) => [o, (f.options_local || [])[k]].filter(Boolean)),
      help_local: f.help_local ? wrap(f.help_local, f.help_local) : undefined,
      box: f.box,
    })),
  };
}

// ---------- Overlay and PDF ----------

// Draw the photo with the answers written in their boxes (full values: this is the
// copy the person prints and submits). Adds a footer line under the form.
function composeFilledForm(source, fields, answers, footer) {
  const scale = Math.min(1, 1600 / source.width);
  const W = Math.round(source.width * scale);
  const H = Math.round(source.height * scale);
  const footerH = 80;
  const c = document.createElement('canvas');
  c.width = W; c.height = H + footerH;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(source, 0, 0, W, H);
  ctx.fillStyle = '#0b2f8a';
  ctx.textBaseline = 'middle';
  for (const f of fields) {
    const v = answers[f.id];
    if (!v || !f.box) continue;
    const x = f.box.x * W + 8;
    const y = f.box.y * H + (f.box.h * H) / 2;
    const maxW = f.box.w * W - 16;
    let size = Math.max(12, Math.round(f.box.h * H * 0.6));
    ctx.font = 'bold ' + size + 'px sans-serif';
    while (size > 10 && ctx.measureText(v).width > maxW) { size--; ctx.font = 'bold ' + size + 'px sans-serif'; }
    ctx.fillText(v, x, y, maxW);
  }
  ctx.fillStyle = '#000';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText(footer, 20, H + footerH / 2, W - 40);
  return c;
}

// A one-page PDF holding a single JPEG image, written by hand (no library).
function canvasToPdfBlob(canvas) {
  const jpeg = atob(canvas.toDataURL('image/jpeg', 0.9).split(',')[1]);
  const img = new Uint8Array(jpeg.length);
  for (let i = 0; i < jpeg.length; i++) img[i] = jpeg.charCodeAt(i);

  // A4 portrait in points; fit the image inside 20pt margins.
  const pageW = 595; const pageH = 842; const m = 20;
  const s = Math.min((pageW - 2 * m) / canvas.width, (pageH - 2 * m) / canvas.height);
  const dw = canvas.width * s; const dh = canvas.height * s;
  const dx = (pageW - dw) / 2; const dy = pageH - m - dh;
  const content = 'q ' + dw.toFixed(2) + ' 0 0 ' + dh.toFixed(2) + ' ' + dx.toFixed(2) + ' ' + dy.toFixed(2) + ' cm /Im0 Do Q';

  const enc = new TextEncoder();
  const parts = [];
  const offsets = [];
  let length = 0;
  const push = (chunk) => {
    const bytes = typeof chunk === 'string' ? enc.encode(chunk) : chunk;
    parts.push(bytes);
    length += bytes.length;
  };
  const obj = (n, head, stream) => {
    offsets[n] = length;
    push(n + ' 0 obj\n' + head + '\n');
    if (stream) { push('stream\n'); push(stream); push('\nendstream\n'); }
    push('endobj\n');
  };

  push('%PDF-1.4\n');
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  obj(3, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + pageW + ' ' + pageH + '] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>');
  obj(4, '<< /Type /XObject /Subtype /Image /Width ' + canvas.width + ' /Height ' + canvas.height +
    ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + img.length + ' >>', img);
  obj(5, '<< /Length ' + enc.encode(content).length + ' >>', content);

  const xref = length;
  let table = 'xref\n0 6\n0000000000 65535 f \n';
  for (let n = 1; n <= 5; n++) table += String(offsets[n]).padStart(10, '0') + ' 00000 n \n';
  push(table);
  push('trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
  return new Blob(parts, { type: 'application/pdf' });
}
