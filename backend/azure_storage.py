"""
Unified content-addressed storage backend with FULL parity between
Local filesystem (./vault) and Azure Blob Storage.

Select backend via STORAGE_BACKEND=local|azure (default: local).
"""
import hashlib
import json
import os
import shutil
import threading
from abc import ABC, abstractmethod
from datetime import datetime
from pathlib import Path
from typing import Dict, Any, Optional

VALID_TIERS = ("Hot", "Cool", "Cold", "Archive")
_TIER_FOLDERS = ("hot", "cool", "cold", "archive")
_LOCAL_LOCK = threading.Lock()


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def chain_hash(content_hash: str, previous_hash: str = "") -> str:
    combined = f"{content_hash or ''}:{previous_hash or ''}".encode("utf-8")
    return hashlib.sha256(combined).hexdigest()


def _mime_for_ext(ext: str) -> str:
    clean = (ext or "").lstrip(".").lower()
    mapping = {
        "txt": "text/plain; charset=utf-8",
        "md": "text/markdown; charset=utf-8",
        "json": "application/json",
        "csv": "text/csv; charset=utf-8",
        "pdf": "application/pdf",
        "docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "doc": "application/msword",
        "xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "html": "text/html; charset=utf-8",
        "xml": "application/xml",
    }
    return mapping.get(clean, "application/octet-stream")


def normalize_tier(tier: str) -> str:
    t = (tier or "Hot").strip().capitalize()
    if t not in VALID_TIERS:
        raise ValueError(f"Invalid tier '{tier}'. Must be one of {VALID_TIERS}.")
    return t


def build_storage_key(content_hash: str, ext: str = "txt") -> str:
    clean_ext = (ext or "txt").lstrip(".").lower() or "txt"
    return f"sha256/{content_hash[:2]}/{content_hash[2:4]}/{content_hash}.{clean_ext}"


class StorageBackend(ABC):
    name: str = "base"

    @abstractmethod
    def put(self, content_hash: str, data: bytes, ext: str = "txt") -> str:
        ...

    @abstractmethod
    def get(self, storage_key: str) -> bytes:
        ...

    @abstractmethod
    def exists(self, storage_key: str) -> bool:
        ...

    @abstractmethod
    def delete(self, storage_key: str) -> bool:
        ...

    @abstractmethod
    def set_tier(self, storage_key: str, tier: str) -> bool:
        ...

    @abstractmethod
    def metadata(self, storage_key: str) -> Dict[str, Any]:
        ...


