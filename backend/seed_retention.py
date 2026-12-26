"""
Seeds default retention policies for all 10 task categories and performs a
one-time content-hash / vault backfill for any pre-existing DocumentVersion rows.
"""
from sqlalchemy.orm import Session

import models
from azure_storage import get_storage, sha256_bytes, chain_hash, _mime_for_ext

DEFAULT_RETENTION_POLICIES = [
    # Fax forms: active 180 / archive 1095 / retain 1825
    ("FAX Forms Content Tests", 180, 1095, 1825, False),
    ("Fax Form Trigger Tests", 180, 1095, 1825, False),
    ("Fax Form Builds", 180, 1095, 1825, False),
    # Letters: active 365 / archive 1825 / retain 2555
    ("Letter Builds/Edit", 365, 1825, 2555, False),
    ("Letter Content Tests", 365, 1825, 2555, False),
    ("Letter Trigger Tests", 365, 1825, 2555, False),
    # Med policies: active 730 / archive 2555 / retain 3650
    ("Med Policy Builds", 730, 2555, 3650, False),
    ("Med Policy Content Tests", 730, 2555, 3650, False),
    ("Med Policy Trigger Tests", 730, 2555, 3650, False),
    # Other Items: active 90 / archive 365 / retain 730
    ("Other Items", 90, 365, 730, False),
]


def seed_retention_policies(db: Session) -> int:
    created = 0
    for cat, active_days, archive_days, retain_days, hold in DEFAULT_RETENTION_POLICIES:
        if not db.query(models.RetentionPolicy).filter_by(task_category=cat).first():
            db.add(
                models.RetentionPolicy(
                    task_category=cat,
                    active_days=active_days,
                    archive_days=archive_days,
                    retain_days=retain_days,
                    legal_hold_default=hold,
                )
            )
            created += 1
    if created:
        db.commit()
    return created


def backfill_document_version_hashes(db: Session) -> int:
    """Backfills SHA-256 content hashes, chain hashes, and vault blobs for legacy rows."""
    storage = get_storage()
    templates = db.query(models.TemplateDocument).order_by(models.TemplateDocument.id.asc()).all()
    updated = 0

    for tpl in templates:
        versions = (
            db.query(models.DocumentVersion)
            .filter_by(document_id=tpl.id)
            .order_by(models.DocumentVersion.id.asc())
            .all()
        )
        prev_hash = ""
        ext = tpl.file_name.rsplit(".", 1)[-1].lower() if "." in tpl.file_name else "txt"
        for v in versions:
            if v.content_hash and v.storage_key and v.chain_hash:
                prev_hash = v.content_hash
                continue
            raw_bytes = (v.raw_content or "").encode("utf-8")
            c_hash = sha256_bytes(raw_bytes)
            s_key = storage.put(c_hash, raw_bytes, ext=ext)
            v.content_hash = c_hash
            v.previous_hash = prev_hash
            v.chain_hash = chain_hash(c_hash, prev_hash)
            v.storage_backend = storage.name
            v.storage_key = s_key
            v.file_size_bytes = len(raw_bytes)
            v.mime_type = _mime_for_ext(ext)
            prev_hash = c_hash
            updated += 1

    if updated:
        db.commit()
    return updated
