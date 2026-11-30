// VaaniForm — is this message a fraud? An SMS, WhatsApp or email message, checked by Sarvam
// and explained in your language.
//
// 1. Two ways in: a screenshot of the message, or paste its text (or try a sample).
// 2. Sarvam says whether it looks like a fraud, why, and what to do. It is read aloud.
// 3. If it looks like a fraud: "Who sent you this message?" Each answer gives its own advice.
//
// Never "safe": at most "no signs of fraud", because a clever fraud can be missed.
// Pasted text has its long numbers and OTPs hidden before it is sent. A screenshot is sent only
// after you agree. Nothing is saved, and the screenshot is deleted when you leave.

(function () {
  const A = window.App;
  const $ = A.$;
  const st = A.state;
  const vm = A.voiceManager;
  const t = A.t;

  const fresh = () => ({
    stage: 'pick',         // pick | paste | photo | checking | done | error
    from: 'home',          // where it was opened from: 'home' or 'paper'
    text: '', photoUrl: null, source: null,
    result: null, who: null, run: 0,
  });
  let M = fresh();

  // Fictional samples, as they would arrive on a phone.
  const SAMPLES = {
    kyc: 'From: +91 98765 43210\nDear Customer, your bank account will be BLOCKED TODAY. Update your KYC now: http://kyc-update-now.in\nOur officer will call you. Share the OTP sent to your phone to stop the block.',
    prize: 'From: +91 91234 56780 (WhatsApp)\nCongratulations!! Your mobile number has WON Rs 25,00,000 in the Lucky Draw 2026. To get your prize money, pay a processing fee of Rs 4,999 today. Send your bank details to this number.',
    alert: 'From: DM-DEMOBK\nRs 500.00 debited from A/c XX4521 on 30-11-26 at DEMO MART. Avl Bal Rs 12,340.00. Not you? Call 1800-000-0000 - Demo Gramin Bank',
  };

  // Long numbers (Aadhaar, PAN, accounts, cards) and OTPs or PINs are hidden before sending.
  const hide = (s) => window.Paper.mask(s)
    .replace(/((?:otp|pin|code|password|पासवर्ड|ओटीपी|ఓటీపీ|పిన్)[^\d.\n]{0,12}?)(\d{4,8})\b/gi, (m, a, d) => a + 'X'.repeat(d.length))
    .replace(/\b(\d{4,8})\b(?=[^\n]{0,30}\b(?:is your|is the)\b[^\n]{0,20}\b(?:otp|code|pin)\b)/gi, (m) => 'X'.repeat(m.length));

  // ---------- Opening and leaving ----------

  function deletePhoto() {
    if (M.source) M.source.src = '';
    if (M.photoUrl) URL.revokeObjectURL(M.photoUrl);
    M.source = null; M.photoUrl = null;
    $('msg-file').value = '';
    $('msg-preview').textContent = '';
  }

  function stop() {
    M.run++;
    vm.stopSpeaking();
  }

  function open(from) {
    stop();
    deletePhoto();
    M = fresh();
    M.from = from === 'paper' ? 'paper' : 'home';
    $('msg-text').value = '';
    A.show('message');
  }

  function leave() {
    stop();
    deletePhoto();
    const from = M.from;
    M = fresh();
    M.from = from;
    $('msg-text').value = '';
  }

  function toPick() {
    stop();
    deletePhoto();
    M.stage = 'pick'; M.result = null; M.who = null;
    render();
  }

  function goBack() {
    if (M.stage === 'pick') {
      const from = M.from;
      leave();
      if (from === 'paper') window.Paper.open(); else A.goHome();
      return;
    }
    if (M.stage === 'done' || M.stage === 'error') { stop(); M.stage = M.photoUrl ? 'photo' : 'paste'; M.result = null; M.who = null; render(); return; }
    toPick();
  }

  // ---------- The two ways in ----------

  function openPaste(sample) {
    stop();
    deletePhoto();
    M.stage = 'paste'; M.result = null; M.who = null;
    if (sample) $('msg-text').value = SAMPLES[sample];
    render();
    if (!sample) $('msg-text').focus();
  }

  async function pasteFromClipboard() {
    try {
      const text = await navigator.clipboard.readText();
      if (text) { $('msg-text').value = text; return; }
    } catch (e) { /* not allowed: long-press the box and choose Paste */ }
    $('msg-text').focus();
    A.showNotice('msgPasteHelp');
  }

  async function loadFile(file) {
    if (!file) return;
    deletePhoto();
    M.photoUrl = URL.createObjectURL(file);
    const img = new Image();
    img.src = M.photoUrl;
    try { await img.decode(); } catch (e) { deletePhoto(); A.showNotice('readFailed'); return; }
    M.source = img;
    M.stage = 'photo';
    const box = $('msg-preview');
    box.textContent = '';
    const shown = document.createElement('img');
    shown.src = M.photoUrl;
    shown.alt = '';
    box.append(shown);
    render();
  }

  // ---------- Checking ----------

  async function check() {
    const usePhoto = M.stage === 'photo' && M.source;
    const text = usePhoto ? '' : hide($('msg-text').value.trim());
    if (!usePhoto && !text) { $('msg-text').focus(); return; }
    const run = ++M.run;
    vm.stopSpeaking();
    M.stage = 'checking';
    M.result = null; M.who = null;
    M.sentPhoto = Boolean(usePhoto);
    render();
    if (!sarvamReady()) { A.showNotice('needSarvam'); M.stage = 'error'; render(); return; }
    let r;
    try {
      r = await sarvamCheckMessage(usePhoto ? { image: 'data:image/jpeg;base64,' + photoToJpegBase64(M.source, 1600, 0.85) } : { text }, st.ui);
    } catch (err) {
      console.warn(err);
      if (run !== M.run) return;
      if (err && (err.status === 401 || err.status === 403)) A.showNotice('sttBadKey');
      else if (err && err.status === 402) A.showNotice('sarvamNoCredits');
      M.stage = 'error';
      render();
      return;
    }
    if (run !== M.run) return;
    if (!r || !r.readable || !r.what) { M.stage = 'error'; render(); return; }
    const mask = window.Paper.mask;
    M.result = {
      verdict: ['fraud', 'suspicious', 'no_signs'].includes(r.verdict) ? r.verdict : 'suspicious',
      what: mask(r.what), from: mask(r.claims_from),
      reasons: (r.reasons || []).map(mask).filter(Boolean).slice(0, 4),
      action: mask(r.action),
    };
    M.stage = 'done';
    render();
    if (autoRead()) readAloud();
  }
  const autoRead = () => new URLSearchParams(location.search).get('voice') !== 'off';
  const risky = () => M.result && M.result.verdict !== 'no_signs';
  const VERDICT = { fraud: ['🚨', 'msgFraud'], suspicious: ['⚠️', 'msgSuspicious'], no_signs: ['🔍', 'msgNoSigns'] };
  const WHO = { bank: 'msgAdviceBank', unknown: 'msgAdviceUnknown', known: 'msgAdviceKnown', dontknow: 'msgAdviceDontKnow' };

  // ---------- Reading aloud, "who sent it?", WhatsApp ----------

  function readAloud() {
    const r = M.result;
    if (!r) return;
    const say = window.Paper.sayable;
    const lines = [t(VERDICT[r.verdict][1]), r.what, ...r.reasons, r.action ? t('paperDoThis') + ': ' + r.action : '',
      r.verdict === 'no_signs' ? t('msgNoSignsNote') : t('msgWhoAsk')]
      .filter(Boolean).map((s) => ({ say: say(s), lang: st.ui }));
    vm.speak(lines, { force: true });
  }

  function answerWho(who) {
    M.who = who;
    render();
    vm.speak([{ say: t(WHO[who]), lang: st.ui }], { force: true });
    const advice = $('msg-who-advice');
    if (advice.scrollIntoView) advice.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  function shareText() {
    const r = M.result;
    const out = [VERDICT[r.verdict][0] + ' ' + t(VERDICT[r.verdict][1]), '', '📩 ' + r.what + (r.from ? ' — ' + r.from : '')];
    if (r.reasons.length) out.push('', ...r.reasons.map((s) => '• ' + s));
    if (r.action) out.push('', '✅ ' + t('paperDoThis') + ': ' + r.action);
    if (!M.sentPhoto && $('msg-text').value.trim()) out.push('', '— ' + t('msgTheMessage') + ' —', hide($('msg-text').value.trim()).slice(0, 700));
    out.push('', '— VaaniForm');
    return out.join('\n');
  }

  // ---------- Rendering ----------

  function render() {
    if (st.screen !== 'message') return;
    const s = M.stage;
    $('msg-text').placeholder = t('msgPastePlaceholder');
    $('msg-pick').hidden = s !== 'pick';
    $('msg-paste').hidden = s !== 'paste';
    $('msg-photo').hidden = s !== 'photo';
    $('msg-checking').hidden = s !== 'checking';
    $('msg-error').hidden = s !== 'error';
    $('msg-result').hidden = s !== 'done';
    const r = M.result;
    if (s !== 'done' || !r) return;
    const lang = A.scriptLang(st.ui);
    $('msg-result').lang = lang;
    const v = $('msg-verdict');
    v.dataset.verdict = r.verdict;
    $('msg-verdict-icon').textContent = VERDICT[r.verdict][0];
    $('msg-verdict-title').textContent = t(VERDICT[r.verdict][1]);
    $('msg-what').textContent = r.what;
    $('msg-claims').hidden = !r.from;
    $('msg-claims').textContent = A.fmt('msgClaims', { from: r.from });
    const ul = $('msg-reasons');
    ul.textContent = '';
    for (const x of r.reasons) { const li = document.createElement('li'); li.textContent = x; ul.append(li); }
    $('msg-why').hidden = !r.reasons.length;
    $('msg-action').hidden = !r.action;
    $('msg-action-text').textContent = r.action;
    $('msg-safe-note').hidden = risky();
    $('msg-who').hidden = !risky();
    $('msg-1930').hidden = !risky();
    document.querySelectorAll('[data-msg-who]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.msgWho === M.who)));
    $('msg-who-advice').hidden = !M.who;
    $('msg-who-advice').textContent = M.who ? t(WHO[M.who]) : '';
  }

  // ---------- Wiring ----------

  $('msg-file').addEventListener('change', (e) => loadFile(e.target.files && e.target.files[0]));
  $('btn-msg-paste-open').addEventListener('click', () => openPaste());
  document.querySelectorAll('[data-msg-sample]').forEach((b) => b.addEventListener('click', () => openPaste(b.dataset.msgSample)));
  $('btn-msg-paste').addEventListener('click', pasteFromClipboard);
  $('btn-msg-check').addEventListener('click', check);
  $('btn-msg-photo-yes').addEventListener('click', check);
  $('btn-msg-photo-no').addEventListener('click', toPick);
  $('btn-msg-again').addEventListener('click', toPick);
  $('btn-msg-listen').addEventListener('click', readAloud);
  $('btn-msg-whatsapp').addEventListener('click', () => A.sendWhatsApp(shareText()));
  document.querySelectorAll('[data-msg-who]').forEach((b) => b.addEventListener('click', () => answerWho(b.dataset.msgWho)));
  $('btn-msg-another').addEventListener('click', () => { $('msg-text').value = ''; toPick(); });
  $('btn-msg-done').addEventListener('click', () => A.goHome());
  window.addEventListener('pagehide', deletePhoto);

  window.Message = { open, render, leave, goBack, hide, shareText, SAMPLES, get state() { return M; } };
})();
