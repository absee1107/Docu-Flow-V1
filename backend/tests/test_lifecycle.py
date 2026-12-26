"""Tests for lifecycle tiering pass (Hot -> Cool -> Archive) and legal_hold protection."""
from datetime import datetime, timedelta

import models
from azure_storage import LocalStorage, sha256_bytes
from lifecycle_worker import run_lifecycle_pass
from seed_retention import seed_retention_policies


def test_lifecycle_moves_by_age_and_respects_legal_hold(tmp_path, monkeypatch, db_session):
    vault_root = tmp_path / "vault"
    monkeypatch.setenv("STORAGE_BACKEND", "local")
    monkeypatch.setenv("LOCAL_VAULT_PATH", str(vault_root))
    store = LocalStorage(root_path=str(vault_root))

    assert seed_retention_policies(db_session) == 10
    assert seed_retention_policies(db_session) == 0  # idempotent

    tpl = models.TemplateDocument(
        file_name="COMMERCIAL_HPH_OTH_Sample_All_FTP_JJ_v1.txt",
        lob="COMMERCIAL",
        task_category="Other Items",  # active=90, archive=365, retain=730
        task_code="OTH",
        scenario_group="All",
        status_tag="All",
        delivery_channel="FTP",
        client="Johnson & Johnson",
        folder_group="Templates",
    )
    db_session.add(tpl)
    db_session.commit()
    db_session.refresh(tpl)

    now = datetime.utcnow()

    def _add_ver(label, content, age_days, legal_hold=False):
        data = content.encode()
        h = sha256_bytes(data)
        k = store.put(h, data, ext="txt")
        v = models.DocumentVersion(
            document_id=tpl.id,
            version=label,
            effective_date="2025-01-01",
            raw_content=content,
            content_hash=h,
            storage_backend="local",
            storage_key=k,
            file_size_bytes=len(data),
            legal_hold=legal_hold,
            created_at=now - timedelta(days=age_days),
        )
        db_session.add(v)
        return k

    k_hot = _add_ver("v1", "fresh doc", age_days=10)
    k_cool = _add_ver("v2", "aging doc", age_days=120)
    k_archive = _add_ver("v3", "old doc", age_days=400)
    k_hold = _add_ver("v4", "held doc", age_days=500, legal_hold=True)
    db_session.commit()

    summary = run_lifecycle_pass(db_session)
    assert summary["moved_to_cool"] == 1
    assert summary["moved_to_archive"] == 1
    assert summary["skipped_legal_hold"] == 1

    assert store.metadata(k_hot)["tier"] == "Hot"
    assert store.metadata(k_cool)["tier"] == "Cool"
    assert store.metadata(k_archive)["tier"] == "Archive"
    assert store.metadata(k_hold)["tier"] == "Hot"
