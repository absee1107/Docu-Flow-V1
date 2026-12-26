from datetime import datetime
from typing import List, Optional, Dict, Any
from pydantic import BaseModel, ConfigDict


class ClientOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    code: str
    protocol: str
    active: bool = True
    created_at: datetime


class ClientCreate(BaseModel):
    name: str
    code: Optional[str] = None
    protocol: str = "FTP"
    active: bool = True


class ClientUpdate(BaseModel):
    name: Optional[str] = None
    code: Optional[str] = None
    protocol: Optional[str] = None
    active: Optional[bool] = None


class TriggerRuleBase(BaseModel):
    rule_name: str
    scenario_group: str
    status_condition: str
    pa_priority: str = "Any"
    trigger_type: str = "Automated"
    translation_note: str = "Commercial / Standard"
    role_requirement: str = "Standard"
    delivery_channels: str = "FTP,FAX"
    outputs: str
    notes: str = ""


class TriggerRuleCreate(TriggerRuleBase):
    pass


class TriggerRuleOut(TriggerRuleBase):
    model_config = ConfigDict(from_attributes=True)
    id: int


class DocumentVersionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    document_id: int
    version: str
    effective_date: str
    raw_content: str
    uploaded_by: str
    created_at: datetime


class TemplateDocOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    file_name: str
    lob: str
    product: str
    task_category: str
    task_code: str
    scenario_group: str
    status_tag: str
    pa_priority: str
    trigger_type: str
    delivery_channel: str
    client: str
    folder_group: str
    current_version: str
    created_at: datetime
    linked_documents_count: Optional[int] = 0
    naming_convention: Optional[str] = "{LOB}_{Product}_{TaskCode}_{DocumentOrRule}_{Scenario}_{Channel}_{Client}_v{Version}.{ext}"


class TemplateDocDetailOut(TemplateDocOut):
    versions: List[DocumentVersionOut] = []


class TemplateDocCreate(BaseModel):
    file_name: str
    lob: str = "COMMERCIAL"
    product: str = "HPH"
    task_category: str
    scenario_group: str
    status_tag: str
    pa_priority: str = "Any"
    trigger_type: str = "Automated"
    delivery_channel: str = "FTP"
    client: str
    folder_group: str = "Letters"
    current_version: str = "v1"
    raw_content: Optional[str] = None


class MatrixSummary(BaseModel):
    total_rules: int
    total_matching_templates: int
    ftp_count: int
    fax_count: int
    medicaid_count: int
    commercial_count: int
    manual_rule_count: int


class MatrixResponse(BaseModel):
    rules: List[TriggerRuleOut]
    matching_templates: List[TemplateDocOut]
    available_filters: Dict[str, List[str]]
    all_options: Dict[str, List[str]]
    summary: MatrixSummary


class ComparisonSummaryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    document_id: int
    document_name: str
    client: str
    folder_group: str
    scenario_group: str
    old_version: str
    new_version: str
    delta_percent: float
    sections_changed: str
    audit_status: str
    compared_date: str


class ComparisonDetailOut(ComparisonSummaryOut):
    diff_data: Dict[str, Any]
    old_content: str = ""
    new_content: str = ""


class DirectCompareRequest(BaseModel):
    document_id: int
    old_version: str
    new_version: str
    old_text: Optional[str] = None
    new_text: Optional[str] = None
    save_comparison: bool = False


class AuditStatusUpdate(BaseModel):
    audit_status: str  # "Reviewed" or "Pending Review"


class AuditLogOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    timestamp: datetime
    actor: str
    role: str
    action: str
    target: str
    status: str
    details: str


class AuthRoleProfile(BaseModel):
    id: str
    name: str
    email: str
    role: str
    department: str
    clearance: str
    code: str


class DashboardResponse(BaseModel):
    selection_mode: str = "all"
    selected_clients: List[str] = []
    available_clients: List[ClientOut] = []
    kpis: Dict[str, Any]
    scenario_breakdown: List[Dict[str, Any]]
    task_category_breakdown: List[Dict[str, Any]]
    client_compliance: List[Dict[str, Any]]
    client_health_index: List[Dict[str, Any]] = []
    per_client_breakdown: List[Dict[str, Any]] = []
    charts: Dict[str, Any] = {}
    recent_audit_logs: List[AuditLogOut]
    recent_comparisons: List[ComparisonSummaryOut]


