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
};

// Join one line from every language, for messages shown before a language is chosen.
function allLanguages(key) {
  return I18N.order.map((l) => I18N[key][l]).join(' · ');
}
