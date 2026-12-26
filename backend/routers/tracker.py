"""
Admin-only live tracker endpoints backed by data/tracker.xlsx.
Protected by real Bearer token auth (require_admin_user).
"""
from datetime import datetime
from typing import Any, Dict

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from database import get_db
import models
from auth_service import require_admin_user
from audit_utils import log_audit
import tracker_file
from tracker_file import SHEET_TICKETS, SHEET_ERRORS

router = APIRouter(prefix="/api/performance/tracker", tags=["tracker-file"])


class RowPatch(BaseModel):
    patch: Dict[str, Any]


@router.get("/file")
def tracker_file_meta(
    admin: models.UserAccount = Depends(require_admin_user),
    db: Session = Depends(get_db),
):
    log_audit(db, "TRACKER_FILE_VIEWED", "data/tracker.xlsx", "Opened live tracker metadata", admin.full_name, admin.role)
    return tracker_file.file_metadata()


@router.get("/sheets/{sheet}")
def get_sheet(
    sheet: str,
    admin: models.UserAccount = Depends(require_admin_user),
    db: Session = Depends(get_db),
):
    if sheet not in (SHEET_TICKETS, SHEET_ERRORS):
        raise HTTPException(status_code=404, detail="Unknown sheet.")
    log_audit(db, "TRACKER_SHEET_VIEWED", sheet, "Viewed live tracker sheet", admin.full_name, admin.role)
    return {"sheet": sheet, "rows": tracker_file.read_sheet(sheet)}


@router.post("/sheets/{sheet}/rows")
def add_row(
    sheet: str,
    payload: Dict[str, Any],
    admin: models.UserAccount = Depends(require_admin_user),
    db: Session = Depends(get_db),
):
    if sheet not in (SHEET_TICKETS, SHEET_ERRORS):
        raise HTTPException(status_code=404, detail="Unknown sheet.")
    try:
        row = tracker_file.append_row(sheet, payload)
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))
    log_audit(db, "TRACKER_ROW_CREATED", f"{sheet}#{row.get('_row_id')}", str(payload)[:400], admin.full_name, admin.role, "Reviewed")
    return row


@router.patch("/sheets/{sheet}/rows/{row_id}")
def edit_row(
    sheet: str,
    row_id: int,
    payload: RowPatch,
    admin: models.UserAccount = Depends(require_admin_user),
    db: Session = Depends(get_db),
):
    if sheet not in (SHEET_TICKETS, SHEET_ERRORS):
        raise HTTPException(status_code=404, detail="Unknown sheet.")
    try:
        row = tracker_file.update_row(sheet, row_id, payload.patch)
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))
    if not row:
        raise HTTPException(status_code=404, detail="Row not found.")
    log_audit(db, "TRACKER_ROW_UPDATED", f"{sheet}#{row_id}", str(payload.patch)[:400], admin.full_name, admin.role, "Reviewed")
    return row


@router.delete("/sheets/{sheet}/rows/{row_id}")
def remove_row(
    sheet: str,
    row_id: int,
    admin: models.UserAccount = Depends(require_admin_user),
    db: Session = Depends(get_db),
):
    if sheet not in (SHEET_TICKETS, SHEET_ERRORS):
        raise HTTPException(status_code=404, detail="Unknown sheet.")
    if not tracker_file.delete_row(sheet, row_id):
        raise HTTPException(status_code=404, detail="Row not found.")
    log_audit(db, "TRACKER_ROW_DELETED", f"{sheet}#{row_id}", "Deleted tracker row", admin.full_name, admin.role)
    return {"status": "deleted"}


