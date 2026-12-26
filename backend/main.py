import csv
import io
import json
from contextlib import asynccontextmanager
from datetime import date
from typing import List, Optional

from fastapi import FastAPI, Depends, UploadFile, File, Form, HTTPException, Query, Response, Header
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse, JSONResponse
from sqlalchemy import func, text
from sqlalchemy.orm import Session

from database import Base, engine, get_db, SessionLocal
import models
import schemas
from seed import seed_database
from seed_tracker_file import seed_tracker_file
from seed_retention import seed_retention_policies, backfill_document_version_hashes
from azure_storage import get_storage, sha256_bytes, chain_hash as compute_chain_hash, _mime_for_ext
from scheduler import start_scheduler, stop_scheduler
from routers import linked_documents, performance, tracker, vault, lineage, lifecycle
from convention_validator import build_convention_string
from diff_engine import compute_document_diff, extract_text_from_upload
from report_generator import generate_audit_markdown, generate_audit_pdf
from audit_utils import log_audit
from auth_service import (
    ALL_PERMISSIONS,
    ALL_PERMISSION_KEYS,
    DEFAULT_PERMISSIONS_BY_ROLE,
    hash_password,
    verify_password,
    create_session_token,
    user_to_dict,
    get_optional_user,
    require_auth_user,
    require_admin_user,
)
from draftable_engine import (
    compute_draftable_comparison,
    export_redline_docx_bytes,
    export_redline_docx_from_html,
)
from excel_service import (
    SHEET1_CORE_COLUMNS,
    SHEET1_OUTPUT_GROUPS,
    SHEET2_COLUMNS,
    parse_workbook_bytes,
    parse_sheet1_csv,
    parse_sheet2_csv,
    export_sheet1_xlsx,
    export_sheet1_csv,
    export_sheet2_xlsx,
    export_sheet2_csv,
    export_combined_workbook_xlsx,
)

ROLE_PROFILES = [
    {
        "id": "user-1",
        "name": "Clara Admin",
        "email": "clara.admin@docuflow.com",
        "role": "Admin",
        "department": "Healthcare Policy Advisory Department",
        "clearance": "Level 3 - Full System Administrator",
        "code": "HL7-COMP-7729",
    },
    {
        "id": "user-2",
        "name": "Jack Ramirez",
        "email": "jack.ramirez@docuflow.com",
        "role": "Editor",
        "department": "Clinical Regulatory Content Authoring Group",
        "clearance": "Level 2 - Authoring & Verification Authority",
        "code": "HL7-AUTH-5021",
    },
    {
        "id": "user-3",
        "name": "Maya Patel",
        "email": "maya.patel@docuflow.com",
        "role": "Viewer",
        "department": "External Regulatory Audit Liaison",
        "clearance": "Level 1 - Read-Only Audit Access",
        "code": "HL7-VIEW-1094",
    },
]

TASK_CATEGORY_ORDER = [
    "FAX Forms Content Tests",
    "Fax Form Trigger Tests",
    "Fax Form Builds",
    "Letter Builds/Edit",
    "Letter Content Tests",
    "Letter Trigger Tests",
    "Med Policy Builds",
    "Med Policy Content Tests",
    "Med Policy Trigger Tests",
    "Other Items",
]

TASK_CODE_MAP = {
    "FAX Forms Content Tests": "FFCT",
    "Fax Form Trigger Tests": "FFTT",
    "Fax Form Builds": "FFB",
    "Letter Builds/Edit": "LBE",
    "Letter Content Tests": "LCT",
    "Letter Trigger Tests": "LTT",
    "Med Policy Builds": "MPB",
    "Med Policy Content Tests": "MPCT",
    "Med Policy Trigger Tests": "MPTT",
    "Other Items": "OTH",
}


def _ensure_sqlite_columns():
    """Safely adds optional new columns to existing SQLite tables without dropping data."""
    if not str(engine.url).startswith("sqlite"):
        return
    with engine.begin() as conn:
        for table, col, ddl in (
            ("document_versions", "ticket_number", "VARCHAR DEFAULT ''"),
            ("document_versions", "content_hash", "VARCHAR DEFAULT ''"),
            ("document_versions", "previous_hash", "VARCHAR DEFAULT ''"),
            ("document_versions", "chain_hash", "VARCHAR DEFAULT ''"),
            ("document_versions", "storage_backend", "VARCHAR DEFAULT 'local'"),
            ("document_versions", "storage_key", "VARCHAR DEFAULT ''"),
            ("document_versions", "file_size_bytes", "INTEGER DEFAULT 0"),
            ("document_versions", "mime_type", "VARCHAR DEFAULT 'text/plain'"),
            ("document_versions", "legal_hold", "BOOLEAN DEFAULT 0"),
            ("version_comparisons", "ticket_number", "VARCHAR DEFAULT ''"),
            ("linked_documents", "ticket_number", "VARCHAR DEFAULT ''"),
            ("clients", "active", "BOOLEAN DEFAULT 1"),
        ):
            existing = {row[1] for row in conn.execute(text(f"PRAGMA table_info({table})")).fetchall()}
            if existing and col not in existing:
                conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {col} {ddl}"))


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    _ensure_sqlite_columns()
    db = SessionLocal()
    try:
        seed_database(db)
        seed_retention_policies(db)
        backfill_document_version_hashes(db)
    finally:
        db.close()
    seed_tracker_file()
    start_scheduler()
    yield
    stop_scheduler()


