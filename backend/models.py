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
    active = Column(Boolean, default=True)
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
    ticket_number = Column(String, default="")
    content_hash = Column(String, default="", index=True)
    previous_hash = Column(String, default="")
    chain_hash = Column(String, default="")
    storage_backend = Column(String, default="local")
    storage_key = Column(String, default="")
    file_size_bytes = Column(Integer, default=0)
    mime_type = Column(String, default="text/plain")
    legal_hold = Column(Boolean, default=False)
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
    ticket_number = Column(String, default="")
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
    ticket_number = Column(String, default="")
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    template = relationship("TemplateDocument", back_populates="linked_documents")


class UserProfile(Base):
    """Operations team member tracked in the Person-Wise Monthly Performance Dashboard."""
    __tablename__ = "user_profiles"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, unique=True, nullable=False, index=True)
    email = Column(String, default="")
    role = Column(String, default="Ops User")  # Admin, Ops User, IRE User, Auditor
    team = Column(String, default="Compliance Ops")
    active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    tickets = relationship("TrackerTicket", back_populates="assignee")
    work_logs = relationship("WorkLog", back_populates="user")
    errors = relationship("ErrorRecord", back_populates="user", foreign_keys="ErrorRecord.user_id")


class TrackerTicket(Base):
    __tablename__ = "tracker_tickets"

    id = Column(Integer, primary_key=True, index=True)
    ticket_number = Column(String, unique=True, nullable=False, index=True)
    tracker_source = Column(String, default="Jira")  # Jira, ServiceNow, Azure DevOps, TrackerFile, Mock, Manual
    title = Column(String, default="")
    assignee_id = Column(Integer, ForeignKey("user_profiles.id"), nullable=True, index=True)
    status = Column(String, default="Open", index=True)  # Open, In Progress, Completed, Blocked, Reopened
    priority = Column(String, default="Medium")
    task_category = Column(String, default="")
    client = Column(String, default="")
    scenario_group = Column(String, default="")
    created_at = Column(DateTime, default=datetime.utcnow)
    completed_at = Column(DateTime, nullable=True, index=True)
    due_date = Column(DateTime, nullable=True)
    external_url = Column(String, default="")

    assignee = relationship("UserProfile", back_populates="tickets")
    work_logs = relationship("WorkLog", back_populates="ticket", cascade="all, delete-orphan")
    errors = relationship("ErrorRecord", back_populates="ticket")


class WorkLog(Base):
    __tablename__ = "work_logs"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("user_profiles.id"), nullable=False, index=True)
    ticket_id = Column(Integer, ForeignKey("tracker_tickets.id"), nullable=True, index=True)
    template_id = Column(Integer, ForeignKey("template_documents.id"), nullable=True)
    linked_document_id = Column(Integer, ForeignKey("linked_documents.id"), nullable=True)
    action_type = Column(String, default="Build")  # Build, Edit, Content Test, Trigger Test, Review, Fix
    duration_minutes = Column(Integer, default=30)
    processed_at = Column(DateTime, default=datetime.utcnow, index=True)
    notes = Column(Text, default="")

    user = relationship("UserProfile", back_populates="work_logs")
    ticket = relationship("TrackerTicket", back_populates="work_logs")


class ErrorRecord(Base):
    __tablename__ = "error_records"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("user_profiles.id"), nullable=False, index=True)
    ticket_id = Column(Integer, ForeignKey("tracker_tickets.id"), nullable=True, index=True)
    template_id = Column(Integer, ForeignKey("template_documents.id"), nullable=True)
    error_type = Column(String, default="Other")  # Naming Convention, Content, Trigger, Translation, Formatting, Other
    severity = Column(String, default="Medium")  # Low, Medium, High, Critical
    description = Column(Text, default="")
    detected_at = Column(DateTime, default=datetime.utcnow, index=True)
    resolved_at = Column(DateTime, nullable=True)
    resolved_by_id = Column(Integer, ForeignKey("user_profiles.id"), nullable=True)

    user = relationship("UserProfile", back_populates="errors", foreign_keys=[user_id])
    ticket = relationship("TrackerTicket", back_populates="errors")


class TrackerSyncLog(Base):
    __tablename__ = "tracker_sync_logs"

    id = Column(Integer, primary_key=True, index=True)
    tracker_source = Column(String, nullable=False)
    synced_at = Column(DateTime, default=datetime.utcnow, index=True)
    tickets_fetched = Column(Integer, default=0)
    tickets_updated = Column(Integer, default=0)
    status = Column(String, default="Success")  # Success, Partial, Failed
    message = Column(Text, default="")


class RetentionPolicy(Base):
    """Per-task-category lifecycle tiering & retention policy."""
    __tablename__ = "retention_policies"

    id = Column(Integer, primary_key=True, index=True)
    task_category = Column(String, unique=True, nullable=False, index=True)
    active_days = Column(Integer, default=365)
    archive_days = Column(Integer, default=1825)
    retain_days = Column(Integer, default=2555)
    legal_hold_default = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.utcnow)


class PendingPurge(Base):
    """Two-person approval record for deleting a stored DocumentVersion binary."""
    __tablename__ = "pending_purges"

    id = Column(Integer, primary_key=True, index=True)
    document_version_id = Column(Integer, ForeignKey("document_versions.id"), nullable=False, index=True)
    requested_by_id = Column(Integer, ForeignKey("user_accounts.id"), nullable=False, index=True)
    requested_at = Column(DateTime, default=datetime.utcnow)
    reason = Column(Text, default="")
    status = Column(String, default="Pending", index=True)  # Pending, Approved, Rejected
    approved_by_id = Column(Integer, ForeignKey("user_accounts.id"), nullable=True)
    approved_at = Column(DateTime, nullable=True)

    version = relationship("DocumentVersion")
    requested_by = relationship("UserAccount", foreign_keys=[requested_by_id])
    approved_by = relationship("UserAccount", foreign_keys=[approved_by_id])
