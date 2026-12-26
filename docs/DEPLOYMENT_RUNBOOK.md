# DOCU-FLOW Compliance Hub — Demo Deployment Runbook
## Google Cloud Platform (GCP) & Microsoft Azure

**Document Version:** 2.0  
**Audience:** DevOps Engineers, Solutions Architects, Demo Presenters  
**Scope:** Demo / Client Showcase deployment (non-production hardened)

---

## 1. Overview & Demo Objectives

### 1.1 What the Client Will See
This runbook deploys the **DOCU-FLOW Compliance Hub** for a live client demonstration. The demo showcases:

| Demo Step | Feature | Expected Behavior |
|-----------|---------|-------------------|
| 1 | Auth Gate & Access Control | Opens on Sign In / Register screen; Admin signs in (`ADMIN-001` / `Admin@2026`), approves pending users, and toggles granular per-module permissions |
| 2 | Executive Dashboard | Live counts: templates, trigger rules, pending reviews, high-delta alerts, scenario chart with crisp tooltips, and client health index |
| 3 | Exception Trigger Matrix | 3 separate tabs: **Summary Rules & Templates (100)** (default first tab), **Trigger Grid Matrix (40 rows × 56 cols)**, and **Medicare & Medicaid Letters (167 rows × 13 cols)** |
| 4 | Strict Cascading Filters | Select Scenario = `Denial` → only Denial rules and Denial templates appear in the naming convention dropdown; add Client/Channel to narrow further |
| 5 | Admin Excel Upload & Export | Admin edits rows inline, uploads `.xlsx`/`.csv` (Replace or Append), and downloads exact formatted `.xlsx`, `.csv`, or combined 2-sheet workbook |
| 6 | Wording Analysis & Compare (Draftable-Style) | Upload two local `.docx`/`.txt`/`.md`/`.pdf` files → 3-pane side-by-side synchronized scroll, Unified Redline, Rich Word Layout (`mammoth` + `htmldiff2`), `↑ Prev`/`↓ Next` (`Alt+↑/↓`), right sidebar, **Export PDF**, and **Export Word (.docx) Track Changes** |
| 7 | Version History & Audit Logs | Recharts bar chart (Red `≥30%`, Amber `10–30%`, Blue `<10%`), clause change table, Markdown report, CSV/JSON audit log exports |
| 8 | Repository Directory & Global Search | Search across filenames, metadata, task categories, and stored document content |

### 1.2 Supported Deployment Targets

| Cloud | Backend (FastAPI) | Frontend (React) | Database |
|-------|-------------------|------------------|----------|
| **GCP** | Cloud Run (container) | Firebase Hosting or Cloud Storage static site | SQLite (ephemeral) or Cloud SQL PostgreSQL |
| **Azure** | Azure App Service (Web App for Containers) | Azure Static Web Apps or Blob Storage `$web` | SQLite (ephemeral) or Azure Database for PostgreSQL |

### 1.3 Demo Environment Assumptions
- Sample data auto-seeds on first startup:
  - 3 clients (`Johnson & Johnson`, `Pfizer Inc.`, `Everest Clinical Care`)
  - 18 summary trigger rules + 100 naming-convention templates (10 per task category)
  - `sample.xlsx` imported into dedicated tables: **40 Trigger Grid rows** + **167 Medicare/Medicaid/Commercial Letter rows**
  - 4 baseline version comparisons (`MVP ADL v2 → v3`, `Provider Faxback`, `Split Decision`, `Approval With Mod`)
  - Default users: `ADMIN-001` (`Admin@2026`, active Admin), `jack.ramirez@docuflow.com` (`Editor@2026`, active Editor), `maya.patel@docuflow.com` (`Viewer@2026`, pending approval)
- Password hashing uses PBKDF2-SHA256 with per-user salts; sessions use server-side bearer tokens stored in `user_sessions`.
- SQLite (`docuflow.db`) is used for demo simplicity; **data resets on container restart** unless Cloud SQL / Azure Database for PostgreSQL is attached.

---

## 2. Prerequisites (Both Clouds)

### 2.1 Required Tools

| Tool | Version | Purpose |
|------|---------|---------|
| `gcloud` CLI | Latest | GCP deployment |
| `az` CLI | Latest | Azure deployment |
| Docker | 24+ | Container builds |
| Node.js | 18+ | Frontend Vite build |
| Python | 3.11+ | Backend runtime & testing |
| Git | 2.40+ | Source control |

