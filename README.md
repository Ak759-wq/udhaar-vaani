# Udhaar Vaani — *Bolo, aur khata likh gaya.*

**Your voice-powered khata assistant for Indian kirana shopkeepers.**
Built for the **Scaler × Wispr Flow "India Runs on Voice"** hackathon (small business / kirana track).

> Speak udhaar in Hindi, Bhojpuri, Marathi, Tamil or English. Udhaar Vaani listens with **Whisper**, confirms every rupee before saving, reads the balance back aloud, and sends polite reminders in the customer's own language — so *collecting* udhaar feels as comfortable as *recording* it.

---

## 1. The problem

Small kirana shops in tier-2/3 cities (Indore, Patna, Coimbatore, Nashik) still run credit on a handwritten *khata*. Recording udhaar is easy; **asking a regular customer to repay feels awkward**, balances get mis-added, and owners aged 40–60 with limited English literacy don't want forms or typing.

## 2. What Udhaar Vaani does

| Say this | What happens |
|---|---|
| "Sharma ji ka **do hazaar chaar sau** udhaar hai" | Whisper transcribes → customer + ₹2,400 extracted → *"Sharma ji ke khate mein ₹2,400 jod doon?"* → you say **haan** → saved → *"Ho gaya! Sharma ji ka naya baaki ₹2,400 hai."* |
| "Ramesh ji ka kitna baaki hai?" | Spoken balance from the ledger |
| "Sharma ji ko yaad dila do" | Polite reminder generated in the **customer's** language, spoken to you; edit by voice ("thoda chhota karo", "Marathi mein", "5 tarikh tak", "aur politely"); approve with **haan** → sent (WhatsApp click-to-chat, or a clearly labelled *Simulated delivery* log) |
| Customer: "Maine **aath sau** rupaye de diye" | Recorded in *customer reply mode* → Whisper → claim card **Previous ₹2,400 / Claimed ₹800 / Proposed ₹1,600 — PENDING**. Nothing changes until the shopkeeper verifies. |
| "Sharma ji ka 800 ya 1800 likho" | Never guesses money: *"Aapne ₹800 kaha ya ₹1,800?"* |
| "Sarmaa ka 200 udhaar" | Fuzzy name match: *"Kya aap Sharma ji ki baat kar rahe hain?"* |

Plus: a **dashboard** (total outstanding, collected this month, customers with dues, recent transactions, customers needing a reminder), **customer profiles** (balance, full history, verified claims, reminder log, preferred language, WhatsApp number), **settings** with an honest engine-status panel, demo data + reset, and a polished landing page.

## 3. Architecture

