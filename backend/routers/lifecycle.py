"""
Storage Lifecycle & Retention endpoints:
- Retention policies CRUD (Admin updates)
- Run lifecycle tiering pass (Admin)
- Storage usage breakdown by task category
- Two-person Purge Approval workflow (requester != approver)
"""
from collections import defaultdict
from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from database import get_db
import models
from azure_storage import get_storage
from lifecycle_worker import run_lifecycle_pass
from auth_service import require_auth_user, require_admin_user
from audit_utils import log_audit

router = APIRouter(prefix="/api/lifecycle", tags=["lifecycle"])


class PolicyPatch(BaseModel):
    active_days: Optional[int] = None
    archive_days: Optional[int] = None
    retain_days: Optional[int] = None
    legal_hold_default: Optional[bool] = None


class PurgeRequestBody(BaseModel):
    document_version_id: int
    reason: str = ""


@router.get("/policies")
def list_policies(db: Session = Depends(get_db)):
    rows = db.query(models.RetentionPolicy).order_by(models.RetentionPolicy.task_category.asc()).all()
    return [
        {
            "id": p.id,
            "task_category": p.task_category,
            "active_days": p.active_days,
            "archive_days": p.archive_days,
            "retain_days": p.retain_days,
            "legal_hold_default": bool(p.legal_hold_default),
        }
        for p in rows
    ]