### 2.2 Repository Layout

```text
docuflow-compliance-hub/
├── backend/
│   ├── main.py                # FastAPI app + all REST endpoints
│   ├── database.py            # SQLAlchemy engine & session
│   ├── models.py              # ORM entities (Matrix, Sheet1, Sheet2, Docs, Diffs, Users, Sessions, Audit)
│   ├── schemas.py             # Pydantic response/request models
│   ├── auth_service.py        # PBKDF2-SHA256 hashing, bearer tokens, RBAC helpers
│   ├── excel_service.py       # openpyxl & CSV import/export for Trigger Grid & Letter Catalog
│   ├── diff_engine.py         # difflib section parser + side-by-side line aligner
│   ├── draftable_engine.py    # mammoth + htmldiff2 + diff-match-patch + native Track Changes .docx export
│   ├── report_generator.py    # Markdown & pure-Python PDF audit report builder
│   ├── audit_utils.py         # Audit logging helper
│   ├── seed.py                # Auto-seeds rules, templates, sample.xlsx, comparisons, and users
│   ├── requirements.txt
│   └── Dockerfile
├── frontend/
│   ├── package.json
│   ├── vite.config.js
│   ├── tailwind.config.js
│   ├── Dockerfile
│   └── src/
│       ├── api/client.js
│       ├── components/
│       └── App.jsx
├── sample.xlsx                # Real source workbook (40 + 167 rows)
├── start_app.ps1              # Windows local launcher
├── README.md
└── docs/
    ├── DEPLOYMENT_RUNBOOK.md
    └── PRODUCTION_PLAN.md
```

### 2.3 Environment Variables

| Variable | Example | Used By | Notes |
|----------|---------|---------|-------|
| `DATABASE_URL` | `sqlite:///./docuflow.db` | Backend | Optional PostgreSQL DSN for persistence |
| `PORT` | `8080` | Backend | Container listen port |
| `ALLOWED_ORIGINS` | `https://docuflow-demo.web.app` | Backend | Restrict CORS origins for hosted demo |
| `VITE_API_BASE` | `https://docuflow-api-xxxx.run.app/api` | Frontend build | Injected at Vite build time (`frontend/.env.production`) |

### 2.4 Pre-Deployment Local Smoke Test

**Windows PowerShell** (uses `npm.cmd` and `.\venv\Scripts\uvicorn.exe` to avoid `.ps1` ExecutionPolicy blocks):

```powershell
# Backend (Terminal 1)
cd backend
.\venv\Scripts\uvicorn.exe main:app --reload --port 8000
# Verify: http://127.0.0.1:8000/docs

# Frontend (Terminal 2)
cd frontend
npm.cmd install
npm.cmd run dev
# Verify: http://127.0.0.1:5173
```

**macOS / Linux:**

```bash
cd backend
python3 -m venv venv && source venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload --port 8000

cd frontend
npm install && npm run dev
```

---

## 3. Option A — Google Cloud Platform (Step-by-Step)

### 3.1 Project Setup

```bash
gcloud auth login
gcloud config set project YOUR_GCP_PROJECT_ID

gcloud services enable \
  run.googleapis.com \
  artifactregistry.googleapis.com \
  cloudbuild.googleapis.com \
  storage.googleapis.com

export REGION=us-central1
```

### 3.2 Backend Dockerfile Check

Ensure `backend/Dockerfile` includes `sample.xlsx` (or copy it into `backend/` before building) and listens on `$PORT`:

```dockerfile
FROM python:3.11-slim

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

ENV PORT=8080
EXPOSE 8080

CMD ["sh", "-c", "uvicorn main:app --host 0.0.0.0 --port ${PORT}"]
```

### 3.3 Build & Push Backend Image

```bash
gcloud artifacts repositories create docuflow-repo \
  --repository-format=docker \
  --location=$REGION

gcloud auth configure-docker ${REGION}-docker.pkg.dev

cp sample.xlsx backend/sample.xlsx
cd backend
export IMAGE=${REGION}-docker.pkg.dev/YOUR_GCP_PROJECT_ID/docuflow-repo/docuflow-backend:v2
docker build -t $IMAGE .
docker push $IMAGE
```

### 3.4 Deploy Backend to Cloud Run

