# DOCU-FLOW Compliance Hub — Production Readiness Plan
## Scope, Resources, Timeline & Deployment

**Document Version:** 2.0  
**Audience:** Client Stakeholders, Engineering Leadership, PMO  
**Baseline:** Functional decoupled full-stack application (`backend/` FastAPI + `frontend/` React + SQLite + local Auth/RBAC + Draftable-style `.docx` comparison + real `sample.xlsx` Trigger Grid & Letter Catalog)

---

## 1. Executive Summary & Objectives

The DOCU-FLOW Compliance Hub already delivers the complete functional core:
- Modern Auth screen with registration & Admin authorization (PBKDF2-SHA256 + bearer tokens + granular module permissions)
- Live Executive Dashboard & Repository Directory with global content search
- Exception Trigger Matrix with **3 dedicated tabs**: **Summary Rules & Templates (100)**, **Trigger Grid Matrix (40 rows × 56 cols)**, and **Medicare & Medicaid Letters (167 rows × 13 cols)**, complete with Admin inline CRUD and `.xlsx`/`.csv` upload/export
- **100% local Draftable-style 3-pane Word comparison** (`mammoth`, `htmldiff2`, `diff-match-patch`) with synchronized scrolling, `Alt+↑/↓` navigation, PDF print export, and native Microsoft Word Track Changes (`.docx`) export
- Immutable-style activity logging with CSV/JSON exports

**Production Definition of Done:**
- Enterprise SSO/OIDC (Azure AD / Entra ID or Google Workspace) with MFA
- Managed PostgreSQL (HA) with Alembic migrations and automated backups
- Durable encrypted object storage (GCS / Azure Blob) for uploaded files and exports
- Full OCR + virus scanning pipeline for scanned PDFs/images
- Cryptographically append-only / WORM audit trail (HIPAA-adjacent readiness)
- Full observability (structured logs, OpenTelemetry metrics/traces, SLO alerts)
- CI/CD across Dev / Staging / Prod with blue-green/canary rollouts and tested rollback
- Independent penetration test & WCAG AA accessibility sign-off

---

## 2. Gap Analysis (Current App → Production GA)

| Area | Current State | Production Requirement |
|------|---------------|------------------------|
| Auth / RBAC | Local DB auth (`PBKDF2-SHA256`), Admin approval & per-tab permissions | Enterprise SSO/OIDC (Entra ID / Google Workspace), MFA, JWT refresh, rule-level `IRE User Role` enforcement |
| Database | SQLite (`docuflow.db`, single-node) | Managed PostgreSQL (HA), Alembic migrations, connection pooling, full-text indexes |
| File Storage | In-memory processing + SQLite text | Encrypted object storage (GCS / Azure Blob) with versioning & lifecycle policies |
| File Parsing | `mammoth`, `python-docx`, `PyPDF2`, `openpyxl` (text-extractable files) | Add `pdfplumber`, OCR fallback (Document AI / Azure AI Document Intelligence), malware scan |
| Diff Engine | Fast local `htmldiff2` + `diff-match-patch` | Async job queue for 100+ page docs, UI list virtualization, deterministic regression suite |
| Audit Log | Standard SQLite `audit_logs` table | Append-only WORM storage + SHA-256 hash chain + legal retention policy |
| Secrets | Environment variables | Cloud Secret Manager / Azure Key Vault with rotation |
| Observability | Uvicorn console logs | Structured JSON logs, OpenTelemetry tracing, SLO dashboards, PagerDuty/Teams alerts |
| CI/CD | Manual / local launcher | GitHub Actions / Azure DevOps pipelines, SAST/DAST, staging gates, canary deploy |
| Backup & DR | None automated | Automated daily snapshots + PITR (RPO ≤ 15 min, RTO ≤ 1 hr), quarterly restore drills |
| Multi-Tenancy | Client column scoping | Row-level security (RLS) / strict tenant isolation per client organization |
| Security | Bearer tokens + Admin checks + HTML sanitization | TLS 1.3 everywhere, CSP/HSTS headers, rate limiting, external pen test |

