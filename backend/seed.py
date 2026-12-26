import json
import os
from sqlalchemy.orm import Session
from models import (
    ClientEntity,
    TriggerMatrixRule,
    TemplateDocument,
    DocumentVersion,
    VersionComparison,
    AuditLog,
    TriggerGridSheet1Row,
    LetterCatalogSheet2Row,
    UserAccount,
    LinkedDocument,
    UserProfile,
    TrackerTicket,
    WorkLog,
    ErrorRecord,
)
from diff_engine import compute_document_diff
from excel_service import parse_workbook_file
from auth_service import hash_password, ALL_PERMISSION_KEYS, DEFAULT_PERMISSIONS_BY_ROLE
from convention_validator import build_convention_string, validate_against_template

CLIENTS = [
    ("Johnson & Johnson", "JJ", "FTP"),
    ("Pfizer Inc.", "Pfizer", "S3"),
    ("Everest Clinical Care", "Everest", "FTP"),
]

# All 18 exact Exception Trigger Matrix rules
TRIGGER_RULES = [
    ("DENIAL LETTERS", "Denial", "Denied", "Any", "Automated", "Medicaid Only", "Standard", "FTP,FAX", "DENIAL FTP,DENIAL FAX", "Uses translation-Medicaid Only"),
    ("IRE REVIEW (Normal)", "IRE Review", "IRE Review (Manual)", "Normal", "Manual Only", "Commercial / Standard", "IRE User Role", "FAX", "IRE REVIEW FAX", "Must have IRE User Role"),
    ("IRE REVIEW (Urgent)", "IRE Review", "IRE Review (Manual)", "Urgent", "Manual Only", "Commercial / Standard", "IRE User Role", "FAX", "IRE REVIEW FAX", "Must have IRE User Role"),
    ("IRE REVIEW REOPEN (Normal)", "IRE Review", "IRE Review Reopen (Manual)", "Normal", "Manual Only", "Commercial / Standard", "IRE User Role", "FAX", "IRE REVIEW FAX", "Must have IRE User Role"),
    ("IRE REVIEW REOPEN (Urgent)", "IRE Review", "IRE Review Reopen (Manual)", "Urgent", "Manual Only", "Commercial / Standard", "IRE User Role", "FAX", "IRE REVIEW FAX", "Must have IRE User Role"),
    ("SPLIT DECISION LETTERS", "Split Decision", "Split Decision", "Any", "Automated", "Medicaid Only", "Standard", "FTP,FAX", "SPLIT DECISION FTP,SPLIT DECISION FAX", "Uses translation-Medicaid Only"),
    ("Peer to Peer DENIAL LETTERS", "Denial", "Denied", "Any", "Automated", "Commercial / Standard", "Standard", "FTP,FAX", "DENIAL FTP,DENIAL FAX", "Peer to Peer clinical denial routing"),
    ("OON DENIAL LETTERS", "Denial", "Denied", "Any", "Automated", "Commercial / Standard", "Standard", "FTP,FAX", "DENIAL FTP,DENIAL FAX", "Out-of-network denial routing"),
    ("ADMIN DENIAL LETTERS", "Denial", "Admin Denied", "Any", "Automated", "Medicaid Only", "Standard", "FTP,FAX", "DENIAL FTP,DENIAL FAX", "Uses translation-Medicaid Only"),
    ("REOPEN / RECONSIDERATION DENIAL LETTERS", "Denial", "Denied", "Any", "Automated", "Commercial / Standard", "Standard", "FTP,FAX", "DENIAL FTP,DENIAL FAX", "Reopen and reconsideration denial output"),
    ("REOPEN SPLIT DECISION / RECONSIDERATION SPLIT DECISION LETTERS", "Split Decision", "Split Decision", "Any", "Automated", "Medicaid Only", "Standard", "FTP,FAX", "SPLIT DECISION FTP,SPLIT DECISION FAX", "Uses translation-Medicaid Only"),
    ("VT ACKNOWLEDGEMENT", "VT Acknowledgement", "ANY (Incomplete, Tech Review, Provider Action)", "Any", "Manual Only", "Commercial / Standard", "Standard", "FAX", "FAX", "MANUAL TRIGGER ONLY"),
    ("ADDITIONAL INFO LETTERS", "Pending / Additional Info", "Provider Action", "Any", "Manual Only", "Commercial / Standard", "Standard", "FTP,FAX", "ADDITIONAL INFO FTP,ADDITIONAL INFO FAX", "Provider Action = Manually Triggered"),
    ("DISMISSAL LETTERS", "Dismissal", "Dismissed", "Any", "Automated", "Commercial / Standard", "Standard", "FTP,FAX", "DISMISSAL FTP,DISMISSAL FAX", "Standard dismissal notification"),
    ("WITHDRAWAL LETTERS", "Withdrawal", "Withdrawn", "Any", "Automated", "Commercial / Standard", "Standard", "FTP,FAX", "WITHDRAWAL FTP,WITHDRAWAL FAX", "Standard withdrawal confirmation"),
    ("REOPEN / RECONSIDERATION APPROVAL LETTERS", "Approval", "Approved", "Any", "Automated", "Commercial / Standard", "Standard", "FTP,FAX", "APPROVALS FTP,APPROVALS FAX", "Initial approval letters generate with Modifications"),
    ("Peer to Peer APPROVAL LETTERS", "Approval", "Approved", "Any", "Automated", "Commercial / Standard", "Standard", "FTP,FAX", "APPROVALS FTP,APPROVALS FAX", "Initial approval letters generate with Modifications"),
    ("APPROVAL LETTERS", "Approval", "Approved", "Any", "Automated", "Medicaid Only", "Standard", "FTP,FAX", "APPROVALS FTP,APPROVALS FAX", "Letters will generate with Modifications; Uses translation-Medicaid Only"),
]