app = FastAPI(
    title="DOCU-FLOW Compliance Hub API",
    version="2.0.0",
    description="Decoupled FastAPI backend for DOCU-FLOW Compliance Hub.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "*",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(linked_documents.router)
app.include_router(performance.router)
app.include_router(tracker.router)
app.include_router(vault.router)
app.include_router(lineage.router)
app.include_router(lifecycle.router)


def _active_actor(role: Optional[str]) -> tuple[str, str]:
    target_role = (role or "Admin").capitalize()
    for profile in ROLE_PROFILES:
        if profile["role"].lower() == target_role.lower():
            return profile["name"], profile["role"]
    return "Clara Admin", "Admin"


def _comparison_to_summary(comp: models.VersionComparison) -> dict:
    return {
        "id": comp.id,
        "document_id": comp.document_id,
        "document_name": comp.document_name,
        "client": comp.client,
        "folder_group": comp.folder_group,
        "scenario_group": comp.scenario_group or "Denial",
        "old_version": comp.old_version,
        "new_version": comp.new_version,
        "delta_percent": comp.delta_percent,
        "sections_changed": comp.sections_changed or "",
        "audit_status": comp.audit_status,
        "compared_date": comp.compared_date,
    }


def _comparison_to_detail(comp: models.VersionComparison, db: Session) -> dict:
    old_ver = (
        db.query(models.DocumentVersion)
        .filter_by(document_id=comp.document_id, version=comp.old_version)
        .order_by(models.DocumentVersion.id.desc())
        .first()
    )
    new_ver = (
        db.query(models.DocumentVersion)
        .filter_by(document_id=comp.document_id, version=comp.new_version)
        .order_by(models.DocumentVersion.id.desc())
        .first()
    )
    summary = _comparison_to_summary(comp)
    summary["diff_data"] = json.loads(comp.diff_json)
    summary["old_content"] = old_ver.raw_content if old_ver else ""
    summary["new_content"] = new_ver.raw_content if new_ver else ""
    return summary


def _filter_matrix_records(
    db: Session,
    scenario: Optional[str] = None,
    client: Optional[str] = None,
    task_category: Optional[str] = None,
    channel: Optional[str] = None,
    pa_priority: Optional[str] = None,
    lob: Optional[str] = None,
    trigger_type: Optional[str] = None,
    search: Optional[str] = None,
):
    rules_q = db.query(models.TriggerMatrixRule)
    docs_q = db.query(models.TemplateDocument)

    if scenario and scenario != "All":
        rules_q = rules_q.filter(models.TriggerMatrixRule.scenario_group == scenario)
        docs_q = docs_q.filter(models.TemplateDocument.scenario_group == scenario)
    if channel and channel != "All":
        rules_q = rules_q.filter(models.TriggerMatrixRule.delivery_channels.contains(channel))
        docs_q = docs_q.filter(models.TemplateDocument.delivery_channel == channel)
    if pa_priority and pa_priority != "All":
        rules_q = rules_q.filter(models.TriggerMatrixRule.pa_priority == pa_priority)
        docs_q = docs_q.filter(models.TemplateDocument.pa_priority == pa_priority)
    if trigger_type and trigger_type != "All":
        rules_q = rules_q.filter(models.TriggerMatrixRule.trigger_type == trigger_type)
        docs_q = docs_q.filter(models.TemplateDocument.trigger_type == trigger_type)
    if lob and lob != "All":
        if lob.upper() == "MEDICAID":
            rules_q = rules_q.filter(models.TriggerMatrixRule.translation_note.ilike("%Medicaid%"))
        elif lob.upper() == "COMMERCIAL":
            rules_q = rules_q.filter(models.TriggerMatrixRule.translation_note.ilike("%Commercial%"))
        docs_q = docs_q.filter(models.TemplateDocument.lob == lob.upper())
    if client and client != "All":
        docs_q = docs_q.filter(models.TemplateDocument.client == client)
    if task_category and task_category != "All":
        docs_q = docs_q.filter(models.TemplateDocument.task_category == task_category)
    if search and search.strip():
        like = f"%{search.strip()}%"
        rules_q = rules_q.filter(
            (models.TriggerMatrixRule.rule_name.ilike(like))
            | (models.TriggerMatrixRule.status_condition.ilike(like))
            | (models.TriggerMatrixRule.outputs.ilike(like))
            | (models.TriggerMatrixRule.notes.ilike(like))
        )
        docs_q = docs_q.filter(
            (models.TemplateDocument.file_name.ilike(like))
            | (models.TemplateDocument.status_tag.ilike(like))
            | (models.TemplateDocument.task_category.ilike(like))
            | (models.TemplateDocument.client.ilike(like))
        )

    matching_rules = rules_q.order_by(models.TriggerMatrixRule.id.asc()).all()
    matching_docs = docs_q.order_by(models.TemplateDocument.file_name.asc()).all()

    # When scenario is selected (e.g., Denial), strictly enforce matching naming conventions
    if scenario and scenario != "All":
        matching_docs = [d for d in matching_docs if d.scenario_group == scenario]
        matching_rules = [r for r in matching_rules if r.scenario_group == scenario]

    return matching_rules, matching_docs


# ---------------------------------------------------------
# Health & Auth
# ---------------------------------------------------------
@app.get("/api/health")
def health_check():
    return {"status": "ok", "service": "docuflow-compliance-hub-api", "version": "2.0.0"}


@app.get("/api/auth/roles", response_model=List[schemas.AuthRoleProfile])
def list_auth_roles():
    return ROLE_PROFILES


@app.get("/api/auth/me", response_model=schemas.AuthRoleProfile)
def get_current_user(role: Optional[str] = Query("Admin")):
    for p in ROLE_PROFILES:
        if p["role"].lower() == (role or "Admin").lower():
            return p
    return ROLE_PROFILES[0]


# ---------------------------------------------------------
# Clients
# ---------------------------------------------------------
@app.get("/api/clients", response_model=List[schemas.ClientOut])
def list_clients(
    include_inactive: bool = Query(False),
    db: Session = Depends(get_db),
):
    q = db.query(models.ClientEntity)
    if not include_inactive:
        q = q.filter(models.ClientEntity.active.isnot(False))
    return q.order_by(models.ClientEntity.name.asc()).all()


@app.post("/api/clients", response_model=schemas.ClientOut)
def create_client(
    payload: schemas.ClientCreate,
    actor_role: Optional[str] = Query("Admin"),
    admin: models.UserAccount = Depends(require_admin_user),
    db: Session = Depends(get_db),
):
    name = payload.name.strip()
    if not name:
        raise HTTPException(status_code=400, detail="Client name is required.")
    if db.query(models.ClientEntity).filter(models.ClientEntity.name.ilike(name)).first():
        raise HTTPException(status_code=409, detail="Client already exists.")
    code = (payload.code or "".join(ch for ch in name if ch.isalnum())[:6]).upper()
    entity = models.ClientEntity(
        name=name,
        code=code,
        protocol=(payload.protocol or "FTP").upper(),
        active=bool(payload.active),
    )
    db.add(entity)
    db.commit()
    db.refresh(entity)
    log_audit(db, "CLIENT_CREATED", name, f"Added client ({code}) via {entity.protocol} active={entity.active}", admin.full_name, admin.role)
    return entity


@app.patch("/api/clients/{client_id}", response_model=schemas.ClientOut)
def update_client(
    client_id: int,
    payload: schemas.ClientUpdate,
    admin: models.UserAccount = Depends(require_admin_user),
    db: Session = Depends(get_db),
):
    entity = db.query(models.ClientEntity).filter_by(id=client_id).first()
    if not entity:
        raise HTTPException(status_code=404, detail="Client not found.")
    if payload.name is not None and payload.name.strip():
        entity.name = payload.name.strip()
    if payload.code is not None and payload.code.strip():
        entity.code = payload.code.strip().upper()
    if payload.protocol is not None and payload.protocol.strip():
        entity.protocol = payload.protocol.strip().upper()
    if payload.active is not None:
        entity.active = bool(payload.active)
    db.commit()
    db.refresh(entity)
    log_audit(db, "CLIENT_UPDATED", entity.name, f"code={entity.code}, active={entity.active}", admin.full_name, admin.role, "Reviewed")
    return entity


# ---------------------------------------------------------
# Executive Dashboard (Single / Multiple / All Clients)
# ---------------------------------------------------------
@app.get("/api/dashboard", response_model=schemas.DashboardResponse)
def get_dashboard(
    clients: Optional[str] = Query(None, description="Comma-separated client names, or All/omitted"),
    client: Optional[str] = Query(None, description="Legacy single-client alias"),
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    all_rules = db.query(models.TriggerMatrixRule).all()
    available_clients = (
        db.query(models.ClientEntity)
        .filter(models.ClientEntity.active.isnot(False))
        .order_by(models.ClientEntity.name.asc())
        .all()
    )

    raw_param = clients if (clients is not None and clients.strip()) else client
    selected_list: List[str] = []
    if raw_param and raw_param.strip() and raw_param.strip().lower() != "all":
        selected_list = [c.strip() for c in raw_param.split(",") if c.strip() and c.strip().lower() != "all"]

    if len(selected_list) == 0:
        selection_mode = "all"
    elif len(selected_list) == 1:
        selection_mode = "single"
    else:
        selection_mode = "multiple"

    docs_q = db.query(models.TemplateDocument)
    comps_q = db.query(models.VersionComparison)
    linked_q = db.query(models.LinkedDocument)

    if selection_mode != "all":
        docs_q = docs_q.filter(models.TemplateDocument.client.in_(selected_list))
        comps_q = comps_q.filter(models.VersionComparison.client.in_(selected_list))
        linked_q = linked_q.filter(models.LinkedDocument.client.in_(selected_list))

    docs = docs_q.all()
    comps = comps_q.order_by(models.VersionComparison.id.desc()).all()
    linked_docs = linked_q.all()
    logs = db.query(models.AuditLog).order_by(models.AuditLog.id.desc()).limit(10).all()

    pending_reviews = sum(1 for c in comps if c.audit_status == "Pending Review")
    reviewed_count = sum(1 for c in comps if c.audit_status == "Reviewed")
    high_delta_count = sum(1 for c in comps if c.delta_percent >= 30)
    mismatches_count = sum(1 for d in linked_docs if not d.convention_matches)
    compliance_score = round(
        max(75.0, min(100.0, 100.0 - (pending_reviews / max(1, len(comps) * 2.5)) * 100)),
        1,
    ) if comps else 100.0

    scenario_counts: dict = {}
    for d in docs:
        scenario_counts[d.scenario_group] = scenario_counts.get(d.scenario_group, 0) + 1
    scenario_breakdown = [
        {"scenario": k, "count": v}
        for k, v in sorted(scenario_counts.items(), key=lambda item: -item[1])
    ]

    task_counts = {cat: 0 for cat in TASK_CATEGORY_ORDER}
    for d in docs:
        task_counts[d.task_category] = task_counts.get(d.task_category, 0) + 1
    task_category_breakdown = [
        {"category": cat, "count": task_counts.get(cat, 0), "code": TASK_CODE_MAP.get(cat, "OTH")}
        for cat in TASK_CATEGORY_ORDER
    ]

    # Full client health index across all active clients (for context & comparison)
    all_comps = db.query(models.VersionComparison).all()
    all_docs = db.query(models.TemplateDocument).all()
    all_linked = db.query(models.LinkedDocument).all()
    client_health_index = []
    client_compliance = []
    for cl in available_clients:
        cl_comps = [c for c in all_comps if c.client == cl.name]
        cl_docs = [d for d in all_docs if d.client == cl.name]
        cl_linked = [d for d in all_linked if d.client == cl.name]
        cl_mismatches = sum(1 for d in cl_linked if not d.convention_matches)
        cl_high_delta = sum(1 for c in cl_comps if c.delta_percent >= 30)
        avg_delta = round(sum(c.delta_percent for c in cl_comps) / len(cl_comps), 1) if cl_comps else 0.0
        health = round(max(20.0, min(100.0, 100.0 - avg_delta)), 1) if cl_comps else 98.4

        entry = {
            "client": cl.name,
            "code": cl.code,
            "templates": len(cl_docs),
            "version_shifts": len(cl_comps),
            "avg_delta_percent": avg_delta,
            "stability_percent": health,
            "linked_documents": len(cl_linked),
            "mismatches": cl_mismatches,
            "high_delta_alerts": cl_high_delta,
        }
        client_health_index.append(entry)
        client_compliance.append(
            {
                "client": cl.name,
                "templates": len(cl_docs),
                "revisions": len(cl_comps),
                "avg_delta": avg_delta,
                "health_index": health,
            }
        )

    if selection_mode == "all":
        per_client_breakdown = list(client_health_index)
    else:
        selected_set = set(selected_list)
        per_client_breakdown = [e for e in client_health_index if e["client"] in selected_set]

    # Scoped chart datasets
    medicaid_count = sum(1 for d in docs if d.lob == "MEDICAID")
    commercial_count = sum(1 for d in docs if d.lob == "COMMERCIAL")
    ftp_linked = sum(1 for d in linked_docs if (d.delivery_channel or "").upper() == "FTP")
    fax_linked = sum(1 for d in linked_docs if (d.delivery_channel or "").upper() == "FAX")
    mismatch_by_scenario: dict = {}
    for d in linked_docs:
        if not d.convention_matches:
            key = d.scenario_group or "Other"
            mismatch_by_scenario[key] = mismatch_by_scenario.get(key, 0) + 1

    charts = {
        "templates_by_lob": {"MEDICAID": medicaid_count, "COMMERCIAL": commercial_count},
        "templates_by_scenario": scenario_breakdown,
        "linked_docs_by_channel": {"FTP": ftp_linked, "FAX": fax_linked},
        "mismatches_by_type": [
            {"type": k, "count": v}
            for k, v in sorted(mismatch_by_scenario.items(), key=lambda x: -x[1])
        ],
    }

    auth_user = get_optional_user(authorization=authorization, db=db)
    actor_name = auth_user.full_name if auth_user else "Clara Admin"
    actor_role = auth_user.role if auth_user else "Admin"
    log_audit(
        db,
        "DASHBOARD_VIEWED",
        f"mode={selection_mode}",
        f"clients={', '.join(selected_list) if selected_list else 'All'}",
        actor_name,
        actor_role,
    )

    return {
        "selection_mode": selection_mode,
        "selected_clients": selected_list if selected_list else [c.name for c in available_clients],
        "available_clients": available_clients,
        "kpis": {
            "total_clients": len(available_clients),
            "total_templates": len(docs),
            "total_rules": len(all_rules),
            "total_comparisons": len(comps),
            "pending_reviews": pending_reviews,
            "reviewed_count": reviewed_count,
            "high_delta_alerts": high_delta_count,
            "high_delta_count": high_delta_count,
            "compliance_score": compliance_score,
            "compliance_rate_percent": compliance_score,
            "reviews": {"reviewed": reviewed_count, "pending": pending_reviews},
            "medicaid_templates": medicaid_count,
            "commercial_templates": commercial_count,
            "linked_documents": len(linked_docs),
            "linked_documents_total": len(linked_docs),
            "convention_mismatches": mismatches_count,
            "convention_mismatches_total": mismatches_count,
        },
        "scenario_breakdown": scenario_breakdown,
        "task_category_breakdown": task_category_breakdown,
        "client_compliance": client_compliance,
        "client_health_index": client_health_index,
        "per_client_breakdown": per_client_breakdown,
        "charts": charts,
        "recent_audit_logs": logs,
        "recent_comparisons": [_comparison_to_summary(c) for c in comps[:6]],
    }


# ---------------------------------------------------------
# Dynamic Cascading Exception Trigger Matrix
# ---------------------------------------------------------
@app.get("/api/matrix", response_model=schemas.MatrixResponse)
def get_exception_matrix(
    scenario: Optional[str] = Query(None),
    client: Optional[str] = Query(None),
    task_category: Optional[str] = Query(None),
    channel: Optional[str] = Query(None),
    pa_priority: Optional[str] = Query(None),
    lob: Optional[str] = Query(None),
    trigger_type: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    all_rules = db.query(models.TriggerMatrixRule).all()
    all_docs = db.query(models.TemplateDocument).all()

    matching_rules, matching_docs = _filter_matrix_records(
        db=db,
        scenario=scenario,
        client=client,
        task_category=task_category,
        channel=channel,
        pa_priority=pa_priority,
        lob=lob,
        trigger_type=trigger_type,
        search=search,
    )

    active_filter_pairs = [
        f"{k}={v}"
        for k, v in [
            ("scenario", scenario),
            ("client", client),
            ("task_category", task_category),
            ("channel", channel),
            ("pa_priority", pa_priority),
            ("lob", lob),
            ("trigger_type", trigger_type),
            ("search", search.strip() if search else None),
        ]
        if v and v != "All"
    ]
    if active_filter_pairs:
        log_audit(
            db,
            "MATRIX_FILTER_APPLIED",
            "Exception Trigger Matrix",
            f"Filters: {', '.join(active_filter_pairs)} -> {len(matching_rules)} rules, {len(matching_docs)} templates",
        )

    available_filters = {
        "scenarios": sorted(list({r.scenario_group for r in matching_rules} | {d.scenario_group for d in matching_docs})),
        "clients": sorted(list({d.client for d in matching_docs})),
        "task_categories": [t for t in TASK_CATEGORY_ORDER if any(d.task_category == t for d in matching_docs)],
        "channels": sorted(list({d.delivery_channel for d in matching_docs})),
        "pa_priorities": sorted(list({r.pa_priority for r in matching_rules} | {d.pa_priority for d in matching_docs})),
        "trigger_types": sorted(list({r.trigger_type for r in matching_rules} | {d.trigger_type for d in matching_docs})),
        "lobs": sorted(list({d.lob for d in matching_docs})),
        "template_names": [d.file_name for d in matching_docs],
    }

    all_options = {
        "scenarios": sorted(list({r.scenario_group for r in all_rules} | {d.scenario_group for d in all_docs})),
        "clients": sorted(list({d.client for d in all_docs})),
        "task_categories": TASK_CATEGORY_ORDER,
        "channels": ["FTP", "FAX"],
        "pa_priorities": ["Any", "Normal", "Urgent"],
        "trigger_types": ["Automated", "Manual Only"],
        "lobs": ["MEDICAID", "COMMERCIAL"],
    }

    summary = {
        "total_rules": len(matching_rules),
        "total_matching_templates": len(matching_docs),
        "ftp_count": sum(1 for d in matching_docs if d.delivery_channel == "FTP"),
        "fax_count": sum(1 for d in matching_docs if d.delivery_channel == "FAX"),
        "medicaid_count": sum(1 for d in matching_docs if d.lob == "MEDICAID"),
        "commercial_count": sum(1 for d in matching_docs if d.lob == "COMMERCIAL"),
        "manual_rule_count": sum(1 for r in matching_rules if r.trigger_type == "Manual Only"),
    }

    linked_counts = dict(
        db.query(models.LinkedDocument.template_id, func.count(models.LinkedDocument.id))
        .group_by(models.LinkedDocument.template_id)
        .all()
    )
    conv_str = build_convention_string()
    for d in matching_docs:
        d.linked_documents_count = linked_counts.get(d.id, 0)
        d.naming_convention = conv_str

    return {
        "rules": matching_rules,
        "matching_templates": matching_docs,
        "available_filters": available_filters,
        "all_options": all_options,
        "summary": summary,
    }


@app.post("/api/matrix/rules", response_model=schemas.TriggerRuleOut)
def create_trigger_rule(
    payload: schemas.TriggerRuleCreate,
    actor_role: Optional[str] = Query("Admin"),
    db: Session = Depends(get_db),
):
    rule = models.TriggerMatrixRule(**payload.model_dump())
    db.add(rule)
    db.commit()
    db.refresh(rule)
    actor, role = _active_actor(actor_role)
    log_audit(
        db,
        "MATRIX_RULE_CREATED",
        rule.rule_name,
        f"Scenario={rule.scenario_group}, Priority={rule.pa_priority}, Outputs={rule.outputs}",
        actor,
        role,
        "Pending Review",
    )
    return rule


@app.put("/api/matrix/rules/{rule_id}", response_model=schemas.TriggerRuleOut)
def update_trigger_rule(
    rule_id: int,
    payload: schemas.TriggerRuleCreate,
    actor_role: Optional[str] = Query("Admin"),
    db: Session = Depends(get_db),
):
    rule = db.query(models.TriggerMatrixRule).filter_by(id=rule_id).first()
    if not rule:
        raise HTTPException(status_code=404, detail="Trigger rule not found")
    for k, v in payload.model_dump().items():
        setattr(rule, k, v)
    db.commit()
    db.refresh(rule)
    actor, role = _active_actor(actor_role)
    log_audit(db, "MATRIX_RULE_UPDATED", rule.rule_name, f"Updated rule #{rule.id}", actor, role)
    return rule


@app.delete("/api/matrix/rules/{rule_id}")
def delete_trigger_rule(
    rule_id: int,
    actor_role: Optional[str] = Query("Admin"),
    db: Session = Depends(get_db),
):
    rule = db.query(models.TriggerMatrixRule).filter_by(id=rule_id).first()
    if not rule:
        raise HTTPException(status_code=404, detail="Trigger rule not found")
    name = rule.rule_name
    db.delete(rule)
    db.commit()
    actor, role = _active_actor(actor_role)
    log_audit(db, "MATRIX_RULE_DELETED", name, f"Deleted rule #{rule_id}", actor, role)
    return {"deleted": True, "id": rule_id}


@app.get("/api/matrix/export")
def export_matrix_csv(
    scenario: Optional[str] = Query(None),
    client: Optional[str] = Query(None),
    task_category: Optional[str] = Query(None),
    channel: Optional[str] = Query(None),
    pa_priority: Optional[str] = Query(None),
    lob: Optional[str] = Query(None),
    trigger_type: Optional[str] = Query(None),
    actor_role: Optional[str] = Query("Admin"),
    db: Session = Depends(get_db),
):
    rules, docs = _filter_matrix_records(
        db, scenario=scenario, client=client, task_category=task_category,
        channel=channel, pa_priority=pa_priority, lob=lob, trigger_type=trigger_type,
    )
    stream = io.StringIO()
    writer = csv.writer(stream)
    writer.writerow(["Record Type", "Name / File Convention", "Scenario", "Status / Tag", "Priority", "Trigger Type", "Channel", "Client / Outputs", "Notes / Task Category"])
    for r in rules:
        writer.writerow(["RULE", r.rule_name, r.scenario_group, r.status_condition, r.pa_priority, r.trigger_type, r.delivery_channels, r.outputs, r.notes or r.translation_note])
    for d in docs:
        writer.writerow(["TEMPLATE", d.file_name, d.scenario_group, d.status_tag, d.pa_priority, d.trigger_type, d.delivery_channel, d.client, d.task_category])
    stream.seek(0)
    actor, role = _active_actor(actor_role)
    log_audit(db, "MATRIX_EXPORTED_CSV", f"Scenario={scenario or 'All'}", f"Exported {len(rules)} rules and {len(docs)} templates", actor, role)
    return StreamingResponse(
        iter([stream.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=docuflow_exception_matrix.csv"},
    )


# ---------------------------------------------------------
# Tasks (10 Operational Task Categories)
# ---------------------------------------------------------
@app.get("/api/tasks")
def get_task_categories(db: Session = Depends(get_db)):
    docs = db.query(models.TemplateDocument).all()
    results = []
    for cat in TASK_CATEGORY_ORDER:
        cat_docs = [d for d in docs if d.task_category == cat]
        results.append(
            {
                "category": cat,
                "code": TASK_CODE_MAP.get(cat, "OTH"),
                "count": len(cat_docs),
                "sample_file": cat_docs[0].file_name if cat_docs else "",
                "scenarios": sorted(list({d.scenario_group for d in cat_docs})),
                "channels": sorted(list({d.delivery_channel for d in cat_docs})),
            }
        )
    return results


# ---------------------------------------------------------
# Repository Directory
# ---------------------------------------------------------
@app.get("/api/repository", response_model=List[schemas.TemplateDocOut])
def list_repository(
    search: Optional[str] = Query(None),
    scenario: Optional[str] = Query(None),
    client: Optional[str] = Query(None),
    folder_group: Optional[str] = Query(None),
    task_category: Optional[str] = Query(None),
    channel: Optional[str] = Query(None),
    lob: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    q = db.query(models.TemplateDocument)
    if search and search.strip():
        like = f"%{search.strip()}%"
        # Also search inside version text content AND linked document filenames/content
        content_doc_ids = [
            row[0]
            for row in db.query(models.DocumentVersion.document_id)
            .filter(models.DocumentVersion.raw_content.ilike(like))
            .distinct()
            .all()
        ]
        linked_tpl_ids = [
            row[0]
            for row in db.query(models.LinkedDocument.template_id)
            .filter(
                (models.LinkedDocument.file_name.ilike(like))
                | (models.LinkedDocument.content.ilike(like))
            )
            .distinct()
            .all()
        ]
        combined_ids = list(set(content_doc_ids + linked_tpl_ids))
        base_filter = (
            (models.TemplateDocument.file_name.ilike(like))
            | (models.TemplateDocument.task_category.ilike(like))
            | (models.TemplateDocument.scenario_group.ilike(like))
            | (models.TemplateDocument.status_tag.ilike(like))
            | (models.TemplateDocument.client.ilike(like))
        )
        if combined_ids:
            base_filter = base_filter | (models.TemplateDocument.id.in_(combined_ids))
        q = q.filter(base_filter)
    if scenario and scenario != "All":
        q = q.filter(models.TemplateDocument.scenario_group == scenario)
    if client and client != "All":
        q = q.filter(models.TemplateDocument.client == client)
    if folder_group and folder_group != "All":
        q = q.filter(models.TemplateDocument.folder_group == folder_group)
    if task_category and task_category != "All":
        q = q.filter(models.TemplateDocument.task_category == task_category)
    if channel and channel != "All":
        q = q.filter(models.TemplateDocument.delivery_channel == channel)
    if lob and lob != "All":
        q = q.filter(models.TemplateDocument.lob == lob.upper())
    results = q.order_by(models.TemplateDocument.id.desc()).all()
    linked_counts = dict(
        db.query(models.LinkedDocument.template_id, func.count(models.LinkedDocument.id))
        .group_by(models.LinkedDocument.template_id)
        .all()
    )
    conv_str = build_convention_string()
    for d in results:
        d.linked_documents_count = linked_counts.get(d.id, 0)
        d.naming_convention = conv_str
    if search and search.strip():
        log_audit(
            db,
            "REPOSITORY_SEARCH",
            search.strip(),
            f"Matched {len(results)} template(s) (folder={folder_group or 'All'}, scenario={scenario or 'All'})",
        )
    return results


@app.get("/api/repository/{doc_id}", response_model=schemas.TemplateDocDetailOut)
def get_template_detail(doc_id: int, db: Session = Depends(get_db)):
    doc = db.query(models.TemplateDocument).filter_by(id=doc_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Template document not found")
    return doc


@app.post("/api/repository", response_model=schemas.TemplateDocDetailOut)
def create_template_document(
    payload: schemas.TemplateDocCreate,
    actor_role: Optional[str] = Query("Admin"),
    db: Session = Depends(get_db),
):
    if db.query(models.TemplateDocument).filter_by(file_name=payload.file_name).first():
        raise HTTPException(status_code=409, detail="A template with this exact file name already exists.")
    tcode = TASK_CODE_MAP.get(payload.task_category, "OTH")
    doc = models.TemplateDocument(
        file_name=payload.file_name,
        lob=payload.lob.upper(),
        product=payload.product,
        task_category=payload.task_category,
        task_code=tcode,
        scenario_group=payload.scenario_group,
        status_tag=payload.status_tag,
        pa_priority=payload.pa_priority,
        trigger_type=payload.trigger_type,
        delivery_channel=payload.delivery_channel.upper(),
        client=payload.client,
        folder_group=payload.folder_group,
        current_version=payload.current_version,
    )
    db.add(doc)
    db.commit()
    db.refresh(doc)

    actor, role = _active_actor(actor_role)
    content = payload.raw_content or (
        f"Document: {doc.file_name}\n"
        f"Version: {doc.current_version}\n"
        f"Scenario: {doc.scenario_group}\n"
        f"Client: {doc.client}\n"
        f"Channel: {doc.delivery_channel}\n"
        f"Status Condition: {doc.status_tag}\n"
    )
    db.add(
        models.DocumentVersion(
            document_id=doc.id,
            version=doc.current_version,
            effective_date=str(date.today()),
            raw_content=content,
            uploaded_by=actor,
        )
    )
    db.commit()
    db.refresh(doc)
    log_audit(db, "TEMPLATE_CREATED", doc.file_name, f"Scenario={doc.scenario_group}, Task={doc.task_category}, Channel={doc.delivery_channel}", actor, role, "Pending Review")
    return doc


@app.delete("/api/repository/{doc_id}")
def delete_template_document(
    doc_id: int,
    actor_role: Optional[str] = Query("Admin"),
    db: Session = Depends(get_db),
):
    doc = db.query(models.TemplateDocument).filter_by(id=doc_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Template document not found")
    name = doc.file_name
    db.query(models.VersionComparison).filter_by(document_id=doc.id).delete()
    db.delete(doc)
    db.commit()
    actor, role = _active_actor(actor_role)
    log_audit(db, "TEMPLATE_DELETED", name, f"Removed template #{doc_id}", actor, role)
    return {"deleted": True, "id": doc_id}


# ---------------------------------------------------------
# Wording Analysis & Compare
# ---------------------------------------------------------
@app.get("/api/compare", response_model=List[schemas.ComparisonSummaryOut])
def list_comparisons(
    client: Optional[str] = Query(None),
    folder_group: Optional[str] = Query(None),
    delta_range: Optional[str] = Query(None),  # high, medium, low
    audit_status: Optional[str] = Query(None),
    scenario: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    q = db.query(models.VersionComparison)
    if client and client != "All":
        q = q.filter(models.VersionComparison.client == client)
    if folder_group and folder_group != "All":
        q = q.filter(models.VersionComparison.folder_group == folder_group)
    if scenario and scenario != "All":
        q = q.filter(models.VersionComparison.scenario_group == scenario)
    if audit_status and audit_status != "All":
        q = q.filter(models.VersionComparison.audit_status == audit_status)
    if delta_range == "high":
        q = q.filter(models.VersionComparison.delta_percent >= 30)
    elif delta_range == "medium":
        q = q.filter(
            models.VersionComparison.delta_percent >= 10,
            models.VersionComparison.delta_percent < 30,
        )
    elif delta_range == "low":
        q = q.filter(models.VersionComparison.delta_percent < 10)
    rows = q.order_by(models.VersionComparison.compared_date.desc(), models.VersionComparison.id.desc()).all()
    return [_comparison_to_summary(c) for c in rows]


@app.get("/api/compare/{comparison_id}", response_model=schemas.ComparisonDetailOut)
def get_comparison_detail(comparison_id: int, db: Session = Depends(get_db)):
    comp = db.query(models.VersionComparison).filter_by(id=comparison_id).first()
    if not comp:
        raise HTTPException(status_code=404, detail="Comparison not found")
    return _comparison_to_detail(comp, db)


@app.patch("/api/compare/{comparison_id}/status", response_model=schemas.ComparisonSummaryOut)
def update_comparison_status(
    comparison_id: int,
    payload: schemas.AuditStatusUpdate,
    actor_role: Optional[str] = Query("Admin"),
    db: Session = Depends(get_db),
):
    if payload.audit_status not in ("Reviewed", "Pending Review"):
        raise HTTPException(status_code=400, detail="Status must be 'Reviewed' or 'Pending Review'.")
    comp = db.query(models.VersionComparison).filter_by(id=comparison_id).first()
    if not comp:
        raise HTTPException(status_code=404, detail="Comparison not found")
    comp.audit_status = payload.audit_status
    db.commit()
    db.refresh(comp)
    actor, role = _active_actor(actor_role)
    log_audit(
        db,
        "COMPARISON_STATUS_UPDATED",
        comp.document_name,
        f"Marked comparison #{comp.id} ({comp.old_version} -> {comp.new_version}) as {payload.audit_status}",
        actor,
        role,
        payload.audit_status,
    )
    return _comparison_to_summary(comp)


@app.post("/api/compare/direct", response_model=schemas.ComparisonDetailOut)
def compare_direct_versions(
    payload: schemas.DirectCompareRequest,
    actor_role: Optional[str] = Query("Admin"),
    db: Session = Depends(get_db),
):
    doc = db.query(models.TemplateDocument).filter_by(id=payload.document_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Template document not found")

    old_text = payload.old_text
    new_text = payload.new_text

    if old_text is None:
        old_ver = db.query(models.DocumentVersion).filter_by(document_id=doc.id, version=payload.old_version).first()
        old_text = old_ver.raw_content if old_ver else ""
    if new_text is None:
        new_ver = db.query(models.DocumentVersion).filter_by(document_id=doc.id, version=payload.new_version).first()
        new_text = new_ver.raw_content if new_ver else ""

    diff_result = compute_document_diff(old_text, new_text)
    sections_changed = ", ".join(c["section_name"] for c in diff_result["clause_summary"]) or "Minor formatting"
    actor, role = _active_actor(actor_role)

    if payload.save_comparison:
        db.add(
            models.DocumentVersion(
                document_id=doc.id,
                version=payload.new_version,
                effective_date=str(date.today()),
                raw_content=new_text,
                uploaded_by=actor,
            )
        )
        doc.current_version = payload.new_version
        comp = models.VersionComparison(
            document_id=doc.id,
            document_name=doc.file_name,
            client=doc.client,
            folder_group=doc.folder_group,
            scenario_group=doc.scenario_group,
            old_version=payload.old_version,
            new_version=payload.new_version,
            delta_percent=diff_result["delta_percent"],
            sections_changed=sections_changed,
            audit_status="Pending Review",
            compared_date=str(date.today()),
            diff_json=json.dumps(diff_result),
        )
        db.add(comp)
        db.commit()
        db.refresh(comp)
        log_audit(
            db,
            "DIRECT_COMPARE_SAVED",
            doc.file_name,
            f"Compared {payload.old_version} -> {payload.new_version} ({diff_result['delta_percent']}% delta)",
            actor,
            role,
            "Pending Review",
        )
        return _comparison_to_detail(comp, db)

    log_audit(
        db,
        "DIRECT_COMPARE_PREVIEW",
        doc.file_name,
        f"Previewed {payload.old_version} -> {payload.new_version} ({diff_result['delta_percent']}% delta)",
        actor,
        role,
    )
    return {
        "id": 0,
        "document_id": doc.id,
        "document_name": doc.file_name,
        "client": doc.client,
        "folder_group": doc.folder_group,
        "scenario_group": doc.scenario_group,
        "old_version": payload.old_version,
        "new_version": payload.new_version,
        "delta_percent": diff_result["delta_percent"],
        "sections_changed": sections_changed,
        "audit_status": "Pending Review",
        "compared_date": str(date.today()),
        "diff_data": diff_result,
        "old_content": old_text,
        "new_content": new_text,
    }


@app.post("/api/compare/upload", response_model=schemas.ComparisonDetailOut)
async def upload_changed_document(
    document_id: int = Form(...),
    new_version: str = Form(...),
    base_version: Optional[str] = Form(None),
    client: Optional[str] = Form(None),
    task_category: Optional[str] = Form(None),
    scenario_group: Optional[str] = Form(None),
    delivery_channel: Optional[str] = Form(None),
    lob: Optional[str] = Form(None),
    pasted_text: Optional[str] = Form(None),
    ticket_number: Optional[str] = Form(""),
    actor_role: Optional[str] = Form("Admin"),
    file: Optional[UploadFile] = File(None),
    db: Session = Depends(get_db),
):
    doc = db.query(models.TemplateDocument).filter_by(id=document_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Base template document not found")

    if file is not None:
        raw_bytes = await file.read()
        new_text = extract_text_from_upload(file.filename or "", raw_bytes)
        upload_ext = (file.filename or "txt").rsplit(".", 1)[-1].lower() if "." in (file.filename or "") else "txt"
    elif pasted_text and pasted_text.strip():
        new_text = pasted_text.replace("\r\n", "\n")
        raw_bytes = new_text.encode("utf-8")
        upload_ext = doc.file_name.rsplit(".", 1)[-1].lower() if "." in doc.file_name else "txt"
    else:
        raise HTTPException(status_code=400, detail="Please upload a file or paste revised document text.")

    # Optional metadata updates from upload modal
    if client and client != "All":
        doc.client = client
    if task_category and task_category != "All":
        doc.task_category = task_category
        doc.task_code = TASK_CODE_MAP.get(task_category, doc.task_code)
    if scenario_group and scenario_group != "All":
        doc.scenario_group = scenario_group
    if delivery_channel and delivery_channel != "All":
        doc.delivery_channel = delivery_channel.upper()
    if lob and lob != "All":
        doc.lob = lob.upper()

    if base_version and base_version.strip():
        prev_ver = (
            db.query(models.DocumentVersion)
            .filter_by(document_id=doc.id, version=base_version.strip())
            .order_by(models.DocumentVersion.id.desc())
            .first()
        )
    else:
        prev_ver = None

    if prev_ver is None:
        prev_ver = (
            db.query(models.DocumentVersion)
            .filter_by(document_id=doc.id)
            .order_by(models.DocumentVersion.id.desc())
            .first()
        )

    old_text = prev_ver.raw_content if prev_ver else ""
    old_ver_label = prev_ver.version if prev_ver else "v0"
    actor, role = _active_actor(actor_role)

    # Store immutable content-addressed blob & chain hash
    storage = get_storage()
    c_hash = sha256_bytes(raw_bytes)
    s_key = storage.put(c_hash, raw_bytes, ext=upload_ext)
    latest_ver = (
        db.query(models.DocumentVersion)
        .filter_by(document_id=doc.id)
        .order_by(models.DocumentVersion.id.desc())
        .first()
    )
    prev_hash = latest_ver.content_hash if (latest_ver and latest_ver.content_hash) else ""
    c_chain = compute_chain_hash(c_hash, prev_hash)
    clean_ticket = (ticket_number or "").strip()

    db.add(
        models.DocumentVersion(
            document_id=doc.id,
            version=new_version.strip(),
            effective_date=str(date.today()),
            raw_content=new_text,
            uploaded_by=actor,
            ticket_number=clean_ticket,
            content_hash=c_hash,
            previous_hash=prev_hash,
            chain_hash=c_chain,
            storage_backend=storage.name,
            storage_key=s_key,
            file_size_bytes=len(raw_bytes),
            mime_type=_mime_for_ext(upload_ext),
        )
    )
    doc.current_version = new_version.strip()
    log_audit(
        db,
        "DOCUMENT_VERSION_UPLOADED",
        f"{doc.file_name} ({new_version.strip()})",
        f"sha256={c_hash[:12]} | backend={storage.name} | ticket={clean_ticket or 'N/A'}",
        actor,
        role,
        "Reviewed",
    )

    diff_result = compute_document_diff(old_text, new_text)
    sections_changed = ", ".join(c["section_name"] for c in diff_result["clause_summary"]) or "Minor formatting"

    comp = models.VersionComparison(
        document_id=doc.id,
        document_name=doc.file_name,
        client=doc.client,
        folder_group=doc.folder_group,
        scenario_group=doc.scenario_group,
        old_version=old_ver_label,
        new_version=new_version.strip(),
        delta_percent=diff_result["delta_percent"],
        sections_changed=sections_changed,
        audit_status="Pending Review",
        compared_date=str(date.today()),
        ticket_number=clean_ticket,
        diff_json=json.dumps(diff_result),
    )
    db.add(comp)
    db.commit()
    db.refresh(comp)

    log_audit(
        db,
        "DOCUMENT_UPLOADED_AND_COMPARED",
        doc.file_name,
        f"Compared {old_ver_label} -> {new_version.strip()} ({diff_result['delta_percent']}% delta, {len(diff_result['clause_summary'])} clauses changed)",
        actor,
        role,
        "Pending Review",
    )

    return _comparison_to_detail(comp, db)


@app.get("/api/compare/{comparison_id}/report")
def generate_comparison_report(
    comparison_id: int,
    actor_role: Optional[str] = Query("Admin"),
    db: Session = Depends(get_db),
):
    comp = db.query(models.VersionComparison).filter_by(id=comparison_id).first()
    if not comp:
        raise HTTPException(status_code=404, detail="Comparison not found")
    diff_data = json.loads(comp.diff_json)
    markdown = generate_audit_markdown(comp, diff_data)
    actor, role = _active_actor(actor_role)
    log_audit(db, "AUDIT_REPORT_GENERATED", comp.document_name, f"Generated Markdown audit report for comparison #{comp.id}", actor, role)
    return {"comparison_id": comp.id, "document_name": comp.document_name, "markdown": markdown}


@app.get("/api/compare/{comparison_id}/export-pdf")
def export_comparison_pdf(
    comparison_id: int,
    actor_role: Optional[str] = Query("Admin"),
    db: Session = Depends(get_db),
):
    comp = db.query(models.VersionComparison).filter_by(id=comparison_id).first()
    if not comp:
        raise HTTPException(status_code=404, detail="Comparison not found")
    diff_data = json.loads(comp.diff_json)
    pdf_bytes = generate_audit_pdf(comp, diff_data)
    actor, role = _active_actor(actor_role)
    log_audit(db, "AUDIT_PDF_EXPORTED", comp.document_name, f"Exported Audit PDF for comparison #{comp.id}", actor, role)
    safe_name = f"audit_{comp.id}_{comp.old_version}_to_{comp.new_version}.pdf"
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f"attachment; filename={safe_name}"},
    )


# ---------------------------------------------------------
# Global Search
# ---------------------------------------------------------
@app.get("/api/search", response_model=schemas.SearchResultResponse)
def global_search(q: str = Query(..., min_length=1), db: Session = Depends(get_db)):
    term = q.strip()
    like = f"%{term}%"
    content_doc_ids = [
        row[0]
        for row in db.query(models.DocumentVersion.document_id)
        .filter(models.DocumentVersion.raw_content.ilike(like))
        .distinct()
        .all()
    ]
    tpl_filter = (
        (models.TemplateDocument.file_name.ilike(like))
        | (models.TemplateDocument.task_category.ilike(like))
        | (models.TemplateDocument.scenario_group.ilike(like))
        | (models.TemplateDocument.client.ilike(like))
        | (models.TemplateDocument.status_tag.ilike(like))
    )
    if content_doc_ids:
        tpl_filter = tpl_filter | (models.TemplateDocument.id.in_(content_doc_ids))
    tpl_q = db.query(models.TemplateDocument).filter(tpl_filter)
    rules_q = db.query(models.TriggerMatrixRule).filter(
        (models.TriggerMatrixRule.rule_name.ilike(like))
        | (models.TriggerMatrixRule.scenario_group.ilike(like))
        | (models.TriggerMatrixRule.status_condition.ilike(like))
        | (models.TriggerMatrixRule.outputs.ilike(like))
        | (models.TriggerMatrixRule.notes.ilike(like))
    )
    comps_q = db.query(models.VersionComparison).filter(
        (models.VersionComparison.document_name.ilike(like))
        | (models.VersionComparison.client.ilike(like))
        | (models.VersionComparison.sections_changed.ilike(like))
    )
    return {
        "query": term,
        "templates": tpl_q.limit(20).all(),
        "rules": rules_q.limit(15).all(),
        "comparisons": [_comparison_to_summary(c) for c in comps_q.limit(10).all()],
    }


# ---------------------------------------------------------
# Audit Logs & Exports (CSV / JSON)
# ---------------------------------------------------------
@app.get("/api/audit-logs", response_model=List[schemas.AuditLogOut])
def get_audit_logs(
    action: Optional[str] = Query(None),
    limit: int = Query(200, ge=1, le=500),
    db: Session = Depends(get_db),
):
    q = db.query(models.AuditLog)
    if action and action != "All":
        q = q.filter(models.AuditLog.action == action)
    return q.order_by(models.AuditLog.id.desc()).limit(limit).all()


@app.get("/api/audit-logs/export")
def export_audit_logs_csv(db: Session = Depends(get_db)):
    logs = db.query(models.AuditLog).order_by(models.AuditLog.id.desc()).all()
    stream = io.StringIO()
    writer = csv.writer(stream)
    writer.writerow(["ID", "Timestamp", "Actor", "Role", "Action", "Target", "Status", "Details"])
    for log in logs:
        writer.writerow(
            [log.id, log.timestamp.isoformat(), log.actor, log.role, log.action, log.target, log.status, log.details]
        )
    stream.seek(0)
    return StreamingResponse(
        iter([stream.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=docuflow_audit_logs.csv"},
    )


@app.get("/api/audit-logs/export-json")
def export_audit_logs_json(db: Session = Depends(get_db)):
    logs = db.query(models.AuditLog).order_by(models.AuditLog.id.desc()).all()
    data = [
        {
            "id": l.id,
            "timestamp": l.timestamp.isoformat(),
            "actor": l.actor,
            "role": l.role,
            "action": l.action,
            "target": l.target,
            "status": l.status,
            "details": l.details,
        }
        for l in logs
    ]
    return JSONResponse(
        content=data,
        headers={"Content-Disposition": "attachment; filename=docuflow_audit_logs.json"},
    )


# ---------------------------------------------------------
# Real Excel Workbook Modules (Sheet1 & Sheet2 Separate!)
# ---------------------------------------------------------
def _require_admin(actor_role: Optional[str]):
    if (actor_role or "Viewer").strip().lower() != "admin":
        raise HTTPException(
            status_code=403,
            detail="Admin access is required to modify, add, delete, or upload Sheet1/Sheet2 matrix data.",
        )


def _sheet1_row_dict(r: models.TriggerGridSheet1Row) -> dict:
    return {
        "id": r.id,
        "row_order": r.row_order,
        "line_of_business": r.line_of_business,
        "exception_group_name": r.exception_group_name,
        "benefit_type": r.benefit_type,
        "policy_state": r.policy_state,
        "drug_name": r.drug_name,
        "rendering_provider_network": r.rendering_provider_network,
        "preferred_language": r.preferred_language,
        "entity_type": r.entity_type,
        "request_category": r.request_category,
        "stacking_appeal_documents": r.stacking_appeal_documents,
        "outputs": json.loads(r.outputs_json or "{}"),
        "updated_by": r.updated_by,
        "updated_at": r.updated_at.isoformat() if r.updated_at else "",
    }


def _sheet2_row_dict(r: models.LetterCatalogSheet2Row) -> dict:
    return {
        "id": r.id,
        "row_order": r.row_order,
        "mvp_letter_name": r.mvp_letter_name,
        "lob": r.lob,
        "recipient_version": r.recipient_version,
        "letter_type_status": r.letter_type_status,
        "trigger_required": r.trigger_required,
        "language": r.language,
        "state": r.state,
        "keyword_rule": r.keyword_rule,
        "dropdown_reasons": r.dropdown_reasons,
        "md_name_signature": r.md_name_signature,
        "reviewed_with_mvp": r.reviewed_with_mvp,
        "nlx_letter_name": r.nlx_letter_name,
        "notes": r.notes,
        "updated_by": r.updated_by,
        "updated_at": r.updated_at.isoformat() if r.updated_at else "",
    }


def _filter_sheet1(
    db: Session,
    lob: Optional[str] = None,
    exception_group: Optional[str] = None,
    benefit_type: Optional[str] = None,
    policy_state: Optional[str] = None,
    language: Optional[str] = None,
    network: Optional[str] = None,
    search: Optional[str] = None,
):
    q = db.query(models.TriggerGridSheet1Row)
    if lob and lob != "All":
        q = q.filter(models.TriggerGridSheet1Row.line_of_business == lob)
    if exception_group and exception_group != "All":
        q = q.filter(models.TriggerGridSheet1Row.exception_group_name == exception_group)
    if benefit_type and benefit_type != "All":
        q = q.filter(models.TriggerGridSheet1Row.benefit_type == benefit_type)
    if policy_state and policy_state != "All":
        q = q.filter(models.TriggerGridSheet1Row.policy_state == policy_state)
    if language and language != "All":
        q = q.filter(models.TriggerGridSheet1Row.preferred_language == language)
    if network and network != "All":
        q = q.filter(models.TriggerGridSheet1Row.rendering_provider_network == network)
    if search and search.strip():
        like = f"%{search.strip()}%"
        q = q.filter(
            (models.TriggerGridSheet1Row.line_of_business.ilike(like))
            | (models.TriggerGridSheet1Row.exception_group_name.ilike(like))
            | (models.TriggerGridSheet1Row.benefit_type.ilike(like))
            | (models.TriggerGridSheet1Row.drug_name.ilike(like))
            | (models.TriggerGridSheet1Row.request_category.ilike(like))
            | (models.TriggerGridSheet1Row.outputs_json.ilike(like))
        )
    return q.order_by(models.TriggerGridSheet1Row.row_order.asc(), models.TriggerGridSheet1Row.id.asc()).all()


def _filter_sheet2(
    db: Session,
    lob: Optional[str] = None,
    lob_group: Optional[str] = None,
    letter_type: Optional[str] = None,
    language: Optional[str] = None,
    state: Optional[str] = None,
    trigger: Optional[str] = None,
    search: Optional[str] = None,
):
    q = db.query(models.LetterCatalogSheet2Row)
    if lob_group and lob_group != "All":
        if lob_group == "Medicare":
            q = q.filter(models.LetterCatalogSheet2Row.lob.ilike("%Medicare%"))
        elif lob_group == "Medicaid":
            q = q.filter(models.LetterCatalogSheet2Row.lob.ilike("%Medicaid%"))
        elif lob_group == "Commercial":
            q = q.filter(models.LetterCatalogSheet2Row.lob.ilike("%Commercial%"))
        elif lob_group == "DSNP":
            q = q.filter(models.LetterCatalogSheet2Row.lob.ilike("%DSNP%"))
    if lob and lob != "All":
        q = q.filter(models.LetterCatalogSheet2Row.lob == lob)
    if letter_type and letter_type != "All":
        q = q.filter(models.LetterCatalogSheet2Row.letter_type_status.ilike(f"%{letter_type}%"))
    if language and language != "All":
        q = q.filter(models.LetterCatalogSheet2Row.language == language)
    if state and state != "All":
        q = q.filter(models.LetterCatalogSheet2Row.state == state)
    if trigger and trigger != "All":
        q = q.filter(models.LetterCatalogSheet2Row.trigger_required == trigger)
    if search and search.strip():
        like = f"%{search.strip()}%"
        q = q.filter(
            (models.LetterCatalogSheet2Row.mvp_letter_name.ilike(like))
            | (models.LetterCatalogSheet2Row.nlx_letter_name.ilike(like))
            | (models.LetterCatalogSheet2Row.letter_type_status.ilike(like))
            | (models.LetterCatalogSheet2Row.lob.ilike(like))
            | (models.LetterCatalogSheet2Row.keyword_rule.ilike(like))
            | (models.LetterCatalogSheet2Row.notes.ilike(like))
        )
    return q.order_by(models.LetterCatalogSheet2Row.row_order.asc(), models.LetterCatalogSheet2Row.id.asc()).all()


@app.get("/api/excel/sheet1")
def get_sheet1(
    lob: Optional[str] = Query(None),
    exception_group: Optional[str] = Query(None),
    benefit_type: Optional[str] = Query(None),
    policy_state: Optional[str] = Query(None),
    language: Optional[str] = Query(None),
    network: Optional[str] = Query(None),
    scenario: Optional[str] = Query("All"),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    all_rows = db.query(models.TriggerGridSheet1Row).all()
    rows = _filter_sheet1(
        db,
        lob=lob,
        exception_group=exception_group,
        benefit_type=benefit_type,
        policy_state=policy_state,
        language=language,
        network=network,
        search=search,
    )

    # Filter visible output groups strictly when a scenario is selected (e.g., Denial)
    visible_groups = (
        SHEET1_OUTPUT_GROUPS
        if not scenario or scenario == "All"
        else [g for g in SHEET1_OUTPUT_GROUPS if g["scenario"] == scenario]
    )

    available_filters = {
        "lobs": sorted({r.line_of_business for r in rows if r.line_of_business}),
        "exception_groups": sorted({r.exception_group_name for r in rows if r.exception_group_name}),
        "benefit_types": sorted({r.benefit_type for r in rows if r.benefit_type}),
        "policy_states": sorted({r.policy_state for r in rows if r.policy_state}),
        "languages": sorted({r.preferred_language for r in rows if r.preferred_language}),
        "networks": sorted({r.rendering_provider_network for r in rows if r.rendering_provider_network}),
    }
    all_options = {
        "lobs": sorted({r.line_of_business for r in all_rows if r.line_of_business}),
        "scenarios": sorted(list(dict.fromkeys(g["scenario"] for g in SHEET1_OUTPUT_GROUPS))),
    }

    return {
        "rows": [_sheet1_row_dict(r) for r in rows],
        "core_columns": SHEET1_CORE_COLUMNS,
        "output_groups": visible_groups,
        "all_output_groups": SHEET1_OUTPUT_GROUPS,
        "available_filters": available_filters,
        "all_options": all_options,
        "total_all": len(all_rows),
        "total_filtered": len(rows),
    }


@app.post("/api/excel/sheet1")
def create_sheet1_row(
    payload: dict,
    actor_role: Optional[str] = Query("Admin"),
    db: Session = Depends(get_db),
):
    _require_admin(actor_role)
    actor, role = _active_actor(actor_role)
    max_order = db.query(models.TriggerGridSheet1Row).count()
    row = models.TriggerGridSheet1Row(
        row_order=max_order + 1,
        line_of_business=str(payload.get("line_of_business", "")).strip(),
        exception_group_name=str(payload.get("exception_group_name", "")).strip(),
        benefit_type=str(payload.get("benefit_type", "")).strip(),
        policy_state=str(payload.get("policy_state", "")).strip(),
        drug_name=str(payload.get("drug_name", "N/A")).strip() or "N/A",
        rendering_provider_network=str(payload.get("rendering_provider_network", "ANY")).strip() or "ANY",
        preferred_language=str(payload.get("preferred_language", "ANY")).strip() or "ANY",
        entity_type=str(payload.get("entity_type", "N/A")).strip() or "N/A",
        request_category=str(payload.get("request_category", "N/A")).strip() or "N/A",
        stacking_appeal_documents=str(payload.get("stacking_appeal_documents", "N/A")).strip() or "N/A",
        outputs_json=json.dumps(payload.get("outputs", {})),
        updated_by=actor,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    log_audit(
        db,
        "SHEET1_ROW_CREATED",
        f"{row.line_of_business} / {row.exception_group_name}",
        f"Added Sheet1 Trigger Grid row #{row.id}",
        actor,
        role,
        "Reviewed",
    )
    return _sheet1_row_dict(row)


@app.put("/api/excel/sheet1/{row_id}")
def update_sheet1_row(
    row_id: int,
    payload: dict,
    actor_role: Optional[str] = Query("Admin"),
    db: Session = Depends(get_db),
):
    _require_admin(actor_role)
    row = db.query(models.TriggerGridSheet1Row).filter_by(id=row_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Sheet1 row not found")
    actor, role = _active_actor(actor_role)
    for col in (
        "line_of_business",
        "exception_group_name",
        "benefit_type",
        "policy_state",
        "drug_name",
        "rendering_provider_network",
        "preferred_language",
        "entity_type",
        "request_category",
        "stacking_appeal_documents",
    ):
        if col in payload:
            setattr(row, col, str(payload[col] or "").strip())
    if "outputs" in payload and isinstance(payload["outputs"], dict):
        merged = json.loads(row.outputs_json or "{}")
        for k, v in payload["outputs"].items():
            merged[k] = str(v or "").strip()
        row.outputs_json = json.dumps(merged)
    row.updated_by = actor
    db.commit()
    db.refresh(row)
    log_audit(
        db,
        "SHEET1_ROW_UPDATED",
        f"{row.line_of_business} / {row.exception_group_name}",
        f"Updated Sheet1 row #{row.id}",
        actor,
        role,
        "Reviewed",
    )
    return _sheet1_row_dict(row)


@app.delete("/api/excel/sheet1/{row_id}")
def delete_sheet1_row(
    row_id: int,
    actor_role: Optional[str] = Query("Admin"),
    db: Session = Depends(get_db),
):
    _require_admin(actor_role)
    row = db.query(models.TriggerGridSheet1Row).filter_by(id=row_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Sheet1 row not found")
    label = f"{row.line_of_business} / {row.exception_group_name}"
    db.delete(row)
    db.commit()
    actor, role = _active_actor(actor_role)
    log_audit(db, "SHEET1_ROW_DELETED", label, f"Deleted Sheet1 row #{row_id}", actor, role)
    return {"deleted": True, "id": row_id}


@app.post("/api/excel/sheet1/upload")
async def upload_sheet1(
    file: UploadFile = File(...),
    mode: str = Form("replace"),
    actor_role: str = Form("Admin"),
    db: Session = Depends(get_db),
):
    _require_admin(actor_role)
    raw_bytes = await file.read()
    fname = (file.filename or "").lower()
    if fname.endswith(".xlsx") or fname.endswith(".xlsm"):
        parsed = parse_workbook_bytes(raw_bytes)
        new_rows = parsed.get("sheet1") or []
    elif fname.endswith(".csv"):
        new_rows = parse_sheet1_csv(raw_bytes)
    else:
        raise HTTPException(status_code=400, detail="Supported formats: .xlsx or .csv")

    if not new_rows:
        raise HTTPException(status_code=400, detail="No valid Sheet1 rows found in the uploaded file.")

    actor, role = _active_actor(actor_role)
    if mode == "replace":
        db.query(models.TriggerGridSheet1Row).delete()
        start_order = 0
    else:
        start_order = db.query(models.TriggerGridSheet1Row).count()

    for idx, r in enumerate(new_rows, start=1):
        db.add(
            models.TriggerGridSheet1Row(
                row_order=start_order + idx,
                line_of_business=r["line_of_business"],
                exception_group_name=r["exception_group_name"],
                benefit_type=r["benefit_type"],
                policy_state=r["policy_state"],
                drug_name=r["drug_name"],
                rendering_provider_network=r["rendering_provider_network"],
                preferred_language=r["preferred_language"],
                entity_type=r["entity_type"],
                request_category=r["request_category"],
                stacking_appeal_documents=r["stacking_appeal_documents"],
                outputs_json=json.dumps(r["outputs"]),
                updated_by=f"{actor} (Upload)",
            )
        )
    db.commit()
    log_audit(
        db,
        "SHEET1_UPLOADED",
        file.filename or "Sheet1",
        f"Mode={mode}, Imported {len(new_rows)} rows into Sheet1 Trigger Grid",
        actor,
        role,
        "Reviewed",
    )
    return {"imported": len(new_rows), "mode": mode}


@app.get("/api/excel/sheet1/export")
def export_sheet1(
    format: str = Query("xlsx"),
    lob: Optional[str] = Query(None),
    exception_group: Optional[str] = Query(None),
    benefit_type: Optional[str] = Query(None),
    policy_state: Optional[str] = Query(None),
    language: Optional[str] = Query(None),
    network: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    actor_role: Optional[str] = Query("Admin"),
    db: Session = Depends(get_db),
):
    rows = _filter_sheet1(db, lob, exception_group, benefit_type, policy_state, language, network, search)
    actor, role = _active_actor(actor_role)
    log_audit(db, "SHEET1_EXPORTED", f"Format={format.upper()}", f"Exported {len(rows)} rows", actor, role)
    if format.lower() == "csv":
        data = export_sheet1_csv(rows)
        return StreamingResponse(
            iter([data]),
            media_type="text/csv",
            headers={"Content-Disposition": "attachment; filename=docuflow_sheet1_trigger_grid.csv"},
        )
    xlsx_bytes = export_sheet1_xlsx(rows)
    return Response(
        content=xlsx_bytes,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": "attachment; filename=docuflow_sheet1_trigger_grid.xlsx"},
    )


@app.get("/api/excel/sheet2")
def get_sheet2(
    lob: Optional[str] = Query(None),
    lob_group: Optional[str] = Query(None),
    letter_type: Optional[str] = Query(None),
    language: Optional[str] = Query(None),
    state: Optional[str] = Query(None),
    trigger: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    all_rows = db.query(models.LetterCatalogSheet2Row).all()
    rows = _filter_sheet2(db, lob, lob_group, letter_type, language, state, trigger, search)

    available_filters = {
        "lobs": sorted({r.lob for r in rows if r.lob}),
        "letter_types": sorted({r.letter_type_status for r in rows if r.letter_type_status}),
        "languages": sorted({r.language for r in rows if r.language}),
        "states": sorted({r.state for r in rows if r.state}),
        "triggers": sorted({r.trigger_required for r in rows if r.trigger_required}),
    }
    lob_counts = {
        "All": len(all_rows),
        "Medicaid": sum(1 for r in all_rows if "medicaid" in (r.lob or "").lower()),
        "Medicare": sum(1 for r in all_rows if "medicare" in (r.lob or "").lower()),
        "DSNP": sum(1 for r in all_rows if "dsnp" in (r.lob or "").lower()),
        "Commercial": sum(1 for r in all_rows if "commercial" in (r.lob or "").lower()),
    }

    return {
        "rows": [_sheet2_row_dict(r) for r in rows],
        "columns": SHEET2_COLUMNS,
        "available_filters": available_filters,
        "lob_counts": lob_counts,
        "total_all": len(all_rows),
        "total_filtered": len(rows),
    }


@app.post("/api/excel/sheet2")
def create_sheet2_row(
    payload: dict,
    actor_role: Optional[str] = Query("Admin"),
    db: Session = Depends(get_db),
):
    _require_admin(actor_role)
    actor, role = _active_actor(actor_role)
    max_order = db.query(models.LetterCatalogSheet2Row).count()
    row = models.LetterCatalogSheet2Row(
        row_order=max_order + 1,
        mvp_letter_name=str(payload.get("mvp_letter_name", "")).strip(),
        lob=str(payload.get("lob", "")).strip(),
        recipient_version=str(payload.get("recipient_version", "")).strip(),
        letter_type_status=str(payload.get("letter_type_status", "")).strip(),
        trigger_required=str(payload.get("trigger_required", "No")).strip(),
        language=str(payload.get("language", "English")).strip(),
        state=str(payload.get("state", "Any")).strip(),
        keyword_rule=str(payload.get("keyword_rule", "")).strip(),
        dropdown_reasons=str(payload.get("dropdown_reasons", "")).strip(),
        md_name_signature=str(payload.get("md_name_signature", "N/A")).strip(),
        reviewed_with_mvp=str(payload.get("reviewed_with_mvp", "")).strip(),
        nlx_letter_name=str(payload.get("nlx_letter_name", "")).strip(),
        notes=str(payload.get("notes", "")).strip(),
        updated_by=actor,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    log_audit(db, "SHEET2_ROW_CREATED", row.mvp_letter_name or f"Row #{row.id}", f"LOB={row.lob}, Status={row.letter_type_status}", actor, role, "Reviewed")
    return _sheet2_row_dict(row)


@app.put("/api/excel/sheet2/{row_id}")
def update_sheet2_row(
    row_id: int,
    payload: dict,
    actor_role: Optional[str] = Query("Admin"),
    db: Session = Depends(get_db),
):
    _require_admin(actor_role)
    row = db.query(models.LetterCatalogSheet2Row).filter_by(id=row_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Sheet2 row not found")
    actor, role = _active_actor(actor_role)
    for col in (
        "mvp_letter_name",
        "lob",
        "recipient_version",
        "letter_type_status",
        "trigger_required",
        "language",
        "state",
        "keyword_rule",
        "dropdown_reasons",
        "md_name_signature",
        "reviewed_with_mvp",
        "nlx_letter_name",
        "notes",
    ):
        if col in payload:
            setattr(row, col, str(payload[col] or "").strip())
    row.updated_by = actor
    db.commit()
    db.refresh(row)
    log_audit(db, "SHEET2_ROW_UPDATED", row.mvp_letter_name or f"Row #{row.id}", f"Updated Sheet2 row #{row.id} (LOB={row.lob})", actor, role, "Reviewed")
    return _sheet2_row_dict(row)


@app.delete("/api/excel/sheet2/{row_id}")
def delete_sheet2_row(
    row_id: int,
    actor_role: Optional[str] = Query("Admin"),
    db: Session = Depends(get_db),
):
    _require_admin(actor_role)
    row = db.query(models.LetterCatalogSheet2Row).filter_by(id=row_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Sheet2 row not found")
    label = row.mvp_letter_name or f"Row #{row_id}"
    db.delete(row)
    db.commit()
    actor, role = _active_actor(actor_role)
    log_audit(db, "SHEET2_ROW_DELETED", label, f"Deleted Sheet2 row #{row_id}", actor, role)
    return {"deleted": True, "id": row_id}


@app.post("/api/excel/sheet2/upload")
async def upload_sheet2(
    file: UploadFile = File(...),
    mode: str = Form("replace"),
    actor_role: str = Form("Admin"),
    db: Session = Depends(get_db),
):
    _require_admin(actor_role)
    raw_bytes = await file.read()
    fname = (file.filename or "").lower()
    if fname.endswith(".xlsx") or fname.endswith(".xlsm"):
        parsed = parse_workbook_bytes(raw_bytes)
        new_rows = parsed.get("sheet2") or []
    elif fname.endswith(".csv"):
        new_rows = parse_sheet2_csv(raw_bytes)
    else:
        raise HTTPException(status_code=400, detail="Supported formats: .xlsx or .csv")

    if not new_rows:
        raise HTTPException(status_code=400, detail="No valid Sheet2 rows found in the uploaded file.")

    actor, role = _active_actor(actor_role)
    if mode == "replace":
        db.query(models.LetterCatalogSheet2Row).delete()
        start_order = 0
    else:
        start_order = db.query(models.LetterCatalogSheet2Row).count()

    for idx, r in enumerate(new_rows, start=1):
        db.add(
            models.LetterCatalogSheet2Row(
                row_order=start_order + idx,
                mvp_letter_name=r["mvp_letter_name"],
                lob=r["lob"],
                recipient_version=r["recipient_version"],
                letter_type_status=r["letter_type_status"],
                trigger_required=r["trigger_required"],
                language=r["language"],
                state=r["state"],
                keyword_rule=r["keyword_rule"],
                dropdown_reasons=r["dropdown_reasons"],
                md_name_signature=r["md_name_signature"],
                reviewed_with_mvp=r["reviewed_with_mvp"],
                nlx_letter_name=r["nlx_letter_name"],
                notes=r["notes"],
                updated_by=f"{actor} (Upload)",
            )
        )
    db.commit()
    log_audit(
        db,
        "SHEET2_UPLOADED",
        file.filename or "Sheet2",
        f"Mode={mode}, Imported {len(new_rows)} rows into Sheet2 Letter Catalog",
        actor,
        role,
        "Reviewed",
    )
    return {"imported": len(new_rows), "mode": mode}


@app.get("/api/excel/sheet2/export")
def export_sheet2(
    format: str = Query("xlsx"),
    lob: Optional[str] = Query(None),
    lob_group: Optional[str] = Query(None),
    letter_type: Optional[str] = Query(None),
    language: Optional[str] = Query(None),
    state: Optional[str] = Query(None),
    trigger: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    actor_role: Optional[str] = Query("Admin"),
    db: Session = Depends(get_db),
):
    rows = _filter_sheet2(db, lob, lob_group, letter_type, language, state, trigger, search)
    actor, role = _active_actor(actor_role)
    log_audit(db, "SHEET2_EXPORTED", f"Format={format.upper()}", f"Exported {len(rows)} rows", actor, role)
    if format.lower() == "csv":
        data = export_sheet2_csv(rows)
        return StreamingResponse(
            iter([data]),
            media_type="text/csv",
            headers={"Content-Disposition": "attachment; filename=docuflow_sheet2_medicare_medicaid_letters.csv"},
        )
    xlsx_bytes = export_sheet2_xlsx(rows)
    return Response(
        content=xlsx_bytes,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": "attachment; filename=docuflow_sheet2_medicare_medicaid_letters.xlsx"},
    )


@app.post("/api/excel/workbook/upload")
async def upload_combined_workbook(
    file: UploadFile = File(...),
    mode: str = Form("replace"),
    actor_role: str = Form("Admin"),
    db: Session = Depends(get_db),
):
    _require_admin(actor_role)
    raw_bytes = await file.read()
    parsed = parse_workbook_bytes(raw_bytes)
    s1_rows = parsed.get("sheet1") or []
    s2_rows = parsed.get("sheet2") or []
    if not s1_rows and not s2_rows:
        raise HTTPException(status_code=400, detail="Uploaded workbook contains no recognizable Sheet1 or Sheet2 data.")

    actor, role = _active_actor(actor_role)
    if s1_rows:
        if mode == "replace":
            db.query(models.TriggerGridSheet1Row).delete()
            start = 0
        else:
            start = db.query(models.TriggerGridSheet1Row).count()
        for idx, r in enumerate(s1_rows, start=1):
            db.add(
                models.TriggerGridSheet1Row(
                    row_order=start + idx,
                    line_of_business=r["line_of_business"],
                    exception_group_name=r["exception_group_name"],
                    benefit_type=r["benefit_type"],
                    policy_state=r["policy_state"],
                    drug_name=r["drug_name"],
                    rendering_provider_network=r["rendering_provider_network"],
                    preferred_language=r["preferred_language"],
                    entity_type=r["entity_type"],
                    request_category=r["request_category"],
                    stacking_appeal_documents=r["stacking_appeal_documents"],
                    outputs_json=json.dumps(r["outputs"]),
                    updated_by=f"{actor} (Workbook Upload)",
                )
            )
    if s2_rows:
        if mode == "replace":
            db.query(models.LetterCatalogSheet2Row).delete()
            start = 0
        else:
            start = db.query(models.LetterCatalogSheet2Row).count()
        for idx, r in enumerate(s2_rows, start=1):
            db.add(
                models.LetterCatalogSheet2Row(
                    row_order=start + idx,
                    mvp_letter_name=r["mvp_letter_name"],
                    lob=r["lob"],
                    recipient_version=r["recipient_version"],
                    letter_type_status=r["letter_type_status"],
                    trigger_required=r["trigger_required"],
                    language=r["language"],
                    state=r["state"],
                    keyword_rule=r["keyword_rule"],
                    dropdown_reasons=r["dropdown_reasons"],
                    md_name_signature=r["md_name_signature"],
                    reviewed_with_mvp=r["reviewed_with_mvp"],
                    nlx_letter_name=r["nlx_letter_name"],
                    notes=r["notes"],
                    updated_by=f"{actor} (Workbook Upload)",
                )
            )
    db.commit()
    log_audit(
        db,
        "WORKBOOK_UPLOADED",
        file.filename or "workbook.xlsx",
        f"Mode={mode}, Sheet1={len(s1_rows)} rows, Sheet2={len(s2_rows)} rows",
        actor,
        role,
        "Reviewed",
    )
    return {"sheet1_imported": len(s1_rows), "sheet2_imported": len(s2_rows), "mode": mode}


@app.get("/api/excel/workbook/export")
def export_combined_workbook(
    actor_role: Optional[str] = Query("Admin"),
    db: Session = Depends(get_db),
):
    s1 = db.query(models.TriggerGridSheet1Row).order_by(models.TriggerGridSheet1Row.row_order.asc(), models.TriggerGridSheet1Row.id.asc()).all()
    s2 = db.query(models.LetterCatalogSheet2Row).order_by(models.LetterCatalogSheet2Row.row_order.asc(), models.LetterCatalogSheet2Row.id.asc()).all()
    xlsx_bytes = export_combined_workbook_xlsx(s1, s2)
    actor, role = _active_actor(actor_role)
    log_audit(db, "WORKBOOK_EXPORTED", "docuflow_complete_workbook.xlsx", f"Sheet1={len(s1)} rows, Sheet2={len(s2)} rows", actor, role)
    return Response(
        content=xlsx_bytes,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": "attachment; filename=docuflow_complete_workbook.xlsx"},
    )


# ---------------------------------------------------------
# Modern Auth, Registration & Admin Authorization (RBAC)
# ---------------------------------------------------------
@app.get("/api/auth/permissions")
def list_permissions():
    return ALL_PERMISSIONS


@app.post("/api/auth/register")
def register_user(payload: dict, db: Session = Depends(get_db)):
    full_name = str(payload.get("full_name", "")).strip()
    email = str(payload.get("email", "")).strip().lower()
    password = str(payload.get("password", ""))
    department = str(payload.get("department", "Compliance Operations")).strip() or "Compliance Operations"
    requested_role = str(payload.get("requested_role", "Viewer")).strip().capitalize()

    if not full_name or not email or len(password) < 6:
        raise HTTPException(
            status_code=400,
            detail="Full name, valid email, and password (min 6 characters) are required.",
        )
    if requested_role not in ("Admin", "Editor", "Viewer"):
        requested_role = "Viewer"

    if db.query(models.UserAccount).filter_by(email=email).first():
        raise HTTPException(status_code=409, detail="An account with this email is already registered.")

    next_num = db.query(models.UserAccount).count() + 1
    code = f"USR-{next_num:03d}"
    user = models.UserAccount(
        user_code=code,
        full_name=full_name,
        email=email,
        department=department,
        password_hash=hash_password(password),
        role="Viewer",
        requested_role=requested_role,
        status="pending",
        permissions_json=json.dumps([]),
        authorized_by="",
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    log_audit(
        db,
        "USER_REGISTERED",
        email,
        f"Requested role: {requested_role} (Pending Admin authorization)",
        full_name,
        "Pending",
        "Pending Review",
    )
    return {
        "message": "Registration submitted! An Admin must authorize your account and assign access before you can sign in.",
        "user": user_to_dict(user),
    }


@app.post("/api/auth/login")
def login_user(payload: dict, db: Session = Depends(get_db)):
    identifier = str(payload.get("identifier") or payload.get("email") or "").strip()
    password = str(payload.get("password", ""))
    if not identifier or not password:
        raise HTTPException(status_code=400, detail="Enter your Email / Admin ID and password.")

    user = (
        db.query(models.UserAccount)
        .filter(
            (models.UserAccount.email == identifier.lower())
            | (models.UserAccount.user_code == identifier.upper())
        )
        .first()
    )
    if not user or not verify_password(password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid Email / Admin ID or password.")

    if user.status == "pending":
        raise HTTPException(
            status_code=403,
            detail="Your account is awaiting Admin authorization. Please contact your Administrator.",
        )
    if user.status == "suspended":
        raise HTTPException(
            status_code=403,
            detail="Your account has been suspended by an Administrator.",
        )

    token = create_session_token(db, user.id)
    log_audit(
        db,
        "USER_SIGNED_IN",
        user.email,
        f"Authenticated with role={user.role} ({user.user_code})",
        user.full_name,
        user.role,
        "Reviewed",
    )
    return {"token": token, "user": user_to_dict(user)}


@app.post("/api/auth/logout")
def logout_user(authorization: Optional[str] = Header(default=None), db: Session = Depends(get_db)):
    if authorization:
        token = authorization.replace("Bearer ", "").replace("bearer ", "").strip()
        db.query(models.UserSession).filter_by(token=token).delete()
        db.commit()
    return {"logged_out": True}


@app.get("/api/auth/session")
def get_session_user(user: models.UserAccount = Depends(require_auth_user)):
    return {"user": user_to_dict(user)}


@app.get("/api/admin/users")
def admin_list_users(
    admin: models.UserAccount = Depends(require_admin_user),
    db: Session = Depends(get_db),
):
    users = db.query(models.UserAccount).order_by(models.UserAccount.id.asc()).all()
    return {"users": [user_to_dict(u) for u in users], "permission_catalog": ALL_PERMISSIONS}


@app.patch("/api/admin/users/{user_id}/authorize")
def admin_authorize_user(
    user_id: int,
    payload: dict,
    admin: models.UserAccount = Depends(require_admin_user),
    db: Session = Depends(get_db),
):
    target = db.query(models.UserAccount).filter_by(id=user_id).first()
    if not target:
        raise HTTPException(status_code=404, detail="User not found.")

    if "status" in payload and payload["status"] in ("pending", "active", "suspended"):
        target.status = payload["status"]
    if "role" in payload and payload["role"] in ("Admin", "Editor", "Viewer"):
        target.role = payload["role"]
    if "permissions" in payload and isinstance(payload["permissions"], list):
        valid = [p for p in payload["permissions"] if p in ALL_PERMISSION_KEYS]
        target.permissions_json = json.dumps(valid)
    elif target.role == "Admin":
        target.permissions_json = json.dumps(ALL_PERMISSION_KEYS)

    target.authorized_by = admin.full_name
    if target.status != "active":
        db.query(models.UserSession).filter_by(user_id=target.id).delete()

    db.commit()
    db.refresh(target)
    log_audit(
        db,
        "USER_AUTHORIZATION_UPDATED",
        target.email,
        f"Status={target.status}, Role={target.role}, Permissions={target.permissions_json}",
        admin.full_name,
        admin.role,
        "Reviewed",
    )
    return {"user": user_to_dict(target)}


@app.delete("/api/admin/users/{user_id}")
def admin_delete_user(
    user_id: int,
    admin: models.UserAccount = Depends(require_admin_user),
    db: Session = Depends(get_db),
):
    target = db.query(models.UserAccount).filter_by(id=user_id).first()
    if not target:
        raise HTTPException(status_code=404, detail="User not found.")
    if target.id == admin.id:
        raise HTTPException(status_code=400, detail="You cannot delete your own active Admin account.")
    email = target.email
    db.query(models.UserSession).filter_by(user_id=target.id).delete()
    db.delete(target)
    db.commit()
    log_audit(db, "USER_DELETED", email, f"Deleted user #{user_id}", admin.full_name, admin.role)
    return {"deleted": True, "id": user_id}


# ---------------------------------------------------------
# Draftable-Style Local Confidential Word Comparison Engine
# ---------------------------------------------------------
@app.post("/api/compare/docx")
async def compare_docx_draftable(
    old_file: UploadFile = File(...),
    new_file: UploadFile = File(...),
    actor_role: Optional[str] = Form("Admin"),
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    old_bytes = await old_file.read()
    new_bytes = await new_file.read()
    result = compute_draftable_comparison(
        old_file.filename or "original.docx",
        old_bytes,
        new_file.filename or "modified.docx",
        new_bytes,
    )
    user = get_optional_user(authorization=authorization, db=db)
    actor = user.full_name if user else "Clara Admin"
    role = user.role if user else (actor_role or "Admin")
    log_audit(
        db,
        "DRAFTABLE_COMPARE_RUN",
        f"{old_file.filename} vs {new_file.filename}",
        f"{result['summary']['delta_percent']}% delta ({result['summary']['additions']} additions, {result['summary']['deletions']} deletions)",
        actor,
        role,
        "Pending Review",
    )
    return result


@app.post("/api/compare/docx-from-text")
def compare_text_draftable(payload: dict):
    old_name = str(payload.get("old_filename", "Original"))
    new_name = str(payload.get("new_filename", "Modified"))
    old_text = str(payload.get("old_text", ""))
    new_text = str(payload.get("new_text", ""))
    return compute_draftable_comparison(
        old_name,
        old_text.encode("utf-8"),
        new_name,
        new_text.encode("utf-8"),
    )


@app.post("/api/compare/export-docx")
def export_draftable_redline_docx(
    payload: dict,
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    tokens = payload.get("tokens")
    old_fn = str(payload.get("old_filename", "Original"))
    new_fn = str(payload.get("new_filename", "Modified"))
    user = get_optional_user(authorization=authorization, db=db)
    author = user.full_name if user else "DOCU-FLOW Reviewer"
    if isinstance(tokens, list) and len(tokens) > 0:
        docx_bytes = export_redline_docx_bytes(tokens, old_fn, new_fn, author)
    else:
        docx_bytes = export_redline_docx_from_html(str(payload.get("redline_html", "")))
    log_audit(
        db,
        "REDLINE_DOCX_EXPORTED",
        f"{old_fn} -> {new_fn}",
        "Exported Word redline (.docx) with native Track Changes",
        author,
        user.role if user else "Admin",
    )
    return Response(
        content=docx_bytes,
        media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        headers={"Content-Disposition": "attachment; filename=redline_comparison.docx"},
    )