---

## 3. Detailed Workstreams & Epics

### A. Enterprise Authentication & Authorization
- **A1** Integrate OIDC/SAML SSO (Entra ID / Google Workspace) alongside break-glass Admin recovery.
- **A2** Short-lived JWT access tokens + rotated refresh tokens with revocation list.
- **A3** Expand RBAC roles: `Admin`, `IRE User`, `Editor`, `Auditor`, `Viewer`.
- **A4** Enforce rule-level authorization (`Must have IRE User Role`, `Intake and Data Support role`).
- **Acceptance:** Unauthorized users receive `403` on gated APIs and cannot trigger IRE workflows.

### B. Database & Persistence
- **B1** Migrate SQLite schema (`trigger_grid_sheet1`, `letter_catalog_sheet2`, `template_documents`, `version_comparisons`, `user_accounts`, `audit_logs`) to managed PostgreSQL.
- **B2** Set up Alembic migrations automated in CI/CD.
- **B3** Add composite indexes on `(scenario_group, client, lob, delivery_channel)` and PostgreSQL `tsvector` full-text search.
- **Acceptance:** Zero data loss migration from current `docuflow.db`; query p95 < 200 ms.

### C. Object Storage & Document Parsing Pipeline
- **C1** Store uploaded source files (`.docx`, `.pdf`, `.xlsx`) in versioned encrypted GCS / Azure Blob buckets.
- **C2** Add OCR fallback for scanned PDFs and ClamAV / cloud malware scanning on upload.
- **C3** Preserve exact Excel formatting/merges/colors across round-trip imports for `sample.xlsx`-class workbooks.
- **Acceptance:** 99%+ clean text extraction across golden test corpus; malicious uploads quarantined.

### D. Diff Engine & Draftable-Style Workspace Hardening
- **D1** Offload very large diffs (>50 pages) to background worker (Celery / Cloud Tasks / Service Bus).
- **D2** Add React virtualization for 1,000+ tracked changes in the sidebar and panes.
- **D3** Add deterministic snapshot tests for `% Delta` and native Word `<w:ins>/<w:del>` XML validation in Microsoft Word.
- **Acceptance:** 50-page `.docx` comparison completes in < 3 s; Word opens exported Track Changes cleanly with zero repair prompts.

### E. Matrix & Letter Catalog Governance
- **E1** Versioned matrix snapshots with diff view (compare Trigger Grid v1 vs v2) and one-click rollback.
- **E2** Four-eyes approval workflow (Editor proposes change → Admin approves before live activation).
- **E3** Automated validation rules on Excel upload (flag missing required LOB/Status/Channel fields).
- **Acceptance:** No malformed row enters live Trigger Grid; full history of matrix edits retained.

### F. Immutable Audit & Regulatory Compliance
- **F1** Append-only audit table (DB trigger blocking `UPDATE`/`DELETE`) + daily export to WORM bucket.
- **F2** Cryptographic hash chain (`prev_hash` + `row_hash`) for tamper detection.
- **F3** Configurable 7-year HIPAA-aligned retention policy.
- **Acceptance:** Tamper verification script validates chain integrity; app cannot mutate historical logs.

### G. Frontend Hardening & UX
- **G1** React error boundaries, skeleton loaders, toast notifications, and offline/retry banners.
- **G2** Code splitting (`React.lazy`) to cut initial bundle size below 250 kB gzipped.
- **G3** WCAG AA accessibility audit (keyboard traps, ARIA labels, contrast on Light Pink & Dark modes).
- **Acceptance:** Lighthouse Accessibility ≥ 90; zero console errors across all routes.

### H. Observability
- **H1** Structured JSON logs with correlation/request IDs.
- **H2** OpenTelemetry metrics & distributed tracing (FastAPI → Postgres → Storage).
- **H3** Dashboards for error rate, p95 latency, upload volume, active sessions, and alert routing.

