# VaaniForm

**Speak your language. VaaniForm reads your papers to you, fills forms and writes letters for you by voice, and talks for you across languages.**

VaaniForm is a mobile-first web app for people in India who find typing and forms hard: elderly people, first-time smartphone users, and blind or low-vision users. It works in 11 Indian languages, using Sarvam AI for listening, speaking, translating and reading forms.

## What it does

**First, choose your language.** The app opens on a list of the 11 languages, each written in its own script. Tap one, or tap the microphone and say it ("Telugu", "தமிழ்"), and the whole app is in that language. The screen comes up each time the app is opened, with the last choice ticked, so one tap goes on; a refresh during the same visit stays on Home. The language button on Home changes it at any time. Hindi, Telugu and English words are written by hand; the other 8 were translated once by Sarvam (`i18n-more.js`) and should be checked by native speakers.

**Home** greets you ("Namaste", with your name once it is saved), with a big microphone in the middle and five choices below: Fill a Form, Write a Letter, Read a Paper, My Details and Talk to Anyone. Tap one, or tap the microphone and say "form", "letter", "read a paper", "my details" or "talk".

**1. Translate a conversation.** Two people, each in their own language, take turns at their own microphone. Each message is shown in both languages and can be read aloud. With **One mic for both**, either person just speaks and Sarvam works out which language it was.

**2. Fill a paper form.** Take a photo of a form, or upload a PDF:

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

**3. Write a letter.** When a bank or an office says "write a letter to the manager", choose what it is for: *my account is frozen*, *crop loan renewal*, *change my mobile number*, *new ATM card*, or *something else* (to any office). You answer in your own language; the letter is always written in English, which banks and offices accept everywhere. The app asks a few questions by voice, exactly like a form, and writes the letter in the proper format: From, Date, To, Subject, "Respected Sir/Madam", the body, "Yours faithfully" and a space to sign. Sarvam AI writes the body from your answers, in a polite, requesting tone: who you are, what happened, what you ask for, and that you will give any documents needed. It is told to use only your answers and invent nothing; **Write it again** gives another version. If Sarvam can't be reached, fixed wording written for each language is used instead, with your answers in their places. Before printing, **What your letter says** shows it in your own language and can read it aloud. **Send on WhatsApp** sends the letter's text (with the account number masked) to someone who can print it. The account number is heard by the phone only and never sent to Sarvam (Sarvam AI sees only a placeholder, filled in on the phone). It is masked on screen and in the read-back, never read aloud, and written in full only on the printed letter.

**4. Read a paper.** Take a photo of any paper you received: an electricity bill, a bank or government notice, a letter, or a message on your phone (or try a sample: a bill, a bank notice, a fraud message). After you agree to send it, Sarvam AI reads it and explains it in your language, in simple words, and reads it aloud:

- **what it is** and who sent it;
- **what it says**, in 3 to 5 short points;
- **what to do**, and by when;
- **the important amounts, dates and phone numbers**, shown big.

If it looks like a **fraud** (it asks for an OTP or PIN, a link to click, or threatens to block your account today), a red warning says so first, with how to stay safe. Then **ask anything** about the paper by voice ("How much do I pay?", "Where should I go?"), or tap a ready question; the answer comes from the paper only, spoken in your language. **Remind me before 15-12-2026** puts a reminder in the phone's calendar 2 days before the paper's last date (Google Calendar on Android, the Calendar app on iPhone), and **Send on WhatsApp** sends the explanation to a family member. If the paper is a form, **Fill this form** goes straight on to filling it; if it asks for a reply, **Write a reply letter** opens the letters. Only what the paper says is explained, never advice. Aadhaar, PAN, account and card numbers are shown with their last 4 digits only and never read aloud. The photo is deleted when you leave, and nothing is saved.

**Is this message a fraud?** On the Read a Paper screen, the red **Got a message? Is it a fraud?** button checks an SMS, WhatsApp or email message. There are two ways in: **choose a screenshot**, or **paste the message** (or try a sample: a KYC message, a prize message, a bank alert). You can also say "message" or "fraud" on Home. Sarvam AI says in your language:

