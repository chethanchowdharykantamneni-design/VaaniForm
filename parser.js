// VaaniForm — spoken number, date and letter parsers, and validators.
// Pure functions: no DOM, no speech. Used by the app and by tests.html.

const PARSER_DIGIT_WORDS = {
  // English
  zero: '0', oh: '0', one: '1', two: '2', three: '3', four: '4',
  five: '5', six: '6', seven: '7', eight: '8', nine: '9',
  // Hindi (Devanagari and romanised)
  'शून्य': '0', 'शुन्य': '0', 'सिफर': '0', 'सिफ़र': '0', 'जीरो': '0',
  'एक': '1', 'दो': '2', 'तीन': '3', 'चार': '4',
  'पांच': '5', 'पाँच': '5', 'छह': '6', 'छः': '6', 'छे': '6', 'छै': '6',
  'सात': '7', 'आठ': '8', 'नौ': '9', 'नव': '9',
  shunya: '0', ek: '1', do: '2', teen: '3', char: '4', chaar: '4', paanch: '5', panch: '5',
  chhah: '6', chhe: '6', saat: '7', aath: '8', nau: '9',
  // Telugu (Telugu script and romanised)
  'సున్నా': '0', 'సున్న': '0', 'జీరో': '0',
  'ఒకటి': '1', 'రెండు': '2', 'మూడు': '3', 'నాలుగు': '4',
  'ఐదు': '5', 'అయిదు': '5', 'ఆరు': '6', 'ఏడు': '7', 'ఎనిమిది': '8', 'తొమ్మిది': '9',
  sunna: '0', okati: '1', rendu: '2', moodu: '3', naalugu: '4', nalugu: '4',
  aidu: '5', aaru: '6', edu: '7', yedu: '7', enimidi: '8', tommidi: '9', thommidi: '9',
  // English digit words as Hindi/Telugu recognisers often transcribe them
  'वन': '1', 'टू': '2', 'थ्री': '3', 'फोर': '4', 'फाइव': '5', 'सिक्स': '6', 'सेवन': '7', 'एट': '8', 'नाइन': '9',
  'వన్': '1', 'టూ': '2', 'త్రీ': '3', 'ఫోర్': '4', 'ఫైవ్': '5', 'సిక్స్': '6', 'సెవెన్': '7', 'ఎయిట్': '8', 'నైన్': '9',
};

// Two-digit teens / exact multiples (10..19) spoken as grouped numbers.
const PARSER_MULTI_WORDS = {
  // English
  ten: '10', eleven: '11', twelve: '12', thirteen: '13', fourteen: '14',
  fifteen: '15', sixteen: '16', seventeen: '17', eighteen: '18', nineteen: '19',
  // Hindi
  'दस': '10', das: '10', 'ग्यारह': '11', 'बारह': '12', 'तेरह': '13', 'चौदह': '14',
  'पंद्रह': '15', 'सोलह': '16', 'सत्रह': '17', 'अठारह': '18', 'उन्नीस': '19',
  // Telugu
  'పది': '10', padi: '10', 'పదకొండు': '11', 'పన్నెండు': '12', 'పదమూడు': '13',
  'పద్నాలుగు': '14', 'పదిహేను': '15', 'పదహారు': '16', 'పదిహేడు': '17',
  'పద్దెనిమిది': '18', 'పందొమ్మిది': '19',
};

// Tens words (20..90) that can combine with a following unit digit (1..9), e.g., "ninety eight" -> "98".
const PARSER_TENS_WORDS = {
  // English
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
  // Hindi
  'बीस': 20, bees: 20, 'तीस': 30, tees: 30, 'चालीस': 40, chalis: 40,
  'पचास': 50, pachas: 50, 'साठ': 60, saath: 60, 'सत्तर': 70, sattar: 70,
  'अस्सी': 80, assi: 80, 'नब्बे': 90, nabbe: 90,
  // Telugu
  'ఇరవై': 20, iravai: 20, 'ముప్పై': 30, muppai: 30, 'నలభై': 40, nalabhai: 40,
  'యాభై': 50, yabhai: 50, 'అరవై': 60, aravai: 60, 'డెబ్బై': 70, debbai: 70,
  'ఎనభై': 80, enabhai: 80, 'తొంభై': 90, tombhai: 90,
};

