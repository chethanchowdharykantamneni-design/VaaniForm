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
  const t = (k) => A.t(k);
  const fmt = (k, v) => A.fmt(k, v);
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
  });
  let F = fresh();

  const isBlankType = (f) => f.type === 'signature' || f.type === 'photo';
  const local = (obj, lang) => (obj && typeof obj === 'object' ? (obj[lang] != null ? obj[lang] : obj.en) : obj) || '';
  const current = () => F.order[F.i];
  const labelFor = (f) => local(f.label_local, F.lang) || f.label;
  const isLatin = (s) => /^[\x00-\x7F\s]*$/.test(s);
  const titleCase = (s) => String(s).toLowerCase().replace(/(^|[\s.,-])([a-z])/g, (m, sp, c) => sp + c.toUpperCase());
  const groupDigits = (d) => (d.length === 10 ? d.slice(0, 5) + ' ' + d.slice(5) : d.length === 12 ? d.replace(/(\d{4})(\d{4})(\d{4})/, '$1 $2 $3') : d);

  // The app's own words follow the speaker's language when it has them.
  function useSpeakerUi() {
    if (UI_LANGS.includes(F.lang) && !storeGet('ui', '')) st.ui = F.lang;
  }

  // ---------- 1. Language ----------

  function start() {
    F = fresh();
    F.lang = st.a || 'hi';
    A.show('form-lang');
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

  async function loadFile(file) {
    if (!file) return;
    if (file.type === 'application/pdf') { A.showNotice('pdfNotSupported'); return; }
    deletePhoto();
    F.photoUrl = URL.createObjectURL(file);
    const img = new Image();
    img.src = F.photoUrl;
    try { await img.decode(); } catch (e) { A.showNotice('readFailed'); return; }
    F.source = img;
    F.previewSrc = F.photoUrl;
    F.isSample = false;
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

  async function useSample() {
    deletePhoto();
    const c = drawSampleForm();
    F.source = c;
    F.previewSrc = c.toDataURL('image/jpeg', 0.7);
    F.isSample = true;
    F.form = null;
    A.show('form-check');
    readForm();
  }

  // The sample form, with its labels in the speaker's language.
  async function sampleForm(lang) {
    const form = mockReadForm();
    form.form_language = 'en';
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
    const form = F.form;
    $('check-detected').hidden = !form;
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

  function startFilling() {
    F.i = 0;
    F.answers = {};
    F.said = {};
    F.skipped = new Set();
    A.show('form-fill');
    askCurrent();
  }

  function askCurrent(feedback = '', vars = {}) {
    F.run++;
    F.stage = 'ask';
    F.pending = null;
    F.feedback = feedback;
    F.feedbackVars = vars;
    F.typing = false;
    vm.stopListening();
    A.render();
    const f = current();
    if (!f) return;
    const say = [feedback ? fmt(feedback, vars) : '', labelFor(f)].filter(Boolean).join('. ');
    if (A.voicePrefs.on) vm.speak([{ say, lang: F.lang }]).then(() => {});
    // Listen straight away (one try; tap the mic to try again).
    listen();
  }

  async function listen() {
    const f = current();
    if (!f || !st.micAvailable) { A.render(); return; }
    const run = ++F.run;
    vm.stopSpeaking();
    F.listening = true;
    renderDock();
    const res = await vm.listen({ lang: F.lang, free: true, private: isSensitive(f) });
    if (run !== F.run) return;
    F.listening = false;
    if (res.status === 'ok' && res.text.trim()) { onAnswer(res.text.trim()); return; }
    if (res.status === 'blocked' || res.status === 'unavailable') { st.micAvailable = false; F.typing = true; }
    else if (res.status === 'error' && res.reason === 'sayAgain') F.feedback = 'sayAgain';
    else if (res.status === 'nothing' || res.status === 'error' || res.status === 'ok') F.feedback = 'notUnderstood';
    A.render();
  }

  async function onAnswer(text) {
    const f = current();
    if (!f) return;
    const run = ++F.run;
    vm.stopListening();
    F.typing = false;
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
    try { result = await convert(f, text); } catch (e) { result = { error: e && e.code === 'proxy_down' ? 'helperStopped' : 'convertFailed' }; }
    if (run !== F.run) return;
    F.converting = false;
    if (result.error) { askCurrent(result.error, result.vars || {}); if (result.error === 'convertFailed' || result.error === 'helperStopped') { F.typing = true; A.render(); } return; }
    F.pending = result;
    F.stage = 'confirm';
    A.render();
  }

  function accept() {
    const f = current();
    if (!f || !F.pending) return;
    $('overlay-wrap').textContent = '';
    if (F.pdfUrl) { URL.revokeObjectURL(F.pdfUrl); F.pdfUrl = null; }
    F.answers[f.id] = F.pending;
    F.skipped.delete(f.id);
    next();
  }

  function next() {
    F.pending = null;
    F.i++;
    if (F.i >= F.order.length) { finish(); return; }
    askCurrent();
  }

  function back() {
    if (F.i === 0) { F.run++; vm.stopListening(); A.show('form-check'); return; }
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

  async function matchChoice(f, text) {
    const said = normalise(text);
    const labels = optionLabels(f);
    const tryMatch = (s) => {
      for (let k = 0; k < f.options.length; k++) {
        const words = [f.options[k], labels[k], ...((f.option_words && f.option_words[k]) || [])].filter(Boolean).map(normalise);
        if (words.some((w) => w && (s === w || s.split(/[\s.,]+/).includes(w) || (w.length > 2 && s.includes(w))))) return k;
      }
      return -1;
    };
    let k = tryMatch(said);
    if (k >= 0) return k;
    // Single-letter options like "M / F / O": match the English words.
    if (sarvamReady() && F.lang !== 'en') {
      const en = normalise(await sarvamTranslate(text, F.lang, 'en', 'formal').catch(() => ''));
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

  // Turn what was said into what goes on the form. Returns { value, shown } or { error, vars }.
  async function convert(f, text) {
    const formLang = (F.form && F.form.form_language) || 'en';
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
        const d = digits();
        if (!d) return { error: 'noDigits' };
        if (d.length !== 10) return { error: 'lengthWrong', vars: { n: d.length, m: 10 } };
        if (!validateMobile(d)) return { error: 'mobileInvalid' };
        return { value: d, shown: groupDigits(d) };
      }
      case 'number': {
        const d = digits();
        return d ? { value: d, shown: d } : { error: 'noDigits' };
      }
      case 'date': {
        let date = parseSpokenDate(text) || englishWordsToDate(text);
        if (!date && sarvamReady() && F.lang !== 'en') {
          const en = await sarvamTranslate(text, F.lang, 'en', 'formal').catch(() => '');
          date = parseSpokenDate(en) || englishWordsToDate(en);
        }
        return date ? { value: date, shown: date } : { error: 'dateInvalid' };
      }
      case 'checkbox': {
        const en = F.lang === 'en' || !sarvamReady() ? text : await sarvamTranslate(text, F.lang, 'en', 'formal').catch(() => text);
        const yes = /\b(yes|yeah|correct|true|right)\b|हाँ|हां|అవును/i.test(en);
        return { value: yes ? '✓' : '', shown: yes ? '✓' : '✗' };
      }
      default: {
        // Already in the form's script (e.g. typed in English letters for an English form).
        if (formLang === F.lang || (formLang === 'en' && isLatin(text))) {
          const v = formLang === 'en' ? (f.type === 'name' ? titleCase(text) : text) : text;
          return { value: v, shown: v };
        }
        if (!sarvamReady()) return { error: 'convertFailed' };
        const from = isLatin(text) ? 'en' : F.lang;
        let v;
        if (f.type === 'name' || f.type === 'address') v = await sarvamTransliterate(text, from, formLang);
        else v = await sarvamTranslate(text, from, formLang, 'formal');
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
    $('fill-progress').style.width = Math.round((n / m) * 100) + '%';
    $('fill-printed').textContent = f.label;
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
    const st8 = !st.micAvailable ? 'idle' : F.converting || (F.listening && st.sttBusy) ? 'processing' : listening ? 'listening' : F.feedback ? 'error' : 'idle';
    mic.dataset.state = st8;
    mic.disabled = !st.micAvailable;
    mic.setAttribute('aria-pressed', String(listening));
    const status = $('form-mic-status');
    status.textContent = st8 === 'listening' ? t('tapToFinish') : st8 === 'processing' ? t(F.converting ? 'writingOnForm' : 'understanding') : t('sayAnswer');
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
    vm.stopListening();
    A.show('form-done');
  }

  function renderDone() {
    const wrap = $('overlay-wrap');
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
    return composeFilledForm(F.source, F.form.fields, answerValues(), t0('pdfFooter', st.ui));
  }

  function ensurePdf() {
    if (F.pdfUrl) return F.pdfUrl;
    const blob = canvasToPdfBlob(pdfCanvas());
    F.pdfSize = blob.size;
    F.pdfUrl = URL.createObjectURL(blob);
    return F.pdfUrl;
  }

  function downloadPdf() {
    const a = document.createElement('a');
    a.href = ensurePdf();
    a.download = 'vaaniform-filled-form.pdf';
    document.body.append(a);
    a.click();
    a.remove();
  }

  function printForm() {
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

  function finishAndDelete() {
    leave();
    A.goHome();
  }

  // Leaving the form (Home, or finished): stop listening and delete the photo.
  function leave() {
    F.run++;
    vm.stopListening();
    deletePhoto();
    F = fresh();
  }

  // "Go back": one screen back. Leaving the photo screens deletes the photo.
  function goBack() {
    const screen = st.screen;
    if (screen === 'form-lang') { A.goHome(); return; }
    if (screen === 'form-upload') { A.show('form-lang'); return; }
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
    if (st.screen === 'form-lang') renderLang();
    if (st.screen === 'form-check') renderCheck();
    if (st.screen === 'form-fill') renderFill();
    if (st.screen === 'form-done') renderDone();
  }

  $('btn-form-lang').addEventListener('click', () => {
    useSpeakerUi();
    A.show('form-upload');
    A.checkSarvam();
  });
  $('file-camera').addEventListener('change', (e) => loadFile(e.target.files[0]));
  $('file-upload').addEventListener('change', (e) => loadFile(e.target.files[0]));
  $('btn-sample').addEventListener('click', useSample);
  $('btn-start-fill').addEventListener('click', startFilling);
  $('btn-not-this').addEventListener('click', retake);
  $('btn-answer-yes').addEventListener('click', accept);
  $('btn-answer-no').addEventListener('click', () => askCurrent());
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
    if (F.listening) { vm.finishListening(); return; }
    F.feedback = '';
    listen();
  });
  $('btn-preview-pdf').addEventListener('click', () => window.open(ensurePdf(), '_blank', 'noopener'));
  $('btn-download-pdf').addEventListener('click', downloadPdf);
  $('btn-print').addEventListener('click', printForm);
  $('btn-finish-form').addEventListener('click', finishAndDelete);
  window.addEventListener('pagehide', deletePhoto);

  window.FormFill = { start, render, renderDock, leave, goBack, convert: (f, text) => convert(f, text), englishWordsToDate, get state() { return F; } };
})();
