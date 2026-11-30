# Devpost submission: CallReady

Paste each section into the matching Devpost field.

---

## Project name
CallReady: practice your call center interview with on-device AI

## Elevator pitch (200 characters max)
A recruiter interview and a mock customer call for call center jobs in the Dominican Republic and the Caribbean. Gemini Nano runs it on your own computer; the cloud helps only when needed.

## Platform
Web (Chrome): web app + Chrome extension

## Links
- Live app: https://petiht.com/ensayo (no account needed)
- Code (Apache-2.0): https://github.com/bastien509/callready
- Chrome extension: https://petiht.com/ensayo/download/callready-extension.zip
- Video: **[YouTube link]**

---

## About the project

### Inspiration
I work in a call center in the Dominican Republic. Every hiring week I see the same thing: young people with good English who freeze in the interview, and even more in the mock call most centers use, where a recruiter pretends to be an angry customer. Call centers are one of the main first jobs for young people in Santo Domingo, Santiago, Punta Cana and across the Caribbean, so that freeze costs real jobs.

Practicing with a real person is hard to find and often costs money. Practicing with a cloud chatbot means recording your nervous, personal answers on someone else's server. On-device AI changes that: the practice can happen on your own computer, for free, as many times as you want.

### What it does
CallReady runs a realistic practice interview in English or Spanish:
- **Pick the job:** bilingual customer service, technical support, sales and retention, or hotel and travel reservations (Punta Cana). Optionally paste the real job post, or send it from the Chrome extension.
- **The interview:** Ms. Reyes, a recruiter, asks one question at a time and reacts honestly to each answer.
- **The mock call:** she then becomes a customer with a real problem, such as Linda, whose bill went up 40 dollars and who threatens to cancel. The customer pushes back like a real caller.
- **Instant checks on every answer**, in plain code: word count, filler words ("um", "eh", "este"), empathy phrases. "Coach this answer" asks the AI for one strength and one improvement.
- **The review:** five call center skills scored from 1 to 5 (clear communication, empathy and tone, problem solving, professionalism, call control). Every quote the model uses as evidence is checked word for word against the candidate's answers; invented quotes are removed. The deep review adds the best moment, a rewrite of the weakest answer, and next steps.
- **Hybrid inspector:** a live panel that shows every AI call, the inference mode requested, where it really ran (`inferenceSource`), time to first word, total time and bytes sent to the cloud.
- **Chrome extension:** select a job post on any site, right-click, "Practice this job with CallReady", and the side panel opens the interview for that post.

### Value proposition
For first-time applicants in the Dominican Republic and the Caribbean, CallReady is unlimited, private, free practice for the exact interview that stands between them and a call center job. With Gemini Nano, the practice happens on their own computer, costs nothing per call, and keeps working when the internet drops. On older laptops without Nano, the same app falls back to the cloud, so nobody is left out.

### How we built it with Firebase AI Logic
Every AI call goes through `getGenerativeModel` with an explicit `InferenceMode`, chosen per call by a small router (`client/src/route.js`) that explains its reasons:

| Situation | Mode | What leaves the computer |
|---|---|---|
| "This device only", or offline | `ONLY_ON_DEVICE` | Nothing |
| Smart (default), Gemini Nano ready | `PREFER_ON_DEVICE` | Nothing |
| Smart, no Gemini Nano | `PREFER_ON_DEVICE`, the SDK falls back to the cloud | The prompt, through App Check |
| "Cloud" chosen | `ONLY_IN_CLOUD` | The prompt |
| Deep review | `ONLY_IN_CLOUD`, only after consent | The interview text, with names, emails, phone and ID numbers removed on the device first |
| Remote Config kill switch on | `ONLY_IN_CLOUD` | The prompt |

