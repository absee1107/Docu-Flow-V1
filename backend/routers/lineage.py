"""
Full traceability lineage graph endpoints:
Template -> Versions -> Comparisons -> Linked Documents -> Tickets -> Work Logs -> Errors.
"""
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Header
from sqlalchemy.orm import Session

from database import get_db
import models
from auth_service import get_optional_user
from audit_utils import log_audit

router = APIRouter(prefix="/api/lineage", tags=["lineage"])


def _actor(authorization: Optional[str], db: Session):
    u = get_optional_user(authorization=authorization, db=db)
    if u:
        return u.full_name, u.role
    return "Clara Admin", "Admin"


def _build_template_lineage(tpl: models.TemplateDocument, db: Session) -> dict:
    versions = (
        db.query(models.DocumentVersion)
        .filter_by(document_id=tpl.id)
        .order_by(models.DocumentVersion.id.asc())
        .all()
    )
    comparisons = (
        db.query(models.VersionComparison)
        .filter_by(document_id=tpl.id)
        .order_by(models.VersionComparison.id.desc())
        .all()
    )
    linked_docs = (
        db.query(models.LinkedDocument)
        .filter_by(template_id=tpl.id)
        .order_by(models.LinkedDocument.id.desc())
        .all()
    )

    ticket_numbers = set()
    for v in versions:
        if v.ticket_number:
            ticket_numbers.add(v.ticket_number.strip())
    for c in comparisons:
        if c.ticket_number:
            ticket_numbers.add(c.ticket_number.strip())
    for d in linked_docs:
        if d.ticket_number:
            ticket_numbers.add(d.ticket_number.strip())

    tickets = []
    ticket_ids = []
    if ticket_numbers:
        tickets = (
            db.query(models.TrackerTicket)
            .filter(models.TrackerTicket.ticket_number.in_(list(ticket_numbers)))
            .all()
        )
        ticket_ids = [t.id for t in tickets]

    work_logs = []
    if ticket_ids:
        work_logs = (
            db.query(models.WorkLog)
            .filter(models.WorkLog.ticket_id.in_(ticket_ids))
            .order_by(models.WorkLog.processed_at.desc())
            .all()
        )

    errors_q = db.query(models.ErrorRecord)
    if ticket_ids:
        errors = (
            errors_q.filter(
                (models.ErrorRecord.template_id == tpl.id)
                | (models.ErrorRecord.ticket_id.in_(ticket_ids))
            )
            .order_by(models.ErrorRecord.detected_at.desc())
            .all()
        )
    else:
        errors = (
            errors_q.filter(models.ErrorRecord.template_id == tpl.id)
            .order_by(models.ErrorRecord.detected_at.desc())
            .all()
        )

    user_map = {u.id: u.name for u in db.query(models.UserProfile).all()}

    return {
        "template": {
            "id": tpl.id,
            "file_name": tpl.file_name,
            "task_category": tpl.task_category,
            "client": tpl.client,
            "scenario_group": tpl.scenario_group,
            "channel": tpl.delivery_channel,
            "lob": tpl.lob,
            "current_version": tpl.current_version,
        },
        "versions": [
            {
                "id": v.id,
                "version": v.version,
                "effective_date": v.effective_date,
                "content_hash": v.content_hash or "",
                "chain_hash": v.chain_hash or "",
                "storage_backend": v.storage_backend or "local",
                "storage_key": v.storage_key or "",
                "size": v.file_size_bytes or 0,
                "legal_hold": bool(v.legal_hold),
                "ticket_number": v.ticket_number or "",
                "created_at": v.created_at.isoformat() if v.created_at else "",
            }
            for v in versions
        ],
        "comparisons": [
            {
                "id": c.id,
                "old_version": c.old_version,
                "new_version": c.new_version,
                "delta_percent": c.delta_percent,
                "audit_status": c.audit_status,
                "ticket_number": c.ticket_number or "",
                "compared_date": c.compared_date,
            }
            for c in comparisons
        ],
        "linked_documents": [
            {
                "id": d.id,
                "file_name": d.file_name,
                "convention_matches": bool(d.convention_matches),
                "ticket_number": d.ticket_number or "",
                "version": d.current_version,
                "created_at": d.created_at.isoformat() if d.created_at else "",
            }
            for d in linked_docs
        ],
        "tickets": [
            {
                "id": t.id,
                "ticket_number": t.ticket_number,
                "title": t.title,
                "status": t.status,
                "assignee_id": t.assignee_id,
                "assignee_name": user_map.get(t.assignee_id, ""),
                "completed_at": t.completed_at.isoformat() if t.completed_at else None,
                "external_url": t.external_url,
            }
            for t in tickets
        ],
        "work_logs": [
            {
                "id": w.id,
                "user_id": w.user_id,
                "user_name": user_map.get(w.user_id, ""),
                "ticket_id": w.ticket_id,
                "action_type": w.action_type,
                "duration_minutes": w.duration_minutes,
                "processed_at": w.processed_at.isoformat() if w.processed_at else "",
            }
            for w in work_logs
        ],
        "errors": [
            {
                "id": e.id,
                "error_type": e.error_type,
                "severity": e.severity,
                "description": e.description,
                "resolved": bool(e.resolved_at),
                "detected_at": e.detected_at.isoformat() if e.detected_at else "",
            }
            for e in errors
        ],
    }


