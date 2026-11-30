# Udhaar Vaani — *Bolo, aur khata likh gaya.*

**Your voice-powered khata assistant for Indian kirana shopkeepers.**
Built for the **Scaler × Wispr Flow "India Runs on Voice"** hackathon (small business / kirana track).

> Speak udhaar in Hindi, Bhojpuri, Marathi, Tamil or English. Udhaar Vaani listens with **Google Gemini speech-to-text**, confirms every rupee before saving, reads the balance back aloud, and sends polite reminders in the customer's own language — so *collecting* udhaar feels as comfortable as *recording* it.

---

## 1. The problem

Small kirana shops in tier-2/3 cities (Indore, Patna, Coimbatore, Nashik) still run credit on a handwritten *khata*. Recording udhaar is easy; **asking a regular customer to repay feels awkward**, balances get mis-added, and owners aged 40–60 with limited English literacy don't want forms or typing.

## 2. What Udhaar Vaani does

| Say this | What happens |
|---|---|
| "Sharma ji ka **do hazaar chaar sau** udhaar hai" | Gemini transcribes → customer + ₹2,400 extracted → *"Sharma ji ke khate mein ₹2,400 jod doon?"* → you say **haan** → saved → *"Ho gaya! Sharma ji ka naya baaki ₹2,400 hai."* |
| "Ramesh ji ka kitna baaki hai?" | Spoken balance from the ledger |
| "Sharma ji ko yaad dila do" | Polite reminder generated in the **customer's** language, spoken to you; edit by voice ("thoda chhota karo", "Marathi mein", "5 tarikh tak", "aur politely"); approve with **haan** → sent (WhatsApp click-to-chat, or a clearly labelled *Simulated delivery* log) |
| Customer: "Maine **aath sau** rupaye de diye" | Recorded in *customer reply mode* → Gemini → claim card **Previous ₹2,400 / Claimed ₹800 / Proposed ₹1,600 — PENDING**. Nothing changes until the shopkeeper verifies. |
| "Sharma ji ka 800 ya 1800 likho" | Never guesses money: *"Aapne ₹800 kaha ya ₹1,800?"* |
| "Sarmaa ka 200 udhaar" | Fuzzy name match: *"Kya aap Sharma ji ki baat kar rahe hain?"* |
| "**Aaj ka hisaab batao**" / "today's summary" | Card + spoken summary: udhaar given today, collected today, total outstanding, top 3 dues |
| "**Galti ho gayi**" / "pichhli entry cancel karo" / "undo" | Shows the last entry → *"Ise cancel kar doon?"* → **haan** → a **reversal entry** is added (nothing is deleted; integer paise) |
| "Verma ji ka teen sau udhaar likho" (unknown name) | *"Naya grahak 'Verma ji' banaun?"* — phone (typed or spoken digit by digit: *"nau aath saat…"*) and language optional → then the ₹300 confirmation |
| "Sharma ji ka 500 udhaar **15 tareekh tak**" | Due date saved with the credit (also *agle hafte tak, kal tak, 10 din mein, mahine ke ant tak, ravivaar tak*) |
| "**Sabko reminder bhejo**" | Every customer with dues, overdue first, each with a polite message in *their* language + UPI link; send one by one on WhatsApp or the rest as a labelled simulated batch, with progress |
| "Sharma ji ka **statement share karo**" | WhatsApp-ready text statement; printable statement page (print CSS → Save as PDF) |