class LocalStorage(StorageBackend):
    """Full-parity local filesystem vault using tier folders + metadata.json."""
    name = "local"

    def __init__(self, root_path: Optional[str] = None, default_tier: Optional[str] = None):
        default_root = os.getenv("LOCAL_VAULT_PATH") or str(Path(__file__).resolve().parent / "vault")
        self.root = Path(root_path or default_root).resolve()
        self.default_tier = normalize_tier(default_tier or os.getenv("AZURE_ARCHIVE_TIER", "Hot"))
        self.meta_path = self.root / "metadata.json"
        self._ensure_layout()

    def _ensure_layout(self) -> None:
        self.root.mkdir(parents=True, exist_ok=True)
        for tf in _TIER_FOLDERS:
            (self.root / tf).mkdir(parents=True, exist_ok=True)
        if not self.meta_path.exists():
            self.meta_path.write_text("{}", encoding="utf-8")

    def _load_meta(self) -> Dict[str, Dict[str, Any]]:
        try:
            return json.loads(self.meta_path.read_text(encoding="utf-8") or "{}")
        except Exception:
            return {}

    def _save_meta(self, meta: Dict[str, Dict[str, Any]]) -> None:
        self.meta_path.write_text(json.dumps(meta, indent=2), encoding="utf-8")

    def _locate(self, storage_key: str) -> tuple[Optional[Path], Optional[str]]:
        rel = storage_key.lstrip("/\\")
        for tf in _TIER_FOLDERS:
            candidate = self.root / tf / rel
            if candidate.exists() and candidate.is_file():
                return candidate, tf.capitalize()
        return None, None

    def put(self, content_hash: str, data: bytes, ext: str = "txt") -> str:
        storage_key = build_storage_key(content_hash, ext)
        tier = self.default_tier
        with _LOCAL_LOCK:
            self._ensure_layout()
            existing_path, existing_tier = self._locate(storage_key)
            if existing_path:
                # Deduplicated content-addressed write
                meta = self._load_meta()
                if storage_key not in meta:
                    meta[storage_key] = {
                        "tier": existing_tier or tier,
                        "content_type": _mime_for_ext(ext),
                        "size": existing_path.stat().st_size,
                        "last_modified": datetime.utcnow().isoformat(),
                    }
                    self._save_meta(meta)
                return storage_key

            dest = self.root / tier.lower() / storage_key
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_bytes(data)

            meta = self._load_meta()
            meta[storage_key] = {
                "tier": tier,
                "content_type": _mime_for_ext(ext),
                "size": len(data),
                "last_modified": datetime.utcnow().isoformat(),
            }
            self._save_meta(meta)
        return storage_key

    def get(self, storage_key: str) -> bytes:
        with _LOCAL_LOCK:
            path, _ = self._locate(storage_key)
            if not path:
                raise FileNotFoundError(f"Blob not found in local vault: {storage_key}")
            return path.read_bytes()

    def exists(self, storage_key: str) -> bool:
        with _LOCAL_LOCK:
            path, _ = self._locate(storage_key)
            return path is not None

    def delete(self, storage_key: str) -> bool:
        with _LOCAL_LOCK:
            path, _ = self._locate(storage_key)
            if not path:
                return False
            path.unlink()
            meta = self._load_meta()
            if storage_key in meta:
                del meta[storage_key]
                self._save_meta(meta)
            return True

    def set_tier(self, storage_key: str, tier: str) -> bool:
        target_tier = normalize_tier(tier)
        with _LOCAL_LOCK:
            path, current_tier = self._locate(storage_key)
            if not path:
                return False
            dest = self.root / target_tier.lower() / storage_key.lstrip("/\\")
            if path.resolve() != dest.resolve():
                dest.parent.mkdir(parents=True, exist_ok=True)
                shutil.move(str(path), str(dest))
            meta = self._load_meta()
            entry = meta.get(storage_key, {})
            ext = Path(storage_key).suffix.lstrip(".")
            entry.update({
                "tier": target_tier,
                "content_type": entry.get("content_type") or _mime_for_ext(ext),
                "size": dest.stat().st_size,
                "last_modified": datetime.utcnow().isoformat(),
            })
            meta[storage_key] = entry
            self._save_meta(meta)
            return True

    def metadata(self, storage_key: str) -> Dict[str, Any]:
        with _LOCAL_LOCK:
            path, detected_tier = self._locate(storage_key)
            meta = self._load_meta().get(storage_key, {})
            if not path:
                return {"exists": False, "size": 0, "tier": None, "last_modified": None, "content_type": None}
            stat = path.stat()
            ext = Path(storage_key).suffix.lstrip(".")
            return {
                "exists": True,
                "size": stat.st_size,
                "tier": meta.get("tier") or detected_tier or "Hot",
                "last_modified": meta.get("last_modified") or datetime.utcfromtimestamp(stat.st_mtime).isoformat(),
                "content_type": meta.get("content_type") or _mime_for_ext(ext),
            }

    def tier_counts(self) -> Dict[str, int]:
        counts = {t: 0 for t in VALID_TIERS}
        with _LOCAL_LOCK:
            self._ensure_layout()
            for tf in _TIER_FOLDERS:
                folder = self.root / tf
                counts[tf.capitalize()] = sum(1 for p in folder.rglob("*") if p.is_file())
        return counts


