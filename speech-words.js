// VaaniForm — understanding short spoken replies: yes / no, commands, spelled letters.
// Words are listed as people say them (Latin letters, Devanagari and Telugu script), since
// speech-to-text may return any of these for Hindi, Telugu or Indian English. Yes and no are
// also understood in the other 8 languages.

(function () {
  const YES = [
    'yes', 'yeah', 'yep', 'yup', 'correct', 'right', 'ok', 'okay', 'sure', 'done',
    'haan', 'haa', 'han', 'ha', 'sahi', 'sahi hai', 'theek', 'theek hai', 'thik hai', 'bilkul', 'ji haan',
    'हाँ', 'हां', 'हा', 'सही', 'सही है', 'ठीक', 'ठीक है', 'बिल्कुल', 'जी हाँ', 'जी हां', 'यस', 'ओके', 'करेक्ट',
    'avunu', 'aunu', 'sare', 'sari', 'saraina', 'correct andi',
    'అవును', 'అవునండి', 'సరే', 'సరి', 'సరైనదే', 'కరెక్ట్', 'కరెక్టే', 'ఎస్', 'ఓకే', 'బాగుంది', 'సరిగ్గా ఉంది', 'సరిగ్గానే ఉంది',
    'కరెక్ట్ గా ఉంది', 'correct ga undi', 'sariga undi', 'sarigga undi', 'baagundi', 'bagundi',
    // Tamil, Kannada, Malayalam, Marathi, Bengali, Gujarati, Punjabi, Odia
    'ஆம்', 'ஆமா', 'ஆமாம்', 'சரி', 'சரிதான்', 'ಹೌದು', 'ಸರಿ', 'ಸರಿ ಇದೆ', 'അതെ', 'ശരി', 'ശരിയാണ്',
    'हो', 'होय', 'बरोबर', 'হ্যাঁ', 'হ্যা', 'ঠিক', 'ঠিক আছে', 'હા', 'બરાબર', 'ਹਾਂ', 'ਹਾਂਜੀ', 'ਠੀਕ', 'ਠੀਕ ਹੈ', 'ହଁ', 'ହଁ ଠିକ୍', 'ଠିକ୍',
  ];
  const NO = [
    'no', 'nope', 'wrong', 'not right', 'incorrect',
    'nahin', 'nahi', 'nai', 'na', 'galat', 'galat hai', 'sahi nahi',
    'नहीं', 'नही', 'ना', 'गलत', 'ग़लत', 'गलत है', 'नो',
    'kaadu', 'kadu', 'vaddu', 'tappu', 'కాదు', 'కాదండి', 'వద్దు', 'తప్పు', 'నో',
    'இல்லை', 'இல்ல', 'தவறு', 'ಇಲ್ಲ', 'ಬೇಡ', 'ತಪ್ಪು', 'ഇല്ല', 'വേണ്ട', 'തെറ്റ്',
    'नाही', 'नको', 'चूक', 'না', 'ভুল', 'ના', 'નહીં', 'ખોટું', 'ਨਹੀਂ', 'ਨਾ', 'ਗਲਤ', 'ନା', 'ନାହିଁ', 'ଭୁଲ',
  ];
  // Words that may come with a reply without changing it.
  const FILLER = [
    'ji', 'jee', 'hai', 'andi', 'please', 'pls', 'it', 'is', 'that', 'this', 'the', 'one', 'now', 'karo', 'kar', 'do', 'kijiye', 'karein',
    'jao', 'jaiye', 'cheyyi', 'cheyyandi', 'cheyandi', 'cheppu', 'cheppandi', 'go', 'to', 'me', 'mujhe', 'naaku',
    'जी', 'है', 'करो', 'कर', 'दो', 'कीजिए', 'करें', 'जाओ', 'जाइए', 'मुझे', 'ये', 'यह',
    'అండి', 'చేయి', 'చేయండి', 'చెప్పు', 'చెప్పండి', 'నాకు', 'ఇది',
  ];
  const COMMANDS = {
    repeat: ['repeat', 'again', 'say again', 'once more', 'phir se', 'fir se', 'phir', 'dobara', 'dobaara', 'dubara', 'malli', 'malli cheppu', 'inkosari', 'inkokasari',
      'फिर से', 'फिर', 'दोबारा', 'दुबारा', 'रिपीट', 'మళ్ళీ', 'మళ్లీ', 'ఇంకోసారి', 'రిపీట్'],
    back: ['go back', 'back', 'previous', 'peeche', 'piche', 'pichhe', 'pichla', 'wapas', 'vapas', 'venakki', 'venaka', 'venakaku',
      'पीछे', 'वापस', 'पिछला', 'बैक', 'వెనక్కి', 'వెనుకకు', 'వెనకకు', 'బ్యాక్'],
    skip: ['skip', 'next', 'leave it', 'chhodo', 'chodo', 'chhod do', 'aage', 'vadileyi', 'vadilei', 'vadileyandi', 'tarvata',
      'स्किप', 'छोड़ो', 'छोड़ दो', 'छोड़िए', 'आगे', 'नेक्स्ट', 'వదిలేయి', 'వదిలేయండి', 'స్కిప్', 'తర్వాత', 'నెక్స్ట్'],
    change: ['change', 'change it', 'badlo', 'badal do', 'badliye', 'maarchu', 'marchu', 'maarchandi',
      'बदलो', 'बदल दो', 'बदलिए', 'चेंज', 'మార్చు', 'మార్చండి', 'ఛేంజ్', 'చేంజ్'],
    help: ['help', 'what is this', 'explain', 'meaning', 'madad', 'sahayata', 'samjhao', 'matlab', 'sahayam', 'artham', 'ardham',
      'मदद', 'सहायता', 'हेल्प', 'समझाओ', 'समझाइए', 'मतलब', 'क्या है', 'సహాయం', 'హెల్ప్', 'అర్థం', 'ఏంటి ఇది'],
    done: ['done', 'finished', 'ho gaya', 'bas', 'aipoyindi', 'chalu', 'हो गया', 'बस', 'अयिपोयिंदी', 'అయిపోయింది', 'చాలు', 'డన్'],
    undo: ['delete', 'remove', 'undo', 'mitao', 'hatao', 'teeseyi', 'मिटाओ', 'हटाओ', 'डिलीट', 'తీసేయి', 'డిలీట్'],
  };

  const clean = (s) => ' ' + String(s || '').normalize('NFC').toLowerCase()
    .replace(/[.,!?।॥;:"“”‘’'()\-]/g, ' ').replace(/\s+/g, ' ').trim() + ' ';
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  // Remove every listed phrase; returns what is left (trimmed).
  function strip(s, phrases) {
    let out = s;
    for (const p of [...phrases].sort((a, b) => b.length - a.length)) {
      const re = new RegExp(' ' + esc(p) + '(?= )', 'g');
      out = out.replace(re, ' ');
    }
    return out.trim();
  }
  const has = (s, phrases) => phrases.some((p) => s.includes(' ' + p + ' '));
  const short = (text) => String(text).trim().split(/\s+/).length <= 5 && !/\d/.test(text);

  // Speech-to-text writes Telugu "yes" and "no" in many ways: avunu, avvanu, aunu, ounu,
  // అవును, అవ్వును, అవ్వను, ఔను, అవునండీ… and kaadu, kaadhu, కాదండీ. These count as yes / no.
  const YES_LIKE = [/^a+(v+[aeiou]*|w+[aeiou]*|u)n+[aeiou]+(ndi|ndee)?$/, /^(ou|au|ow)n+[uo]+(ndi|ndee)?$/,
    /^అవ(్వ)?[ుూ]?న[ుూ]?(ండి|ండీ)?$/u, /^ఔన[ుూ]?(ండి|ండీ)?$/u, /^హా+ం?$/u];
  const NO_LIKE = [/^ka+d+h?[uo]+(ndi|ndee)?$/, /^కాద[ుూ]?(ండి|ండీ)?$/u, /^వద్ద[ుూ]?(ండి|ండీ)?$/u];
  const likeWords = (s) => ' ' + s.trim().split(' ').map((w) => (YES_LIKE.some((re) => re.test(w)) ? 'yes'
    : NO_LIKE.some((re) => re.test(w)) ? 'no' : w)).join(' ') + ' ';

  // 'yes' | 'no' | null. Only a reply made of yes/no words counts; anything else is an answer.
  function yesNo(text) {
    if (!short(text)) return null;
    const s = likeWords(clean(text));
    if (s.trim() === 'ji' || s.trim() === 'जी') return 'yes';
    const y = has(s, YES);
    const n = has(s, NO);
    if (y === n) return null;
    return strip(s, [...YES, ...NO, ...FILLER]) ? null : y ? 'yes' : 'no';
  }

  // 'repeat' | 'back' | 'skip' | 'change' | 'help' | 'done' | 'undo' | null.
  function command(text, allowed = ['repeat', 'back', 'skip', 'change', 'help']) {
    if (!short(text)) return null;
    const s = clean(text);
    for (const name of allowed) {
      if (has(s, COMMANDS[name]) && !strip(s, [...COMMANDS[name], ...FILLER])) return name;
    }
    return null;
  }

  // Spelling: "R", "are", "आर", "ఆర్" → "R"; digits too. Returns the characters, or ''.
  const LETTERS = {
    A: ['a', 'ay', 'eh', 'ए', 'ఎ', 'ఏ'], B: ['b', 'bee', 'be', 'बी', 'బీ'], C: ['c', 'see', 'sea', 'si', 'सी', 'సీ'],
    D: ['d', 'dee', 'di', 'डी', 'డీ'], E: ['e', 'ee', 'ई', 'ఈ'], F: ['f', 'ef', 'eff', 'एफ', 'ఎఫ్'],
    G: ['g', 'gee', 'जी', 'జీ'], H: ['h', 'aitch', 'edge', 'एच', 'హెచ్'], I: ['i', 'eye', 'आई', 'ఐ'],
    J: ['j', 'jay', 'जे', 'జే'], K: ['k', 'kay', 'के', 'కే'], L: ['l', 'el', 'ell', 'एल', 'ఎల్'],
    M: ['m', 'em', 'एम', 'ఎం', 'ఎమ్'], N: ['n', 'en', 'एन', 'ఎన్'], O: ['o', 'oh', 'ओ', 'ఓ'],
    P: ['p', 'pee', 'पी', 'పీ'], Q: ['q', 'queue', 'cue', 'क्यू', 'క్యూ'], R: ['r', 'are', 'ar', 'आर', 'ఆర్'],
    S: ['s', 'es', 'ess', 'एस', 'ఎస్'], T: ['t', 'tee', 'टी', 'టీ'], U: ['u', 'you', 'यू', 'యూ'],
    V: ['v', 'vee', 'वी', 'వీ'], W: ['w', 'double u', 'डबल्यू', 'డబ్ల్యూ'], X: ['x', 'ex', 'एक्स', 'ఎక్స్'],
    Y: ['y', 'why', 'वाई', 'వై'], Z: ['z', 'zed', 'zee', 'ज़ेड', 'जेड', 'జెడ్'],
  };
  const LETTER_WORDS = Object.entries(LETTERS).flatMap(([L, words]) => words.map((w) => [w, L]))
    .sort((a, b) => b[0].length - a[0].length);

  function spelled(text) {
    let s = clean(text).replace(/ for [^ ]+/g, ' ').replace(/ (space|स्पेस|స్పేస్) /g, ' _ ');
    // Letter names, longest first ("double u" before "u").
    let out = '';
    const words = s.trim().split(' ').filter(Boolean);
    for (let i = 0; i < words.length; i++) {
      const two = words[i] + ' ' + (words[i + 1] || '');
      const hit2 = LETTER_WORDS.find(([w]) => w === two);
      if (hit2) { out += hit2[1]; i++; continue; }
      if (words[i] === '_') { out += ' '; continue; }
      const hit = LETTER_WORDS.find(([w]) => w === words[i]);
      if (hit) { out += hit[1]; continue; }
      const d = typeof parseSpokenNumber === 'function' ? parseSpokenNumber(words[i]).digits : '';
      if (d) { out += d; continue; }
      if (/^[a-z]{2,}$/.test(words[i]) && words.length === 1) return '';   // a word, not a letter
      return '';
    }
    return out;
  }

  window.SpeechWords = { yesNo, command, spelled };
})();
