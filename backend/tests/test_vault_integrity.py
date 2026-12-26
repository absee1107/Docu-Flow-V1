"""Tests for cryptographic vault integrity & hash-chain verification."""
import models
from azure_storage import LocalStorage, sha256_bytes, chain_hash
from routers.vault import verify_document_integrity


def _seed_chained_doc(db_session, vault_root, monkeypatch):
    monkeypatch.setenv("STORAGE_BACKEND", "local")
    monkeypatch.setenv("LOCAL_VAULT_PATH", str(vault_root))
    store = LocalStorage(root_path=str(vault_root))

    tpl = models.TemplateDocument(
        file_name="COMMERCIAL_HPH_LBE_Denial_Denied_FTP_JJ_v2.txt",
        lob="COMMERCIAL",
        task_category="Letter Builds/Edit",
        task_code="LBE",
        scenario_group="Denial",
        status_tag="Denied",
        delivery_channel="FTP",
        client="Johnson & Johnson",
        folder_group="Letters",
        current_version="v2",
    )
    db_session.add(tpl)
    db_session.commit()
    db_session.refresh(tpl)

    b1 = b"Version 1 content"
    h1 = sha256_bytes(b1)
    k1 = store.put(h1, b1, ext="txt")
    v1 = models.DocumentVersion(
        document_id=tpl.id,
        version="v1",
        effective_date="2026-01-01",
        raw_content=b1.decode(),
        content_hash=h1,
        previous_hash="",
        chain_hash=chain_hash(h1, ""),
        storage_backend="local",
        storage_key=k1,
        file_size_bytes=len(b1),
    )
    b2 = b"Version 2 revised content"
    h2 = sha256_bytes(b2)
    k2 = store.put(h2, b2, ext="txt")
    v2 = models.DocumentVersion(
        document_id=tpl.id,
        version="v2",
        effective_date="2026-02-01",
        raw_content=b2.decode(),
        content_hash=h2,
        previous_hash=h1,
        chain_hash=chain_hash(h2, h1),
        storage_backend="local",
        storage_key=k2,
        file_size_bytes=len(b2),
    )
    db_session.add_all([v1, v2])
    db_session.commit()
    return tpl, v1, v2, store


def test_vault_integrity_valid_and_detects_corruption(tmp_path, monkeypatch, db_session):
    tpl, v1, v2, store = _seed_chained_doc(db_session, tmp_path / "vault", monkeypatch)

    ok_res = verify_document_integrity(tpl.id, authorization=None, db=db_session)
    assert ok_res["all_ok"] is True
    assert ok_res["versions_checked"] == 2
    assert all(c["storage_ok"] and c["chain_ok"] for c in ok_res["checks"])

    # Corrupt stored blob byte for v1 -> storage_ok must become False
    blob_path = tmp_path / "vault" / "hot" / v1.storage_key
    blob_path.write_bytes(b"TAMPERED BYTES")
    corrupt_res = verify_document_integrity(tpl.id, authorization=None, db=db_session)
    assert corrupt_res["all_ok"] is False
    assert corrupt_res["checks"][0]["storage_ok"] is False
    assert corrupt_res["checks"][1]["storage_ok"] is True

    # Tamper chain_hash for v2 -> chain_ok must become False
    v2.chain_hash = "0" * 64
    db_session.commit()
    tamper_res = verify_document_integrity(tpl.id, authorization=None, db=db_session)
    assert tamper_res["checks"][1]["chain_ok"] is False
