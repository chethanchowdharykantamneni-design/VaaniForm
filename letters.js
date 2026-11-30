// VaaniForm — write a letter by speaking (to a bank manager, a school, a panchayat …).
//
// 1. Choose what the letter is for.   (letter-type)
// 2. The same one-question-at-a-time screens as a form (formfill.js), in your language.
// 3. The letter, always in English (accepted by banks and offices everywhere), in its proper
//    format: your answers go in their places. It is also read back in your own language.
//
// The account number is heard by the phone only (never sent to Sarvam), masked on screen and
// in the read-back, and written in full only on the printed letter.

(function () {
  const A = window.App;
  const $ = A.$;
  const fill = (text, vars) => text.replace(/\{(\w+)\}/g, (_, k) => (vars[k] == null ? '' : vars[k]));
  const all = (key) => Object.fromEntries(LANGUAGE_CODES.map((l) => [l, t0(key, l)]));

  // One question. Labels come from the app's words, in every language.
  const q = (id, type, key, extra = {}) => ({ id, type, labelKey: key, required: true, ...extra });
  const choice = (id, key, optionKeys) => q(id, 'choice', key, { optionKeys });
  const BANK = [q('bank', 'address', 'lqBank', { noSaved: true }), q('branch', 'address', 'lqBranch', { noSaved: true })];
  const NAME = q('full_name', 'name', 'lqName');
  const ACCOUNT = q('account', 'account', 'lqAccount');
  const ADDRESS = q('address', 'address', 'lqAddress');
  const MOBILE = q('mobile', 'phone', 'lqMobile');

  // Each letter: its questions, and its body from those answers (v), in the letter's words (T).
  const LETTERS = [
    {
      id: 'unfreeze', icon: '🔓', title: 'letUnfreeze', desc: 'letUnfreezeD', subject: 'ltUnfreezeS', bank: true,
      purpose: 'ask the bank to unfreeze (make active again) the writer\'s frozen savings account, so they can use their money; the writer is ready to complete KYC',
      fields: [...BANK, NAME, ACCOUNT, q('reason', 'text', 'lqFrozenWhy', { required: false }), ADDRESS, MOBILE],
      body: (v, T) => [
        T('ltHolder', { name: v.full_name, acc: v.account }) + ' ' + T('ltUnfreeze2'),
        v.reason && T('ltUnfreezeWhy', { reason: v.reason }),
        T('ltUnfreeze3') + ' ' + T('ltUnfreeze4'),
      ],
    },
    {
      id: 'crop', icon: '🌾', title: 'letCrop', desc: 'letCropD', subject: 'ltCropS', bank: true,
      purpose: 'ask the bank to renew the writer\'s crop loan (Kisan Credit Card) for the season and amount given, explaining why the farmer needs it',
      fields: [...BANK, NAME, ACCOUNT, ADDRESS, q('crop', 'text', 'lqCrop'), q('land', 'text', 'lqLand'),
        choice('season', 'lqSeason', ['optKharif', 'optRabi']), q('amount', 'number', 'lqAmount'), q('purpose', 'text', 'lqPurpose'), MOBILE],
      body: (v, T) => [
        T('ltCrop1', { name: v.full_name, acc: v.account }),
        v.crop && v.land && T('ltCrop2', { crop: v.crop, land: v.land }),
        T('ltCrop3', { season: v.season, amount: v.amount }) + (v.purpose ? ' ' + T('ltCropWhy', { purpose: v.purpose }) : ''),
        T('ltCrop4'),
      ],
    },
    {
      id: 'mobile', icon: '📱', title: 'letMobile', desc: 'letMobileD', subject: 'ltMobileS', bank: true,
      purpose: 'ask the bank to change the mobile number linked to the writer\'s account to the new number given, so messages and OTPs come to it',
      fields: [...BANK, NAME, ACCOUNT, q('mobile', 'phone', 'lqNewMobile', { noSaved: true }), ADDRESS],
      body: (v, T) => [
        T('ltHolder', { name: v.full_name, acc: v.account }),
        T('ltMobile2', { mobile: v.mobile }),
        T('ltMobile3'),
      ],
    },
    {
      id: 'atm', icon: '💳', title: 'letAtm', desc: 'letAtmD', subject: 'ltAtmS', bank: true,
      purpose: 'ask the bank to issue a new ATM (debit) card, for the reason given (if the card was lost, also to block the old card at once)',
      fields: [...BANK, NAME, ACCOUNT, choice('why', 'lqAtmWhy', ['optLost', 'optDamaged', 'optExpired']), ADDRESS, MOBILE],
      body: (v, T, idx) => [
        T('ltHolder', { name: v.full_name, acc: v.account }),
        [T('ltAtmLost'), T('ltAtmDamaged'), T('ltAtmExpired')][idx.why] || '',
        T('ltAtm2'),
      ],
    },
    {
      id: 'other', icon: '✉️', title: 'letOther', desc: 'letOtherD', subject: null, bank: false,
      purpose: 'say what the writer wants, as they described it in the facts, and make their request clearly and politely',
      fields: [q('to', 'text', 'lqTo'), q('office', 'address', 'lqOffice', { noSaved: true }), q('subject', 'text', 'lqSubject'),
        q('details', 'text', 'lqDetails'), NAME, ADDRESS, MOBILE],
      body: (v, T) => [v.details, T('ltOther2')],
    },
  ];
  const byId = (id) => LETTERS.find((l) => l.id === id);

  // The questions as a form (formfill.js asks them), written in the letter's language.
  function buildForm(letter, L) {
    return {
      readable: true,
      letter: letter.id,
      title: t0(letter.title, 'en'),
      title_local: all(letter.title),
      form_language: L,
      language: L,
      fields: letter.fields.map((f) => {
        const field = { id: f.id, type: f.type, label: t0(f.labelKey, 'en'), label_local: all(f.labelKey), required: f.required };
        if (f.noSaved) field.noSaved = true;
        if (f.optionKeys) {
          field.options = f.optionKeys.map((k) => t0(k, L));
          field.options_local = Object.fromEntries(LANGUAGE_CODES.map((l) => [l, f.optionKeys.map((k) => t0(k, l))]));
          field.option_words = f.optionKeys.map((k) => LANGUAGE_CODES.map((l) => t0(k, l)));
        }
        return field;
      }),
    };
  }

  // 150000 → 1,50,000 (Indian grouping)
  const rupees = (d) => {
    const s = String(d || '').replace(/\D/g, '');
    if (s.length <= 3) return s;
    return s.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' + s.slice(-3);
  };
  const today = () => { const d = new Date(); return [d.getDate(), d.getMonth() + 1].map((n) => String(n).padStart(2, '0')).join('/') + '/' + d.getFullYear(); };

  // The letter as lines: [{ text, kind }] with kind '' | 'gap' | 'subject' | 'para' | 'sign'.
  // summary: only the subject and the body, to read back.
  function blocks(id, L, { v, idx }, opts = {}) {
    const letter = byId(id);
    const T = (k, vars = {}) => fill(t0(k, L), vars);
    const val = { ...v, amount: rupees(v.amount) };
    // Answers that sit inside a sentence: "I grow paddy on three acres", not "Paddy on Three acres".
    for (const k of ['crop', 'land', 'purpose', 'reason']) {
      if (!val[k]) continue;
      val[k] = String(val[k]).trim().replace(/[.।]+$/, '');
      if (/^[A-Z][a-z]/.test(val[k])) val[k] = val[k].charAt(0).toLowerCase() + val[k].slice(1);
    }
    const ai = opts.ai;
    const withAccount = (s) => String(s).replace(/\{ACCOUNT\}/g, val.account || '');
    const subject = ai && ai.subject ? withAccount(ai.subject) : letter.subject ? T(letter.subject) : val.subject;
    const body = ai ? ai.paragraphs.map(withAccount).filter(Boolean) : letter.body(val, T, idx).filter(Boolean);
    if (opts.summary) return [{ text: T('ltSubject', { s: subject }), kind: 'subject' }, ...body.map((text) => ({ text, kind: 'para' }))];
    const line = (text, kind = '') => ({ text, kind });
    const gap = { text: '', kind: 'gap' };
    return [
      line(T('ltFrom')), line(val.full_name), letter.bank && val.account && line(T('ltAccountLine', { acc: val.account })),
      val.address && line(val.address), val.mobile && line(T('ltMobileLine', { n: val.mobile })),
      gap, line(T('ltDate', { date: today() })), gap,
      line(T('ltTo')),
      ...(letter.bank ? [line(T('ltManager')), line(T('ltBankLine', { bank: val.bank, branch: val.branch }))]
        : [line(T('ltToPerson', { to: val.to })), val.office && line(val.office)]),
      gap, line(T('ltSubject', { s: subject }), 'subject'), gap,
      line(T('ltSir')),
      ...body.map((text) => line(text, 'para')),
      gap, line(T('ltThanks')), line(T('ltYours')), { text: '', kind: 'sign' }, line(T('ltSignature')), line(val.full_name),
    ].filter(Boolean);
  }

  function aiRequest(id, L, own, { v, idx }, form) {
    const letter = byId(id);
    const val = { ...v, amount: v.amount ? '₹' + rupees(v.amount) : '' };
    const facts = [];
    for (const f of form.fields) {
      if (!val[f.id]) continue;
      // Aadhaar, PAN and account numbers never leave the phone, not even masked.
      const a = isSensitive(f) ? '{ACCOUNT}' : f.type === 'choice' ? (f.options[idx[f.id]] || val[f.id]) : val[f.id];
      facts.push({ q: t0(letter.fields.find((x) => x.id === f.id).labelKey, 'en'), a });
    }
    const to = letter.bank ? 'the Branch Manager of ' + (val.bank || 'the bank') + (val.branch ? ', ' + val.branch + ' branch' : '') : (val.to || 'the officer') + (val.office ? ', ' + val.office : '');
    return { letterLang: L, ownLang: own, purpose: letter.purpose, to, facts };
  }

  const plainText = (list) => list.map((b) => b.text).filter(Boolean).join('\n');

  // On screen: the letter on a white page.
  function paperHtml(list, L) {
    const page = document.createElement('div');
    page.className = 'letter-paper';
    page.lang = A.scriptLang(L);
    for (const b of list) {
      const p = document.createElement('p');
      p.className = 'lp-' + (b.kind || 'line');
      p.textContent = b.text;
      page.append(p);
    }
    return page;
  }

  // On paper: an A4 page drawn on a canvas (any script the phone can show), for PDF and print.
  function canvas(list) {
    const W = 1240; const H = 1754; const M = 120;
    const family = getComputedStyle(document.body).fontFamily;
    const c = document.createElement('canvas');
    const ctx = c.getContext('2d');
    const wrap = (text, size, bold) => {
      ctx.font = (bold ? 'bold ' : '') + size + 'px ' + family;
      const out = [];
      for (const para of String(text).split('\n')) {
        let cur = '';
        for (const word of para.split(/\s+/)) {
          const next = cur ? cur + ' ' + word : word;
          if (ctx.measureText(next).width > W - 2 * M && cur) { out.push(cur); cur = word; } else cur = next;
        }
        out.push(cur);
      }
      return out;
    };
    const layout = (size) => {
      const lineH = Math.round(size * 1.55);
      let h = M;
      const rows = [];
      for (const b of list) {
        if (b.kind === 'gap') { h += lineH * 0.6; continue; }
        if (b.kind === 'sign') { h += lineH * 1.6; continue; }
        const bold = b.kind === 'subject';
        if (b.kind === 'para') h += lineH * 0.35;
        for (const l of wrap(b.text, size, bold)) { rows.push({ l, y: h, bold, indent: b.kind === 'para' }); h += lineH; }
      }
      return { rows, h: h + M, size };
    };
    // The largest text that fits on one page.
    let fit = null;
    for (let size = 30; size >= 20; size -= 2) { fit = layout(size); if (fit.h <= H) break; }
    c.width = W;
    c.height = Math.max(H, Math.ceil(fit.h));
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.fillStyle = '#111';
    ctx.textBaseline = 'top';
    for (const r of fit.rows) {
      ctx.font = (r.bold ? 'bold ' : '') + fit.size + 'px ' + family;
      ctx.fillText(r.l, M, r.y);
    }
    return c;
  }

  // ---------- The first screen: what is the letter for? ----------

  // Letters are always written in English; the questions are asked in your language.
  const LETTER_LANG = 'en';
  const choice0 = { busy: false };
  function render() {
    const list = $('letter-types');
    list.textContent = '';
    for (const letter of LETTERS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'letter-type';
      b.dataset.letter = letter.id;
      b.disabled = choice0.busy;
      b.innerHTML = '<span class="lt-icon" aria-hidden="true"></span><span class="lt-words"><span class="lt-name"></span><span class="lt-desc"></span></span><span class="card-go" aria-hidden="true">›</span>';
      b.querySelector('.lt-icon').textContent = letter.icon;
      b.querySelector('.lt-name').textContent = A.t(letter.title);
      b.querySelector('.lt-desc').textContent = A.t(letter.desc);
      b.addEventListener('click', () => start(letter.id));
      list.append(b);
    }
    $('letter-busy').hidden = !choice0.busy;
  }

  async function start(id) {
    if (choice0.busy) return;
    choice0.busy = true;
    render();
    try { await window.FormFill.startLetter(buildForm(byId(id), LETTER_LANG)); } finally { choice0.busy = false; }
  }

  window.Letters = { LETTERS, buildForm, blocks, aiRequest, plainText, paperHtml, canvas, render, rupees, open: () => A.show('letter-type') };
})();