```
 🎤 MIC ──► MediaRecorder (audio/webm;opus, mp4 fallback for Safari)
              │
              ├─ server key set? ──► POST /api/transcribe (multipart) ──► Whisper API
              │                        OpenAI whisper-1  >  Groq whisper-large-v3-turbo
              │                        (verbose_json → text + language, Hinglish vocab prompt)
              │
              └─ no key (default) ─► decode → 16 kHz mono Float32 ──► Web Worker
                                     open-source Whisper (onnx-community/whisper-base | small)
                                     via transformers.js · WebGPU → WASM fallback · cached once
                                                │
                                         transcript + language
                                                ▼
            POST /api/understand ──► rule engine (always)  +  optional LLM (Groq gpt-oss-20b / OpenAI)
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

**The Web Speech API is never used for input.** Speech-to-text is always Whisper — the open-source model in the browser, or the Whisper API on the server.

### Modules

| Path | Responsibility |
|---|---|
| `src/lib/transcription/` | `recorder.ts` (MediaRecorder + analyser + mic errors), `audio.ts` (16 kHz resample), `whisper.worker.ts` + `browser.ts` (in-browser Whisper), `server.ts` (Whisper API client), `index.ts` (provider chain) |
| `src/lib/nlu/` | `numbers.ts` (Hinglish/Devanagari/Marathi/Tamil number parser), `names.ts` (transliteration + fuzzy match), `rules.ts` (intents, yes/no, language), `llm.ts` (optional LLM), `validate.ts` (decision + clarification), `schema.ts` |
| `src/lib/ledger/` | Integer-paise ledger, claims (propose / verify / reject), dashboard stats |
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
No `.env` and no keys are required — the app starts on the main screen and transcribes with Whisper in the browser.

### Local
```bash
npm install
npm run dev            # http://localhost:3000
```

### Optional keys (`.env`, see `.env.example`)
| Variable | Effect |
|---|---|
| `GROQ_API_KEY` | Server Whisper **large-v3-turbo** (free tier) + `openai/gpt-oss-20b` NLU polish & reminder polish |
| `OPENAI_API_KEY` | Server **whisper-1** (takes priority over Groq) + `OPENAI_MODEL` (default `gpt-4o-mini`) + OpenAI TTS |
| `OPENAI_MODEL`, `GROQ_MODEL`, `OPENAI_TTS_MODEL`, `OPENAI_TTS_VOICE` | Model overrides |
| `MOCK_PROVIDERS=1` | **Tests only.** Mocks transcription at the API layer; the UI shows an amber *TEST MODE* banner. Never set in production. |

Keys are read only on the server. The settings page shows which engine is actually active.

> The microphone needs a secure context: `localhost` or HTTPS.

## 5. Demo script — the 12-step acceptance test

1. Open **/app** → tap **Load demo** (Sharma ji, Ramesh ji, Gupta aunty, Murugan anna, Patil kaka).
2. Tap the mic and say **"Sharma ji ka do hazaar chaar sau udhaar hai."** (first use downloads Whisper base ≈80 MB once, with a progress bar)
3. Whisper transcribes it — the bubble shows the text and a detected-language chip.
4. Confirmation card: **Sharma ji · ₹2,400**, spoken *"Sharma ji ke khate mein ₹2,400 jod doon?"*
5. Say **"haan"** (or tap *Haan*) → ledger updated, balance spoken.
6. Say **"Sharma ji ko yaad dila do."**
7. A polite Hindi reminder is generated and read aloud. Say **"Marathi mein"** or **"thoda chhota karo"** to edit by voice.
8. Say **"haan bhej do"** (simulated delivery log) or tap **WhatsApp par bhejo** (opens WhatsApp with the message prefilled).
9. Tap **Grahak ka jawab record karein** and let the customer say **"Maine aath sau rupaye de diye."**
10. Whisper transcribes the customer's reply.
11. Claim card: **Previous ₹2,400 · Claimed ₹800 · Proposed ₹1,600 — pending verification.**
12. Say **"haan"** → verified payment saved; Sharma ji's profile shows ₹1,600 and a *verified claim* entry.

Also try: *"Ramesh ji ka kitna baaki hai?"*, *"Sharma ji ka 800 ya 1800 likho"*, *"Sarmaa ka 200 udhaar"*, *"Patil kaka ne dedh sau jama kiye"*.

## 6. Testing

```bash
npm test            # vitest: 83 unit/API tests
npm run typecheck   # tsc --noEmit
npm run lint        # eslint (next/core-web-vitals)
npm run build       # next build (standalone output)
# e2e (headless Chromium + fake mic) against a TEST MODE server:
MOCK_PROVIDERS=1 PORT=3101 node .next/standalone/server.js &
node scripts/e2e.mjs http://127.0.0.1:3101
```

* **Number parser** — 30+ cases: *do hazaar chaar sau = 2400, dedh sau = 150, dhai hazaar = 2500, saade teen sau = 350, sava/paune, lakh*, Devanagari digits & words (`२४००`, `दो हज़ार चार सौ`), Marathi (`दोन हजार`, `pach shambhar`), Tamil (`rendu aayiram`, `௮௦௦`), "800 ya 1800" ambiguity, verbs like "dila do" not treated as ₹2, dates/quantities ignored.
* **Ledger** — integer paise, no float drift, claims never auto-applied, dashboard stats.
* **State machine** — every transition incl. error-while-answering recovery.
* **NLU validation** — AI-vs-parser mismatch asks, low confidence asks, missing amount asks, fuzzy-name question, new customer, customer claim.
* **API routes (mocked fetch)** — `/api/transcribe` sends multipart with `model=whisper-1`, `response_format=verbose_json` to `https://api.openai.com/v1/audio/transcriptions`; Groq `whisper-large-v3-turbo` when only `GROQ_API_KEY`; OpenAI priority; 503 `not_configured` with no key; 415/413/422/502 error mapping; `/api/understand` rules-only and Groq `gpt-oss-20b` paths + LLM-failure fallback.
* **E2E** — the 12 acceptance steps by *voice* through the fake microphone (MediaRecorder → `/api/transcribe` mocked), plus clarification, fuzzy name, balance, WhatsApp deep link and mic-permission-denied paths: **13/13 passing**.

## 7. Impact (pilot targets)

* **Who benefits:** kirana shopkeepers in tier-2/3 cities who keep handwritten khatas, and their customers, who get transparent, timely, polite reminders in their own language.
* **Pilot:** **20 shops**, reaching **200–500 customers**.
* **Success metrics:** active shops, transactions recorded, voice-command accuracy, time saved, verified repayments — targeting **≥80 % successful voice transaction completion** and a **30 % reduction in bookkeeping time**, plus shopkeeper feedback and customer response to reminders.

## 8. Risks & mitigations

| Risk | Mitigation |
|---|---|
| Accents, shop noise, unclear amounts | Whisper with a Hinglish khata vocabulary prompt + customer names; deterministic number parser cross-checks every amount; ambiguity → specific question; **every entry needs explicit confirmation**; typing fallback always available |
| Wrong customer | Fuzzy + Devanagari-aware matching; near matches ask *"Kya aap … ki baat kar rahe hain?"*; new names shown as *naya grahak* before saving |
| Customer claims they paid | Claims are **pending** until the shopkeeper verifies; rejected claims never touch the ledger |
| Awkward / rude reminders | Warm templates written for Indian etiquette (ji/aap, *jab suvidha ho*); shopkeeper hears and approves every message; LLM polish (optional) is rejected if it alters the amount |
| Privacy | Default path keeps audio **on the device** (in-browser Whisper) and data in the browser; API keys live only on the server |
| Weak networks / low-end phones | Model cached after first download; WASM fallback; typing + local rule engine work offline |
| No messaging API credentials | Real WhatsApp click-to-chat; automated sends are logged and labelled **Simulated delivery** |

## 9. Honest limitations (prototype)

* Storage is `localStorage` (single device). Automated SMS/WhatsApp Business sending is simulated.
* In-browser Whisper *base* is fast but less accurate on Hinglish than *small* (selectable in Settings) or server Whisper (add a Groq/OpenAI key).
* Browser TTS voice quality depends on the voices installed on the device.

---
Made with ☕ for every *dukaan* that runs on trust.