# 100 sample templates (10 per operational task category)
# Tuple: (file_name, task_category, task_code, scenario_group, status_tag, channel, client, folder_group)
SAMPLE_TEMPLATES = [
    # 1. FAX Forms Content Tests
    ("MEDICAID_HPH_FFCT_DenialCoverSheet_Denied_FAX_JJ_v1.pdf", "FAX Forms Content Tests", "FFCT", "Denial", "Denied", "FAX", "Johnson & Johnson", "Fax Forms"),
    ("COMMERCIAL_HPH_FFCT_ProviderFaxback_Denied_FAX_Pfizer_v2.pdf", "FAX Forms Content Tests", "FFCT", "Denial", "Denied", "FAX", "Pfizer Inc.", "Fax Forms"),
    ("MEDICAID_HPH_FFCT_SplitDecisionForm_SplitDecision_FAX_Everest_v1.pdf", "FAX Forms Content Tests", "FFCT", "Split Decision", "Split Decision", "FAX", "Everest Clinical Care", "Fax Forms"),
    ("COMMERCIAL_HPH_FFCT_AdminDenialNotice_AdminDenied_FAX_JJ_v3.pdf", "FAX Forms Content Tests", "FFCT", "Denial", "Admin Denied", "FAX", "Johnson & Johnson", "Fax Forms"),
    ("MEDICAID_HPH_FFCT_AdditionalInfoReq_ProviderAction_FAX_Pfizer_v2.pdf", "FAX Forms Content Tests", "FFCT", "Pending / Additional Info", "Provider Action", "FAX", "Pfizer Inc.", "Fax Forms"),
    ("COMMERCIAL_HPH_FFCT_VTAckForm_ManualAny_FAX_Everest_v1.pdf", "FAX Forms Content Tests", "FFCT", "VT Acknowledgement", "ANY", "FAX", "Everest Clinical Care", "Fax Forms"),
    ("MEDICAID_HPH_FFCT_ApprovalSummary_Approved_FAX_JJ_v2.pdf", "FAX Forms Content Tests", "FFCT", "Approval", "Approved", "FAX", "Johnson & Johnson", "Fax Forms"),
    ("COMMERCIAL_HPH_FFCT_DismissalNotice_Dismissed_FAX_Pfizer_v1.pdf", "FAX Forms Content Tests", "FFCT", "Dismissal", "Dismissed", "FAX", "Pfizer Inc.", "Fax Forms"),
    ("MEDICAID_HPH_FFCT_WithdrawalAck_Withdrawn_FAX_Everest_v2.pdf", "FAX Forms Content Tests", "FFCT", "Withdrawal", "Withdrawn", "FAX", "Everest Clinical Care", "Fax Forms"),
    ("COMMERCIAL_HPH_FFCT_P2PDenialFax_Denied_FAX_JJ_v3.pdf", "FAX Forms Content Tests", "FFCT", "Denial", "Denied", "FAX", "Johnson & Johnson", "Fax Forms"),
    # 2. Fax Form Trigger Tests
    ("COMMERCIAL_HPH_FFTT_DenialAutoFax_Denied_FAX_JJ_v1.pdf", "Fax Form Trigger Tests", "FFTT", "Denial", "Denied", "FAX", "Johnson & Johnson", "Fax Forms"),
    ("MEDICAID_HPH_FFTT_IRENormalFax_IREReviewNormal_FAX_Pfizer_v2.pdf", "Fax Form Trigger Tests", "FFTT", "IRE Review", "IRE Review (Manual)", "FAX", "Pfizer Inc.", "Fax Forms"),
    ("COMMERCIAL_HPH_FFTT_IREUrgentFax_IREReviewUrgent_FAX_Everest_v1.pdf", "Fax Form Trigger Tests", "FFTT", "IRE Review", "IRE Review (Manual)", "FAX", "Everest Clinical Care", "Fax Forms"),
    ("MEDICAID_HPH_FFTT_IREReopenNormal_IREReviewReopenNormal_FAX_JJ_v1.pdf", "Fax Form Trigger Tests", "FFTT", "IRE Review", "IRE Review Reopen (Manual)", "FAX", "Johnson & Johnson", "Fax Forms"),
    ("COMMERCIAL_HPH_FFTT_IREReopenUrgent_IREReviewReopenUrgent_FAX_Pfizer_v2.pdf", "Fax Form Trigger Tests", "FFTT", "IRE Review", "IRE Review Reopen (Manual)", "FAX", "Pfizer Inc.", "Fax Forms"),
    ("MEDICAID_HPH_FFTT_VTAckManual_Incomplete_FAX_Everest_v1.pdf", "Fax Form Trigger Tests", "FFTT", "VT Acknowledgement", "Incomplete", "FAX", "Everest Clinical Care", "Fax Forms"),
    ("COMMERCIAL_HPH_FFTT_VTAckTechReview_TechReview_FAX_JJ_v2.pdf", "Fax Form Trigger Tests", "FFTT", "VT Acknowledgement", "Tech Review", "FAX", "Johnson & Johnson", "Fax Forms"),
    ("MEDICAID_HPH_FFTT_AddInfoManual_ProviderAction_FAX_Pfizer_v1.pdf", "Fax Form Trigger Tests", "FFTT", "Pending / Additional Info", "Provider Action", "FAX", "Pfizer Inc.", "Fax Forms"),
    ("COMMERCIAL_HPH_FFTT_ReopenApproval_Approved_FAX_Everest_v2.pdf", "Fax Form Trigger Tests", "FFTT", "Approval", "Approved", "FAX", "Everest Clinical Care", "Fax Forms"),
    ("MEDICAID_HPH_FFTT_OONDenialFax_Denied_FAX_JJ_v1.pdf", "Fax Form Trigger Tests", "FFTT", "Denial", "Denied", "FAX", "Johnson & Johnson", "Fax Forms"),
    # 3. Fax Form Builds
    ("MEDICAID_HPH_FFB_DenialTranslationFax_Denied_FAX_JJ_v3.pdf", "Fax Form Builds", "FFB", "Denial", "Denied", "FAX", "Johnson & Johnson", "Fax Forms"),
    ("COMMERCIAL_HPH_FFB_SplitDecisionFax_SplitDecision_FAX_Pfizer_v2.pdf", "Fax Form Builds", "FFB", "Split Decision", "Split Decision", "FAX", "Pfizer Inc.", "Fax Forms"),
    ("MEDICAID_HPH_FFB_AdminDenialFax_AdminDenied_FAX_Everest_v1.pdf", "Fax Form Builds", "FFB", "Denial", "Admin Denied", "FAX", "Everest Clinical Care", "Fax Forms"),
    ("COMMERCIAL_HPH_FFB_P2PApprovalFax_Approved_FAX_JJ_v2.pdf", "Fax Form Builds", "FFB", "Approval", "Approved", "FAX", "Johnson & Johnson", "Fax Forms"),
    ("MEDICAID_HPH_FFB_ReconsiderationDenial_Denied_FAX_Pfizer_v3.pdf", "Fax Form Builds", "FFB", "Denial", "Denied", "FAX", "Pfizer Inc.", "Fax Forms"),
    ("COMMERCIAL_HPH_FFB_ReconsiderationSplit_SplitDecision_FAX_Everest_v1.pdf", "Fax Form Builds", "FFB", "Split Decision", "Split Decision", "FAX", "Everest Clinical Care", "Fax Forms"),
    ("MEDICAID_HPH_FFB_DismissalFax_Dismissed_FAX_JJ_v2.pdf", "Fax Form Builds", "FFB", "Dismissal", "Dismissed", "FAX", "Johnson & Johnson", "Fax Forms"),
    ("COMMERCIAL_HPH_FFB_WithdrawalFax_Withdrawn_FAX_Pfizer_v1.pdf", "Fax Form Builds", "FFB", "Withdrawal", "Withdrawn", "FAX", "Pfizer Inc.", "Fax Forms"),
    ("MEDICAID_HPH_FFB_AdditionalInfoFax_ProviderAction_FAX_Everest_v3.pdf", "Fax Form Builds", "FFB", "Pending / Additional Info", "Provider Action", "FAX", "Everest Clinical Care", "Fax Forms"),
    ("COMMERCIAL_HPH_FFB_InitialApprovalMod_Approved_FAX_JJ_v2.pdf", "Fax Form Builds", "FFB", "Approval", "Approved", "FAX", "Johnson & Johnson", "Fax Forms"),
    # 4. Letter Builds/Edit
    ("COMMERCIAL_HPH_LBE_DenialLetter_MVP_ADL_Denied_FTP_JJ_v3.docx", "Letter Builds/Edit", "LBE", "Denial", "Denied", "FTP", "Johnson & Johnson", "Letters"),
    ("MEDICAID_HPH_LBE_DenialLetter_Spanish_Denied_FTP_Pfizer_v2.docx", "Letter Builds/Edit", "LBE", "Denial", "Denied", "FTP", "Pfizer Inc.", "Letters"),
    ("COMMERCIAL_HPH_LBE_SplitDecisionLetter_SplitDecision_FTP_Everest_v1.docx", "Letter Builds/Edit", "LBE", "Split Decision", "Split Decision", "FTP", "Everest Clinical Care", "Letters"),
    ("MEDICAID_HPH_LBE_AdminDenialLetter_AdminDenied_FTP_JJ_v4.docx", "Letter Builds/Edit", "LBE", "Denial", "Admin Denied", "FTP", "Johnson & Johnson", "Letters"),
    ("COMMERCIAL_HPH_LBE_P2PDenialLetter_Denied_FTP_Pfizer_v2.docx", "Letter Builds/Edit", "LBE", "Denial", "Denied", "FTP", "Pfizer Inc.", "Letters"),
    ("MEDICAID_HPH_LBE_OONDenialLetter_Denied_FTP_Everest_v1.docx", "Letter Builds/Edit", "LBE", "Denial", "Denied", "FTP", "Everest Clinical Care", "Letters"),
    ("COMMERCIAL_HPH_LBE_ReopenApprovalLetter_Approved_FTP_JJ_v3.docx", "Letter Builds/Edit", "LBE", "Approval", "Approved", "FTP", "Johnson & Johnson", "Letters"),
    ("MEDICAID_HPH_LBE_ApprovalWithMod_Approved_FTP_Pfizer_v2.docx", "Letter Builds/Edit", "LBE", "Approval", "Approved", "FTP", "Pfizer Inc.", "Letters"),
    ("COMMERCIAL_HPH_LBE_DismissalLetter_Dismissed_FTP_Everest_v1.docx", "Letter Builds/Edit", "LBE", "Dismissal", "Dismissed", "FTP", "Everest Clinical Care", "Letters"),
    ("MEDICAID_HPH_LBE_WithdrawalLetter_Withdrawn_FTP_JJ_v2.docx", "Letter Builds/Edit", "LBE", "Withdrawal", "Withdrawn", "FTP", "Johnson & Johnson", "Letters"),
    # 5. Letter Content Tests
    ("MEDICAID_HPH_LCT_DenialAppealRights_Denied_FTP_JJ_v2.docx", "Letter Content Tests", "LCT", "Denial", "Denied", "FTP", "Johnson & Johnson", "Letters"),
    ("COMMERCIAL_HPH_LCT_SplitDecisionClauses_SplitDecision_FTP_Pfizer_v1.docx", "Letter Content Tests", "LCT", "Split Decision", "Split Decision", "FTP", "Pfizer Inc.", "Letters"),
    ("MEDICAID_HPH_LCT_TranslationAccuracy_Denied_FTP_Everest_v3.docx", "Letter Content Tests", "LCT", "Denial", "Denied", "FTP", "Everest Clinical Care", "Letters"),
    ("COMMERCIAL_HPH_LCT_AdminDenialText_AdminDenied_FTP_JJ_v1.docx", "Letter Content Tests", "LCT", "Denial", "Admin Denied", "FTP", "Johnson & Johnson", "Letters"),
    ("MEDICAID_HPH_LCT_AddInfoChecklist_ProviderAction_FTP_Pfizer_v2.docx", "Letter Content Tests", "LCT", "Pending / Additional Info", "Provider Action", "FTP", "Pfizer Inc.", "Letters"),
    ("COMMERCIAL_HPH_LCT_P2PApprovalMod_Approved_FTP_Everest_v1.docx", "Letter Content Tests", "LCT", "Approval", "Approved", "FTP", "Everest Clinical Care", "Letters"),
    ("MEDICAID_HPH_LCT_ReconsiderationDenial_Denied_FTP_JJ_v2.docx", "Letter Content Tests", "LCT", "Denial", "Denied", "FTP", "Johnson & Johnson", "Letters"),
    ("COMMERCIAL_HPH_LCT_DismissalReasonCode_Dismissed_FTP_Pfizer_v1.docx", "Letter Content Tests", "LCT", "Dismissal", "Dismissed", "FTP", "Pfizer Inc.", "Letters"),
    ("MEDICAID_HPH_LCT_WithdrawalConfirm_Withdrawn_FTP_Everest_v2.docx", "Letter Content Tests", "LCT", "Withdrawal", "Withdrawn", "FTP", "Everest Clinical Care", "Letters"),
    ("COMMERCIAL_HPH_LCT_OONNoticeLanguage_Denied_FTP_JJ_v3.docx", "Letter Content Tests", "LCT", "Denial", "Denied", "FTP", "Johnson & Johnson", "Letters"),
    # 6. Letter Trigger Tests
    ("COMMERCIAL_HPH_LTT_DenialFTPTrigger_Denied_FTP_JJ_v1.docx", "Letter Trigger Tests", "LTT", "Denial", "Denied", "FTP", "Johnson & Johnson", "Letters"),
    ("MEDICAID_HPH_LTT_SplitDecisionTrigger_SplitDecision_FTP_Pfizer_v2.docx", "Letter Trigger Tests", "LTT", "Split Decision", "Split Decision", "FTP", "Pfizer Inc.", "Letters"),
    ("COMMERCIAL_HPH_LTT_P2PDenialTrigger_Denied_FTP_Everest_v1.docx", "Letter Trigger Tests", "LTT", "Denial", "Denied", "FTP", "Everest Clinical Care", "Letters"),
    ("MEDICAID_HPH_LTT_AdminDenialTrigger_AdminDenied_FTP_JJ_v2.docx", "Letter Trigger Tests", "LTT", "Denial", "Admin Denied", "FTP", "Johnson & Johnson", "Letters"),
    ("COMMERCIAL_HPH_LTT_ReopenDenialTrigger_Denied_FTP_Pfizer_v1.docx", "Letter Trigger Tests", "LTT", "Denial", "Denied", "FTP", "Pfizer Inc.", "Letters"),
    ("MEDICAID_HPH_LTT_ReopenSplitTrigger_SplitDecision_FTP_Everest_v2.docx", "Letter Trigger Tests", "LTT", "Split Decision", "Split Decision", "FTP", "Everest Clinical Care", "Letters"),
    ("COMMERCIAL_HPH_LTT_AddInfoManualTrig_ProviderAction_FTP_JJ_v1.docx", "Letter Trigger Tests", "LTT", "Pending / Additional Info", "Provider Action", "FTP", "Johnson & Johnson", "Letters"),
    ("MEDICAID_HPH_LTT_DismissalFTPTrigger_Dismissed_FTP_Pfizer_v2.docx", "Letter Trigger Tests", "LTT", "Dismissal", "Dismissed", "FTP", "Pfizer Inc.", "Letters"),
    ("COMMERCIAL_HPH_LTT_WithdrawalTrigger_Withdrawn_FTP_Everest_v1.docx", "Letter Trigger Tests", "LTT", "Withdrawal", "Withdrawn", "FTP", "Everest Clinical Care", "Letters"),
    ("MEDICAID_HPH_LTT_InitialApprovalTrig_Approved_FTP_JJ_v3.docx", "Letter Trigger Tests", "LTT", "Approval", "Approved", "FTP", "Johnson & Johnson", "Letters"),
    # 7. Med Policy Builds
    ("COMMERCIAL_HPH_MPB_Tier3Experimental_Denied_FTP_JJ_v2.pdf", "Med Policy Builds", "MPB", "Denial", "Denied", "FTP", "Johnson & Johnson", "Templates"),
    ("MEDICAID_HPH_MPB_MedicalNecessityIVB_Denied_FTP_Pfizer_v1.pdf", "Med Policy Builds", "MPB", "Denial", "Denied", "FTP", "Pfizer Inc.", "Templates"),
    ("COMMERCIAL_HPH_MPB_OutOfNetworkRule_Denied_FTP_Everest_v3.pdf", "Med Policy Builds", "MPB", "Denial", "Denied", "FTP", "Everest Clinical Care", "Templates"),
    ("MEDICAID_HPH_MPB_PriorAuthOncology_Approved_FTP_JJ_v2.pdf", "Med Policy Builds", "MPB", "Approval", "Approved", "FTP", "Johnson & Johnson", "Templates"),
    ("COMMERCIAL_HPH_MPB_StepTherapyPolicy_SplitDecision_FTP_Pfizer_v1.pdf", "Med Policy Builds", "MPB", "Split Decision", "Split Decision", "FTP", "Pfizer Inc.", "Templates"),
    ("MEDICAID_HPH_MPB_DurableMedEquip_Approved_FTP_Everest_v2.pdf", "Med Policy Builds", "MPB", "Approval", "Approved", "FTP", "Everest Clinical Care", "Templates"),
    ("COMMERCIAL_HPH_MPB_CosmeticExclusions_AdminDenied_FTP_JJ_v3.pdf", "Med Policy Builds", "MPB", "Denial", "Admin Denied", "FTP", "Johnson & Johnson", "Templates"),
    ("MEDICAID_HPH_MPB_BehavioralHealthPA_ProviderAction_FTP_Pfizer_v1.pdf", "Med Policy Builds", "MPB", "Pending / Additional Info", "Provider Action", "FTP", "Pfizer Inc.", "Templates"),
    ("COMMERCIAL_HPH_MPB_RadiologyGuidelines_Approved_FTP_Everest_v2.pdf", "Med Policy Builds", "MPB", "Approval", "Approved", "FTP", "Everest Clinical Care", "Templates"),
    ("MEDICAID_HPH_MPB_PharmacySpecialty_Denied_FTP_JJ_v1.pdf", "Med Policy Builds", "MPB", "Denial", "Denied", "FTP", "Johnson & Johnson", "Templates"),
    # 8. Med Policy Content Tests
    ("MEDICAID_HPH_MPCT_ArticleIVSecB_Denied_FTP_JJ_v1.pdf", "Med Policy Content Tests", "MPCT", "Denial", "Denied", "FTP", "Johnson & Johnson", "Templates"),
    ("COMMERCIAL_HPH_MPCT_ClinicalBoardCite_Denied_FTP_Pfizer_v2.pdf", "Med Policy Content Tests", "MPCT", "Denial", "Denied", "FTP", "Pfizer Inc.", "Templates"),
    ("MEDICAID_HPH_MPCT_Appeals180DayRule_Denied_FTP_Everest_v1.pdf", "Med Policy Content Tests", "MPCT", "Denial", "Denied", "FTP", "Everest Clinical Care", "Templates"),
    ("COMMERCIAL_HPH_MPCT_OONBenefitCheck_Denied_FTP_JJ_v2.pdf", "Med Policy Content Tests", "MPCT", "Denial", "Denied", "FTP", "Johnson & Johnson", "Templates"),
    ("MEDICAID_HPH_MPCT_SplitDecisionCrit_SplitDecision_FTP_Pfizer_v1.pdf", "Med Policy Content Tests", "MPCT", "Split Decision", "Split Decision", "FTP", "Pfizer Inc.", "Templates"),
    ("COMMERCIAL_HPH_MPCT_P2PReviewCriteria_Approved_FTP_Everest_v2.pdf", "Med Policy Content Tests", "MPCT", "Approval", "Approved", "FTP", "Everest Clinical Care", "Templates"),
    ("MEDICAID_HPH_MPCT_AdminExclusionDef_AdminDenied_FTP_JJ_v1.pdf", "Med Policy Content Tests", "MPCT", "Denial", "Admin Denied", "FTP", "Johnson & Johnson", "Templates"),
    ("COMMERCIAL_HPH_MPCT_ReconsiderationText_Denied_FTP_Pfizer_v3.pdf", "Med Policy Content Tests", "MPCT", "Denial", "Denied", "FTP", "Pfizer Inc.", "Templates"),
    ("MEDICAID_HPH_MPCT_ModApprovalTerms_Approved_FTP_Everest_v1.pdf", "Med Policy Content Tests", "MPCT", "Approval", "Approved", "FTP", "Everest Clinical Care", "Templates"),
    ("COMMERCIAL_HPH_MPCT_ExperimentalClause_Denied_FTP_JJ_v2.pdf", "Med Policy Content Tests", "MPCT", "Denial", "Denied", "FTP", "Johnson & Johnson", "Templates"),
    # 9. Med Policy Trigger Tests
    ("COMMERCIAL_HPH_MPTT_AutoDenyTier3_Denied_FTP_JJ_v1.pdf", "Med Policy Trigger Tests", "MPTT", "Denial", "Denied", "FTP", "Johnson & Johnson", "Templates"),
    ("MEDICAID_HPH_MPTT_ManualIRETrigger_IREReviewNormal_FAX_Pfizer_v2.pdf", "Med Policy Trigger Tests", "MPTT", "IRE Review", "IRE Review (Manual)", "FAX", "Pfizer Inc.", "Templates"),
    ("COMMERCIAL_HPH_MPTT_UrgentIREEscalate_IREReviewUrgent_FAX_Everest_v1.pdf", "Med Policy Trigger Tests", "MPTT", "IRE Review", "IRE Review (Manual)", "FAX", "Everest Clinical Care", "Templates"),
    ("MEDICAID_HPH_MPTT_SplitDecisionRoute_SplitDecision_FTP_JJ_v2.pdf", "Med Policy Trigger Tests", "MPTT", "Split Decision", "Split Decision", "FTP", "Johnson & Johnson", "Templates"),
    ("COMMERCIAL_HPH_MPTT_AdminDenialRoute_AdminDenied_FTP_Pfizer_v1.pdf", "Med Policy Trigger Tests", "MPTT", "Denial", "Admin Denied", "FTP", "Pfizer Inc.", "Templates"),
    ("MEDICAID_HPH_MPTT_P2PApprovalRoute_Approved_FTP_Everest_v2.pdf", "Med Policy Trigger Tests", "MPTT", "Approval", "Approved", "FTP", "Everest Clinical Care", "Templates"),
    ("COMMERCIAL_HPH_MPTT_ReopenApprovalTrig_Approved_FTP_JJ_v1.pdf", "Med Policy Trigger Tests", "MPTT", "Approval", "Approved", "FTP", "Johnson & Johnson", "Templates"),
    ("MEDICAID_HPH_MPTT_DismissalRuleTrig_Dismissed_FTP_Pfizer_v2.pdf", "Med Policy Trigger Tests", "MPTT", "Dismissal", "Dismissed", "FTP", "Pfizer Inc.", "Templates"),
    ("MEDICAID_HPH_MPTT_WithdrawalRuleTrig_Withdrawn_FTP_Everest_v1.pdf", "Med Policy Trigger Tests", "MPTT", "Withdrawal", "Withdrawn", "FTP", "Everest Clinical Care", "Templates"),
    ("COMMERCIAL_HPH_MPTT_AddInfoHoldTrig_ProviderAction_FTP_JJ_v2.pdf", "Med Policy Trigger Tests", "MPTT", "Pending / Additional Info", "Provider Action", "FTP", "Johnson & Johnson", "Templates"),
    # 10. Other Items
    ("COMMERCIAL_HPH_OTH_FTPDeliveryConfig_All_FTP_JJ_v1.json", "Other Items", "OTH", "All", "All", "FTP", "Johnson & Johnson", "Templates"),
    ("MEDICAID_HPH_OTH_FaxRoutingTable_All_FAX_Pfizer_v2.csv", "Other Items", "OTH", "All", "All", "FAX", "Pfizer Inc.", "Templates"),
    ("COMMERCIAL_HPH_OTH_TranslationVendorMap_MedicaidOnly_FTP_Everest_v1.xlsx", "Other Items", "OTH", "All", "Medicaid Only", "FTP", "Everest Clinical Care", "Templates"),
    ("MEDICAID_HPH_OTH_IREUserRoleMatrix_IREReview_FAX_JJ_v1.json", "Other Items", "OTH", "IRE Review", "IRE Review (Manual)", "FAX", "Johnson & Johnson", "Templates"),
    ("COMMERCIAL_HPH_OTH_StatusMappingTable_All_FTP_Pfizer_v3.csv", "Other Items", "OTH", "All", "All", "FTP", "Pfizer Inc.", "Templates"),
    ("MEDICAID_HPH_OTH_LogoHeaderAsset_Approved_FTP_Everest_v1.png", "Other Items", "OTH", "Approval", "Approved", "FTP", "Everest Clinical Care", "Templates"),
    ("COMMERCIAL_HPH_OTH_SignatureBlockAudit_Denied_FTP_JJ_v2.docx", "Other Items", "OTH", "Denial", "Denied", "FTP", "Johnson & Johnson", "Templates"),
    ("MEDICAID_HPH_OTH_SLATurnaroundRules_Urgent_FAX_Pfizer_v1.json", "Other Items", "OTH", "IRE Review", "Urgent", "FAX", "Pfizer Inc.", "Templates"),
    ("COMMERCIAL_HPH_OTH_ArchiveRetentionLog_Dismissed_FTP_Everest_v2.csv", "Other Items", "OTH", "Dismissal", "Dismissed", "FTP", "Everest Clinical Care", "Templates"),
    ("MEDICAID_HPH_OTH_BatchJobChecklist_Withdrawn_FTP_JJ_v1.md", "Other Items", "OTH", "Withdrawal", "Withdrawn", "FTP", "Johnson & Johnson", "Templates"),
]

