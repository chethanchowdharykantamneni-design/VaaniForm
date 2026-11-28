// First Sarvam speech-to-text call: transcribe one audio file and print the result.
// Run: node --env-file=.env stt-first-call.mjs path/to/audio.wav [language_code]
// The key comes from SARVAM_API_KEY in .env (never hardcoded or printed).
import fs from 'node:fs';
import { SarvamAIClient } from 'sarvamai';

const [file, language = 'unknown'] = process.argv.slice(2);
if (!file) {
  console.error('Usage: node --env-file=.env stt-first-call.mjs <audio file> [hi-IN | te-IN | en-IN | unknown]');
  process.exit(1);
}
if (!process.env.SARVAM_API_KEY) {
  console.error('SARVAM_API_KEY is not set. Put it in .env and run with --env-file=.env');
  process.exit(1);
}

const client = new SarvamAIClient({ apiSubscriptionKey: process.env.SARVAM_API_KEY });

const result = await client.speechToText.transcribe({
  file: fs.createReadStream(file),
  model: 'saaras:v4',
  mode: 'transcribe',
  language_code: language,
});

console.log(JSON.stringify(result, null, 2));
