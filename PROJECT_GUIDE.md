# DailyCare — Personal Project Study & Presentation Guide

> Ye file **sirf tumhare samajhne aur presentation / interview / viva prep** ke liye hai. Isse 10 minute padh loge toh project ka har ek part, har bug, aur har judge/interviewer question confidently handle kar loge.

---

## 1. 30-Second Pitch (Direct Bolne Ke Liye)
 
### English Version (Formal / Interview / Demo)
> "DailyCare is a proactive, voice-first AI health companion built with React, FastAPI, Google ADK, WhisperX, and the Gemini Live API. Most people have fragmented health data — lab PDFs, handwritten prescriptions, and forgotten symptoms. DailyCare connects everything into one continuous loop: patients do natural bilingual voice check-ins, upload medical documents for structured OCR extraction, generate a doctor-ready PDF report via a 7-step multi-agent AI pipeline, and even use a live AI voice agent that calls hospitals with pre-loaded medical context and emails the report PDF."

### Hinglish Version (Casual / Viva)
> "DailyCare ek voice-first AI health companion hai. Normally logon ka medical data alag-alag jagah bikhra hota hai — prescriptions ki photos, lab report PDFs, aur symptoms jo yaad nahi rehte. Humne 3 microservices banaye hain: React frontend (`8080`), FastAPI backend (`8000`), aur Google ADK multi-agent AI pipeline (`5010`). User voice mein check-in kar sakta hai, documents upload kar sakta hai, 7-step AI pipeline se complete PDF health report bana sakta hai, AI agent se hospital call karke PDF email karwa sakta hai, aur insurance guidance bhi le sakta hai."

---

## 2. Big Picture: 3 Services Kyun Banayi Hain?

Project **3 alag services** mein divided hai (clean separation of concerns):

| Service | Port | Technology | Kaam Kya Hai? |
| --- | --- | --- | --- |
| **Frontend** | `8080` | React 18 + TypeScript + Vite + Tailwind + shadcn/ui | UI dikhana, browser mein mic audio capture/play karna, Gemini Live WebSocket se directly real-time voice chat karna |
| **Backend** | `8000` | FastAPI + SQLAlchemy + PostgreSQL (Neon) | REST APIs, files upload/save/serve karna, WhisperX chalana, Gemini OCR karna, ADK agents ko call karna, PDF banana, Gmail/Calendar hit karna |
| **AI Pipeline** | `5010` | Google ADK (`gemini-2.5-flash`) | Structured multi-agent reasoning — har agent ka apna kaam aur strict Pydantic JSON schema hai |

### Simple analogy (yaad rakhne ke liye)
- **Frontend (`8080`)** = Receptionist + Mic/Speaker (user se baat karta hai)
- **Backend (`8000`)** = Hospital Manager (files sambhalta hai, database update karta hai, tools chalata hai, PDF print karta hai)
- **AI Pipeline (`5010`)** = Specialist Doctors Team (har doctor apna specific report analysis karta hai step-by-step)

--- 

## 3. Har Important File Ka Kaam (Cheat Sheet)

### Frontend (`frontend/src/`)

| File | Kya Karti Hai? |
| --- | --- |
| `App.tsx` | All routes define karta hai (`/`, `/upload`, `/summaries`, `/appointments`, `/agent-call`, `/insurance`) + React Router v7 future flags |
| `pages/CheckIn.tsx` | Weekly voice check-in page — `Aoede` voice, English/Hindi support, call record karke `POST /upload-checkin` pe bhejta hai |
| `pages/Upload.tsx` | Prescription ya Lab Report image upload → `POST /upload-prescription` ya `POST /upload-lab-report` |
| `pages/Summaries.tsx` | 3 tabs (Check-Ins, Prescriptions, Lab Reports) + **Generate Overall Report** button + generated PDF viewer/download |
| `pages/Appointments.tsx` | Hospitals list dikhata hai aur `AgentCall` page pe hospital state pass karta hai |
| `pages/AgentCall.tsx` | Sabse cool feature — `/appointments/get-patient-context` se patient data pre-load karta hai, live call (`Charon` voice) karta hai, aur `sendEmail` tool trigger karta hai |
| `pages/Insurance.tsx` | Live voice insurance advisor — 3 Indian plans compare karta hai (*Star Health ₹10L*, *HDFC ERGO ₹7.5L*, *ICICI Lombard ₹5L*) aur ek best fit suggest karta hai |
| `utils/gemini-live-api.js` | Shared WebSocket wrapper + `GEMINI_LIVE_MODEL` (`models/gemini-live-1`) + `v1beta` URL + `getGeminiLiveEndpoint()` (reads `VITE_GEMINI_API_KEY`) |
| `utils/audio-recorder.js` | Browser mic se raw **PCM16** audio capture karke base64 chunks mein bhejta hai |
| `utils/audio-streamer.js` | Gemini se aane wale PCM16 audio chunks ko smoothly **24kHz** pe play karta hai (interruption handle karta hai) |
| `utils/sequential-call-recorder.ts` | User + AI dono ki audio ko timeline ke hisaab se ek single `.wav` file mein record karta hai (WhisperX ke liye) |

