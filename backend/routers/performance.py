from collections import defaultdict
from datetime import datetime
from typing import List, Optional, Dict

from fastapi import APIRouter, Depends, HTTPException, Query, Header
from sqlalchemy.orm import Session

from database import get_db
import models
import schemas
from tracker_connector import sync_tracker
from auth_service import get_optional_user
from audit_utils import log_audit
from scheduler import get_scheduler_status

router = APIRouter(prefix="/api", tags=["performance"])


def _actor(authorization: Optional[str], db: Session):
    u = get_optional_user(authorization=authorization, db=db)
    if u:
        return u.full_name, u.role
    return "Clara Admin", "Admin"


def _month_bounds(month_str: str):
    try:
        year, month = map(int, month_str.split("-"))
        start = datetime(year, month, 1)
        end = datetime(year + 1, 1, 1) if month == 12 else datetime(year, month + 1, 1)
        return start, end
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid month format. Use YYYY-MM.")


@router.get("/performance/users", response_model=List[schemas.UserProfileOut])
def list_performance_users(db: Session = Depends(get_db)):
    return db.query(models.UserProfile).filter_by(active=True).order_by(models.UserProfile.id.asc()).all()


@router.get("/performance/monthly", response_model=schemas.MonthlyPerformanceOut)
def monthly_metrics(
    month: Optional[str] = Query(None),
    user_id: Optional[int] = Query(None),
    client: Optional[str] = Query(None),
    task_category: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    month_str = month or datetime.utcnow().strftime("%Y-%m")
    start, end = _month_bounds(month_str)

    users_q = db.query(models.UserProfile).filter_by(active=True)
    if user_id:
        users_q = users_q.filter_by(id=user_id)
    users = users_q.order_by(models.UserProfile.id.asc()).all()

    tickets_q = db.query(models.TrackerTicket).filter(
        models.TrackerTicket.created_at >= start,
        models.TrackerTicket.created_at < end,
    )
    if client and client != "All":
        tickets_q = tickets_q.filter(models.TrackerTicket.client == client)
    if task_category and task_category != "All":
        tickets_q = tickets_q.filter(models.TrackerTicket.task_category == task_category)
    tickets = tickets_q.all()

    work_logs = db.query(models.WorkLog).filter(
        models.WorkLog.processed_at >= start,
        models.WorkLog.processed_at < end,
    ).all()

    errors = db.query(models.ErrorRecord).filter(
        models.ErrorRecord.detected_at >= start,
        models.ErrorRecord.detected_at < end,
    ).all()

    tickets_by_user: Dict[int, List[models.TrackerTicket]] = defaultdict(list)
    for t in tickets:
        if t.assignee_id:
            tickets_by_user[t.assignee_id].append(t)

    work_by_user: Dict[int, List[models.WorkLog]] = defaultdict(list)
    for w in work_logs:
        work_by_user[w.user_id].append(w)

    errors_by_user: Dict[int, List[models.ErrorRecord]] = defaultdict(list)
    for e in errors:
        errors_by_user[e.user_id].append(e)

    user_metrics: List[schemas.UserMonthlyMetric] = []
    for u in users:
        ut = tickets_by_user.get(u.id, [])
        uw = work_by_user.get(u.id, [])
        ue = errors_by_user.get(u.id, [])

        completed = [t for t in ut if t.status == "Completed"]
        open_t = [t for t in ut if t.status == "Open"]
        inprog = [t for t in ut if t.status == "In Progress"]
        blocked = [t for t in ut if t.status == "Blocked"]
        reopened = [t for t in ut if t.status == "Reopened"]

        total_minutes = sum(w.duration_minutes or 0 for w in uw)
        avg_minutes = round(total_minutes / len(completed), 1) if completed else 0.0

        errors_by_type: Dict[str, int] = defaultdict(int)
        for e in ue:
            errors_by_type[e.error_type or "Other"] += 1
        resolved = sum(1 for e in ue if e.resolved_at)
        open_err = len(ue) - resolved
        error_rate = round((len(ue) / len(completed)) * 100, 1) if completed else 0.0

        on_time = sum(1 for t in completed if t.completed_at and t.due_date and t.completed_at <= t.due_date)
        on_time_pct = round((on_time / len(completed)) * 100, 1) if completed else 0.0

        user_metrics.append(
            schemas.UserMonthlyMetric(
                user_id=u.id,
                user_name=u.name,
                role=u.role,
                tickets_completed=len(completed),
                tickets_open=len(open_t),
                tickets_in_progress=len(inprog),
                tickets_blocked=len(blocked),
                tickets_reopened=len(reopened),
                total_work_minutes=total_minutes,
                avg_work_minutes_per_ticket=avg_minutes,
                errors_total=len(ue),
                errors_by_type=dict(errors_by_type),
                errors_resolved=resolved,
                errors_open=open_err,
                error_rate_percent=error_rate,
                on_time_completion_percent=on_time_pct,
            )
        )

    team_totals = {
        "tickets_completed": sum(m.tickets_completed for m in user_metrics),
        "tickets_open": sum(m.tickets_open for m in user_metrics),
        "tickets_in_progress": sum(m.tickets_in_progress for m in user_metrics),
        "tickets_blocked": sum(m.tickets_blocked for m in user_metrics),
        "errors_total": sum(m.errors_total for m in user_metrics),
        "errors_open": sum(m.errors_open for m in user_metrics),
        "total_work_minutes": sum(m.total_work_minutes for m in user_metrics),
        "avg_error_rate_percent": (
            round(sum(m.error_rate_percent for m in user_metrics) / len(user_metrics), 1)
            if user_metrics
            else 0.0
        ),
    }

    return {"month": month_str, "users": user_metrics, "team_totals": team_totals}


@router.get("/performance/trend", response_model=List[schemas.TrendPoint])
def trend_metrics(
    months: int = Query(6, ge=1, le=24),
    user_id: Optional[int] = Query(None),
    db: Session = Depends(get_db),
):
    now = datetime.utcnow()
    users_q = db.query(models.UserProfile).filter_by(active=True)
    if user_id:
        users_q = users_q.filter_by(id=user_id)
    users = users_q.order_by(models.UserProfile.id.asc()).all()

    result: List[schemas.TrendPoint] = []
    for offset in range(months - 1, -1, -1):
        y, m = now.year, now.month - offset
        while m <= 0:
            m += 12
            y -= 1
        month_str = f"{y:04d}-{m:02d}"
        start = datetime(y, m, 1)
        end = datetime(y + 1, 1, 1) if m == 12 else datetime(y, m + 1, 1)

        for u in users:
            tickets = db.query(models.TrackerTicket).filter(
                models.TrackerTicket.assignee_id == u.id,
                models.TrackerTicket.created_at >= start,
                models.TrackerTicket.created_at < end,
            ).all()
            completed = [t for t in tickets if t.status == "Completed"]
            errors = db.query(models.ErrorRecord).filter(
                models.ErrorRecord.user_id == u.id,
                models.ErrorRecord.detected_at >= start,
                models.ErrorRecord.detected_at < end,
            ).all()
            work = db.query(models.WorkLog).filter(
                models.WorkLog.user_id == u.id,
                models.WorkLog.processed_at >= start,
                models.WorkLog.processed_at < end,
            ).all()
            rate = round((len(errors) / len(completed)) * 100, 1) if completed else 0.0
            result.append(
                schemas.TrendPoint(
                    month=month_str,
                    user_id=u.id,
                    user_name=u.name,
                    tickets_completed=len(completed),
                    errors_total=len(errors),
                    error_rate_percent=rate,
                    work_minutes=sum(w.duration_minutes or 0 for w in work),
                )
            )
    return result


@router.get("/performance/tickets", response_model=List[schemas.TrackerTicketOut])
def list_tickets(
    user_id: Optional[int] = Query(None),
    month: Optional[str] = Query(None),
    status: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    q = db.query(models.TrackerTicket)
    if user_id:
        q = q.filter(models.TrackerTicket.assignee_id == user_id)
    if month:
        start, end = _month_bounds(month)
        q = q.filter(models.TrackerTicket.created_at >= start, models.TrackerTicket.created_at < end)
    if status and status != "All":
        q = q.filter(models.TrackerTicket.status == status)
    if search and search.strip():
        like = f"%{search.strip()}%"
        q = q.filter(
            (models.TrackerTicket.ticket_number.ilike(like))
            | (models.TrackerTicket.title.ilike(like))
            | (models.TrackerTicket.client.ilike(like))
        )
    rows = q.order_by(models.TrackerTicket.created_at.desc()).limit(500).all()
    user_map = {u.id: u.name for u in db.query(models.UserProfile).all()}
    return [
        {
            "id": t.id,
            "ticket_number": t.ticket_number,
            "tracker_source": t.tracker_source,
            "title": t.title,
            "assignee_id": t.assignee_id,
            "assignee_name": user_map.get(t.assignee_id, "Unassigned"),
            "status": t.status,
            "priority": t.priority,
            "task_category": t.task_category,
            "client": t.client,
            "scenario_group": t.scenario_group,
            "created_at": t.created_at,
            "completed_at": t.completed_at,
            "due_date": t.due_date,
            "external_url": t.external_url,
        }
        for t in rows
    ]


@router.get("/performance/errors", response_model=List[schemas.ErrorRecordOut])
def list_errors(
    user_id: Optional[int] = Query(None),
    month: Optional[str] = Query(None),
    severity: Optional[str] = Query(None),
    resolved: Optional[bool] = Query(None),
    db: Session = Depends(get_db),
):
    q = db.query(models.ErrorRecord)
    if user_id:
        q = q.filter(models.ErrorRecord.user_id == user_id)
    if month:
        start, end = _month_bounds(month)
        q = q.filter(models.ErrorRecord.detected_at >= start, models.ErrorRecord.detected_at < end)
    if severity and severity != "All":
        q = q.filter(models.ErrorRecord.severity == severity)
    if resolved is not None:
        q = q.filter(models.ErrorRecord.resolved_at.isnot(None) if resolved else models.ErrorRecord.resolved_at.is_(None))
    rows = q.order_by(models.ErrorRecord.detected_at.desc()).limit(300).all()
    user_map = {u.id: u.name for u in db.query(models.UserProfile).all()}
    ticket_map = {t.id: t.ticket_number for t in db.query(models.TrackerTicket).all()}
    return [
        {
            "id": e.id,
            "user_id": e.user_id,
            "user_name": user_map.get(e.user_id, ""),
            "ticket_id": e.ticket_id,
            "ticket_number": ticket_map.get(e.ticket_id, ""),
            "error_type": e.error_type,
            "severity": e.severity,
            "description": e.description,
            "detected_at": e.detected_at,
            "resolved_at": e.resolved_at,
            "resolved_by_id": e.resolved_by_id,
        }
        for e in rows
    ]


@router.post("/performance/errors", response_model=schemas.ErrorRecordOut)
def create_error(
    payload: schemas.ErrorRecordCreate,
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    user = db.query(models.UserProfile).filter_by(id=payload.user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found.")
    err = models.ErrorRecord(
        user_id=payload.user_id,
        ticket_id=payload.ticket_id,
        template_id=payload.template_id,
        error_type=payload.error_type,
        severity=payload.severity,
        description=payload.description,
    )
    db.add(err)
    db.commit()
    db.refresh(err)
    actor, role = _actor(authorization, db)
    log_audit(db, "ERROR_LOGGED", f"{user.name}", f"{payload.error_type} ({payload.severity}): {payload.description}", actor, role, "Pending Review")
    return {
        "id": err.id,
        "user_id": err.user_id,
        "user_name": user.name,
        "ticket_id": err.ticket_id,
        "ticket_number": "",
        "error_type": err.error_type,
        "severity": err.severity,
        "description": err.description,
        "detected_at": err.detected_at,
        "resolved_at": err.resolved_at,
        "resolved_by_id": err.resolved_by_id,
    }


@router.patch("/performance/errors/{error_id}/resolve", response_model=schemas.ErrorRecordOut)
def resolve_error(
    error_id: int,
    resolved_by_id: Optional[int] = Query(None),
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    err = db.query(models.ErrorRecord).filter_by(id=error_id).first()
    if not err:
        raise HTTPException(status_code=404, detail="Error record not found.")
    err.resolved_at = datetime.utcnow()
    err.resolved_by_id = resolved_by_id or err.user_id
    db.commit()
    db.refresh(err)
    user = db.query(models.UserProfile).filter_by(id=err.user_id).first()
    actor, role = _actor(authorization, db)
    log_audit(db, "ERROR_RESOLVED", f"Error #{error_id}", f"Resolved {err.error_type} error", actor, role, "Reviewed")
    return {
        "id": err.id,
        "user_id": err.user_id,
        "user_name": user.name if user else "",
        "ticket_id": err.ticket_id,
        "ticket_number": "",
        "error_type": err.error_type,
        "severity": err.severity,
        "description": err.description,
        "detected_at": err.detected_at,
        "resolved_at": err.resolved_at,
        "resolved_by_id": err.resolved_by_id,
    }


@router.post("/performance/sync", response_model=schemas.TrackerSyncResult)
def trigger_sync(
    payload: schemas.TrackerSyncRequest,
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    since = None
    if payload.since:
        try:
            since = datetime.fromisoformat(payload.since)
        except Exception:
            raise HTTPException(status_code=400, detail="Invalid since date. Use ISO format.")
    result = sync_tracker(db, source=payload.source, since=since)
    actor, role = _actor(authorization, db)
    log_audit(db, "TRACKER_SYNCED", payload.source, result.get("message", ""), actor, role)
    return result


@router.get("/performance/sync-logs", response_model=List[schemas.TrackerSyncLogOut])
def list_sync_logs(db: Session = Depends(get_db)):
    return db.query(models.TrackerSyncLog).order_by(models.TrackerSyncLog.id.desc()).limit(50).all()


@router.get("/performance/scheduler/status")
def scheduler_status():
    return get_scheduler_status()


@router.get("/tickets/{ticket_number}/timeline")
def ticket_timeline(ticket_number: str, db: Session = Depends(get_db)):
    ticket = db.query(models.TrackerTicket).filter_by(ticket_number=ticket_number).first()
    if not ticket:
        raise HTTPException(status_code=404, detail="Ticket not found.")
    work_logs = db.query(models.WorkLog).filter_by(ticket_id=ticket.id).order_by(models.WorkLog.processed_at.desc()).all()
    errors = db.query(models.ErrorRecord).filter_by(ticket_id=ticket.id).order_by(models.ErrorRecord.detected_at.desc()).all()
    comps = db.query(models.VersionComparison).filter_by(ticket_number=ticket_number).all()
    docs = db.query(models.LinkedDocument).filter_by(ticket_number=ticket_number).all()
    return {
        "ticket": {
            "ticket_number": ticket.ticket_number,
            "title": ticket.title,
            "status": ticket.status,
            "client": ticket.client,
            "task_category": ticket.task_category,
            "external_url": ticket.external_url,
        },
        "work_logs": [{"id": w.id, "action_type": w.action_type, "duration_minutes": w.duration_minutes, "processed_at": w.processed_at.isoformat(), "notes": w.notes} for w in work_logs],
        "errors": [{"id": e.id, "error_type": e.error_type, "severity": e.severity, "description": e.description, "resolved": bool(e.resolved_at)} for e in errors],
        "comparisons": [{"id": c.id, "document_name": c.document_name, "delta_percent": c.delta_percent} for c in comps],
        "linked_documents": [{"id": d.id, "file_name": d.file_name, "convention_matches": d.convention_matches} for d in docs],
    }
