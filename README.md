<div align="center">
  <img src="./client/public/brand-logo.png" alt="Talent Scout Logo" width="76" height="76" />
  <h1>Talent Scout — AI-Powered Hiring Platform</h1>
  <p>
    <strong>End-to-end intelligent recruitment platform unifying AI Job Post Generation, Weighted Semantic CV Screening, Automated Technical Assessments, and Multimodal AI Video Interviews.</strong>
  </p>
  <p>
    <img src="https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white" alt="React 19" />
    <img src="https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white" alt="Express 5" />
    <img src="https://img.shields.io/badge/PostgreSQL-Supabase-3ECF8E?logo=supabase&logoColor=white" alt="Supabase PostgreSQL" />
    <img src="https://img.shields.io/badge/FastAPI-Python_3.12-009688?logo=fastapi&logoColor=white" alt="FastAPI" />
    <img src="https://img.shields.io/badge/BullMQ-Redis-DC382D?logo=redis&logoColor=white" alt="BullMQ Redis" />
    <img src="https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white" alt="Docker" />
  </p>
</div>

---

## Product Demo Video

> **Full HD (`1920×1080`, `01:54`) live product walkthrough** showcasing the landing page, Recruiter AI tools (live AI Job Post Generator, AI CV Screening, Pipeline, Analytics), Applicant experience, and Admin governance.

<p align="center">
  <a href="https://github.com/mahmoudalsalahy/Talent-Scout/blob/main/docs/demo/TalentScout_Demo.mp4">
    <img src="./docs/demo/landing.png" alt="Watch Talent Scout Product Demo Video" width="880" />
  </a>
  <br />
  <a href="./docs/demo/TalentScout_Demo.mp4"><strong>Watch / Download Demo Video (MP4 — 1080p, 13.3 MB)</strong></a>
  &nbsp;·&nbsp;
  <a href="https://github.com/mahmoudalsalahy/Talent-Scout/raw/main/docs/demo/TalentScout_Demo.mp4">Direct Raw Stream</a>
</p>

| Timestamp | Chapter | What Is Shown |
|---|---|---|
| `0:00` | **Intro** | Platform overview & user roles (`Recruiter`, `Applicant`, `Admin`) |
| `0:04` | **Platform Overview** | Landing page, MENA hiring workflow & value proposition |
| `0:13` | **Recruiter — Dashboard & Live AI Job Generator** | Active roles KPIs + live LLM-generated job title, description, responsibilities, requirements & skills |
| `0:38` | **Recruiter — AI Screening, Pipeline & Analytics** | Ranked candidate scores, multi-stage pipeline readiness, conversion & score distribution charts |
| `1:04` | **Applicant Portal** | Candidate dashboard, job discovery filters, quick CV application & real-time AI stage tracking |
| `1:28` | **Admin Governance & AI Config** | Company onboarding approvals, verified domain management & weighted AI screening controls |
| `1:50` | **Outro** | Summary of the 4 AI capabilities & role architecture |

---

## Interface Highlights

<table>
  <tr>
    <td width="50%">
      <img src="./docs/demo/landing.png" alt="Platform Overview" />
      <p align="center"><strong>Landing & Workflow Overview</strong></p>
    </td>
    <td width="50%">
      <img src="./docs/demo/recruiter-ai.png" alt="Recruiter Hiring Pipeline & AI Stages" />
      <p align="center"><strong>Recruiter — Hiring Pipeline & AI Stages</strong></p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="./docs/demo/applicant.png" alt="Applicant Applications & AI Tracking" />
      <p align="center"><strong>Applicant — Applications & AI Stage Tracking</strong></p>
    </td>
    <td width="50%">
      <img src="./docs/demo/admin-ai.png" alt="Admin Weighted AI CV Screening" />
      <p align="center"><strong>Admin — Weighted AI CV Screening Workspace</strong></p>
    </td>
  </tr>
</table>

---

## AI Capabilities

1. **AI Job Post Generator (`server/src/services/jobPostGenerator.ts`)**
   - Generates structured job drafts (`title`, `description`, `responsibilities`, `requirements`, `skills`, `location`, `salaryMin`, `salaryMax`) from a short recruiter prompt via OpenAI-compatible/LLM providers (Groq, Qwen, Gemini, DeepSeek, OpenRouter) with deterministic rule-based extraction fallback.
2. **Weighted Semantic AI CV Screening (`ai_engine/api.py`, `ai_engine/agents/screening/`)**
   - Evaluates applicant PDFs against job descriptions using configurable weights (`semantic_weight`, `skills_weight`, `experience_weight`), bi-encoder + cross-encoder semantic scoring (`BAAI/bge-large-en-v1.5`, `ms-marco-MiniLM-L-6-v2`), optional LLM summary polish, and **Human-in-the-Loop (HITL)** admin review.
3. **Automated Technical Assessments (`server/` & `client/`)**
   - Supports configurable MCQ quizzes and technical tasks with automatic grading and threshold-based advancement (`ASSESSMENT_PASS_THRESHOLD`).
4. **Multimodal AI Video Interviews (`ai_engine/interview/`, port `8001`)**
   - Dedicated FastAPI service analyzing candidate video responses across spoken-English scoring (`Audio_Model`), LLM answer relevance, facial/video cues (`Video_Model` — X3D & MediaPipe Face Landmarker), and anti-cheating checks, storing interview media in S3/MinIO.

---

## User Roles & Features