### Backend (`backend/`)

| File | Kya Karti Hai? |
| --- | --- |
| `main.py` | Main FastAPI app — CORS config + `_with_cors_headers` error handlers, `/health`, `/uploads/{path}`, `/upload-checkin`, `/upload-prescription`, `/upload-lab-report`, `/upload-insurance-consultation`, `/generate-overall-report`, `/latest-overall-report` |
| `db/database.py` | SQLAlchemy engine + session setup (`pool_pre_ping=True`, `pool_recycle=300` — Neon serverless idle SSL drop fix!) |
| `db/models.py` | 6 DB tables: `checkins`, `prescriptions`, `reports`, `overall_reports`, `hospitals`, `insurances` |
| `routers/checkins.py` | `/checkins/summaries`, `/checkins/{id}` |
| `routers/prescriptions.py` | `/api/prescriptions/summaries` + CRUD |
| `routers/reports.py` | `/api/reports/summaries` + CRUD |
| `routers/hospitals.py` | `/api/hospitals` CRUD |
| `routers/insurances.py` | `/api/insurances` CRUD |
| `routers/appointments.py` | `/appointments/get-patient-context`, `/get-medical-history`, `/send-email`, `/create-calendar-event` |
| `utils/transcribe.py` | CLI subprocess se **WhisperX** (`medium`, `int8`, `pyannote/speaker-diarization-3.0`, `max_speakers=2`) chalata hai aur `words` / `word_segments` clean karta hai |
| `utils/summarize.py` | Cleaned transcript ko ADK ke `conversation_summarizer_agent` (`:5010`) pe bhejta hai |
| `utils/ocr_summary.py` | Image ko Gemini File API pe upload karke OCR text nikalta hai, phir `prescription_agent` ya `lab_report_main_agent` (`:5010`) ko call karta hai |
| `utils/overall_report.py` | DB se saare Check-Ins + Prescriptions + Lab Reports uthata hai → 7-step `report_builder_root_agent` (`:5010`) ko call karta hai → ReportLab PDF banata hai → `OverallReport` DB mein save karta hai |
| `utils/pdf_generator.py` | **ReportLab** se A4 PDF banata hai (sections, tables, formatting, charts) |
| `utils/medical_rag.py` | Latest `OverallReport` ko PostgreSQL se load karke `AgentCall` ko structured patient context deta hai |
| `utils/gmail_integration.py` | Google OAuth 2.0 (`credentials.json` + `token.json`) se hospital ko PDF email aur Calendar event banata hai |

### AI Pipeline (`ai-pipeline/`)

| Agent Folder | Type | Model | Exact Pipeline / Output |
| --- | --- | --- | --- |
| `conversation_summarizer_agent` | `LlmAgent` | `gemini-2.5-flash` (`temp=0.0`) | `ConversationSummary`: mood, symptoms, meds taken, sleep, energy, concerns, AI insights, overall score |
| `prescription_agent` | `LlmAgent` | `gemini-2.5-flash` (`temp=0.0`) | `PrescriptionData`: doctor info, patient info, medicines array, diagnosis, advice, follow-up |
| `lab_report_agent` | `SequentialAgent` (5 steps) | `gemini-2.5-flash` | **1.** `LabParser` → **2.** `LabAnalyser` → **3.** `LabRiskScorer` → **4.** `LabSummarizer` → **5.** `LabAggregator` |
| `report_agent` | `SequentialAgent` (7 steps) | `gemini-2.5-flash` | **1.** `TimelineBuilder` → **2.** `ClinicalTrendAnalyser` → **3.** `RiskScoringandSeverity` → **4.** `DiseaseInference` → **5.** `MedicationAggregator` → **6.** `PatientReportGenerator` → **7.** `ReportAggregator` |

