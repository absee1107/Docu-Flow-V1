# DOCU-FLOW Compliance Hub (Decoupled FastAPI + React)

This workspace now includes a cleanly separated full-stack architecture:

- **`backend/`** — FastAPI (Python), SQLAlchemy, SQLite (`docuflow.db`), Pydantic v2, real `difflib` diff engine, side-by-side line aligner, section/clause parser, pure-Python PDF/Markdown audit report generator, CSV/JSON exports, and full audit logging.
- **`frontend/`** — React 18, Vite, Tailwind CSS (exact purple palette `#FCFAFF`–`#2C1C5F`), Recharts, Lucide Icons, single **Light / Dark (Purple)** toggle, global search, and all 5 modules wired to live FastAPI endpoints.

## Pre-Seeded Data
- **3 Clients**: Johnson & Johnson, Pfizer Inc., Everest Clinical Care
- **18 Exact Exception Trigger Matrix Rules**: Denial, IRE Review (Normal/Urgent & Reopen), Split Decision, Peer to Peer Denial, OON Denial, Admin Denial, Reopen/Reconsideration Denial & Split Decision, VT Acknowledgement, Additional Info, Dismissal, Withdrawal, Reopen/Reconsideration Approval, Peer to Peer Approval, Approval Letters
- **100 Sample Naming Convention Templates**: 10 per category across all 10 operational task types (`FFCT`, `FFTT`, `FFB`, `LBE`, `LCT`, `LTT`, `MPB`, `MPCT`, `MPTT`, `OTH`)
- **4 Baseline Version Comparisons** covering Red (`≥30%`), Amber (`10–30%`), and Blue (`<10%`) deltas

## Running Locally

### 1. Start the FastAPI Backend (`http://127.0.0.1:8000`)
```powershell
cd backend
python -m venv venv
.\venv\Scripts\activate
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```
Open API docs at `http://127.0.0.1:8000/docs`.

### 2. Start the React Frontend (`http://localhost:5173`)
```powershell
cd frontend
npm.cmd install
npm.cmd run dev
```
*(Use `npm.cmd` instead of `npm` on Windows PowerShell if `npm.ps1` is blocked by ExecutionPolicy. Alternatively, run `Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned` once.)*
The Vite dev server automatically proxies `/api` requests to `http://127.0.0.1:8000`.

### 3. Test Live Document Comparison
1. Open the **Wording Analysis & Compare** tab.
2. Click **Upload Changed Document**.
3. Choose `COMMERCIAL_HPH_LBE_DenialLetter_MVP_ADL_Denied_FTP_JJ_v3.docx`, set version to `v4`, and upload `backend/sample_upload_v4.txt`.
4. View the updated bar chart, side-by-side diff, clause change audit summary, generated Markdown report, and exported PDF/CSV/JSON logs.

## Key API Endpoints
| Endpoint | Purpose |
|---|---|
| `GET /api/health` | Backend health check |
| `GET /api/dashboard` | KPIs, scenario breakdown, 10 task counts, client health index |
| `GET /api/matrix` | Dynamic cascading filters returning rules, templates, narrowed dropdowns, and summary |
| `POST /api/matrix/rules` | Create a custom trigger rule |
| `GET /api/matrix/export` | Export filtered rules & templates to CSV |
| `GET /api/repository` | Search templates by name, metadata, or stored text content |
| `GET /api/compare` | List comparisons filtered by client, folder, delta range, and status |
| `GET /api/compare/{id}` | Full side-by-side & unified diff + clause summary |
| `POST /api/compare/upload` | Upload revised file (`.txt`, `.md`, `.csv`, `.json`, `.docx`, `.pdf`) or paste text and run live diff |
| `PATCH /api/compare/{id}/status` | Toggle `Reviewed` / `Pending Review` |
| `GET /api/compare/{id}/report` | Generate Markdown audit report |
| `GET /api/compare/{id}/export-pdf` | Download Audit PDF report |
| `GET /api/audit-logs` | Live traceability log |
| `GET /api/audit-logs/export` | Export audit logs as CSV |
| `GET /api/audit-logs/export-json` | Export audit logs as JSON |
| `GET /api/search?q=...` | Global search across rules, templates, content, and comparisons |

## Theme Tokens (Single Light / Dark Purple Toggle)
The legacy multi-theme picker (`SLATE | EMERALD | OCEAN | MIDNIGHT | AMBER`) has been removed and replaced with a single **Light Mode / Dark (Purple)** toggle using:
- Light scale: `#FCFAFF` (25), `#F9F5FF` (50), `#F4EBFF` (100), `#E9D7FE` (200), `#D6BBFB` (300), `#B692F6` (400)
- Primary / Dark scale: `#9E77ED` (500), `#7F56D9` (600), `#6941C6` (700), `#53389E` (800), `#42307D` (900), `#2C1C5F` (950)
