"""Tests for two-person purge approval flow (requester != approver, approve deletes, reject preserves)."""
import pytest
from fastapi import HTTPException

import models
from azure_storage import LocalStorage, sha256_bytes
from routers.lifecycle import request_purge, approve_purge, reject_purge, PurgeRequestBody


def _make_admin(db_session, code, email, name):
    u = models.UserAccount(
        user_code=code,
        full_name=name,
        email=email,
        password_hash="salt$hash",
        role="Admin",
        requested_role="Admin",
        status="active",
        permissions_json="[]",
    )
    db_session.add(u)
    db_session.commit()
    db_session.refresh(u)
    return u


def test_two_person_purge_approval_and_reject(tmp_path, monkeypatch, db_session):
    vault_root = tmp_path / "vault"
    monkeypatch.setenv("STORAGE_BACKEND", "local")
    monkeypatch.setenv("LOCAL_VAULT_PATH", str(vault_root))
    store = LocalStorage(root_path=str(vault_root))

    admin1 = _make_admin(db_session, "ADMIN-A", "a@test.local", "Admin One")
    admin2 = _make_admin(db_session, "ADMIN-B", "b@test.local", "Admin Two")

    tpl = models.TemplateDocument(
        file_name="COMMERCIAL_HPH_OTH_Purge_All_FTP_JJ_v1.txt",
        lob="COMMERCIAL", task_category="Other Items", task_code="OTH",
        scenario_group="All", status_tag="All", delivery_channel="FTP",
        client="Johnson & Johnson", folder_group="Templates",
    )
    db_session.add(tpl)
    db_session.commit()
    db_session.refresh(tpl)

    raw_keep = b"keep me"
    k_keep = store.put(sha256_bytes(raw_keep), raw_keep, ext="txt")
    v_keep = models.DocumentVersion(
        document_id=tpl.id, version="v1", effective_date="2026-01-01",
        raw_content="keep me", content_hash=sha256_bytes(raw_keep), storage_key=k_keep,
    )
    raw_del = b"delete me"
    k_del = store.put(sha256_bytes(raw_del), raw_del, ext="txt")
    v_del = models.DocumentVersion(
        document_id=tpl.id, version="v2", effective_date="2026-01-02",
        raw_content="delete me", content_hash=sha256_bytes(raw_del), storage_key=k_del,
    )
    db_session.add_all([v_keep, v_del])
    db_session.commit()
    db_session.refresh(v_keep)
    db_session.refresh(v_del)

    # Same user cannot approve own purge request
    r_del = request_purge(PurgeRequestBody(document_version_id=v_del.id, reason="Expired"), user=admin1, db=db_session)
    with pytest.raises(HTTPException) as exc:
        approve_purge(r_del["id"], admin=admin1, db=db_session)
    assert exc.value.status_code == 403
    assert store.exists(k_del) is True

    # Different admin approves -> blob deleted
    res_app = approve_purge(r_del["id"], admin=admin2, db=db_session)
    assert res_app["status"] == "Approved"
    assert res_app["blob_deleted"] is True
    assert store.exists(k_del) is False

    # Reject leaves blob intact
    r_keep = request_purge(PurgeRequestBody(document_version_id=v_keep.id, reason="Test reject"), user=admin1, db=db_session)
    res_rej = reject_purge(r_keep["id"], admin=admin2, db=db_session)
    assert res_rej["status"] == "Rejected"
    assert store.exists(k_keep) is True
