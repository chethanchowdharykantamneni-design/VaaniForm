// VaaniForm — spoken number parser and validators.
// Pure functions: no DOM, no speech. Loaded by tests.html (and by the app later).

const PARSER_DIGIT_WORDS = {
  // English
  zero: '0', oh: '0', one: '1', two: '2', three: '3', four: '4',
  five: '5', six: '6', seven: '7', eight: '8', nine: '9',
  // Hindi
  'शून्य': '0', 'जीरो': '0', 'एक': '1', 'दो': '2', 'तीन': '3', 'चार': '4',
  'पांच': '5', 'पाँच': '5', 'छह': '6', 'छः': '6', 'सात': '7', 'आठ': '8', 'नौ': '9',
  // Telugu
  'సున్నా': '0', 'జీరో': '0', 'ఒకటి': '1', 'రెండు': '2', 'మూడు': '3', 'నాలుగు': '4',
  'ఐదు': '5', 'ఆరు': '6', 'ఏడు': '7', 'ఎనిమిది': '8', 'తొమ్మిది': '9',
};

// Words that repeat the next digit.
const PARSER_REPEAT_WORDS = {
  double: 2, 'डबल': 2, 'డబుల్': 2,
  triple: 3, 'ट्रिपल': 3, 'ట్రిపుల్': 3,
};

// Words that carry no digit and are dropped silently.
const PARSER_FILLER_WORDS = new Set([
  // English
  'my', 'is', "it's", 'its', 'it', 'the', 'number', 'uh', 'um', 'please',
  'consumer', 'mobile', 'phone',
  // Hindi (romanised and Devanagari)
  'mera', 'meri', 'hai', 'मेरा', 'मेरी', 'नंबर', 'नम्बर', 'है',
  'कंज़्यूमर', 'कंज्यूमर', 'मोबाइल', 'फोन', 'फ़ोन',
  // Telugu
  'నా', 'నంబర్', 'నెంబర్', 'హై', 'అండి',
  'కన్స్యూమర్', 'కంస్యూమర్', 'మొబైల్', 'ఫోన్',
]);

// Native-script digits → ASCII digits.
function toAsciiDigits(s) {
  return s.replace(/[०-९]/g, (c) => String(c.charCodeAt(0) - 0x0966))
          .replace(/[౦-౯]/g, (c) => String(c.charCodeAt(0) - 0x0C66));
}

// Normalise a word for lookup: Unicode NFC, lower case, straight apostrophe,
// and no Devanagari nukta (so ज़ीरो matches जीरो).
function normaliseWord(w) {
  return w.normalize('NFC').toLowerCase().replace(/[’‘]/g, "'").replace(/़/g, '');
}

const PARSER_LOOKUP = (() => {
  const digits = {};
  for (const [w, d] of Object.entries(PARSER_DIGIT_WORDS)) digits[normaliseWord(w)] = d;
  const repeats = {};
  for (const [w, n] of Object.entries(PARSER_REPEAT_WORDS)) repeats[normaliseWord(w)] = n;
  const fillers = new Set([...PARSER_FILLER_WORDS].map(normaliseWord));
  return { digits, repeats, fillers };
})();

// parseSpokenNumber("double nine four") → { digits: "994", ignored: [] }
function parseSpokenNumber(text) {
  const digitsOut = [];
  const ignored = [];
  let repeat = null;   // { times, word } waiting for the next digit

  // Tokens are runs of digits (any script) or runs of other non-space characters.
  const tokens = String(text || '').match(/[0-9०-९౦-౯]+|[^\s0-9०-९౦-౯.,!?;:।॥\-]+/g) || [];

  const pushDigit = (d) => {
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
      pushDigit(ascii[0]);            // a pending double/triple applies to the first digit
      digitsOut.push(ascii.slice(1));
      continue;
    }

    const word = normaliseWord(token);
    if (PARSER_LOOKUP.fillers.has(word)) continue;

    if (word in PARSER_LOOKUP.repeats) {
      dropRepeat();                   // "double double nine" → the first double is ignored
      repeat = { times: PARSER_LOOKUP.repeats[word], word: token };
      continue;
    }

    if (word in PARSER_LOOKUP.digits) {
      pushDigit(PARSER_LOOKUP.digits[word]);
      continue;
    }

    // Not understood: never guess a digit.
    dropRepeat();
    ignored.push(token);
  }

  dropRepeat();                       // a trailing double/triple has no digit after it
  return { digits: digitsOut.join(''), ignored };
}

function validateConsumerNumber(digits) {
  return /^[0-9]{10}$/.test(String(digits));
}

function validateMobile(digits) {
  return /^[6-9][0-9]{9}$/.test(String(digits));
}
