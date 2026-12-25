# DailyCare

> A proactive, voice-first AI health companion built with **React**, **FastAPI**, **Google ADK**, and **Gemini Live API**.

DailyCare brings routine health check-ins, lab & prescription parsing, synthesized clinical reports, AI-assisted appointment calling, and health insurance guidance into one connected workspace.

---

## Features

- **Voice Health Check-Ins** — Real-time bidirectional voice conversations powered by the Gemini Live API (`v1beta` WebSocket, `gemini-live-1`), supporting English and Hindi.
- **Lab Report & Prescription Uploads** — OCR extraction and structured parsing using Gemini and multi-agent ADK workflows.
- **Comprehensive Health Summaries** — Aggregates check-ins, prescriptions, and lab reports through a multi-agent pipeline into timeline, trend, risk, and PDF summaries.
- **AI Appointment Calling Agent** — Voice agent that calls hospitals on the patient's behalf with pre-loaded medical context and emails the generated PDF report when requested.
- **Insurance Consultation** — Interactive voice advisor that guides users across Indian health insurance plans based on family size, budget, and medical needs.

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | React 18, TypeScript, Vite, Tailwind CSS, shadcn/ui, React Router v6, TanStack Query, Framer Motion |
| **Backend** | FastAPI, Uvicorn, SQLAlchemy, PostgreSQL, Google Generative AI, Gmail/Google Calendar APIs |
| **AI Pipeline** | Google ADK (Agent Development Kit) multi-agent orchestration |
| **Realtime Voice** | Gemini Live API (`BidiGenerateContent` over `v1beta` WebSockets) |

---

## Project Structure

```text
DailyCare/
├── frontend/                    # React + TypeScript + Vite app (port 8080)
│   ├── src/
│   │   ├── components/          # Layout, Sidebar, shadcn/ui components
│   │   ├── pages/               # CheckIn, Upload, Summaries, Appointments, AgentCall, Insurance
│   │   ├── utils/               # gemini-live-api.js, audio recorder/streamer helpers
│   │   └── App.tsx
│   ├── .env.example
│   └── vite.config.ts
│
├── backend/                     # FastAPI server (port 8000)
│   ├── db/                      # SQLAlchemy engine & models
│   ├── routers/                 # checkins, prescriptions, reports, hospitals, insurances, appointments
│   ├── utils/                   # OCR, summarization, transcription, report & Gmail helpers
│   ├── uploads/                 # Runtime uploads (gitignored except .gitkeep)
│   ├── main.py
│   ├── .env.example
│   └── requirements.txt
│
├── ai-pipeline/                 # Google ADK multi-agent server (port 5010)
│   ├── conversation_summarizer_agent/
│   ├── lab_report_agent/
│   ├── prescription_agent/
│   ├── report_agent/
│   └── requirements.txt
│
├── .gitignore
├── LICENSE
└── README.md
```

---

## Getting Started

### Prerequisites

- **Python 3.10+**
- **Node.js 18+** (with `npm` or `bun`)
- **PostgreSQL** (local or hosted, e.g. Neon)
- **Gemini API Key** from Google AI Studio
- *(Optional)* Google OAuth `credentials.json` / `token.json` for Gmail & Calendar features

### 1. Clone the repository

```bash
git clone https://github.com/ankit9241/DailyCare.git
cd DailyCare
```

### 2. Configure environment variables

**Backend (`backend/.env`):**

```env
DATABASE_URL=postgresql://user:password@localhost:5432/dailycare
GEMINI_API_KEY=your_gemini_api_key
ADK_SERVER_URL=http://localhost:5010
HOST=0.0.0.0
PORT=8000
```

**Frontend (`frontend/.env`):**

Copy `frontend/.env.example` to `frontend/.env` and add your Gemini API key:

```env
VITE_GEMINI_API_KEY=your_gemini_api_key
```

> Never commit `.env`, `credentials.json`, `token.json`, or files under `backend/uploads/`. They are already excluded via `.gitignore`.

### 3. Install dependencies & run all 3 services

Keep each service on its expected port:

| Service | Port | Directory |
| --- | --- | --- |
| AI Pipeline (ADK) | `5010` | `ai-pipeline/` |
| Backend (FastAPI) | `8000` | `backend/` |
| Frontend (Vite) | `8080` | `frontend/` |

#### Terminal 1 — AI Pipeline (port `5010`)

```powershell
cd ai-pipeline
python -m venv .venv
.\.venv\Scripts\Activate.ps1   # On macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
adk api_server --allow_origins=http://localhost:8000 --host=0.0.0.0 --port=5010
```

#### Terminal 2 — Backend (port `8000`)

```powershell
cd backend
python -m venv venv
.\venv\Scripts\Activate.ps1    # On macOS/Linux: source venv/bin/activate
pip install -r requirements.txt
python main.py
```

- Health check: `http://localhost:8000/health`
- API docs (Swagger): `http://localhost:8000/docs`

#### Terminal 3 — Frontend (port `8080`)

```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:8080` in your browser.

> **Tip:** Make sure the ADK server runs on port **`5010`** (not its default `8000`), otherwise frontend API calls to `http://localhost:8000` will hit ADK and return `404` / CORS errors.

---

## Key API Endpoints

| Group | Method & Path | Description |
| --- | --- | --- |
| Health | `GET /health` | Server health check |
| Check-ins | `POST /upload-checkin` | Upload & process check-in audio |
| Check-ins | `GET /checkins/summaries` | List check-in summaries |
| Check-ins | `GET /checkins/{checkin_id}` | Get a single check-in |
| Prescriptions | `POST /upload-prescription` | Upload & parse prescription image |
| Prescriptions | `GET /api/prescriptions/summaries` | List prescription summaries |
| Prescriptions | `GET /api/prescriptions`, `GET/PUT/DELETE /api/prescriptions/{id}` | Manage prescriptions |
| Lab Reports | `POST /upload-lab-report` | Upload & parse lab report |
| Lab Reports | `GET /api/reports/summaries` | List lab report summaries |
| Lab Reports | `GET /api/reports`, `GET/PUT/DELETE /api/reports/{id}` | Manage lab reports |
| Overall Report | `POST /generate-overall-report` | Generate comprehensive PDF report |
| Overall Report | `GET /latest-overall-report` | Fetch most recent overall report |
| Appointments | `GET /appointments/get-patient-context` | Pre-load patient medical context for calls |
| Appointments | `POST /appointments/get-medical-history` | Query patient medical history |
| Appointments | `POST /appointments/send-email` | Email report PDF to hospital |
| Appointments | `POST /appointments/create-calendar-event` | Create appointment calendar event |
| Hospitals | `GET/POST /api/hospitals`, `GET/PUT/DELETE /api/hospitals/{id}` | Manage hospitals |
| Insurance | `POST /upload-insurance-consultation` | Upload insurance consultation audio |
| Insurance | `GET/POST /api/insurances`, `GET/PUT/DELETE /api/insurances/{id}` | Manage insurance plans |
| Files | `GET /uploads/{file_path}` | Serve generated PDFs and uploaded files |

---

## Security Notes

- In production, replace direct client-side `VITE_GEMINI_API_KEY` usage with ephemeral tokens or a backend WebSocket proxy so your API key is not exposed in browser bundles.
- Restrict backend CORS `allow_origins` to your deployed frontend domain before hosting publicly.

---

## Author

**Ankit Kumar** — [@ankit9241](https://github.com/ankit9241)

---

## License

This project is licensed under the **MIT License** — see the [LICENSE](LICENSE) file for details.
