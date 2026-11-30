# VaaniForm

**Speak your language. VaaniForm translates a conversation, or fills a paper form for you by voice.**

VaaniForm is a mobile-first web app for people in India who find typing and forms hard: elderly people, first-time smartphone users, and blind or low-vision users. It works in 11 Indian languages, using Sarvam AI for listening, speaking, translating and reading forms.

## What it does

**First, choose your language.** The app opens on a list of the 11 languages, each written in its own script. Tap one, or tap the microphone and say it ("Telugu", "தமிழ்"), and the whole app is in that language. The screen comes up each time the app is opened, with the last choice ticked, so one tap goes on; a refresh during the same visit stays on Home. The language button on Home changes it at any time. Hindi, Telugu and English words are written by hand; the other 8 were translated once by Sarvam (`i18n-more.js`) and should be checked by native speakers.

**Home** greets you ("Namaste", with your name once it is saved) and has three big tiles. You can tap one, or tap the microphone and say "form", "talk" or "my details".

**1. Translate a conversation.** Two people, each in their own language, take turns at their own microphone. Each message is shown in both languages and can be read aloud. With **One mic for both**, either person just speaks and Sarvam works out which language it was.

**2. Fill a paper form.** Take a photo of a form (or upload a PDF, or try a sample in English, Hindi or Telugu):

1. Sarvam's vision model finds the boxes and shows them in your language.
2. The app asks one box at a time, in your language. You answer by voice.
3. Your answer is written in the form's language. Names and addresses are transliterated ("సీతా దేవి" becomes "Sita Devi" on an English form, "सीता देवी" on a Hindi one), other answers are translated, and numbers and dates are checked.
4. You confirm each answer by saying "haan", "avunu" or "yes", or by tapping.
5. You get the photo with your answers placed in the boxes, as a PDF to print, download or share. Signature and photo boxes stay blank, for you to sign yourself.

A whole form can be filled **without touching the screen**. You can say these at any time, in Hindi, Telugu or English:

| Say | What happens |
|---|---|
| "repeat", "phir se", "malli cheppu" | The question is asked again |
| "go back", "peeche jao", "venakki" | Back to the previous box |
| "skip", "skip karo", "vadileyi" | The box is left empty |
| "change it", "badlo", "maarchu" | Answer the box again |
| "help", "madad", "sahayam" | A one-sentence explanation of the box, in your language |

If the app isn't sure what it heard, it asks *"Did you say …?"*. If a name comes out wrong twice, you can spell it one letter at a time.

**3. My saved details.** Say your name, date of birth, gender, mobile number, address, PIN code and email once. When you fill a form for yourself, those boxes come up already filled, for you to confirm. After a form, the app offers to remember new answers.

**Help and Easy Mode.** A **?** button on every screen explains what to do there, in your language, and can read it aloud. The first time, a 5-step introduction shows how it works (it can be skipped, and Help shows it again). **Easy Mode** (a switch on Home, or in Settings) makes text and buttons bigger, colours stronger, hides extras, and reads each screen's help aloud when it opens.

**Nothing lost.** A form in progress is kept on the phone, so a refresh or a closed tab can be continued from Home. Before downloading, **Check your answers** lists every box, flags empty required ones, and **Change** goes straight to that question and back.

**Easier to use** (in Settings): a soft beep and a short vibration when listening starts and stops, large text with high contrast, a microphone picker with a 5-second test, and voice read-aloud (off by default).

## Run it