### I. Security Hardening
- **I1** Secret Manager / Key Vault for all credentials and signing keys.
- **I2** TLS 1.3, HSTS, strict CSP, CORS allowlist, and rate limiting (`slowapi`).
- **I3** Automated SAST (`bandit`), container scan (`trivy`), dependency scan, and DAST (`OWASP ZAP`).
- **I4** Third-party penetration test and remediation buffer prior to GA.

### J. CI/CD & Environments
- **J1** Separate `Dev`, `Staging`, and `Production` environments via IaC (Terraform / Bicep).
- **J2** Pull request gates: lint, unit tests, frontend build, security scan.
- **J3** Canary / blue-green rollout with automated rollback on SLO breach.

### K. Backup & Disaster Recovery
- **K1** Automated daily DB backups + PITR (RPO ≤ 15 min, RTO ≤ 1 hr).
- **K2** Geo-redundant object storage replication.
- **K3** Documented restore drill performed in Staging before go-live.

### L. Load & Performance
- **L1** Target: 100 concurrent active users, 50 simultaneous uploads/hour.
- **L2** k6 / Locust load tests covering matrix cascade, search, and Draftable diff endpoints.
- **L3** Redis caching for hot read-only matrix metadata and dashboard aggregates.

---

## 4. Team & Resource Requirements

| Role | FTE | Duration | Key Responsibilities |
|------|-----|----------|----------------------|
| Tech Lead / Architect | 1.0 | 12 weeks | Architecture, security design, code reviews |
| Backend Engineer (Python/FastAPI) | 2.0 | 12 weeks | SSO/RBAC, Postgres, parsing, diff scaling, audit |
| Frontend Engineer (React/TS) | 1.5 | 10 weeks | Code splitting, virtualization, WCAG AA, approval UX |
| DevOps / Platform Engineer | 1.0 | 12 weeks | Terraform/Bicep, CI/CD, observability, DR |
| QA Engineer | 1.0 | 10 weeks | Playwright E2E, Excel/DOCX corpus tests, k6 load |
| Security Engineer | 0.5 | 6 weeks | Threat model, SAST/DAST, pen test remediation |
| Product Owner / PM | 1.0 | 12 weeks | Backlog, UAT facilitation, stakeholder sign-off |
| UX/UI Designer | 0.5 | 6 weeks | Accessibility, responsive polish, Light Pink/Dark tokens |
| Healthcare Compliance Advisor (opt.) | 0.25 | 4 weeks | HIPAA/CMS wording & retention sign-off |

### Cloud Resource Sizing (Pilot: < 50 users)

| Resource | GCP | Azure | Est. Monthly |
|----------|-----|-------|--------------|
| App tier | Cloud Run (2 vCPU, 2 GiB, min 1) | App Service P1v3 | $80–140 |
| Database | Cloud SQL Postgres (`db-custom-2-4`, HA) | Flexible Server (`B2ms`, HA) | $120–220 |
| Object storage | GCS Standard 100 GB | Blob Hot 100 GB | $5–15 |
| CDN / WAF | Cloud CDN + Cloud Armor | Front Door + WAF | $30–60 |
| Secrets | Secret Manager | Key Vault | $5–10 |
| Observability | Cloud Logging / Monitoring | Azure Monitor / App Insights | $30–60 |
| **Total Pilot** | | | **~$270–505/mo** |

Growth scale (~500 concurrent users): approximately **3–4×** pilot cost.

---

## 5. Phased Delivery Timeline (12 Weeks)

