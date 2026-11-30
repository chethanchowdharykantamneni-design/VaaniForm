// VaaniForm — "My saved details": say your name, mobile number, address and so on once.
// When you fill a form for yourself, the matching boxes are filled in from here (you still
// confirm each one), and after a form the app offers to remember the new answers.
//
// Saved only in this browser (localStorage). Aadhaar, PAN and bank account numbers are
// never saved. Names and addresses keep what was said, so they can be written in any
// form's language later; dates, numbers and the gender choice are kept as plain values.

(function () {
  const A = window.App;
  const $ = A.$;
  const st = A.state;
  const t = (k) => A.t(k);
  const fmt = (k, v) => A.fmt(k, v);
  const vm = A.voiceManager;

  // The details people are asked for most. `type` is how a form box of that kind is checked.
  const KINDS = [
    { kind: 'name', type: 'name', label: 'detName', ask: 'detAskName' },
    { kind: 'dob', type: 'date', label: 'detDob', ask: 'detAskDob' },
    { kind: 'gender', type: 'gender', label: 'detGender', ask: 'detAskGender' },
    { kind: 'mobile', type: 'phone', label: 'detMobile', ask: 'detAskMobile' },
    { kind: 'address', type: 'address', label: 'detAddress', ask: 'detAskAddress' },
    { kind: 'pincode', type: 'pincode', label: 'detPincode', ask: 'detAskPincode' },
    { kind: 'email', type: 'email', label: 'detEmail', ask: 'detAskEmail' },
  ];
  const kindInfo = (k) => KINDS.find((x) => x.kind === k);
  const GENDERS = ['female', 'male', 'other'];

  const load = () => {
    const d = storeGet('details', null);
    return d && typeof d === 'object' && d.items && typeof d.items === 'object' ? d : { items: {}, lang: '' };
  };
  const save = (d) => storeSet('details', d);
  const items = () => {
    const all = load().items;
    const out = {};
    for (const k of KINDS) if (all[k.kind]) out[k.kind] = all[k.kind];
    return out;
  };
  const hasAny = () => Object.keys(items()).length > 0;

  const isLatin = (s) => /^[\x00-\x7F\s]*$/.test(s);
  const titleCase = (s) => String(s).toLowerCase().replace(/(^|[\s.,-])([a-z])/g, (m, sp, c) => sp + c.toUpperCase());
  const normalise = (s) => String(s || '').normalize('NFC').toLowerCase().trim();
  const groupDigits = (d) => (d.length === 10 ? d.slice(0, 5) + ' ' + d.slice(5) : d);

  // ---------- Which saved detail fits a form box ----------

  function matchKind(f) {
    if (!f || f.noSaved || isSensitive(f) || f.type === 'signature' || f.type === 'photo') return null;
    const text = [f.id, f.label, f.label_local && f.label_local.en].filter(Boolean).join(' ').toLowerCase();
    if (/e-?mail|ఈమెయిల్|ईमेल/.test(text)) return 'email';
    if (/pin\s?code|postal|pincode|पिन|పిన్/.test(text)) return 'pincode';
    if (f.type === 'phone' || /mobile|phone|मोबाइल|फ़ोन|फोन|మొబైల్|ఫోన్/.test(text)) return 'mobile';
    if (/birth|\bdob\b|जन्म|పుట్టిన|జన్మ/.test(text) || (f.type === 'date' && /birth/.test(text))) return 'dob';
    if (/gender|\bsex\b|लिंग|లింగం/.test(text)) return 'gender';
    if (f.type === 'address' || /address|पता|చిరునామా/.test(text)) return /office|employer|nominee/.test(text) ? null : 'address';
    if (/nominee|mother|introducer|witness|नामांकित|नॉमिनी|नोमिनी|माता|నామినీ|తల్లి/.test(text)) return null;
    // Father's / husband's name: someone else's name, so it is always asked, never saved.
    if (/father|husband|spouse|guardian|पिता|पति|अभिभावक|తండ్రి|భర్త|సంరక్షకుడు/.test(text)) return null;
    if (f.type === 'name' || /\bname\b|नाम|పేరు/.test(text)) return 'name';
    return null;
  }

  // The saved value for one form box, in the form's language: { value, shown } or null.
  async function valueFor(f, speakLang) {
    const kind = matchKind(f);
    const item = kind && items()[kind];
    if (!item) return null;
    if (kind === 'name' || kind === 'address') {
      // The English spelling chosen before (Sita, not Seeta; Salai, not Road) is used again on English forms.
      const formLang = (window.FormFill.state.form && window.FormFill.state.form.form_language) || 'en';
      if (formLang === 'en' && item.shown && isLatin(item.shown)) return { value: item.shown, shown: item.shown };
      const r = await window.FormFill.convert({ ...f, type: kind === 'address' ? 'address' : 'name' }, item.said, { lang: item.lang });
      return r && !r.error ? { value: r.value, shown: r.shown } : null;
    }
    if (kind === 'gender') {
      if (f.type !== 'choice' || !f.options) return { value: titleCase(item.value), shown: t('gender_' + item.value) };
      const words = { female: /^(f|female|woman|स्त्री|महिला|స్త్రీ)/, male: /^(m|male|man|पुरुष|పురుషుడు)/, other: /^(o|other|अन्य|ఇతర)/ };
      const k = f.options.findIndex((o, i) => words[item.value].test(normalise(o)) ||
        words[item.value].test(normalise(f.options_local && f.options_local.en && f.options_local.en[i])));
      if (k < 0) return null;
      const local = f.options_local && f.options_local[speakLang];
      return { value: f.options[k], shown: (local && local[k]) || f.options[k] };
    }
    if (kind === 'mobile') return { value: item.value, shown: groupDigits(item.value) };
    return { value: item.value, shown: item.value };
  }

  // After a form filled for yourself: the answers worth remembering.
  function fromForm(form, answers, said, lang, prefill) {
    const out = [];
    const saved = items();
    for (const f of form.fields) {
      const kind = matchKind(f);
      const a = answers[f.id];
      if (!kind || !a || out.some((x) => x.kind === kind)) continue;
      if (prefill[f.id] && prefill[f.id].value === a.value) continue;   // it came from here
      let item;
      if (kind === 'name' || kind === 'address') {
        if (!said[f.id]) continue;
        item = { said: said[f.id], lang: isLatin(said[f.id]) ? 'en' : lang, shown: a.shown };
        if (saved[kind] && saved[kind].said === item.said && (saved[kind].shown === item.shown || !isLatin(item.shown || ''))) continue;
      } else if (kind === 'gender') {
        const v = normalise(a.value);
        const g = /^f|female|स्त्री|స్త్రీ/.test(v) ? 'female' : /^m|male|पुरुष|పురుష/.test(v) ? 'male' : /^o|other/.test(v) ? 'other' : '';
        if (!g) continue;
        item = { value: g, shown: t('gender_' + g) };
      } else {
        item = { value: a.value, shown: a.shown };
      }
      if (saved[kind] && item.value && saved[kind].value === item.value) continue;
      out.push({ kind, item });
    }
    return out;
  }

  function saveMany(list) {
    const d = load();
    for (const { kind, item } of list) d.items[kind] = { ...item, at: Date.now() };
    delete d.items.guardian;
    save(d);
  }

  // ---------- The screen ----------

  const D = { editing: null, stage: 'ask', pending: null, feedback: '', feedbackVars: {}, listening: false, converting: false, run: 0, clearArmed: false };

  function speakLang() {
    const d = load();
    return d.lang || (window.FormFill && window.FormFill.state.lang) || st.a || st.ui;
  }

  function open() {
    stop();
    D.editing = null;
    D.clearArmed = false;
    A.show('details');
  }

  function stop() {
    D.run++;
    vm.stopListening();
    D.listening = false;
    D.converting = false;
  }

  function startEdit(kind) {
    stop();
    D.editing = kind;
    D.stage = 'ask';
    D.pending = null;
    D.feedback = '';
    render();
    const type = kindInfo(kind).type;
    if (type !== 'gender' && type !== 'email' && st.micAvailable) listen();
    else focusInput();
  }

  function focusInput() {
    const input = document.querySelector('#details-list .det-input');
    if (input) input.focus();
  }

  async function listen() {
    if (!D.editing) return;
    const run = ++D.run;
    D.listening = true;
    D.feedback = '';
    render();
    const res = await vm.listen({ lang: speakLang(), free: true });
    if (run !== D.run) return;
    D.listening = false;
    if (res.status === 'ok' && res.text.trim()) { onSaid(res.text.trim()); return; }
    if (res.status === 'blocked' || res.status === 'unavailable') st.micAvailable = false;
    D.feedback = res.status === 'error' && res.reason === 'sayAgain' ? 'sayAgain' : st.micAvailable ? 'notUnderstood' : '';
    render();
    if (!st.micAvailable) focusInput();
  }

  // What was said or typed → what is saved.
  async function onSaid(text) {
    const kind = D.editing;
    const lang = speakLang();
    const run = ++D.run;
    vm.stopListening();
    D.converting = true;
    D.feedback = '';
    render();
    let r;
    try { r = await convertDetail(kind, text, lang); } catch (e) { r = { error: e && e.code === 'proxy_down' ? 'helperStopped' : 'convertFailed' }; }
    if (run !== D.run) return;
    D.converting = false;
    if (r.error) { D.feedback = r.error; D.feedbackVars = r.vars || {}; render(); return; }
    D.pending = r;
    D.stage = 'confirm';
    render();
  }

  async function convertDetail(kind, text, lang) {
    const type = kindInfo(kind).type;
    lang = window.FormFill.spokenLang(text, lang);   // the language actually spoken
    if (type === 'name' || type === 'address') {
      // Keep what was said; show it in English letters too, so it can be checked.
      let en = text;
      if (!isLatin(text) && lang !== 'en' && sarvamReady()) en = await sarvamTransliterate(text, lang, 'en').catch(() => text);
      if (type === 'name' && isLatin(en)) en = titleCase(en);
      return { said: isLatin(text) && type === 'name' ? titleCase(text) : text, lang: isLatin(text) ? 'en' : lang, shown: en };
    }
    if (type === 'date' || type === 'phone') {
      const r = await window.FormFill.convert({ type, id: kind, label: kind }, text, { lang, formLang: 'en' });
      return r.error ? r : { value: r.value, shown: r.shown };
    }
    if (type === 'pincode') {
      const d = parseSpokenNumber(text).digits;
      if (!d) return { error: 'noDigits' };
      if (d.length !== 6) return { error: 'lengthWrong', vars: { n: d.length, m: 6 } };
      return { value: d, shown: d };
    }
    if (type === 'email') {
      const v = String(text).toLowerCase().replace(/\s+at\s+/g, '@').replace(/\s+dot\s+/g, '.').replace(/\s+/g, '');
      if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(v)) return { error: 'emailInvalid' };
      return { value: v, shown: v };
    }
    return { error: 'convertFailed' };
  }

  function confirmSave() {
    if (!D.editing || !D.pending) return;
    saveMany([{ kind: D.editing, item: D.pending }]);
    D.editing = null;
    D.pending = null;
    render();
  }

  function remove(kind) {
    const d = load();
    delete d.items[kind];
    save(d);
    if (D.editing === kind) { stop(); D.editing = null; }
    render();
  }

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function button(cls, text, onClick, key) {
    const b = el('button', cls, text);
    b.type = 'button';
    if (key) b.dataset.key = key;
    b.addEventListener('click', onClick);
    return b;
  }

  function shownFor(item) {
    if (!item) return '';
    if (item.said) return item.said + (item.shown && item.shown !== item.said ? '  ·  ' + item.shown : '');
    return item.shown || item.value || '';
  }

  function render() {
    if (st.screen === 'home') { renderHome(); return; }
    if (st.screen !== 'details') return;
    const lang = speakLang();
    const sel = $('details-lang');
    if (!sel.options.length) {
      for (const l of LANGUAGES) {
        const o = document.createElement('option');
        o.value = l.code;
        o.textContent = l.native + ' · ' + l.english;
        sel.append(o);
      }
    }
    sel.value = lang;
    const saved = items();
    const list = $('details-list');
    list.textContent = '';
    for (const k of KINDS) {
      const item = saved[k.kind];
      const li = el('li', 'det-card' + (D.editing === k.kind ? ' editing' : ''));
      li.dataset.kind = k.kind;
      const head = el('div', 'det-head');
      const text = el('div', 'det-text');
      text.append(el('span', 'det-label', t(k.label)));
      const value = el('span', 'det-value' + (item ? '' : ' empty'), item ? shownFor(item) : t('detNotSaved'));
      if (item && item.said) value.lang = A.scriptLang(item.lang || lang);
      text.append(value);
      head.append(text);
      if (D.editing !== k.kind) head.append(button('btn btn-ghost det-edit', item ? t('detChange') : t('detAdd'), () => startEdit(k.kind), 'edit'));
      li.append(head);
      if (D.editing === k.kind) li.append(editor(k, item));
      list.append(li);
    }
    $('btn-details-clear').hidden = !Object.keys(saved).length;
    $('btn-details-clear').textContent = t(D.clearArmed ? 'detClearConfirm' : 'detClear');
    $('btn-details-clear').classList.toggle('armed', D.clearArmed);
  }

  function editor(k, item) {
    const box = el('div', 'det-editor');
    const q = el('p', 'det-ask', t(k.ask));
    box.append(q);
    if (D.stage === 'confirm' && D.pending) {
      const card = el('div', 'answer-card');
      card.append(el('span', 'answer-label', t('detWillSave')));
      const v = el('p', 'answer-value', D.pending.said || D.pending.shown);
      if (D.pending.said) v.lang = A.scriptLang(D.pending.lang);
      card.append(v);
      if (D.pending.said && D.pending.shown && D.pending.shown !== D.pending.said) card.append(el('p', 'det-en', D.pending.shown));
      const two = el('div', 'two-buttons');
      two.append(button('btn btn-ghost', t('noChange'), () => startEdit(k.kind), 'no'));
      two.append(button('btn btn-success', t('detSave'), confirmSave, 'save'));
      card.append(two);
      box.append(card);
      return box;
    }
    if (k.type === 'gender') {
      const choices = el('div', 'choice-list');
      for (const g of GENDERS) {
        choices.append(button('option-btn', t('gender_' + g), () => {
          saveMany([{ kind: 'gender', item: { value: g, shown: t('gender_' + g) } }]);
          D.editing = null;
          render();
        }, g));
      }
      box.append(choices);
    } else {
      if (D.feedback) box.append(el('p', 'fill-feedback error', fmt(D.feedback, D.feedbackVars)));
      if (D.converting) box.append(el('p', 'fill-feedback', t('detChecking')));
      if (st.micAvailable && k.type !== 'email') {
        const mic = button('btn btn-primary btn-block det-mic', D.listening ? '■ ' + t('tapToFinish') : '🎙 ' + t('detSpeak'), () => {
          if (D.listening) vm.finishListening(); else listen();
        }, 'mic');
        mic.classList.toggle('listening', D.listening);
        box.append(mic);
      }
      const form = el('form', 'fill-type');
      form.autocomplete = 'off';
      const input = el('input', 'det-input');
      input.type = k.type === 'email' ? 'email' : 'text';
      input.inputMode = k.type === 'phone' || k.type === 'pincode' ? 'numeric' : k.type === 'email' ? 'email' : 'text';
      input.placeholder = t('typeHere');
      input.lang = A.scriptLang(speakLang());
      const done = el('button', 'btn btn-primary', t('done'));
      done.type = 'submit';
      form.append(input, done);
      form.addEventListener('submit', (e) => { e.preventDefault(); const v = input.value.trim(); if (v) onSaid(v); });
      box.append(form);
    }
    const row = el('div', 'det-row');
    row.append(button('link-btn', t('detCancel'), () => { stop(); D.editing = null; render(); }, 'cancel'));
    if (item) row.append(button('link-btn danger', t('detDelete'), () => remove(k.kind), 'delete'));
    box.append(row);
    return box;
  }

  function renderHome() {
    const n = Object.keys(items()).length;
    const desc = $('home-details-desc');
    if (desc) desc.textContent = n ? fmt('detCount', { n }) : t('homeDetailsDesc');
  }

  $('details-lang').addEventListener('change', (e) => {
    const d = load();
    d.lang = e.target.value;
    save(d);
    stop();
    render();
  });
  $('btn-details-clear').addEventListener('click', () => {
    if (!D.clearArmed) { D.clearArmed = true; render(); return; }
    save({ items: {}, lang: load().lang });
    D.clearArmed = false;
    D.editing = null;
    render();
  });
  $('btn-home-details').addEventListener('click', open);

  window.Details = { open, stop, render, renderHome, hasAny, items, matchKind, valueFor, fromForm, saveMany, KINDS };
})();
