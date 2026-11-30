# CallReady: practice your call center interview with on-device AI

**CallReady** gets young people in the Dominican Republic and the Caribbean ready for call center jobs. A recruiter asks real interview questions, then turns into an upset customer for a mock call. You get instant checks on every answer and a scored review at the end. It is built on the **Firebase AI Logic hybrid inference SDK**: Gemini Nano runs the practice **on your own computer** in Chrome, and Gemini in the cloud steps in only when the device can't, or when you ask for the deep review.

Built for **#BuildHybridAI 2026** (Web / Chrome: web app + Chrome extension).

- **Live app:** https://petiht.com/ensayo (no account needed)
- **Chrome extension:** https://petiht.com/ensayo/download/callready-extension.zip
- **Demo video (under 3 min):** _link added after upload_

<table>
<tr>
<td width="50%" valign="top"><img src="docs/img/on-device.jpg" alt="CallReady in Chrome running the mock call on Gemini Nano: every message says 'On this device' and the Hybrid inspector shows 6 on-device calls, 0 cloud calls and 0 B sent."><p><b>All on the device.</b> "This device only" mode in Chrome: six AI calls on Gemini Nano, 0 bytes sent. The Hybrid inspector shows the mode asked for, where it really ran, and the time to first word.</p></td>
<td width="50%" valign="top"><img src="docs/img/mock-call.jpg" alt="The mock call: the AI plays Linda, a customer whose bill went up 40 dollars, and the candidate answers with an empathy phrase that the app detects."><p><b>The mock call.</b> The interviewer becomes a real customer. Each answer gets instant on-device checks: word count, filler words, empathy phrases.</p></td>
</tr>
<tr>
<td width="50%" valign="top"><img src="docs/img/consent.jpg" alt="The consent dialog before the deep review: it shows the exact text that will be sent, 3 items removed on the device and the size in KB."><p><b>Cloud only with a yes.</b> Before the deep review, you see the exact text that will be sent. Names, emails, phone and ID numbers are removed on your device first.</p></td>
<td width="50%" valign="top"><img src="docs/img/review.jpg" alt="The review: five skills scored from 1 to 5, each with a quote from the candidate's own answers marked 'quote checked' and a concrete fix."><p><b>An honest review.</b> Five call center skills scored from 1 to 5. Every quote is checked word for word against your answers; invented quotes are removed.</p></td>
</tr>
</table>

## The problem

Call centers are one of the main first jobs for young people in Santo Domingo, Santiago, Punta Cana and across the Caribbean (Jamaica, Trinidad and Tobago, Guyana, Barbados…). Many applicants can do the work but freeze in the English interview or the mock call that most centers use. Practicing with a real person is hard to find or costs money, and recording your nervous answers for a cloud chatbot feels risky. I work in a call center myself, and I see this every hiring week.

## Value proposition

- **For whom:** first-time applicants for bilingual customer service, technical support, sales and hotel/travel reservation jobs, starting in the Dominican Republic.
- **What they get:** unlimited realistic practice: a recruiter interview plus a mock customer call for the exact job (paste a real job post), instant feedback on every answer, and a scored review with a rewrite of their weakest answer.
- **Why on-device first:** practice is personal. With Gemini Nano, answers never leave the computer, it costs nothing per call (so it can stay free), and it keeps working when the internet drops, which happens a lot.
- **Why hybrid:** many students use older laptops without Gemini Nano. The same app falls back to Gemini in the cloud automatically, so nobody is left out, and the bigger deep review uses the cloud only after the person agrees.

## How CallReady decides where each AI call runs

```mermaid
flowchart TD
  ans["Your answer<br/>(typed, or spoken with on-device speech)"] --> checks["Instant checks in code<br/>words, filler words, empathy phrases"]
  ans --> router{"Router (client/src/route.js)<br/>your mode · online? · Nano status · Remote Config kill switch"}
  router -->|"This device only, or offline"| only["Gemini Nano<br/>ONLY_ON_DEVICE"]
  router -->|"Smart (default)"| prefer["PREFER_ON_DEVICE<br/>Nano if ready, else the SDK falls back"]
  router -->|"Cloud"| cloud["Gemini in the cloud<br/>ONLY_IN_CLOUD"]
  prefer --> nano{"Gemini Nano ready?"}
  nano -->|yes| dev["Runs on this computer · 0 bytes sent"]
  nano -->|no| fb["Gemini in the cloud · App Check"]
  review["Deep review"] --> consent{"You agree after seeing<br/>the exact redacted text?"}
  consent -->|yes| deep["Gemini in the cloud<br/>ONLY_IN_CLOUD · larger model"]
  consent -->|no| quick["Quick review on the device instead"]
  only --> insp["Hybrid inspector<br/>mode · inferenceSource · first word · bytes sent"]
  dev --> insp
  fb --> insp
  cloud --> insp
  deep --> insp
```

## Measured results

Real runs on the live site, not simulations.

| Test | Where it ran | Time to first word | Sent |
|---|---|---|---|
| First interviewer turn, Chrome 157 on a CPU-only laptop (model loading) | Gemini Nano, `ONLY_ON_DEVICE` | 52.4 s | 0 B |
| Next interviewer and customer turns, same laptop (two full runs) | Gemini Nano, `ONLY_ON_DEVICE` | 3.7 to 11.1 s | 0 B |
| Quick review of the whole interview, same laptop | Gemini Nano, `ONLY_ON_DEVICE` | 84.2 s (scores 5 skills, quotes checked) | 0 B |
| Interviewer turn in a browser without Gemini Nano | `PREFER_ON_DEVICE`, SDK fell back to the cloud | 0.6 to 5.9 s | 0.8 to 2.8 KB |
| Quick review, browser without Nano | Cloud fallback | 5.0 s | 2.9 KB |
| Deep review after consent (gemini-3.5-flash) | `ONLY_IN_CLOUD` | 9.5 to 22.9 s | 1.7 to 2.8 KB, personal details removed first |
| Test suite (`cd client && npm test`) | Node | 13 of 13 pass | none |