| Role | Workspace Route | Core Capabilities |
|---|---|---|
| **Recruiter** | `/hr/*` | Recruiter dashboard, AI Job Post Generator, candidate pipeline management, AI CV screening results, assessment & interview setup, scheduling, hiring funnel analytics |
| **Applicant** | `/applicant/*` | Candidate dashboard, job discovery with multi-facet filters, CV upload & one-click apply, automated assessments, AI interview room, application stage tracking & feedback |
| **Admin** | `/admin/*` | Company onboarding request approvals, verified domain management, weighted AI CV screening workspace, HITL screening review, end-to-end pipeline testing |

---

## System Architecture

```mermaid
flowchart LR
  C["React 19 + Vite Client (:5000)"] -->|"/api/*"| S["Express 5 API Server (:3000)"]
  S -->|"pg"| DB[("Supabase PostgreSQL")]
  S -->|"CV Storage"| ST[("Supabase Storage")]
  S -->|"Interview Media"| M[("MinIO / S3 (:9000)")]
  S -->|"AI_MODE=queue (BullMQ)"| R[("Redis (:6379)")]
  R --> W["Server Background Worker"]
  S -->|"Sync / Worker HTTP"| AI1["Screening AI Engine · FastAPI (:8000)"]
  S -->|"Sync / Worker HTTP"| AI2["Interview AI Engine · FastAPI (:8001)"]
```

- Detailed architecture document: [`docs/TalentScout-Architecture.pdf`](./docs/TalentScout-Architecture.pdf)
- Database schema & ERD reference: [`DB.md`](./DB.md)

---

## Tech Stack

| Layer | Technologies |
|---|---|
| **Frontend** | React 19, TypeScript, Vite (`rolldown-vite`), React Router 7, Tailwind CSS 4, Framer Motion, Three.js (`@react-three/fiber`), i18next (EN/AR RTL) |
| **Backend** | Node.js 20+, Express 5, TypeScript, PostgreSQL (`pg`), JWT, Argon2, BullMQ, Multer, Nodemailer, Google OAuth (`google-auth-library`) |
| **Shared Contracts** | `@talentscout/shared` workspace package (DTOs, enums, shared types) |
| **AI & ML Engines** | Python 3.12, FastAPI, Uvicorn, PyTorch, Sentence-Transformers / Cross-Encoder, TensorFlow/Keras, MediaPipe, Faster-Whisper, Groq / OpenAI-compatible APIs |
| **Infrastructure & CI** | Docker Compose (Redis, MinIO, optional Interview AI container), GitHub Actions (`.github/workflows/ci.yml`), Vitest, Pytest, Flake8 |

---

## Repository Structure

```text
Talent-Scout/
├── client/                  # React + Vite + TypeScript frontend (port 5000)
├── server/                  # Express + TypeScript API & BullMQ worker (port 3000)
├── packages/shared/         # Shared TypeScript contracts (@talentscout/shared)
├── ai_engine/               # Python FastAPI Screening (:8000) & Interview (:8001) engines
├── scripts/                 # Dev stack & AI worker launcher scripts
├── docs/
│   ├── TalentScout-Architecture.pdf
│   └── demo/                # Full HD demo video & showcase screenshots
├── .github/workflows/ci.yml # CI pipeline (type-check, unit tests, build, Python lint/tests)
├── docker-compose.yml       # Local Redis, MinIO & optional Interview AI container
├── DB.md                    # Database schema documentation
└── package.json             # NPM workspaces & orchestration scripts
```

---

## Quick Start (Local Setup)

### 1. Prerequisites
- **Node.js** `20.19+` (or `22+` / `24+`) & **npm** `10+`
- **Python** `3.10–3.12` (optional, for AI screening and interview engines)
- **Docker Desktop** (optional, for Redis queue mode and MinIO interview video storage)

### 2. Install Dependencies
```bash
git clone https://github.com/mahmoudalsalahy/Talent-Scout.git
cd Talent-Scout
npm install
```

### 3. Configure Environment Templates
Copy the provided templates and fill in your own Supabase, JWT, and LLM API keys:
```bash
cp server/.env.example server/.env
cp client/.env.example client/.env
cp ai_engine/.env.example ai_engine/.env
```
> **Note:** Real `.env` files are strictly gitignored. Never commit credentials.

### 4. Initialize Database Schema & Dev Users
```bash
npm run db:schema --prefix server
```
In development mode, this seeds idempotent test accounts (`DevPass@123`):
- `admin@talentscout.dev` (`admin`)
- `recruiter@talentscout.dev` (`recruiter`)
- `applicant@talentscout.dev` (`applicant`)

### 5. Run Locally
- **Frontend + Backend (`AI_MODE=sync`):**
  ```bash
  npm run dev
  ```
  - Frontend: `http://localhost:5000`
  - Backend API: `http://localhost:3000`
- **With Screening AI Engine:**
  ```bash
  pip install -r ai_engine/requirements.txt
  python ai_engine/worker.py
  ```
- **Full Stack (Docker Redis + MinIO + Worker + Screening AI + Interview AI):**
  Set `AI_MODE=queue` in `server/.env`, then run:
  ```bash
  npm run dev:full
  ```

---

## Testing & CI

Automated checks run via [`.github/workflows/ci.yml`](./.github/workflows/ci.yml) on push and pull requests:
- **Type-check & Build:** `npx tsc --noEmit`, `npm run build` across `@talentscout/shared`, `client`, and `server`
- **Node Unit Tests:** `npm test` in `server/` and `client/` (Vitest)
- **Python Lint & Tests:** `flake8` and `pytest` in `ai_engine/`