### New in v2
* **UPI collect** — save your UPI ID once in Settings. Every reminder ends with a `upi://pay?pa=…&pn=…&am=…&cu=INR&tn=Udhaar` link for the exact balance, and each customer profile shows a **scannable UPI QR** (generated in the browser with `qrcode`). Without a UPI ID the app prompts you to add one.
* **Aaj ka hisaab**, **undo by voice**, **new customer by voice**, **bulk reminders**, **statements + CSV export** (see table above).
* **Due dates & ageing** — FIFO ageing (payments settle the oldest credit first) into 0–7 / 8–30 / 30+ day buckets, overdue badges (due date passed, or 30 days without one), "Reminder bhejna chahiye" sorted overdue-first, and an optional **per-customer credit limit** that warns on the confirmation card.
* **Installable PWA** — manifest, icons and a service worker that caches the app shell. Offline, the khata still opens, the mic says *"Offline — type karein"*, and typed entries keep working with the local rule engine.
* **Interface language** — Hinglish + English labels by default, or Hindi-only / English-only (header toggle or Settings).
* **Design** — Fraunces (display, soft optical sizes, italic accents) + Plus Jakarta Sans (UI) with Noto Sans Devanagari / Noto Sans Tamil in the stack; tabular numerals for every ₹ with Indian grouping (₹1,00,000); 17–18 px base type in the app; WCAG AA contrast; breathing mic glow + live waveform; skeletons, empty states, toasts; mobile bottom nav.

Plus: a **dashboard** (KPIs, today strip, ageing chart, overdue list, recent transactions, CSV export), **customer profiles** (balance, UPI QR, full history with reversals and due dates, verified claims, reminder log, language, WhatsApp number, credit limit, undo last entry), **settings** with UPI, interface language and an honest engine-status panel, demo data + reset, and a landing page with a 30-second demo strip.

### Screenshots

| Landing | Voice home | Daily summary |
|---|---|---|
| ![Landing](docs/screenshots/landing.webp) | ![Voice home](docs/screenshots/voice-home.webp) | ![Aaj ka hisaab](docs/screenshots/daily-summary.webp) |

| Dashboard (ageing, overdue) | Customer profile with UPI QR | Mobile (390 px) |
|---|---|---|
| ![Dashboard](docs/screenshots/dashboard.webp) | ![Profile](docs/screenshots/customer-profile.webp) | ![Mobile](docs/screenshots/mobile-voice.webp) |

## 3. Architecture

```
 🎤 MIC ──► MediaRecorder (audio/webm;opus, mp4 fallback for Safari)
              │
              ▼  in the browser: decode → 16 kHz mono → 16-bit WAV (silence / too-short checks)
              │  (if decoding fails, the original clip is uploaded as-is)
              ▼
         POST /api/transcribe (multipart, audio/wav) — keys stay on the server
              │
              ├─ GEMINI_API_KEY ─► Google Gemini generateContent (default gemini-3.5-flash-lite,
              │                    auto-fallback gemini-flash-latest → gemini-2.5-flash-lite on 404)
              │                    inline_data audio/wav + verbatim-Hinglish prompt + customer names
              │                    → JSON {text, language}
              ├─ OPENAI_API_KEY ─► OpenAI whisper-1          (optional alternative)
              ├─ GROQ_API_KEY ───► Groq whisper-large-v3-turbo (optional alternative)
              └─ no key ─────────► 503 "Voice key not set" → mic shows it, typing works fully
                                                │
                                         transcript + language
                                                ▼
            POST /api/understand ──► rule engine (always)  +  optional LLM (Gemini > OpenAI > Groq)
                                                ▼
            validate.ts  ── cross-checks amount with the deterministic Hinglish number parser,
                            fuzzy-matches customers, asks a specific question if anything is unclear
                                                ▼
            flow state machine:  SPEAK → UNDERSTAND → CONFIRM (spoken) → SAVE → SPEAK BALANCE
                                                ▼
            ledger (integer paise, pure + tested)  ·  localStorage
                                                ▼
            TTS: browser speechSynthesis (hi-IN / mr-IN / ta-IN / en-IN) · OpenAI TTS if key
            messaging: WhatsApp wa.me deep link (real) · simulated provider log (labelled)
```

**The Web Speech API is never used for input.** Speech-to-text runs on the server: Google Gemini by default, with OpenAI / Groq Whisper as optional alternative engines. Nothing is downloaded to the phone.

### Modules

