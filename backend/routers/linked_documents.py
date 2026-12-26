from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, Header, Response
from sqlalchemy.orm import Session

from database import get_db
import models
import schemas
from convention_validator import (
    validate_against_template,
    build_convention_string,
)
from auth_service import get_optional_user
from audit_utils import log_audit
from azure_storage import get_storage, sha256_bytes, chain_hash as compute_chain_hash, _mime_for_ext

router = APIRouter(prefix="/api", tags=["linked-documents"])


def _actor(authorization: Optional[str], db: Session):
    user = get_optional_user(authorization=authorization, db=db)
    if user:
        return user.full_name, user.role
    return "Clara Admin", "Admin"


def _serialize_linked_doc(doc: models.LinkedDocument, tpl: Optional[models.TemplateDocument]) -> dict:
    tpl_name = tpl.file_name if tpl else ""
    validation = validate_against_template(tpl_name, doc.file_name) if tpl_name else {"mismatches": []}
    return {
        "id": doc.id,
        "template_id": doc.template_id,
        "template_file_name": tpl_name,
        "file_name": doc.file_name,
        "naming_convention": doc.naming_convention,
        "convention_matches": doc.convention_matches,
        "document_type": doc.document_type,
        "client": doc.client,
        "scenario_group": doc.scenario_group,
        "delivery_channel": doc.delivery_channel,
        "lob": doc.lob,
        "current_version": doc.current_version,
        "storage_path": doc.storage_path or "",
        "mismatches": validation["mismatches"],
        "created_at": doc.created_at,
        "updated_at": doc.updated_at,
    }