// Words that repeat the next digit.
const PARSER_REPEAT_WORDS = {
  double: 2, 'डबल': 2, 'డబుల్': 2,
  triple: 3, 'ट्रिपल': 3, 'ట్రిపుల్': 3,
};

// Words that carry no digit and are dropped silently.
const PARSER_FILLER_WORDS = new Set([
  // English
  'my', 'is', "it's", 'its', 'it', 'the', 'number', 'uh', 'um', 'please', 'and',
  'consumer', 'mobile', 'phone', 'aadhaar', 'aadhar', 'account',
  // Hindi (romanised and Devanagari)
  'mera', 'meri', 'hai', 'मेरा', 'मेरी', 'नंबर', 'नम्बर', 'है', 'और',
  'कंज़्यूमर', 'कंज्यूमर', 'मोबाइल', 'फोन', 'फ़ोन', 'आधार',
  // Telugu
  'నా', 'నంబర్', 'నెంబర్', 'హై', 'అండి', 'మరియు',
  'కన్స్యూమర్', 'కంస్యూమర్', 'మొబైల్', 'ఫోన్', 'ఆధార్',
]);

// Native-script digits → ASCII digits.
function toAsciiDigits(s) {
  return String(s).replace(/[०-९]/g, (c) => String(c.charCodeAt(0) - 0x0966))
                  .replace(/[౦-౯]/g, (c) => String(c.charCodeAt(0) - 0x0C66));
}

// Normalise a word for lookup: Unicode NFC, lower case, straight apostrophe,
// and no Devanagari nukta (so ज़ीरो matches जीरो).
function normaliseWord(w) {
  return String(w).normalize('NFC').toLowerCase().replace(/[’‘]/g, "'").replace(/़/g, '');
}

const PARSER_LOOKUP = (() => {
  const digits = {};
  for (const [w, d] of Object.entries(PARSER_DIGIT_WORDS)) digits[normaliseWord(w)] = d;
  const multi = {};
  for (const [w, d] of Object.entries(PARSER_MULTI_WORDS)) multi[normaliseWord(w)] = d;
  const tens = {};
  for (const [w, n] of Object.entries(PARSER_TENS_WORDS)) tens[normaliseWord(w)] = n;
  const repeats = {};
  for (const [w, n] of Object.entries(PARSER_REPEAT_WORDS)) repeats[normaliseWord(w)] = n;
  const fillers = new Set([...PARSER_FILLER_WORDS].map(normaliseWord));
  return { digits, multi, tens, repeats, fillers };
})();

const TOKEN_RE = /[0-9०-९౦-౯]+|[^\s0-9०-९౦-౯.,!?;:।॥\-/]+/g;

// parseSpokenNumber("double nine four") → { digits: "994", ignored: [] }
// Supports digit-by-digit, native-script digits, double/triple, mixed languages,
// fillers, and grouped numbers ("ninety eight", "twenty five", "నలభై ఐదు").
function parseSpokenNumber(text) {
  const digitsOut = [];
  const ignored = [];
  let repeat = null;   // { times, word } waiting for the next digit
  let pendingTens = null; // 20..90 waiting for an optional 1..9 unit digit

  const tokens = String(text || '').match(TOKEN_RE) || [];

  const flushTens = () => {
    if (pendingTens !== null) {
      digitsOut.push(String(pendingTens));
      pendingTens = null;
    }
  };
  const pushDigit = (d) => {
    flushTens();
    const times = repeat ? repeat.times : 1;
    digitsOut.push(d.repeat(times));
    repeat = null;
  };
  const dropRepeat = () => {
    if (repeat) { ignored.push(repeat.word); repeat = null; }
  };

  for (const token of tokens) {
    if (/^[0-9०-९౦-౯]+$/.test(token)) {
      const ascii = toAsciiDigits(token);
      if (pendingTens !== null && ascii.length === 1 && ascii >= '1' && ascii <= '9') {
        digitsOut.push(String(pendingTens + Number(ascii)));
        pendingTens = null;
        continue;
      }
      flushTens();
      pushDigit(ascii[0]);            // a pending double/triple applies to the first digit
      digitsOut.push(ascii.slice(1));
      continue;
    }
    const word = normaliseWord(token);
    if (PARSER_LOOKUP.fillers.has(word)) continue;

    if (word in PARSER_LOOKUP.repeats) {
      flushTens();
      dropRepeat();                   // "double double nine" → the first double is ignored
      repeat = { times: PARSER_LOOKUP.repeats[word], word: token };
      continue;
    }
    if (word in PARSER_LOOKUP.tens) {
      flushTens();
      dropRepeat();
      pendingTens = PARSER_LOOKUP.tens[word];
      continue;
    }
    if (word in PARSER_LOOKUP.multi) {
      flushTens();
      dropRepeat();
      digitsOut.push(PARSER_LOOKUP.multi[word]);
      continue;
    }
    if (word in PARSER_LOOKUP.digits) {
      const d = PARSER_LOOKUP.digits[word];
      if (pendingTens !== null && d >= '1' && d <= '9') {
        digitsOut.push(String(pendingTens + Number(d)));
        pendingTens = null;
        continue;
      }
      pushDigit(d);
      continue;
    }
    // Not understood: never guess a digit.
    flushTens();
    dropRepeat();
    ignored.push(token);
  }
  flushTens();
  dropRepeat();                       // a trailing double/triple has no digit after it
  return { digits: digitsOut.join(''), ignored };
}

