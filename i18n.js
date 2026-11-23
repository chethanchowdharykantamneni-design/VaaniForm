// VaaniForm — all spoken and shown lines, per language.

const I18N = {
  // Order used when speaking the language question and when trying recognition.
  order: ['hi', 'te', 'en'],

  // BCP-47 codes for speechSynthesis and SpeechRecognition.
  speechCode: { hi: 'hi-IN', te: 'te-IN', en: 'en-IN' },

  nativeName: { hi: 'हिन्दी', te: 'తెలుగు', en: 'English' },

  askLanguage: {
    hi: 'आप कौन सी भाषा बोलते हैं?',
    te: 'మీరు ఏ భాష మాట్లాడతారు?',
    en: 'Which language do you speak?',
  },

  languageSelected: {
    hi: 'हिन्दी चुनी गई।',
    te: 'తెలుగు ఎంచుకోబడింది.',
    en: 'English selected.',
  },

  // Words that mean each language, as speech recognition may write them
  // in any of the three scripts. Matched in lower case.
  languageWords: {
    hi: ['hindi', 'हिंदी', 'हिन्दी', 'హిందీ', 'హింది'],
    te: ['telugu', 'telegu', 'तेलुगु', 'तेलुगू', 'तेलगु', 'तेलगू', 'तेलु', 'तेलग', 'తెలుగు'],
    en: ['english', 'inglish', 'इंग्लिश', 'अंग्रेजी', 'अंग्रेज़ी', 'ఇంగ్లీష్', 'ఇంగ్లిష్', 'ఇంగ్లీషు', 'ఆంగ్లం'],
  },

  // Spoken before listening again in the next language.
  sayAgain: {
    hi: 'कृपया फिर से बोलें।',
    te: 'దయచేసి మళ్ళీ చెప్పండి.',
    en: 'Please say it again.',
  },

  // Shown before a language is chosen, so these appear in all three languages.
  notUnderstood: {
    hi: 'समझ नहीं आया। फिर से बोलें या बटन दबाएँ।',
    te: 'అర్థం కాలేదు. మళ్ళీ చెప్పండి లేదా బటన్ నొక్కండి.',
    en: 'I did not understand. Say it again or tap a button.',
  },

  micUnavailable: {
    hi: 'माइक्रोफ़ोन उपलब्ध नहीं है। कृपया बटन दबाएँ।',
    te: 'మైక్రోఫోన్ అందుబాటులో లేదు. దయచేసి బటన్ నొక్కండి.',
    en: 'The microphone is not available. Please tap a button.',
  },

  needsInternet: {
    hi: 'आवाज़ पहचानने के लिए इंटरनेट चाहिए। कृपया बटन दबाएँ।',
    te: 'మాట గుర్తించడానికి ఇంటర్నెట్ కావాలి. దయచేసి బటన్ నొక్కండి.',
    en: 'Voice input needs an internet connection. Please tap a button.',
  },

  // ---------- Microphone status (under the mic button) ----------

  tapToSpeak: { hi: 'बोलने के लिए दबाएँ', te: 'మాట్లాడటానికి నొక్కండి', en: 'Tap to speak' },
  listening: { hi: 'सुन रहा हूँ…', te: 'వింటున్నాను…', en: 'Listening…' },
  wait: { hi: 'रुकिए…', te: 'ఆగండి…', en: 'Wait…' },
  micOff: { hi: 'माइक बंद है', te: 'మైక్ ఆఫ్‌లో ఉంది', en: 'Microphone off' },

  // ---------- Start ----------

  askTask: {
    hi: 'आप क्या करना चाहते हैं?',
    te: 'మీరు ఏమి చేయాలనుకుంటున్నారు?',
    en: 'What would you like to do?',
  },
  taskNotUnderstood: {
    hi: 'इस डेमो में मैं बिजली का बिल भरने में मदद कर सकता हूँ। कहिए: मेरा बिजली का बिल भरना है।',
    te: 'ఈ డెమోలో నేను కరెంట్ బిల్లు కట్టడానికి సహాయం చేయగలను. ఇలా చెప్పండి: నా కరెంట్ బిల్లు కట్టాలి.',
    en: 'In this demo I can help you pay your electricity bill. Please say: pay my electricity bill.',
  },
  taskButton: { hi: 'बिजली बिल भरें', te: 'కరెంట్ బిల్లు కట్టండి', en: 'Pay electricity bill' },
  // Words that mean "electricity bill", in any script. Matched in lower case.
  taskWords: [
    'bill', 'electricity', 'electric', 'current', 'power',
    'बिल', 'बिजली', 'करंट', 'करेंट',
    'బిల్లు', 'బిల్', 'కరెంట్', 'కరెంటు', 'విద్యుత్',
  ],
  formOpened: {
    hi: 'डेमो पावर बोर्ड का बिजली बिल फ़ॉर्म खुल गया है।',
    te: 'డెమో పవర్ బోర్డ్ కరెంట్ బిల్లు ఫారం తెరిచాను.',
    en: 'I have opened the Demo Power Board electricity bill form.',
  },

  // ---------- Form ----------

  formTitle: {
    hi: 'डेमो पावर बोर्ड — बिजली बिल',
    te: 'డెమో పవర్ బోర్డ్ — కరెంట్ బిల్లు',
    en: 'Demo Power Board — Electricity bill',
  },
  fieldName: { hi: 'नाम', te: 'పేరు', en: 'Name' },
  fieldConsumer: { hi: 'कंज़्यूमर नंबर', te: 'కన్స్యూమర్ నంబర్', en: 'Consumer number' },
  fieldMobile: { hi: 'मोबाइल नंबर', te: 'మొబైల్ నంబర్', en: 'Mobile number' },

  askName: { hi: 'आपका नाम क्या है?', te: 'మీ పేరు ఏమిటి?', en: 'What is your name?' },
  askConsumer: {
    hi: 'कृपया अपना 10 अंकों का कंज़्यूमर नंबर बोलें।',
    te: 'దయచేసి మీ 10 అంకెల కన్స్యూమర్ నంబర్ చెప్పండి.',
    en: 'Please say your 10-digit consumer number.',
  },
  askMobile: {
    hi: 'कृपया अपना 10 अंकों का मोबाइल नंबर बोलें। यह 6, 7, 8 या 9 से शुरू होता है।',
    te: 'దయచేసి మీ 10 అంకెల మొబైల్ నంబర్ చెప్పండి. ఇది 6, 7, 8 లేదా 9తో మొదలవుతుంది.',
    en: 'Please say your 10-digit mobile number. It starts with 6, 7, 8 or 9.',
  },
  consumerInvalid: {
    hi: 'यह 10 अंकों का नंबर नहीं है। कृपया फिर से बोलें।',
    te: 'ఇది 10 అంకెల నంబర్ కాదు. దయచేసి మళ్ళీ చెప్పండి.',
    en: 'That is not a 10-digit number. Please say it again.',
  },
  mobileInvalid: {
    hi: 'मोबाइल नंबर 10 अंकों का होता है और 6, 7, 8 या 9 से शुरू होता है। कृपया फिर से बोलें।',
    te: 'మొబైల్ నంబర్‌లో 10 అంకెలు ఉంటాయి, అది 6, 7, 8 లేదా 9తో మొదలవుతుంది. దయచేసి మళ్ళీ చెప్పండి.',
    en: 'A mobile number has 10 digits and starts with 6, 7, 8 or 9. Please say it again.',
  },

  // ---------- Confirmation ----------

  iHeard: { hi: 'मैंने सुना:', te: 'నేను విన్నది:', en: 'I heard:' },
  isRight: { hi: 'क्या यह सही है?', te: 'ఇది సరైనదేనా?', en: 'Is this right?' },
  sayYesNo: {
    hi: 'कृपया हाँ या नहीं बोलें।',
    te: 'దయచేసి అవును లేదా కాదు అని చెప్పండి.',
    en: 'Please say yes or no.',
  },
  okay: { hi: 'ठीक है।', te: 'సరే.', en: 'Okay.' },
  yes: { hi: 'हाँ', te: 'అవును', en: 'Yes' },
  no: { hi: 'नहीं', te: 'కాదు', en: 'No' },
  // Matched as whole words, in any script, so mixed speech works.
  // "No" words are checked first, so "सही नहीं" counts as no.
  yesWords: [
    'yes', 'yeah', 'yep', 'correct', 'right', 'ok', 'okay',
    'हाँ', 'हां', 'हा', 'जी', 'सही', 'ठीक', 'बिल्कुल', 'haan', 'han',
    'అవును', 'ఔను', 'సరే', 'సరి', 'సరైనది', 'సరైనదే', 'కరెక్ట్',
  ],
  noWords: [
    'no', 'nope', 'not', 'wrong', 'incorrect',
    'नहीं', 'नही', 'ना', 'गलत', 'nahi', 'nahin',
    'కాదు', 'లేదు', 'వద్దు', 'తప్పు',
  ],

  detailsFilled: {
    hi: 'धन्यवाद। आपका नाम, कंज़्यूमर नंबर और मोबाइल नंबर भर दिया गया है।',
    te: 'ధన్యవాదాలు. మీ పేరు, కన్స్యూమర్ నంబర్, మొబైల్ నంబర్ నింపబడ్డాయి.',
    en: 'Thank you. Your name, consumer number and mobile number are filled in.',
  },

  // Digit words used when reading a number back, one digit at a time.
  digitWords: {
    hi: ['शून्य', 'एक', 'दो', 'तीन', 'चार', 'पाँच', 'छह', 'सात', 'आठ', 'नौ'],
    te: ['సున్నా', 'ఒకటి', 'రెండు', 'మూడు', 'నాలుగు', 'ఐదు', 'ఆరు', 'ఏడు', 'ఎనిమిది', 'తొమ్మిది'],
    en: ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'],
  },
};