```bash
gcloud run deploy docuflow-backend \
  --image=$IMAGE \
  --region=$REGION \
  --platform=managed \
  --allow-unauthenticated \
  --port=8080 \
  --memory=1Gi \
  --cpu=1 \
  --min-instances=0 \
  --max-instances=5

export BACKEND_URL=$(gcloud run services describe docuflow-backend \
  --region=$REGION --format='value(status.url)')
echo "Backend URL: $BACKEND_URL"
```

**Verification:**

```bash
curl -s ${BACKEND_URL}/api/health
curl -s "${BACKEND_URL}/api/matrix?scenario=Denial" | head -c 400
```

> **Demo Caveat:** Cloud Run uses an ephemeral container filesystem. SQLite (`docuflow.db`) reseeds on cold start. Attach Cloud SQL PostgreSQL (§3.7) if you need edits/uploads to survive restarts.

### 3.5 Build Frontend

```bash
cd ../frontend
echo "VITE_API_BASE=${BACKEND_URL}/api" > .env.production
npm install
npm run build
# Output: frontend/dist/
```

### 3.6 Deploy Frontend (Firebase Hosting)

```bash
npm install -g firebase-tools
firebase login
firebase init hosting
# - Public directory: dist
# - Configure as single-page app (rewrite all urls to /index.html): Yes
# - Overwrite index.html: No

firebase deploy --only hosting
export FRONTEND_URL=https://YOUR_PROJECT.web.app
```

**Alternative — Cloud Storage Static Website:**

```bash
gsutil mb -l $REGION gs://docuflow-demo-frontend
gsutil -m cp -r dist/* gs://docuflow-demo-frontend/
gsutil web set -m index.html -e index.html gs://docuflow-demo-frontend
gsutil iam ch allUsers:objectViewer gs://docuflow-demo-frontend
```

### 3.7 (Optional) Persistent Database — Cloud SQL PostgreSQL

```bash
gcloud sql instances create docuflow-pg \
  --database-version=POSTGRES_15 \
  --tier=db-f1-micro \
  --region=$REGION

gcloud sql databases create docuflow --instance=docuflow-pg
gcloud sql users set-password postgres \
  --instance=docuflow-pg --password=YOUR_DB_PASSWORD

gcloud run services update docuflow-backend \
  --region=$REGION \
  --add-cloudsql-instances=YOUR_GCP_PROJECT_ID:${REGION}:docuflow-pg \
  --set-env-vars="DATABASE_URL=postgresql+psycopg2://postgres:YOUR_DB_PASSWORD@/docuflow?host=/cloudsql/YOUR_GCP_PROJECT_ID:${REGION}:docuflow-pg"
```

### 3.8 Restrict CORS for Demo

Update `allow_origins` in `backend/main.py` (or read `ALLOWED_ORIGINS` env var) to match `$FRONTEND_URL` before locking down the demo.

### 3.9 GCP Cleanup

```bash
gcloud run services delete docuflow-backend --region=$REGION
gcloud artifacts repositories delete docuflow-repo --location=$REGION
gcloud sql instances delete docuflow-pg
gsutil rm -r gs://docuflow-demo-frontend
firebase hosting:disable
```

---

## 4. Option B — Microsoft Azure (Step-by-Step)

### 4.1 Resource Group & Container Registry

```bash
az login
az account set --subscription "YOUR_SUBSCRIPTION_ID"

export RG=docuflow-demo-rg
export LOCATION=eastus
export ACR=docuflowacr$RANDOM

az group create --name $RG --location $LOCATION
az acr create --resource-group $RG --name $ACR --sku Basic --admin-enabled true
az acr login --name $ACR
```

### 4.2 Build & Push Backend Image

```bash
cp sample.xlsx backend/sample.xlsx
cd backend
export IMAGE=${ACR}.azurecr.io/docuflow-backend:v2
docker build -t $IMAGE .
docker push $IMAGE

export ACR_USER=$(az acr credential show -n $ACR --query username -o tsv)
export ACR_PASS=$(az acr credential show -n $ACR --query "passwords[0].value" -o tsv)
```

### 4.3 Deploy Backend to Azure App Service

