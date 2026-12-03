# StudyBuddy AI – Intelligent Study & Exam Preparation Platform

StudyBuddy AI helps students prepare for exams using active recall, source-grounded practice questions, flashcards, short-answer AI marking, calculation drills, mistake tracking, and timed exam simulations.

## Tech Stack
- **Frontend:** React.js (Vite), Tailwind CSS, React Router, Lucide Icons
- **Backend:** Python Flask, SQLite, PyMuPDF (`fitz`), `python-docx`
- **AI Integration:** Groq API (`groq` Python SDK)

## Setup Instructions

### 1. Backend Setup
```bash
cd backend
python -m venv .venv
# Windows:
.venv\Scripts\activate
# macOS/Linux:
# source .venv/bin/activate

pip install -r requirements.txt
```

Create `backend/.env` from `backend/.env.example` and add your Groq API key:
```env
GROQ_API_KEY=your_actual_groq_api_key
GROQ_MODEL=openai/gpt-oss-120b
```

Start the Flask API server:
```bash
python app.py
```
The backend runs on `http://127.0.0.1:5000`.

### 2. Frontend Setup
```bash
cd frontend
npm install
npm run dev
```
The frontend runs on `http://localhost:5173` and proxies `/api` requests to the Flask backend.

## Running Tests
```bash
backend\.venv\Scripts\pytest backend\tests -v
```

## Deploying to Render (Recommended)
Render runs a full Python + React service without Vercel's 4.5 MB upload limit, and includes [render.yaml](render.yaml).

1. Push this repository to GitHub (`.env`, `*.db`, `.venv/`, and `node_modules/` are ignored by `.gitignore`).
2. In [Render](https://dashboard.render.com/), click **New + → Blueprint** (or **New + → Web Service**).
3. If deploying via Blueprint, Render reads `render.yaml` automatically. If creating a Web Service manually, use:
   - **Runtime:** Python 3
   - **Build Command:** `pip install -r requirements.txt && npm --prefix frontend install && npm --prefix frontend run build`
   - **Start Command:** `gunicorn --chdir backend app:application --bind 0.0.0.0:$PORT --workers 2 --timeout 120`
4. Under **Environment**, set:
   - `GROQ_API_KEY` = your Groq API key
   - `GROQ_MODEL` = `openai/gpt-oss-120b`
   - `SECRET_KEY` = random secret string
5. *(Optional for permanent storage)* Attach a Render Persistent Disk (e.g. mount path `/var/data`) and set `RENDER_DISK_PATH=/var/data` so SQLite and uploaded PDFs persist across redeploys.

## Deploying to Vercel
This repository includes [vercel.json](vercel.json), [api/index.py](api/index.py), and root [requirements.txt](requirements.txt) for one-click deployment on Vercel.

1. Push this repository to GitHub (`.env` and `*.db` are already ignored by `.gitignore`).
2. Import the repository in [Vercel](https://vercel.com/new).
3. In **Project Settings → Environment Variables**, add:
   - `GROQ_API_KEY` = your Groq API key
   - `GROQ_MODEL` = `openai/gpt-oss-120b`
   - `SECRET_KEY` = a random hex string (`python -c "import secrets; print(secrets.token_hex(32))"`)
4. Deploy! Vercel builds `frontend/dist` and serves `/api/*` via the Python serverless function in `api/index.py`.

> **Note on Vercel storage & upload limits:** Vercel serverless functions have a 4.5 MB request payload limit and use ephemeral `/tmp` storage for SQLite (`studybuddy.db`), which resets across cold starts. For larger notes on Vercel, use the **Paste Text** tab in **My Notes**.
