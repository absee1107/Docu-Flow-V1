from datetime import datetime
from sqlalchemy import Column, Integer, String, Text, Float, DateTime, ForeignKey, Boolean
from sqlalchemy.orm import relationship
from database import Base


class ClientEntity(Base):
    __tablename__ = "clients"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, unique=True, nullable=False, index=True)
    code = Column(String, nullable=False)
    protocol = Column(String, default="FTP")  # FTP, S3, LOCAL
    created_at = Column(DateTime, default=datetime.utcnow)


class TriggerMatrixRule(Base):
    __tablename__ = "trigger_matrix_rules"

    id = Column(Integer, primary_key=True, index=True)
    rule_name = Column(String, nullable=False)
    scenario_group = Column(String, nullable=False, index=True)  # Denial, Approval, Split Decision, etc.
    status_condition = Column(String, nullable=False)
    pa_priority = Column(String, default="Any")  # Normal, Urgent, Any
    trigger_type = Column(String, default="Automated")  # Automated, Manual Only
    translation_note = Column(String, default="Commercial / Standard")
    role_requirement = Column(String, default="Standard")
    delivery_channels = Column(String, nullable=False)  # Comma-separated: FTP,FAX
    outputs = Column(String, nullable=False)  # Comma-separated: DENIAL FTP,DENIAL FAX
    notes = Column(Text, default="")
    created_at = Column(DateTime, default=datetime.utcnow)


class TemplateDocument(Base):
    __tablename__ = "template_documents"

    id = Column(Integer, primary_key=True, index=True)
    file_name = Column(String, unique=True, nullable=False, index=True)
    lob = Column(String, nullable=False, index=True)  # MEDICAID, COMMERCIAL
    product = Column(String, default="HPH")
    task_category = Column(String, nullable=False, index=True)
    task_code = Column(String, nullable=False)
    scenario_group = Column(String, nullable=False, index=True)
    status_tag = Column(String, nullable=False)
    pa_priority = Column(String, default="Any")  # Normal, Urgent, Any
    trigger_type = Column(String, default="Automated")  # Automated, Manual Only
    delivery_channel = Column(String, nullable=False, index=True)  # FTP, FAX
    client = Column(String, nullable=False, index=True)
    folder_group = Column(String, nullable=False, index=True)  # Letters, Templates, Fax Forms
    current_version = Column(String, default="v1")
    created_at = Column(DateTime, default=datetime.utcnow)

    versions = relationship(
        "DocumentVersion", back_populates="document", cascade="all, delete-orphan"
    )
    linked_documents = relationship(
        "LinkedDocument", back_populates="template", cascade="all, delete-orphan"
    )


class DocumentVersion(Base):
    __tablename__ = "document_versions"

    id = Column(Integer, primary_key=True, index=True)
    document_id = Column(Integer, ForeignKey("template_documents.id"), nullable=False, index=True)
    version = Column(String, nullable=False)
    effective_date = Column(String, nullable=False)
    raw_content = Column(Text, nullable=False)
    uploaded_by = Column(String, default="Clara Admin")
    created_at = Column(DateTime, default=datetime.utcnow)

    document = relationship("TemplateDocument", back_populates="versions")


class VersionComparison(Base):
    __tablename__ = "version_comparisons"

    id = Column(Integer, primary_key=True, index=True)
    document_id = Column(Integer, ForeignKey("template_documents.id"), nullable=False, index=True)
    document_name = Column(String, nullable=False)
    client = Column(String, nullable=False, index=True)
    folder_group = Column(String, nullable=False, index=True)
    scenario_group = Column(String, default="Denial")
    old_version = Column(String, nullable=False)
    new_version = Column(String, nullable=False)
    delta_percent = Column(Float, nullable=False)
    sections_changed = Column(String, default="")
    audit_status = Column(String, default="Pending Review", index=True)  # Reviewed, Pending Review
    compared_date = Column(String, nullable=False)
    diff_json = Column(Text, nullable=False)  # JSON string of line-by-line, side-by-side, & clause diffs
    created_at = Column(DateTime, default=datetime.utcnow)


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(Integer, primary_key=True, index=True)
    timestamp = Column(DateTime, default=datetime.utcnow, index=True)
    actor = Column(String, default="Clara Admin")
    role = Column(String, default="Admin")
    action = Column(String, nullable=False, index=True)
    target = Column(String, nullable=False)
    status = Column(String, default="Logged")  # Reviewed, Pending Review, Logged
    details = Column(Text, default="")


