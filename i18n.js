// VaaniForm translator — the languages it translates, and the app's own text.
// The app's buttons and help are in Hindi, Telugu and English (ui: hi | te | en);
// conversations can be in any of the 11 languages below.

const LANGUAGES = [
  { code: 'hi', native: 'हिन्दी', english: 'Hindi' },
  { code: 'en', native: 'English', english: 'English (India)' },
  { code: 'te', native: 'తెలుగు', english: 'Telugu' },
  { code: 'ta', native: 'தமிழ்', english: 'Tamil' },
  { code: 'kn', native: 'ಕನ್ನಡ', english: 'Kannada' },
  { code: 'ml', native: 'മലയാളം', english: 'Malayalam' },
  { code: 'mr', native: 'मराठी', english: 'Marathi' },
  { code: 'bn', native: 'বাংলা', english: 'Bengali' },
  { code: 'gu', native: 'ગુજરાતી', english: 'Gujarati' },
  { code: 'pa', native: 'ਪੰਜਾਬੀ', english: 'Punjabi' },
  { code: 'od', native: 'ଓଡ଼ିଆ', english: 'Odia' },
];
const LANGUAGE_CODES = LANGUAGES.map((l) => l.code);
const UI_LANGS = ['hi', 'te', 'en'];
const langInfo = (code) => LANGUAGES.find((l) => l.code === code) || LANGUAGES[1];