function validateConsumerNumber(digits) {
  return /^[0-9]{10}$/.test(String(digits));
}

function validateMobile(digits) {
  return /^[6-9][0-9]{9}$/.test(String(digits));
}

function validateAadhaar(digits) {
  return /^[2-9][0-9]{11}$/.test(String(digits));
}

function validatePan(text) {
  return /^[A-Z]{5}[0-9]{4}[A-Z]$/.test(String(text));
}

// ---------- Dates ----------

const PARSER_MONTHS = [
  ['january', 'jan', 'जनवरी', 'జనవరి'],
  ['february', 'feb', 'फरवरी', 'फ़रवरी', 'ఫిబ్రవరి'],
  ['march', 'mar', 'मार्च', 'మార్చి'],
  ['april', 'apr', 'अप्रैल', 'ఏప్రిల్'],
  ['may', 'मई', 'మే'],
  ['june', 'jun', 'जून', 'జూన్'],
  ['july', 'jul', 'जुलाई', 'జూలై', 'జులై'],
  ['august', 'aug', 'अगस्त', 'ఆగస్టు', 'ఆగస్ట్'],
  ['september', 'sep', 'sept', 'सितंबर', 'सितम्बर', 'సెప్టెంబర్', 'సెప్టెంబరు'],
  ['october', 'oct', 'अक्टूबर', 'అక్టోబర్', 'అక్టోబరు'],
  ['november', 'nov', 'नवंबर', 'नवम्बर', 'నవంబర్', 'నవంబరు'],
  ['december', 'dec', 'दिसंबर', 'दिसम्बर', 'డిసెంబర్', 'డిసెంబరు'],
].map((names) => names.map(normaliseWord));

function isRealDate(d, m, y) {
  if (!(y >= 1900 && y <= 2100 && m >= 1 && m <= 12 && d >= 1)) return false;
  const days = new Date(y, m, 0).getDate();
  return d <= days;
}

const pad2 = (n) => String(n).padStart(2, '0');

// "15 August 1960" / "15 08 1960" / "one five zero eight one nine six zero" → "15/08/1960".
// Returns null when the words do not make a real date (never guesses).
function parseSpokenDate(text) {
  const tokens = String(text || '').match(TOKEN_RE) || [];
  let month = null;
  const numbers = [];
  for (const tok of tokens) {
    const w = normaliseWord(tok);
    const mi = PARSER_MONTHS.findIndex((names) => names.includes(w));
    if (mi >= 0 && month === null) { month = mi + 1; continue; }
    if (/^[0-9०-९౦-౯]+$/.test(tok)) numbers.push(toAsciiDigits(tok));
  }
  if (month !== null) {
    let day = null;
    let year = null;
    for (const n of numbers) {
      if (n.length === 4 && year === null) year = Number(n);
      else if (n.length <= 2 && day === null) day = Number(n);
    }
    if (day !== null && year !== null && isRealDate(day, month, year)) return pad2(day) + '/' + pad2(month) + '/' + year;
    return null;
  }
  // No month name: expect DD MM YYYY as numbers, or 8 digits spoken one by one.
  if (numbers.length === 3 && numbers[2].length === 4) {
    const [d, m, y] = numbers.map(Number);
    return isRealDate(d, m, y) ? pad2(d) + '/' + pad2(m) + '/' + y : null;
  }
  const digits = parseSpokenNumber(text).digits;
  if (digits.length === 8) {
    const d = Number(digits.slice(0, 2));
    const m = Number(digits.slice(2, 4));
    const y = Number(digits.slice(4));
    return isRealDate(d, m, y) ? pad2(d) + '/' + pad2(m) + '/' + y : null;
  }
  return null;
}

