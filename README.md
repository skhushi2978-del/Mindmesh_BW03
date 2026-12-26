# AI Crisis Intelligence & Master Strategy

A clean sky-blue crisis management command dashboard that helps authorities monitor Mumbai disasters (floods, fires, landslides, earthquakes), prioritize high-risk zones, generate AI-assisted response plans with an **authority approval gate**, manage relief resources with low-stock warnings, and export executive PDF crisis reports.

> **Disclaimer:** Initial Mumbai incidents and inventory quantities are labeled **`DEMO / SIMULATED`** for academic and demonstration purposes.

---

## Team

**Mindmesh — Team ID BW03, BrainWave Hackathon 2026**

- **Khushi Singh — Team Lead:** problem framing, application build, deployment
- **Shreya Singh — Team Member:** scenario research, testing and submission support
- Validated the allocation output and ran the final testing pass before submission.


---

## Tech Stack
- **Frontend:** HTML5, CSS3, Vanilla JavaScript
- **Maps:** Leaflet.js with crisp OpenStreetMap **Street** view + Esri **Satellite** toggle, icon pins, floating labels, dual-ring risk zones, Mumbai relief depots & animated nearest-depot dispatch routes
- **Charts:** Chart.js
- **Backend:** Python + Flask (REST APIs)
- **Database:** MySQL (`schema.sql`) — with an automatic local SQLite dev fallback (`crisis_demo.db`) when MySQL is not running locally
- **AI:** Google Gemini API (`GEMINI_API_KEY` stored in `.env`, called strictly from the backend) with automatic **Rule-Based Fallback**
- **PDF Reports:** ReportLab

---

## Folder Structure
```text
ai-crisis-intelligence/
├── app.py                     # Flask entry point
├── config.py                  # Loads .env settings
├── db.py                      # MySQL connector (+ optional SQLite dev fallback)
├── schema.sql                 # MySQL tables & Mumbai Demo/Simulated seed data
├── requirements.txt           # Python dependencies
├── .env.example               # Environment variable template
├── .gitignore                 # Ignores .env, local DB & caches
├── start.bat                  # One-click Windows launcher
├── test_app.py                # Automated smoke tests (10 checks)
├── services/
│   ├── ai_service.py          # Gemini API + rule-based fallback engine
│   ├── priority_service.py    # 0–100 priority scoring & risk detection
│   └── report_service.py      # ReportLab PDF generator
├── routes/
│   ├── incidents.py           # /api/dashboard, /api/incidents, /api/priorities, /api/timeline
│   ├── resources.py           # /api/resources & manual allocation
│   ├── actions.py             # /api/actions/<id>/approve & /reject (approval gate)
│   └── reports.py             # /api/reports/preview & /api/reports/crisis-pdf
├── static/
│   ├── css/styles.css         # Sky-blue command-center theme & rich map styles
│   └── js/                    # mockData.js, api.js, map.js, charts.js, views.js, app.js
└── templates/
    └── index.html
```

---

## Quick Setup (Windows / Linux / Mac)

### 1. Install Python dependencies
```bash
cd ai-crisis-intelligence
pip install -r requirements.txt
```

### 2. Configure environment variables
Copy `.env.example` to `.env`:
```bash
copy .env.example .env
```
- **For Gemini AI:** set `GEMINI_API_KEY=your_real_key` in `.env` (leave blank to use the built-in Rule-Based Fallback engine).
- **For MySQL:** set `MYSQL_HOST`, `MYSQL_USER`, `MYSQL_PASSWORD`, and `MYSQL_DATABASE`.

### 3. Import MySQL Schema (when using MySQL)
```bash
mysql -u root -p < schema.sql
```
*(If MySQL is not installed yet, keep `ALLOW_SQLITE_FALLBACK=true` in `.env` — the app automatically creates and seeds `crisis_demo.db` so you can run and demo immediately!)*

### 4. Run the application
```bash
python app.py
```
Open **http://127.0.0.1:5000** in your browser.

---

## Priority Scoring Formula (0–100)
Easy to explain during viva/presentations:
- **Severity Weight (max 45 pts):** `High = 45`, `Medium = 25`, `Low = 10`
- **People Affected (max 35 pts):** `min(35, round((people_affected / 1000) * 35))`
- **Resource Shortage (max 20 pts):** `round((low_stock_items / total_items) * 20)`

---

## Key REST API Endpoints
| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/health` | DB mode (`mysql` / `sqlite`) & AI mode (`gemini` / `fallback`) |
| `GET` | `/api/dashboard` | Summary KPI metrics |
| `GET` | `/api/incidents` | List incidents (supports `?severity=High`) |
| `POST` | `/api/incidents` | Validate & add a new incident |
| `POST` | `/api/incidents/<id>/analyze` | Run Gemini AI (or fallback) analysis & action plan |
| `POST` | `/api/actions/<id>/approve` | Authority approval gate — deducts stock & logs allocation |
| `POST` | `/api/actions/<id>/reject` | Reject suggested action step |
| `GET/POST/PUT` | `/api/resources` | Manage food, water, medicines, teams & vehicles |
| `POST` | `/api/resources/allocate` | Manual officer resource dispatch |
| `GET` | `/api/priorities` | Ranked areas with priority score breakdown |
| `GET` | `/api/timeline` | Chronological activity feed |
| `GET` | `/api/reports/crisis-pdf` | Download executive PDF crisis report |

---

## Live Deployment (Vercel)

The app runs as a single Python serverless function on Vercel.

| Item | Value |
| :--- | :--- |
| Repository | https://github.com/skhushi2978-del/Mindmesh_BW03 |
| Serverless entry point | `api/index.py` (imports the Flask app and exposes it as the handler) |
| Vercel config | `vercel.json` (routes every request to `api/index.py`) |

**How storage works in production:** Vercel's filesystem is read-only except `/tmp`, so on a cold start `api/index.py` points the app at `/tmp/crisis_demo.db` and seeds a fresh copy of the demo dataset there (or copies the bundled `crisis_demo.db` when one is included). Approve / allocate writes work normally, but every serverless instance keeps its own copy, so a change may not be visible on every instance and resets when the instance recycles. For a permanent database, set the `MYSQL_*` variables plus `DB_BACKEND=mysql` in the Vercel project settings.

**Deploy your own copy:**
1. Import the repo at vercel.com → **Add New → Project**.
2. Framework preset: **Other**. No build command or output directory needed.
3. Deploy. Optionally add `GEMINI_API_KEY` as an environment variable to switch the AI mode from the rule-based fallback to Gemini.

**Local run is unchanged:** `pip install -r requirements.txt` then `python app.py` (see Quick Setup above). The serverless entry point is only used by Vercel.