---

## 4. End-to-End Flows (Data Journey — Ek Real Story Ki Tarah)

### Flow A: Voice Check-In
1. User clicks Start → Browser opens WebSocket directly to `wss://generativelanguage.googleapis.com/.../v1beta...BidiGenerateContent?key=...`.
2. Setup message sends system prompt + `models/gemini-live-1` + `response_modalities: ["AUDIO"]` + voice `Aoede`.
3. User bolta hai → `AudioRecorder` PCM16 base64 chunks stream karta hai.
4. Gemini bolta hai → `AudioStreamer` real-time 24kHz audio play karta hai (user beech mein bole toh `interrupted` event aata hai aur playback ruk jaata hai — **barge-in!**).
5. End pe `SequentialCallRecorder` ka `.wav` file `POST /upload-checkin` pe jaata hai.
6. Backend `WhisperX` se 2-speaker transcript banata hai → `conversation_summarizer_agent` structured JSON deta hai → `checkins` table mein save!

### Flow B: Upload Lab Report / Prescription
1. User image upload karta hai → Backend `uploads/` folder mein save karta hai.
2. `ocr_summary.py` file ko Gemini pe upload karke verbatim text nikalta hai.
3. Agar Prescription hai → `prescription_agent` JSON nikalta hai (doctor, medicines, dosage, follow-up).
4. Agar Lab Report hai → 5-step `lab_report_main_agent` parse, analyze, risk-score, summarize, aur aggregate karta hai.
5. Structured JSON PostgreSQL (`prescriptions` / `reports`) mein save ho jaata hai.

### Flow C: Generate Overall PDF Report
1. `Summaries` page pe **Generate Overall Report** click → `POST /generate-overall-report`.
2. Backend saare check-ins, prescriptions, aur lab reports DB se pull karta hai.
3. Sab data 7-step `report_builder_root_agent` se nikalta hai (date-weighted so recent data gets more priority!).
4. Output JSON → `pdf_generator.py` (**ReportLab**) → `backend/uploads/overall_reports/OverallReport_<id>.pdf`.
5. `overall_reports` table mein save + frontend pe PDF iframe/download link ready!

### Flow D: AI Hospital Appointment Call (`AgentCall`)
1. User hospital choose karta hai → `GET /appointments/get-patient-context` call hoti hai.
2. `medical_rag.py` DB ke latest `OverallReport` se patient context laata hai → Gemini Live ke `system_instruction` mein inject ho jaata hai!
3. Agent hospital staff se real call ki tarah baat karta hai, slot confirm karta hai, hospital email maangta hai, confirmation leta hai.
4. Confirmation milte hi `sendEmail` tool call → `POST /appointments/send-email` → Gmail API se PDF attached email send!

### Flow E: Insurance Consultation
1. Live Gemini voice session (`Charon` voice) mein 3 Indian plans (*Star Health*, *HDFC ERGO*, *ICICI Lombard*) ka structured knowledge prompt mein diya hai.
2. Agent age, family, pre-existing conditions, budget puchta hai → **sirf 1 best plan** recommend karta hai + waiting period/trade-offs honestly batata hai.
3. End pe audio `POST /upload-insurance-consultation` se save & transcribe hoti hai.

---

## 5. Key Technical Concepts (Simple Hinglish Definitions)

Agar interviewer puche "ye term kya hota hai?", ye 1-line answers yaad rakho:

- **WebSocket vs REST API:** REST request-response hota hai (ek baar bhejo, response lo). WebSocket persistent two-way connection hota hai — real-time voice/streaming ke liye zero handshake overhead.
- **`BidiGenerateContent`:** Gemini Live API ka bidirectional WebSocket protocol jisme user audio bhej sakta hai aur AI saath-saath audio stream wapas bhejta hai.
- **PCM16 (24kHz):** Uncompressed raw audio format — browser directly stream karta hai bina MP3/WAV encoding delay ke, isliye latency bahut kam hoti hai.
- **Barge-In / Interruption:** Jab AI bol raha ho aur user beech mein bol de, server `interrupted` event bhejta hai aur frontend turant `audioStreamer.stop()` kar deta hai — human jaisi conversation feel hoti hai.
- **Speaker Diarization (`pyannote`):** Transcript mein ye batana ki "Speaker 1 ne kya bola aur Speaker 2 ne kya bola" — WhisperX ye automatically karta hai (`max_speakers=2`).
- **`SequentialAgent` vs `LlmAgent`:** `LlmAgent` ek single task karta hai; `SequentialAgent` kai sub-agents ko pipeline (Step 1 → Step 2 → Step 3...) mein chain karta hai jahan pichle step ka output agle step ko milta hai.
- **Pydantic `output_schema`:** LLM se random paragraph lene ke bajay strict typed JSON format enforce karna — taaki frontend aur DB kabhi break na hon.
- **`temperature=0.0`:** Model ko deterministic (creative nahi, factual) rakhna — medical extraction/OCR mein hallucination kam karne ke liye critical.
- **SQLAlchemy `pool_pre_ping=True`:** Query chalane se pehle DB connection zinda hai ya nahi check karta hai (Neon serverless PostgreSQL idle SSL connection band kar deta hai, usse `500` error aata tha).
- **CORS (`Cross-Origin Resource Sharing`):** Browser security rule — `http://localhost:8080` se `http://localhost:8000` pe fetch tabhi allow hota hai jab backend `Access-Control-Allow-Origin` header bheje. Humne exception handlers (`404`, `500`, `SQLAlchemyError`, `Exception`) pe bhi `_with_cors_headers` lagaya taaki errors asli dikhein, CORS ke peeche chhup na jayein.
- **OAuth 2.0 (`credentials.json` + `token.json`):** Password store kiye bina Google Gmail/Calendar API access karne ka token-based tareeka.
- **ReportLab:** Python library jo JSON data se programmatically A4 PDFs (tables, headings, charts) generate karti hai.

---

## 6. Real Bugs Jo Tumne Solve Kiye (Judges LOVE Debugging Stories!)

Interview mein jab koi puche *"What was a tough bug you debugged?"*, ye real stories sunao:

1. **Gemini Live API `1007` + Deprecated Model Migration:**
   - Hardcoded purani `AIzaSy...` key teeno pages mein thi → `1007: API key not valid`.
   - Saath mein `v1alpha` endpoint aur shut-down `models/gemini-2.0-flash-exp` model tha.
   - **Fix:** Shared `getGeminiLiveEndpoint()` helper banaya (`VITE_GEMINI_API_KEY` from `.env`), `v1beta` + `models/gemini-live-1` pe migrate kiya, `response_modalities: ["AUDIO"]`, aur React StrictMode ke liye unmount pe `ws.close()` cleanup add kiya.
2. **Windows Dual-Bind Port `8000` Shadowing Bug (CORS mystery!):**
   - Browser mein `404` + missing CORS header aa raha tha *jabki* `main.py` chal raha tha!
   - Live `Get-NetTCPConnection` check se nikla: Windows ne **dono** processes ko port `8000` pe bind kar diya tha — `adk.exe web` on `127.0.0.1:8000` aur `main.py` on `0.0.0.0:8000`.
   - More specific loopback socket (`127.0.0.1`) ne saara `localhost:8000` traffic hijack kar liya tha!
   - **Fix:** ADK ko proper port `5010` pe move kiya aur backend ko `8000` pe free chhoda.
3. **Neon Serverless PostgreSQL Idle SSL Disconnect:**
   - `/checkins/summaries` randomly `500` de raha tha: `SSL connection has been closed unexpectedly`.
   - **Fix:** SQLAlchemy engine mein `pool_pre_ping=True, pool_recycle=300` add kiya.
4. **FastAPI `CORSMiddleware` Bypass on Unhandled Errors:**
   - Starlette mein `ServerErrorMiddleware` `CORSMiddleware` ke bahar hota hai, isliye `500` errors CORS header ke bina jaate the.
   - **Fix:** Explicit dev origins + `allow_origin_regex` + `_with_cors_headers` helper sab exception handlers pe lagaya.