@router.patch("/policies/{policy_id}")
def update_policy(
    policy_id: int,
    payload: PolicyPatch,
    admin: models.UserAccount = Depends(require_admin_user),
    db: Session = Depends(get_db),
):
    p = db.query(models.RetentionPolicy).filter_by(id=policy_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Retention policy not found.")
    if payload.active_days is not None:
        if payload.active_days < 0:
            raise HTTPException(status_code=400, detail="active_days must be >= 0.")
        p.active_days = payload.active_days
    if payload.archive_days is not None:
        p.archive_days = payload.archive_days
    if payload.retain_days is not None:
        p.retain_days = payload.retain_days
    if payload.legal_hold_default is not None:
        p.legal_hold_default = payload.legal_hold_default
    db.commit()
    db.refresh(p)
    log_audit(
        db,
        "RETENTION_POLICY_UPDATED",
        p.task_category,
        f"active={p.active_days}, archive={p.archive_days}, retain={p.retain_days}, hold={p.legal_hold_default}",
        admin.full_name,
        admin.role,
        "Reviewed",
    )
    return {
        "id": p.id,
        "task_category": p.task_category,
        "active_days": p.active_days,
        "archive_days": p.archive_days,
        "retain_days": p.retain_days,
        "legal_hold_default": bool(p.legal_hold_default),
    }


@router.post("/run")
def trigger_lifecycle(
    admin: models.UserAccount = Depends(require_admin_user),
    db: Session = Depends(get_db),
):
    summary = run_lifecycle_pass(db)
    log_audit(
        db,
        "LIFECYCLE_RUN",
        summary["backend"],
        f"cool={summary['moved_to_cool']}, archive={summary['moved_to_archive']}, hold={summary['skipped_legal_hold']}",
        admin.full_name,
        admin.role,
        "Reviewed",
    )
    return summary


@router.get("/storage-usage")
def storage_usage(db: Session = Depends(get_db)):
    storage = get_storage()
    templates = {t.id: t for t in db.query(models.TemplateDocument).all()}
    versions = db.query(models.DocumentVersion).all()

    by_cat_bytes = defaultdict(int)
    by_cat_count = defaultdict(int)
    total_bytes = 0
    for v in versions:
        tpl = templates.get(v.document_id)
        cat = tpl.task_category if tpl else "Other Items"
        sz = int(v.file_size_bytes or len((v.raw_content or "").encode("utf-8")))
        by_cat_bytes[cat] += sz
        by_cat_count[cat] += 1
        total_bytes += sz

    by_category = [
        {
            "task_category": cat,
            "bytes": by_cat_bytes[cat],
            "megabytes": round(by_cat_bytes[cat] / (1024 * 1024), 4),
            "versions": by_cat_count[cat],
            "percent": round((by_cat_bytes[cat] / total_bytes) * 100, 1) if total_bytes else 0.0,
        }
        for cat in sorted(by_cat_bytes.keys())
    ]

    pending_purges = db.query(models.PendingPurge).filter_by(status="Pending").count()
    policies_count = db.query(models.RetentionPolicy).count()

    return {
        "backend": storage.name,
        "backend_label": "Azure Blob" if storage.name == "azure" else "Local Vault",
        "total_bytes": total_bytes,
        "total_megabytes": round(total_bytes / (1024 * 1024), 4),
        "categories_count": len(by_category),
        "pending_purges_count": pending_purges,
        "policies_count": policies_count,
        "by_category": by_category,
    }


@router.post("/purge/request")
def request_purge(
    payload: PurgeRequestBody,
    user: models.UserAccount = Depends(require_auth_user),
    db: Session = Depends(get_db),
):
    v = db.query(models.DocumentVersion).filter_by(id=payload.document_version_id).first()
    if not v:
        raise HTTPException(status_code=404, detail="Document version not found.")
    if v.legal_hold:
        raise HTTPException(status_code=400, detail="Cannot request purge: version is under Legal Hold.")

    req = models.PendingPurge(
        document_version_id=v.id,
        requested_by_id=user.id,
        reason=payload.reason.strip(),
        status="Pending",
    )
    db.add(req)
    db.commit()
    db.refresh(req)

    log_audit(
        db,
        "PURGE_REQUESTED",
        f"Version #{v.id} ({v.version})",
        f"Requested by {user.full_name}: {req.reason}",
        user.full_name,
        user.role,
        "Pending Review",
    )
    return {
        "id": req.id,
        "document_version_id": req.document_version_id,
        "requested_by_id": req.requested_by_id,
        "requested_by_name": user.full_name,
        "reason": req.reason,
        "status": req.status,
        "requested_at": req.requested_at.isoformat(),
    }


@router.get("/purge/pending")
def list_pending_purges(
    admin: models.UserAccount = Depends(require_admin_user),
    db: Session = Depends(get_db),
):
    rows = db.query(models.PendingPurge).order_by(models.PendingPurge.id.desc()).all()
    users = {u.id: u.full_name for u in db.query(models.UserAccount).all()}
    versions = {v.id: v for v in db.query(models.DocumentVersion).all()}
    templates = {t.id: t for t in db.query(models.TemplateDocument).all()}

    result = []
    for r in rows:
        v = versions.get(r.document_version_id)
        tpl = templates.get(v.document_id) if v else None
        result.append({
            "id": r.id,
            "document_version_id": r.document_version_id,
            "file_name": tpl.file_name if tpl else "",
            "version": v.version if v else "",
            "requested_by_id": r.requested_by_id,
            "requested_by_name": users.get(r.requested_by_id, ""),
            "requested_at": r.requested_at.isoformat() if r.requested_at else "",
            "reason": r.reason,
            "status": r.status,
            "approved_by_id": r.approved_by_id,
            "approved_by_name": users.get(r.approved_by_id, "") if r.approved_by_id else "",
            "approved_at": r.approved_at.isoformat() if r.approved_at else None,
        })
    return result


@router.post("/purge/{purge_id}/approve")
def approve_purge(
    purge_id: int,
    admin: models.UserAccount = Depends(require_admin_user),
    db: Session = Depends(get_db),
):
    req = db.query(models.PendingPurge).filter_by(id=purge_id).first()
    if not req:
        raise HTTPException(status_code=404, detail="Purge request not found.")
    if req.status != "Pending":
        raise HTTPException(status_code=400, detail=f"Purge request already {req.status}.")
    if req.requested_by_id == admin.id:
        raise HTTPException(
            status_code=403,
            detail="Two-person rule violation: approver cannot be the same user who requested the purge.",
        )

    v = db.query(models.DocumentVersion).filter_by(id=req.document_version_id).first()
    if v and v.legal_hold:
        raise HTTPException(status_code=400, detail="Cannot approve purge: version is under Legal Hold.")

    deleted_blob = False
    if v and v.storage_key:
        storage = get_storage()
        deleted_blob = storage.delete(v.storage_key)

    req.status = "Approved"
    req.approved_by_id = admin.id
    req.approved_at = datetime.utcnow()
    db.commit()

    log_audit(
        db,
        "PURGE_APPROVED",
        f"Purge #{req.id} (Version #{req.document_version_id})",
        f"Approved by {admin.full_name}; blob_deleted={deleted_blob}",
        admin.full_name,
        admin.role,
        "Reviewed",
    )
    return {
        "id": req.id,
        "status": "Approved",
        "blob_deleted": deleted_blob,
        "approved_by": admin.full_name,
        "approved_at": req.approved_at.isoformat(),
    }


@router.post("/purge/{purge_id}/reject")
def reject_purge(
    purge_id: int,
    admin: models.UserAccount = Depends(require_admin_user),
    db: Session = Depends(get_db),
):
    req = db.query(models.PendingPurge).filter_by(id=purge_id).first()
    if not req:
        raise HTTPException(status_code=404, detail="Purge request not found.")
    if req.status != "Pending":
        raise HTTPException(status_code=400, detail=f"Purge request already {req.status}.")

    req.status = "Rejected"
    req.approved_by_id = admin.id
    req.approved_at = datetime.utcnow()
    db.commit()

    log_audit(
        db,
        "PURGE_REJECTED",
        f"Purge #{req.id} (Version #{req.document_version_id})",
        f"Rejected by {admin.full_name}",
        admin.full_name,
        admin.role,
        "Reviewed",
    )
    return {"id": req.id, "status": "Rejected", "approved_by": admin.full_name}
