"""
Storage Lifecycle & Retention worker.
Evaluates every DocumentVersion against its template's RetentionPolicy and moves
blobs between Hot -> Cool -> Archive tiers on whichever backend is active.
"""
from datetime import datetime
from typing import Dict, Any

from sqlalchemy.orm import Session

import models
from azure_storage import get_storage, VALID_TIERS


def run_lifecycle_pass(db: Session) -> Dict[str, Any]:
    storage = get_storage()
    now = datetime.utcnow()

    policies = {p.task_category: p for p in db.query(models.RetentionPolicy).all()}
    templates = {t.id: t for t in db.query(models.TemplateDocument).all()}
    versions = db.query(models.DocumentVersion).all()

    moved_to_cool = 0
    moved_to_archive = 0
    skipped_legal_hold = 0
    missing_blobs = 0
    tier_counts = {t: 0 for t in VALID_TIERS}

    for v in versions:
        if v.legal_hold:
            skipped_legal_hold += 1
            continue
        if not v.storage_key:
            missing_blobs += 1
            continue

        meta = storage.metadata(v.storage_key)
        if not meta.get("exists"):
            missing_blobs += 1
            continue

        current_tier = meta.get("tier") or "Hot"
        tpl = templates.get(v.document_id)
        policy = policies.get(tpl.task_category) if tpl else None

        active_days = policy.active_days if policy else 365
        archive_days = policy.archive_days if policy else 1825

        created = v.created_at or now
        age_days = (now - created).days

        target_tier = current_tier
        if age_days > archive_days and current_tier != "Archive":
            if storage.set_tier(v.storage_key, "Archive"):
                moved_to_archive += 1
                target_tier = "Archive"
        elif age_days > active_days and current_tier == "Hot":
            if storage.set_tier(v.storage_key, "Cool"):
                moved_to_cool += 1
                target_tier = "Cool"

        tier_counts[target_tier] = tier_counts.get(target_tier, 0) + 1

    return {
        "moved_to_cool": moved_to_cool,
        "moved_to_archive": moved_to_archive,
        "skipped_legal_hold": skipped_legal_hold,
        "missing_blobs": missing_blobs,
        "tier_counts": tier_counts,
        "backend": storage.name,
        "ran_at": now.isoformat(),
    }