| Path | Responsibility |
|---|---|
| `src/lib/transcription/` | `recorder.ts` (MediaRecorder + analyser + mic errors), `audio.ts` (16 kHz resample + WAV encoder), `gemini.ts` (Google Gemini speech-to-text), `server.ts` (optional Whisper API client), `index.ts` (client upload + error mapping) |
| `src/lib/nlu/` | `numbers.ts` (Hinglish/Devanagari/Marathi/Tamil number parser), `names.ts` (transliteration + fuzzy match), `rules.ts` (intents, yes/no, language), `llm.ts` (optional LLM: Gemini OpenAI-compatible endpoint > OpenAI > Groq), `validate.ts` (decision + clarification), `schema.ts` |
| `src/lib/ledger/` | Integer-paise ledger, claims (propose / verify / reject), undo by reversal, FIFO ageing + overdue, daily summary, credit-limit warning, dashboard stats |
| `src/lib/nlu/dates.ts` | Due-date phrases (*agle hafte tak, 15 tareekh tak…*) and spoken phone digits |
| `src/lib/upi/` | `upi://pay` links from integer paise, UPI ID validation, per-language reminder footer |
| `src/lib/statement/` | WhatsApp text statement, CSV export (running balance, BOM, formula-injection safe) |
| `public/sw.js`, `src/app/manifest.ts` | PWA: app-shell cache (network-first pages, cache-first hashed assets, `/api` never cached) |
| `src/lib/flow/machine.ts` | Pure conversation state machine |
| `src/lib/reminders/` | Polite templates × 5 languages × 3 tones, voice-edit interpreter |
| `src/lib/messaging/` | WhatsApp click-to-chat + labelled simulated delivery |
| `src/lib/tts/` | Speech output |
| `src/app/api/*` | `health`, `transcribe`, `understand`, `reminder`, `speak` (serverless routes) |

## 4. Run it

### Docker (judges)
```bash
docker compose up --build
# open http://localhost:3000
```
No `.env` is required — the app starts on the main screen. To turn on voice, pass a free Google AI Studio key:
```bash
GEMINI_API_KEY=your-key docker compose up --build      # or put it in a .env file next to docker-compose.yml
```
Without a key the mic shows *"Voice key not set — add GEMINI_API_KEY"* and typing works fully.

### Local
```bash
npm install
cp .env.example .env   # add GEMINI_API_KEY (free: https://aistudio.google.com/apikey)
npm run dev            # http://localhost:3000
```

### Optional keys (`.env`, see `.env.example`)
| Variable | Effect |
|---|---|
| `GEMINI_API_KEY` (or `GOOGLE_API_KEY`) | **Recommended.** Google Gemini speech-to-text + NLU / reminder polish via Gemini's OpenAI-compatible endpoint. Free key at [aistudio.google.com/apikey](https://aistudio.google.com/apikey) |
| `GEMINI_MODEL` | Default `gemini-3.5-flash-lite`; falls back to `gemini-flash-latest`, then `gemini-2.5-flash-lite` if the model is not available |
| `OPENAI_API_KEY` | Optional alternative: server **whisper-1** (used when no Gemini key) + `OPENAI_MODEL` (default `gpt-4o-mini`) + OpenAI TTS |
| `GROQ_API_KEY` | Optional alternative: Whisper **large-v3-turbo** (free tier) + `openai/gpt-oss-20b` |
| `OPENAI_MODEL`, `GROQ_MODEL`, `OPENAI_TTS_MODEL`, `OPENAI_TTS_VOICE` | Model overrides |
| `MOCK_PROVIDERS=1` | **Tests only.** Mocks transcription at the API layer; the UI shows an amber *TEST MODE* banner. Never set in production. |

Engine order: **Gemini > OpenAI > Groq**. Keys are read only on the server. The settings page shows which engine is actually active. Spoken replies use the browser's `speechSynthesis` (OpenAI TTS only if `OPENAI_API_KEY` is set).

> The microphone needs a secure context: `localhost` or HTTPS.

## 5. Demo script — the 12-step acceptance test