# Seeded baseline document comparison sets covering High (Red >=30%), Medium (Amber 10-30%), and Low (Blue <10%)
COMPARISONS_SEED = [
    {
        "match": "MVP_ADL",
        "old_ver": "v2",
        "new_ver": "v3",
        "old_date": "2026-03-12",
        "new_date": "2026-05-20",
        "status": "Reviewed",
        "old_text": """Document: MVP ADL Pre-Service Denial Mem
Version: v2
Date: 2026-03-12
Member Address:
123 Main St
New York, NY 10001
Denial Reason:
Not covered. Further analysis shows the treatment fails to meet medical necessity criteria under Article IV Section B.
Effective Date: Mar 15, 2026
Coverage Terms:
Coverage applies strictly to standard clinical treatments determined as medically necessary by our Chief Medical Review Supervisor.
Appeals Period:
You have 120 calendar days from the date of this letter to appeal, extended per recent state health legislation guidelines.""",
        "new_text": """Document: MVP ADL Pre-Service Denial Mem
Version: v3
Date: 2026-05-20
Member Address:
456 Oak Ave
Brooklyn, NY 11201
Denial Reason:
Experimental procedure. The clinical board classified this session as Tier-3 Experimental which requires prior specialized board approval.
Effective Date: Feb 1, 2025
Coverage Terms:
Coverage does not extend to clinical trial treatments or cosmetic/experimental therapies unless pre-authorized via specific riders.
Appeals Period:
You have 180 calendar days from the date of this letter to ask for a first-level review.""",
    },
    {
        "match": "ProviderFaxback",
        "old_ver": "v1",
        "new_ver": "v2",
        "old_date": "2026-02-19",
        "new_date": "2026-04-10",
        "status": "Pending Review",
        "old_text": """Document: Provider Faxback Denial Form
Version: v1
Date: 2026-02-19
Scenario: Denied
Channel: FAX
Clinical Request:
Prior Authorization requires clinical charts. The initial charts provided lacked lab panel results for the requested drug protocol.
Effective Date: Feb 19, 2026
Submission Window:
Submit supplemental clinical documentation within 14 calendar days via secure fax line.""",
        "new_text": """Document: Provider Faxback Denial Form
Version: v2
Date: 2026-04-10
Scenario: Denied
Channel: FAX
Clinical Request:
Prior Authorization requires clinical charts and comprehensive medical history, specifically focusing on previous therapeutic failures.
Effective Date: Apr 12, 2026
Submission Window:
Submit supplemental clinical documentation within 14 calendar days via secure fax line.""",
    },
    {
        "match": "SplitDecisionClauses",
        "old_ver": "v1",
        "new_ver": "v2",
        "old_date": "2026-01-15",
        "new_date": "2026-04-28",
        "status": "Pending Review",
        "old_text": """Document: Split Decision Notice Clauses
Version: v1
Date: 2026-01-15
Scenario: Split Decision
Translation: Medicaid Only
Approved Items:
Physical therapy visits (1-6) are approved as medically necessary.
Denied Items:
Extended sessions (7-12) do not meet clinical criteria at this time.
Appeals Period:
You may request a fair hearing within 60 calendar days.""",
        "new_text": """Document: Split Decision Notice Clauses
Version: v2
Date: 2026-04-28
Scenario: Split Decision
Translation: Medicaid Only
Approved Items:
Physical therapy visits (1-6) are approved as medically necessary.
Denied Items:
Extended sessions (7-12) do not meet clinical criteria at this time.
Appeals Period:
You may request a fair hearing within 60 calendar days.
Language Notice:
Free translation services are available in Spanish and 14 additional languages.""",
    },
    {
        "match": "ApprovalWithMod",
        "old_ver": "v1",
        "new_ver": "v2",
        "old_date": "2026-03-01",
        "new_date": "2026-05-05",
        "status": "Reviewed",
        "old_text": """Document: Initial Approval with Modifications
Version: v1
Date: 2026-03-01
Scenario: Approved
Effective Date: Mar 1, 2026
Authorization Units:
12 units approved for outpatient infusion services.
Translation: Medicaid Only - Spanish pack attached.""",
        "new_text": """Document: Initial Approval with Modifications
Version: v2
Date: 2026-05-05
Scenario: Approved
Effective Date: May 5, 2026
Authorization Units:
12 units approved for outpatient infusion services.
Translation: Medicaid Only - Spanish pack attached.""",
    },
]


