// VaaniForm — all spoken and shown lines, one dictionary per language.
// Lines with {name} placeholders are filled by fmt() in app.js.

const I18N = {
  order: ['hi', 'te', 'en'],
  speechCode: { hi: 'hi-IN', te: 'te-IN', en: 'en-IN' },
  nativeName: { hi: 'हिन्दी', te: 'తెలుగు', en: 'English' },

  // ---------- Language ----------
  askLanguage: { hi: 'आप कौन सी भाषा बोलते हैं?', te: 'మీరు ఏ భాష మాట్లాడతారు?', en: 'Which language do you speak?' },
  languageSelected: { hi: 'हिन्दी चुनी गई।', te: 'తెలుగు ఎంచుకోబడింది.', en: 'English selected.' },
  languageWords: {
    hi: ['hindi', 'हिंदी', 'हिन्दी', 'హిందీ', 'హింది'],
    te: ['telugu', 'telegu', 'तेलुगु', 'तेलुगू', 'तेलगु', 'तेलगू', 'तेलु', 'तेलग', 'తెలుగు'],
    en: ['english', 'inglish', 'इंग्लिश', 'अंग्रेजी', 'अंग्रेज़ी', 'ఇంగ్లీష్', 'ఇంగ్లిష్', 'ఇంగ్లీషు', 'ఆంగ్లం'],
  },
  sayAgain: { hi: 'कृपया फिर से बोलें।', te: 'దయచేసి మళ్ళీ చెప్పండి.', en: 'Please say it again.' },
  notUnderstood: {
    hi: 'समझ नहीं आया। फिर से बोलें या बटन दबाएँ।',
    te: 'అర్థం కాలేదు. మళ్ళీ చెప్పండి లేదా బటన్ నొక్కండి.',
    en: 'I did not understand. Say it again or tap a button.',
  },
  micUnavailable: {
    hi: 'माइक्रोफ़ोन उपलब्ध नहीं है। आप बटन और कीपैड से भर सकते हैं।',
    te: 'మైక్రోఫోన్ అందుబాటులో లేదు. బటన్లు, కీప్యాడ్‌తో నింపవచ్చు.',
    en: 'The microphone is not available. You can use the buttons and keypad instead.',
  },
  micDenied: {
    hi: 'माइक्रोफ़ोन की अनुमति बंद है। कृपया Chrome सेटिंग में जाकर अनुमति दें (एड्रेस बार में ताले/जानकारी आइकन पर टैप करें → अनुमतियाँ → माइक्रोफ़ोन → अनुमति दें)।',
    te: 'మైక్రోఫోన్ అనుమతి బ్లాక్ చేయబడింది. దయచేసి Chrome సెట్టింగ్స్‌లో అనుమతి ఇవ్వండి (అడ్రస్ బార్‌లోని లాక్/సమాచారం ఐకాన్ నొక్కండి → అనుమతులు → మైక్రోఫోన్ → అనుమతించు).',
    en: 'Microphone access is blocked. Please enable it in Chrome settings (tap the lock/site icon in the address bar → Permissions → Microphone → Allow).',
  },
  micTryAgain: {
    hi: 'माइक फिर से जाँचें',
    te: 'మైక్ మళ్ళీ తనిఖీ చేయండి',
    en: 'Try microphone again',
  },
  micInsecure: {
    hi: 'माइक चलाने के लिए HTTPS या localhost ज़रूरी है। अभी आप बटन और टाइप से भर सकते हैं।',
    te: 'మైక్ పనిచేయడానికి HTTPS లేదా localhost అవసరం. మీరు బటన్లు, టైపింగ్‌తో నింపవచ్చు.',
    en: 'Microphone access requires HTTPS or localhost. You can use buttons and typing instead.',
  },
  needsInternet: {
    hi: 'आवाज़ पहचानने के लिए इंटरनेट चाहिए। आप टाइप भी कर सकते हैं।',
    te: 'మాట గుర్తించడానికి ఇంటర్నెట్ కావాలి. మీరు టైప్ కూడా చేయవచ్చు.',
    en: 'Voice input needs an internet connection. You can also type.',
  },
  tapScreenToHear: {
    hi: 'सवाल सुनने के लिए स्क्रीन छुएँ', te: 'ప్రశ్న వినడానికి స్క్రీన్ తాకండి', en: 'Tap the screen to hear the question',
  },

  // ---------- Microphone status ----------
  tapToSpeak: { hi: 'बोलने के लिए दबाएँ', te: 'మాట్లాడటానికి నొక్కండి', en: 'Tap to speak' },
  listening: { hi: 'सुन रहा हूँ…', te: 'వింటున్నాను…', en: 'Listening…' },
  wait: { hi: 'रुकिए…', te: 'ఆగండి…', en: 'Wait…' },
  micOff: { hi: 'माइक बंद है — बटन से चलाएँ', te: 'మైక్ ఆఫ్ — బటన్లు వాడండి', en: 'Microphone off — use the buttons' },

  // ---------- Problems while listening ----------
  couldNotHear: {
    hi: 'मैं आपको सुन नहीं पाया। कृपया फिर से बोलें।',
    te: 'మీ మాట నాకు వినిపించలేదు. దయచేసి మళ్ళీ చెప్పండి.',
    en: 'I could not hear you. Please say it again.',
  },
  useKeypad: {
    hi: 'आप नीचे टाइप भी कर सकते हैं।',
    te: 'మీరు కింద టైప్ కూడా చేయవచ్చు.',
    en: 'You can also type it below.',
  },
  didYouSay: { hi: 'क्या आपने कहा: {value}?', te: 'మీరు చెప్పింది: {value}, అవునా?', en: 'Did you say {value}?' },

  // ---------- Commands (any step) ----------
  commandWords: {
    repeat: ['repeat', 'say again', 'again', 'दोबारा', 'दुबारा', 'फिर से', 'फिर से बोलो', 'रिपीट', 'మళ్ళీ', 'మళ్లీ', 'మళ్ళీ చెప్పు', 'రిపీట్'],
    back: ['go back', 'back', 'previous', 'पीछे', 'वापस', 'पीछे जाओ', 'बैक', 'గో బ్యాక్', 'వెనక్కి', 'వెనుకకు', 'బ్యాక్'],
    change: ['change', 'change it', 'बदलो', 'बदलें', 'बदल दो', 'बदलना', 'चेंज', 'మార్చు', 'మార్చండి', 'చేంజ్'],
    skip: ['skip', 'skip it', 'छोड़ो', 'छोड़ दो', 'छोड़ें', 'स्किप', 'వదిలేయి', 'వదిలేయండి', 'స్కిప్'],
    help: ['help', 'help me', 'मदद', 'सहायता', 'हेल्प', 'సహాయం', 'సాయం', 'హెల్ప్'],
    spell: ['spell', 'spell it', 'spelling', 'स्पेल', 'स्पेलिंग', 'అక్షరాలు', 'స్పెల్'],
  },
  helpGeneric: {
    hi: 'आप कह सकते हैं: दोबारा, पीछे, बदलो, छोड़ो, या मदद। या बटन दबाएँ।',
    te: 'మీరు ఇలా చెప్పవచ్చు: మళ్ళీ, వెనక్కి, మార్చు, వదిలేయి, లేదా సహాయం. లేదా బటన్ నొక్కండి.',
    en: 'You can say: repeat, go back, change it, skip, or help. Or tap the buttons.',
  },
  helpConfirm: {
    hi: 'सही हो तो हाँ बोलें, बदलना हो तो नहीं।',
    te: 'సరైనదైతే అవును అనండి, మార్చాలంటే కాదు అనండి.',
    en: 'Say yes if it is right, or no to change it.',
  },
  helpName: {
    hi: 'अपना पूरा नाम बोलें, जैसे: रवि कुमार। अक्षर-अक्षर बोलने के लिए "स्पेल" कहें।',
    te: 'మీ పూర్తి పేరు చెప్పండి, ఉదాహరణకు: రవి కుమార్. అక్షరం అక్షరంగా చెప్పాలంటే "స్పెల్" అనండి.',
    en: 'Say your full name, for example: Ravi Kumar. To say it one letter at a time, say "spell".',
  },
  helpNumber: {
    hi: 'अंक एक-एक करके या छोटे समूहों में बोलें। 99 के लिए "डबल नौ" कह सकते हैं।',
    te: 'అంకెలను ఒక్కొక్కటిగా లేదా చిన్న గుంపులుగా చెప్పండి. 99 కోసం "డబుల్ తొమ్మిది" అనవచ్చు.',
    en: 'Say the digits one by one or in small groups. You can say "double nine" for 99.',
  },
  helpChoice: {
    hi: 'बटन पर लिखा कोई एक शब्द बोलें, या बटन दबाएँ।',
    te: 'బటన్ మీద ఉన్న ఒక మాట చెప్పండి, లేదా బటన్ నొక్కండి.',
    en: 'Say one of the words on the buttons, or tap a button.',
  },
  cannotSkip: {
    hi: 'बिल भरने के लिए यह ज़रूरी है।',
    te: 'బిల్లు కట్టడానికి ఇది అవసరం.',
    en: 'This is needed to pay the bill.',
  },
  firstQuestion: { hi: 'यह पहला सवाल है।', te: 'ఇదే మొదటి ప్రశ్న.', en: 'This is the first question.' },

  // Short command buttons
  btnRepeat: { hi: 'दोबारा', te: 'మళ్ళీ', en: 'Repeat' },
  btnBack: { hi: 'पीछे', te: 'వెనక్కి', en: 'Back' },
  btnSkip: { hi: 'छोड़ें', te: 'వదిలేయి', en: 'Skip' },
  btnHelp: { hi: 'मदद', te: 'సహాయం', en: 'Help' },
  btnSpell: { hi: 'अक्षर से', te: 'అక్షరాలుగా', en: 'Spell' },
  btnDone: { hi: 'हो गया', te: 'అయిపోయింది', en: 'Done' },
  btnDelete: { hi: 'मिटाएँ', te: 'తొలగించు', en: 'Delete' },
  typeHere: { hi: 'यहाँ टाइप करें', te: 'ఇక్కడ టైప్ చేయండి', en: 'Type here' },
  keypadLabel: { hi: 'अंक कीपैड', te: 'అంకెల కీప్యాడ్', en: 'Number keypad' },

  // ---------- Start ----------
  askTask: { hi: 'आप क्या करना चाहते हैं?', te: 'మీరు ఏమి చేయాలనుకుంటున్నారు?', en: 'What would you like to do?' },
  taskNotUnderstood: {
    hi: 'मैं बिजली का बिल भरने या कागज़ का फ़ॉर्म भरने में मदद कर सकता हूँ। कहिए: बिजली का बिल, या फ़ॉर्म।',
    te: 'నేను కరెంట్ బిల్లు కట్టడానికి లేదా కాగితం ఫారం నింపడానికి సహాయం చేయగలను. ఇలా చెప్పండి: కరెంట్ బిల్లు, లేదా ఫారం.',
    en: 'I can help you pay your electricity bill or fill a paper form. Say: electricity bill, or paper form.',
  },
  taskBill: { hi: 'बिजली बिल भरें', te: 'కరెంట్ బిల్లు కట్టండి', en: 'Pay electricity bill' },
  taskPaper: { hi: 'कागज़ का फ़ॉर्म भरें', te: 'కాగితం ఫారం నింపండి', en: 'Fill a paper form' },
  taskWords: {
    bill: ['bill', 'electricity', 'electric', 'current', 'power', 'बिल', 'बिजली', 'करंट', 'करेंट', 'బిల్లు', 'బిల్', 'కరెంట్', 'కరెంటు', 'విద్యుత్'],
    paper: ['form', 'paper', 'photo', 'फ़ॉर्म', 'फॉर्म', 'फार्म', 'कागज़', 'कागज', 'पेपर', 'ఫారం', 'ఫారమ్', 'ఫామ్', 'కాగితం', 'పేపర్'],
  },

  // ---------- Bill form ----------
  formOpened: {
    hi: 'डेमो पावर बोर्ड का बिजली बिल फ़ॉर्म खुल गया है।',
    te: 'డెమో పవర్ బోర్డ్ కరెంట్ బిల్లు ఫారం తెరిచాను.',
    en: 'I have opened the Demo Power Board electricity bill form.',
  },
  formTitle: { hi: 'डेमो पावर बोर्ड — बिजली बिल', te: 'డెమో పవర్ బోర్డ్ — కరెంట్ బిల్లు', en: 'Demo Power Board — Electricity bill' },
  fieldName: { hi: 'नाम', te: 'పేరు', en: 'Name' },
  fieldConsumer: { hi: 'कंज़्यूमर नंबर', te: 'కన్స్యూమర్ నంబర్', en: 'Consumer number' },
  fieldMobile: { hi: 'मोबाइल नंबर', te: 'మొబైల్ నంబర్', en: 'Mobile number' },
  fieldLogin: { hi: 'लॉगिन', te: 'లాగిన్', en: 'Login' },
  fieldPassword: { hi: 'पासवर्ड', te: 'పాస్‌వర్డ్', en: 'Password' },
  passwordHidden: { hi: 'पासवर्ड भरा है, छिपा हुआ', te: 'పాస్‌వర్డ్ నింపబడింది, దాచబడింది', en: 'Password filled, hidden' },
  fieldAmount: { hi: 'रकम', te: 'మొత్తం', en: 'Amount' },
  amountShown: { hi: '₹1,240', te: '₹1,240', en: '₹1,240' },
  amountSpoken: { hi: 'एक हज़ार दो सौ चालीस रुपये', te: 'వెయ్యి రెండు వందల నలభై రూపాయలు', en: '1,240 rupees' },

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
  lengthWrong: {
    hi: 'मैंने {n} अंक सुने। {label} में {m} अंक होते हैं। कृपया फिर से बोलें।',
    te: 'నేను {n} అంకెలు విన్నాను. {label}లో {m} అంకెలు ఉంటాయి. దయచేసి మళ్ళీ చెప్పండి.',
    en: 'I heard {n} digits. A {label} has {m}. Please say it again.',
  },
  noDigits: {
    hi: 'मुझे कोई अंक नहीं सुनाई दिया। कृपया अंक बोलें।',
    te: 'నాకు అంకెలు వినిపించలేదు. దయచేసి అంకెలు చెప్పండి.',
    en: 'I did not hear any digits. Please say the digits.',
  },
  mobileStart: {
    hi: 'मोबाइल नंबर 6, 7, 8 या 9 से शुरू होता है। कृपया फिर से बोलें।',
    te: 'మొబైల్ నంబర్ 6, 7, 8 లేదా 9తో మొదలవుతుంది. దయచేసి మళ్ళీ చెప్పండి.',
    en: 'A mobile number starts with 6, 7, 8 or 9. Please say it again.',
  },
  usingSaved: { hi: 'आपका सहेजा हुआ {label} ले रहा हूँ।', te: 'మీరు దాచిన {label} తీసుకుంటున్నాను.', en: 'Using your saved {label}.' },
  savedHint: { hi: 'सहेजा हुआ है — कहें: “{phrase}”', te: 'దాచి ఉంది — ఇలా చెప్పండి: “{phrase}”', en: 'Saved — say “{phrase}”' },
  savedPhrase: {
    name: { hi: 'मेरा नाम', te: 'నా పేరు', en: 'my name' },
    consumer: { hi: 'मेरा कंज़्यूमर नंबर', te: 'నా కన్స్యూమర్ నంబర్', en: 'my consumer number' },
    mobile: { hi: 'मेरा मोबाइल नंबर', te: 'నా మొబైల్ నంబర్', en: 'my mobile number' },
  },

  // ---------- Confirmation ----------
  iHeard: { hi: 'मैंने सुना:', te: 'నేను విన్నది:', en: 'I heard:' },
  isRight: { hi: 'क्या यह सही है?', te: 'ఇది సరైనదేనా?', en: 'Is this right?' },
  sayYesNo: { hi: 'कृपया हाँ या नहीं बोलें।', te: 'దయచేసి అవును లేదా కాదు అని చెప్పండి.', en: 'Please say yes or no.' },
  okay: { hi: 'ठीक है।', te: 'సరే.', en: 'Okay.' },
  yes: { hi: 'हाँ', te: 'అవును', en: 'Yes' },
  no: { hi: 'नहीं', te: 'కాదు', en: 'No' },
  // Matched as whole words, in any script. "No" words are checked first.
  yesWords: [
    'yes', 'yeah', 'yep', 'correct', 'right', 'ok', 'okay', 'sure',
    'हाँ', 'हां', 'हा', 'जी', 'सही', 'ठीक', 'बिल्कुल', 'haan', 'han', 'ha',
    'అవును', 'ఔను', 'సరే', 'సరి', 'సరైనది', 'సరైనదే', 'కరెక్ట్', 'ఎస్',
  ],
  noWords: [
    'no', 'nope', 'not', 'wrong', 'incorrect',
    'नहीं', 'नही', 'ना', 'गलत', 'nahi', 'nahin', 'नो',
    'కాదు', 'లేదు', 'వద్దు', 'తప్పు', 'నో',
  ],
  whichPart: {
    hi: 'कौन सा हिस्सा गलत है? पहले पाँच अंक, आखिरी पाँच अंक, या पूरा नंबर?',
    te: 'ఏ భాగం తప్పు? మొదటి ఐదు అంకెలా, చివరి ఐదు అంకెలా, లేక మొత్తం నంబరా?',
    en: 'Which part is wrong? The first five digits, the last five, or all of it?',
  },
  partFirst: { hi: 'पहले पाँच', te: 'మొదటి ఐదు', en: 'First five' },
  partLast: { hi: 'आखिरी पाँच', te: 'చివరి ఐదు', en: 'Last five' },
  partAll: { hi: 'पूरा नंबर', te: 'మొత్తం', en: 'All of it' },
  partWords: {
    first: ['first', 'start', 'beginning', 'पहले', 'पहला', 'शुरू', 'మొదటి', 'మొదట్లో', 'ముందు'],
    last: ['last', 'end', 'second', 'आखिरी', 'आख़िरी', 'अंतिम', 'बाद', 'पिछले', 'చివరి', 'ఆఖరి', 'తర్వాత'],
    all: ['all', 'whole', 'full', 'everything', 'पूरा', 'सब', 'सारा', 'మొత్తం', 'అన్నీ', 'పూర్తి'],
  },
  askPartFirst: { hi: 'कृपया पहले पाँच अंक बोलें।', te: 'దయచేసి మొదటి ఐదు అంకెలు చెప్పండి.', en: 'Please say the first five digits.' },
  askPartLast: { hi: 'कृपया आखिरी पाँच अंक बोलें।', te: 'దయచేసి చివరి ఐదు అంకెలు చెప్పండి.', en: 'Please say the last five digits.' },
  partLabel: { hi: 'इस हिस्से', te: 'ఈ భాగం', en: 'part' },

  // ---------- Spell mode ----------
  spellOffer: {
    hi: 'क्या हम एक-एक अक्षर या अंक करके बोलें?',
    te: 'ఒక్కో అక్షరం లేదా అంకె చొప్పున చెబుదామా?',
    en: 'Shall we try one letter or digit at a time?',
  },
  spellStartLetters: {
    hi: 'अंग्रेज़ी का एक-एक अक्षर बोलें, जैसे: आर, ए, एम। खत्म होने पर "हो गया" कहें। गलती हो तो "मिटाओ" कहें।',
    te: 'ఒక్కో ఇంగ్లీష్ అక్షరం చెప్పండి, ఉదాహరణకు: ఆర్, ఏ, ఎమ్. అయిపోతే "అయిపోయింది" అనండి. తప్పయితే "తొలగించు" అనండి.',
    en: 'Say one letter at a time, like: R, A, M. Say "done" when finished, or "delete" to remove the last one.',
  },
  spellStartDigits: {
    hi: 'एक-एक अंक बोलें। खत्म होने पर "हो गया" कहें। गलती हो तो "मिटाओ" कहें।',
    te: 'ఒక్కో అంకె చెప్పండి. అయిపోతే "అయిపోయింది" అనండి. తప్పయితే "తొలగించు" అనండి.',
    en: 'Say one digit at a time. Say "done" when finished, or "delete" to remove the last one.',
  },
  spellNotUnderstood: {
    hi: 'कृपया एक अक्षर या अंक बोलें।', te: 'దయచేసి ఒక అక్షరం లేదా అంకె చెప్పండి.', en: 'Please say one letter or digit.',
  },
  spellDeleted: { hi: 'मिटा दिया।', te: 'తొలగించాను.', en: 'Deleted.' },
  spellSpace: { hi: 'खाली जगह', te: 'ఖాళీ', en: 'space' },
  spellEmpty: { hi: 'अभी कुछ नहीं लिखा है।', te: 'ఇంకా ఏమీ రాయలేదు.', en: 'Nothing written yet.' },
  doneWords: ['done', 'finished', 'that is all', 'हो गया', 'होगया', 'बस', 'खत्म', 'ख़त्म', 'అయిపోయింది', 'అయింది', 'చాలు', 'ఐపోయింది'],
  deleteWords: ['delete', 'remove', 'undo', 'मिटाओ', 'मिटा दो', 'मिटाएँ', 'हटाओ', 'डिलीट', 'తొలగించు', 'తీసేయి', 'డిలీట్'],

  // ---------- Login ----------
  askLogin: {
    hi: 'क्या आप सहेजा हुआ लॉगिन इस्तेमाल करना चाहते हैं? आपके पास है: {labels}। नाम बोलें, या नहीं कहें।',
    te: 'దాచిన లాగిన్ వాడాలా? మీ దగ్గర ఉన్నవి: {labels}. ఒక పేరు చెప్పండి, లేదా వద్దు అనండి.',
    en: 'Use your saved login? You have: {labels}. Say one, or say no.',
  },
  whichLogin: { hi: 'कौन सा लॉगिन? {labels}।', te: 'ఏ లాగిన్? {labels}.', en: 'Which login? {labels}.' },
  noLogin: { hi: 'नहीं, रहने दें', te: 'వద్దు', en: 'No, skip' },
  loginTap: {
    hi: '{label} लॉगिन के लिए बड़ा "पुष्टि करें" बटन दबाएँ।',
    te: '{label} లాగిన్ కోసం పెద్ద "నిర్ధారించండి" బటన్ నొక్కండి.',
    en: 'Tap the big Confirm button to use your {label} login.',
  },
  confirmButton: { hi: 'पुष्टि करें', te: 'నిర్ధారించండి', en: 'Confirm' },
  fingerprintNote: { hi: '(फ़िंगरप्रिंट की जगह)', te: '(వేలిముద్ర బదులు)', en: '(stands in for your fingerprint)' },
  pleaseTapConfirm: {
    hi: 'कृपया "पुष्टि करें" बटन दबाएँ, या पीछे कहें।',
    te: 'దయచేసి "నిర్ధారించండి" బటన్ నొక్కండి, లేదా వెనక్కి అనండి.',
    en: 'Please tap the Confirm button, or say go back.',
  },
  loginFilled: {
    hi: '{label} लॉगिन भर दिया गया। पासवर्ड छिपा रहेगा।',
    te: '{label} లాగిన్ నింపాను. పాస్‌వర్డ్ దాచే ఉంటుంది.',
    en: 'Your {label} login is filled. The password stays hidden.',
  },
  loginSkipped: { hi: 'ठीक है, बिना लॉगिन के।', te: 'సరే, లాగిన్ లేకుండా.', en: 'Okay, no login.' },
  loginLabels: {
    home: { hi: 'घर', te: 'ఇల్లు', en: 'Home' },
    college: { hi: 'कॉलेज', te: 'కాలేజీ', en: 'College' },
  },
  loginLabelWords: {
    home: ['home', 'house', 'घर', 'होम', 'ఇల్లు', 'ఇంటి', 'హోమ్'],
    college: ['college', 'कॉलेज', 'कालेज', 'कोलेज', 'కాలేజీ', 'కాలేజ్', 'కళాశాల'],
  },

  // ---------- Review and pay ----------
  reviewIntro: { hi: 'कृपया जाँच लें।', te: 'దయచేసి సరిచూసుకోండి.', en: 'Please check.' },
  reviewLine: { hi: '{label}: {value}।', te: '{label}: {value}.', en: '{label}: {value}.' },
  askPay: { hi: 'क्या मैं भुगतान करूँ?', te: 'నేను చెల్లించనా?', en: 'Shall I pay?' },
  paid: {
    hi: 'भुगतान हो गया (डेमो)। कोई पैसा नहीं कटा।',
    te: 'చెల్లింపు అయింది (డెమో). డబ్బులు ఏమీ పోలేదు.',
    en: 'Payment done (demo). No money was taken.',
  },
  paidBanner: { hi: 'भुगतान हो गया (डेमो)', te: 'చెల్లింపు అయింది (డెమో)', en: 'Payment done (demo)' },
  whichField: {
    hi: 'कौन सा हिस्सा गलत है? नाम, कंज़्यूमर नंबर, या मोबाइल नंबर?',
    te: 'ఏది తప్పు? పేరా, కన్స్యూమర్ నంబరా, లేక మొబైల్ నంబరా?',
    en: 'Which part is wrong? Name, consumer number or mobile number?',
  },
  fieldWords: {
    name: ['name', 'नाम', 'పేరు', 'naam'],
    consumer: ['consumer', 'कंज़्यूमर', 'कंज्यूमर', 'కన్స్యూమర్', 'కంస్యూమర్', 'bill'],
    mobile: ['mobile', 'phone', 'मोबाइल', 'फोन', 'फ़ोन', 'మొబైల్', 'ఫోన్'],
  },
  askSave: {
    hi: 'क्या ये जानकारी अगली बार के लिए सहेज लूँ?',
    te: 'ఈ వివరాలను తర్వాతి సారి కోసం దాచనా?',
    en: 'Save these details for next time?',
  },
  savedDone: {
    hi: 'सहेज लिया। अगली बार "मेरा नाम" या "मेरा कंज़्यूमर नंबर" कहें।',
    te: 'దాచాను. తర్వాతి సారి "నా పేరు" లేదా "నా కన్స్యూమర్ నంబర్" అనండి.',
    en: 'Saved. Next time, say “my name” or “my consumer number” to use them.',
  },
  notSaved: { hi: 'ठीक है, कुछ नहीं सहेजा।', te: 'సరే, ఏమీ దాచలేదు.', en: 'Okay, nothing was saved.' },
  allDone: {
    hi: 'सब हो गया। धन्यवाद!',
    te: 'అన్నీ అయిపోయాయి. ధన్యవాదాలు!',
    en: 'All done. Thank you!',
  },
  startAgain: { hi: 'फिर से शुरू करें', te: 'మళ్ళీ మొదలుపెట్టండి', en: 'Start again' },

  // ---------- Paper forms ----------
  askPaper: {
    hi: 'क्या आपके पास कागज़ का फ़ॉर्म है? उसकी फ़ोटो लें या अपलोड करें। आज़माने के लिए "नमूना" कहें।',
    te: 'మీ దగ్గర కాగితం ఫారం ఉందా? ఫోటో తీయండి లేదా అప్‌లోడ్ చేయండి. ప్రయత్నించడానికి "నమూనా" అనండి.',
    en: 'Do you have a paper form? Take a photo or upload one. Or say "sample" to try a sample form.',
  },
  takePhoto: { hi: 'फ़ोटो लें', te: 'ఫోటో తీయండి', en: 'Take a photo' },
  uploadPhoto: { hi: 'फ़ोटो अपलोड करें', te: 'ఫోటో అప్‌లోడ్ చేయండి', en: 'Upload a photo' },
  useSample: { hi: 'नमूना फ़ॉर्म', te: 'నమూనా ఫారం', en: 'Sample form' },
  sampleWords: ['sample', 'demo', 'example', 'नमूना', 'सैंपल', 'डेमो', 'నమూనా', 'శాంపిల్', 'డెమో'],
  pleaseTapPhoto: {
    hi: 'कृपया "फ़ोटो लें" बटन दबाएँ।',
    te: 'దయచేసి "ఫోటో తీయండి" బటన్ నొక్కండి.',
    en: 'Please tap the "Take a photo" button.',
  },
  checkingPhoto: { hi: 'फ़ोटो जाँच रहा हूँ…', te: 'ఫోటో చూస్తున్నాను…', en: 'Checking the photo…' },
  blurTip: {
    hi: 'फ़ोटो साफ़ नहीं है। फ़ोन को सीधा रखें और चारों कोने दिखाएँ।',
    te: 'ఫోటో స్పష్టంగా లేదు. ఫోన్‌ను సమంగా పట్టుకుని, నాలుగు మూలలూ కనిపించేలా తీయండి.',
    en: 'The photo is not clear. Hold the phone flat and show all four corners.',
  },
  retake: { hi: 'फिर से फ़ोटो लें', te: 'మళ్ళీ ఫోటో తీయండి', en: 'Take it again' },
  useAnyway: { hi: 'यही इस्तेमाल करें', te: 'ఇదే వాడండి', en: 'Use it anyway' },
  retakeWords: ['again', 'retake', 'new', 'फिर', 'दोबारा', 'नई', 'మళ్ళీ', 'కొత్త'],
  anywayWords: ['anyway', 'use', 'this', 'यही', 'इसी', 'ఇదే', 'ఇది'],
  askConsentSend: {
    hi: 'क्या मैं यह फ़ोटो फ़ॉर्म पढ़ने वाली सेवा को भेजूँ? इससे सिर्फ़ खाने पहचाने जाएँगे, और काम खत्म होने पर फ़ोटो मिटा दी जाएगी।',
    te: 'ఈ ఫోటోను ఫారం చదివే సేవకు పంపనా? దీనితో కేవలం గడులు గుర్తిస్తాను, పని అయ్యాక ఫోటో తొలగిస్తాను.',
    en: 'May I send this photo to the form reader? It is only used to find the boxes, and it is deleted when you finish.',
  },
  askConsentLocal: {
    hi: 'डेमो में यह फ़ोटो इसी फ़ोन पर पढ़ी जाएगी, कहीं भेजी नहीं जाएगी। काम खत्म होने पर मिटा दी जाएगी। आगे बढ़ूँ?',
    te: 'డెమోలో ఈ ఫోటోను ఈ ఫోన్‌లోనే చదువుతాను, ఎక్కడికీ పంపను. పని అయ్యాక తొలగిస్తాను. ముందుకు వెళ్లనా?',
    en: 'In demo mode I read this photo on this phone. Nothing is sent, and it is deleted when you finish. Shall I go ahead?',
  },
  consentNo: {
    hi: 'ठीक है। फ़ोटो मिटा दी गई, कुछ नहीं भेजा गया।',
    te: 'సరే. ఫోటో తొలగించాను, ఏమీ పంపలేదు.',
    en: 'Okay. The photo is deleted and nothing was sent.',
  },
  reading: { hi: 'फ़ॉर्म पढ़ रहा हूँ…', te: 'ఫారం చదువుతున్నాను…', en: 'Reading the form…' },
  readFailed: {
    hi: 'मैं फ़ॉर्म नहीं पढ़ पाया। कृपया फिर से कोशिश करें।',
    te: 'నేను ఫారం చదవలేకపోయాను. దయచేసి మళ్ళీ ప్రయత్నించండి.',
    en: 'I could not read the form. Please try again.',
  },
  mockNotice: {
    hi: 'डेमो रीडर: ये खाने एक नमूना फ़ॉर्म के हैं, आपकी फ़ोटो से नहीं पढ़े गए।',
    te: 'డెమో రీడర్: ఈ గడులు నమూనా ఫారం నుండి, మీ ఫోటో నుండి చదివినవి కావు.',
    en: 'Demo reader: these boxes come from a sample form, not from your photo.',
  },
  askFormIs: { hi: 'मुझे लगता है यह {title} है। क्या यह सही है?', te: 'ఇది {title} అని అనుకుంటున్నాను. సరైనదేనా?', en: 'I think this is a {title}. Is that right?' },
  askFormName: { hi: 'इस फ़ॉर्म का नाम क्या है?', te: 'ఈ ఫారం పేరు ఏమిటి?', en: 'What is this form called?' },
  askPurpose: { hi: 'यह फ़ॉर्म आपके लिए है या किसी और के लिए?', te: 'ఈ ఫారం మీ కోసమా, వేరే వారి కోసమా?', en: 'Is this for you or someone else?' },
  forMe: { hi: 'मेरे लिए', te: 'నా కోసం', en: 'For me' },
  forOther: { hi: 'किसी और के लिए', te: 'వేరే వారి కోసం', en: 'Someone else' },
  purposeWords: {
    me: ['me', 'myself', 'mine', 'i', 'मेरे', 'मेरा', 'मेरी', 'मैं', 'खुद', 'ख़ुद', 'अपने', 'నా', 'నాకు', 'నేనే', 'నేను', 'నాది'],
    other: ['someone', 'other', 'else', 'another', 'किसी', 'दूसरे', 'और', 'వేరే', 'ఇంకొకరి', 'ఇతరుల', 'వాళ్ళ'],
  },
  askBoxIs: { hi: 'क्या यह खाना "{label}" का है?', te: 'ఈ గడి "{label}" కోసమేనా?', en: 'Is this box {label}?' },
  boxLeftBlank: { hi: 'ठीक है, यह खाना खाली छोड़ रहा हूँ।', te: 'సరే, ఈ గడిని ఖాళీగా వదిలేస్తాను.', en: 'Okay, I will leave this box blank.' },
  askFieldYou: { hi: 'कृपया {label} बोलें।', te: 'దయచేసి {label} చెప్పండి.', en: 'Please say the {label}.' },
  askFieldOther: { hi: 'कृपया उस व्यक्ति का {label} बोलें।', te: 'దయచేసి ఆ వ్యక్తి {label} చెప్పండి.', en: 'Please say the other person’s {label}.' },
  askFieldChoice: { hi: '{label} चुनें: {options}।', te: '{label} ఎంచుకోండి: {options}.', en: 'Choose the {label}: {options}.' },
  askFieldCheck: { hi: '{label}? हाँ या नहीं बोलें।', te: '{label}? అవును లేదా కాదు అనండి.', en: '{label}? Say yes or no.' },
  signatureBlank: {
    hi: 'यह खाना हस्ताक्षर के लिए है। इसे खाली छोड़ रहा हूँ — आप खुद हस्ताक्षर करें।',
    te: 'ఈ గడి సంతకం కోసం. దీన్ని ఖాళీగా వదిలేస్తాను — మీరే సంతకం చేయండి.',
    en: 'This box is for the signature. I will leave it blank — sign it yourself.',
  },
  photoBlank: {
    hi: 'यह खाना फ़ोटो के लिए है। इसे खाली छोड़ रहा हूँ — आप खुद फ़ोटो चिपकाएँ।',
    te: 'ఈ గడి ఫోటో కోసం. దీన్ని ఖాళీగా వదిలేస్తాను — మీరే ఫోటో అతికించండి.',
    en: 'This box is for a photo. I will leave it blank — paste a photo yourself.',
  },
  fieldSkipped: { hi: 'छोड़ दिया। यह खाना खाली रहेगा।', te: 'వదిలేశాను. ఈ గడి ఖాళీగా ఉంటుంది.', en: 'Skipped. This box stays blank.' },
  requiredSkipped: {
    hi: 'यह खाना ज़रूरी है। यह खाली रहेगा — कृपया इसे हाथ से भरें।',
    te: 'ఈ గడి అవసరం. ఇది ఖాళీగా ఉంటుంది — దయచేసి చేతితో నింపండి.',
    en: 'This box is needed. It stays blank — please fill it by hand.',
  },
  dateInvalid: {
    hi: 'कृपया तारीख ऐसे बोलें: 15 अगस्त 1960।',
    te: 'దయచేసి తేదీని ఇలా చెప్పండి: 15 ఆగస్టు 1960.',
    en: 'Please say the date like this: 15 August 1960.',
  },
  panInvalid: {
    hi: 'पैन में 5 अक्षर, फिर 4 अंक, फिर 1 अक्षर होता है। कृपया फिर से बोलें।',
    te: 'పాన్‌లో 5 అక్షరాలు, తర్వాత 4 అంకెలు, తర్వాత 1 అక్షరం ఉంటాయి. దయచేసి మళ్ళీ చెప్పండి.',
    en: 'A PAN has 5 letters, then 4 digits, then 1 letter. Please say it again.',
  },
  aadhaarInvalid: {
    hi: 'यह सही आधार नंबर नहीं लगता। कृपया फिर से बोलें।',
    te: 'ఇది సరైన ఆధార్ నంబర్‌లా లేదు. దయచేసి మళ్ళీ చెప్పండి.',
    en: 'That does not look like an Aadhaar number. Please say it again.',
  },
  choiceNotUnderstood: { hi: 'कृपया इनमें से एक बोलें: {options}।', te: 'దయచేసి వీటిలో ఒకటి చెప్పండి: {options}.', en: 'Please say one of: {options}.' },
  emptyAnswer: { hi: 'मुझे कुछ समझ नहीं आया। कृपया फिर से बोलें।', te: 'నాకు ఏమీ అర్థం కాలేదు. దయచేసి మళ్ళీ చెప్పండి.', en: 'I did not catch that. Please say it again.' },
  overlayIntro: {
    hi: 'आपके जवाब फ़ॉर्म पर लगा दिए हैं। क्या मैं पीडीएफ़ बनाऊँ?',
    te: 'మీ జవాబులను ఫారం మీద పెట్టాను. పీడీఎఫ్ తయారు చేయనా?',
    en: 'Here are your answers on the form. Shall I make a PDF?',
  },
  pdfReady: {
    hi: 'पीडीएफ़ तैयार है। इसे प्रिंट करें और खुद हस्ताक्षर करें।',
    te: 'పీడీఎఫ్ సిద్ధంగా ఉంది. దీన్ని ప్రింట్ చేసి, మీరే సంతకం చేయండి.',
    en: 'The PDF is ready. Print this and sign it yourself.',
  },
  pdfFooter: {
    hi: 'इसे प्रिंट करें और खुद हस्ताक्षर करें। हस्ताक्षर और फ़ोटो के खाने खाली हैं।',
    te: 'దీన్ని ప్రింట్ చేసి మీరే సంతకం చేయండి. సంతకం, ఫోటో గడులు ఖాళీగా ఉన్నాయి.',
    en: 'Print this and sign it yourself. Signature and photo boxes are left blank.',
  },
  downloadPdf: { hi: 'पीडीएफ़ डाउनलोड करें', te: 'పీడీఎఫ్ డౌన్‌లోడ్ చేయండి', en: 'Download PDF' },
  makePdf: { hi: 'पीडीएफ़ बनाएँ', te: 'పీడీఎఫ్ తయారు చేయండి', en: 'Make PDF' },
  finishPaper: { hi: 'खत्म करें, फ़ोटो मिटाएँ', te: 'ముగించు, ఫోటో తొలగించు', en: 'Finish and delete photo' },
  askFinish: {
    hi: 'काम पूरा हो तो "हो गया" कहें, मैं फ़ोटो मिटा दूँगा।',
    te: 'పని అయితే "అయిపోయింది" అనండి, ఫోటో తొలగిస్తాను.',
    en: 'When you are finished, say "done" and I will delete the photo.',
  },
  photoDeleted: { hi: 'फ़ोटो मिटा दी गई।', te: 'ఫోటో తొలగించాను.', en: 'The photo is deleted.' },
  blank: { hi: '(खाली)', te: '(ఖాళీ)', en: '(blank)' },

  // ---------- AI key ----------
  aiSettings: { hi: 'फ़ॉर्म रीडर (AI) सेटिंग', te: 'ఫారం రీడర్ (AI) సెట్టింగ్', en: 'Form reader (AI) settings' },
  aiKeyLabel: { hi: 'Anthropic API की (इस टैब तक ही रहती है)', te: 'Anthropic API కీ (ఈ ట్యాబ్ వరకే ఉంటుంది)', en: 'Anthropic API key (kept for this tab only)' },
  aiKeySave: { hi: 'सहेजें', te: 'దాచు', en: 'Save' },
  aiKeyClear: { hi: 'हटाएँ', te: 'తీసేయి', en: 'Remove' },
  aiModeMock: { hi: 'अभी: डेमो रीडर (कोई की नहीं)', te: 'ఇప్పుడు: డెమో రీడర్ (కీ లేదు)', en: 'Now: demo reader (no key)' },
  aiModeLive: { hi: 'अभी: AI रीडर चालू', te: 'ఇప్పుడు: AI రీడర్ ఆన్', en: 'Now: AI reader on' },

  // ---------- Screens ----------
  welcomeHeading: { hi: 'फ़ॉर्म भरना आसान। बस बोलिए।', te: 'ఫారాలు సులభం. మాట్లాడండి చాలు.', en: 'Forms made easy. Just speak.' },
  welcomeSub: { hi: 'आपकी भाषा। आपकी आवाज़। आपकी मर्ज़ी।', te: 'మీ భాష. మీ గొంతు. మీ ఇష్టం.', en: 'Your language. Your voice. Your choice.' },
  getStarted: { hi: 'शुरू करें', te: 'మొదలుపెట్టండి', en: 'Get Started' },
  noAccount: { hi: 'कोई अकाउंट नहीं चाहिए', te: 'అకౌంట్ అవసరం లేదు', en: 'No account required' },
  welcomeArt: {
    hi: 'एक बुज़ुर्ग व्यक्ति मुस्कुराते हुए फ़ोन से बात कर रहे हैं',
    te: 'ఒక పెద్దవారు నవ్వుతూ ఫోన్‌తో మాట్లాడుతున్నారు',
    en: 'An elderly person smiling and speaking to a smartphone',
  },
  chooseBySpeaking: { hi: 'बोलकर चुनें', te: 'మాట్లాడి ఎంచుకోండి', en: 'Choose by speaking' },
  hearLanguage: { hi: 'सुनें', te: 'వినండి', en: 'Listen' },
  langEnglishSub: { hi: 'भारतीय अंग्रेज़ी', te: 'భారతీయ ఇంగ్లీష్', en: 'Indian English' },
  homeHeading: { hi: 'आप क्या करना चाहते हैं?', te: 'మీరు ఏమి చేయాలనుకుంటున్నారు?', en: 'What would you like to do?' },
  homeBillTitle: { hi: 'बिजली बिल भरें', te: 'కరెంట్ బిల్లు కట్టండి', en: 'Pay Electricity Bill' },
  homeBillDesc: { hi: 'अपनी आवाज़ से बिजली का बिल भरें।', te: 'మీ గొంతుతో కరెంట్ బిల్లు కట్టండి.', en: 'Pay your electricity bill using your voice.' },
  startNow: { hi: 'अभी शुरू करें', te: 'ఇప్పుడే మొదలుపెట్టండి', en: 'Start Now' },
  homeFormTitle: { hi: 'कागज़ का फ़ॉर्म भरें', te: 'కాగితం ఫారం నింపండి', en: 'Fill a Paper Form' },
  homeFormDesc: { hi: 'फ़ोटो लें और बोलकर फ़ॉर्म भरें।', te: 'ఫోటో తీసి, మాట్లాడి ఫారం నింపండి.', en: 'Take a photo and fill your form by speaking.' },
  uploadForm: { hi: 'फ़ॉर्म अपलोड करें', te: 'ఫారం అప్‌లోడ్ చేయండి', en: 'Upload Form' },
  savedDetails: { hi: 'सहेजी गई जानकारी', te: 'దాచిన వివరాలు', en: 'Saved Details' },
  helpSupport: { hi: 'मदद और सहायता', te: 'సహాయం', en: 'Help & Support' },
  stepOf: { hi: 'चरण {n} / {m}', te: 'దశ {n} / {m}', en: 'Step {n} of {m}' },
  questionOf: { hi: 'सवाल {n} / {m}', te: 'ప్రశ్న {n} / {m}', en: 'Question {n} of {m}' },
  processing: { hi: 'आपका जवाब समझ रहा हूँ…', te: 'మీ జవాబు చూస్తున్నాను…', en: 'Processing your answer…' },
  speakAgain: { hi: 'कृपया फिर से बोलें', te: 'దయచేసి మళ్ళీ చెప్పండి', en: 'Please speak again' },
  speakingNow: { hi: 'बोल रहा हूँ…', te: 'మాట్లాడుతున్నాను…', en: 'Speaking…' },
  answerGot: { hi: 'जवाब मिल गया', te: 'జవాబు అందింది', en: 'Got it' },
  youSaid: { hi: 'आपने कहा', te: 'మీరు చెప్పింది', en: 'You said' },
  transcriptEmpty: { hi: 'आप जो बोलेंगे वह यहाँ दिखेगा', te: 'మీరు చెప్పేది ఇక్కడ కనిపిస్తుంది', en: 'What you say will appear here' },
  yesCorrect: { hi: 'हाँ, सही है', te: 'అవును, సరైనదే', en: 'Yes, that’s correct' },
  noChange: { hi: 'नहीं, बदलें', te: 'కాదు, మార్చండి', en: 'No, change it' },
  typeInstead: { hi: 'लिखकर बताएँ', te: 'టైప్ చేసి చెప్పండి', en: 'Type instead' },
  chooseLogin: { hi: 'अपना सहेजा लॉगिन चुनें', te: 'మీ దాచిన లాగిన్ ఎంచుకోండి', en: 'Choose your saved login' },
  passwordPrivate: { hi: 'आपका पासवर्ड निजी रहता है।', te: 'మీ పాస్‌వర్డ్ రహస్యంగా ఉంటుంది.', en: 'Your password stays private.' },
  fingerprintChecking: { hi: 'जाँच रहा हूँ…', te: 'చూస్తున్నాను…', en: 'Checking…' },
  fingerprintDone: { hi: 'पुष्टि हो गई', te: 'నిర్ధారించబడింది', en: 'Confirmed' },
  demoTransaction: { hi: 'डेमो लेन-देन', te: 'డెమో లావాదేవీ', en: 'Demo transaction' },
  billLabel: { hi: 'बिजली बिल', te: 'కరెంట్ బిల్లు', en: 'Electricity bill' },
  customerName: { hi: 'ग्राहक का नाम', te: 'వినియోగదారు పేరు', en: 'Customer name' },
  billAmount: { hi: 'बिल की रकम', te: 'బిల్లు మొత్తం', en: 'Bill amount' },
  yesPayNow: { hi: 'हाँ, अभी भरें', te: 'అవును, ఇప్పుడే కట్టండి', en: 'Yes, Pay Now' },
  noGoBack: { hi: 'नहीं, पीछे जाएँ', te: 'వద్దు, వెనక్కి', en: 'No, Go Back' },
  paymentSuccessful: { hi: 'भुगतान सफल!', te: 'చెల్లింపు విజయవంతం!', en: 'Payment Successful!' },
  paymentSubtitle: {
    hi: 'यह डेमो लेन-देन था। कोई असली पैसा नहीं कटा।',
    te: 'ఇది డెమో లావాదేవీ. నిజమైన డబ్బులు ఏమీ పోలేదు.',
    en: 'This was a demo transaction. No real money was deducted.',
  },
  continueBtn: { hi: 'आगे बढ़ें', te: 'కొనసాగించండి', en: 'Continue' },
  continueWords: ['continue', 'next', 'ok', 'okay', 'yes', 'आगे', 'ठीक', 'हाँ', 'हां', 'कंटिन्यू', 'కొనసాగించు', 'తర్వాత', 'సరే', 'అవును'],
  saveHeading: {
    hi: 'क्या मैं ये जानकारी याद रखूँ?',
    te: 'ఈ వివరాలు గుర్తుంచుకోనా?',
    en: 'Would you like me to remember these details?',
  },
  saveDetailsBtn: { hi: 'जानकारी सहेजें', te: 'వివరాలు దాచండి', en: 'Save Details' },
  notNow: { hi: 'अभी नहीं', te: 'ఇప్పుడు వద్దు', en: 'Not Now' },
  savePrivacy: {
    hi: 'यह सिर्फ़ इसी फ़ोन में रहेगा, कहीं भेजा नहीं जाएगा। आप इसे कभी भी मिटा सकते हैं।',
    te: 'ఇది ఈ ఫోన్‌లోనే ఉంటుంది, ఎక్కడికీ పంపబడదు. ఎప్పుడైనా తొలగించవచ్చు.',
    en: 'Kept only on this phone and never sent anywhere. You can delete it at any time.',
  },
  spokenLabel: { hi: 'इस्तेमाल के लिए यह बोलें', te: 'వాడటానికి ఇది చెప్పండి', en: 'Say this to use it' },
  uploadHeading: { hi: 'क्या आपके पास कागज़ का फ़ॉर्म है?', te: 'మీ దగ్గర కాగితం ఫారం ఉందా?', en: 'Do you have a paper form?' },
  uploadGallery: { hi: 'गैलरी से अपलोड करें', te: 'గ్యాలరీ నుండి అప్‌లోడ్', en: 'Upload from Gallery' },
  cornersTip: {
    hi: 'कागज़ के चारों कोने फ़ोटो में आने चाहिए। फ़ोन को सीधा रखें।',
    te: 'కాగితం నాలుగు మూలలూ ఫోటోలో రావాలి. ఫోన్‌ను సమంగా పట్టుకోండి.',
    en: 'Keep all four corners of the paper inside the photo. Hold the phone flat.',
  },
  cornersArt: { hi: 'चारों कोनों के साथ फ़ॉर्म की फ़ोटो', te: 'నాలుగు మూలలతో ఫారం ఫోటో', en: 'A form photographed with all four corners visible' },
  detectedForm: { hi: 'पहचाना गया फ़ॉर्म', te: 'గుర్తించిన ఫారం', en: 'Detected form' },
  boxesFound: { hi: '{n} खाने मिले', te: '{n} గడులు దొరికాయి', en: '{n} boxes found' },
  required: { hi: 'ज़रूरी', te: 'తప్పనిసరి', en: 'Required' },
  leaveBlank: { hi: 'खाली रहेगा', te: 'ఖాళీగా ఉంటుంది', en: 'Stays blank' },
  formPreview: { hi: 'आपके फ़ॉर्म की फ़ोटो', te: 'మీ ఫారం ఫోటో', en: 'Photo of your form' },
  completedHeading: { hi: 'आपका फ़ॉर्म तैयार है', te: 'మీ ఫారం సిద్ధం', en: 'Your form is ready' },
  previewPdf: { hi: 'पीडीएफ़ देखें', te: 'పీడీఎఫ్ చూడండి', en: 'Preview PDF' },
  printForm: { hi: 'फ़ॉर्म प्रिंट करें', te: 'ఫారం ప్రింట్ చేయండి', en: 'Print Form' },
  signYourself: {
    hi: 'कृपया यह फ़ॉर्म प्रिंट करें और खुद हस्ताक्षर करें।',
    te: 'దయచేసి ఈ ఫారం ప్రింట్ చేసి మీరే సంతకం చేయండి.',
    en: 'Please print this form and sign it yourself.',
  },
  completeAsk: {
    hi: 'आपका फ़ॉर्म तैयार है। आप पीडीएफ़ देख, डाउनलोड या प्रिंट कर सकते हैं। काम पूरा हो तो "हो गया" कहें।',
    te: 'మీ ఫారం సిద్ధం. పీడీఎఫ్ చూడవచ్చు, డౌన్‌లోడ్ లేదా ప్రింట్ చేయవచ్చు. అయిపోతే "అయిపోయింది" అనండి.',
    en: 'Your form is ready. You can preview, download or print the PDF. Say "done" when you are finished.',
  },
  printWords: ['print', 'प्रिंट', 'ప్రింట్'],
  downloadWords: ['download', 'save', 'डाउनलोड', 'डाउनलोड करो', 'డౌన్‌లోడ్'],
  previewWords: ['preview', 'show', 'see', 'देखें', 'दिखाओ', 'చూపించు', 'చూడాలి'],
  savedEmpty: { hi: 'अभी कुछ सहेजा नहीं गया है।', te: 'ఇంకా ఏమీ దాచలేదు.', en: 'Nothing saved yet.' },
  deleteBtn: { hi: 'मिटाएँ', te: 'తొలగించు', en: 'Delete' },
  backBtn: { hi: 'वापस', te: 'వెనక్కి', en: 'Back' },
  helpBody: {
    hi: ['माइक दबाएँ और बोलें। बोलना न चाहें तो "लिखकर बताएँ" दबाएँ।', 'कभी भी कहें: "दोबारा", "पीछे", "बदलो", "छोड़ो" या "मदद"।', 'नंबर एक-एक अंक करके बोलें। 99 के लिए "डबल नौ" कह सकते हैं।', 'आवाज़ चालू या बंद करने के लिए ऊपर "आवाज़" बटन दबाएँ।', 'पासवर्ड कभी बोला या दिखाया नहीं जाता। आधार, पैन और खाता नंबर इसी फ़ोन पर रहते हैं।', 'यह डेमो है: कोई असली भुगतान नहीं होता।'],
    te: ['మైక్ నొక్కి మాట్లాడండి. మాట్లాడకూడదనుకుంటే "టైప్ చేసి చెప్పండి" నొక్కండి.', 'ఎప్పుడైనా "మళ్ళీ", "వెనక్కి", "మార్చు", "వదిలేయి" లేదా "సహాయం" అనండి.', 'నంబర్‌ను ఒక్కో అంకెగా చెప్పండి. 99 కోసం "డబుల్ తొమ్మిది" అనవచ్చు.', 'వాయిస్ ఆన్ లేదా ఆఫ్ చేయడానికి పైన "వాయిస్" బటన్ నొక్కండి.', 'పాస్‌వర్డ్ ఎప్పుడూ చెప్పబడదు, చూపబడదు. ఆధార్, పాన్, ఖాతా నంబర్లు ఈ ఫోన్‌లోనే ఉంటాయి.', 'ఇది డెమో: నిజమైన చెల్లింపు జరగదు.'],
    en: ['Tap the microphone and speak. If you prefer not to speak, tap “Type instead”.', 'At any time say “repeat”, “go back”, “change it”, “skip” or “help”.', 'Say numbers one digit at a time. You can say “double nine” for 99.', 'Tap the Voice button at the top to turn reading aloud on or off.', 'Your password is never spoken or shown. Aadhaar, PAN and account numbers stay on this phone.', 'This is a demo: no real payment is ever made.'],
  },
  langHeading: { hi: 'भाषा', te: 'భాష', en: 'Language' },
  fileOriginTip: {
    hi: 'यह ऐप फ़ाइल के रूप में खुला है, इसलिए ब्राउज़र माइक की अनुमति याद नहीं रखता। बार-बार पूछे जाने से बचने के लिए VaaniForm फ़ोल्डर में "start.command" पर डबल-क्लिक करें।',
    te: 'ఈ యాప్ ఫైల్‌గా తెరవబడింది, అందుకే బ్రౌజర్ మైక్ అనుమతిని గుర్తుంచుకోదు. మళ్ళీ మళ్ళీ అడగకుండా ఉండాలంటే VaaniForm ఫోల్డర్‌లో "start.command" పై డబుల్-క్లిక్ చేయండి.',
    en: 'This app was opened as a file, so the browser cannot remember the microphone permission. To stop the repeated prompts, double-click "start.command" in the VaaniForm folder.',
  },
  showTextIn: { hi: 'लिखा हुआ इस भाषा में दिखाएँ', te: 'రాసింది ఈ భాషలో చూపించు', en: 'Show text in' },
  voiceBtnOn: { hi: 'आवाज़: चालू', te: 'వాయిస్: ఆన్', en: 'Voice: On' },
  voiceBtnOff: { hi: 'आवाज़: बंद', te: 'వాయిస్: ఆఫ్', en: 'Voice: Off' },
  listenAgain: { hi: 'फिर सुनें', te: 'మళ్ళీ వినండి', en: 'Listen' },
  retry: { hi: 'फिर से कोशिश करें', te: 'మళ్ళీ ప్రయత్నించండి', en: 'Try again' },
  photoChosen: { hi: 'फ़ॉर्म की फ़ोटो', te: 'ఫారం ఫోటో', en: 'Form photo' },
  pdfChosen: { hi: 'PDF फ़ॉर्म', te: 'PDF ఫారం', en: 'PDF form' },

  // ---------- Voice ----------
  voiceOn: { hi: 'आवाज़ चालू — बंद करने के लिए दबाएँ', te: 'వాయిస్ ఆన్ — ఆపడానికి నొక్కండి', en: 'Voice on — tap to turn off' },
  voiceOff: { hi: 'आवाज़ बंद — चालू करने के लिए दबाएँ', te: 'వాయిస్ ఆఫ్ — ఆన్ చేయడానికి నొక్కండి', en: 'Voice off — tap to turn on' },
  voiceHeading: { hi: 'आवाज़', te: 'వాయిస్', en: 'Voice' },
  voiceReadAloud: { hi: 'संदेश ज़ोर से पढ़ें', te: 'సందేశాలను బిగ్గరగా చదువు', en: 'Read messages aloud' },
  voiceChoice: { hi: 'आवाज़ चुनें', te: 'వాయిస్ ఎంచుకోండి', en: 'Choose a voice' },
  voiceDefault: { hi: 'फ़ोन की अपनी आवाज़', te: 'ఫోన్ సొంత వాయిస్', en: 'Phone’s default voice' },
  voiceSpeed: { hi: 'गति', te: 'వేగం', en: 'Speed' },
  voicePitch: { hi: 'सुर', te: 'స్వరం', en: 'Pitch' },
  voiceVolume: { hi: 'आवाज़ का स्तर', te: 'శబ్దం', en: 'Loudness' },
  voiceStyle: { hi: 'आवाज़ का अंदाज़', te: 'వాయిస్ శైలి', en: 'Voice style' },
  styleAuto: { hi: 'अपने-आप (सबसे साफ़ आवाज़)', te: 'ఆటోమేటిక్ (అత్యంత స్పష్టమైన వాయిస్)', en: 'Automatic (smoothest voice)' },
  styleFemale: { hi: 'नरम महिला आवाज़', te: 'మృదువైన మహిళా వాయిస్', en: 'Soft female voice' },
  styleMale: { hi: 'शांत पुरुष आवाज़', te: 'ప్రశాంతమైన పురుష వాయిస్', en: 'Calm male voice' },
  styleFemaleShort: { hi: 'महिला', te: 'మహిళ', en: 'female' },
  styleMaleShort: { hi: 'पुरुष', te: 'పురుషుడు', en: 'male' },
  voiceAutoBest: { hi: 'सबसे साफ़ आवाज़', te: 'అత్యంత స్పష్టమైన వాయిస్', en: 'Smoothest voice' },
  voiceMacTip: {
    hi: 'इस डिवाइस पर इस भाषा की सिर्फ़ साधारण आवाज़ है। Mac पर ज़्यादा साफ़ आवाज़ के लिए: System Settings → Accessibility → Spoken Content → System voice → Manage Voices, और "(Enhanced)" या "(Premium)" वाली आवाज़ डाउनलोड करें। फिर ब्राउज़र दोबारा खोलें।',
    te: 'ఈ పరికరంలో ఈ భాషకు సాధారణ వాయిస్ మాత్రమే ఉంది. Mac లో మరింత మృదువైన వాయిస్ కోసం: System Settings → Accessibility → Spoken Content → System voice → Manage Voices, "(Enhanced)" లేదా "(Premium)" వాయిస్ డౌన్‌లోడ్ చేయండి. తర్వాత బ్రౌజర్ మళ్ళీ తెరవండి.',
    en: 'This device only has a basic voice for this language. For a smoother one on a Mac: System Settings → Accessibility → Spoken Content → System voice → Manage Voices, and download a voice marked "(Enhanced)" or "(Premium)". Then reopen the browser.',
  },
  voiceEngine: { hi: 'आवाज़ कहाँ से', te: 'వాయిస్ ఎక్కడి నుండి', en: 'Voice engine' },
  engineDevice: { hi: 'इस डिवाइस की आवाज़', te: 'ఈ పరికరం వాయిస్', en: 'This device’s voice' },
  engineSarvam: { hi: 'स्वाभाविक आवाज़ (Sarvam AI)', te: 'సహజమైన వాయిస్ (Sarvam AI)', en: 'Natural voice (Sarvam AI)' },
  sarvamKeyLabel: { hi: 'Sarvam API की', te: 'Sarvam API కీ', en: 'Sarvam API key' },
  sarvamRemember: { hi: 'इस कंप्यूटर पर याद रखें', te: 'ఈ కంప్యూటర్‌లో గుర్తుంచుకో', en: 'Remember on this computer' },
  sarvamGetKey: { hi: 'मुफ़्त की पाएँ: dashboard.sarvam.ai', te: 'ఉచిత కీ పొందండి: dashboard.sarvam.ai', en: 'Get a free key at dashboard.sarvam.ai' },
  sarvamSpeaker: { hi: 'बोलने वाला', te: 'మాట్లాడే వారు', en: 'Speaker' },
  sarvamReady: { hi: '✓ स्वाभाविक आवाज़ चालू है', te: '✓ సహజమైన వాయిస్ సిద్ధం', en: '✓ Natural voice is ready' },
  sarvamNeedKey: { hi: 'अपनी Sarvam API की डालें, फिर "सहेजें" दबाएँ।', te: 'మీ Sarvam API కీ ఇచ్చి "దాచు" నొక్కండి.', en: 'Paste your Sarvam API key, then tap Save.' },
  sarvamPrivacy: {
    hi: 'आवाज़ बनाने के लिए बोले जाने वाले वाक्य Sarvam AI को भेजे जाते हैं। आधार, पैन और खाता नंबर हमेशा इसी डिवाइस की आवाज़ में पढ़े जाते हैं।',
    te: 'వాయిస్ తయారీకి చెప్పే వాక్యాలు Sarvam AIకి పంపబడతాయి. ఆధార్, పాన్, ఖాతా నంబర్లు ఎప్పుడూ ఈ పరికరం వాయిస్‌లోనే చదవబడతాయి.',
    en: 'Lines that are spoken are sent to Sarvam AI to make the voice. Aadhaar, PAN and account numbers are always read by this device’s own voice.',
  },
  sarvamFailed: {
    hi: 'स्वाभाविक आवाज़ अभी नहीं मिल रही, इसलिए डिवाइस की आवाज़ इस्तेमाल हो रही है।',
    te: 'సహజమైన వాయిస్ ఇప్పుడు అందడం లేదు, అందుకే పరికరం వాయిస్ వాడుతున్నాను.',
    en: 'The natural voice is not available right now, so the device voice is used instead.',
  },
  sarvamBadKey: {
    hi: 'Sarvam की स्वीकार नहीं हुई। सेटिंग में की जाँचें। तब तक डिवाइस की आवाज़ चलेगी।',
    te: 'Sarvam కీ అంగీకరించబడలేదు. సెట్టింగ్స్‌లో కీ చూడండి. అప్పటివరకు పరికరం వాయిస్ వాడతాను.',
    en: 'The Sarvam key was not accepted. Check it in Settings; the device voice is used meanwhile.',
  },
  sarvamNoCredits: {
    hi: 'Sarvam के क्रेडिट खत्म हो गए हैं। अभी डिवाइस की आवाज़ इस्तेमाल हो रही है।',
    te: 'Sarvam క్రెడిట్లు అయిపోయాయి. ఇప్పుడు పరికరం వాయిస్ వాడుతున్నాను.',
    en: 'Your Sarvam credits have run out, so the device voice is used for now.',
  },
  sttHeading: { hi: 'आपकी बात समझना', te: 'మీ మాట అర్థం చేసుకోవడం', en: 'Understanding speech' },
  sttLabel: { hi: 'बोली पहचानने वाला', te: 'మాట గుర్తించేది', en: 'Speech recognition' },
  sttAuto: { hi: 'अपने-आप (Sarvam मिले तो वही)', te: 'ఆటోమేటిక్ (Sarvam ఉంటే అదే)', en: 'Automatic (Sarvam when available)' },
  sttSarvam: { hi: 'Sarvam AI (भारतीय लहजे के लिए बेहतर)', te: 'Sarvam AI (భారతీయ యాసకు మెరుగు)', en: 'Sarvam AI (better with Indian accents)' },
  sttDevice: { hi: 'इस डिवाइस का ब्राउज़र', te: 'ఈ పరికరం బ్రౌజర్', en: 'This device’s browser' },
  sttStatusProxy: {
    hi: '✓ Sarvam से समझ रहा हूँ (इस कंप्यूटर की .env वाली की से)। आधार, पैन और खाता नंबर डिवाइस ही सुनता है।',
    te: '✓ Sarvam ద్వారా అర్థం చేసుకుంటున్నాను (ఈ కంప్యూటర్ .env కీతో). ఆధార్, పాన్, ఖాతా నంబర్లు పరికరమే వింటుంది.',
    en: '✓ Using Sarvam (with the key from .env on this computer). Aadhaar, PAN and account numbers are heard by the device only.',
  },
  sttStatusKey: {
    hi: '✓ सेटिंग में डाली गई की से Sarvam इस्तेमाल हो रहा है।',
    te: '✓ సెట్టింగ్స్‌లో ఇచ్చిన కీతో Sarvam వాడుతున్నాను.',
    en: '✓ Using Sarvam with the key pasted in Settings.',
  },
  sttStatusDevice: { hi: 'ब्राउज़र की पहचान इस्तेमाल हो रही है।', te: 'బ్రౌజర్ గుర్తింపు వాడుతున్నాను.', en: 'Using the browser’s own recognition.' },
  sttStatusNone: {
    hi: 'Sarvam उपलब्ध नहीं: ऐप को start.command से खोलें (.env में की होनी चाहिए), या ऊपर की डालें।',
    te: 'Sarvam అందుబాటులో లేదు: యాప్‌ను start.command తో తెరవండి (.env లో కీ ఉండాలి), లేదా పైన కీ ఇవ్వండి.',
    en: 'Sarvam is not available: open the app with start.command (with the key in .env), or paste a key above.',
  },
  sarvamProxyReady: {
    hi: '✓ इस कंप्यूटर की .env वाली की इस्तेमाल हो रही है',
    te: '✓ ఈ కంప్యూటర్ .env కీ వాడుతున్నాను',
    en: '✓ Using the Sarvam key from .env on this computer',
  },
  sttFailed: {
    hi: 'Sarvam अभी जवाब नहीं दे रहा, इसलिए ब्राउज़र आपकी बात सुन रहा है।',
    te: 'Sarvam ఇప్పుడు స్పందించడం లేదు, అందుకే బ్రౌజర్ మీ మాట వింటోంది.',
    en: 'Sarvam is not answering right now, so the browser is listening instead.',
  },
  sttBadKey: {
    hi: 'Sarvam की स्वीकार नहीं हुई। .env में SARVAM_API_KEY जाँचें। तब तक ब्राउज़र सुनेगा।',
    te: 'Sarvam కీ అంగీకరించబడలేదు. .env లో SARVAM_API_KEY చూడండి. అప్పటివరకు బ్రౌజర్ వింటుంది.',
    en: 'The Sarvam key was not accepted. Check SARVAM_API_KEY in .env; the browser listens meanwhile.',
  },
  voiceTest: { hi: 'आवाज़ सुनें', te: 'వాయిస్ వినండి', en: 'Try the voice' },
  aiHeading: { hi: 'फ़ॉर्म रीडर (AI)', te: 'ఫారం రీడర్ (AI)', en: 'Form reader (AI)' },

  // ---------- Chat ----------
  greeting: {
    hi: 'नमस्ते! बताइए क्या करना है, या फ़ॉर्म या फ़ोटो जोड़ने के लिए + दबाएँ। मैं कागज़ के फ़ॉर्म भर सकता हूँ और डेमो बिजली बिल भर सकता हूँ।',
    te: 'నమస్తే! ఏమి కావాలో చెప్పండి, లేదా ఫారం లేదా ఫోటో జోడించడానికి + నొక్కండి. నేను కాగితం ఫారాలు నింపగలను, డెమో కరెంట్ బిల్లు కట్టగలను.',
    en: 'Hello! Tell me what you need, or tap + to add a form or photo. I can fill paper forms and pay a demo electricity bill.',
  },
  speakLabel: { hi: 'मैं बोलता हूँ', te: 'నేను మాట్లాడేది', en: 'I speak' },
  showLabel: { hi: 'दिखाएँ', te: 'చూపించు', en: 'Show in' },
  settings: { hi: 'सेटिंग', te: 'సెట్టింగ్స్', en: 'Settings' },
  close: { hi: 'बंद करें', te: 'మూసివేయి', en: 'Close' },
  plusLabel: { hi: 'फ़ॉर्म या फ़ोटो जोड़ें', te: 'ఫారం లేదా ఫోటో జోడించండి', en: 'Add a form or photo' },
  menuCamera: { hi: 'फ़ोटो लें', te: 'ఫోటో తీయండి', en: 'Take a photo' },
  menuUpload: { hi: 'फ़ोटो या PDF अपलोड करें', te: 'ఫోటో లేదా PDF అప్‌లోడ్', en: 'Upload a photo or PDF' },
  menuSample: { hi: 'नमूना फ़ॉर्म आज़माएँ', te: 'నమూనా ఫారం ప్రయత్నించండి', en: 'Try a sample form' },
  menuBill: { hi: 'बिजली बिल भरें (डेमो)', te: 'కరెంట్ బిల్లు (డెమో)', en: 'Pay electricity bill (demo)' },
  send: { hi: 'भेजें', te: 'పంపు', en: 'Send' },
  replay: { hi: 'फिर से सुनें', te: 'మళ్ళీ వినండి', en: 'Play again' },
  thinking: { hi: 'सोच रहा हूँ…', te: 'ఆలోచిస్తున్నాను…', en: 'Thinking…' },
  typeOrSpeak: { hi: 'लिखें या माइक दबाएँ', te: 'టైప్ చేయండి లేదా మైక్ నొక్కండి', en: 'Type, or tap the mic' },
  aiUnavailable: {
    hi: 'मैं अभी इस दस्तावेज़ का विश्लेषण नहीं कर सकता। आप फिर से कोशिश कर सकते हैं।',
    te: 'నేను ఇప్పుడు ఈ పత్రాన్ని విశ్లేషించలేకపోతున్నాను. మీరు మళ్ళీ ప్రయత్నించవచ్చు.',
    en: 'I cannot analyse this document right now. You can try again.',
  },
  useSampleInstead: {
    hi: 'नमूना फ़ॉर्म आज़माएँ',
    te: 'నమూనా ఫారం వాడండి',
    en: 'Use sample form',
  },
  aiProxyNote: {
    hi: 'सुरक्षा नोट: ब्राउज़र में API की केवल स्थानीय डेमो के लिए है। प्रोडक्शन के लिए सुरक्षित बैकएंड प्रॉक्सी ज़रूरी है।',
    te: 'భద్రతా గమనిక: బ్రౌజర్ API కీ లోకల్ డెమో కోసం మాత్రమే. ప్రొడక్షన్‌కు సురక్షిత బ్యాకెండ్ ప్రాక్సీ అవసరం.',
    en: 'Security note: browser API keys are for local demo only. Production deployment requires a secure backend or serverless proxy.',
  },
  loginSimulatedNote: {
    hi: 'डेमो लॉगिन पुष्टि: कोई असली पासवर्ड या बैंकिंग जानकारी सहेजी नहीं जाती।',
    te: 'డెమో లాగిన్ నిర్ధారణ: అసలు పాస్‌వర్డ్‌లు లేదా బ్యాంక్ వివరాలు దాచబడవు.',
    en: 'Simulated login confirmation only. No real passwords or banking credentials are stored.',
  },
  voiceCaptionLabel: {
    hi: 'सहायक:',
    te: 'సహాయకుడు:',
    en: 'Assistant:',
  },
  aiError: {
    hi: 'AI अभी जवाब नहीं दे रहा। अब मैं खुद एक-एक सवाल पूछूँगा।',
    te: 'AI ఇప్పుడు జవాబు ఇవ్వడం లేదు. ఇక నేనే ఒక్కో ప్రశ్న అడుగుతాను.',
    en: 'The AI is not answering right now. I will ask the questions myself.',
  },
  translationNeedsKey: {
    hi: 'दूसरी भाषा में अनुवाद के लिए AI की चाहिए (⚙ सेटिंग)।',
    te: 'వేరే భాషలోకి అనువాదానికి AI కీ కావాలి (⚙ సెట్టింగ్స్).',
    en: 'Translating into another language needs the AI key (⚙ Settings).',
  },
  pdfNeedsKey: {
    hi: 'PDF पढ़ने के लिए AI की चाहिए। कृपया फ़ॉर्म की फ़ोटो लें।',
    te: 'PDF చదవడానికి AI కీ కావాలి. దయచేసి ఫారం ఫోటో తీయండి.',
    en: 'To read a PDF I need the AI key. Please take a photo of the form instead.',
  },
  askPaperChat: {
    hi: 'फ़ॉर्म की फ़ोटो लेने या अपलोड करने के लिए + दबाएँ। या आज़माने के लिए "नमूना" कहें।',
    te: 'ఫారం ఫోటో తీయడానికి లేదా అప్‌లోడ్ చేయడానికి + నొక్కండి. లేదా ప్రయత్నించడానికి "నమూనా" అనండి.',
    en: 'Tap + to take a photo of the form or upload it. Or say "sample" to try a sample form.',
  },
  askConsentAi: {
    hi: 'क्या मैं यह फ़ॉर्म और आपके जवाब AI को भेजूँ, ताकि वह सवाल पूछ सके? आधार, पैन और खाता नंबर इसी फ़ोन पर रहेंगे। काम खत्म होने पर फ़ोटो मिटा दी जाएगी।',
    te: 'ప్రశ్నలు అడగడానికి ఈ ఫారం, మీ జవాబులను AIకి పంపనా? ఆధార్, పాన్, ఖాతా నంబర్లు ఈ ఫోన్‌లోనే ఉంటాయి. పని అయ్యాక ఫోటో తొలగిస్తాను.',
    en: 'May I send this form and your answers to the AI so it can ask you the questions? Aadhaar, PAN and account numbers stay on this phone. The photo is deleted when you finish.',
  },
  photoDeletedBubble: { hi: '(फ़ोटो मिटा दी गई)', te: '(ఫోటో తొలగించబడింది)', en: '(photo deleted)' },
  answerSheetTitle: { hi: 'जवाब: {title}', te: 'జవాబులు: {title}', en: 'Answers for: {title}' },
  answerSheetNote: {
    hi: 'इन जवाबों को फ़ॉर्म में लिखें और खुद हस्ताक्षर करें।',
    te: 'ఈ జవాబులను ఫారంలో రాసి, మీరే సంతకం చేయండి.',
    en: 'Copy these answers onto the form and sign it yourself.',
  },
  pdfAnswersIntro: {
    hi: 'सारे जवाब तैयार हैं। क्या मैं जवाबों की पीडीएफ़ बनाऊँ?',
    te: 'జవాబులన్నీ సిద్ధం. జవాబుల పీడీఎఫ్ తయారు చేయనా?',
    en: 'All the answers are ready. Shall I make a PDF of the answers?',
  },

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
    '': 'gy',      // ज्ञ, replaced before mapping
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