// ---------- Spell mode: one letter or digit at a time ----------

const PARSER_LETTER_NAMES = {
  A: ['a', 'ay', 'ए'], B: ['b', 'bee', 'be', 'बी'], C: ['c', 'see', 'sea', 'सी'],
  D: ['d', 'dee', 'डी'], E: ['e', 'ee', 'ई'], F: ['f', 'ef', 'eff', 'एफ'],
  G: ['g', 'gee', 'jee', 'जी'], H: ['h', 'aitch', 'edge', 'एच'], I: ['i', 'eye', 'आई'],
  J: ['j', 'jay', 'जे'], K: ['k', 'kay', 'के'], L: ['l', 'el', 'एल'],
  M: ['m', 'em', 'एम'], N: ['n', 'en', 'एन'], O: ['o', 'ओ'],
  P: ['p', 'pee', 'पी'], Q: ['q', 'queue', 'cue', 'क्यू'], R: ['r', 'are', 'आर'],
  S: ['s', 'es', 'एस'], T: ['t', 'tee', 'tea', 'टी'], U: ['u', 'you', 'यू'],
  V: ['v', 'vee', 'वी'], W: ['w', 'डब्ल्यू'], X: ['x', 'ex', 'एक्स'],
  Y: ['y', 'why', 'वाई'], Z: ['z', 'zed', 'zee', 'जेड'],
};

const PARSER_LETTER_LOOKUP = (() => {
  const map = {};
  for (const [letter, names] of Object.entries(PARSER_LETTER_NAMES)) {
    for (const n of names) map[normaliseWord(n)] = letter;
  }
  return map;
})();

// One spelled item → "A", "7", " " or null.
// mode: 'letters' (names), 'digits' (numbers) or 'mixed' (PAN).
// "A for apple" → "A". "double you" → "W". "space" → " ".
function parseSpellItem(text, mode) {
  const raw = String(text || '').trim();
  const words = raw.match(TOKEN_RE) || [];
  if (!words.length) return null;
  const first = normaliseWord(words[0]);

  if (mode !== 'digits') {
    if (['space', 'स्पेस', 'స్పేస్'].includes(first)) return ' ';
    if ((first === 'double' || first === 'डबल') && words[1] && ['u', 'you', 'यू'].includes(normaliseWord(words[1]))) return 'W';
    if (/^[a-z]$/.test(first)) return first.toUpperCase();
    if (PARSER_LETTER_LOOKUP[first]) {
      // "one" is a digit, not a letter; letter names never collide with digit words here.
      return PARSER_LETTER_LOOKUP[first];
    }
  }
  if (mode !== 'letters') {
    const d = parseSpokenNumber(words.slice(0, 2).join(' ')).digits;
    if (d.length >= 1) return d[0];
  }
  return null;
}

// "A B C D E 1 2 3 4 F" or "abcde1234f" → "ABCDE1234F" (letters and digits only).
function parseLettersAndDigits(text) {
  const compact = String(text || '').replace(/\s+/g, '');
  if (/^[A-Za-z0-9]+$/.test(compact)) return compact.toUpperCase();
  let out = '';
  for (const tok of String(text || '').match(TOKEN_RE) || []) {
    if (/^[A-Za-z0-9]+$/.test(tok)) { out += tok.toUpperCase(); continue; }
    const item = parseSpellItem(tok, 'mixed');
    if (item && item !== ' ') out += item;
  }
  return out;
}

// For Node-based tooling (not needed in the browser).
if (typeof module !== 'undefined') {
  module.exports = {
    parseSpokenNumber, validateConsumerNumber, validateMobile, validateAadhaar, validatePan,
    parseSpokenDate, parseSpellItem, parseLettersAndDigits, toAsciiDigits,
  };
}