class AzureBlobStorage(StorageBackend):
    """Azure Blob Storage backend supporting connection string or Managed Identity."""
    name = "azure"

    def __init__(self):
        from azure.storage.blob import BlobServiceClient  # lazy import

        conn = os.getenv("AZURE_STORAGE_CONNECTION_STRING", "").strip()
        acct_url = os.getenv("AZURE_STORAGE_ACCOUNT_URL", "").strip()
        self.container_name = os.getenv("AZURE_BLOB_CONTAINER", "docuflow-vault")
        self.default_tier = normalize_tier(os.getenv("AZURE_ARCHIVE_TIER", "Hot"))

        if conn:
            self.service = BlobServiceClient.from_connection_string(conn)
        elif acct_url:
            from azure.identity import DefaultAzureCredential
            self.service = BlobServiceClient(account_url=acct_url, credential=DefaultAzureCredential())
        else:
            raise RuntimeError(
                "Azure storage requires AZURE_STORAGE_CONNECTION_STRING or AZURE_STORAGE_ACCOUNT_URL."
            )

        self.container = self.service.get_container_client(self.container_name)
        try:
            self.container.create_container()
        except Exception:
            pass  # container already exists

    def put(self, content_hash: str, data: bytes, ext: str = "txt") -> str:
        from azure.storage.blob import ContentSettings, StandardBlobTier

        storage_key = build_storage_key(content_hash, ext)
        blob = self.container.get_blob_client(storage_key)
        if not blob.exists():
            blob.upload_blob(
                data,
                overwrite=False,
                content_settings=ContentSettings(content_type=_mime_for_ext(ext)),
                standard_blob_tier=getattr(StandardBlobTier, self.default_tier.upper(), StandardBlobTier.HOT),
            )
        return storage_key

    def get(self, storage_key: str) -> bytes:
        blob = self.container.get_blob_client(storage_key)
        return blob.download_blob().readall()

    def exists(self, storage_key: str) -> bool:
        return self.container.get_blob_client(storage_key).exists()

    def delete(self, storage_key: str) -> bool:
        blob = self.container.get_blob_client(storage_key)
        if not blob.exists():
            return False
        blob.delete_blob()
        return True

    def set_tier(self, storage_key: str, tier: str) -> bool:
        from azure.storage.blob import StandardBlobTier

        target = normalize_tier(tier)
        blob = self.container.get_blob_client(storage_key)
        if not blob.exists():
            return False
        blob.set_standard_blob_tier(getattr(StandardBlobTier, target.upper()))
        return True

    def metadata(self, storage_key: str) -> Dict[str, Any]:
        blob = self.container.get_blob_client(storage_key)
        if not blob.exists():
            return {"exists": False, "size": 0, "tier": None, "last_modified": None, "content_type": None}
        props = blob.get_blob_properties()
        return {
            "exists": True,
            "size": props.size,
            "tier": str(props.blob_tier or "Hot"),
            "last_modified": props.last_modified.isoformat() if props.last_modified else None,
            "content_type": props.content_settings.content_type if props.content_settings else None,
        }


def get_storage() -> StorageBackend:
    backend = os.getenv("STORAGE_BACKEND", "local").strip().lower()
    if backend == "azure":
        return AzureBlobStorage()
    return LocalStorage()


def storage_health() -> Dict[str, Any]:
    backend = os.getenv("STORAGE_BACKEND", "local").strip().lower()
    try:
        storage = get_storage()
        if isinstance(storage, LocalStorage):
            return {
                "backend": "local",
                "ok": True,
                "label": "Local Vault",
                "root": str(storage.root),
                "default_tier": storage.default_tier,
                "tier_counts": storage.tier_counts(),
            }
        return {
            "backend": "azure",
            "ok": True,
            "label": "Azure Blob",
            "container": storage.container_name,
            "default_tier": storage.default_tier,
        }
    except Exception as exc:
        return {
            "backend": backend,
            "ok": False,
            "label": "Azure Blob" if backend == "azure" else "Local Vault",
            "error": str(exc),
        }