// Join one line from every language, for messages shown before a language is chosen.
function allLanguages(key) {
  return I18N.order.map((l) => I18N[key][l]).join(' · ');
}

// ---------- Names in English letters ----------
// A simple letter-by-letter map from Devanagari or Telugu to English letters.
// It gives a readable spelling, not a perfect one (राम → Ram, రాము → Ramu).

const TRANSLIT = {
  consonants: {
    'क': 'k', 'ख': 'kh', 'ग': 'g', 'घ': 'gh', 'ङ': 'n',
    'च': 'ch', 'छ': 'chh', 'ज': 'j', 'झ': 'jh', 'ञ': 'n',
    'ट': 't', 'ठ': 'th', 'ड': 'd', 'ढ': 'dh', 'ण': 'n',
    'त': 't', 'थ': 'th', 'द': 'd', 'ध': 'dh', 'न': 'n',
    'प': 'p', 'फ': 'ph', 'ब': 'b', 'भ': 'bh', 'म': 'm',
    'य': 'y', 'र': 'r', 'ऱ': 'r', 'ल': 'l', 'ळ': 'l', 'व': 'v',
    'श': 'sh', 'ष': 'sh', 'स': 's', 'ह': 'h',
    '': 'gy',            // ज्ञ, replaced before mapping
  },
  withNukta: { 'क': 'q', 'ख': 'kh', 'ग': 'gh', 'ज': 'z', 'फ': 'f', 'ड': 'r', 'ढ': 'rh' },
  vowels: {
    'अ': 'a', 'आ': 'a', 'इ': 'i', 'ई': 'i', 'उ': 'u', 'ऊ': 'u', 'ऋ': 'ri',
    'ए': 'e', 'ऎ': 'e', 'ऐ': 'ai', 'ओ': 'o', 'ऒ': 'o', 'औ': 'au',
  },
  signs: {
    'ा': 'a', 'ि': 'i', 'ी': 'i', 'ु': 'u', 'ू': 'u', 'ृ': 'ri',
    'े': 'e', 'ॆ': 'e', 'ै': 'ai', 'ो': 'o', 'ॊ': 'o', 'ौ': 'au',
  },
  marks: { 'ं': 'n', 'ँ': 'n', 'ः': 'h' },
  virama: '्',
  nukta: '़',
};