5. **Security Audit & Git History Cleanup:**
   - Audit mein nikla ki `backend/credentials.json`, `backend/token.json`, `backend/uploads/*`, aur `.pyc` files tracked thin.
   - **Fix:** Root/`.gitignore` files harden kiye, `git rm --cached` kiya, third-party `ai-pipeline/src/` ignore kiya, aur orphan commit + `reflog expire` + `gc --prune=now` se fresh single-commit history banayi.

---

## 7. Live Demo Checklist & 5-Minute Script

### Demo se 5 minute pehle check karo:
- [ ] **Terminal 1 (ADK `:5010`):**
  ```powershell
  cd c:\Users\ankit\Desktop\PraanLink\ai-pipeline
  .\.venv\Scripts\Activate.ps1
  adk api_server --allow_origins=http://localhost:8000 --host=0.0.0.0 --port=5010
  ```
- [ ] **Terminal 2 (Backend `:8000`):**
  ```powershell
  cd c:\Users\ankit\Desktop\PraanLink\backend
  .\venv\Scripts\Activate.ps1
  python main.py
  ```
- [ ] **Terminal 3 (Frontend `:8080`):**
  ```powershell
  cd c:\Users\ankit\Desktop\PraanLink\frontend
  npm run dev
  ```
- [ ] Quick health check: `Invoke-RestMethod http://localhost:8000/health` → `status: healthy`
- [ ] Browser tab ready at `http://localhost:8080`, mic permission allowed, ek sample prescription/lab image Desktop pe ready rakho!
- [ ] Backup plan: Agar Wi-Fi slow ho toh `Summaries` page pe pehle se generated sample data aur PDF report ready rakho!

### Minute-by-Minute Speaking Flow
- **0:00 – 0:30 (Problem + Hook):** "Medical data is fragmented; DailyCare turns voice check-ins, lab reports, and prescriptions into one proactive loop."
- **0:30 – 1:30 (Check-In Live Demo):** Mic on, 2 sentences Hindi/English mein bolo, beech mein AI ko interrupt karke barge-in dikhao.
- **1:30 – 2:30 (Upload Document):** Sample lab report/prescription upload karo → batao Gemini OCR + Pydantic-validated ADK agent (`temperature=0.0`) kaise structured data banata hai.
- **2:30 – 3:30 (Summaries + 7-Step PDF):** `Summaries` tabs dikhao, 7-step `SequentialAgent` explain karo, aur **Generate Overall Report** PDF khol do.
- **3:30 – 4:30 (AgentCall — WOW moment!):** `Appointments` → `AgentCall` kholo → batao agent ko latest DB `OverallReport` pre-loaded milta hai aur confirmation ke baad `sendEmail` tool PDF attach karke Gmail se bhejta hai.
- **4:30 – 5:00 (Insurance + Architecture Close):** Insurance page briefly dikhao, 3-service diagram summarise karo (`8080` / `8000` / `5010`), aur MIT repo share karo.

---

## 8. 15 Tough Interview / Judge Questions & Strong Answers

1. **Why Gemini Live API instead of Whisper + LLM + TTS?**
   - Whisper+LLM+TTS pipeline mein 3–5s latency hoti hai aur natural barge-in tough hota hai. Gemini Live native bidirectional audio WebSocket deta hai with sub-second response and built-in interruption handling.
2. **Then why do you still use WhisperX after the call?**
   - Live API real-time UX ke liye hai; post-call structured summarization ke liye hume accurate, diarized (`Speaker 1` vs `Speaker 2`), clean JSON transcript chahiye jo audit/debug ho sake — WhisperX + `pyannote` usme best hai.
3. **Why use a 7-step `SequentialAgent` instead of one giant prompt?**
   - Single giant prompt complex clinical reasoning mein hallucinate ya fields miss karta hai. Modular sub-agents har concern alag solve karte hain (`Timeline` → `Trends` → `Risk` → `Inference` → `Meds` → `Report` → `Aggregate`) with strict Pydantic schemas, jo debug aur improve karna easy hai.
4. **How do you reduce hallucinations in medical extraction?**
   - `temperature=0.0`, strict Pydantic `output_schema`, explicit reference ranges in lab analysis, aur system instructions mein clear guardrail ki model definitive medical diagnosis na de.
