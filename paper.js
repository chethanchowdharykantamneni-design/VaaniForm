// VaaniForm — read a paper to me: a bill, a notice, a letter or a phone message, explained
// in your language.
//
// 1. Take a photo, or try a sample.                               (paper-upload)
// 2. Agree to send it; Sarvam's vision model reads it and says what it is, what it says,
//    what to do and by when, the important amounts and dates, and warns if it looks like a
//    fraud. It is read aloud. Ask questions about it by voice.     (paper)
// 3. A form can go straight on to Fill a Form; a paper that asks for a reply, to Write a Letter.
//
// The photo is sent only after you agree, and is deleted when you leave. Nothing is saved.
// Aadhaar, PAN, account and card numbers are shown with their last 4 digits only, and never
// read aloud.

(function () {
  const A = window.App;
  const $ = A.$;
  const st = A.state;
  const vm = A.voiceManager;
  const t = A.t;
  const fmt = A.fmt;

  const fresh = () => ({
    source: null, previewSrc: null, photoUrl: null, isSample: false,
    stage: 'ask',          // ask | blurry | reading | done | error
    paper: null,
    qa: [],                // [{ q, a, loading, error }]
    micError: '',
    listening: false,
    run: 0,
  });
  let P = fresh();

  // ---------- Hiding private numbers ----------

  // Aadhaar (12 digits), PAN, and long account or card numbers: last 4 only. 10-digit phone
  // numbers and helplines stay as they are.
  function mask(s) {
    return String(s || '')
      .replace(/\b\d{4}[ -]?\d{4}[ -]?\d{4}\b/g, (m) => 'XXXX XXXX ' + m.replace(/\D/g, '').slice(-4))
      .replace(/\b[A-Z]{5}\d{4}[A-Z]\b/g, (m) => 'XXXXXX' + m.slice(-4))
      .replace(/\b\d{11,19}\b/g, (m) => 'X'.repeat(m.length - 4) + m.slice(-4));
  }
  // Read aloud: masked numbers are not said at all.
  const sayable = (s) => mask(s).replace(/X{3,}[X ]*\d{0,4}/g, '…');

  // ---------- Samples (fictional, in English, for trying it out) ----------

  const SAMPLES = {
    bill: {
      title: 'DEMO POWER DISTRIBUTION LTD (fictional)', sub: 'ELECTRICITY BILL — NOVEMBER 2026',
      lines: [
        'Consumer name: SITA DEVI', 'Service number: 1102 45 678', 'Address: 4-12, Gandhi Nagar, Guntur',
        '', 'Units used (31 Oct – 30 Nov): 142 units', 'Energy charges: Rs 1,130', 'Fixed and other charges: Rs 110',
        'AMOUNT DUE: Rs 1,240', 'DUE DATE: 15-12-2026', '',
        'After the due date, a late fee of Rs 25 is added.', 'If not paid by 29-12-2026, the supply may be disconnected.',
        '', 'Pay at any power office counter, or online.', 'Complaints: call 1912',
      ],
    },
    notice: {
      title: 'DEMO GRAMIN BANK (fictional)', sub: 'Guntur Branch · Ph: 0863-2234567',
      lines: [
        'Date: 20-11-2026', 'To: Smt. Sita Devi', 'Account No.: XXXXXXX4521', '',
        'Subject: Update of KYC details', '',
        'Dear Customer,', 'As per RBI rules, the KYC details of your account are due for update.',
        'Please visit the branch before 31-12-2026 with:', '  1. Aadhaar card', '  2. PAN card', '  3. One passport-size photograph',
        'If the KYC is not updated, transactions in your account may be restricted.', '',
        'Branch Manager', 'Demo Gramin Bank, Guntur',
      ],
    },
    scam: {
      phone: true, title: 'Messages', sub: 'VK-ALERTS',
      lines: [
        'Dear Customer, your bank account will be BLOCKED TODAY.',
        'Update your KYC immediately: http://kyc-update-now.in',
        'Our officer will call you. Share the OTP sent to your phone to stop the block.',
        'Call 98765 43210 now.',
      ],
    },
  };

  function drawSample(kind) {
    const S = SAMPLES[kind];
    const W = 1000; const H = 1300;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d');
    if (S.phone) {
      ctx.fillStyle = '#eef1f5'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, 140);
      ctx.fillStyle = '#111'; ctx.font = 'bold 44px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(S.sub, W / 2, 90);
      ctx.textAlign = 'left';
      ctx.font = '36px sans-serif';
      const bubble = [];
      for (const line of S.lines) bubble.push(...wrap(ctx, line, 760), '');
      const h = bubble.length * 50 + 40;
      ctx.fillStyle = '#fff';
      roundRect(ctx, 60, 220, 840, h, 30); ctx.fill();
      ctx.fillStyle = '#111';
      bubble.forEach((l, k) => ctx.fillText(l, 100, 280 + k * 50));
      ctx.fillStyle = '#667'; ctx.font = '28px sans-serif';
      ctx.fillText('Today 9:41 AM', 70, 200);
      return c;
    }
    ctx.fillStyle = '#fbfaf5'; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#222'; ctx.lineWidth = 3; ctx.strokeRect(20, 20, W - 40, H - 40);
    ctx.fillStyle = '#111'; ctx.textAlign = 'center';
    ctx.font = 'bold 40px sans-serif'; ctx.fillText(S.title, W / 2, 95);
    ctx.font = 'bold 28px sans-serif'; ctx.fillText(S.sub, W / 2, 145);
    ctx.fillRect(60, 175, W - 120, 3);
    ctx.textAlign = 'left';
    let y = 240;
    for (const line of S.lines) {
      const bold = /^[A-Z ]+:/.test(line) || /^Subject/.test(line);
      ctx.font = (bold ? 'bold ' : '') + '30px sans-serif';
      for (const l of wrap(ctx, line, W - 140)) { ctx.fillText(l, 70, y); y += 46; }
      if (!line) y -= 16;
    }
    ctx.font = 'bold 26px sans-serif'; ctx.fillStyle = '#b00';
    ctx.fillText('SAMPLE — NOT A REAL BILL OR NOTICE', 70, H - 60);
    return c;
  }
  function wrap(ctx, text, maxW) {
    if (!text) return [''];
    const out = [];
    let line = '';
    for (const w of text.split(' ')) {
      const next = line ? line + ' ' + w : w;
      if (ctx.measureText(next).width > maxW && line) { out.push(line); line = w; } else line = next;
    }
    out.push(line);
    return out;
  }
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  // ---------- The photo ----------

  function deletePhoto() {
    if (P.source && P.source.tagName === 'IMG') P.source.src = '';
    if (P.photoUrl) URL.revokeObjectURL(P.photoUrl);
    P.source = null; P.previewSrc = null; P.photoUrl = null;
    $('paper-camera').value = '';
    $('paper-file').value = '';
    $('paper-preview').textContent = '';
  }

  function stopVoice() {
    P.run++;
    if (P.listening) { vm.stopListening(); P.listening = false; }
    if (st.listeningWho === 'paper') st.listeningWho = null;
    vm.stopSpeaking();
  }

  function open() {
    stopVoice();
    deletePhoto();
    P = fresh();
    A.show('paper-upload');
  }

  async function loadFile(file) {
    if (!file) return;
    deletePhoto();
    P = fresh();
    P.photoUrl = URL.createObjectURL(file);
    const img = new Image();
    img.src = P.photoUrl;
    try { await img.decode(); } catch (e) { A.showNotice('readFailed'); return; }
    P.source = img;
    P.previewSrc = P.photoUrl;
    P.stage = checkPhotoQuality(img).ok ? 'ask' : 'blurry';
    A.show('paper');
  }

  function useSample(kind) {
    deletePhoto();
    P = fresh();
    const c = drawSample(kind);
    P.source = c;
    P.previewSrc = c.toDataURL('image/jpeg', 0.8);
    P.isSample = true;
    A.show('paper');
    read();   // a fictional sample: nothing private to ask about
  }

  async function read() {
    const run = ++P.run;
    P.stage = 'reading';
    P.qa = [];
    render();
    if (!sarvamReady()) { A.showNotice('needSarvam'); P.stage = 'error'; render(); return; }
    let paper;
    try {
      paper = await sarvamReadPaper('data:image/jpeg;base64,' + photoToJpegBase64(P.source, 1600, 0.85), st.ui);
    } catch (err) {
      console.warn(err);
      if (run !== P.run) return;
      if (err && (err.status === 401 || err.status === 403)) A.showNotice('sttBadKey');
      else if (err && err.status === 402) A.showNotice('sarvamNoCredits');
      P.stage = 'error';
      render();
      return;
    }
    if (run !== P.run) return;
    if (!paper || !paper.readable || !paper.what) { P.stage = 'error'; render(); return; }
    P.paper = {
      what: mask(paper.what), from: mask(paper.from),
      points: (paper.points || []).map(mask).filter(Boolean).slice(0, 6),
      action: mask(paper.action), warning: mask(paper.warning),
      facts: (paper.facts || []).filter((f) => f && f.value).slice(0, 8).map((f) => ({ label: mask(f.label), value: mask(f.value) })),
      is_form: Boolean(paper.is_form), needs_reply: Boolean(paper.needs_reply), content: mask(paper.content),
      deadline: paper.warning ? null : parseDate(paper.deadline), deadline_what: mask(paper.deadline_what),
    };
    P.stage = 'done';
    render();
    if (autoRead()) readAloud();
  }
  const autoRead = () => new URLSearchParams(location.search).get('voice') !== 'off';

  function retake() {
    stopVoice();
    deletePhoto();
    P = fresh();
    A.show('paper-upload');
  }

  // ---------- Reading aloud and questions ----------

  function readAloud() {
    const p = P.paper;
    if (!p) return;
    const lines = [p.warning, p.what + (p.from ? '. ' + fmt('paperFrom', { from: p.from }) : ''), ...p.points, p.action ? t('paperDoThis') + ': ' + p.action : '']
      .filter(Boolean).map((s) => ({ say: sayable(s), lang: st.ui }));
    vm.speak(lines, { force: true });
  }

  async function ask(question) {
    const run = ++P.run;
    const item = { q: question, a: '', loading: true, error: false };
    P.qa.push(item);
    render();
    try {
      item.a = mask(await sarvamAskPaper(question, P.paper, st.ui));
    } catch (e) {
      console.warn(e);
      item.error = true;
    }
    item.loading = false;
    if (run !== P.run) return;
    render();
    if (item.a) vm.speak([{ say: sayable(item.a), lang: st.ui }], { force: true });
    const last = $('paper-qa').lastElementChild;
    if (last && last.scrollIntoView) last.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  async function onMic() {
    if (P.listening) { vm.finishListening(); return; }
    const run = ++P.run;
    vm.stopSpeaking();
    await vm.stopListening();
    if (run !== P.run) return;
    P.micError = '';
    P.listening = true;
    st.listeningWho = 'paper';
    renderMic();
    const res = await vm.listen({ lang: st.ui, free: true });
    if (run !== P.run) return;
    P.listening = false;
    st.listeningWho = null;
    if (res.status === 'ok' && res.text.trim()) { renderMic(); ask(res.text.trim()); return; }
    if (res.status === 'blocked' || res.status === 'unavailable') P.micError = A.micManager.isDenied() ? 'micDenied' : 'micUnavailable';
    else if (res.status !== 'cancelled') P.micError = res.reason === 'sayAgain' ? 'sayAgain' : 'heardNothing';
    renderMic();
  }

  // ---------- Send on WhatsApp ----------

  function shareText() {
    const p = P.paper;
    const out = ['📄 ' + p.what + (p.from ? ' — ' + p.from : '')];
    if (p.warning) out.push('', '⚠️ ' + p.warning);
    if (p.points.length) out.push('', ...p.points.map((s) => '• ' + s));
    if (p.action) out.push('', '✅ ' + t('paperDoThis') + ': ' + p.action);
    if (p.facts.length) out.push('', ...p.facts.map((f) => f.label + ': ' + f.value));
    out.push('', '— VaaniForm');
    return out.join('\n');
  }

  // ---------- Remind me before the last date ----------

  // "15-12-2026" → a Date at noon, or null.
  function parseDate(s) {
    const m = String(s || '').match(/(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/);
    if (!m) return null;
    const d = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]), 12);
    return d.getMonth() === Number(m[2]) - 1 ? d : null;
  }
  const dmy = (d) => String(d.getDate()).padStart(2, '0') + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + d.getFullYear();
  const ymd = (d) => d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
  const today = () => { const d = new Date(); d.setHours(12, 0, 0, 0); return d; };

  // The reminder is on the calendar 2 days before the last date (or today, if that is sooner).
  function reminder() {
    const p = P.paper;
    if (!p || !p.deadline || p.deadline < today()) return null;
    const on = new Date(p.deadline.getTime() - 2 * 86400000);
    const day = on < today() ? today() : on;
    const title = (p.deadline_what || p.what) + ' — ' + dmy(p.deadline);
    const details = [p.what + (p.from ? ' — ' + p.from : ''), p.action].filter(Boolean).join('\n');
    return { day, title, details, deadline: p.deadline };
  }

  // A calendar file (iPhone: "Add to Calendar"), with an alert at 9 in the morning.
  function ics(r) {
    const esc = (s) => String(s).replace(/\\/g, '\\\\').replace(/[,;]/g, (c) => '\\' + c).replace(/\n/g, '\\n');
    const next = new Date(r.day.getTime() + 86400000);
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
    return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//VaaniForm//EN', 'BEGIN:VEVENT',
      'UID:' + ymd(r.day) + '-' + Math.random().toString(36).slice(2) + '@vaaniform', 'DTSTAMP:' + stamp,
      'DTSTART;VALUE=DATE:' + ymd(r.day), 'DTEND;VALUE=DATE:' + ymd(next),
      'SUMMARY:' + esc(r.title), 'DESCRIPTION:' + esc(r.details),
      'BEGIN:VALARM', 'TRIGGER:PT9H', 'ACTION:DISPLAY', 'DESCRIPTION:' + esc(r.title), 'END:VALARM',
      'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');
  }

  // Google Calendar with the reminder filled in (Android and computers).
  function googleLink(r) {
    const next = new Date(r.day.getTime() + 86400000);
    return 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent(r.title) +
      '&dates=' + ymd(r.day) + '/' + ymd(next) + '&details=' + encodeURIComponent(r.details);
  }

  const isIPhone = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  function remind() {
    const r = reminder();
    if (!r) return;
    if (isIPhone()) {
      const url = URL.createObjectURL(new Blob([ics(r)], { type: 'text/calendar' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = 'vaaniform-reminder.ics';
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } else {
      window.open(googleLink(r), '_blank', 'noopener');
    }
    P.reminded = dmy(r.day);
    render();
  }

  // ---------- Leaving ----------

  function leave() {
    stopVoice();
    deletePhoto();
    P = fresh();
  }

  function goBack() {
    if (st.screen === 'paper-upload') { A.goHome(); return; }
    retake();
  }

  // Fill this form: the photo goes on to Fill a Form (already agreed to send it).
  function fillIt() {
    const photo = { source: P.source, previewSrc: P.previewSrc, photoUrl: P.photoUrl };
    P.photoUrl = null;   // Fill a Form deletes it now
    stopVoice();
    P = fresh();
    $('paper-preview').textContent = '';
    window.FormFill.startWithPhoto(photo);
  }

  function writeReply() {
    leave();
    window.Letters.open();
  }

  // ---------- Rendering ----------

  function renderMic() {
    const mic = $('paper-mic');
    if (!mic) return;
    const busy = P.listening && st.sttBusy;
    mic.dataset.state = busy ? 'processing' : P.listening ? 'listening' : P.micError ? 'error' : 'idle';
    mic.setAttribute('aria-pressed', String(P.listening));
    const status = $('paper-mic-status');
    status.classList.toggle('error', Boolean(P.micError));
    status.textContent = busy ? t('understanding') : P.listening ? t('paperListening') : P.micError ? t(P.micError) : t('paperAskHint');
    mic.setAttribute('aria-label', status.textContent);
  }

  function render() {
    if (st.screen !== 'paper') return;
    const lang = A.scriptLang(st.ui);
    const box = $('paper-preview');
    if (P.previewSrc && !box.querySelector('img')) {
      const img = document.createElement('img');
      img.src = P.previewSrc;
      img.alt = '';
      box.append(img);
    }
    $('paper-figure').hidden = P.stage === 'done';
    $('paper-ask').hidden = !(P.stage === 'ask' || P.stage === 'blurry' || P.stage === 'error');
    const msg = $('paper-ask-message');
    msg.textContent = t(P.stage === 'blurry' ? 'blurTip' : P.stage === 'error' ? 'paperFailed' : 'paperSendAsk');
    msg.classList.toggle('error', P.stage !== 'ask');
    $('btn-paper-send').hidden = P.stage === 'error';
    $('btn-paper-send').textContent = t(P.stage === 'blurry' ? 'useAnyway' : 'sendYes');
    $('btn-paper-retake').textContent = t(P.stage === 'ask' ? 'sendNo' : 'retake');
    $('paper-reading').hidden = P.stage !== 'reading';
    $('paper-result').hidden = P.stage !== 'done';
    const p = P.paper;
    if (P.stage !== 'done' || !p) return;
    $('paper-warning').hidden = !p.warning;
    $('paper-warning-text').textContent = p.warning;
    $('paper-what').textContent = p.what;
    $('paper-from').hidden = !p.from;
    $('paper-from').textContent = fmt('paperFrom', { from: p.from });
    const points = $('paper-points');
    points.textContent = '';
    for (const s of p.points) { const li = document.createElement('li'); li.textContent = s; points.append(li); }
    $('paper-action').hidden = !p.action;
    $('paper-action-text').textContent = p.action;
    const facts = $('paper-facts');
    facts.textContent = '';
    for (const f of p.facts) {
      const chip = document.createElement('div');
      chip.className = 'paper-fact';
      const l = document.createElement('span'); l.className = 'pf-label'; l.textContent = f.label;
      const v = document.createElement('span'); v.className = 'pf-value'; v.textContent = f.value;
      chip.append(l, v);
      facts.append(chip);
    }
    facts.hidden = !p.facts.length;
    for (const id of ['paper-result']) $(id).lang = lang;
    const qa = $('paper-qa');
    qa.textContent = '';
    for (const item of P.qa) {
      const q = document.createElement('p'); q.className = 'qa-q'; q.textContent = item.q;
      const a = document.createElement('p');
      a.className = 'qa-a' + (item.error ? ' error' : '');
      a.textContent = item.loading ? t('paperAsking') : item.error ? t('paperAskFailed') : item.a;
      const pair = document.createElement('div'); pair.className = 'qa-pair'; pair.append(q, a);
      qa.append(pair);
    }
    const r = reminder();
    $('btn-paper-remind').hidden = !r;
    if (r) $('btn-paper-remind-text').textContent = fmt('paperRemind', { date: dmy(r.deadline) });
    $('paper-reminded').hidden = !P.reminded;
    $('paper-reminded').textContent = P.reminded ? fmt('paperReminded', { date: P.reminded }) : '';
    $('btn-paper-fill').hidden = !p.is_form;
    $('btn-paper-letter').hidden = !p.needs_reply || p.is_form;
    renderMic();
  }

  // ---------- Wiring ----------

  for (const id of ['paper-camera', 'paper-file']) $(id).addEventListener('change', (e) => loadFile(e.target.files && e.target.files[0]));
  document.querySelectorAll('[data-paper-sample]').forEach((b) => b.addEventListener('click', () => useSample(b.dataset.paperSample)));
  $('btn-paper-send').addEventListener('click', read);
  $('btn-paper-retake').addEventListener('click', retake);
  $('btn-paper-listen').addEventListener('click', readAloud);
  $('paper-mic').addEventListener('click', onMic);
  document.querySelectorAll('[data-paper-q]').forEach((b) => b.addEventListener('click', () => { vm.stopSpeaking(); ask(t(b.dataset.paperQ)); }));
  $('btn-paper-fill').addEventListener('click', fillIt);
  $('btn-paper-whatsapp').addEventListener('click', () => A.sendWhatsApp(shareText()));
  $('btn-paper-remind').addEventListener('click', remind);
  $('btn-paper-letter').addEventListener('click', writeReply);
  $('btn-paper-done').addEventListener('click', () => A.goHome());
  window.addEventListener('pagehide', deletePhoto);

  window.Paper = { open, render, renderMic, leave, goBack, mask, sayable, drawSample, shareText, reminder, ics, googleLink, parseDate, get state() { return P; } };
})();