function translitWord(word) {
  const isTelugu = /[ఀ-౿]/.test(word);
  // Telugu letters sit at the same positions as Devanagari, 0x300 higher.
  let w = word.normalize('NFC').replace(/[ఀ-౿]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x300));
  w = w.replace(/ज्ञ/g, '');

  const chars = Array.from(w);
  let out = '';
  let syllables = 0;
  let endsWithInherentA = false;

  for (let i = 0; i < chars.length; i++) {
    const c = chars[i];
    endsWithInherentA = false;
    if (TRANSLIT.consonants[c]) {
      let sound = TRANSLIT.consonants[c];
      if (chars[i + 1] === TRANSLIT.nukta) { sound = TRANSLIT.withNukta[c] || sound; i++; }
      const next = chars[i + 1];
      if (next === TRANSLIT.virama) { out += sound; i++; continue; }
      syllables++;
      if (TRANSLIT.signs[next]) { out += sound + TRANSLIT.signs[next]; i++; continue; }
      out += sound + 'a';
      endsWithInherentA = true;
    } else if (TRANSLIT.vowels[c]) {
      syllables++;
      out += TRANSLIT.vowels[c];
    } else if (TRANSLIT.marks[c]) {
      out += TRANSLIT.marks[c];
    } else if (/[ऀ-ॿ]/.test(c)) {
      // Other Devanagari or Telugu signs: skip rather than print junk.
    } else {
      out += c;
    }
  }

  // Hindi drops the final "a" sound (राम → Ram); Telugu keeps its endings.
  if (!isTelugu && endsWithInherentA && syllables > 1) out = out.slice(0, -1);
  return out;
}

function toEnglishLetters(text) {
  return String(text || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => {
      const latin = translitWord(w);
      return latin.charAt(0).toUpperCase() + latin.slice(1);
    })
    .join(' ');
}