@router.post("/templates/{template_id}/documents", response_model=schemas.LinkedDocumentOut)
def link_document(
    template_id: int,
    payload: schemas.LinkedDocumentCreate,
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    tpl = db.query(models.TemplateDocument).filter_by(id=template_id).first()
    if not tpl:
        raise HTTPException(status_code=404, detail="Template not found")

    clean_name = payload.file_name.strip()
    if not clean_name:
        raise HTTPException(status_code=400, detail="File name is required.")

    if db.query(models.LinkedDocument).filter_by(file_name=clean_name).first():
        raise HTTPException(status_code=409, detail="A linked document with this file name already exists.")

    validation = validate_against_template(tpl.file_name, clean_name)
    parsed = validation["parsed"]

    resolved_text = payload.content or f"Document linked to template: {tpl.file_name}\nScenario: {tpl.scenario_group}\nClient: {tpl.client}\n"
    raw_bytes = resolved_text.encode("utf-8")
    ext = clean_name.rsplit(".", 1)[-1].lower() if "." in clean_name else "txt"
    storage = get_storage()
    c_hash = sha256_bytes(raw_bytes)
    storage_key = storage.put(c_hash, raw_bytes, ext=ext)

    doc = models.LinkedDocument(
        template_id=tpl.id,
        file_name=clean_name,
        naming_convention=build_convention_string(),
        convention_matches=validation["matches"],
        document_type=payload.document_type or ("Letter" if tpl.folder_group == "Letters" else "Fax Form"),
        client=payload.client or tpl.client,
        scenario_group=payload.scenario_group or tpl.scenario_group,
        delivery_channel=payload.delivery_channel or tpl.delivery_channel,
        lob=payload.lob or tpl.lob,
        current_version=payload.current_version or parsed.get("Version") or "v1",
        content=resolved_text,
        storage_path=payload.storage_path or storage_key,
    )
    db.add(doc)
    db.commit()
    db.refresh(doc)

    # Also record an immutable DocumentVersion link when content is provided
    if payload.content:
        prev_ver = (
            db.query(models.DocumentVersion)
            .filter_by(document_id=tpl.id)
            .order_by(models.DocumentVersion.id.desc())
            .first()
        )
        prev_hash = prev_ver.content_hash if (prev_ver and prev_ver.content_hash) else ""
        ver_label = payload.current_version or parsed.get("Version") or tpl.current_version or "v1"
        db.add(
            models.DocumentVersion(
                document_id=tpl.id,
                version=ver_label,
                effective_date=doc.created_at.strftime("%Y-%m-%d"),
                raw_content=resolved_text,
                uploaded_by=_actor(authorization, db)[0],
                content_hash=c_hash,
                previous_hash=prev_hash,
                chain_hash=compute_chain_hash(c_hash, prev_hash),
                storage_backend=storage.name,
                storage_key=storage_key,
                file_size_bytes=len(raw_bytes),
                mime_type=_mime_for_ext(ext),
            )
        )
        tpl.current_version = ver_label
        db.commit()

    actor, role = _actor(authorization, db)
    log_audit(
        db,
        "LINKED_DOCUMENT_CREATED",
        doc.file_name,
        f"Linked to template {tpl.file_name} | convention_matches={validation['matches']}",
        actor,
        role,
        "Reviewed" if validation["matches"] else "Pending Review",
    )
    return _serialize_linked_doc(doc, tpl)


@router.get("/templates/{template_id}/documents", response_model=List[schemas.LinkedDocumentOut])
def list_template_documents(template_id: int, db: Session = Depends(get_db)):
    tpl = db.query(models.TemplateDocument).filter_by(id=template_id).first()
    if not tpl:
        raise HTTPException(status_code=404, detail="Template not found")
    docs = (
        db.query(models.LinkedDocument)
        .filter_by(template_id=template_id)
        .order_by(models.LinkedDocument.id.desc())
        .all()
    )
    return [_serialize_linked_doc(d, tpl) for d in docs]


@router.delete("/templates/{template_id}/documents/{document_id}")
def unlink_document(
    template_id: int,
    document_id: int,
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    doc = db.query(models.LinkedDocument).filter_by(id=document_id, template_id=template_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Linked document not found")
    fname = doc.file_name
    db.delete(doc)
    db.commit()
    actor, role = _actor(authorization, db)
    log_audit(db, "LINKED_DOCUMENT_REMOVED", fname, f"Unlinked from template #{template_id}", actor, role)
    return {"status": "unlinked", "id": document_id}


@router.get("/documents", response_model=List[schemas.LinkedDocumentOut])
def list_documents(
    template_id: Optional[int] = Query(None),
    client: Optional[str] = Query(None),
    scenario: Optional[str] = Query(None),
    convention_matches: Optional[bool] = Query(None),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    q = db.query(models.LinkedDocument)
    if template_id:
        q = q.filter(models.LinkedDocument.template_id == template_id)
    if client and client != "All":
        q = q.filter(models.LinkedDocument.client == client)
    if scenario and scenario != "All":
        q = q.filter(models.LinkedDocument.scenario_group == scenario)
    if convention_matches is not None:
        q = q.filter(models.LinkedDocument.convention_matches == convention_matches)
    if search and search.strip():
        like = f"%{search.strip()}%"
        q = q.filter(
            (models.LinkedDocument.file_name.ilike(like))
            | (models.LinkedDocument.document_type.ilike(like))
            | (models.LinkedDocument.client.ilike(like))
            | (models.LinkedDocument.scenario_group.ilike(like))
            | (models.LinkedDocument.content.ilike(like))
        )
    docs = q.order_by(models.LinkedDocument.id.desc()).all()
    tpl_map = {t.id: t for t in db.query(models.TemplateDocument).all()}
    return [_serialize_linked_doc(d, tpl_map.get(d.template_id)) for d in docs]


@router.get("/documents/{document_id}", response_model=schemas.LinkedDocumentOut)
def get_document(document_id: int, db: Session = Depends(get_db)):
    doc = db.query(models.LinkedDocument).filter_by(id=document_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Linked document not found")
    tpl = db.query(models.TemplateDocument).filter_by(id=doc.template_id).first()
    return _serialize_linked_doc(doc, tpl)


@router.get("/documents/{document_id}/view")
def view_document(
    document_id: int,
    format: Optional[str] = Query(None),
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    doc = db.query(models.LinkedDocument).filter_by(id=document_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Linked document not found")
    tpl = db.query(models.TemplateDocument).filter_by(id=doc.template_id).first()
    if not tpl:
        raise HTTPException(status_code=404, detail="Parent template not found")

    versions = (
        db.query(models.DocumentVersion)
        .filter_by(document_id=tpl.id)
        .order_by(models.DocumentVersion.id.desc())
        .all()
    )
    resolved_content = doc.content or (versions[0].raw_content if versions else "")

    actor, role = _actor(authorization, db)
    log_audit(db, "DOCUMENT_VIEWED", doc.file_name, f"Viewed linked document (template={tpl.file_name})", actor, role)

    if format == "raw":
        return Response(
            content=resolved_content,
            media_type="text/plain; charset=utf-8",
            headers={"Content-Disposition": f'attachment; filename="{doc.file_name}.txt"'},
        )

    validation = validate_against_template(tpl.file_name, doc.file_name)
    version_list = [
        {
            "id": v.id,
            "version": v.version,
            "effective_date": v.effective_date,
            "uploaded_by": v.uploaded_by,
            "raw_content": v.raw_content,
        }
        for v in versions
    ]

    applicable_rules = (
        db.query(models.TriggerMatrixRule)
        .filter_by(scenario_group=tpl.scenario_group)
        .order_by(models.TriggerMatrixRule.id.asc())
        .all()
    )

    comp = (
        db.query(models.VersionComparison)
        .filter_by(document_id=tpl.id)
        .order_by(models.VersionComparison.id.desc())
        .first()
    )
    diff_summary = None
    if comp:
        diff_summary = {
            "comparison_id": comp.id,
            "old_version": comp.old_version,
            "new_version": comp.new_version,
            "delta_percent": comp.delta_percent,
            "audit_status": comp.audit_status,
        }

    return {
        "document": _serialize_linked_doc(doc, tpl),
        "template": {
            "id": tpl.id,
            "file_name": tpl.file_name,
            "lob": tpl.lob,
            "product": tpl.product,
            "task_category": tpl.task_category,
            "task_code": tpl.task_code,
            "scenario_group": tpl.scenario_group,
            "status_tag": tpl.status_tag,
            "pa_priority": tpl.pa_priority,
            "trigger_type": tpl.trigger_type,
            "delivery_channel": tpl.delivery_channel,
            "client": tpl.client,
            "folder_group": tpl.folder_group,
            "current_version": tpl.current_version,
            "created_at": tpl.created_at,
            "linked_documents_count": len(tpl.linked_documents),
            "naming_convention": build_convention_string(),
        },
        "naming_convention_breakdown": validation["parsed"],
        "convention_matches": validation["matches"],
        "mismatches": validation["mismatches"],
        "suggestions": validation["suggestions"],
        "applicable_rules": applicable_rules,
        "content": resolved_content,
        "versions": version_list,
        "diff_summary": diff_summary,
    }


@router.post("/conventions/validate", response_model=schemas.ConventionValidateOut)
def validate_convention(payload: schemas.ConventionValidateRequest, db: Session = Depends(get_db)):
    tpl = db.query(models.TemplateDocument).filter_by(id=payload.template_id).first()
    if not tpl:
        raise HTTPException(status_code=404, detail="Template not found")
    return validate_against_template(tpl.file_name, payload.file_name.strip())
