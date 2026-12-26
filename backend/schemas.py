from datetime import datetime
from typing import List, Optional, Dict, Any
from pydantic import BaseModel, ConfigDict


class ClientOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    code: str
    protocol: str
    created_at: datetime


class ClientCreate(BaseModel):
    name: str
    code: Optional[str] = None
    protocol: str = "FTP"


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
    kpis: Dict[str, Any]
    scenario_breakdown: List[Dict[str, Any]]
    task_category_breakdown: List[Dict[str, Any]]
    client_compliance: List[Dict[str, Any]]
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