| Phase | Weeks | Key Deliverables | Exit Gate |
|-------|-------|------------------|-----------|
| **0. Discovery & Sign-Off** | 1 | Target architecture, threat model, UAT script, IaC plan | Client approval |
| **1. SSO/RBAC + Postgres + Storage** | 2–4 | OIDC login, `IRE User` gating, PostgreSQL + Alembic, Blob/GCS | Auth + migration demo |
| **2. Parsing & Diff Hardening** | 4–6 | OCR, virus scan, async large-doc diffs, Word Track Changes QA | Accuracy report |
| **3. Matrix Governance & Immutable Audit** | 6–8 | Versioned matrix snapshots, 4-eyes approval, WORM hash-chain audit | Tamper test pass |
| **4. Observability, Security & CI/CD** | 8–9 | OpenTelemetry dashboards, Key Vault/Secret Mgr, canary pipelines | Security scan clean |
| **5. QA, Load, UAT & Pen Test** | 9–11 | Playwright suite, k6 report, client UAT, external pen test | UAT + pen test sign-off |
| **6. Cutover & Hypercare** | 12 (+2 wk) | Dress rehearsal, production cutover, 2-week hypercare | GA approval |

**Compressed MVP-Production Option:** ~6–8 weeks by deferring async OCR, matrix version rollback UI, and Redis caching to v2.1.

### Week-by-Week Snapshot

| Week | Focus | Milestone |
|------|-------|-----------|
| 1 | Architecture, security scope | Design sign-off |
| 2 | OIDC/SSO integration | SSO login live |
| 3 | Granular RBAC & IRE rule gating | RBAC tests green |
| 4 | Postgres migration + object storage | Data migrated to Staging |
| 5 | OCR + malware scan + Excel round-trip | Parsing accuracy verified |
| 6 | Async large-doc diff + Word XML QA | 50-page diff < 3 s |
| 7 | Matrix snapshots & 4-eyes approval | Approval workflow demo |
| 8 | Append-only audit + hash chain | Tamper test passed |
| 9 | CI/CD + OpenTelemetry + alerts | Canary pipeline live |
| 10 | E2E + k6 load tests | Load report delivered |
| 11 | Client UAT + pen test remediation | Zero high/crit open |
| 12 | Staging rehearsal & prod cutover | Production GA |

---

## 6. Production Deployment Architecture

### GCP Target
`Users → Cloud Armor / Cloud CDN → Firebase Hosting (React) + Cloud Run (FastAPI) → Cloud SQL PostgreSQL (HA) + Cloud Storage (WORM/versioned) + Secret Manager + Cloud Monitoring`

### Azure Target
`Users → Azure Front Door / WAF → Static Web Apps (React) + App Service / Container Apps (FastAPI) → Azure Database for PostgreSQL (HA) + Blob Storage (Immutable) + Key Vault + Azure Monitor`

### Promotion Flow
`PR → Lint/Unit/Build/SAST → Dev → Integration & E2E → Staging (UAT) → Manual Approval → Canary (10%) → Production (100%)`

---

## 7. Testing & Quality Strategy

| Layer | Tooling | Scope |
|-------|---------|-------|
| Unit | `pytest`, `vitest` | Diff engine, Track Changes XML, Excel parser, cascading filters |
| Integration | `pytest` + `httpx` | All FastAPI endpoints, RBAC `401`/`403`, Postgres |
| Contract | Schemathesis | OpenAPI schema validation |
| E2E | Playwright | Auth, Admin approval, Trigger Grid, Letter Catalog, Draftable diff & export |
| Load | k6 / Locust | 100 concurrent users, p95 < 500 ms |
| Security | Bandit, Trivy, OWASP ZAP | SAST, image CVEs, DAST |
| UAT | Client test script | Signed acceptance |

---

## 8. Risk Register

