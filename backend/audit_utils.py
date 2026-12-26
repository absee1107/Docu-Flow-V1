from sqlalchemy.orm import Session
import models


def log_audit(
    db: Session,
    action: str,
    target: str,
    details: str = "",
    actor: str = "Clara Admin",
    role: str = "Admin",
    status: str = "Logged",
):
    entry = models.AuditLog(
        actor=actor,
        role=role,
        action=action,
        target=target,
        status=status,
        details=details,
    )
    db.add(entry)
    db.commit()
    return entry