1. Open **/app** → tap **Load demo** (Sharma ji, Ramesh ji, Gupta aunty, Murugan anna, Patil kaka).
2. Tap the mic and say **"Sharma ji ka do hazaar chaar sau udhaar hai."**
3. Gemini transcribes it — the bubble shows the text and a detected-language chip.
4. Confirmation card: **Sharma ji · ₹2,400**, spoken *"Sharma ji ke khate mein ₹2,400 jod doon?"*
5. Say **"haan"** (or tap *Haan*) → ledger updated, balance spoken.
6. Say **"Sharma ji ko yaad dila do."**
7. A polite Hindi reminder is generated and read aloud. Say **"Marathi mein"** or **"thoda chhota karo"** to edit by voice.
8. Say **"haan bhej do"** (simulated delivery log) or tap **WhatsApp par bhejo** (opens WhatsApp with the message prefilled).
9. Tap **Grahak ka jawab record karein** and let the customer say **"Maine aath sau rupaye de diye."**
10. Gemini transcribes the customer's reply.
11. Claim card: **Previous ₹2,400 · Claimed ₹800 · Proposed ₹1,600 — pending verification.**
12. Say **"haan"** → verified payment saved; Sharma ji's profile shows ₹1,600 and a *verified claim* entry.

**v2 additions (about a minute more):**

13. Say **"Aaj ka hisaab batao."** → today's udhaar, collection, total outstanding and top 3 dues, as a card and spoken.
14. Say **"Galti ho gayi."** → the last entry (the ₹800 verified payment) is shown → **"haan"** → a reversal is added and Sharma ji is back to ₹2,400.
15. Say **"Verma ji ka teen sau udhaar likho."** → *"Naya grahak 'Verma ji' banaun?"* → say the phone digit by digit → **"haan"** → *"Verma ji ke khate mein ₹300 jod doon?"* → **"haan"**.
16. Settings → **UPI ID** `sharmastore@okicici` → *"Sharma ji ko yaad dila do"* now ends with a UPI pay link; Sharma ji's profile shows a scannable QR for ₹2,400.
17. Dashboard → ageing chart + overdue badges → **Sabko bhejo** (bulk reminders) → **CSV**. Then install the app from the browser menu and turn on airplane mode: the khata still opens and typing works.

Also try: *"Ramesh ji ka kitna baaki hai?"*, *"Sharma ji ka 800 ya 1800 likho"*, *"Sarmaa ka 200 udhaar"*, *"Patil kaka ne dedh sau jama kiye"*, *"Sharma ji ka 500 udhaar 15 tareekh tak"*, *"Sharma ji ka statement share karo"*.

## 6. Testing

```bash
npm test            # vitest: 127 unit/API tests
npm run typecheck   # tsc --noEmit
npm run lint        # eslint (next/core-web-vitals)
npm run build       # next build (standalone output)
# e2e (headless Chromium + fake mic) against a TEST MODE server:
sh scripts/serve-standalone.sh                       # no-key server on :3000 + MOCK_PROVIDERS=1 server on :3101
node scripts/e2e.mjs http://127.0.0.1:3101 http://127.0.0.1:3000
node scripts/shots.mjs http://127.0.0.1:3000 ./shots all v2-   # screenshots at 1440 and 390 px
```