| Risk | Likelihood | Impact | Mitigation |
|------|-----------|--------|------------|
| Scanned PDF / complex `.docx` edge cases | High | Medium | Golden test corpus + OCR fallback + `mammoth` error capture |
| HIPAA / PHI scope expansion | Medium | High | Legal/compliance review before uploading real member PHI; BAAs with cloud vendor |
| Default demo credentials left enabled | High | Critical | Force Secret Manager-generated Admin bootstrap & disable seed passwords in prod |
| Word Track Changes XML incompatibility | Medium | Medium | Automated open/accept/reject validation in Microsoft Word & LibreOffice |
| Cold-start latency | Medium | Low | `min-instances = 1` on production compute |
| Data migration errors | Medium | Medium | Dry-run migration + row-count & checksum validation in Staging |

---

## 9. Cost Estimate Summary

| Scale | GCP Monthly | Azure Monthly |
|-------|-------------|---------------|
| Pilot (< 50 users) | $270–505 | $290–530 |
| Growth (~500 users) | $850–1,600 | $900–1,750 |

*Excludes one-time services, external pen test (~$10k–$25k), and legal/compliance advisory.*

---

## 10. Go-Live Checklist & Cutover Plan

**Pre-Cutover**
- [ ] UAT signed off by client
- [ ] All critical/high pen test findings closed
- [ ] Default demo passwords disabled; SSO/MFA enforced
- [ ] Restore drill executed and documented
- [ ] Monitoring alerts and on-call schedule active

**Cutover Day**
- [ ] Announce maintenance window & freeze changes
- [ ] Snapshot database & migrate schema via Alembic
- [ ] Deploy tagged production images (canary → 100%)
- [ ] Smoke-test login, Trigger Grid filter, Letter Catalog export, Draftable `.docx` compare & export
- [ ] Verify audit log hash chain & alerting

**Rollback Plan**
- Revert traffic to previous Cloud Run revision / App Service deployment slot
- Restore PostgreSQL snapshot if schema migration requires rollback

**Post-Launch Hypercare (2 Weeks)**
- Daily 15-min ops triage; track p95 latency, uptime (`≥ 99.5%`), and upload-to-diff success rate (`≥ 99%`).

---

## 11. Deliverables Summary

| Phase | Tangible Client Deliverables |
|-------|------------------------------|
| 0 | Architecture spec, threat model, UAT plan |
| 1 | SSO/RBAC system, managed Postgres, object storage |
| 2 | OCR/parsing pipeline, hardened Draftable-style diff engine |
| 3 | Matrix versioning & 4-eyes approval, immutable WORM audit trail |
| 4 | CI/CD pipelines, monitoring dashboards, alert rules |
| 5 | QA report, load test report, UAT sign-off, pen test report |
| 6 | Live production system, DR drill log, ops runbooks, hypercare summary |


---

## 11. Production Vault & Retention Hardening (Azure Blob)

- **Azure Blob Immutability Policies:** Enable time-based WORM retention policies on the `docuflow-vault` container aligned with `RetentionPolicy.retain_days`.
- **Soft-Delete & Versioning:** Enable 30-day blob soft-delete and container soft-delete to recover from accidental administrative actions outside the two-person purge flow.
- **Legal Hold via Blob Tags / Native Holds:** Mirror `DocumentVersion.legal_hold=True` onto native Azure Blob legal hold tags so holds remain enforceable even outside the application API.
- **Cross-Region Replication (GRS/RA-GRS):** Upgrade the storage account from `LRS` to `GRS`/`RA-GRS` for disaster recovery.
- **Secrets & Identity:** Store connection strings in Azure Key Vault (or eliminate them completely with Managed Identity + `Storage Blob Data Contributor`).
- **Metadata DB Backup/Restore:** Schedule automated point-in-time backups of PostgreSQL holding `document_versions` hashes and `pending_purges` audit records, and test quarterly restore drills including `verify-integrity` validation.


---

## 12. Client-Level RBAC (Production Roadmap)

- Scope authenticated users to an explicit list of permitted `ClientEntity.id` values (multi-tenant isolation).
- Enforce client scoping server-side inside `/api/dashboard`, `/api/matrix`, `/api/repository`, `/api/compare`, and `/api/lineage` so analysts only see templates and audit logs for authorized clients.