You need [Node.js](https://nodejs.org) and a Sarvam AI key.

1. In this folder, create a file named `.env` containing one line:
   ```
   SARVAM_API_KEY=your-key-here
   ```
   `.env` is ignored by git. Never put the key anywhere else.
2. Double-click **`start.command`**. It opens http://localhost:8765 in your browser.
3. Use Chrome. When it asks for the microphone, choose **Allow while visiting the site**.

To see the app as a first-time visitor (for a demo or a video), open it with `?fresh` at the end, for example http://localhost:8765/?fresh. It deletes VaaniForm's saved details, language, settings and any form in progress in that browser.

Keep the Terminal window that `start.command` opens running while you use the app. If it closes, the app says so and recovers by itself once you start it again.

## Open it on a phone

Phones need an `https://` address for the microphone. Double-click **`share.command`**. It starts VaaniForm and a free Cloudflare quick tunnel, then prints a link like `https://something.trycloudflare.com` that any phone can open.

- The first time, it offers to install Cloudflare's `cloudflared` tool with Homebrew (`brew install cloudflared`).
- Your key stays on your Mac. **Anyone with the link uses your Sarvam credits until you close the window**, so share it only with the people testing the app. Each visitor is limited to 90 Sarvam requests a minute.

## Put it online with Vercel

For a permanent link that works with your Mac switched off (`https://<name>.vercel.app`):

1. In this folder: `npx vercel login`, then `npx vercel deploy --prod`. The first time, accept the suggested settings.
2. In the Vercel dashboard, open the project → **Settings → Environment Variables**, and add `SARVAM_API_KEY` with your key. Then deploy again (`npx vercel deploy --prod`).

`api/sarvam.mjs` does on Vercel what `server.mjs` does on a Mac: it adds the key to the app's Sarvam calls, only for VaaniForm's own page, at most 90 calls a minute per visitor. `.vercelignore` keeps `.env`, the Mac launchers and the tests out of the upload. Anyone with the link uses your Sarvam credits.

## Privacy

- **Aadhaar, PAN and bank account numbers** are heard by the phone's own speech recognition, never sent to Sarvam, masked on screen (XXXX XXXX 0123), and never saved.
- **Form photos** are sent to Sarvam only after you agree, and are deleted when you finish or leave the form. If the page is closed half-way, the photo and answers (never Aadhaar, PAN or account numbers) stay in this browser until you continue or tap **Delete it** on Home.
- **Conversations** are not saved.
- **Saved details** stay in this browser on this device. "Delete all saved details" removes them.
- The Sarvam key is only ever read by `server.mjs`, from `.env`. The browser never sees it. The server only accepts requests from VaaniForm's own page.

## Files

| File | What it holds |
|---|---|
| `index.html`, `style.css` | All screens and styles |
| `app.js` | Navigation, the translator, settings, sounds, install |
| `formfill.js` | Reading and filling a form, one box at a time |
| `details.js` | My saved details |
| `speech-words.js` | Spoken yes/no, commands and spelled letters in Hindi, Telugu and English |
| `voice.js` | Microphone, listening and speaking |
| `sarvam.js` | Sarvam AI calls: speech to text, voice, translation, transliteration, form reading, help |
| `parser.js`, `paperform.js` | Spoken numbers and dates; sample forms and PDF output |
| `i18n.js`, `i18n-more.js`, `storage.js` | The app's words: Hindi, Telugu and English, then the other 8 languages; browser storage |
| `server.mjs` | Serves the app and passes Sarvam calls through with the key |
| `start.command`, `share.command` | Launchers for this Mac, and for a phone link |
| `manifest.json`, `sw.js`, `icons/` | Install as an app |
| `tests.html` | Automated tests (open `http://localhost:8765/tests.html`) |

The tests use scripted speech and a stand-in for Sarvam, so they spend no credits.

## 90-second demo script

| Time | Do | Say or show |
|---|---|---|
| 0:00 | Open VaaniForm on the phone (the `share.command` link). Tap **Get Started**. | "VaaniForm helps people fill forms and talk across languages, just by speaking." |
| 0:08 | Tap **Fill a form**, choose **తెలుగు**, tap **Continue**. | "Meet a Telugu speaker opening a bank account." |
| 0:15 | Photograph the printed sample form (or tap **English** under *Try a sample form*). Tap **Yes, read it**. | Show the boxes it found, listed in Telugu. |
| 0:25 | Tap **Yes, start filling**. Answer by voice: "సీతా దేవి", "అవును". | "Sita Devi" appears in English letters, confirmed by voice alone. |
| 0:35 | Say a date like "పదిహేను ఆగస్టు 1960", then "అవును". Say "సహాయం" on the Nominee box. | The date is written as 15/08/1960. Help explains the box in Telugu. |
| 0:45 | Say the Aadhaar number, then "అవును". | It's masked (XXXX XXXX 0123) and never sent to the cloud. |
| 0:52 | Say "skip karo" for the remaining boxes. | The filled form appears with each answer in its box. Tap **Share**. |
| 1:02 | Go Home, tap **Translate a conversation**, choose हिन्दी and தமிழ். | "Now a Hindi speaker asks a Tamil speaker for directions." |
| 1:10 | Hindi speaker: "बस स्टैंड कहाँ है?" Tamil speaker answers in Tamil. | Each message appears in both languages, read aloud in a natural voice. |
| 1:25 | Close. | "Eleven languages, voice-first, private by design." |
