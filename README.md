# DOCU-FLOW Compliance Hub

![Python](https://img.shields.io/badge/Python-3.11%2B-blue)
![FastAPI](https://img.shields.io/badge/FastAPI-0.115-teal)
![React](https://img.shields.io/badge/React-18-blue)
![Tailwind](https://img.shields.io/badge/Tailwind-3.4-purple)
![Privacy](https://img.shields.io/badge/Word%20Compare-100%25%20Local-brightgreen)

A secure, high-density regulatory compliance audit platform for healthcare denial/approval letters, fax forms, NovoLogix Trigger Grid management, and **100% local Draftable-style Word (`.docx`) redline comparisons**. Built with a strictly decoupled **FastAPI backend** (`backend/`) and **React frontend** (`frontend/`).

---

## Quick Start (Local)

**Windows PowerShell** *(uses `npm.cmd` and `.\venv\Scripts\uvicorn.exe` to avoid PowerShell `.ps1` ExecutionPolicy blocks)*:

```powershell
# Terminal 1 — FastAPI Backend (http://127.0.0.1:8000/docs)
cd backend
.\venv\Scripts\uvicorn.exe main:app --reload --port 8000

# Terminal 2 — React Frontend (http://127.0.0.1:5173)
cd frontend
npm.cmd install   # first time only
npm.cmd run dev
```

Or launch both in one command from the project root:
```powershell
powershell -ExecutionPolicy Bypass -File .\start_app.ps1
```

**Default Demo Admin Credentials** *(change before exposing publicly)*:
- **Admin ID / Email:** `ADMIN-001` (or `clara.admin@docuflow.com`)
- **Password:** `Admin@2026`
- **Additional seeded users:** `jack.ramirez@docuflow.com` / `Editor@2026` (active Editor), `maya.patel@docuflow.com` / `Viewer@2026` (pending Admin approval)

---

## Table of Contents

1. [Key Features](#1-key-features)
2. [System Architecture](#2-system-architecture)
3. [Data Model](#3-data-model)
4. [Core Functional Deep-Dive](#4-core-functional-deep-dive)
5. [Design System & Theme](#5-design-system--theme)
6. [API Reference](#6-api-reference)
7. [Project Structure](#7-project-structure)
8. [Testing & Verification](#8-testing--verification)
9. [Troubleshooting / FAQ](#9-troubleshooting--faq)
10. [Docs & Roadmap](#10-docs--roadmap)

---

## 1. Key Features

- **Modern Auth Gate & Admin Access Control (RBAC)** — Sign In / Register screen as the first page. New registrations enter `pending` status until an Admin approves them, assigns a role (`Admin`, `Editor`, `Viewer`), and toggles exact per-module access permissions.
- **Executive Dashboard** — Live KPIs, Scenario breakdown chart (with crisp dark-purple tooltips), 10 operational task cards, client compliance health index, recent version shifts, and live audit stream.
- **Exception Trigger Matrix (3 Separate Tabs)** —
  1. **Summary Rules & Templates (100)** *(default first tab)* — Cascading multi-filters locking both trigger rules and the Naming Convention dropdown to matching scenarios only (e.g., `Denial` → Denial-only templates).
  2. **Trigger Grid Matrix (40)** — Complete **40 rows × 56 columns** imported from `sample.xlsx` with Scenario Focus, Admin-only inline Edit/Add/Delete, `.xlsx`/`.csv` upload, and exact formatted Excel/CSV export.
  3. **Medicare & Medicaid Letters (167)** — Complete **167 rows × 13 columns** catalog kept strictly separate, with quick LOB pills (`Medicaid 49`, `Medicare 87`, `Medicare-DSNP 56`, `Commercial 31`), Admin CRUD, `.xlsx`/`.csv` upload, and export.
- **Wording Analysis & Compare (Draftable-Style 3-Pane Engine)** —
  - **100% Local Confidential In-Memory Compare** (`mammoth` + `htmldiff2` + `diff-match-patch` + `beautifulsoup4`) — upload two `.docx`/`.txt`/`.md`/`.pdf` files with zero external API calls.
  - **Side-by-Side Split** with proportional **synchronized scrolling** (`requestAnimationFrame` lock) and **Unified Redline** toggle.
  - **Tracked Tokens** mode (jumpable highlights) and **Rich Word Layout** mode (preserves headings, bold/italic, lists, tables).
  - **`↑ Prev` / `↓ Next` stepper** + **`Alt+↑` / `Alt+↓`** keyboard shortcuts + **Right Tracked Changes Sidebar** (`+Additions` / `-Deletions`).
  - **One-click Export PDF** (preserves red/green highlights) and **Export Word (`.docx`) Track Changes** (native `<w:ins>` / `<w:del>` XML).
  - Historical **Modification % Over Time** chart (Red `≥30%`, Amber `10–30%`, Blue `<10%`), side-by-side & unified diff viewer, clause change audit summary, Markdown audit report, and pure-Python PDF report.
- **Repository Directory & Global Search** — Searches across filenames, task categories, scenarios, clients, and raw stored document content.
- **Live Audit Trail** — Every sign-in, registration, permission change, filter query, row edit, upload, diff, status toggle, and export is recorded with CSV & JSON download.
- **3-Way Theme Toggle (`Light` | `Dark` | `System`)** — Soft Light Pink / Blush canvas by default with crisp purple headers and buttons; neutral dark slate canvas in Dark mode with purple headers/buttons; `System` follows OS preference automatically.

---

## 2. System Architecture

```text
┌─────────────────────────────┐      HTTP / JSON + Bearer      ┌─────────────────────────────┐
│     React 18 SPA (Vite)     │  ───────────────────────────▶  │    FastAPI (Uvicorn)        │
│ Tailwind + Recharts + Icons │  ◀───────────────────────────  │  Pydantic + Auth/RBAC       │
└─────────────────────────────┘                                └──────────────┬──────────────┘
                                                                              │
                                      ┌───────────────────────────────────────┼──────────────────────────────┐
                                      ▼                                       ▼                              ▼
                           ┌────────────────────┐                 ┌───────────────────────┐      ┌──────────────────────┐
                           │ SQLAlchemy / SQLite│                 │  Local Diff Engine    │      │   openpyxl Engine    │
                           │ (docuflow.db)      │                 │ mammoth + htmldiff2   │      │ Sheet1 / Sheet2      │
                           │ Postgres-ready     │                 │ + diff-match-patch    │      │ XLSX & CSV I/O       │
                           └────────────────────┘                 └───────────────────────┘      └──────────────────────┘
```

- **Strict separation:** `frontend/` fetches every view from `backend/` via `/api/*` (proxied in dev by `vite.config.js` to `http://127.0.0.1:8000`).
- **Auto-seeding:** On startup, `seed.py` populates 3 clients, 18 summary rules, 100 templates, 4 baseline comparisons, 40 Trigger Grid rows + 167 Letter Catalog rows from `sample.xlsx`, and 3 demo user accounts.

---

## 3. Data Model

| Model / Table | Key Fields | Purpose |
|---------------|------------|---------|
| `ClientEntity` (`clients`) | `name`, `code`, `protocol` | Client registry (`JJ`, `Pfizer`, `Everest`) |
| `TriggerMatrixRule` (`trigger_matrix_rules`) | `rule_name`, `scenario_group`, `status_condition`, `pa_priority`, `trigger_type`, `translation_note`, `role_requirement`, `delivery_channels`, `outputs`, `notes` | 18 summary trigger definitions |
| `TemplateDocument` (`template_documents`) | `file_name`, `lob`, `task_category`, `task_code`, `scenario_group`, `status_tag`, `pa_priority`, `trigger_type`, `delivery_channel`, `client`, `folder_group`, `current_version` | 100 seeded naming-convention templates |
| `DocumentVersion` (`document_versions`) | `document_id`, `version`, `effective_date`, `raw_content`, `uploaded_by` | Stored text versions per template |
| `VersionComparison` (`version_comparisons`) | `document_id`, `old_version`, `new_version`, `delta_percent`, `sections_changed`, `audit_status`, `diff_json` | Saved historical diff snapshots |
| `TriggerGridSheet1Row` (`trigger_grid_sheet1`) | 10 core criteria cols (`A–J`) + `outputs_json` (`K–BD`, 46 cols) | Full NovoLogix Trigger Grid (`sample.xlsx` Sheet1) |
| `LetterCatalogSheet2Row` (`letter_catalog_sheet2`) | 13 metadata cols (`A–M`) incl. `mvp_letter_name`, `lob`, `nlx_letter_name`, `keyword_rule`, `notes` | Medicare/Medicaid/Commercial Letter Catalog (`sample.xlsx` Sheet2) |
| `UserAccount` (`user_accounts`) | `user_code`, `full_name`, `email`, `password_hash`, `role`, `requested_role`, `status`, `permissions_json` | Auth & Admin-authorized RBAC |
| `UserSession` (`user_sessions`) | `token`, `user_id`, `created_at` | Bearer session store |
| `AuditLog` (`audit_logs`) | `timestamp`, `actor`, `role`, `action`, `target`, `status`, `details` | Full traceability log |

---

## 4. Core Functional Deep-Dive

### 4.1 Naming Convention Pattern
```text
{LOB}_{Product}_{TaskCode}_{DocumentOrRule}_{Scenario}_{Channel}_{Client}_v{Version}.{ext}
```
Example: `COMMERCIAL_HPH_LBE_DenialLetter_MVP_ADL_Denied_FTP_JJ_v3.docx`

### 4.2 10 Operational Task Categories (100 Seeded Templates)

| Task Category | Code | Sample Filename |
|---------------|------|-----------------|
| FAX Forms Content Tests | `FFCT` | `MEDICAID_HPH_FFCT_DenialCoverSheet_Denied_FAX_JJ_v1.pdf` |
| Fax Form Trigger Tests | `FFTT` | `COMMERCIAL_HPH_FFTT_DenialAutoFax_Denied_FAX_JJ_v1.pdf` |
| Fax Form Builds | `FFB` | `MEDICAID_HPH_FFB_DenialTranslationFax_Denied_FAX_JJ_v3.pdf` |
| Letter Builds/Edit | `LBE` | `COMMERCIAL_HPH_LBE_DenialLetter_MVP_ADL_Denied_FTP_JJ_v3.docx` |
| Letter Content Tests | `LCT` | `MEDICAID_HPH_LCT_DenialAppealRights_Denied_FTP_JJ_v2.docx` |
| Letter Trigger Tests | `LTT` | `COMMERCIAL_HPH_LTT_DenialFTPTrigger_Denied_FTP_JJ_v1.docx` |
| Med Policy Builds | `MPB` | `COMMERCIAL_HPH_MPB_Tier3Experimental_Denied_FTP_JJ_v2.pdf` |
| Med Policy Content Tests | `MPCT` | `MEDICAID_HPH_MPCT_ArticleIVSecB_Denied_FTP_JJ_v1.pdf` |
| Med Policy Trigger Tests | `MPTT` | `COMMERCIAL_HPH_MPTT_AutoDenyTier3_Denied_FTP_JJ_v1.pdf` |
| Other Items | `OTH` | `COMMERCIAL_HPH_OTH_FTPDeliveryConfig_All_FTP_JJ_v1.json` |

### 4.3 18 Seeded Summary Trigger Rules
Includes `DENIAL LETTERS`, `IRE REVIEW` (Normal/Urgent & Reopen), `SPLIT DECISION LETTERS`, `Peer to Peer DENIAL`, `OON DENIAL`, `ADMIN DENIAL`, `REOPEN / RECONSIDERATION DENIAL`, `REOPEN SPLIT DECISION`, `VT ACKNOWLEDGEMENT`, `ADDITIONAL INFO`, `DISMISSAL`, `WITHDRAWAL`, `REOPEN / RECONSIDERATION APPROVAL`, `Peer to Peer APPROVAL`, and `APPROVAL LETTERS`.

### 4.4 Draftable-Style Local Word Comparison
- Processes `.docx` strictly in RAM via `io.BytesIO` (zero temp files, zero external API calls).
- Sanitizes HTML fragments via `beautifulsoup4` before rendering.
- Supports **Tracked Tokens** (exact `diff-match-patch` spans with `data-change-id`) AND **Rich Word Layout** (`mammoth` + `htmldiff2`).
- Exports **native Word Track Changes (`.docx`)** containing OOXML `<w:ins>` and `<w:del>` elements so reviewers can Accept/Reject changes right inside Microsoft Word.
- Delta color thresholds on the analytics chart: **Red `≥ 30%`**, **Amber `10%–30%`**, **Blue `< 10%`**.

---

## 5. Design System & Theme

- **Light Mode (default):** Soft blush / light pink canvas (`linear-gradient(135deg, #fbf7fa 0%, #f7ecf5 48%, #f1dfed 100%)`), crisp white cards, and purple buttons/headers.
- **Dark Mode:** Sleek neutral dark canvas (`#0B0D14`) and slate cards (`#141824`); **Purple** reserved strictly for headers, table headers, active tabs, focus rings, and primary buttons.
- **System Mode:** Dynamically follows OS `prefers-color-scheme`.

| Token | Hex | Usage |
|-------|-----|-------|
| `brand-500` | `#9E77ED` | Focus rings & subtle highlights |
| `brand-600` | `#7F56D9` | Primary CTA buttons & active tabs |
| `brand-700` | `#6941C6` | Button hover & table/toolbar headers |
| `brand-800` | `#53389E` | Header borders |
| `brand-900` | `#42307D` | Dark header accents |
| `brand-950` | `#2C1C5F` | Dark top navigation bar |

---

## 6. API Reference

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/health` | Health check |
| `POST` | `/api/auth/register` | Submit new user request (`pending` until Admin approves) |
| `POST` | `/api/auth/login` | Authenticate with Email or ID (`ADMIN-001`) + password |
| `POST` | `/api/auth/logout` | Invalidate bearer token |
| `GET` | `/api/auth/session` | Fetch active user & permissions |
| `GET` | `/api/admin/users` | Admin-only user list & permission catalog |
| `PATCH` | `/api/admin/users/{id}/authorize` | Admin-only approve/suspend, role & permission toggles |
| `DELETE` | `/api/admin/users/{id}` | Admin-only delete user |
| `GET` | `/api/dashboard` | Live KPIs, scenario breakdown, 10 task counts, client health |
| `GET` | `/api/matrix` | Cascading filter query (18 rules + 100 templates + narrowed dropdowns) |
| `GET` | `/api/excel/sheet1` | Trigger Grid Matrix (40 rows × 56 cols) + Scenario Focus |
| `POST/PUT/DELETE` | `/api/excel/sheet1` | Admin-only row CRUD |
| `POST` | `/api/excel/sheet1/upload` | Admin-only `.xlsx`/`.csv` upload (`replace`/`append`) |
| `GET` | `/api/excel/sheet1/export?format=xlsx\|csv` | Exact formatted Trigger Grid download |
| `GET` | `/api/excel/sheet2` | Medicare & Medicaid Letter Catalog (167 rows × 13 cols) |
| `POST/PUT/DELETE` | `/api/excel/sheet2` | Admin-only row CRUD |
| `POST` | `/api/excel/sheet2/upload` | Admin-only `.xlsx`/`.csv` upload |
| `GET` | `/api/excel/sheet2/export?format=xlsx\|csv` | Exact formatted Letter Catalog download |
| `POST/GET` | `/api/excel/workbook/upload` / `export` | Combined 2-sheet `.xlsx` import/export |
| `GET/POST/DELETE` | `/api/repository` | Searchable template repository (including stored text content) |
| `GET` | `/api/compare` / `/api/compare/{id}` | Historical comparisons & line/clause diffs |
| `POST` | `/api/compare/upload` | Upload revised template & save version diff |
| `PATCH` | `/api/compare/{id}/status` | Toggle `Reviewed` ↔ `Pending Review` |
| `POST` | `/api/compare/docx` | Draftable-style in-memory 2-file `.docx` comparison |
| `POST` | `/api/compare/docx-from-text` | Draftable token diff from two raw texts |
| `POST` | `/api/compare/export-docx` | Export native Word Track Changes (`.docx`) |
| `GET` | `/api/compare/{id}/report` & `/export-pdf` | Markdown & pure-Python PDF audit reports |
| `GET` | `/api/search?q=...` | Global search across rules, templates, content, comparisons |
| `GET` | `/api/audit-logs`, `/export`, `/export-json` | Audit trail + CSV/JSON exports |
| `POST/GET` | `/api/templates/{id}/documents` | Link a document to a template / list linked documents |
| `DELETE` | `/api/templates/{id}/documents/{doc_id}` | Unlink a document (logged to audit trail) |
| `GET` | `/api/documents` | List/filter all linked documents (`convention_matches`, `client`, `scenario`, `search`) |
| `GET` | `/api/documents/{id}/view` | Full document view, naming convention breakdown, trigger rules & `?format=raw` download |
| `POST` | `/api/conventions/validate` | Real-time filename validation with mismatches & suggestions |
| `GET` | `/api/performance/users`, `/monthly`, `/trend` | Person-wise monthly KPIs, error rate %, on-time %, and 6-month trends |
| `GET/POST/PATCH` | `/api/performance/tickets`, `/errors`, `/errors/{id}/resolve` | Ticket drill-down, error logging, and resolution |
| `POST/GET` | `/api/performance/sync`, `/sync-logs`, `/scheduler/status` | External tracker sync (Mock/Jira/ServiceNow/Azure DevOps) & scheduler status |
| `GET/POST/PATCH/DELETE` | `/api/performance/tracker/*` | **Admin-only** live CRUD & sync backed by `data/tracker.xlsx` (`TicketAnalytics` & `ErrorAnalytics`) |

Full interactive docs: **`http://127.0.0.1:8000/docs`**.

---

## 7. Project Structure

```text
project/
├── backend/
│   ├── main.py                 # FastAPI app & REST endpoints
│   ├── database.py             # SQLAlchemy engine & session
│   ├── models.py               # ORM tables
│   ├── schemas.py              # Pydantic models
│   ├── auth_service.py         # Password hashing, sessions & RBAC
│   ├── excel_service.py        # Sheet1/Sheet2 openpyxl & CSV engine
│   ├── diff_engine.py          # Section parser & side-by-side diff
│   ├── draftable_engine.py     # mammoth + htmldiff2 + Track Changes .docx
│   ├── report_generator.py     # Markdown & pure-Python PDF reports
│   ├── audit_utils.py          # Traceability helper
│   ├── seed.py                 # Auto-seeding on startup
│   ├── sample_upload_v4.txt    # Sample revised Denial letter for testing
│   ├── requirements.txt
│   └── Dockerfile
├── frontend/
│   ├── package.json
│   ├── vite.config.js          # Proxies /api -> 127.0.0.1:8000
│   ├── tailwind.config.js
│   └── src/
│       ├── api/client.js       # API client with Bearer token auth
│       ├── components/
│       │   ├── AuthPage.jsx
│       │   ├── AdminAccessPanel.jsx
│       │   ├── ThemeToggle.jsx
│       │   ├── GlobalSearch.jsx
│       │   ├── ExecutiveDashboard.jsx
│       │   ├── ExceptionTriggerMatrix.jsx
│       │   ├── TriggerGridSheet1Tab.jsx
│       │   ├── LetterCatalogSheet2Tab.jsx
│       │   ├── WordingAnalysisCompare.jsx
│       │   ├── DraftableCompareWorkspace.jsx
│       │   ├── RepositoryDirectory.jsx
│       │   └── AuditLogsTab.jsx
│       ├── App.jsx
│       └── index.css
├── data/
│   ├── sample.xlsx             # Primary source workbook (Trigger Grid + Letter Catalog)
│   ├── djks.xlsx               # Extended reference workbook
│   └── Book2.csv               # Reference CSV dataset
├── docs/
│   ├── DEPLOYMENT_RUNBOOK.md   # GCP & Azure demo deployment runbook
│   ├── PRODUCTION_PLAN.md      # 12-week production readiness plan
│   └── reference/              # Original specs (.docx), design assets & notes
├── legacy_v1/                  # Archived monolithic v1 root app
├── docker-compose.yml
├── .env.example
├── .gitignore
├── README.md
└── start_app.ps1               # Windows one-command launcher
```

---

## 8. Testing & Verification

- **Frontend build:** `npm.cmd --prefix frontend run build` → `vite build` clean bundle.
- **Matrix cascade:** `GET /api/matrix?scenario=Denial` → verifies zero non-Denial templates appear.
- **Excel round-trip:** Verify `40` Trigger Grid rows and `167` Letter Catalog rows (`Medicaid 49`, `Medicare 87`, `DSNP 56`, `Commercial 31`), plus `.xlsx` downloads.
- **RBAC:** Pending user login returns `403`; non-Admin write to Trigger Grid / Letter Catalog returns `403`; non-Admin access to `/api/performance/tracker/*` returns `403`; Admin login (`ADMIN-001` / `Admin@2026`) returns bearer token with all module permissions.
- **Backend Unit & Integration Tests:** `cd backend; .\venv\Scripts\pytest.exe -v` (22 tests covering monthly performance math, error-rate %, on-time SLA %, local Jira REST v3 sandbox integration, APScheduler lifecycle, LocalStorage tier parity, vault integrity/corruption detection, lineage graph resolution, lifecycle tiering + legal hold, and two-person purge approval).
- **Optional Background Tracker Sync Env Vars:** `TRACKER_SYNC_ENABLED=true`, `TRACKER_SYNC_INTERVAL_MINUTES=15`, `TRACKER_SOURCE=mock` (or `jira` / `servicenow` / `azure`), `TRACKER_FILE_PATH=data/tracker.xlsx`.
- **Draftable comparison & Track Changes export:** `POST /api/compare/docx-from-text` + `POST /api/compare/export-docx` returns valid `.docx` ZIP with `<w:ins>`/`<w:del>` runs.

---

### Unified Storage, Versioning & Traceability

All document/template versions are stored through `backend/azure_storage.py` with **full parity** between Local filesystem and Azure Blob Storage (switch via `STORAGE_BACKEND=local|azure` with zero code changes):

| Feature | Local Vault (`STORAGE_BACKEND=local`) | Azure Blob (`STORAGE_BACKEND=azure`) |
|---------|----------------------------------------|---------------------------------------|
| Root / Container | `LOCAL_VAULT_PATH` (default `backend/vault/`) | `AZURE_BLOB_CONTAINER` (default `docuflow-vault`) |
| Object Key | `<tier>/sha256/<h[:2]>/<h[2:4]>/<hash>.<ext>` | `sha256/<h[:2]>/<h[2:4]>/<hash>.<ext>` |
| Tiering | Folder moves (`hot/`, `cool/`, `cold/`, `archive/`) + `metadata.json` | Native `set_standard_blob_tier` |
| Integrity | SHA-256 blob re-hash + immutable `chain_hash(content_hash, previous_hash)` | Identical |
| Lifecycle | Daily APScheduler pass (`Hot → Cool → Archive`, skips `legal_hold=True`) | Identical |
| Purge Safety | Two-person approval (`requested_by_id != approved_by_id`) | Identical |

**New Endpoints:**
- `GET /api/vault/health`, `GET /api/vault/documents/{id}/verify-integrity`, `GET /api/vault/versions/{id}/download`, `GET /api/vault/versions/{id}/metadata`, `POST /api/vault/versions/{id}/tier` *(Admin)*
- `GET /api/lineage/template/{id}`, `GET /api/lineage/document/{id}`, `GET /api/lineage/registry`
- `GET /api/lifecycle/policies`, `PATCH /api/lifecycle/policies/{id}` *(Admin)*, `POST /api/lifecycle/run` *(Admin)*, `GET /api/lifecycle/storage-usage`
- `POST /api/lifecycle/purge/request`, `GET /api/lifecycle/purge/pending` *(Admin)*, `POST /api/lifecycle/purge/{id}/approve` *(Admin, two-person rule)*, `POST /api/lifecycle/purge/{id}/reject` *(Admin)*

---

### Client-Scoped Executive Dashboard (Single / Multiple / All Clients)

- `ClientMultiSelect.jsx` supports **All Clients**, **Single client**, and **Multi-client (2+ checkboxes)** selection with removable chips, count badges, and URL query persistence (`?clients=...`).
- `GET /api/dashboard?clients=Johnson%20%26%20Johnson,Pfizer%20Inc.` returns `selection_mode` (`all` | `single` | `multiple`), `selected_clients`, `available_clients`, **scoped** `kpis` (templates, linked docs, mismatches, compliance rate, high-delta alerts), `client_health_index`, `per_client_breakdown`, and scoped `charts` (`templates_by_lob`, `templates_by_scenario`, `linked_docs_by_channel`, `mismatches_by_type`).
- `PATCH /api/clients/{id}` *(Admin)* and `POST /api/clients` *(Admin)* manage active client entities (`active` boolean supported).
- Clicking any card in the **Client Compliance Health Index** toggles that client in the filter; `multiple` mode adds an aggregate row, sortable comparison table, and grouped charts; `single` mode shows a deep Client Detail Panel (LOB donut, Channel chart, Mismatches by Scenario).

On startup, `seed_retention_policies(db)` seeds default retention rules for all 10 task categories (Letters 365/1825/2555, Fax 180/1095/1825, Med Policies 730/2555/3650, Other 90/365/730) and `backfill_document_version_hashes(db)` performs a one-time SHA-256 + vault backfill for any pre-existing `DocumentVersion` rows.

---

## 9. Troubleshooting / FAQ

| Issue | Resolution |
|-------|------------|
| `npm.ps1 cannot be loaded` (PowerShell) | Use `npm.cmd` instead of `npm`, or set `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` |
| `Activate.ps1 cannot be loaded` | Call `.\venv\Scripts\uvicorn.exe main:app --reload --port 8000` directly |
| `ECONNREFUSED 127.0.0.1:8000` | Start FastAPI backend before opening the frontend |
| Uploaded file shows 0% delta | Ensure files differ and use text-extractable `.docx`/`.pdf`/`.txt`/`.md` |

---

## 10. Docs & Roadmap

- **Demo Cloud Deployment (GCP & Azure):** [docs/DEPLOYMENT_RUNBOOK.md](docs/DEPLOYMENT_RUNBOOK.md)
- **Production Readiness Plan (Resources, Timeline & Cutover):** [docs/PRODUCTION_PLAN.md](docs/PRODUCTION_PLAN.md)
- **Next Steps:** Enterprise SSO/OIDC, managed PostgreSQL, OCR for scanned PDFs, WORM immutable audit storage, and external penetration testing.