def _derive_priority(file_name: str, status_tag: str) -> str:
    combined = f"{file_name} {status_tag}".lower()
    if "urgent" in combined:
        return "Urgent"
    if "normal" in combined:
        return "Normal"
    return "Any"


def _derive_trigger_type(file_name: str, scenario: str, status_tag: str) -> str:
    combined = f"{file_name} {scenario} {status_tag}".lower()
    if (
        "manual" in combined
        or "ire review" in combined
        or scenario in ("IRE Review", "VT Acknowledgement", "Pending / Additional Info")
    ):
        return "Manual Only"
    return "Automated"


def _build_default_content(fname: str, task_cat: str, scen: str, status_tag: str, channel: str, client: str, lob: str, ver: str) -> str:
    translation = "Uses translation-Medicaid Only" if lob == "MEDICAID" and scen in ("Denial", "Split Decision", "Approval") else "Standard / English"
    return (
        f"Document: {fname}\n"
        f"Version: {ver}\n"
        f"Task Category: {task_cat}\n"
        f"Scenario: {scen}\n"
        f"Status Condition: {status_tag}\n"
        f"Client: {client}\n"
        f"LOB: {lob}\n"
        f"Channel: {channel}\n"
        f"Translation Rule: {translation}\n"
        f"Coverage Terms:\n"
        f"Standard operational compliance template configured for {scen} workflow routing via {channel}."
    )