@router.get("/template/{template_id}")
def get_template_lineage(
    template_id: int,
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    tpl = db.query(models.TemplateDocument).filter_by(id=template_id).first()
    if not tpl:
        raise HTTPException(status_code=404, detail="Template not found.")
    lineage = _build_template_lineage(tpl, db)
    actor, role = _actor(authorization, db)
    log_audit(db, "LINEAGE_VIEWED", tpl.file_name, f"Viewed template #{template_id} lineage graph", actor, role)
    return lineage


@router.get("/document/{linked_document_id}")
def get_document_lineage(
    linked_document_id: int,
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    doc = db.query(models.LinkedDocument).filter_by(id=linked_document_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Linked document not found.")
    tpl = db.query(models.TemplateDocument).filter_by(id=doc.template_id).first()
    if not tpl:
        raise HTTPException(status_code=404, detail="Parent template not found.")
    lineage = _build_template_lineage(tpl, db)
    actor, role = _actor(authorization, db)
    log_audit(db, "LINEAGE_VIEWED", doc.file_name, f"Viewed linked doc #{linked_document_id} lineage", actor, role)
    return {
        "document": {
            "id": doc.id,
            "file_name": doc.file_name,
            "convention_matches": bool(doc.convention_matches),
            "version": doc.current_version,
            "ticket_number": doc.ticket_number or "",
        },
        **lineage,
    }


@router.get("/registry")
def unified_registry(
    search: Optional[str] = Query(None),
    client: Optional[str] = Query(None),
    task_category: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    tq = db.query(models.TemplateDocument)
    dq = db.query(models.LinkedDocument)
    if client and client != "All":
        tq = tq.filter(models.TemplateDocument.client == client)
        dq = dq.filter(models.LinkedDocument.client == client)
    if task_category and task_category != "All":
        tq = tq.filter(models.TemplateDocument.task_category == task_category)
    if search and search.strip():
        like = f"%{search.strip()}%"
        tq = tq.filter(models.TemplateDocument.file_name.ilike(like))
        dq = dq.filter(models.LinkedDocument.file_name.ilike(like))

    tpl_map = {t.id: t for t in db.query(models.TemplateDocument).all()}
    items = []
    for t in tq.all():
        items.append({
            "type": "template",
            "id": t.id,
            "file_name": t.file_name,
            "client": t.client,
            "task_category": t.task_category,
            "scenario_group": t.scenario_group,
            "channel": t.delivery_channel,
            "version": t.current_version,
        })
    for d in dq.all():
        parent = tpl_map.get(d.template_id)
        if task_category and task_category != "All" and (not parent or parent.task_category != task_category):
            continue
        items.append({
            "type": "linked_document",
            "id": d.id,
            "template_id": d.template_id,
            "file_name": d.file_name,
            "client": d.client,
            "task_category": parent.task_category if parent else "",
            "scenario_group": d.scenario_group,
            "channel": d.delivery_channel,
            "version": d.current_version,
            "convention_matches": bool(d.convention_matches),
        })
    return {"total": len(items), "items": items}
