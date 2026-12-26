import hashlib
import hmac
import json
import secrets
from typing import List, Optional, Tuple
from fastapi import Header, HTTPException, Depends
from sqlalchemy.orm import Session

import models
from database import get_db

ALL_PERMISSIONS = [
    {"key": "dashboard", "label": "Executive Dashboard"},
    {"key": "repository", "label": "Repository Directory"},
    {"key": "matrix", "label": "Trigger Grid Matrix"},
    {"key": "letters", "label": "Medicare & Medicaid Letters"},
    {"key": "compare", "label": "Wording Analysis & Compare"},
    {"key": "performance", "label": "Performance Dashboard"},
    {"key": "retention", "label": "Storage & Retention"},
    {"key": "audit", "label": "Audit Trail"},
]

ALL_PERMISSION_KEYS = [p["key"] for p in ALL_PERMISSIONS]

DEFAULT_PERMISSIONS_BY_ROLE = {
    "Admin": list(ALL_PERMISSION_KEYS),
    "Editor": ["dashboard", "repository", "matrix", "letters", "compare", "performance", "retention"],
    "Viewer": ["dashboard", "matrix", "letters", "performance"],
}


def hash_password(password: str, salt: Optional[str] = None) -> str:
    salt = salt or secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 120_000)
    return f"{salt}${dk.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    try:
        salt, digest_hex = stored_hash.split("$", 1)
    except ValueError:
        return False
    check = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 120_000)
    return hmac.compare_digest(check.hex(), digest_hex)


def create_session_token(db: Session, user_id: int) -> str:
    token = secrets.token_urlsafe(32)
    db.add(models.UserSession(token=token, user_id=user_id))
    db.commit()
    return token


def user_to_dict(u: models.UserAccount) -> dict:
    try:
        perms = json.loads(u.permissions_json or "[]")
    except Exception:
        perms = []
    return {
        "id": u.id,
        "user_code": u.user_code,
        "full_name": u.full_name,
        "email": u.email,
        "department": u.department,
        "role": u.role,
        "requested_role": u.requested_role,
        "status": u.status,
        "permissions": perms,
        "authorized_by": u.authorized_by,
        "created_at": u.created_at.isoformat() if u.created_at else "",
    }


def get_optional_user(
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
) -> Optional[models.UserAccount]:
    if not authorization:
        return None
    parts = authorization.split(" ", 1)
    token = parts[1].strip() if len(parts) == 2 and parts[0].lower() == "bearer" else authorization.strip()
    if not token:
        return None
    sess = db.query(models.UserSession).filter_by(token=token).first()
    if not sess:
        return None
    user = db.query(models.UserAccount).filter_by(id=sess.user_id).first()
    if not user or user.status != "active":
        return None
    return user


def require_auth_user(
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
) -> models.UserAccount:
    user = get_optional_user(authorization=authorization, db=db)
    if not user:
        raise HTTPException(status_code=401, detail="Authentication required. Please sign in.")
    return user


def require_admin_user(
    user: models.UserAccount = Depends(require_auth_user),
) -> models.UserAccount:
    if user.role.lower() != "admin":
        raise HTTPException(
            status_code=403,
            detail="Admin authorization required for this action.",
        )
    return user


def resolve_actor(
    authorization: Optional[str],
    fallback_role: Optional[str],
    db: Session,
) -> Tuple[str, str]:
    user = get_optional_user(authorization=authorization, db=db)
    if user:
        return user.full_name, user.role
    if (fallback_role or "").lower() == "admin":
        return "Clara Admin", "Admin"
    if (fallback_role or "").lower() == "editor":
        return "Jack Ramirez", "Editor"
    return "Viewer", "Viewer"
