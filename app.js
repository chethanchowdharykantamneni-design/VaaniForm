// VaaniForm — Step 1: language screen and mic button (no speech yet).

const state = {
  lang: null,        // 'hi' | 'te' | 'en'
  listening: false,
};

// Temporary per-language confirmation lines. These move to i18n.js later.
const LANG_SELECTED = {
  hi: 'आपने हिन्दी चुनी।',
  te: 'మీరు తెలుగు ఎంచుకున్నారు.',
  en: 'You chose English.',
};

const captionEl = document.getElementById('caption');
const micEl = document.getElementById('mic');
const micStatusEl = document.getElementById('mic-status');
const langButtons = document.querySelectorAll('.choice[data-lang]');

function showCaption(text, lang) {
  captionEl.textContent = text;
  captionEl.lang = lang || 'en';
}

function selectLanguage(lang) {
  state.lang = lang;
  document.documentElement.lang = lang;
  langButtons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lang === lang)));
  showCaption(LANG_SELECTED[lang], lang);
}

function setListening(on) {
  state.listening = on;
  micEl.classList.toggle('listening', on);
  micEl.setAttribute('aria-pressed', String(on));
  micStatusEl.textContent = on ? 'Listening…' : 'Tap to speak';
}

langButtons.forEach((btn) => {
  btn.addEventListener('click', () => selectLanguage(btn.dataset.lang));
});

// No speech yet: the button only toggles the listening look.
micEl.addEventListener('click', () => setListening(!state.listening));