```bash
export PLAN=docuflow-plan
export APP=docuflow-backend-$RANDOM

az appservice plan create --name $PLAN --resource-group $RG --is-linux --sku B1

az webapp create \
  --resource-group $RG \
  --plan $PLAN \
  --name $APP \
  --deployment-container-image-name $IMAGE

az webapp config container set \
  --name $APP --resource-group $RG \
  --docker-custom-image-name $IMAGE \
  --docker-registry-server-url https://${ACR}.azurecr.io \
  --docker-registry-server-user $ACR_USER \
  --docker-registry-server-password $ACR_PASS

az webapp config appsettings set \
  --name $APP --resource-group $RG \
  --settings WEBSITES_PORT=8080 PORT=8080 ALLOWED_ORIGINS="*"

export BACKEND_URL=https://${APP}.azurewebsites.net
echo "Backend URL: $BACKEND_URL"
```

**Verification:**

```bash
az webapp log tail --name $APP --resource-group $RG
curl -s ${BACKEND_URL}/api/health
```

### 4.4 Build & Deploy Frontend

```bash
cd ../frontend
echo "VITE_API_BASE=${BACKEND_URL}/api" > .env.production
npm install
npm run build

export STORAGE=docuflowfrontend$RANDOM
az storage account create \
  --name $STORAGE --resource-group $RG \
  --location $LOCATION --sku Standard_LRS

az storage blob service-properties update \
  --account-name $STORAGE \
  --static-website --index-document index.html --404-document index.html

az storage blob upload-batch \
  --account-name $STORAGE \
  --source dist \
  --destination '$web' \
  --auth-mode login

export FRONTEND_URL=$(az storage account show \
  --name $STORAGE --resource-group $RG \
  --query "primaryEndpoints.web" -o tsv)
echo "Frontend URL: $FRONTEND_URL"
```

### 4.5 (Optional) Persistent Database — Azure Database for PostgreSQL

```bash
export PG=docuflow-pg-$RANDOM
az postgres flexible-server create \
  --resource-group $RG --name $PG --location $LOCATION \
  --admin-user docuflowadmin --admin-password "YOUR_STRONG_PASSWORD" \
  --sku-name Standard_B1ms --tier Burstable --storage-size 32 --version 15

az postgres flexible-server db create \
  --resource-group $RG --server-name $PG --database-name docuflow
```

### 4.6 Azure Cleanup

```bash
az group delete --name $RG --yes --no-wait
```

---

## 5. Comparison: GCP vs Azure for Demo

| Dimension | GCP (Cloud Run + Firebase) | Azure (App Service + Blob `$web`) |
|-----------|----------------------------|-----------------------------------|
| Backend deploy time | ~2 min | ~4 min |
| Cold start | 1–3 s (scale-to-zero) | ~5–10 s (B1 always-on) |
| Static hosting | Firebase Hosting (global CDN) | Blob `$web` (Front Door optional) |
| Est. demo cost (1 week) | ~$2–5 | ~$10–15 |
| Managed Postgres add-on | Cloud SQL (`db-f1-micro`) | Flexible Server (`Standard_B1ms`) |
| SPA refresh 404 fix | Built-in Firebase rewrite | Set `404-document = index.html` |
| Auth upgrade path | Google Identity / IAP | Microsoft Entra ID |

---

## 6. Live Demo Script (In Order)

1. **Auth Screen** — show the Welcome & Registration page. Click **Sign In** with `ADMIN-001` / `Admin@2026`.
2. **Access Control (Admin)** — show active Admin/Editor and pending user (`maya.patel@docuflow.com`). Toggle module permissions or approve Maya.
3. **Executive Dashboard** — show live KPIs, Scenario chart (hover for tooltip), 10 task category cards, and Client Compliance Health index.
4. **Exception Trigger Matrix**:
   - Default first tab: **Summary Rules & Templates (100)** → set Scenario = `Denial` → confirm **only Denial templates** appear in the dropdown → add Client = `Johnson & Johnson` → click **Reset Filters**.
   - Second tab: **Trigger Grid Matrix (40)** → show full 56-column NovoLogix matrix → set **Scenario Focus** = `Denial` (shows only 5 Denial output groups) → click **Edit** (Admin) or **Excel (.xlsx) / CSV** download.
   - Third tab: **Medicare & Medicaid Letters (167)** → click **Medicaid (49)** / **Medicare (87)** / **Medicare-DSNP (56)** quick-pills → export `.xlsx` or `.csv` or **Full Workbook**.