* **Number parser** — 30+ cases: *do hazaar chaar sau = 2400, dedh sau = 150, dhai hazaar = 2500, saade teen sau = 350, sava/paune, lakh*, Devanagari digits & words (`२४००`, `दो हज़ार चार सौ`), Marathi (`दोन हजार`, `pach shambhar`), Tamil (`rendu aayiram`, `௮௦௦`), "800 ya 1800" ambiguity, verbs like "dila do" not treated as ₹2, dates/quantities ignored.
* **Ledger** — integer paise, no float drift, claims never auto-applied, dashboard stats.
* **State machine** — every transition incl. error-while-answering recovery.
* **NLU validation** — AI-vs-parser mismatch asks, low confidence asks, missing amount asks, fuzzy-name question, new customer, customer claim.
* **Gemini (mocked fetch)** — `generateContent` URL, `x-goog-api-key` header (never in the URL), `inline_data` `audio/wav` base64, JSON response schema, model fallback on 404, 429 → friendly quota message, 400/403/network mapping, response parsing; provider order Gemini > OpenAI > Groq; WAV encoder header.
* **API routes (mocked fetch)** — Gemini first when its key is set; `/api/transcribe` sends multipart with `model=whisper-1`, `response_format=verbose_json` to `https://api.openai.com/v1/audio/transcriptions`; Groq `whisper-large-v3-turbo` when only `GROQ_API_KEY`; OpenAI over Groq; 503 `not_configured` with no key; 415/413/422/502 error mapping; `/api/understand` rules-only, Gemini OpenAI-compatible and Groq `gpt-oss-20b` paths + LLM-failure fallback.
* **v2 features** — undo creates a reversal and never deletes (and refuses double reversal), reversed pairs excluded from stats, daily summary on the local day, due-date phrases + stripping them before amount parsing, FIFO ageing buckets and overdue ordering, credit-limit warning, new intents in the rule engine and the Gemini schema, new-customer flow keeping the pending amount, spoken phone digits, UPI link format from paise, statement text and CSV escaping, new flow phases.
* **E2E** — the 12 acceptance steps by *voice* through the fake microphone (MediaRecorder → `/api/transcribe` mocked), plus clarification, fuzzy name, balance, WhatsApp deep link and mic-permission-denied paths: the upload is checked to be 16 kHz mono 16-bit WAV, and a no-key server is checked for the *Voice key not set* state + typing. v2 adds daily summary, undo, new customer (spoken phone), UPI link in reminder + WhatsApp text + profile QR, ageing/overdue/CSV, and an offline PWA reload (service worker controls the page, offline banner, mic says *type karein*, typed balance works): **20/20 passing**.

## 7. Impact (pilot targets)

* **Who benefits:** kirana shopkeepers in tier-2/3 cities who keep handwritten khatas, and their customers, who get transparent, timely, polite reminders in their own language.
* **Pilot:** **20 shops**, reaching **200–500 customers**.
* **Success metrics:** active shops, transactions recorded, voice-command accuracy, time saved, verified repayments — targeting **≥80 % successful voice transaction completion** and a **30 % reduction in bookkeeping time**, plus shopkeeper feedback and customer response to reminders.

## 8. Risks & mitigations

| Risk | Mitigation |
|---|---|
| Accents, shop noise, unclear amounts | Gemini with a verbatim-Hinglish prompt + customer names as spelling hints; deterministic number parser cross-checks every amount; ambiguity → specific question; **every entry needs explicit confirmation**; typing fallback always available |
| Wrong customer | Fuzzy + Devanagari-aware matching; near matches ask *"Kya aap … ki baat kar rahe hain?"*; new names shown as *naya grahak* before saving |
| Customer claims they paid | Claims are **pending** until the shopkeeper verifies; rejected claims never touch the ledger |
| Awkward / rude reminders | Warm templates written for Indian etiquette (ji/aap, *jab suvidha ho*); shopkeeper hears and approves every message; LLM polish (optional) is rejected if it alters the amount |
| Privacy | Audio is sent only to the server's speech API (never stored); the khata stays in the browser; API keys live only on the server |
| Weak networks / low-end phones | No model download; audio is sent as a small 16 kHz WAV; typing + local rule engine work without voice |
| No messaging API credentials | Real WhatsApp click-to-chat; automated sends are logged and labelled **Simulated delivery** |

## 9. Honest limitations (prototype)

* Storage is `localStorage` (single device). Automated SMS/WhatsApp Business sending is simulated.
* `upi://` links open UPI apps on Android; some WhatsApp versions do not make them tappable, so the profile QR is the reliable path. Payments are not auto-detected — record them by voice or verify a customer's claim.
* Offline mode covers pages you have opened at least once; the mic and AI polish need a connection.
* Voice needs a server key (Gemini free tier has rate limits; a 429 shows a friendly *"limit poori ho gayi"* message and typing keeps working).
* Browser TTS voice quality depends on the voices installed on the device.

---
Made with ☕ for every *dukaan* that runs on trust.
