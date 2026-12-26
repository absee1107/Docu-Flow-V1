"""Tests for full-parity LocalStorage backend (put/get/exists/delete/metadata/set_tier)."""
from azure_storage import LocalStorage, sha256_bytes


def test_local_storage_round_trip_and_tier_moves(tmp_path):
    store = LocalStorage(root_path=str(tmp_path / "vault"), default_tier="Hot")
    payload = b"Hello compliance vault"
    digest = sha256_bytes(payload)

    key = store.put(digest, payload, ext="txt")
    assert key.startswith(f"sha256/{digest[:2]}/{digest[2:4]}/{digest}.txt")
    assert store.exists(key) is True
    assert store.get(key) == payload

    meta_hot = store.metadata(key)
    assert meta_hot["exists"] is True
    assert meta_hot["tier"] == "Hot"
    assert meta_hot["size"] == len(payload)
    assert (tmp_path / "vault" / "hot" / key).exists()

    # Move Hot -> Cool -> Archive
    assert store.set_tier(key, "Cool") is True
    assert not (tmp_path / "vault" / "hot" / key).exists()
    assert (tmp_path / "vault" / "cool" / key).exists()
    assert store.metadata(key)["tier"] == "Cool"
    assert store.get(key) == payload

    assert store.set_tier(key, "Archive") is True
    assert (tmp_path / "vault" / "archive" / key).exists()
    assert store.metadata(key)["tier"] == "Archive"

    # Delete removes blob & metadata entry
    assert store.delete(key) is True
    assert store.exists(key) is False
    assert store.metadata(key)["exists"] is False
    assert store.delete(key) is False
