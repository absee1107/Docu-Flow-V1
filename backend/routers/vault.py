"""
Vault endpoints — backend health, cryptographic chain verification,
binary download, blob metadata, and Admin-only storage tier changes.
"""
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Header, Response
from sqlalchemy.orm import Session

from database import get_db
import models
from azure_storage import get_storage, storage_health, sha256_bytes, chain_hash, normalize_tier
from auth_service import get_optional_user, require_admin_user
from audit_utils import log_audit

router = APIRouter(prefix="/api/vault", tags=["vault"])


def _actor(authorization: Optional[str], db: Session):
    u = get_optional_user(authorization=authorization, db=db)
    if u:
        return u.full_name, u.role
    return "Clara Admin", "Admin"


@router.get("/health")
def vault_health():
    return storage_health()


@router.get("/documents/{document_id}/verify-integrity")
def verify_document_integrity(
    document_id: int,
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    tpl = db.query(models.TemplateDocument).filter_by(id=document_id).first()
    if not tpl:
        raise HTTPException(status_code=404, detail="Template document not found.")

    versions = (
        db.query(models.DocumentVersion)
        .filter_by(document_id=document_id)
        .order_by(models.DocumentVersion.id.asc())
        .all()
    )
    storage = get_storage()
    checks = []
    all_ok = True
    prev_hash = ""

    for v in versions:
        storage_ok = False
        actual_hash = None
        tier = None
        if v.storage_key and storage.exists(v.storage_key):
            try:
                blob_bytes = storage.get(v.storage_key)
                actual_hash = sha256_bytes(blob_bytes)
                storage_ok = bool(v.content_hash and actual_hash == v.content_hash)
                tier = storage.metadata(v.storage_key).get("tier")
            except Exception:
                storage_ok = False

        expected_chain = chain_hash(v.content_hash or "", v.previous_hash or "")
        chain_link_ok = (v.previous_hash or "") == prev_hash
        chain_ok = bool(v.chain_hash and v.chain_hash == expected_chain and chain_link_ok)

        if not (storage_ok and chain_ok):
            all_ok = False

        checks.append({
            "version_id": v.id,
            "version": v.version,
            "effective_date": v.effective_date,
            "storage_backend": v.storage_backend or storage.name,
            "storage_key": v.storage_key or "",
            "tier": tier or "Missing",
            "content_hash": v.content_hash or "",
            "previous_hash": v.previous_hash or "",
            "chain_hash": v.chain_hash or "",
            "file_size_bytes": v.file_size_bytes or 0,
            "legal_hold": bool(v.legal_hold),
            "storage_ok": storage_ok,
            "chain_ok": chain_ok,
        })
        prev_hash = v.content_hash or prev_hash

    actor, role = _actor(authorization, db)
    log_audit(
        db,
        "VAULT_INTEGRITY_VERIFIED",
        tpl.file_name,
        f"Checked {len(checks)} versions | all_ok={all_ok}",
        actor,
        role,
        "Reviewed" if all_ok else "Pending Review",
    )
    return {
        "document_id": document_id,
        "file_name": tpl.file_name,
        "backend": storage.name,
        "versions_checked": len(checks),
        "all_ok": all_ok,
        "checks": checks,
    }


@router.get("/versions/{version_id}/download")
def download_version(
    version_id: int,
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    v = db.query(models.DocumentVersion).filter_by(id=version_id).first()
    if not v:
        raise HTTPException(status_code=404, detail="Document version not found.")
    tpl = db.query(models.TemplateDocument).filter_by(id=v.document_id).first()
    storage = get_storage()

    if v.storage_key and storage.exists(v.storage_key):
        data = storage.get(v.storage_key)
    else:
        data = (v.raw_content or "").encode("utf-8")

    ext = tpl.file_name.rsplit(".", 1)[-1] if (tpl and "." in tpl.file_name) else "txt"
    base_name = tpl.file_name.rsplit(".", 1)[0] if (tpl and "." in tpl.file_name) else f"document_{v.document_id}"
    filename = f"{base_name}_{v.version}.{ext}"

    actor, role = _actor(authorization, db)
    log_audit(db, "VERSION_DOWNLOADED", filename, f"Downloaded version #{version_id} ({len(data)} bytes)", actor, role)

    return Response(
        content=data,
        media_type=v.mime_type or "application/octet-stream",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/versions/{version_id}/metadata")
def version_metadata(version_id: int, db: Session = Depends(get_db)):
    v = db.query(models.DocumentVersion).filter_by(id=version_id).first()
    if not v:
        raise HTTPException(status_code=404, detail="Document version not found.")
    storage = get_storage()
    blob_meta = storage.metadata(v.storage_key) if v.storage_key else {"exists": False, "size": 0, "tier": None}
    return {
        "version_id": v.id,
        "document_id": v.document_id,
        "version": v.version,
        "effective_date": v.effective_date,
        "content_hash": v.content_hash,
        "previous_hash": v.previous_hash,
        "chain_hash": v.chain_hash,
        "storage_backend": v.storage_backend or storage.name,
        "storage_key": v.storage_key,
        "file_size_bytes": v.file_size_bytes,
        "mime_type": v.mime_type,
        "legal_hold": bool(v.legal_hold),
        "ticket_number": v.ticket_number or "",
        "uploaded_by": v.uploaded_by,
        "blob_metadata": blob_meta,
    }


@router.post("/versions/{version_id}/tier")
def change_version_tier(
    version_id: int,
    tier: str = Query(..., description="Hot | Cool | Cold | Archive"),
    admin: models.UserAccount = Depends(require_admin_user),
    db: Session = Depends(get_db),
):
    v = db.query(models.DocumentVersion).filter_by(id=version_id).first()
    if not v:
        raise HTTPException(status_code=404, detail="Document version not found.")
    if not v.storage_key:
        raise HTTPException(status_code=400, detail="Version has no stored blob key.")
    try:
        target_tier = normalize_tier(tier)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    storage = get_storage()
    if not storage.set_tier(v.storage_key, target_tier):
        raise HTTPException(status_code=404, detail="Blob not found in active storage backend.")

    log_audit(
        db,
        "TIER_CHANGED",
        f"Version #{v.id} ({v.version})",
        f"Moved to tier {target_tier} on {storage.name}",
        admin.full_name,
        admin.role,
        "Reviewed",
    )
    return {
        "version_id": v.id,
        "storage_key": v.storage_key,
        "backend": storage.name,
        "tier": target_tier,
        "metadata": storage.metadata(v.storage_key),
    }
