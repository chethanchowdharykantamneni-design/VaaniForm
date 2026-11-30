// VaaniForm — fill a paper form by speaking, in any of the 11 languages.
//
// 1. Choose the language you will speak.        (form-lang)
// 2. Take or upload a photo, or try the sample.  (form-upload)
// 3. Check the photo, agree to send it, Sarvam's vision model (gemma4) lists the boxes,
//    and you confirm the form.                   (form-check)
// 4. One question at a time, in your language. Your answer is written in the form's
//    language: names and addresses transliterated, other answers translated, numbers and
//    dates checked. You confirm each one.         (form-fill)
// 5. The answers on the photo; PDF, print; the photo is deleted. (form-done)
//
// Aadhaar, PAN and account numbers are heard by the device itself (never sent to Sarvam),
// need no translation, and are masked on screen.

(function () {
  const A = window.App;
  const $ = A.$;
  const st = A.state;
  // The form's own words follow the language chosen for answering, whatever the app
  // language is: Hindi, Telugu and English from i18n.js; the other languages translated
  // once by Sarvam (one call) and kept in this browser.
  const formWords = {};
  const wordsFor = (lang) => formWords[lang] || (formWords[lang] = storeGet('formWords.' + lang, null) || {});
  const t = (k) => {
    const L = F && F.lang;
    if (!L) return A.t(k);
    if (UI_LANGS.includes(L)) return t0(k, L);
    return wordsFor(L)[k] || t0(k, 'en');
  };
  const fmt = (k, v = {}) => t(k).replace(/\{(\w+)\}/g, (_, x) => (v[x] == null ? '' : v[x]));
  const vm = A.voiceManager;

  const fresh = () => ({
    lang: null,
    source: null,          // the photo (Image) or the sample (canvas)
    previewSrc: null,
    photoUrl: null,
    isSample: false,
    form: null,
    order: [],             // the boxes to ask about (not signature or photo)
    i: 0,
    answers: {},           // id → { value (on the form), shown (on screen) }
    said: {},              // id → what the person said (masked if sensitive)
    skipped: new Set(),
    stage: 'ask',          // ask | confirm
    pending: null,
    feedback: '',
    feedbackVars: {},
    checkAsk: null,        // { message, buttons: [{ key, primary, onClick }] }
    reading: false,
    listening: false,
    converting: false,
    typing: false,
    run: 0,
    pdfUrl: null,
    forMe: null,           // true: for yourself (saved details used and offered); false: someone else
    prefill: {},           // id → { value, shown } from saved details
    declined: new Set(),   // saved values the person changed
    fromSaved: false,
    saveOffer: null,       // [{ kind, item }] to remember after the form
    saveDone: false,
    unsure: '',            // "Did you say …?" text
    noCount: {},           // id → how many times "no" was said (spelling is offered after 2)
    spellText: '',         // letters spelled so far
    explain: null,         // { loading } | { text } | { error }
  });
  let F = fresh();

  const isBlankType = (f) => f.type === 'signature' || f.type === 'photo';
  const local = (obj, lang) => (obj && typeof obj === 'object' ? (obj[lang] != null ? obj[lang] : obj.en) : obj) || '';
  const current = () => F.order[F.i];
  const labelFor = (f) => local(f.label_local, F.lang) || f.label;
  const isLatin = (s) => /^[\x00-\x7F\s]*$/.test(s);
  const titleCase = (s) => String(s).toLowerCase().replace(/(^|[\s.,-])([a-z])/g, (m, sp, c) => sp + c.toUpperCase());
  const groupDigits = (d) => (d.length === 10 ? d.slice(0, 5) + ' ' + d.slice(5) : d.length === 12 ? d.replace(/(\d{4})(\d{4})(\d{4})/, '$1 $2 $3') : d);


  // ---------- 1. Language ----------

  function start() {
    F = fresh();
    F.lang = st.a || 'hi';
    F.voiceBefore = A.voicePrefs.on;
    A.voicePrefs.on = formVoiceOn();
    A.show('form-lang');
  }

  // From "Read a paper": the paper is a form. Its photo was already sent with your agreement,
  // so it is read straight away, in the app's language.
  function startWithPhoto(photo) {
    F = fresh();
    F.lang = st.ui;
    F.voiceBefore = A.voicePrefs.on;
    A.voicePrefs.on = formVoiceOn();
    F.source = photo.source;
    F.previewSrc = photo.previewSrc;
    F.photoUrl = photo.photoUrl || null;
    F.isSample = false;
    F.sampleLang = 'en';
    $('form-preview').textContent = '';
    prepareWords(F.lang);
    A.show('form-check');
    readForm();
  }

  // Questions and "Is this right?" are read aloud while filling a form, unless turned off
  // (with the Voice button on a form screen). The translator keeps its own setting.
  function formVoiceOn() {
    const p = new URLSearchParams(location.search).get('voice');
    if (p === 'off') return false;
    if (p === 'on') return true;
    return storeGet('formVoice', true);
  }

  // Words for the languages the app does not carry (Tamil, Kannada, …): ask Sarvam once.
  const DYNAMIC_KEYS = ['sendPhotoAsk', 'sendYes', 'sendNo', 'blurTip', 'retake', 'useAnyway', 'readFailed', 'readingForm',
    'boxesFound', 'required', 'leaveBlank', 'keptOnPhone', 'questionOf', 'isThisRight', 'sayAnswer', 'tapToFinish',
    'understanding', 'writingOnForm', 'notUnderstood', 'sayAgain', 'didYouSay', 'helpLoading', 'helpUnavailable',
    'spellIntro', 'spellNotUnderstood', 'lengthWrong', 'noDigits', 'mobileInvalid', 'aadhaarInvalid', 'panInvalid',
    'dateInvalid', 'convertFailed', 'convertSlow', 'helperStopped', 'typeHere', 'forWhom', 'forMe', 'forOther',
    'fillingSaved', 'blank', 'openingPdf', 'micDenied', 'micUnavailable', 'micInsecure', 'micTryAgain', 'needSarvam',
    'helperStopped', 'helperBack', 'pdfFirstPageOnly', 'pdfFailed', 'sttFailed', 'sttBadKey', 'sarvamNoCredits', 'sarvamFailed', 'fileOriginTip'];
  const FORM_SCREENS = '#s-form-upload [data-t], #s-form-check [data-t], #s-form-fill [data-t], #s-form-done [data-t], #form-dock [data-t]';
  async function prepareWords(lang) {
    if (UI_LANGS.includes(lang) || !sarvamReady()) return;
    const have = wordsFor(lang);
    const keys = new Set(DYNAMIC_KEYS);
    document.querySelectorAll(FORM_SCREENS).forEach((el) => keys.add(el.dataset.t));
    const missing = {};
    for (const k of keys) if (!have[k] && I18N[k]) missing[k] = t0(k, 'en');
    if (!Object.keys(missing).length) return;
    try {
      const words = await sarvamTranslateUi(missing, lang);
      Object.assign(have, words);
      storeSet('formWords.' + lang, have);
      A.render();
    } catch (e) { console.warn('form words', e); }
  }

  // The fixed words on the form screens, in the answering language.
  function renderWords() {
    if (!F.lang) return;
    const lang = A.scriptLang(F.lang);
    document.querySelectorAll(FORM_SCREENS).forEach((el) => {
      if (!I18N[el.dataset.t]) return;
      el.textContent = t(el.dataset.t);
      el.lang = lang;
    });
  }

  function renderLang() {
    const grid = $('form-lang-grid');
    grid.textContent = '';
    for (const l of LANGUAGES) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'lang-option';
      b.setAttribute('role', 'radio');
      b.dataset.lang = l.code;
      b.setAttribute('aria-checked', String(F.lang === l.code));
      b.innerHTML = '<span class="ln"></span><span class="le"></span>';
      b.querySelector('.ln').textContent = l.native;
      b.querySelector('.ln').lang = A.scriptLang(l.code);
      b.querySelector('.le').textContent = l.english;
      b.addEventListener('click', () => { F.lang = l.code; renderLang(); });
      grid.append(b);
    }
  }

  // ---------- 2–3. Photo, reading, confirming the form ----------

  function deletePhoto() {
    if (F.source && F.source.tagName === 'IMG') F.source.src = '';
    F.source = null;
    F.previewSrc = null;
    if (F.photoUrl) { URL.revokeObjectURL(F.photoUrl); F.photoUrl = null; }
    if (F.pdfUrl) { URL.revokeObjectURL(F.pdfUrl); F.pdfUrl = null; }
    $('file-camera').value = '';
    $('file-upload').value = '';
    $('form-preview').textContent = '';
    $('overlay-wrap').textContent = '';
  }

  // PDF: draw page 1 as an image with pdf.js (loaded only when a PDF is chosen).
  const PDFJS = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/';
  async function pdfFirstPage(file) {
    if (window.fakePdf) return { canvas: drawSampleForm(), pages: window.fakePdf.pages || 1 };   // tests
    const lib = await import(PDFJS + 'pdf.min.mjs');
    lib.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.mjs';
    const doc = await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
    const page = await doc.getPage(1);
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: Math.min(3, 1600 / Math.max(base.width, base.height)) });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport }).promise;
    const pages = doc.numPages;
    doc.destroy();
    return { canvas, pages };
  }

  async function loadPdf(file) {
    deletePhoto();
    F.checkAsk = null;
    F.form = null;
    F.reading = true;
    F.readingKey = 'openingPdf';
    A.show('form-check');
    let out;
    try { out = await pdfFirstPage(file); } catch (e) { console.warn(e); F.reading = false; F.readingKey = null; A.showNotice('pdfFailed'); retake(); return; }
    F.reading = false;
    F.readingKey = null;
    F.source = out.canvas;
    F.previewSrc = out.canvas.toDataURL('image/jpeg', 0.8);
    F.isSample = false;
    F.sampleLang = 'en';
    if (out.pages > 1) A.showNotice('pdfFirstPageOnly');
    $('form-preview').textContent = '';
    askToSend();
  }

  async function loadFile(file) {
    if (!file) return;
    if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name || '')) { loadPdf(file); return; }
    deletePhoto();
    F.photoUrl = URL.createObjectURL(file);
    const img = new Image();
    img.src = F.photoUrl;
    try { await img.decode(); } catch (e) { A.showNotice('readFailed'); return; }
    F.source = img;
    F.previewSrc = F.photoUrl;
    F.isSample = false;
    F.sampleLang = 'en';
    F.form = null;
    A.show('form-check');
    const q = checkPhotoQuality(img);
    if (!q.ok) {
      setAsk('blurTip', [
        { key: 'retake', onClick: retake },
        { key: 'useAnyway', primary: true, onClick: askToSend },
      ]);
    } else {
      askToSend();
    }
  }

  function askToSend() {
    setAsk('sendPhotoAsk', [
      { key: 'sendNo', onClick: retake },
      { key: 'sendYes', primary: true, onClick: readForm },
    ]);
  }

  function retake() {
    deletePhoto();
    F.form = null;
    F.checkAsk = null;
    A.show('form-upload');
  }

  function setAsk(message, buttons) {
    F.checkAsk = { message, buttons };
    F.reading = false;
    A.render();
  }

  async function useSample(formLang = 'en') {
    deletePhoto();
    F.sampleLang = ['en', 'hi', 'te'].includes(formLang) ? formLang : 'en';
    const c = drawSampleForm(F.sampleLang);
    F.source = c;
    F.previewSrc = c.toDataURL('image/jpeg', 0.7);
    F.isSample = true;
    F.form = null;
    A.show('form-check');
    readForm();
  }

  // The sample form, with its labels in the speaker's language.
  async function sampleForm(lang) {
    const formLang = F.sampleLang || 'en';
    const form = mockReadForm(formLang);
    form.form_language = formLang;
    for (const f of form.fields) {
      if (f.type === 'text' && /name/.test(f.id)) f.type = 'name';
      if (f.type === 'text' && /address/.test(f.id)) f.type = 'address';
    }
    // The sample has Hindi, Telugu and English labels; for other languages, translate them.
    if (!form.title_local[lang] && sarvamReady()) {
      const tr = (s) => sarvamTranslate(s, 'en', lang, 'formal').catch(() => s);
      const jobs = [tr(form.title).then((v) => { form.title_local[lang] = v; })];
      for (const f of form.fields) {
        jobs.push(tr(local(f.label_local, 'en') || f.label).then((v) => { f.label_local[lang] = v; }));
        if (f.help_local) jobs.push(tr(f.help_local.en).then((v) => { f.help_local[lang] = v; }));
        if (f.options_local) jobs.push(Promise.all(f.options.map(tr)).then((v) => { f.options_local[lang] = v; }));
      }
      await Promise.all(jobs);
    }
    return form;
  }

  async function readForm() {
    const run = ++F.run;
    F.checkAsk = null;
    F.reading = true;
    A.render();
    let form = null;
    try {
      if (F.isSample) {
        form = await sampleForm(F.lang);
      } else {
        if (!sarvamReady()) { A.showNotice('needSarvam'); setAsk('readFailed', [{ key: 'retake', primary: true, onClick: retake }]); return; }
        const dataUrl = 'data:image/jpeg;base64,' + photoToJpegBase64(F.source, 1600, 0.85);
        form = await sarvamReadForm(dataUrl, F.lang);
        if (!form) form = await sampleForm(F.lang);   // tests: the fake reader returns the sample
      }
    } catch (err) {
      console.warn(err);
      if (run !== F.run) return;
      if (err && (err.status === 401 || err.status === 403)) A.showNotice('sttBadKey');
      else if (err && err.status === 402) A.showNotice('sarvamNoCredits');
      setAsk('readFailed', [{ key: 'retake', primary: true, onClick: retake }]);
      return;
    }
    if (run !== F.run) return;
    F.reading = false;
    if (!form || !form.readable || !form.fields.length) {
      setAsk('blurTip', [{ key: 'retake', primary: true, onClick: retake }]);
      return;
    }
    F.form = form;
    F.order = form.fields.filter((f) => !isBlankType(f));
    A.render();
  }

  function renderCheck() {
    const box = $('form-preview');
    if (F.previewSrc && !box.querySelector('img')) {
      const img = document.createElement('img');
      img.src = F.previewSrc;
      img.alt = '';
      box.textContent = '';
      box.append(img);
    }
    const ask = F.checkAsk;
    $('check-ask').hidden = !ask;
    if (ask) {
      $('check-message').textContent = t(ask.message);
      $('check-message').classList.toggle('error', ask.message === 'blurTip' || ask.message === 'readFailed');
      const buttons = $('check-buttons');
      buttons.textContent = '';
      for (const b of ask.buttons) {
        const el = document.createElement('button');
        el.type = 'button';
        el.className = 'btn ' + (b.primary ? 'btn-primary' : 'btn-ghost');
        el.dataset.key = b.key;
        el.textContent = t(b.key);
        el.addEventListener('click', b.onClick);
        buttons.append(el);
      }
    }
    $('check-reading').hidden = !F.reading;
    $('check-reading-text').textContent = t(F.readingKey || 'readingForm');
    const form = F.form;
    $('check-detected').hidden = !form || Boolean(F.checkAsk) || F.reading;
    if (!form) return;
    $('detected-title').textContent = local(form.title_local, F.lang) || form.title;
    $('detected-title').lang = A.scriptLang(F.lang);
    $('detected-count').textContent = fmt('boxesFound', { n: form.fields.length });
    const list = $('detected-fields');
    list.textContent = '';
    for (const f of form.fields) {
      const li = document.createElement('li');
      li.className = 'field-card';
      const name = document.createElement('span');
      name.className = 'fc-name';
      name.lang = A.scriptLang(F.lang);
      name.textContent = labelFor(f);
      const meta = document.createElement('span');
      meta.className = 'fc-meta';
      meta.textContent = isBlankType(f) ? t('leaveBlank') : isSensitive(f) ? t('keptOnPhone') : f.required ? t('required') : '';
      li.append(name, meta);
      list.append(li);
    }
  }

  // ---------- 4. One question at a time ----------

  function savedFits() {
    const D = window.Details;
    if (!D || !D.hasAny() || !F.form) return false;
    const saved = D.items();
    return F.order.some((f) => { const k = D.matchKind(f); return k && saved[k]; });
  }

  function beforeFilling() {
    if (!savedFits()) { F.forMe = null; startFilling(); return; }
    setAsk('forWhom', [
      { key: 'forOther', onClick: () => { F.forMe = false; F.prefill = {}; startFilling(); } },
      { key: 'forMe', primary: true, onClick: useSaved },
    ]);
  }

  async function useSaved() {
    const run = ++F.run;
    F.forMe = true;
    F.checkAsk = null;
    F.reading = true;
    F.readingKey = 'fillingSaved';
    A.render();
    const pre = {};
    await Promise.all(F.order.map(async (f) => {
      const v = await window.Details.valueFor(f, F.lang).catch(() => null);
      if (v && v.value) pre[f.id] = v;
    }));
    if (run !== F.run) return;
    F.reading = false;
    F.readingKey = null;
    F.prefill = pre;
    startFilling();
  }

  function startFilling() {
    F.checkAsk = null;
    F.declined = new Set();
    F.saveOffer = null;
    F.saveDone = false;
    F.i = 0;
    F.answers = {};
    F.said = {};
    F.skipped = new Set();
    F.reviewing = false;
    saveDraft();
    A.show('form-fill');
    askCurrent();
  }

  const CONVERT_LIMIT_MS = Number(new URLSearchParams(location.search).get('convertms')) || 25000;

  function askCurrent(feedback = '', vars = {}) {
    F.run++;
    F.converting = false;
    F.stage = 'ask';
    F.pending = null;
    F.feedback = feedback;
    F.feedbackVars = vars;
    F.typing = false;
    vm.stopListening();
    A.render();
    const f = current();
    if (!f) return;
    const pre = F.prefill[f.id];
    F.explain = null;
    F.unsure = '';
    F.fromSaved = Boolean(pre && !F.answers[f.id] && !F.declined.has(f.id) && !feedback);
    if (F.fromSaved) {
      F.pending = pre;
      F.stage = 'confirm';
      A.render();
      // "Yes" or "no" can be said straight away.
      speakThen(labelFor(f) + ': ' + (isSensitive(f) ? '' : pre.shown) + '. ' + t('isThisRight'), listen);
      return;
    }
    const say = [feedback ? fmt(feedback, vars) : '', labelFor(f)].filter(Boolean).join('. ');
    // Ask, then listen (one try; tap the mic to try again).
    speakThen(say, listen);
  }

  // With the voice on, finish speaking before listening; with it off, listen at once.
  function speakThen(text, after) {
    const run = F.run;
    if (!A.voicePrefs.on || !text) { after(); return; }
    Promise.resolve(vm.speak([{ say: text, lang: F.lang }])).catch(() => {}).then(() => { if (run === F.run) after(); });
  }

  async function listen() {
    const f = current();
    if (!f || !st.micAvailable) { A.render(); return; }
    if (F.converting) return;   // an answer is being written: wait for it
    const run = ++F.run;
    vm.stopSpeaking();
    F.listening = true;
    renderDock();
    const res = await vm.listen({ lang: F.lang === 'en' && !isSensitive(f) ? 'auto' : F.lang, free: true, private: isSensitive(f) });
    if (run !== F.run) return;
    F.listening = false;
    if (res.status === 'ok' && res.text.trim()) { heard(res.text.trim(), res); return; }
    if (res.status === 'blocked' || res.status === 'unavailable') { st.micAvailable = false; F.typing = true; }
    else if (res.status === 'error' && res.reason === 'sayAgain') F.feedback = 'sayAgain';
    else if (res.status === 'nothing' || res.status === 'error' || res.status === 'ok') F.feedback = 'notUnderstood';
    A.render();
  }

  // What was said: a command, a yes / no, or an answer.
  function heard(text, res = {}) {
    const f = current();
    if (!f) return;
    const cmd = SpeechWords.command(text);
    if (cmd) { runCommand(cmd); return; }
    if (F.stage === 'confirm') {
      const yn = SpeechWords.yesNo(text);
      if (yn === 'yes') { accept(); return; }
      if (yn === 'no') { changeIt(); return; }
      // "Two": the second way of writing a word, from the numbered list.
      const n = F.pending && F.pending.choices ? Number(parseSpokenNumber(text).digits || 0) : 0;
      if (n >= 1 && n <= wordOptions(F.pending).length) {
        chooseWord(n);
        speakThen(F.pending.shown + '. ' + t('isThisRight'), listen);
        return;
      }
    }
    if (F.stage === 'unsure') {
      const yn = SpeechWords.yesNo(text);
      if (yn === 'yes') { onAnswer(F.unsure); return; }
      if (yn === 'no') { changeIt(); return; }
      F.stage = 'ask';
    }
    // Unclear speech: check before using it (never for private numbers, which are not shown).
    if (res.confidence != null && res.confidence < 0.6 && !isSensitive(f)) {
      F.run++;
      F.stage = 'unsure';
      F.unsure = text;
      F.feedback = '';
      A.render();
      speakThen(fmt('didYouSay', { v: text }), listen);
      return;
    }
    onAnswer(text);
  }

  function runCommand(cmd) {
    F.run++;
    vm.stopListening();
    F.listening = false;
    if (cmd === 'repeat') askCurrent();
    else if (cmd === 'back') back();
    else if (cmd === 'skip') skip();
    else if (cmd === 'change') changeIt();
    else if (cmd === 'help') showHelp();
  }

  // "No" / "change it": ask this box again; after two, offer spelling for names and text.
  function changeIt() {
    const f = current();
    if (!f) return;
    if (F.fromSaved) F.declined.add(f.id);
    F.noCount[f.id] = (F.noCount[f.id] || 0) + 1;
    askCurrent();
  }

  const canSpell = (f) => f && ['name', 'address', 'text'].includes(f.type) && (F.noCount[f.id] || 0) >= 2;

  // ---------- Help: what is this box? ----------

  async function showHelp() {
    const f = current();
    if (!f) return;
    const run = ++F.run;
    vm.stopListening();
    F.listening = false;
    F.explain = { loading: true };
    A.render();
    let text = '';
    try {
      if (!sarvamReady()) throw new Error('no sarvam');
      text = await sarvamExplain(f.label, (F.form && F.form.title) || '', F.lang);
    } catch (e) {
      text = '';
    }
    if (run !== F.run) return;
    F.explain = text ? { text } : { error: true };
    A.render();
    speakThen(text || t('helpUnavailable'), listen);
  }

  // ---------- Spelling, one letter or digit at a time ----------

  function startSpell() {
    F.run++;
    vm.stopListening();
    F.stage = 'spell';
    F.spellText = '';
    F.feedback = '';
    A.render();
    speakThen(t('spellIntro'), listenSpell);
  }

  async function listenSpell() {
    if (F.stage !== 'spell' || !st.micAvailable) return;
    const run = ++F.run;
    F.listening = true;
    renderDock();
    const res = await vm.listen({ lang: 'en', free: true });
    if (run !== F.run) return;
    F.listening = false;
    if (res.status !== 'ok' || !res.text.trim()) { F.feedback = 'spellNotUnderstood'; A.render(); return; }
    const text = res.text.trim();
    const cmd = SpeechWords.command(text, ['done', 'undo', 'back']);
    if (cmd === 'done') { finishSpell(); return; }
    if (cmd === 'back') { F.stage = 'ask'; askCurrent(); return; }
    if (cmd === 'undo') { F.spellText = F.spellText.slice(0, -1); F.feedback = ''; }
    else {
      const letters = SpeechWords.spelled(text);
      if (letters) { F.spellText += letters; F.feedback = ''; } else F.feedback = 'spellNotUnderstood';
      if (letters && A.voicePrefs.on) { await Promise.resolve(vm.speak([{ say: letters.split('').join(' '), lang: 'en' }])).catch(() => {}); if (run !== F.run) return; }
    }
    A.render();
    listenSpell();
  }

  function finishSpell() {
    const text = F.spellText.trim();
    if (!text) return;
    F.run++;
    vm.stopListening();
    F.stage = 'ask';
    onAnswer(text);
  }

  async function onAnswer(text) {
    const f = current();
    if (!f) return;
    F.unsure = '';
    F.explain = null;
    const run = ++F.run;
    vm.stopListening();
    F.typing = false;
    F.fromSaved = false;   // a new answer replaces the saved one
    F.said[f.id] = isSensitive(f) ? maskValue(parseLettersAndDigits(text) || text, f.type) : text;
    // Choices: pick the option straight away.
    if (f.type === 'choice') {
      const k = await matchChoice(f, text);
      if (run !== F.run) return;
      if (k < 0) { askCurrent('notUnderstood'); return; }
      F.answers[f.id] = { value: f.options[k], shown: optionLabels(f)[k] || f.options[k] };
      F.skipped.delete(f.id);
      next();
      return;
    }
    F.converting = true;
    F.feedback = '';
    A.render();
    let result;
    let timer = null;
    const tooSlow = new Promise((resolve) => { timer = setTimeout(() => resolve({ error: 'convertSlow' }), CONVERT_LIMIT_MS); });
    try {
      result = await Promise.race([convert(f, text), tooSlow]);
    } catch (e) {
      result = { error: e && e.code === 'proxy_down' ? 'helperStopped' : 'convertFailed' };
    } finally {
      clearTimeout(timer);
    }
    // Always clear "writing…", even when something else has moved on meanwhile.
    F.converting = false;
    if (run !== F.run) { A.render(); return; }
    if (result.error) { askCurrent(result.error, result.vars || {}); if (['convertFailed', 'convertSlow', 'helperStopped'].includes(result.error)) { F.typing = true; A.render(); } return; }
    F.pending = result;
    F.stage = 'confirm';
    if (canOfferWords(f, result)) {
      const what = f.type === 'name' ? "a person's name" : f.type === 'address' ? 'an address' : 'the answer to "' + (f.label || f.id) + '"';
      const isName = f.type === 'name';
      sarvamWordChoices(text, result.value, spokenLang(text, F.lang), what).then((list) => offerWords(result, list, isName)).catch(() => offerWords(result, [], isName));
    }
    A.render();
    // "Is this right?" can be answered by saying yes or no.
    speakThen((isSensitive(f) ? '' : result.shown + '. ') + t('isThisRight'), listen);
  }

  // Written answers on an English form: words that could be written another way (Seeta → Sita,
  // Seetha; Salai → Road) are offered as numbered choices, to tap or to choose by number.
  const canOfferWords = (f, result) => ['name', 'address', 'text'].includes(f.type) && !isSensitive(f) &&
    ((F.form && F.form.form_language) || 'en') === 'en' && sarvamReady() &&
    /^[\x00-\x7F]+$/.test(result.value || '') && /[a-z]/i.test(result.value || '');

  const sameCase = (w, like) => (like === like.toUpperCase() && like.length > 1 ? w.toUpperCase()
    : /^[A-Z]/.test(like) ? w.charAt(0).toUpperCase() + w.slice(1) : w);

  // Common other spellings of Indian names, made on the phone, for names Sarvam gave none for:
  // Chethan ↔ Chetan, Geetha ↔ Geeta, Seetha → Sitha, Pooja → Puja, Lakshmi → Laxmi, Chowdhary → Choudhary.
  function nameSpellings(word) {
    const w = word.toLowerCase();
    if (w.length < 4 || !/^[a-z]+$/.test(w)) return [];
    const out = [
      w.replace(/([aeiou])th(?=[aeiou])/g, '$1t'),
      w.replace(/([aeiou])t(?=[aeiou])/g, '$1th'),
      w.replace(/ee/g, 'i'),
      w.replace(/oo/g, 'u'),
      w.replace(/ksh/g, 'x'),
      w.replace(/ow/g, 'ou'),
    ];
    return [...new Set(out)].filter((o) => o !== w).slice(0, 2);
  }

  function offerWords(result, list, isName) {
    if (F.pending !== result || F.stage !== 'confirm') return;
    const tokens = String(result.value).split(/([\s,.;:/()-]+)/);   // words at even places
    const used = new Set();
    const choices = [];
    list = (list || []).slice();
    if (isName) {
      const named = new Set(list.map((item) => String((item && item.word) || '').trim().toLowerCase()));
      tokens.forEach((tk, j) => {
        if (j % 2 || named.has(tk.toLowerCase())) return;
        const options = nameSpellings(tk);
        if (options.length) list.push({ word: tk, options });
      });
    }
    for (const item of list) {
      const w = String((item && item.word) || '').trim().toLowerCase();
      const at = tokens.findIndex((tk, j) => j % 2 === 0 && !used.has(j) && tk && tk.toLowerCase() === w);
      if (at < 0) continue;
      const seen = new Set([w]);
      const others = ((item && item.options) || []).map((o) => String(o).trim())
        .filter((o) => /^[A-Za-z][A-Za-z.'’-]*$/.test(o) && !seen.has(o.toLowerCase()) && seen.add(o.toLowerCase()))
        .slice(0, 2).map((o) => sameCase(o, tokens[at]));
      if (!others.length) continue;
      used.add(at);
      choices.push({ at, options: [tokens[at], ...others], pick: 0 });
    }
    if (!choices.length) return;
    choices.sort((x, y) => x.at - y.at);
    result.tokens = tokens;
    result.choices = choices.slice(0, 4);
    A.render();
  }

  // Every way of writing every word, numbered 1, 2, 3… in the order shown.
  const wordOptions = (p) => (p && p.choices ? p.choices.flatMap((c) => c.options.map((o, k) => ({ c, k, o }))) : []);

  function chooseWord(n) {
    const p = F.pending;
    const pick = wordOptions(p)[n - 1];
    if (!pick) return;
    pick.c.pick = pick.k;
    const tokens = p.tokens.slice();
    for (const c of p.choices) tokens[c.at] = c.options[c.pick];
    p.value = tokens.join('');
    p.shown = p.value;
    A.render();
  }

  // "Change it yourself": a written answer (name, address, text) can be corrected by typing,
  // and goes on the form exactly as typed.
  const canEditOwn = (f) => f && ['name', 'address', 'text'].includes(f.type) && !isSensitive(f);

  function openOwnEdit() {
    if (!F.pending || !canEditOwn(current())) return;
    F.run++;                 // stop listening and speaking while typing
    vm.stopListening();
    vm.stopSpeaking();
    F.listening = false;
    F.pending.editing = true;
    A.render();
    const input = $('fill-edit-input');
    input.value = F.pending.value;
    input.focus();
  }

  function useOwnEdit() {
    const p = F.pending;
    const v = $('fill-edit-input').value.replace(/\s+/g, ' ').trim();
    if (!p) return;
    p.editing = false;
    if (v && v !== p.value) {
      p.value = v;
      p.shown = v;
      delete p.choices;   // the numbered choices were for the old words
      delete p.tokens;
    }
    A.render();
  }

  function accept() {
    const f = current();
    if (!f || !F.pending) return;
    F.saveOffer = null;   // worked out again from the new answers
    $('overlay-wrap').textContent = '';
    if (F.pdfUrl) { URL.revokeObjectURL(F.pdfUrl); F.pdfUrl = null; }
    F.answers[f.id] = F.pending;
    F.skipped.delete(f.id);
    next();   // saves the draft
  }

  function next() {
    F.pending = null;
    F.i++;
    saveDraft();
    // Changing one answer from the final review goes straight back to it.
    if (F.reviewing || F.i >= F.order.length) { F.reviewing = false; finish(); return; }
    askCurrent();
  }

  function reviewChange(index) {
    F.reviewing = true;
    F.i = index;
    A.show('form-fill');
    askCurrent();
  }

  function back() {
    if (F.i === 0) { F.run++; vm.stopListening(); A.show(F.letter ? 'letter-type' : 'form-check'); return; }
    F.i--;
    askCurrent();
  }

  function skip() {
    const f = current();
    if (!f) return;
    delete F.answers[f.id];
    F.skipped.add(f.id);
    next();
  }

  const optionLabels = (f) => (f.options_local ? local(f.options_local, F.lang) : f.options) || f.options;

  // Other words people (or a translation) use for the usual gender options.
  const OPTION_SYNONYMS = {
    female: ['woman', 'women', 'lady', 'girl', 'f', 'stri', 'mahila', 'aurat'],
    male: ['man', 'men', 'gent', 'gentleman', 'boy', 'm', 'purush', 'purushudu'],
    other: ['others', 'third gender', 'transgender'],
  };

  async function matchChoice(f, text) {
    const said = normalise(text);
    const labels = optionLabels(f);
    const tryMatch = (s) => {
      const said = ' ' + s.split(/[\s.,!?;:]+/).filter(Boolean).join(' ') + ' ';
      for (let k = 0; k < f.options.length; k++) {
        const words = [f.options[k], labels[k], ...((f.option_words && f.option_words[k]) || []),
          ...(OPTION_SYNONYMS[normalise(f.options[k])] || [])].filter(Boolean).map(normalise);
        // English words must match whole ("female" holds "male"); Indian scripts may carry endings.
        const hit = (w) => s === w || (/^[\x00-\x7F]+$/.test(w) ? said.includes(' ' + w + ' ') : w.length > 2 && s.includes(w));
        if (words.some((w) => w && hit(w))) return k;
      }
      return -1;
    };
    let k = tryMatch(said);
    if (k >= 0) return k;
    // Single-letter options like "M / F / O": match the English words.
    const from = spokenLang(text, F.lang);
    if (sarvamReady() && from !== 'en') {
      const en = normalise(await sarvamTranslate(text, from, 'en', 'formal').catch(() => ''));
      k = tryMatch(en);
      if (k >= 0) return k;
      const letters = { m: /\b(male|man)\b/, f: /\b(female|woman|lady)\b/, o: /\bother\b/ };
      for (let j = 0; j < f.options.length; j++) {
        const re = letters[normalise(f.options[j]).charAt(0)];
        if (normalise(f.options[j]).length <= 2 && re && re.test(en)) return j;
      }
    }
    return -1;
  }

  const normalise = (s) => String(s || '').normalize('NFC').toLowerCase().replace(/़/g, '').trim();

  // The language of what was said, from its letters, so an answer in any language works,
  // whatever language was chosen at the start. Devanagari is Hindi unless Marathi was chosen.
  const SCRIPTS = [
    [/[\u0900-\u097F]/, 'hi'], [/[\u0C00-\u0C7F]/, 'te'], [/[\u0B80-\u0BFF]/, 'ta'], [/[\u0C80-\u0CFF]/, 'kn'],
    [/[\u0D00-\u0D7F]/, 'ml'], [/[\u0980-\u09FF]/, 'bn'], [/[\u0A80-\u0AFF]/, 'gu'], [/[\u0A00-\u0A7F]/, 'pa'], [/[\u0B00-\u0B7F]/, 'od'],
  ];
  function spokenLang(text, fallback) {
    for (const [re, code] of SCRIPTS) {
      if (re.test(text)) return code === 'hi' && fallback === 'mr' ? 'mr' : code;
    }
    return isLatin(text) ? 'en' : fallback;
  }

  // Translate to the form's language; if the first way fails, let Sarvam find the language.
  async function toFormLanguage(text, from, formLang, kind) {
    const tries = kind === 'name' || kind === 'address'
      ? [() => sarvamTransliterate(text, from, formLang), () => sarvamTranslate(text, 'auto', formLang, 'formal')]
      : [() => sarvamTranslate(text, from, formLang, 'formal'), () => sarvamTranslate(text, 'auto', formLang, 'formal')];
    for (const attempt of tries) {
      try {
        const v = String((await attempt()) || '').trim();
        if (v) return v;
      } catch (e) {
        if (e && e.code === 'proxy_down') throw e;
      }
    }
    return '';
  }

  // Digits said in words in any language: try here first, then in English.
  async function spokenDigits(text, from, allowSarvam) {
    let d = parseSpokenNumber(text).digits;
    if (!d && allowSarvam && from !== 'en' && sarvamReady()) {
      const en = await sarvamTranslate(text, from, 'en', 'formal').catch(() => '');
      d = parseSpokenNumber(en).digits;
    }
    return d;
  }

  // Turn what was said into what goes on the form. Returns { value, shown } or { error, vars }.
  async function convert(f, text, opts = {}) {
    const formLang = opts.formLang || (F.form && F.form.form_language) || 'en';
    const speak = spokenLang(text, opts.lang || F.lang);
    const digits = () => parseSpokenNumber(text).digits;
    switch (f.type) {
      case 'aadhaar': {
        const d = digits();
        if (!d) return { error: 'noDigits' };
        if (d.length !== 12) return { error: 'lengthWrong', vars: { n: d.length, m: 12 } };
        if (!validateAadhaar(d)) return { error: 'aadhaarInvalid' };
        return { value: d, shown: maskValue(d, 'aadhaar') };
      }
      case 'pan': {
        const v = parseLettersAndDigits(text);
        if (!validatePan(v)) return { error: 'panInvalid' };
        return { value: v, shown: maskValue(v, 'pan') };
      }
      case 'account': {
        const d = digits();
        if (!d) return { error: 'noDigits' };
        if (d.length < 9 || d.length > 18) return { error: 'lengthWrong', vars: { n: d.length, m: '9–18' } };
        return { value: d, shown: maskValue(d, 'account') };
      }
      case 'phone': {
        const d = await spokenDigits(text, speak, true);
        if (!d) return { error: 'noDigits' };
        if (d.length !== 10) return { error: 'lengthWrong', vars: { n: d.length, m: 10 } };
        if (!validateMobile(d)) return { error: 'mobileInvalid' };
        return { value: d, shown: groupDigits(d) };
      }
      case 'number': {
        const d = await spokenDigits(text, speak, true);
        return d ? { value: d, shown: d } : { error: 'noDigits' };
      }
      case 'date': {
        let date = parseSpokenDate(text) || englishWordsToDate(text);
        if (!date && sarvamReady() && speak !== 'en') {
          const en = await sarvamTranslate(text, speak, 'en', 'formal').catch(() => '');
          date = parseSpokenDate(en) || englishWordsToDate(en);
        }
        return date ? { value: date, shown: date } : { error: 'dateInvalid' };
      }
      case 'checkbox': {
        const en = speak === 'en' || !sarvamReady() ? text : await sarvamTranslate(text, speak, 'en', 'formal').catch(() => text);
        const yes = /\b(yes|yeah|correct|true|right)\b|हाँ|हां|అవును/i.test(en);
        return { value: yes ? '✓' : '', shown: yes ? '✓' : '✗' };
      }
      default: {
        // Already in the form's script (e.g. typed in English letters for an English form).
        if (formLang === speak || (formLang === 'en' && isLatin(text))) {
          const v = formLang === 'en' ? (f.type === 'name' ? titleCase(text) : text) : text;
          return { value: v, shown: v };
        }
        if (!sarvamReady()) return { error: 'convertFailed' };
        let v = await toFormLanguage(text, speak, formLang, f.type);
        if (!v) return { error: 'convertFailed' };
        if (formLang === 'en' && f.type === 'name') v = titleCase(v);
        return { value: v, shown: v };
      }
    }
  }

  // "Fifteenth August, nineteen sixty" → "15/08/1960" (dates said or translated in English words).
  const EN_UNITS = {
    zero: 0, one: 1, first: 1, two: 2, second: 2, three: 3, third: 3, four: 4, fourth: 4, five: 5, fifth: 5,
    six: 6, sixth: 6, seven: 7, seventh: 7, eight: 8, eighth: 8, nine: 9, ninth: 9, ten: 10, tenth: 10,
    eleven: 11, eleventh: 11, twelve: 12, twelfth: 12, thirteen: 13, thirteenth: 13, fourteen: 14, fourteenth: 14,
    fifteen: 15, fifteenth: 15, sixteen: 16, sixteenth: 16, seventeen: 17, seventeenth: 17, eighteen: 18,
    eighteenth: 18, nineteen: 19, nineteenth: 19,
  };
  const EN_TENS = { twenty: 20, twentieth: 20, thirty: 30, thirtieth: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };

  function englishWordsToDate(text) {
    const words = String(text || '').toLowerCase().replace(/(\d+)(st|nd|rd|th)\b/g, '$1').split(/[\s,.-]+/).filter(Boolean);
    const out = [];
    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      if (/^\d+$/.test(w)) { out.push(Number(w)); continue; }
      if (w in EN_TENS) {
        let n = EN_TENS[w];
        if (words[i + 1] in EN_UNITS && EN_UNITS[words[i + 1]] < 10) { n += EN_UNITS[words[i + 1]]; i++; }
        out.push(n);
        continue;
      }
      if (w in EN_UNITS) { out.push(EN_UNITS[w]); continue; }
      if (w === 'thousand' && out.length) { out.push(out.pop() * 1000); continue; }
      if (w === 'hundred' && out.length) { out.push(out.pop() * 100); continue; }
      if (w === 'and' || w === 'of' || w === 'the') continue;
      out.push(w);
    }
    // Join year pieces: 19 60 → 1960; 2000 5 → 2005; 1900 60 → 1960.
    const merged = [];
    for (let i = 0; i < out.length; i++) {
      const a = out[i];
      const b = out[i + 1];
      if (typeof a === 'number' && typeof b === 'number') {
        if (a >= 10 && a <= 29 && b < 100 && merged.some((x) => typeof x === 'string')) { merged.push(a * 100 + b); i++; continue; }
        if ((a === 2000 || a % 100 === 0) && a >= 1000 && b < 100) { merged.push(a + b); i++; continue; }
      }
      merged.push(a);
    }
    return parseSpokenDate(merged.join(' '));
  }

  function renderFill() {
    const f = current();
    if (!f) return;
    const n = F.i + 1;
    const m = F.order.length;
    $('fill-progress-label').textContent = fmt('questionOf', { n, m });
    const req = $('fill-req');
    req.hidden = !f || isBlankType(f);
    if (f) {
      req.textContent = f.required ? '★ ' + t('required') : t('optional');
      req.classList.toggle('required', Boolean(f.required));
    }
    const seen = F.i + '|' + F.stage;
    if (F.lastSeen !== seen) {
      F.lastSeen = seen;
      for (const el of [$('fill-question'), $('fill-answer')]) { el.classList.remove('enter'); void el.offsetWidth; el.classList.add('enter'); }
    }
    $('fill-progress').style.width = Math.round((n / m) * 100) + '%';
    $('fill-printed').textContent = F.letter ? '' : f.label;
    $('fill-printed').hidden = Boolean(F.letter);
    const q = $('fill-question');
    q.textContent = labelFor(f);
    q.lang = A.scriptLang(F.lang);
    const help = local(f.help_local, F.lang);
    $('fill-help').hidden = !help;
    $('fill-help').textContent = help;
    $('fill-help').lang = A.scriptLang(F.lang);
    const fb = $('fill-feedback');
    fb.hidden = !F.feedback && !F.converting;
    fb.classList.toggle('error', Boolean(F.feedback));
    fb.textContent = F.converting ? t('writingOnForm') : F.feedback ? fmt(F.feedback, F.feedbackVars) : '';
    const said = F.said[f.id];
    $('fill-said').hidden = !(said && (F.stage === 'confirm' || F.converting));
    $('fill-said-text').textContent = said || '';
    $('fill-said-text').lang = A.scriptLang(F.lang);
    $('fill-answer').hidden = F.stage !== 'confirm';
    // Help
    $('fill-help-btn').hidden = F.stage === 'spell';
    const ex = $('fill-explain');
    ex.hidden = !F.explain;
    ex.textContent = !F.explain ? '' : F.explain.loading ? t('helpLoading') : F.explain.error ? t('helpUnavailable') : F.explain.text;
    ex.lang = A.scriptLang(F.lang);
    // Did you say …?
    $('fill-unsure').hidden = F.stage !== 'unsure';
    $('fill-unsure-text').textContent = F.unsure ? fmt('didYouSay', { v: F.unsure }) : '';
    $('fill-unsure-text').lang = A.scriptLang(F.lang);
    // Spelling
    $('fill-spell-btn').hidden = !(F.stage === 'ask' && canSpell(f));
    $('fill-spell').hidden = F.stage !== 'spell';
    $('fill-spell-text').textContent = F.spellText || '—';
    $('fill-from-saved').hidden = !(F.stage === 'confirm' && F.fromSaved);
    const editing = F.stage === 'confirm' && F.pending && F.pending.editing;
    $('fill-edit-btn').hidden = !(F.stage === 'confirm' && F.pending && canEditOwn(f) && !editing);
    $('fill-edit').hidden = !editing;
    $('fill-edit-input').lang = A.scriptLang((F.form && F.form.form_language) || 'en');
    $('answer-yes-no').hidden = Boolean(editing);
    const wordChoices = F.stage === 'confirm' && F.pending && !editing && F.pending.choices;
    $('fill-spellings').hidden = !wordChoices;
    if (wordChoices) {
      const box = $('fill-spellings-list');
      box.textContent = '';
      let n = 0;
      for (const c of wordChoices) {
        const row = document.createElement('div');
        row.className = 'word-row';
        c.options.forEach((o, k) => {
          const num = ++n;
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'spelling-btn';
          b.lang = 'en';
          b.classList.toggle('selected', k === c.pick);
          b.setAttribute('aria-pressed', String(k === c.pick));
          const badge = document.createElement('span');
          badge.className = 'spelling-n';
          badge.textContent = String(num);
          b.append(badge, document.createTextNode(o));
          b.addEventListener('click', () => chooseWord(num));
          row.append(b);
        });
        box.append(row);
      }
    }
    if (F.pending) {
      const v = $('fill-answer-value');
      v.textContent = F.pending.shown;
      v.lang = A.scriptLang((F.form && F.form.form_language) || 'en');
      v.classList.toggle('digits', /^[\dX\s]+$/.test(F.pending.shown));
    }
    const choices = $('fill-choices');
    choices.hidden = f.type !== 'choice' || F.stage === 'confirm';
    choices.textContent = '';
    if (f.type === 'choice') {
      const labels = optionLabels(f);
      f.options.forEach((opt, k) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'option-btn';
        b.dataset.option = String(k);
        b.textContent = labels[k] && labels[k] !== opt ? labels[k] + ' · ' + opt : opt;
        b.addEventListener('click', () => {
          F.run++;
          vm.stopListening();
          F.said[f.id] = labels[k] || opt;
          F.answers[f.id] = { value: opt, shown: labels[k] || opt };
          F.skipped.delete(f.id);
          next();
        });
        choices.append(b);
      });
    }
    const typeBox = $('fill-type');
    // Typing: when asked for, when a box could not be written, or when there is no microphone.
    typeBox.hidden = !((F.typing || !st.micAvailable) && F.stage === 'ask');
    const input = $('fill-type-input');
    input.placeholder = t('typeHere');
    input.inputMode = ['phone', 'number', 'aadhaar', 'account'].includes(f.type) ? 'numeric' : 'text';
    input.lang = A.scriptLang(F.lang);
    renderDock();
  }

  function renderDock() {
    if (st.screen !== 'form-fill') return;
    const mic = $('form-mic');
    const listening = F.listening && vm.listening;
    const st8 = !st.micAvailable ? 'idle' : listening ? 'listening' : F.converting || (F.listening && st.sttBusy) ? 'processing' : F.feedback ? 'error' : 'idle';
    mic.dataset.state = st8;
    mic.disabled = !st.micAvailable;
    mic.setAttribute('aria-pressed', String(listening));
    const status = $('form-mic-status');
    // Never a doubt whether the microphone is listening.
    status.textContent = st8 === 'listening' ? t('listeningNow')
      : st8 === 'processing' ? t(F.converting ? 'writingOnForm' : 'processingAnswer')
      : F.stage === 'confirm' ? t('answerUnderstood')
      : st8 === 'error' ? t('couldNotUnderstand')
      : t('readyToListen');
    mic.setAttribute('aria-label', status.textContent);
    $('fill-back').querySelector('[data-t="backBox"]').textContent = t('backBox');
  }

  // ---------- 5. The filled form ----------

  const answerValues = () => {
    const out = {};
    for (const f of F.form.fields) out[f.id] = F.answers[f.id] ? F.answers[f.id].value : '';
    return out;
  };

  function finish() {
    F.run++;
    F.converting = false;
    vm.stopListening();
    $('overlay-wrap').textContent = '';   // drawn again with the latest answers
    if (F.pdfUrl) { URL.revokeObjectURL(F.pdfUrl); F.pdfUrl = null; }
    F.i = F.order.length;
    saveDraft();
    A.show('form-done');
  }

  function renderReview() {
    const list = $('review-list');
    list.textContent = '';
    let missing = 0;
    F.order.forEach((f, index) => {
      const a = F.answers[f.id];
      const li = document.createElement('li');
      if (f.required && !a) { li.classList.add('missing'); missing++; }
      const words = document.createElement('span');
      words.className = 'review-words';
      const label = document.createElement('span');
      label.className = 'review-label';
      label.textContent = labelFor(f) + (f.required ? ' ★' : '');
      label.lang = A.scriptLang(F.lang);
      const value = document.createElement('span');
      value.className = 'review-value' + (a ? '' : ' blank');
      value.textContent = !a ? t('reviewBlank') : isSensitive(f) ? maskValue(a.value, f.type) : a.shown || a.value;
      words.append(label, value);
      const change = document.createElement('button');
      change.type = 'button';
      change.className = 'review-change';
      change.textContent = t('reviewChange');
      change.setAttribute('aria-label', t('reviewChange') + ': ' + labelFor(f));
      change.addEventListener('click', () => reviewChange(index));
      li.append(words, change);
      list.append(li);
    });
    const warn = $('review-missing');
    warn.hidden = !missing;
    warn.textContent = missing ? fmt('reviewMissing', { n: missing }) : '';
  }

  function renderSaveOffer() {
    const D = window.Details;
    if (F.saveOffer === null) F.saveOffer = F.forMe === false || !D ? [] : D.fromForm(F.form, F.answers, F.said, F.lang, F.prefill);
    $('save-offer').hidden = F.saveDone || !F.saveOffer.length;
    $('save-done').hidden = !F.saveDone;
    const list = $('save-offer-list');
    list.textContent = '';
    for (const { kind, item } of F.saveOffer) {
      const info = D.KINDS.find((k) => k.kind === kind);
      const li = document.createElement('li');
      const l = document.createElement('span');
      l.className = 'save-label';
      l.textContent = t(info.label);
      const v = document.createElement('span');
      v.className = 'save-value';
      v.textContent = item.said || item.shown || item.value;
      li.append(l, v);
      list.append(li);
    }
  }

  function renderDone() {
    renderSaveOffer();
    renderReview();
    const wrap = $('overlay-wrap');
    wrap.classList.toggle('letter-wrap', Boolean(F.letter));
    $('letter-readback').hidden = !F.letter;
    $('btn-letter-whatsapp').hidden = !F.letter;
    if (F.letter) { renderLetter(); return; }
    for (const id of ['btn-preview-pdf', 'btn-download-pdf', 'btn-print', 'btn-share-pdf']) $(id).disabled = false;
    $('letter-ai-note').hidden = true;
    $('btn-letter-rewrite').hidden = true;
    if (!F.form || !F.source || wrap.childNodes.length) return;
    const c = document.createElement('canvas');
    c.width = F.source.naturalWidth || F.source.width;
    c.height = F.source.naturalHeight || F.source.height;
    c.getContext('2d').drawImage(F.source, 0, 0, c.width, c.height);
    c.setAttribute('role', 'img');
    c.setAttribute('aria-label', local(F.form.title_local, F.lang) || F.form.title);
    wrap.append(c);
    for (const f of F.form.fields) {
      if (!f.box) continue;
      const tag = document.createElement('span');
      tag.className = 'overlay-answer' + (isBlankType(f) ? ' blank' : '');
      tag.dataset.field = f.id;
      tag.style.left = f.box.x * 100 + '%';
      tag.style.top = f.box.y * 100 + '%';
      tag.style.width = f.box.w * 100 + '%';
      tag.style.height = f.box.h * 100 + '%';
      const a = F.answers[f.id];
      tag.textContent = isBlankType(f) || !a ? '' : isSensitive(f) ? maskValue(a.value, f.type) : a.value;
      tag.setAttribute('aria-label', labelFor(f) + ': ' + (tag.textContent || t('blank')));
      wrap.append(tag);
    }
  }

  function pdfCanvas() {
    if (F.letter) return window.Letters.canvas(letterBlocks(F.letter.lang, true));
    return composeFilledForm(F.source, F.form.fields, answerValues(), t0('pdfFooter', st.ui));
  }

  // ---------- Letters: the same questions, written up as a letter (letters.js) ----------

  async function startLetter(form) {
    F = fresh();
    F.lang = st.ui;
    F.voiceBefore = A.voicePrefs.on;
    A.voicePrefs.on = formVoiceOn();
    F.letter = { id: form.letter, lang: form.form_language };
    F.form = form;
    F.order = form.fields.slice();
    // Your own letter: saved details are filled in, for you to confirm.
    const D = window.Details;
    const pre = {};
    if (D && D.hasAny()) {
      await Promise.all(F.order.map(async (f) => {
        const v = await D.valueFor(f, F.lang).catch(() => null);
        if (v && v.value) pre[f.id] = v;
      }));
    }
    F.forMe = true;
    F.prefill = pre;
    startFilling();
  }

  // The answers for the letter: in the letter's language (on paper and on screen), or in your
  // own language (read back). Account numbers are written in full only on paper, and never
  // read aloud (the voice is Sarvam's).
  function letterValues(own, paper, speak) {
    const v = {};
    const idx = {};
    for (const f of F.form.fields) {
      const a = F.answers[f.id];
      if (!a) { v[f.id] = ''; continue; }
      if (f.type === 'choice') idx[f.id] = f.options.indexOf(a.value);
      let s = a.value;
      if (isSensitive(f)) s = paper ? a.value : speak ? '…' : maskValue(a.value, f.type);
      else if (own && F.lang !== F.letter.lang) {
        if (f.type === 'choice') s = (local(f.options_local, F.lang) || [])[idx[f.id]] || a.shown || a.value;
        else if (['name', 'address', 'text'].includes(f.type)) s = F.said[f.id] || a.shown || a.value;
      }
      v[f.id] = s;
    }
    return { v, idx };
  }
  // Sarvam AI writes the body from the answers (F.ai); the fixed wording is used until then,
  // or if Sarvam cannot be reached.
  const aiFor = (own) => {
    const ai = F.ai && F.ai.key === answersKey() && F.ai.text;
    if (!ai) return null;
    return own ? { subject: ai.subject_own, paragraphs: ai.paragraphs_own } : { subject: ai.subject, paragraphs: ai.paragraphs };
  };
  const answersKey = () => JSON.stringify(F.answers) + '|' + F.lang + '|' + F.letter.lang;
  const letterBlocks = (lang, paper, opts = {}) => window.Letters.blocks(F.letter.id, lang, letterValues(false, paper), { ...opts, ai: aiFor(false) });
  const letterReadback = (speak) => {
    const own = F.lang !== F.letter.lang;
    return window.Letters.plainText(window.Letters.blocks(F.letter.id, F.lang, letterValues(own, false, speak), { summary: true, ai: aiFor(own) }));
  };

  async function writeLetter(again = false) {
    const key = answersKey();
    // Once per set of answers (a failure keeps the standard wording until "Write it again").
    if (!again && F.ai && F.ai.key === key) return;
    if (!sarvamReady()) { F.ai = { key, failed: true }; A.render(); return; }
    const run = (F.aiRun = (F.aiRun || 0) + 1);
    F.ai = { key, loading: true };
    $('overlay-wrap').textContent = '';
    if (F.pdfUrl) { URL.revokeObjectURL(F.pdfUrl); F.pdfUrl = null; }
    A.render();
    let text = null;
    try {
      const req = window.Letters.aiRequest(F.letter.id, F.letter.lang, F.lang, letterValues(false, false), F.form);
      const out = await sarvamWriteLetter(req);
      const ok = (list) => Array.isArray(list) && list.filter((p) => String(p).trim()).length > 0;
      if (out && ok(out.paragraphs) && String(out.subject || '').trim()) {
        text = {
          subject: String(out.subject).replace(/^\s*(subject|विषय|విషయం)\s*[:：-]\s*/i, '').trim(),
          paragraphs: out.paragraphs.map((p) => String(p).trim()).filter(Boolean),
          subject_own: String(out.subject_own || out.subject).replace(/^\s*(subject|विषय|విషయం)\s*[:：-]\s*/i, '').trim(),
          paragraphs_own: ok(out.paragraphs_own) ? out.paragraphs_own.map((p) => String(p).trim()).filter(Boolean) : out.paragraphs,
        };
      }
    } catch (e) { console.warn('letter', e); }
    if (run !== F.aiRun || !F.letter) return;
    F.ai = text ? { key, text } : { key, failed: true };
    $('overlay-wrap').textContent = '';
    if (F.pdfUrl) { URL.revokeObjectURL(F.pdfUrl); F.pdfUrl = null; }
    A.render();
  }

  function renderLetter() {
    const set = (key, word) => document.querySelectorAll('#s-form-done [data-t="' + key + '"]').forEach((el) => { el.textContent = t(word); });
    set('completeHeading', 'letterReady');
    set('previewTitle', 'letterPreview');
    set('signYourself', 'letterSign');
    set('printForm', 'printLetter');
    set('finishForm', 'letterFinish');
    writeLetter();
    const loading = Boolean(F.ai && F.ai.loading);
    const wrap = $('overlay-wrap');
    if (loading) {
      if (!wrap.querySelector('.letter-writing')) {
        wrap.textContent = '';
        const p = document.createElement('p');
        p.className = 'letter-writing';
        p.innerHTML = '<span class="spinner-dark" aria-hidden="true"></span> ';
        p.append(document.createTextNode(t('letterWriting')));
        wrap.append(p);
      }
    } else if (!wrap.querySelector('.letter-paper')) {
      wrap.textContent = '';
      wrap.append(window.Letters.paperHtml(letterBlocks(F.letter.lang, false), F.letter.lang));
    }
    const note = $('letter-ai-note');
    note.hidden = loading || !F.ai;
    note.textContent = !F.ai ? '' : F.ai.failed ? t('letterAiFailed') : t('letterAiNote');
    note.classList.toggle('error', Boolean(F.ai && F.ai.failed));
    $('btn-letter-rewrite').hidden = loading || !sarvamReady();
    for (const id of ['btn-preview-pdf', 'btn-download-pdf', 'btn-print', 'btn-share-pdf', 'btn-letter-listen', 'btn-letter-whatsapp']) $(id).disabled = loading;
    $('letter-readback').hidden = loading;
    $('letter-readback-text').textContent = loading ? '' : letterReadback();
    $('letter-readback-text').lang = A.scriptLang(F.lang);
  }
  function readLetterBack() {
    vm.stopListening();
    vm.speak([{ say: letterReadback(true), lang: F.lang }], { force: true });
  }

  function ensurePdf() {
    if (F.pdfUrl) return F.pdfUrl;
    const blob = canvasToPdfBlob(pdfCanvas());
    F.pdfBlob = blob;
    F.pdfSize = blob.size;
    F.pdfUrl = URL.createObjectURL(blob);
    return F.pdfUrl;
  }

  // Share (WhatsApp and others on phones), or download where sharing files is not possible.
  async function sharePdf() {
    if (F.sharing) return;
    F.sharing = true;
    setTimeout(() => { F.sharing = false; }, 1500);
    ensurePdf();
    const file = new File([F.pdfBlob], F.letter ? 'vaaniform-letter.pdf' : 'vaaniform-filled-form.pdf', { type: 'application/pdf' });
    F.shared = 'download';
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      F.shared = 'share';
      try { await navigator.share({ files: [file], title: 'VaaniForm' }); } catch (e) { /* closed */ }
      return;
    }
    downloadPdf();
  }

  function downloadPdf() {
    if (Date.now() - (F.lastDownload || 0) < 1500) return;   // one tap, one file
    F.lastDownload = Date.now();
    const a = document.createElement('a');
    a.href = ensurePdf();
    a.download = F.letter ? 'vaaniform-letter.pdf' : 'vaaniform-filled-form.pdf';
    document.body.append(a);
    a.click();
    a.remove();
  }

  function printForm() {
    if (Date.now() - (F.lastPrint || 0) < 1500) return;
    F.lastPrint = Date.now();
    const url = pdfCanvas().toDataURL('image/jpeg', 0.92);
    const frame = document.createElement('iframe');
    frame.style.cssText = 'position:fixed;width:0;height:0;border:0;';
    frame.srcdoc = '<!doctype html><title>VaaniForm</title><style>@page{margin:10mm}body{margin:0}img{width:100%}</style><img src="' + url + '">';
    frame.onload = () => {
      try { frame.contentWindow.focus(); frame.contentWindow.print(); } catch (e) { window.open(ensurePdf(), '_blank', 'noopener'); }
      setTimeout(() => frame.remove(), 60000);
    };
    document.body.append(frame);
  }

  // A form in progress is kept on this phone until it is finished or deleted. Aadhaar, PAN and
  // bank account answers are never kept: after a refresh those boxes are asked again.
  function saveDraft() {
    if (!F.form || (!F.source && !F.letter) || !F.order.length) return;
    try {
      if (!F.draftImage && !F.letter) F.draftImage = F.isSample ? '' : 'data:image/jpeg;base64,' + photoToJpegBase64(F.source, 1600, 0.8);
      const keep = (obj) => Object.fromEntries(Object.entries(obj).filter(([id]) => {
        const f = F.form.fields.find((x) => x.id === id);
        return f && !isSensitive(f);
      }));
      const draft = {
        v: 1, savedAt: Date.now(), lang: F.lang, form: F.form, i: Math.min(F.i, F.order.length),
        answers: keep(F.answers), said: keep(F.said), skipped: [...F.skipped], forMe: F.forMe,
        sample: F.isSample ? F.sampleLang || 'en' : '', image: F.draftImage || '', letter: F.letter || null,
      };
      storeSet('formDraft', draft);
    } catch (e) { console.warn('draft not saved', e); }
  }
  function clearDraft() { try { localStorage.removeItem(STORE.prefix + 'formDraft'); } catch (e) { /* blocked */ } }
  function draftInfo() {
    const d = storeGet('formDraft', null);
    if (!d || d.v !== 1 || !d.form || Date.now() - d.savedAt > 7 * 24 * 3600 * 1000) return null;
    const order = d.form.fields.filter((f) => !isBlankType(f));
    const title = local(d.form.title_local, d.lang) || d.form.title || '';
    return { draft: d, title, n: Math.min(d.i + 1, order.length), m: order.length };
  }
  async function resume() {
    const info = draftInfo();
    if (!info) return false;
    const d = info.draft;
    F = fresh();
    F.lang = d.lang;
    F.voiceBefore = A.voicePrefs.on;
    A.voicePrefs.on = formVoiceOn();
    if (d.letter) {
      F.letter = d.letter;
    } else if (d.sample) {
      F.isSample = true;
      F.sampleLang = d.sample;
      F.source = drawSampleForm(d.sample);
      F.previewSrc = F.source.toDataURL('image/jpeg', 0.7);
    } else {
      const img = new Image();
      await new Promise((ok, fail) => { img.onload = ok; img.onerror = fail; img.src = d.image; }).catch(() => null);
      if (!img.naturalWidth) { clearDraft(); return false; }
      F.source = img;
      F.previewSrc = d.image;
      F.draftImage = d.image;
    }
    F.form = d.form;
    F.order = d.form.fields.filter((f) => !isBlankType(f));
    F.answers = d.answers || {};
    F.said = d.said || {};
    F.skipped = new Set(d.skipped || []);
    F.forMe = d.forMe;
    F.i = Math.min(d.i, F.order.length);
    if (F.i >= F.order.length) { finish(); return true; }
    A.show('form-fill');
    askCurrent();
    return true;
  }

  function finishAndDelete() {
    leave();
    A.goHome();
  }

  // Leaving the form (Home, or finished): stop listening and delete the photo.
  function leave() {
    clearDraft();
    F.run++;
    vm.stopListening();
    vm.stopSpeaking();
    deletePhoto();
    if (F.voiceBefore !== undefined) A.voicePrefs.on = F.voiceBefore;   // the translator's own setting
    F = fresh();
  }

  // "Go back": one screen back. Leaving the photo screens deletes the photo.
  function goBack() {
    const screen = st.screen;
    if (screen === 'form-lang' || screen === 'letter-type') { A.goHome(); return; }
    if (screen === 'form-upload') { A.show('form-lang'); return; }
    // "For you or someone else?": back to the list of boxes.
    if (screen === 'form-check' && F.form && (F.checkAsk && F.checkAsk.message === 'forWhom' || F.readingKey === 'fillingSaved')) {
      F.run++; F.reading = false; F.readingKey = null; F.checkAsk = null; A.render(); return;
    }
    if (screen === 'form-check') { F.run++; F.reading = false; retake(); return; }
    if (screen === 'form-done') {
      // Back to the last question; the filled form is drawn again afterwards.
      $('overlay-wrap').textContent = '';
      if (F.pdfUrl) { URL.revokeObjectURL(F.pdfUrl); F.pdfUrl = null; }
      F.i = Math.max(0, F.order.length - 1);
      A.show('form-fill');
      askCurrent();
    }
  }

  // ---------- Rendering and wiring ----------

  function render() {
    if (st.screen !== 'form-lang') renderWords();
    if (st.screen === 'form-lang') renderLang();
    if (st.screen === 'form-check') renderCheck();
    if (st.screen === 'form-fill') renderFill();
    if (st.screen === 'form-done') renderDone();
  }

  $('btn-form-lang').addEventListener('click', () => {
    prepareWords(F.lang);
    A.show('form-upload');
    A.checkSarvam();
  });
  $('file-camera').addEventListener('change', (e) => loadFile(e.target.files[0]));
  $('file-upload').addEventListener('change', (e) => loadFile(e.target.files[0]));
  document.querySelectorAll('[data-sample]').forEach((b) => b.addEventListener('click', () => useSample(b.dataset.sample)));
  // The sample forms are for the automated tests only; people fill a real form from a photo.
  $('form-samples').hidden = !new URLSearchParams(location.search).has('fakespeech');
  $('btn-start-fill').addEventListener('click', beforeFilling);
  $('btn-not-this').addEventListener('click', retake);
  $('btn-answer-yes').addEventListener('click', accept);
  $('fill-edit-btn').addEventListener('click', openOwnEdit);
  $('fill-edit-done').addEventListener('click', useOwnEdit);
  $('fill-edit-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); useOwnEdit(); } });
  $('btn-answer-no').addEventListener('click', changeIt);
  $('btn-unsure-yes').addEventListener('click', () => { if (F.unsure) onAnswer(F.unsure); });
  $('btn-unsure-no').addEventListener('click', changeIt);
  $('fill-help-btn').addEventListener('click', showHelp);
  $('fill-spell-btn').addEventListener('click', startSpell);
  $('btn-spell-undo').addEventListener('click', () => { F.spellText = F.spellText.slice(0, -1); A.render(); });
  $('btn-spell-done').addEventListener('click', finishSpell);
  $('btn-spell-cancel').addEventListener('click', () => { F.stage = 'ask'; askCurrent(); });
  $('fill-back').addEventListener('click', back);
  $('fill-skip').addEventListener('click', () => { F.run++; vm.stopListening(); skip(); });
  $('fill-type-btn').addEventListener('click', () => {
    F.run++;
    vm.stopListening();
    F.listening = false;
    F.typing = true;
    A.render();
    $('fill-type-input').focus();
  });
  $('fill-type').addEventListener('submit', (e) => {
    e.preventDefault();
    const v = $('fill-type-input').value.trim();
    $('fill-type-input').value = '';
    if (v) onAnswer(v);
  });
  $('form-mic').addEventListener('click', () => {
    if (F.converting) return;   // writing the answer: a tap would lose it
    if (F.listening) { vm.finishListening(); return; }
    F.feedback = '';
    if (F.stage === 'spell') listenSpell(); else listen();
  });
  $('btn-preview-pdf').addEventListener('click', () => window.open(ensurePdf(), '_blank', 'noopener'));
  $('btn-download-pdf').addEventListener('click', downloadPdf);
  $('btn-share-pdf').addEventListener('click', sharePdf);
  $('btn-print').addEventListener('click', printForm);
  $('btn-finish-form').addEventListener('click', finishAndDelete);
  $('btn-letter-listen').addEventListener('click', readLetterBack);
  $('btn-letter-rewrite').addEventListener('click', () => writeLetter(true));
  // The letter as text (account number masked), for a family member to read or print.
  $('btn-letter-whatsapp').addEventListener('click', () => A.sendWhatsApp(window.Letters.plainText(letterBlocks(F.letter.lang, false)) + '\n\n— VaaniForm'));
  $('btn-save-yes').addEventListener('click', () => { window.Details.saveMany(F.saveOffer || []); F.saveDone = true; renderSaveOffer(); });
  $('btn-save-no').addEventListener('click', () => { F.saveOffer = []; renderSaveOffer(); });
  window.addEventListener('pagehide', deletePhoto);

  window.FormFill = { t, start, startWithPhoto, startLetter, letterText: (paper) => (F.letter ? window.Letters.plainText(letterBlocks(F.letter.lang, paper)) : ''), render, renderDock, leave, goBack, convert: (f, text, opts) => convert(f, text, opts), matchChoice: (f, text) => matchChoice(f, text), chooseWord, draftInfo, resume, clearDraft, reviewChange, spokenLang, englishWordsToDate, get state() { return F; } };
})();