@router.post("/sync")
def sync_from_file(
    admin: models.UserAccount = Depends(require_admin_user),
    db: Session = Depends(get_db),
):
    tickets = tracker_file.read_sheet(SHEET_TICKETS)
    errors = tracker_file.read_sheet(SHEET_ERRORS)

    def _get_or_create_user(name: str) -> models.UserProfile:
        clean = (name or "").strip() or "Clara Admin"
        u = db.query(models.UserProfile).filter_by(name=clean).first()
        if not u:
            u = models.UserProfile(
                name=clean,
                role="Ops User",
                team="Compliance Ops",
                email=f"{clean.lower().replace(' ', '.')}@docuflow.local",
            )
            db.add(u)
            db.commit()
            db.refresh(u)
        return u

    t_created = t_updated = e_created = e_updated = 0

    for t in tickets:
        tnum = str(t.get("ticket_number") or "").strip()
        if not tnum:
            continue
        assignee = _get_or_create_user(t.get("assignee", ""))
        existing = db.query(models.TrackerTicket).filter_by(ticket_number=tnum).first()
        try:
            created_at = datetime.fromisoformat(t["created_at"]) if t.get("created_at") else datetime.utcnow()
            due = datetime.fromisoformat(t["due_date"]) if t.get("due_date") else None
            completed = datetime.fromisoformat(t["completed_at"]) if t.get("completed_at") else None
        except Exception:
            created_at, due, completed = datetime.utcnow(), None, None

        if existing:
            existing.assignee_id = assignee.id
            existing.status = t.get("status") or existing.status
            existing.priority = t.get("priority") or existing.priority
            existing.task_category = t.get("task_category") or existing.task_category
            existing.client = t.get("client") or existing.client
            existing.scenario_group = t.get("scenario_group") or existing.scenario_group
            existing.created_at = created_at
            existing.due_date = due
            existing.completed_at = completed
            existing.external_url = t.get("external_url") or existing.external_url
            t_updated += 1
        else:
            db.add(
                models.TrackerTicket(
                    ticket_number=tnum,
                    tracker_source="TrackerFile",
                    title=f"{t.get('task_category', '')} for {t.get('client', '')}",
                    assignee_id=assignee.id,
                    status=t.get("status") or "Open",
                    priority=t.get("priority") or "Medium",
                    task_category=t.get("task_category") or "",
                    client=t.get("client") or "",
                    scenario_group=t.get("scenario_group") or "",
                    created_at=created_at,
                    due_date=due,
                    completed_at=completed,
                    external_url=t.get("external_url") or "",
                )
            )
            t_created += 1

    db.commit()

    for e in errors:
        assignee = _get_or_create_user(e.get("assignee", ""))
        ticket = db.query(models.TrackerTicket).filter_by(ticket_number=e.get("ticket_number", "")).first()
        try:
            detected = datetime.fromisoformat(e["detected_at"]) if e.get("detected_at") else datetime.utcnow()
            resolved = datetime.fromisoformat(e["resolved_at"]) if e.get("resolved_at") else None
        except Exception:
            detected, resolved = datetime.utcnow(), None

        existing = (
            db.query(models.ErrorRecord)
            .filter_by(user_id=assignee.id, error_type=e.get("error_type") or "Other")
            .filter(models.ErrorRecord.detected_at == detected)
            .first()
        )
        if existing:
            existing.severity = e.get("severity") or existing.severity
            existing.description = e.get("description") or existing.description
            existing.resolved_at = resolved
            e_updated += 1
        else:
            db.add(
                models.ErrorRecord(
                    user_id=assignee.id,
                    ticket_id=ticket.id if ticket else None,
                    error_type=e.get("error_type") or "Other",
                    severity=e.get("severity") or "Medium",
                    description=e.get("description") or "",
                    detected_at=detected,
                    resolved_at=resolved,
                    resolved_by_id=assignee.id if resolved else None,
                )
            )
            e_created += 1

    db.commit()
    result = {
        "tickets_created": t_created,
        "tickets_updated": t_updated,
        "errors_created": e_created,
        "errors_updated": e_updated,
        "file_hash": tracker_file.get_file_hash(),
        "synced_at": datetime.utcnow().isoformat(),
    }
    log_audit(db, "TRACKER_FILE_SYNCED", "data/tracker.xlsx", str(result), admin.full_name, admin.role, "Reviewed")
    return result
