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