class SearchResultResponse(BaseModel):
    query: str
    templates: List[TemplateDocOut]
    rules: List[TriggerRuleOut]
    comparisons: List[ComparisonSummaryOut]


class LinkedDocumentCreate(BaseModel):
    file_name: str
    document_type: Optional[str] = "Letter"
    current_version: Optional[str] = None
    content: Optional[str] = ""
    client: Optional[str] = None
    scenario_group: Optional[str] = None
    delivery_channel: Optional[str] = None
    lob: Optional[str] = None
    storage_path: Optional[str] = ""


class LinkedDocumentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    template_id: int
    template_file_name: Optional[str] = None
    file_name: str
    naming_convention: str
    convention_matches: bool
    document_type: str
    client: str
    scenario_group: str
    delivery_channel: str
    lob: str
    current_version: str
    storage_path: Optional[str] = ""
    mismatches: List[Dict[str, Any]] = []
    created_at: datetime
    updated_at: datetime


class LinkedDocumentViewOut(BaseModel):
    document: LinkedDocumentOut
    template: TemplateDocOut
    naming_convention_breakdown: Dict[str, Any]
    convention_matches: bool
    mismatches: List[Dict[str, Any]]
    suggestions: List[str] = []
    applicable_rules: List[TriggerRuleOut] = []
    content: str
    versions: List[Dict[str, Any]]
    diff_summary: Optional[Dict[str, Any]] = None


class ConventionValidateRequest(BaseModel):
    template_id: int
    file_name: str


class ConventionValidateOut(BaseModel):
    matches: bool
    mismatches: List[Dict[str, Any]]
    parsed: Dict[str, Any]
    template_parsed: Dict[str, Any]
    suggestions: List[str]


class UserProfileOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    email: str
    role: str
    team: str
    active: bool


class TrackerTicketOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    ticket_number: str
    tracker_source: str
    title: str
    assignee_id: Optional[int]
    assignee_name: Optional[str] = ""
    status: str
    priority: str
    task_category: str
    client: str
    scenario_group: str
    created_at: datetime
    completed_at: Optional[datetime]
    due_date: Optional[datetime]
    external_url: str


class ErrorRecordOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    user_id: int
    user_name: Optional[str] = ""
    ticket_id: Optional[int]
    ticket_number: Optional[str] = ""
    error_type: str
    severity: str
    description: str
    detected_at: datetime
    resolved_at: Optional[datetime]
    resolved_by_id: Optional[int]


class ErrorRecordCreate(BaseModel):
    user_id: int
    ticket_id: Optional[int] = None
    template_id: Optional[int] = None
    error_type: Optional[str] = "Other"
    severity: Optional[str] = "Medium"
    description: str = ""


class UserMonthlyMetric(BaseModel):
    user_id: int
    user_name: str
    role: str
    tickets_completed: int
    tickets_open: int
    tickets_in_progress: int
    tickets_blocked: int
    tickets_reopened: int
    total_work_minutes: int
    avg_work_minutes_per_ticket: float
    errors_total: int
    errors_by_type: Dict[str, int]
    errors_resolved: int
    errors_open: int
    error_rate_percent: float
    on_time_completion_percent: float


class MonthlyPerformanceOut(BaseModel):
    month: str
    users: List[UserMonthlyMetric]
    team_totals: Dict[str, Any]


class TrendPoint(BaseModel):
    month: str
    user_id: int
    user_name: str
    tickets_completed: int
    errors_total: int
    error_rate_percent: float
    work_minutes: int


class TrackerSyncRequest(BaseModel):
    source: str  # mock, jira, snow, azdo
    since: Optional[str] = None


class TrackerSyncResult(BaseModel):
    source: str
    tickets_fetched: int
    tickets_updated: int
    status: str
    message: str
    synced_at: datetime


class TrackerSyncLogOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    tracker_source: str
    synced_at: datetime
    tickets_fetched: int
    tickets_updated: int
    status: str
    message: str