5. **Is this safe to replace a doctor?**
   - Nahi! DailyCare ek **assistive, proactive health companion** hai — patient ko organize karta hai aur doctor ko better-prepared context deta hai, diagnose nahi karta.
6. **How does `AgentCall` know the patient's medical history?**
   - Frontend `GET /appointments/get-patient-context` call karta hai; backend `medical_rag.py` latest `OverallReport` PostgreSQL se pull karke Gemini Live ke `system_instruction` mein inject karta hai.
7. **Why did you use `VITE_GEMINI_API_KEY` on the frontend — isn't that exposed?**
   - Great point! Local dev/demo ke liye `.env` + `.gitignore` se manage kiya hai. Production mein hum backend se **ephemeral Live API tokens** issue karenge ya server-side WebSocket proxy lagayenge taaki key browser bundle mein kabhi na aaye.
8. **What happens if Neon PostgreSQL drops idle connections?**
   - Humne SQLAlchemy engine mein `pool_pre_ping=True` aur `pool_recycle=300` enable kiya hai, jo stale SSL connections ko automatically detect karke fresh connection bana deta hai.
9. **How do you handle CORS properly?**
   - Explicit localhost dev origins + `allow_origin_regex` with `allow_credentials=True`, plus `_with_cors_headers` helper sabhi FastAPI exception handlers pe (kyunki `ServerErrorMiddleware` `CORSMiddleware` ke bahar run karta hai).
10. **Why PostgreSQL with JSON columns instead of pure MongoDB?**
    - Core entities structured hain (timestamps, scores, IDs, indexes), aur AI outputs nested/evolving hain (`medicines`, `lab_analysis`, `timeline`). PostgreSQL ka hybrid relational + JSON model dono advantages deta hai.
11. **What if the hospital email tool fails during `AgentCall`?**
    - Prompt instruct karta hai ki email send confirm hone se pehle call end na kare; backend structured `{success, error}` return karta hai aur frontend toast notification dikhata hai.
12. **How does `SequentialCallRecorder` work?**
    - Browser mein user mic stream aur AI ke incoming PCM16 audio chunks ko timestamps/turns ke hisaab se sequential audio buffer mein combine karta hai, phir ek `.wav` file banakar backend ko bhejta hai.
13. **What are the current limitations / next improvements?**
    - User authentication & per-user data isolation (multi-tenant DB)
    - Ephemeral tokens / WebSocket proxy for Gemini Live
    - Encrypted cloud object storage (S3/GCS) instead of local `uploads/`
    - Updating `backend/utils/ocr_summary.py` default OCR model from `gemini-2.0-flash-exp` to a current GA model
    - Background job queue (Celery / Redis) for WhisperX + 7-step report generation instead of blocking HTTP requests
    - Vector embeddings (pgvector) for true semantic RAG over historical visits
14. **How do you scale WhisperX if 100 users finish calls together?**
    - API request se decouple karke async queue (Celery/Kafka) + GPU worker pool pe offload karenge aur frontend ko WebSocket/polling se status update denge.
15. **What did you learn most from this project?**
    - Real-time audio WebSockets, multi-agent schema orchestration, debugging real infra issues (Windows port shadowing, Starlette middleware ordering, serverless SSL pooling), aur secret/security hygiene in git.

---

## 9. Honest Gaps (Yaad Rakho Taaki Surprise Na Ho)

- `CheckIn.tsx` mein optional tool calls `/medical-search` aur `/user-history-search` ko call karte hain, jo abhi `backend/` mein implemented nahi hain (404 graceful catch hai, crash nahi hota).
- `backend/utils/ocr_summary.py` mein default parameter `gemini-2.0-flash-exp` hai — upload test karte waqt agar OCR model error aaye, toh usko `gemini-2.5-flash` pe update kar dena!
- `frontend/src/pages/AgentCall.tsx` real PSTN phone call nahi karta — demo ke liye browser mein live simulated hospital staff call chalta hai (Twilio/Exotel integrate karke real phone calling add ki ja sakti hai!).
- `backend/uploads/` abhi local disk pe hai (production mein S3/GCS + signed URLs lagenge).

---

*Tip: Is file ko repo mein public nahi karna ho toh `.gitignore` mein `PROJECT_GUIDE.md` add kar dena.*