def seed_database(db: Session):
    if db.query(ClientEntity).count() == 0:
        for name, code, protocol in CLIENTS:
            db.add(ClientEntity(name=name, code=code, protocol=protocol))
        db.commit()

    if db.query(TriggerMatrixRule).count() == 0:
        for r in TRIGGER_RULES:
            db.add(
                TriggerMatrixRule(
                    rule_name=r[0],
                    scenario_group=r[1],
                    status_condition=r[2],
                    pa_priority=r[3],
                    trigger_type=r[4],
                    translation_note=r[5],
                    role_requirement=r[6],
                    delivery_channels=r[7],
                    outputs=r[8],
                    notes=r[9],
                )
            )
        db.commit()

    if db.query(TemplateDocument).count() == 0:
        for fname, task_cat, tcode, scen, status_tag, channel, client, folder in SAMPLE_TEMPLATES:
            lob = "MEDICAID" if fname.startswith("MEDICAID") else "COMMERCIAL"
            ver_num = fname.split("_v")[-1].split(".")[0]
            ver_tag = f"v{ver_num}"
            priority = _derive_priority(fname, status_tag)
            trigger_type = _derive_trigger_type(fname, scen, status_tag)
            doc = TemplateDocument(
                file_name=fname,
                lob=lob,
                product="HPH",
                task_category=task_cat,
                task_code=tcode,
                scenario_group=scen,
                status_tag=status_tag,
                pa_priority=priority,
                trigger_type=trigger_type,
                delivery_channel=channel,
                client=client,
                folder_group=folder,
                current_version=ver_tag,
            )
            db.add(doc)
        db.commit()

        # Seed default initial DocumentVersion for each template so comparisons work everywhere
        all_docs = db.query(TemplateDocument).all()
        for doc in all_docs:
            db.add(
                DocumentVersion(
                    document_id=doc.id,
                    version=doc.current_version,
                    effective_date="2026-05-01",
                    raw_content=_build_default_content(
                        doc.file_name,
                        doc.task_category,
                        doc.scenario_group,
                        doc.status_tag,
                        doc.delivery_channel,
                        doc.client,
                        doc.lob,
                        doc.current_version,
                    ),
                    uploaded_by="Clara Admin",
                )
            )
        db.commit()

    if db.query(VersionComparison).count() == 0:
        for item in COMPARISONS_SEED:
            target_doc = (
                db.query(TemplateDocument)
                .filter(TemplateDocument.file_name.contains(item["match"]))
                .first()
            )
            if not target_doc:
                continue

            # Replace baseline single version with realistic multi-version history
            db.query(DocumentVersion).filter_by(document_id=target_doc.id).delete()
            db.add(
                DocumentVersion(
                    document_id=target_doc.id,
                    version=item["old_ver"],
                    effective_date=item["old_date"],
                    raw_content=item["old_text"],
                    uploaded_by="Jack Ramirez",
                )
            )
            db.add(
                DocumentVersion(
                    document_id=target_doc.id,
                    version=item["new_ver"],
                    effective_date=item["new_date"],
                    raw_content=item["new_text"],
                    uploaded_by="Clara Admin",
                )
            )
            target_doc.current_version = item["new_ver"]

            diff_result = compute_document_diff(item["old_text"], item["new_text"])
            sections_changed = ", ".join(c["section_name"] for c in diff_result["clause_summary"])

            db.add(
                VersionComparison(
                    document_id=target_doc.id,
                    document_name=target_doc.file_name,
                    client=target_doc.client,
                    folder_group=target_doc.folder_group,
                    scenario_group=target_doc.scenario_group,
                    old_version=item["old_ver"],
                    new_version=item["new_ver"],
                    delta_percent=diff_result["delta_percent"],
                    sections_changed=sections_changed or "Minor formatting",
                    audit_status=item["status"],
                    compared_date=item["new_date"],
                    diff_json=json.dumps(diff_result),
                )
            )

        db.add(
            AuditLog(
                actor="System",
                role="Admin",
                action="SEED_INITIALIZED",
                target="DOCU-FLOW Database",
                status="Reviewed",
                details="Seeded 3 clients, 18 Exception Trigger rules, 100 sample templates across 10 task categories, and 4 baseline version comparisons.",
            )
        )
        db.commit()

    # Auto-seed real Excel workbook (sample.xlsx: Sheet1 + Sheet2) into separate tables
    base_dir = os.path.dirname(os.path.abspath(__file__))
    sample_xlsx_candidates = [
        os.path.join(base_dir, "..", "data", "sample.xlsx"),
        os.path.join(base_dir, "..", "sample.xlsx"),
        os.path.join(base_dir, "sample.xlsx"),
    ]
    sample_xlsx_path = next((p for p in sample_xlsx_candidates if os.path.exists(p)), None)

    if sample_xlsx_path and (
        db.query(TriggerGridSheet1Row).count() == 0
        or db.query(LetterCatalogSheet2Row).count() == 0
    ):
        parsed = parse_workbook_file(sample_xlsx_path)
        if db.query(TriggerGridSheet1Row).count() == 0 and parsed.get("sheet1"):
            for r in parsed["sheet1"]:
                db.add(
                    TriggerGridSheet1Row(
                        row_order=r["row_order"],
                        line_of_business=r["line_of_business"],
                        exception_group_name=r["exception_group_name"],
                        benefit_type=r["benefit_type"],
                        policy_state=r["policy_state"],
                        drug_name=r["drug_name"],
                        rendering_provider_network=r["rendering_provider_network"],
                        preferred_language=r["preferred_language"],
                        entity_type=r["entity_type"],
                        request_category=r["request_category"],
                        stacking_appeal_documents=r["stacking_appeal_documents"],
                        outputs_json=json.dumps(r["outputs"]),
                        updated_by="System (sample.xlsx)",
                    )
                )
        if db.query(LetterCatalogSheet2Row).count() == 0 and parsed.get("sheet2"):
            for r in parsed["sheet2"]:
                db.add(
                    LetterCatalogSheet2Row(
                        row_order=r["row_order"],
                        mvp_letter_name=r["mvp_letter_name"],
                        lob=r["lob"],
                        recipient_version=r["recipient_version"],
                        letter_type_status=r["letter_type_status"],
                        trigger_required=r["trigger_required"],
                        language=r["language"],
                        state=r["state"],
                        keyword_rule=r["keyword_rule"],
                        dropdown_reasons=r["dropdown_reasons"],
                        md_name_signature=r["md_name_signature"],
                        reviewed_with_mvp=r["reviewed_with_mvp"],
                        nlx_letter_name=r["nlx_letter_name"],
                        notes=r["notes"],
                        updated_by="System (sample.xlsx)",
                    )
                )
        db.add(
            AuditLog(
                actor="System",
                role="Admin",
                action="EXCEL_SEED_IMPORTED",
                target="sample.xlsx",
                status="Reviewed",
                details=f"Imported Sheet1 ({len(parsed.get('sheet1') or [])} rows) and Sheet2 ({len(parsed.get('sheet2') or [])} rows) into dedicated tables.",
            )
        )
        db.commit()

    # Seed default Admin + sample Editor + sample Pending registration for Access Control demo
    if db.query(UserAccount).count() == 0:
        db.add(
            UserAccount(
                user_code="ADMIN-001",
                full_name="Clara Admin",
                email="clara.admin@docuflow.com",
                department="Healthcare Policy Advisory",
                password_hash=hash_password("Admin@2026"),
                role="Admin",
                requested_role="Admin",
                status="active",
                permissions_json=json.dumps(ALL_PERMISSION_KEYS),
                authorized_by="System",
            )
        )
        db.add(
            UserAccount(
                user_code="USR-002",
                full_name="Jack Ramirez",
                email="jack.ramirez@docuflow.com",
                department="Clinical Content Authoring",
                password_hash=hash_password("Editor@2026"),
                role="Editor",
                requested_role="Editor",
                status="active",
                permissions_json=json.dumps(DEFAULT_PERMISSIONS_BY_ROLE["Editor"]),
                authorized_by="Clara Admin",
            )
        )
        db.add(
            UserAccount(
                user_code="USR-003",
                full_name="Maya Patel",
                email="maya.patel@docuflow.com",
                department="External Audit Liaison",
                password_hash=hash_password("Viewer@2026"),
                role="Viewer",
                requested_role="Viewer",
                status="pending",
                permissions_json=json.dumps(["dashboard", "matrix"]),
                authorized_by="",
            )
        )
        db.commit()

    # Seed linked documents for every template (100 conforming + 8 intentionally mismatched for validation demo)
    if db.query(LinkedDocument).count() == 0:
        templates = db.query(TemplateDocument).all()
        conv_str = build_convention_string()
        created = 0
        mismatched = 0

        for idx, tpl in enumerate(templates):
            stem, _, ext = tpl.file_name.rpartition(".")
            parts = stem.split("_")
            ver = parts[-1]
            num = int(ver[1:]) if ver.startswith("v") and ver[1:].isdigit() else 1
            conforming_name = "_".join(parts[:-1] + [f"v{num + 1}"]) + f".{ext}"

            check = validate_against_template(tpl.file_name, conforming_name)
            ver_row = (
                db.query(DocumentVersion)
                .filter_by(document_id=tpl.id)
                .order_by(DocumentVersion.id.desc())
                .first()
            )
            sample_body = (
                ver_row.raw_content
                if ver_row
                else (
                    f"Document: {conforming_name}\n"
                    f"Source Template: {tpl.file_name}\n"
                    f"Task Category: {tpl.task_category}\n"
                    f"Scenario: {tpl.scenario_group}\n"
                    f"Client: {tpl.client}\n"
                    f"Channel: {tpl.delivery_channel}\n"
                    f"LOB: {tpl.lob}\n"
                )
            )
            db.add(
                LinkedDocument(
                    template_id=tpl.id,
                    file_name=conforming_name,
                    naming_convention=conv_str,
                    convention_matches=check["matches"],
                    document_type=(
                        "Letter"
                        if tpl.folder_group == "Letters"
                        else ("Fax Form" if tpl.folder_group == "Fax Forms" else "Med Policy")
                    ),
                    client=tpl.client,
                    scenario_group=tpl.scenario_group,
                    delivery_channel=tpl.delivery_channel,
                    lob=tpl.lob,
                    current_version=f"v{num + 1}",
                    content=sample_body,
                    storage_path=f"/repository/{tpl.folder_group.lower().replace(' ', '_')}/{conforming_name}",
                )
            )
            created += 1

            # Intentionally mismatched sample documents to showcase convention validation
            if idx % 12 == 0 and mismatched < 8:
                bad_name = f"COMMERCIAL_HPH_WRONGCODE_UnvalidatedDoc_{idx + 1}_EMAIL_UNKNOWN.{ext}"
                bad_check = validate_against_template(tpl.file_name, bad_name)
                db.add(
                    LinkedDocument(
                        template_id=tpl.id,
                        file_name=bad_name,
                        naming_convention=conv_str,
                        convention_matches=bad_check["matches"],
                        document_type="Letter" if tpl.folder_group == "Letters" else "Other",
                        client=tpl.client,
                        scenario_group=tpl.scenario_group,
                        delivery_channel=tpl.delivery_channel,
                        lob=tpl.lob,
                        current_version="v0",
                        content=(
                            f"WARNING: Non-conforming filename demo instance.\n"
                            f"Expected template pattern based on: {tpl.file_name}\n"
                            f"Uploaded filename: {bad_name}\n"
                            f"Issues detected: {len(bad_check['mismatches'])}\n"
                        ),
                        storage_path=f"/quarantine/{bad_name}",
                    )
                )
                mismatched += 1

        db.add(
            AuditLog(
                actor="System",
                role="Admin",
                action="LINKED_DOCUMENTS_SEEDED",
                target="linked_documents",
                status="Reviewed",
                details=f"Seeded {created} conforming and {mismatched} intentionally mismatched linked documents.",
            )
        )
        db.commit()

    # Seed 3 operations users + 6 months of realistic monthly performance & error data
    if db.query(UserProfile).count() == 0:
        import random
        from datetime import datetime, timedelta

        users = [
            UserProfile(name="Clara Admin", role="Admin", team="Compliance Ops", email="clara@docuflow.local"),
            UserProfile(name="Rahul Verma", role="Ops User", team="Compliance Ops", email="rahul@docuflow.local"),
            UserProfile(name="Priya Nair", role="Ops User", team="Compliance Ops", email="priya@docuflow.local"),
        ]
        db.add_all(users)
        db.commit()
        users = db.query(UserProfile).all()

        rng = random.Random(2026)
        cats = [
            "FAX Forms Content Tests", "Fax Form Trigger Tests", "Fax Form Builds",
            "Letter Builds/Edit", "Letter Content Tests", "Letter Trigger Tests",
            "Med Policy Builds", "Med Policy Content Tests", "Med Policy Trigger Tests",
            "Other Items",
        ]
        cls = ["Johnson & Johnson", "Pfizer Inc.", "Everest Clinical Care"]
        scens = ["Denial", "Approval", "Split Decision", "IRE Review", "Dismissal", "Withdrawal"]
        now = datetime.utcnow()
        t_num = 1001
        total_t = 0

        for month_offset in range(5, -1, -1):
            y, m = now.year, now.month - month_offset
            while m <= 0:
                m += 12
                y -= 1
            for _ in range(rng.randint(20, 28)):
                day = rng.randint(1, 26)
                created = datetime(y, m, day, rng.randint(8, 18), rng.randint(0, 59))
                if created > now:
                    created = now - timedelta(days=rng.randint(1, 14))
                status = rng.choices(
                    ["Completed", "In Progress", "Open", "Blocked", "Reopened"],
                    weights=[65, 15, 10, 5, 5],
                )[0]
                due = created + timedelta(days=rng.randint(2, 10))
                completed = (
                    created + timedelta(days=rng.randint(1, 9), hours=rng.randint(0, 12))
                    if status == "Completed"
                    else None
                )
                assignee = rng.choice(users)
                cat = rng.choice(cats)
                client_name = rng.choice(cls)
                t = TrackerTicket(
                    ticket_number=f"DF-{t_num}",
                    tracker_source="Jira",
                    title=f"{cat} for {client_name}",
                    assignee_id=assignee.id,
                    status=status,
                    priority=rng.choice(["Low", "Medium", "High"]),
                    task_category=cat,
                    client=client_name,
                    scenario_group=rng.choice(scens),
                    created_at=created,
                    completed_at=completed,
                    due_date=due,
                    external_url=f"https://jira.example.local/browse/DF-{t_num}",
                )
                db.add(t)
                db.flush()
                t_num += 1
                total_t += 1

                if status in ("Completed", "In Progress"):
                    db.add(
                        WorkLog(
                            user_id=assignee.id,
                            ticket_id=t.id,
                            action_type=rng.choice(["Build", "Edit", "Content Test", "Trigger Test", "Review"]),
                            duration_minutes=rng.randint(25, 160),
                            processed_at=completed or created,
                            notes="Processed compliance task",
                        )
                    )

                if rng.random() < 0.14:
                    etype = rng.choice(["Naming Convention", "Content", "Trigger", "Translation", "Formatting", "Other"])
                    resolved = rng.random() < 0.6
                    db.add(
                        ErrorRecord(
                            user_id=assignee.id,
                            ticket_id=t.id,
                            error_type=etype,
                            severity=rng.choice(["Low", "Medium", "High", "Critical"]),
                            description=f"{etype} issue detected on {t.ticket_number}",
                            detected_at=created + timedelta(hours=rng.randint(1, 12)),
                            resolved_at=(created + timedelta(days=rng.randint(1, 5))) if resolved else None,
                            resolved_by_id=assignee.id if resolved else None,
                        )
                    )

        db.add(
            AuditLog(
                actor="System",
                role="Admin",
                action="PERFORMANCE_DATA_SEEDED",
                target="tracker_tickets",
                status="Reviewed",
                details=f"Seeded {len(users)} users and {total_t} tickets across 6 months.",
            )
        )
        db.commit()