- Interviewer turns stream with `generateContentStream`; coaching and reviews use `generateContent` with one schema written twice: a JSON Schema `responseConstraint` for Gemini Nano and a Firebase `Schema` for the cloud.
- `response.inferenceSource` drives the "On this device" / "Cloud" chip on every message and the Hybrid inspector.
- `initializeDeviceModel` starts the Gemini Nano download with a progress bar.
- Before the deep review, a consent dialog shows the exact text that will be sent, the number of personal details removed and the size in KB.
- **App Check** (reCAPTCHA Enterprise) is enforced on Firebase AI Logic.
- **Remote Config** sets the cloud model (`gemini-3.5-flash-lite`), the review model (`gemini-3.5-flash`), the number of turns and an on-device kill switch, without a new release.
- The Chrome extension's side panel frames the hosted app, so the website and the extension run the same Firebase code and the same App Check.

Stack: vanilla JavaScript bundled with esbuild (Firebase JS SDK 13.4), a Chrome MV3 extension, static hosting on petiht.com with a strict Content-Security-Policy. There is no backend and no database of answers; practice history stays in the browser.

### Challenges we ran into
- **A small model that switched language.** In one mock call, Gemini Nano answered in Chinese. Every prompt now states the output language, and the app checks the script of each reply; a reply in the wrong script is asked for again, and the inspector logs why.
- **Honest reviews.** A model will happily "quote" things the candidate never said. Every evidence quote is checked as a real substring of the answers, and a 300-case property test proves invented quotes never survive.
- **Speed on a CPU-only laptop.** The first on-device turn took 52 s while the model loaded; after that, turns took 4 to 11 s to the first word. Streaming makes the wait visible, and the inspector shows the real numbers.
- **Voice without sending audio away.** Chrome's normal speech recognition sends audio to a server, so voice answers are offered only when Chrome can recognise speech on the device (`processLocally`).
- **The extension and App Check.** reCAPTCHA can't run on extension pages, so the side panel frames the hosted app; it receives job posts by `postMessage`, checked by origin and treated as data.

### Accomplishments that we're proud of
- A full interview, mock call and scored review running **entirely on Gemini Nano** in Chrome: 7 AI calls, 0 bytes sent, measured live.
- The same code falling back to the cloud on a browser without Nano, with App Check, visible call by call in the Hybrid inspector.
- A product built from a problem I see at work every week, for a region that rarely gets tools made for it.

### What we learned
Hybrid inference is a product decision, not only a fallback. Running on the device is what makes it acceptable to practice something personal, again and again, for free. The cloud becomes a deliberate step the user chooses: a bigger review, after seeing exactly what is sent.

### What's next for CallReady
- Spoken answers everywhere Chrome supports on-device speech, with pace and pause feedback.
- More tracks from real call center job posts (collections, healthcare scheduling, Spanish-English interpreting).
- Partner with training schools and call centers in Santo Domingo and Santiago so applicants can practice before their real interview.

---

## Built with
firebase-ai-logic, gemini-nano, gemini, firebase-app-check, firebase-remote-config, recaptcha-enterprise, chrome-prompt-api, chrome-extension, javascript, esbuild

## Testing instructions for judges
1. Open https://petiht.com/ensayo/app.html (no account needed).
2. **Cloud path (any browser):** keep "Smart", click **Start the interview**, answer a few questions (press Enter to send). The chips and the Hybrid inspector show `PREFER_ON_DEVICE` falling back to the cloud.
3. **On-device path:** use desktop Chrome with Gemini Nano (about 22 GB of free disk, plus a GPU with more than 4 GB of VRAM or 16 GB of RAM). The top bar shows "Nano ready" (or a Download button). Choose **This device only** and start: every call shows "On this device" and "0 B sent". On a CPU-only laptop the first turn can take about a minute while the model loads.
4. After the mock call, click **End and review**. Try **Quick review** (on the device when Nano is available) and **Deep review** (cloud, after the consent dialog).
5. **Extension:** download https://petiht.com/ensayo/download/callready-extension.zip, unzip it, open `chrome://extensions`, turn on Developer mode, choose **Load unpacked** and pick the folder. Select a job post on any page, right-click, **Practice this job with CallReady**.