Laptops with a GPU run Gemini Nano much faster than this CPU-only machine.

**Found while testing:** once, in the mock call, Gemini Nano answered in Chinese. CallReady now tells the model the output language in every prompt and checks the script of each reply; a reply in the wrong script is asked for again, and the Hybrid inspector logs why.

## Where Firebase AI Logic runs in the code

| What | File |
|---|---|
| `getAI` with `GoogleAIBackend`, App Check (reCAPTCHA Enterprise) and Remote Config | [client/src/firebase.js](client/src/firebase.js) |
| `getGenerativeModel` with an explicit `InferenceMode`, `inCloudParams` and `onDeviceParams` | [client/src/engine.js](client/src/engine.js) (`model()`) |
| `generateContentStream` for interviewer turns, `generateContent` with JSON schemas for coaching and reviews, `response.inferenceSource` | [client/src/engine.js](client/src/engine.js) (`runAI()`) |
| `initializeDeviceModel` (Gemini Nano download with progress) | [client/src/engine.js](client/src/engine.js) (`prepareDevice()`) |
| The router: which mode for which call, and why | [client/src/route.js](client/src/route.js) |
| Redaction before the cloud, answer metrics, quote checking | [client/src/text.js](client/src/text.js) |

One prompt runs on both sides. JSON jobs use a JSON Schema `responseConstraint` for Gemini Nano and a Firebase `Schema` for the cloud, parsed the same way.

## Firebase products

| Product | Use |
|---|---|
| **Firebase AI Logic** | Hybrid inference: Gemini Nano in Chrome (Prompt API) and Gemini in the cloud (`gemini-3.5-flash-lite` for turns, `gemini-3.5-flash` for the deep review) |
| **App Check** | reCAPTCHA Enterprise, enforced on Firebase AI Logic: every cloud call carries a token |
| **Remote Config** | Cloud model, review model, number of turns and an on-device kill switch, changed without a new release |

Practice history stays in the browser (localStorage); there is no backend and no database of answers.

## Features

- **Four job tracks:** bilingual customer service, technical support, sales and retention, hotel and travel reservations (Punta Cana). Optional: paste a real job post, or send one from the extension.
- **Interview in English or Spanish**, for 12 Caribbean countries.
- **Recruiter questions, then a mock call** where the AI plays a customer with a real problem (a bill that went up, internet down, a cancellation, a honeymoon date change).
- **Instant checks on every answer** in plain code: words, filler words ("um", "eh", "este"), empathy phrases. **"Coach this answer"** asks the AI for one strength and one improvement.
- **Two reviews:** a quick review on the device, or a deep review in the cloud (best moment, rewrite of the weakest answer, next steps) after you see exactly what will be sent.
- **Hybrid inspector:** every AI call with its requested mode, real `inferenceSource`, time to first word, total time and bytes sent, plus a device/cloud split bar.
- **Three modes:** This device only, Smart (device first) and Cloud. Offline forces the device.
- **Voice:** the interviewer can be read aloud with the browser's own voices. Answering by voice is offered only when Chrome can recognise speech on the device (`processLocally`), so audio never goes to a server.
- **Chrome extension:** a side panel with the same app; select a job post on any site, right-click, **Practice this job with CallReady**.
- Light and dark themes, responsive from phone to desktop.

## Tests

`cd client && npm install && npm test` runs 13 `node --test` tests: every router decision (device only never reaches the cloud, offline never uses a cloud mode, the deep review never runs without consent, the Remote Config kill switch), redaction of names, emails, phones and Dominican cédula numbers, filler and empathy detection, a 300-case property check that review quotes survive only when they really appear in the answers, and the check that catches a reply in the wrong language.

## Repository layout

```
client/      App source (vanilla JS) bundled with esbuild into web/assets/callready.js
  src/firebase.js   Firebase app, App Check, Remote Config, AI Logic
  src/engine.js     Hybrid engine: models, streaming, inferenceSource, call log
  src/route.js      Router: inference mode per call, with reasons
  src/interview.js  Job tracks, interview stages, prompts
  src/text.js       Redaction, answer metrics, quote check
  src/app.js        UI and Hybrid inspector
  test/             node --test suite
web/         Static site served at petiht.com/ensayo (landing, app, extension zip, .htaccess CSP)
extension/   Chrome MV3 side panel (frames the hosted app, context menu for job posts)
```

## Run it yourself

1. Create a Firebase project and a Web app. In **AI Logic**, choose the Gemini Developer API.
2. Create a reCAPTCHA Enterprise key for your domain and register it in **App Check**; App Check is enforced on AI Logic.
3. Optional: in **Remote Config**, add `callready_cloud_model`, `callready_review_model`, `callready_device_enabled` and `callready_max_turns`.
4. Put your Firebase config and reCAPTCHA site key in `client/src/firebase.js`.
5. `cd client && npm install && node build.mjs`, then serve `web/` over HTTPS (or `localhost` with an App Check debug token).
6. For on-device AI, use desktop Chrome with Gemini Nano (about 22 GB of free disk, plus a GPU with more than 4 GB of VRAM or 16 GB of RAM). Without it, Smart mode uses the cloud.
7. Extension: change the URL in `extension/sidepanel.html` if you host elsewhere, then in `chrome://extensions` turn on Developer mode, choose **Load unpacked** and pick `extension/`.

## License

Apache License 2.0. See [LICENSE](LICENSE).