class TriggerGridSheet1Row(Base):
    """Exact representation of Sheet1 (NovoLogix Exception Trigger Grid, 40 rows x 56 columns)."""
    __tablename__ = "trigger_grid_sheet1"

    id = Column(Integer, primary_key=True, index=True)
    row_order = Column(Integer, default=0, index=True)
    line_of_business = Column(String, default="", index=True)
    exception_group_name = Column(String, default="", index=True)
    benefit_type = Column(String, default="", index=True)
    policy_state = Column(String, default="", index=True)
    drug_name = Column(String, default="N/A")
    rendering_provider_network = Column(String, default="ANY")
    preferred_language = Column(String, default="ANY", index=True)
    entity_type = Column(String, default="N/A")
    request_category = Column(String, default="N/A")
    stacking_appeal_documents = Column(String, default="N/A")
    outputs_json = Column(Text, default="{}")  # Dict keyed by column letter K..BD
    updated_by = Column(String, default="System Import")
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class LetterCatalogSheet2Row(Base):
    """Exact representation of Sheet2 (Medicare, Medicaid & Commercial Letter Catalog, 167 rows x 13 columns)."""
    __tablename__ = "letter_catalog_sheet2"

    id = Column(Integer, primary_key=True, index=True)
    row_order = Column(Integer, default=0, index=True)
    mvp_letter_name = Column(String, default="", index=True)
    lob = Column(String, default="", index=True)
    recipient_version = Column(String, default="")
    letter_type_status = Column(String, default="", index=True)
    trigger_required = Column(String, default="")
    language = Column(String, default="", index=True)
    state = Column(String, default="", index=True)
    keyword_rule = Column(Text, default="")
    dropdown_reasons = Column(String, default="")
    md_name_signature = Column(String, default="")
    reviewed_with_mvp = Column(String, default="")
    nlx_letter_name = Column(Text, default="")
    notes = Column(Text, default="")
    updated_by = Column(String, default="System Import")
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class UserAccount(Base):
    """Registered user with Admin-authorized status, role, and granular module permissions."""
    __tablename__ = "user_accounts"

    id = Column(Integer, primary_key=True, index=True)
    user_code = Column(String, unique=True, nullable=False, index=True)  # e.g. ADMIN-001, USR-002
    full_name = Column(String, nullable=False)
    email = Column(String, unique=True, nullable=False, index=True)
    department = Column(String, default="Compliance Operations")
    password_hash = Column(String, nullable=False)
    role = Column(String, default="Viewer")  # Admin, Editor, Viewer
    requested_role = Column(String, default="Viewer")
    status = Column(String, default="pending", index=True)  # pending, active, suspended
    permissions_json = Column(Text, default="[]")  # JSON list of allowed module keys
    authorized_by = Column(String, default="")
    created_at = Column(DateTime, default=datetime.utcnow)


class UserSession(Base):
    """Server-side bearer token session."""
    __tablename__ = "user_sessions"

    id = Column(Integer, primary_key=True, index=True)
    token = Column(String, unique=True, nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("user_accounts.id"), nullable=False, index=True)
    created_at = Column(DateTime, default=datetime.utcnow)


class LinkedDocument(Base):
    """Document instance linked back to its source TemplateDocument & naming convention."""
    __tablename__ = "linked_documents"

    id = Column(Integer, primary_key=True, index=True)
    template_id = Column(Integer, ForeignKey("template_documents.id"), nullable=False, index=True)
    file_name = Column(String, unique=True, nullable=False, index=True)
    naming_convention = Column(
        String,
        default="{LOB}_{Product}_{TaskCode}_{DocumentOrRule}_{Scenario}_{Channel}_{Client}_v{Version}.{ext}",
    )
    convention_matches = Column(Boolean, default=True, index=True)
    document_type = Column(String, default="Letter")
    client = Column(String, default="", index=True)
    scenario_group = Column(String, default="", index=True)
    delivery_channel = Column(String, default="")
    lob = Column(String, default="")
    current_version = Column(String, default="v1")
    content = Column(Text, default="")
    storage_path = Column(String, default="")
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    template = relationship("TemplateDocument", back_populates="linked_documents")