const I18N = {
  // ---------- Welcome ----------
  welcomeHeading: { hi: 'अपनी भाषा बोलिए। सब समझेंगे।', te: 'మీ భాషలో మాట్లాడండి. అందరికీ అర్థమవుతుంది.', en: 'Speak your language. Be understood.' },
  welcomeSub: {
    hi: 'किसी से भी बात करें, 11 भारतीय भाषाओं में।',
    te: 'ఎవరితోనైనా మాట్లాడండి, 11 భారతీయ భాషల్లో.',
    en: 'Talk with anyone, in 11 Indian languages.',
  },
  welcomeArt: { hi: 'दो लोग अलग-अलग भाषाओं में बात करते हुए', te: 'రెండు వేర్వేరు భాషల్లో మాట్లాడుకుంటున్న ఇద్దరు', en: 'Two people talking in different languages' },
  getStarted: { hi: 'शुरू करें', te: 'మొదలుపెట్టండి', en: 'Get Started' },
  noAccount: { hi: 'कोई अकाउंट नहीं चाहिए', te: 'అకౌంట్ అవసరం లేదు', en: 'No account required' },

  // ---------- Home ----------
  homeHeading: { hi: 'आप क्या करना चाहते हैं?', te: 'మీరు ఏమి చేయాలనుకుంటున్నారు?', en: 'What would you like to do?' },
  homeTranslateTitle: { hi: 'बातचीत का अनुवाद', te: 'సంభాషణ అనువాదం', en: 'Translate a conversation' },
  homeTranslateDesc: { hi: 'दूसरी भाषा बोलने वाले से बात करें।', te: 'వేరే భాష మాట్లాడే వారితో మాట్లాడండి.', en: 'Talk with someone who speaks another language.' },
  homeTranslateBtn: { hi: 'बात शुरू करें', te: 'మాట్లాడటం మొదలుపెట్టండి', en: 'Start talking' },
  homeFormTitle: { hi: 'फ़ॉर्म भरें', te: 'ఫారం నింపండి', en: 'Fill a form' },
  homeFormDesc: { hi: 'फ़ॉर्म की फ़ोटो लें और अपनी भाषा में बोलकर भरें।', te: 'ఫారం ఫోటో తీసి, మీ భాషలో మాట్లాడి నింపండి.', en: 'Take a photo of a form and fill it by speaking your language.' },
  homeFormBtn: { hi: 'फ़ॉर्म अपलोड करें', te: 'ఫారం అప్‌లోడ్ చేయండి', en: 'Upload Form' },
  home: { hi: 'होम', te: 'హోమ్', en: 'Home' },

  // ---------- Filling a form ----------
  formLangHeading: { hi: 'आप किस भाषा में बोलेंगे?', te: 'మీరు ఏ భాషలో మాట్లాడతారు?', en: 'Which language will you speak?' },
  continueBtn: { hi: 'आगे बढ़ें', te: 'కొనసాగించండి', en: 'Continue' },
  uploadHeading: { hi: 'क्या आपके पास कागज़ का फ़ॉर्म है?', te: 'మీ దగ్గర కాగితం ఫారం ఉందా?', en: 'Do you have a paper form?' },
  cornersTip: {
    hi: 'कागज़ के चारों कोने फ़ोटो में आने चाहिए। फ़ोन को सीधा रखें।',
    te: 'కాగితం నాలుగు మూలలూ ఫోటోలో రావాలి. ఫోన్‌ను సమంగా పట్టుకోండి.',
    en: 'Keep all four corners of the paper in the photo. Hold the phone flat.',
  },
  cornersArt: { hi: 'चारों कोनों के साथ फ़ॉर्म की फ़ोटो', te: 'నాలుగు మూలలతో ఫారం ఫోటో', en: 'A form photographed with all four corners visible' },
  takePhoto: { hi: 'फ़ोटो लें', te: 'ఫోటో తీయండి', en: 'Take a Photo' },
  uploadGallery: { hi: 'गैलरी से अपलोड करें', te: 'గ్యాలరీ నుండి అప్‌లోడ్', en: 'Upload from Gallery' },
  useSample: { hi: 'नमूना फ़ॉर्म आज़माएँ', te: 'నమూనా ఫారం ప్రయత్నించండి', en: 'Try a sample form' },
  formPrivacy: {
    hi: 'फ़ोटो सिर्फ़ खाने पहचानने के लिए Sarvam AI को भेजी जाती है और काम पूरा होने पर मिटा दी जाती है। आधार, पैन और खाता नंबर इसी फ़ोन पर रहते हैं।',
    te: 'ఫోటోను గడులు గుర్తించడానికి మాత్రమే Sarvam AIకి పంపుతాము, పని అయ్యాక తొలగిస్తాము. ఆధార్, పాన్, ఖాతా నంబర్లు ఈ ఫోన్‌లోనే ఉంటాయి.',
    en: 'The photo is sent to Sarvam AI only to find the boxes, and deleted when you finish. Aadhaar, PAN and account numbers stay on this phone.',
  },
  pdfNotSupported: {
    hi: 'PDF अभी नहीं पढ़ी जा सकती। कृपया फ़ॉर्म की फ़ोटो लें।',
    te: 'PDF ఇంకా చదవలేను. దయచేసి ఫారం ఫోటో తీయండి.',
    en: 'PDF files can’t be read yet. Please take a photo of the form instead.',
  },
  blurTip: {
    hi: 'फ़ोटो साफ़ नहीं है। फ़ोन को सीधा रखें और चारों कोने दिखाएँ।',
    te: 'ఫోటో స్పష్టంగా లేదు. ఫోన్‌ను సమంగా పట్టుకుని, నాలుగు మూలలూ కనిపించేలా తీయండి.',
    en: 'The photo is not clear. Hold the phone flat and show all four corners.',
  },
  retake: { hi: 'फिर से फ़ोटो लें', te: 'మళ్ళీ ఫోటో తీయండి', en: 'Take it again' },
  useAnyway: { hi: 'यही इस्तेमाल करें', te: 'ఇదే వాడండి', en: 'Use it anyway' },
  sendPhotoAsk: {
    hi: 'खाने पहचानने के लिए यह फ़ोटो Sarvam AI को भेजूँ?',
    te: 'గడులు గుర్తించడానికి ఈ ఫోటోను Sarvam AIకి పంపనా?',
    en: 'Send this photo to Sarvam AI to find the boxes?',
  },
  sendYes: { hi: 'हाँ, पढ़ें', te: 'అవును, చదువు', en: 'Yes, read it' },
  sendNo: { hi: 'नहीं, दूसरी फ़ोटो', te: 'వద్దు, వేరే ఫోటో', en: 'No, another photo' },
  readingForm: { hi: 'फ़ॉर्म पढ़ रहा हूँ…', te: 'ఫారం చదువుతున్నాను…', en: 'Reading the form…' },
  readFailed: {
    hi: 'फ़ॉर्म पढ़ा नहीं जा सका। साफ़ फ़ोटो के साथ फिर कोशिश करें।',
    te: 'ఫారం చదవలేకపోయాను. స్పష్టమైన ఫోటోతో మళ్ళీ ప్రయత్నించండి.',
    en: 'Could not read the form. Please try again with a clearer photo.',
  },
  detectedHeading: { hi: 'मुझे लगता है यह है:', te: 'ఇది ఇలా అనిపిస్తోంది:', en: 'I think this is:' },
  boxesFound: { hi: '{n} खाने मिले', te: '{n} గడులు దొరికాయి', en: '{n} boxes found' },
  startFilling: { hi: 'हाँ, भरना शुरू करें', te: 'అవును, నింపడం మొదలుపెట్టండి', en: 'Yes, start filling' },
  notThisForm: { hi: 'नहीं, दूसरी फ़ोटो लें', te: 'కాదు, వేరే ఫోటో తీయండి', en: 'No, take another photo' },
  blankNote: {
    hi: 'हस्ताक्षर और फ़ोटो के खाने खाली रहेंगे — इन्हें आप खुद भरें।',
    te: 'సంతకం, ఫోటో గడులు ఖాళీగా ఉంటాయి — వాటిని మీరే పూర్తి చేయండి.',
    en: 'Signature and photo boxes stay blank — sign and paste them yourself.',
  },
  required: { hi: 'ज़रूरी', te: 'తప్పనిసరి', en: 'Required' },
  leaveBlank: { hi: 'खाली रहेगा', te: 'ఖాళీగా ఉంటుంది', en: 'Stays blank' },
  keptOnPhone: { hi: 'इसी फ़ोन पर रहेगा', te: 'ఈ ఫోన్‌లోనే ఉంటుంది', en: 'Stays on this phone' },
  questionOf: { hi: 'सवाल {n} / {m}', te: 'ప్రశ్న {n} / {m}', en: 'Question {n} of {m}' },
  sayAnswer: { hi: 'अपना जवाब बोलें, या लिखें।', te: 'మీ జవాబు చెప్పండి, లేదా టైప్ చేయండి.', en: 'Say your answer, or type it.' },
  youSaid: { hi: 'आपने कहा', te: 'మీరు చెప్పింది', en: 'You said' },
  writingOnForm: { hi: 'फ़ॉर्म की भाषा में लिख रहा हूँ…', te: 'ఫారం భాషలో రాస్తున్నాను…', en: 'Writing it in the form’s language…' },
  onForm: { hi: 'फ़ॉर्म पर लिखा जाएगा', te: 'ఫారంలో రాసేది', en: 'Will be written on the form' },
  isThisRight: { hi: 'क्या यह सही है?', te: 'ఇది సరైనదేనా?', en: 'Is this right?' },
  yesCorrect: { hi: 'हाँ, सही है', te: 'అవును, సరైనదే', en: 'Yes, that’s correct' },
  noChange: { hi: 'नहीं, बदलें', te: 'కాదు, మార్చండి', en: 'No, change it' },
  skipBox: { hi: 'छोड़ें', te: 'వదిలేయి', en: 'Skip' },
  backBox: { hi: 'पिछला', te: 'వెనక్కి', en: 'Back' },
  goBack: { hi: 'वापस जाएँ', te: 'వెనక్కి వెళ్ళండి', en: 'Go back' },
  typeHere: { hi: 'यहाँ लिखें', te: 'ఇక్కడ టైప్ చేయండి', en: 'Type here' },
  done: { hi: 'हो गया', te: 'అయిపోయింది', en: 'Done' },
  pickOne: { hi: 'एक चुनें:', te: 'ఒకటి ఎంచుకోండి:', en: 'Choose one:' },
  lengthWrong: { hi: 'मैंने {n} अंक सुने। इसमें {m} अंक होने चाहिए।', te: 'నేను {n} అంకెలు విన్నాను. ఇందులో {m} అంకెలు ఉండాలి.', en: 'I heard {n} digits. This needs {m}.' },
  noDigits: { hi: 'मुझे कोई अंक सुनाई नहीं दिया।', te: 'నాకు అంకెలు వినిపించలేదు.', en: 'I did not hear any digits.' },
  mobileInvalid: {
    hi: 'मोबाइल नंबर 10 अंकों का होता है और 6, 7, 8 या 9 से शुरू होता है।',
    te: 'మొబైల్ నంబర్ 10 అంకెలు, 6, 7, 8 లేదా 9తో మొదలవుతుంది.',
    en: 'A mobile number has 10 digits and starts with 6, 7, 8 or 9.',
  },
  aadhaarInvalid: { hi: 'यह सही आधार नंबर नहीं लगता।', te: 'ఇది సరైన ఆధార్ నంబర్‌లా లేదు.', en: 'That does not look like an Aadhaar number.' },
  panInvalid: {
    hi: 'पैन में 5 अक्षर, 4 अंक और 1 अक्षर होता है।',
    te: 'పాన్‌లో 5 అక్షరాలు, 4 అంకెలు, 1 అక్షరం ఉంటాయి.',
    en: 'A PAN has 5 letters, 4 digits, then 1 letter.',
  },
  dateInvalid: { hi: 'कृपया तारीख ऐसे बोलें: 15 अगस्त 1960।', te: 'దయచేసి తేదీని ఇలా చెప్పండి: 15 ఆగస్టు 1960.', en: 'Please say the date like: 15 August 1960.' },
  notUnderstood: { hi: 'समझ नहीं आया। कृपया फिर से बोलें।', te: 'అర్థం కాలేదు. దయచేసి మళ్ళీ చెప్పండి.', en: 'I didn’t catch that. Please say it again.' },
  convertFailed: {
    hi: 'इसे फ़ॉर्म की भाषा में नहीं लिख सका। कृपया लिखकर बताएँ।',
    te: 'దీన్ని ఫారం భాషలో రాయలేకపోయాను. దయచేసి టైప్ చేయండి.',
    en: 'Couldn’t write this in the form’s language. Please type it.',
  },
  completeHeading: { hi: 'आपका फ़ॉर्म तैयार है', te: 'మీ ఫారం సిద్ధం', en: 'Your form is ready' },
  signYourself: {
    hi: 'कृपया यह फ़ॉर्म प्रिंट करें और खुद हस्ताक्षर करें।',
    te: 'దయచేసి ఈ ఫారం ప్రింట్ చేసి మీరే సంతకం చేయండి.',
    en: 'Please print this form and sign it yourself.',
  },
  pdfFooter: {
    hi: 'इसे प्रिंट करें और खुद हस्ताक्षर करें। हस्ताक्षर और फ़ोटो के खाने खाली हैं।',
    te: 'దీన్ని ప్రింట్ చేసి మీరే సంతకం చేయండి. సంతకం, ఫోటో గడులు ఖాళీగా ఉన్నాయి.',
    en: 'Print this and sign it yourself. Signature and photo boxes are left blank.',
  },
  previewPdf: { hi: 'पीडीएफ़ देखें', te: 'పీడీఎఫ్ చూడండి', en: 'Preview PDF' },
  downloadPdf: { hi: 'पीडीएफ़ डाउनलोड करें', te: 'పీడీఎఫ్ డౌన్‌లోడ్', en: 'Download PDF' },
  printForm: { hi: 'प्रिंट करें', te: 'ప్రింట్ చేయండి', en: 'Print Form' },
  finishForm: { hi: 'खत्म करें, फ़ोटो मिटाएँ', te: 'ముగించు, ఫోటో తొలగించు', en: 'Finish and delete photo' },
  photoDeleted: { hi: 'फ़ोटो मिटा दी गई।', te: 'ఫోటో తొలగించబడింది.', en: 'The photo is deleted.' },
  blank: { hi: '(खाली)', te: '(ఖాళీ)', en: '(blank)' },

  // ---------- Choosing the two languages ----------
  setupHeading: { hi: 'कौन-सी भाषाएँ?', te: 'ఏ భాషలు?', en: 'Which languages?' },
  youSpeak: { hi: 'आप बोलते हैं', te: 'మీరు మాట్లాడేది', en: 'You speak' },
  theySpeak: { hi: 'वे बोलते हैं', te: 'వారు మాట్లాడేది', en: 'They speak' },
  swap: { hi: 'अदला-बदली', te: 'మార్చు', en: 'Swap' },
  startTalking: { hi: 'बात शुरू करें', te: 'మాట్లాడటం మొదలుపెట్టండి', en: 'Start talking' },
  changeLanguages: { hi: 'भाषा बदलें', te: 'భాష మార్చండి', en: 'Change languages' },

  // ---------- Conversation ----------
  emptyHint: {
    hi: 'हर व्यक्ति अपना बटन दबाकर बोले। अनुवाद यहाँ दिखेगा।',
    te: 'ప్రతి ఒక్కరూ తమ బటన్ నొక్కి మాట్లాడండి. అనువాదం ఇక్కడ కనిపిస్తుంది.',
    en: 'Each person taps their own button and speaks. The translation appears here.',
  },
  speakIn: { hi: '{lang} में बोलें', te: '{lang}లో మాట్లాడండి', en: 'Speak {lang}' },
  tapToFinish: { hi: 'खत्म करने के लिए दबाएँ', te: 'ముగించడానికి నొక్కండి', en: 'Tap to finish' },
  listeningIn: { hi: 'सुन रहा हूँ… ({lang})', te: 'వింటున్నాను… ({lang})', en: 'Listening… ({lang})' },
  understanding: { hi: 'समझ रहा हूँ…', te: 'అర్థం చేసుకుంటున్నాను…', en: 'Understanding…' },
  translating: { hi: 'अनुवाद हो रहा है…', te: 'అనువదిస్తున్నాను…', en: 'Translating…' },
  heardNothing: {
    hi: 'कुछ सुनाई नहीं दिया। बटन दबाकर फिर बोलें।',
    te: 'ఏమీ వినిపించలేదు. బటన్ నొక్కి మళ్ళీ మాట్లాడండి.',
    en: 'I could not hear anything. Tap the button and speak again.',
  },
  translateFailed: { hi: 'अनुवाद नहीं हो सका।', te: 'అనువదించలేకపోయాను.', en: 'Could not translate this.' },
  retry: { hi: 'फिर कोशिश करें', te: 'మళ్ళీ ప్రయత్నించండి', en: 'Try again' },
  play: { hi: 'सुनें', te: 'వినండి', en: 'Listen' },
  copy: { hi: 'कॉपी', te: 'కాపీ', en: 'Copy' },
  copied: { hi: 'कॉपी हो गया', te: 'కాపీ అయింది', en: 'Copied' },
  clear: { hi: 'बातचीत मिटाएँ', te: 'సంభాషణ తొలగించు', en: 'Clear conversation' },
  clearAgain: { hi: 'मिटाने के लिए फिर दबाएँ', te: 'తొలగించడానికి మళ్ళీ నొక్కండి', en: 'Tap again to clear' },
  type: { hi: 'लिखें', te: 'టైప్', en: 'Type' },
  typeIn: { hi: '{lang} में लिखें', te: '{lang}లో టైప్ చేయండి', en: 'Type in {lang}' },
  send: { hi: 'अनुवाद करें', te: 'అనువదించు', en: 'Translate' },
  cancel: { hi: 'रद्द करें', te: 'రద్దు', en: 'Cancel' },
  saidBy: { hi: '{lang} में कहा', te: '{lang}లో చెప్పారు', en: 'Said in {lang}' },
  needSarvam: {
    hi: 'अनुवाद के लिए Sarvam चाहिए: VaaniForm को start.command से खोलें (.env में SARVAM_API_KEY हो), या सेटिंग में की डालें।',
    te: 'అనువాదానికి Sarvam కావాలి: VaaniForm ను start.command తో తెరవండి (.env లో SARVAM_API_KEY ఉండాలి), లేదా సెట్టింగ్స్‌లో కీ ఇవ్వండి.',
    en: 'Translation needs Sarvam: open VaaniForm with start.command (with SARVAM_API_KEY in .env), or add a key in Settings.',
  },
  privacyNote: {
    hi: 'जो बोला जाता है, उसे सुनने, अनुवाद करने और बोलने के लिए Sarvam AI को भेजा जाता है। कुछ भी सहेजा नहीं जाता।',
    te: 'చెప్పినదాన్ని వినడానికి, అనువదించడానికి, పలకడానికి Sarvam AIకి పంపుతాము. ఏదీ దాచబడదు.',
    en: 'What is said is sent to Sarvam AI to hear, translate and speak it. Nothing is saved.',
  },

  // ---------- Microphone ----------
  micUnavailable: {
    hi: 'माइक्रोफ़ोन उपलब्ध नहीं है। "लिखें" दबाकर टाइप करें।',
    te: 'మైక్రోఫోన్ అందుబాటులో లేదు. "టైప్" నొక్కి టైప్ చేయండి.',
    en: 'The microphone is not available. Tap "Type" to type instead.',
  },
  micDenied: {
    hi: 'माइक्रोफ़ोन की अनुमति बंद है। ब्राउज़र में अनुमति दें, या "लिखें" दबाएँ।',
    te: 'మైక్రోఫోన్ అనుమతి లేదు. బ్రౌజర్‌లో అనుమతి ఇవ్వండి, లేదా "టైప్" నొక్కండి.',
    en: 'Microphone permission is off. Allow it in the browser, or tap "Type".',
  },
  micInsecure: {
    hi: 'माइक के लिए ऐप को start.command से (localhost पर) खोलें।',
    te: 'మైక్ కోసం యాప్‌ను start.command తో (localhost లో) తెరవండి.',
    en: 'To use the microphone, open the app with start.command (on localhost).',
  },
  micTryAgain: { hi: 'फिर कोशिश करें', te: 'మళ్ళీ ప్రయత్నించండి', en: 'Try again' },
  needsInternet: {
    hi: 'आवाज़ पहचानने के लिए इंटरनेट चाहिए।',
    te: 'మాట గుర్తించడానికి ఇంటర్నెట్ కావాలి.',
    en: 'Voice recognition needs an internet connection.',
  },
  fileOriginTip: {
    hi: 'यह ऐप फ़ाइल के रूप में खुला है। माइक और Sarvam के लिए "start.command" पर डबल-क्लिक करें।',
    te: 'ఈ యాప్ ఫైల్‌గా తెరవబడింది. మైక్, Sarvam కోసం "start.command" పై డబుల్-క్లిక్ చేయండి.',
    en: 'This app was opened as a file. For the microphone and Sarvam, double-click "start.command".',
  },
  sttFailed: {
    hi: 'Sarvam से जवाब नहीं मिला। बटन दबाकर फिर से बोलें।',
    te: 'Sarvam నుండి జవాబు రాలేదు. బటన్ నొక్కి మళ్ళీ చెప్పండి.',
    en: 'Sarvam did not answer that time. Tap the button and say it again.',
  },
  helperStopped: {
    hi: 'VaaniForm का सर्वर बंद हो गया है। start.command पर फिर से डबल-क्लिक करें और उसकी विंडो खुली रखें।',
    te: 'VaaniForm సర్వర్ ఆగిపోయింది. start.command మీద మళ్ళీ డబుల్-క్లిక్ చేసి, దాని విండో తెరిచే ఉంచండి.',
    en: 'VaaniForm’s server has stopped. Double-click start.command again and keep its window open.',
  },
  helperBack: {
    hi: 'VaaniForm का सर्वर फिर से चल रहा है।',
    te: 'VaaniForm సర్వర్ మళ్ళీ పనిచేస్తోంది.',
    en: 'VaaniForm’s server is running again.',
  },
  sayAgain: {
    hi: 'यह ठीक से नहीं पहुँचा। बटन दबाकर फिर से बोलें।',
    te: 'ఇది సరిగ్గా అందలేదు. బటన్ నొక్కి మళ్ళీ చెప్పండి.',
    en: 'That did not come through. Tap the button and say it again.',
  },
  sttBadKey: {
    hi: 'Sarvam की कुंजी स्वीकार नहीं हुई। .env में SARVAM_API_KEY जाँचें।',
    te: 'Sarvam కీ అంగీకరించబడలేదు. .env లో SARVAM_API_KEY చూడండి.',
    en: 'The Sarvam key was not accepted. Check SARVAM_API_KEY in .env.',
  },
  sarvamNoCredits: {
    hi: 'Sarvam के क्रेडिट खत्म हो गए हैं।',
    te: 'Sarvam క్రెడిట్లు అయిపోయాయి.',
    en: 'Your Sarvam credits have run out.',
  },
  sarvamFailed: {
    hi: 'स्वाभाविक आवाज़ अभी नहीं मिल रही, इसलिए डिवाइस की आवाज़ इस्तेमाल हो रही है।',
    te: 'సహజమైన వాయిస్ ఇప్పుడు అందడం లేదు, అందుకే పరికరం వాయిస్ వాడుతున్నాను.',
    en: 'The natural voice is not available right now, so the device voice is used instead.',
  },

  // ---------- Top bar ----------
  voiceBtnOn: { hi: 'आवाज़: चालू', te: 'వాయిస్: ఆన్', en: 'Voice: On' },
  voiceBtnOff: { hi: 'आवाज़: बंद', te: 'వాయిస్: ఆఫ్', en: 'Voice: Off' },
  voiceOnHint: { hi: 'अनुवाद ज़ोर से पढ़े जा रहे हैं — बंद करने के लिए दबाएँ', te: 'అనువాదాలు బిగ్గరగా చదువుతున్నాను — ఆపడానికి నొక్కండి', en: 'Translations are read aloud — tap to turn off' },
  voiceOffHint: { hi: 'अनुवाद ज़ोर से पढ़ने के लिए दबाएँ', te: 'అనువాదాలు బిగ్గరగా చదవడానికి నొక్కండి', en: 'Tap to read translations aloud' },
  settings: { hi: 'सेटिंग', te: 'సెట్టింగ్స్', en: 'Settings' },
  close: { hi: 'बंद करें', te: 'మూసివేయి', en: 'Close' },

  // ---------- Settings ----------
  voiceHeading: { hi: 'अनुवाद की आवाज़', te: 'అనువాదం వాయిస్', en: 'Voice for translations' },
  voiceReadAloud: { hi: 'अनुवाद ज़ोर से पढ़ें', te: 'అనువాదాలు బిగ్గరగా చదువు', en: 'Read translations aloud' },
  voiceEngine: { hi: 'आवाज़ कहाँ से', te: 'వాయిస్ ఎక్కడి నుండి', en: 'Voice engine' },
  engineAuto: { hi: 'अपने-आप (Sarvam मिले तो वही)', te: 'ఆటోమేటిక్ (Sarvam ఉంటే అదే)', en: 'Automatic (Sarvam when available)' },
  engineSarvam: { hi: 'स्वाभाविक आवाज़ (Sarvam AI)', te: 'సహజమైన వాయిస్ (Sarvam AI)', en: 'Natural voice (Sarvam AI)' },
  engineDevice: { hi: 'इस डिवाइस की आवाज़', te: 'ఈ పరికరం వాయిస్', en: 'This device’s voice' },
  sarvamSpeaker: { hi: 'बोलने वाला', te: 'మాట్లాడే వారు', en: 'Speaker' },
  voiceStyle: { hi: 'आवाज़ का अंदाज़', te: 'వాయిస్ శైలి', en: 'Voice style' },
  styleAuto: { hi: 'अपने-आप', te: 'ఆటోమేటిక్', en: 'Automatic' },
  styleFemale: { hi: 'नरम महिला आवाज़', te: 'మృదువైన మహిళా వాయిస్', en: 'Soft female voice' },
  styleMale: { hi: 'शांत पुरुष आवाज़', te: 'ప్రశాంతమైన పురుష వాయిస్', en: 'Calm male voice' },
  voiceSpeed: { hi: 'गति', te: 'వేగం', en: 'Speed' },
  voiceTest: { hi: 'आवाज़ सुनें', te: 'వాయిస్ వినండి', en: 'Try the voice' },
  voiceSample: { hi: 'नमस्ते, मैं आपकी बात का अनुवाद करूँगा।', te: 'నమస్తే, నేను మీ మాటను అనువదిస్తాను.', en: 'Hello, I will translate what you say.' },
  sttHeading: { hi: 'बोली पहचानना', te: 'మాట గుర్తింపు', en: 'Speech recognition' },
  sttAuto: { hi: 'अपने-आप (Sarvam मिले तो वही)', te: 'ఆటోమేటిక్ (Sarvam ఉంటే అదే)', en: 'Automatic (Sarvam when available)' },
  sttSarvam: { hi: 'Sarvam AI (भारतीय लहजे के लिए बेहतर)', te: 'Sarvam AI (భారతీయ యాసకు మెరుగు)', en: 'Sarvam AI (better with Indian accents)' },
  sttDevice: { hi: 'इस डिवाइस का ब्राउज़र', te: 'ఈ పరికరం బ్రౌజర్', en: 'This device’s browser' },
  sarvamHeading: { hi: 'Sarvam AI', te: 'Sarvam AI', en: 'Sarvam AI' },
  sarvamProxyReady: {
    hi: '✓ इस कंप्यूटर की .env वाली की इस्तेमाल हो रही है',
    te: '✓ ఈ కంప్యూటర్ .env కీ వాడుతున్నాను',
    en: '✓ Using the Sarvam key from .env on this computer',
  },
  sarvamReady: { hi: '✓ सेटिंग में डाली गई की इस्तेमाल हो रही है', te: '✓ సెట్టింగ్స్‌లో ఇచ్చిన కీ వాడుతున్నాను', en: '✓ Using the key pasted below' },
  sarvamNeedKey: {
    hi: 'Sarvam उपलब्ध नहीं। ऐप को start.command से खोलें, या नीचे की डालें।',
    te: 'Sarvam అందుబాటులో లేదు. యాప్‌ను start.command తో తెరవండి, లేదా కింద కీ ఇవ్వండి.',
    en: 'Sarvam is not available. Open the app with start.command, or paste a key below.',
  },
  sarvamKeyLabel: { hi: 'Sarvam API की', te: 'Sarvam API కీ', en: 'Sarvam API key' },
  sarvamRemember: { hi: 'इस कंप्यूटर पर याद रखें', te: 'ఈ కంప్యూటర్‌లో గుర్తుంచుకో', en: 'Remember on this computer' },
  save: { hi: 'सहेजें', te: 'దాచు', en: 'Save' },
  remove: { hi: 'हटाएँ', te: 'తీసేయి', en: 'Remove' },
  sarvamGetKey: { hi: 'मुफ़्त की पाएँ: dashboard.sarvam.ai', te: 'ఉచిత కీ పొందండి: dashboard.sarvam.ai', en: 'Get a free key at dashboard.sarvam.ai' },
  uiLanguage: { hi: 'ऐप की भाषा', te: 'యాప్ భాష', en: 'App language' },
  trStyle: { hi: 'अनुवाद का अंदाज़', te: 'అనువాద శైలి', en: 'Translation style' },
  trEveryday: { hi: 'रोज़मर्रा (जैसे लोग बोलते हैं)', te: 'రోజువారీ (మాట్లాడే విధంగా)', en: 'Everyday (as people speak)' },
  trFormal: { hi: 'औपचारिक (शुद्ध शब्द)', te: 'అధికారిక (శుద్ధ పదాలు)', en: 'Formal (traditional words)' },
};

const t0 = (key, lang) => {
  const v = I18N[key];
  if (!v) return key;
  return v[lang] != null ? v[lang] : v.en;
};