5. **Wording Analysis & Compare**:
   - Show **Draftable-Style 3-Pane Workspace** — upload two `.docx` files → demonstrate **Side-by-Side synchronized scroll**, **Unified Redline**, **Rich Word Layout**, **`↑ Prev`/`↓ Next`** (`Alt+↑/↓`), **Export PDF**, and **Export Word (.docx) Track Changes**.
   - Scroll down to **Modification % Over Time** chart, click bars to switch diffs, toggle `Reviewed` / `Pending Review`, generate Markdown report, and export Audit Logs CSV/JSON.
6. **Repository Directory & Linked Documents** — click any template hyperlink to open the Linked Documents slide-over, link/validate a document filename in real time, open the **Document Viewer** (9-segment naming convention breakdown + trigger rules + version switcher), and explore the dedicated **Linked Documents** tab (Conforming vs Mismatched filters).
7. **Global Search** — search `AdminDenied` from the top bar.
8. **Theme Toggle** — toggle **Light** (soft blush pink canvas + purple headers/buttons), **Dark** (neutral dark + purple headers/buttons), and **System**.

---

## 7. Troubleshooting Matrix

| Symptom | Likely Cause | Fix |
|---------|--------------|-----|
| CORS blocked in browser | Origin mismatch | Ensure backend allows exact frontend URL |
| `ECONNREFUSED 127.0.0.1:8000` locally | Backend not running | Start `backend\venv\Scripts\uvicorn.exe main:app --reload --port 8000` |
| PowerShell blocks `npm` or `Activate.ps1` | Windows ExecutionPolicy | Use `npm.cmd` and `.\venv\Scripts\uvicorn.exe` (no activation needed) |
| 502 / cold-start timeout | Container waking up | Retry once or set `--min-instances=1` |
| Data resets on restart | Ephemeral SQLite | Attach Cloud SQL / Azure Database for PostgreSQL |
| SPA refresh 404 | Missing rewrite rule | Configure `index.html` fallback on static host |
| Large `.docx` upload error | Proxy body-size limit | Increase body limit to 25 MB on reverse proxy |

---

## 8. Post-Demo Teardown Checklist

- [ ] Delete Cloud Run service / Azure App Service
- [ ] Delete Artifact Registry / ACR repository
- [ ] Delete managed PostgreSQL instance (if provisioned)
- [ ] Delete Firebase Hosting / Storage bucket
- [ ] Change default `Admin@2026` password if environment stays online
- [ ] Remove local `frontend/.env.production` before committing


---

## Unified Vault Storage Setup (Local Demo & Azure Blob)

### Local Demo (Zero Cloud Dependencies — Default)
```bash
export STORAGE_BACKEND=local
export LOCAL_VAULT_PATH=./vault
export AZURE_ARCHIVE_TIER=Hot
```

### Azure Blob Storage (Full Parity)
```bash
# 1. Create storage account and private container
az storage account create \
  --name docuflowvaultacct \
  --resource-group docuflow-rg \
  --location eastus \
  --sku Standard_LRS

az storage container create \
  --name docuflow-vault \
  --account-name docuflowvaultacct

# 2. Option A: Connection string
export STORAGE_BACKEND=azure
export AZURE_STORAGE_CONNECTION_STRING="$(az storage account show-connection-string -g docuflow-rg -n docuflowvaultacct --query connectionString -o tsv)"
export AZURE_BLOB_CONTAINER=docuflow-vault
export AZURE_ARCHIVE_TIER=Hot

# 2. Option B: Managed Identity (recommended for production)
az role assignment create \
  --assignee <MANAGED_IDENTITY_PRINCIPAL_ID> \
  --role "Storage Blob Data Contributor" \
  --scope "$(az storage account show -g docuflow-rg -n docuflowvaultacct --query id -o tsv)"
export AZURE_STORAGE_ACCOUNT_URL="https://docuflowvaultacct.blob.core.windows.net"
```

### Verify Storage Health
```bash
curl -s http://127.0.0.1:8000/api/vault/health
```


### Client-Scoped Dashboard Demo Steps
1. Open Executive Dashboard (**All Clients**) — verify aggregate KPIs and full Client Compliance Health Index.
2. Open the multi-select picker and choose **Johnson & Johnson** — verify KPIs, subtitle, scope pill, and deep Client Detail Panel (LOB donut, channel bar chart, mismatches) scope to J&J.
3. Add **Pfizer Inc.** — verify **multiple** mode activates with the Aggregate row, sortable Per-Client Comparison Breakdown table, and grouped comparison charts.
4. Click **All Clients** (or remove chips) to restore the global view.