- **This looks like a fraud** (red), **Be careful: this may be a fraud** (amber), or **I found no signs of fraud** (green). It never says "safe", because a clever fraud can be missed, so the green one still reminds you never to share an OTP or PIN.
- **Why**: the exact warning signs in the message (asks for an OTP, a link to update KYC, a threat to block the account today, a prize for a fee, a personal number claiming to be a bank).
- **What to do.**

If it looks like a fraud, the app asks **"Who sent you this message?"**: My bank or a company, An unknown number, Someone I know, or I don't know. Each answer gives its own advice, read aloud (for example, call the number on your bank card, not the one in the message). **Lost money? Call 1930 at once** calls the national cyber fraud helpline, and **Send on WhatsApp** sends the check to a family member. Pasted text has its OTPs and long numbers hidden before it is sent; a screenshot is sent only after you agree, and is deleted when you leave.

**5. My saved details.** Say your name, date of birth, gender, mobile number, address, PIN code and email once. When you fill a form for yourself, those boxes come up already filled, for you to confirm. After a form, the app offers to remember new answers.

**Help and Easy Mode.** A **?** button on every screen explains what to do there, in your language, and can read it aloud. The first time, a 5-step introduction shows how it works (it can be skipped, and Help shows it again). **Easy Mode** (a switch on Home, or in Settings) makes text and buttons bigger, colours stronger, hides extras, and reads each screen's help aloud when it opens.

**Nothing lost.** A form in progress is kept on the phone, so a refresh or a closed tab can be continued from Home. Before downloading, **Check your answers** lists every box, flags empty required ones, and **Change** goes straight to that question and back.

**Easier to use** (in Settings): a soft beep and a short vibration when listening starts and stops, large text with high contrast, a microphone picker with a 5-second test, and voice read-aloud (off by default).

## Run it with Docker (one command)

```
docker compose up --build
```

Then open **http://localhost:3000**. The app starts and shows its main screen without any key. Voice and AI features need a Sarvam AI key; without one, they show "The AI key is not set". To add it:

```
cp .env.example .env
```

Then put your key in `.env` (`SARVAM_API_KEY=...`) and run `docker compose up --build` again. The key stays on the server and never reaches the browser.

## Run it without Docker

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
- **Photos of papers** (Read a Paper) are sent to Sarvam only after you agree, never saved, and deleted when you leave. Private numbers on them are shown with the last 4 digits only.
- **Messages checked for fraud**: pasted text has OTPs, PINs and long numbers hidden on the phone before it is sent to Sarvam; a screenshot is sent only after you agree. Nothing is saved.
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
| `letters.js` | Writing a letter: the letter types, their questions, the letter on screen and on paper |
| `paper.js` | Reading a paper: the photo, the samples, the explanation, questions by voice |
| `message.js` | Is this message a fraud? A screenshot or pasted text, the verdict, "who sent it?" |
| `details.js` | My saved details |
| `speech-words.js` | Spoken yes/no, commands and spelled letters in Hindi, Telugu and English |
| `voice.js` | Microphone, listening and speaking |
| `sarvam.js` | Sarvam AI calls: speech to text, voice, translation, transliteration, form and paper reading, letters, help |
| `parser.js`, `paperform.js` | Spoken numbers and dates; the sample form used by the tests, and PDF output |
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
| 0:15 | Photograph a paper form. Tap **Yes, read it**. | Show the boxes it found, listed in Telugu. |
| 0:25 | Tap **Yes, start filling**. Answer by voice: "సీతా దేవి", "అవును". | "Sita Devi" appears in English letters, confirmed by voice alone. |
| 0:35 | Say a date like "పదిహేను ఆగస్టు 1960", then "అవును". Say "సహాయం" on the Nominee box. | The date is written as 15/08/1960. Help explains the box in Telugu. |
| 0:45 | Say the Aadhaar number, then "అవును". | It's masked (XXXX XXXX 0123) and never sent to the cloud. |
| 0:52 | Say "skip karo" for the remaining boxes. | The filled form appears with each answer in its box. Tap **Share**. |
| 1:02 | Go Home, tap **Translate a conversation**, choose हिन्दी and தமிழ். | "Now a Hindi speaker asks a Tamil speaker for directions." |
| 1:10 | Hindi speaker: "बस स्टैंड कहाँ है?" Tamil speaker answers in Tamil. | Each message appears in both languages, read aloud in a natural voice. |
| 1:25 | Close. | "Eleven languages, voice-first, private by design." |
