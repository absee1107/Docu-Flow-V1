import csv
import io
import json
from datetime import datetime, date
from typing import Any, Dict, List, Optional, Tuple

import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter, column_index_from_string

# Sheet1 core metadata columns (A..J)
SHEET1_CORE_COLUMNS: List[Dict[str, str]] = [
    {"key": "line_of_business", "col": "A", "label": "Line of Business"},
    {"key": "exception_group_name", "col": "B", "label": "Exception Group Name"},
    {"key": "benefit_type", "col": "C", "label": "Benefit Type"},
    {"key": "policy_state", "col": "D", "label": "Policy (Controlling) Issuing State"},
    {"key": "drug_name", "col": "E", "label": "Drug Name"},
    {"key": "rendering_provider_network", "col": "F", "label": "Rendering Provider Network Check"},
    {"key": "preferred_language", "col": "G", "label": "Preferred Language"},
    {"key": "entity_type", "col": "H", "label": "Entity Type (Rendering)"},
    {"key": "request_category", "col": "I", "label": "Request Category"},
    {"key": "stacking_appeal_documents", "col": "J", "label": "Stacking Appeal Documents"},
]

# Sheet1 grouped output columns (K..BD) matching sample.xlsx exact layout
SHEET1_OUTPUT_GROUPS: List[Dict[str, Any]] = [
    {
        "id": "fax_back",
        "label": "FAX BACK",
        "scenario": "Fax",
        "status_note": "Status: Inbound Fax | *Must have Intake and Data Support user role*",
        "color": "CCCCFF",
        "columns": [
            {"col": "K", "channel": "FAX BACK", "recipient": "Requesting Provider"},
        ],
    },
    {
        "id": "provider_fax",
        "label": "PROVIDER FAX",
        "scenario": "Fax",
        "status_note": "Status: ANY | *Must use Add Contact Attempt -> Provider -> Fax*",
        "color": "B8D4F0",
        "columns": [
            {"col": "L", "channel": "PROVIDER FAX", "recipient": "Requesting Provider"},
        ],
    },
    {
        "id": "denial_letters",
        "label": "DENIAL LETTERS",
        "scenario": "Denial",
        "status_note": "Status = Denied | **Uses translation-Medicaid Only**",
        "color": "D9F2D0",
        "columns": [
            {"col": "M", "channel": "DENIAL FTP", "recipient": "Member Letter"},
            {"col": "N", "channel": "DENIAL FAX", "recipient": "Requesting Letter"},
            {"col": "O", "channel": "DENIAL FAX", "recipient": "Rendering Letter"},
        ],
    },
    {
        "id": "ire_review_normal",
        "label": "IRE REVIEW (Normal)",
        "scenario": "IRE Review",
        "status_note": "Status = IRE Review (Manual) | PA Priority = Normal | *Must have IRE User Role*",
        "color": "B4E5A2",
        "columns": [
            {"col": "P", "channel": "IRE FAX", "recipient": "Member and Requesting Letter"},
        ],
    },
    {
        "id": "ire_review_urgent",
        "label": "IRE REVIEW (Urgent)",
        "scenario": "IRE Review",
        "status_note": "Status = IRE Review (Manual) | PA Priority = Urgent | *Must have IRE User Role*",
        "color": "B4E5A2",
        "columns": [
            {"col": "Q", "channel": "IRE FAX", "recipient": "Member and Requesting Letter"},
        ],
    },
    {
        "id": "ire_reopen_normal",
        "label": "IRE REVIEW REOPEN (Normal)",
        "scenario": "IRE Review",
        "status_note": "Status = IRE Review Reopen (Manual) | PA Priority = Normal | *Must have IRE User Role*",
        "color": "CAEEFB",
        "columns": [
            {"col": "R", "channel": "IRE FAX", "recipient": "Member and Requesting Letter"},
        ],
    },
    {
        "id": "ire_reopen_urgent",
        "label": "IRE REVIEW REOPEN (Urgent)",
        "scenario": "IRE Review",
        "status_note": "Status = IRE Review Reopen (Manual) | PA Priority = Urgent | *Must have IRE User Role*",
        "color": "CAEEFB",
        "columns": [
            {"col": "S", "channel": "IRE FAX", "recipient": "Member and Requesting Letter"},
        ],
    },
    {
        "id": "split_decision",
        "label": "SPLIT DECISION LETTERS",
        "scenario": "Split Decision",
        "status_note": "Status = Split Decision | **Uses translation-Medicaid Only**",
        "color": "AEAEAE",
        "columns": [
            {"col": "T", "channel": "SPLIT DECISION FTP", "recipient": "Member Letter"},
            {"col": "U", "channel": "SPLIT DECISION FAX", "recipient": "Requesting Letter"},
            {"col": "V", "channel": "SPLIT DECISION FAX", "recipient": "Rendering Letter"},
        ],
    },
    {
        "id": "p2p_denial",
        "label": "Peer to Peer DENIAL LETTERS",
        "scenario": "Denial",
        "status_note": "Status = Denied",
        "color": "CCFFCC",
        "columns": [
            {"col": "W", "channel": "DENIAL FTP", "recipient": "Member Letter"},
            {"col": "X", "channel": "DENIAL FAX", "recipient": "Requesting Letter"},
            {"col": "Y", "channel": "DENIAL FAX", "recipient": "Rendering Letter"},
        ],
    },
    {
        "id": "oon_denial",
        "label": "OON DENIAL LETTERS",
        "scenario": "Denial",
        "status_note": "Status = Denied",
        "color": "D9D9D9",
        "columns": [
            {"col": "Z", "channel": "DENIAL FTP", "recipient": "Member Letter"},
            {"col": "AA", "channel": "DENIAL FAX", "recipient": "Requesting Letter"},
            {"col": "AB", "channel": "DENIAL FAX", "recipient": "Rendering Letter"},
        ],
    },
    {
        "id": "admin_denial",
        "label": "ADMIN DENIAL LETTERS",
        "scenario": "Denial",
        "status_note": "Status = Admin Denied | **Uses translation-Medicaid Only**",
        "color": "C2F1C8",
        "columns": [
            {"col": "AC", "channel": "DENIAL FTP", "recipient": "Member Letter"},
            {"col": "AD", "channel": "DENIAL FAX", "recipient": "Requesting Letter"},
            {"col": "AE", "channel": "DENIAL FAX", "recipient": "Rendering Letter"},
        ],
    },
    {
        "id": "reopen_denial",
        "label": "REOPEN / RECONSIDERATION DENIAL",
        "scenario": "Denial",
        "status_note": "Status = Denied",
        "color": "B8D4F0",
        "columns": [
            {"col": "AF", "channel": "DENIAL FTP", "recipient": "Member Letter"},
            {"col": "AG", "channel": "DENIAL FAX", "recipient": "Requesting Letter"},
            {"col": "AH", "channel": "DENIAL FAX", "recipient": "Rendering Letter"},
        ],
    },
    {
        "id": "reopen_split",
        "label": "REOPEN / RECON SPLIT DECISION",
        "scenario": "Split Decision",
        "status_note": "Status = Split Decision | **Uses translation-Medicaid Only**",
        "color": "FFC000",
        "columns": [
            {"col": "AI", "channel": "SPLIT DECISION FTP", "recipient": "Member Letter"},
            {"col": "AJ", "channel": "SPLIT DECISION FAX", "recipient": "Requesting Letter"},
            {"col": "AK", "channel": "SPLIT DECISION FAX", "recipient": "Rendering Letter"},
        ],
    },
    {
        "id": "vt_ack",
        "label": "VT ACKNOWLEDGEMENT",
        "scenario": "VT Acknowledgement",
        "status_note": "Status: ANY (Incomplete, Tech Review, Provider Action) | MANUAL TRIGGER ONLY | FAX",
        "color": "00B0F0",
        "columns": [
            {"col": "AL", "channel": "FAX", "recipient": "Requesting Letter"},
        ],
    },
    {
        "id": "additional_info",
        "label": "ADDITIONAL INFO LETTERS",
        "scenario": "Pending / Additional Info",
        "status_note": "Status = Provider Action | [Provider Action = Manually Triggered]",
        "color": "FFFF00",
        "columns": [
            {"col": "AM", "channel": "ADDITIONAL INFO FTP", "recipient": "Member Letter"},
            {"col": "AN", "channel": "ADDITIONAL INFO FAX", "recipient": "Requesting Letter"},
            {"col": "AO", "channel": "ADDITIONAL INFO FAX", "recipient": "Rendering Letter"},
        ],
    },
    {
        "id": "dismissal",
        "label": "DISMISSAL LETTERS",
        "scenario": "Dismissal",
        "status_note": "Status = Dismissed",
        "color": "61CBF4",
        "columns": [
            {"col": "AP", "channel": "DISMISSAL FTP", "recipient": "Member Letter"},
            {"col": "AQ", "channel": "DISMISSAL FAX", "recipient": "Requesting Provider"},
            {"col": "AR", "channel": "DISMISSAL FAX", "recipient": "Rendering Letter"},
        ],
    },
    {
        "id": "withdrawal",
        "label": "WITHDRAWAL LETTERS",
        "scenario": "Withdrawal",
        "status_note": "Status = Withdrawn",
        "color": "CAEEFB",
        "columns": [
            {"col": "AS", "channel": "WITHDRAWAL FTP", "recipient": "Member Letter"},
            {"col": "AT", "channel": "WITHDRAWAL FAX", "recipient": "Requesting Provider"},
            {"col": "AU", "channel": "WITHDRAWAL FAX", "recipient": "Rendering Letter"},
        ],
    },
    {
        "id": "reopen_approval",
        "label": "REOPEN / RECON APPROVAL",
        "scenario": "Approval",
        "status_note": "Status = Approved | Initial approval letters generate with Modifications",
        "color": "B8D4F0",
        "columns": [
            {"col": "AV", "channel": "APPROVALS FTP", "recipient": "Member Letter"},
            {"col": "AW", "channel": "APPROVALS FAX", "recipient": "Requesting Letter"},
            {"col": "AX", "channel": "APPROVALS FAX", "recipient": "Rendering Letter"},
        ],
    },
    {
        "id": "p2p_approval",
        "label": "Peer to Peer APPROVAL",
        "scenario": "Approval",
        "status_note": "Status = Approved | Initial approval letters generate with Modifications",
        "color": "CCFFCC",
        "columns": [
            {"col": "AY", "channel": "APPROVALS FTP", "recipient": "Member Letter"},
            {"col": "AZ", "channel": "APPROVALS FAX", "recipient": "Requesting Letter"},
            {"col": "BA", "channel": "APPROVALS FAX", "recipient": "Rendering Letter"},
        ],
    },
    {
        "id": "approval_letters",
        "label": "APPROVAL LETTERS",
        "scenario": "Approval",
        "status_note": "Status = Approved | Modifications | **Uses translation-Medicaid Only**",
        "color": "00B050",
        "columns": [
            {"col": "BB", "channel": "APPROVALS FTP", "recipient": "Member Letter"},
            {"col": "BC", "channel": "APPROVALS FAX", "recipient": "Requesting Letter"},
            {"col": "BD", "channel": "APPROVALS FAX", "recipient": "Rendering Letter"},
        ],
    },
]

SHEET1_ALL_OUTPUT_COLS = [
    c["col"] for g in SHEET1_OUTPUT_GROUPS for c in g["columns"]
]

SHEET2_COLUMNS: List[Dict[str, str]] = [
    {"key": "mvp_letter_name", "col": "A", "label": "MVP Letter Name"},
    {"key": "lob", "col": "B", "label": "LOB"},
    {"key": "recipient_version", "col": "C", "label": "Version (Member or Provider)"},
    {"key": "letter_type_status", "col": "D", "label": "Type of Letter (Status)"},
    {"key": "trigger_required", "col": "E", "label": "Trigger"},
    {"key": "language", "col": "F", "label": "Language"},
    {"key": "state", "col": "G", "label": "State"},
    {"key": "keyword_rule", "col": "H", "label": "Keyword?"},
    {"key": "dropdown_reasons", "col": "I", "label": "Drop Down Reasons"},
    {"key": "md_name_signature", "col": "J", "label": "MD Name / Title"},
    {"key": "reviewed_with_mvp", "col": "K", "label": "Reviewed with MVP"},
    {"key": "nlx_letter_name", "col": "L", "label": "NLX Letter Name & Drop Down"},
    {"key": "notes", "col": "M", "label": "Notes"},
]


def _clean_val(val: Any) -> str:
    if val is None:
        return ""
    if isinstance(val, datetime):
        return f"{val.month}/{val.day}/{val.year}"
    if isinstance(val, date):
        return f"{val.month}/{val.day}/{val.year}"
    return str(val).replace("\r\n", "\n").strip()


def _build_merged_map(ws) -> Dict[Tuple[int, int], Any]:
    merged_map: Dict[Tuple[int, int], Any] = {}
    for rng in ws.merged_cells.ranges:
        top_val = ws.cell(rng.min_row, rng.min_col).value
        for r in range(rng.min_row, rng.max_row + 1):
            for c in range(rng.min_col, rng.max_col + 1):
                merged_map[(r, c)] = top_val
    return merged_map


def parse_sheet1_from_ws(ws) -> List[Dict[str, Any]]:
    merged_map = _build_merged_map(ws)

    def get_v(r: int, c: int) -> str:
        raw = merged_map.get((r, c), ws.cell(r, c).value)
        return _clean_val(raw)

    # Detect header row (row 9 in sample.xlsx, or row 1 if simplified exported CSV/XLSX)
    header_row = 1
    for r in range(1, min(15, ws.max_row + 1)):
        first_cell = get_v(r, 1).lower()
        if "line of business" in first_cell:
            header_row = r
            break

    rows: List[Dict[str, Any]] = []
    for r in range(header_row + 1, ws.max_row + 1):
        lob = get_v(r, 1)
        exc_group = get_v(r, 2)
        if not lob and not exc_group:
            continue
        outputs: Dict[str, str] = {}
        for col_letter in SHEET1_ALL_OUTPUT_COLS:
            c_idx = column_index_from_string(col_letter)
            if c_idx <= ws.max_column:
                outputs[col_letter] = get_v(r, c_idx)
            else:
                outputs[col_letter] = ""
        rows.append(
            {
                "row_order": r - header_row,
                "line_of_business": lob,
                "exception_group_name": exc_group,
                "benefit_type": get_v(r, 3),
                "policy_state": get_v(r, 4),
                "drug_name": get_v(r, 5) or "N/A",
                "rendering_provider_network": get_v(r, 6) or "ANY",
                "preferred_language": get_v(r, 7) or "ANY",
                "entity_type": get_v(r, 8) or "N/A",
                "request_category": get_v(r, 9) or "N/A",
                "stacking_appeal_documents": get_v(r, 10) or "N/A",
                "outputs": outputs,
            }
        )
    return rows


def parse_sheet2_from_ws(ws) -> List[Dict[str, Any]]:
    merged_map = _build_merged_map(ws)

    def get_v(r: int, c: int) -> str:
        raw = merged_map.get((r, c), ws.cell(r, c).value)
        return _clean_val(raw)

    rows: List[Dict[str, Any]] = []
    for r in range(2, ws.max_row + 1):
        name = get_v(r, 1)
        lob = get_v(r, 2)
        if not name and not lob:
            continue
        rows.append(
            {
                "row_order": r - 1,
                "mvp_letter_name": name,
                "lob": lob,
                "recipient_version": get_v(r, 3),
                "letter_type_status": get_v(r, 4),
                "trigger_required": get_v(r, 5),
                "language": get_v(r, 6),
                "state": get_v(r, 7),
                "keyword_rule": get_v(r, 8),
                "dropdown_reasons": get_v(r, 9),
                "md_name_signature": get_v(r, 10),
                "reviewed_with_mvp": get_v(r, 11),
                "nlx_letter_name": get_v(r, 12),
                "notes": get_v(r, 13),
            }
        )
    return rows


def parse_workbook_bytes(raw_bytes: bytes) -> Dict[str, Optional[List[Dict[str, Any]]]]:
    wb = openpyxl.load_workbook(io.BytesIO(raw_bytes), data_only=True)
    result: Dict[str, Optional[List[Dict[str, Any]]]] = {"sheet1": None, "sheet2": None}
    for name in wb.sheetnames:
        low = name.lower()
        if "sheet1" in low or "trigger" in low:
            result["sheet1"] = parse_sheet1_from_ws(wb[name])
        elif "sheet2" in low or "letter" in low or "medicare" in low or "medicaid" in low:
            result["sheet2"] = parse_sheet2_from_ws(wb[name])
    # Fallback by index if sheet names are custom
    if result["sheet1"] is None and len(wb.sheetnames) >= 1:
        ws0 = wb[wb.sheetnames[0]]
        if ws0.max_column >= 20:
            result["sheet1"] = parse_sheet1_from_ws(ws0)
        elif result["sheet2"] is None:
            result["sheet2"] = parse_sheet2_from_ws(ws0)
    if result["sheet2"] is None and len(wb.sheetnames) >= 2:
        result["sheet2"] = parse_sheet2_from_ws(wb[wb.sheetnames[1]])
    return result


def parse_workbook_file(path: str) -> Dict[str, Optional[List[Dict[str, Any]]]]:
    with open(path, "rb") as f:
        return parse_workbook_bytes(f.read())


def parse_sheet1_csv(raw_bytes: bytes) -> List[Dict[str, Any]]:
    text = raw_bytes.decode("utf-8-sig", errors="replace")
    reader = list(csv.reader(io.StringIO(text)))
    if not reader:
        return []
    header_idx = 0
    for idx, row in enumerate(reader[:12]):
        if row and "line of business" in row[0].lower():
            header_idx = idx
            break
    rows: List[Dict[str, Any]] = []
    for i, r in enumerate(reader[header_idx + 1 :], start=1):
        if len(r) < 2 or (not r[0].strip() and not r[1].strip()):
            continue
        outputs: Dict[str, str] = {}
        for col_letter in SHEET1_ALL_OUTPUT_COLS:
            c_idx = column_index_from_string(col_letter) - 1
            outputs[col_letter] = r[c_idx].strip() if c_idx < len(r) else ""
        rows.append(
            {
                "row_order": i,
                "line_of_business": r[0].strip() if len(r) > 0 else "",
                "exception_group_name": r[1].strip() if len(r) > 1 else "",
                "benefit_type": r[2].strip() if len(r) > 2 else "",
                "policy_state": r[3].strip() if len(r) > 3 else "",
                "drug_name": r[4].strip() if len(r) > 4 else "N/A",
                "rendering_provider_network": r[5].strip() if len(r) > 5 else "ANY",
                "preferred_language": r[6].strip() if len(r) > 6 else "ANY",
                "entity_type": r[7].strip() if len(r) > 7 else "N/A",
                "request_category": r[8].strip() if len(r) > 8 else "N/A",
                "stacking_appeal_documents": r[9].strip() if len(r) > 9 else "N/A",
                "outputs": outputs,
            }
        )
    return rows


def parse_sheet2_csv(raw_bytes: bytes) -> List[Dict[str, Any]]:
    text = raw_bytes.decode("utf-8-sig", errors="replace")
    reader = list(csv.reader(io.StringIO(text)))
    if not reader:
        return []
    rows: List[Dict[str, Any]] = []
    for i, r in enumerate(reader[1:], start=1):
        if len(r) < 2 or (not r[0].strip() and not r[1].strip()):
            continue
        def g(idx: int) -> str:
            return r[idx].strip() if idx < len(r) else ""
        rows.append(
            {
                "row_order": i,
                "mvp_letter_name": g(0),
                "lob": g(1),
                "recipient_version": g(2),
                "letter_type_status": g(3),
                "trigger_required": g(4),
                "language": g(5),
                "state": g(6),
                "keyword_rule": g(7),
                "dropdown_reasons": g(8),
                "md_name_signature": g(9),
                "reviewed_with_mvp": g(10),
                "nlx_letter_name": g(11),
                "notes": g(12),
            }
        )
    return rows


# ---------------------------------------------------------
# Export Builders (exact Excel format + CSV)
# ---------------------------------------------------------
def _thin_border() -> Border:
    side = Side(style="thin", color="CCCCCC")
    return Border(left=side, right=side, top=side, bottom=side)


def _write_sheet1_ws(ws, rows: List[Any]):
    border = _thin_border()
    header_font = Font(bold=True, size=9, color="1E1B4B")
    wrap_center = Alignment(horizontal="center", vertical="center", wrap_text=True)
    wrap_left = Alignment(horizontal="left", vertical="center", wrap_text=True)

    # Row 1..7: Banner title + grouped scenario headers
    ws.cell(1, 1, "What POPULATES on the NovoLogix screen").font = Font(bold=True, size=10, color="FFFFFF")
    ws.cell(1, 1).fill = PatternFill("solid", fgColor="2D7FCF")
    ws.merge_cells(start_row=1, start_column=1, end_row=3, end_column=10)
    ws.cell(1, 1).alignment = wrap_center

    for grp in SHEET1_OUTPUT_GROUPS:
        col_indices = [column_index_from_string(c["col"]) for c in grp["columns"]]
        min_c, max_c = min(col_indices), max(col_indices)
        fill = PatternFill("solid", fgColor=grp["color"])
        title = f"{grp['label']}\n{grp['status_note']}"
        ws.cell(1, min_c, title).font = header_font
        ws.cell(1, min_c).alignment = wrap_center
        ws.cell(1, min_c).fill = fill
        if max_c >= min_c:
            ws.merge_cells(start_row=1, start_column=min_c, end_row=7, end_column=max_c)
        for rr in range(1, 8):
            for cc in range(min_c, max_c + 1):
                cell = ws.cell(rr, cc)
                cell.fill = fill
                cell.border = border

        # Row 8: channel labels
        for col_def in grp["columns"]:
            c_idx = column_index_from_string(col_def["col"])
            c8 = ws.cell(8, c_idx, col_def["channel"])
            c8.font = Font(bold=True, size=8)
            c8.fill = fill
            c8.alignment = wrap_center
            c8.border = border

            c9 = ws.cell(9, c_idx, col_def["recipient"])
            c9.font = Font(bold=True, size=9)
            c9.fill = fill
            c9.alignment = wrap_center
            c9.border = border

    core_fill = PatternFill("solid", fgColor="CAEEFB")
    for idx, col_def in enumerate(SHEET1_CORE_COLUMNS, start=1):
        c9 = ws.cell(9, idx, col_def["label"])
        c9.font = Font(bold=True, size=9)
        c9.fill = core_fill
        c9.alignment = wrap_center
        c9.border = border

    for offset, row in enumerate(rows, start=10):
        outputs = json.loads(row.outputs_json or "{}") if hasattr(row, "outputs_json") else row.get("outputs", {})
        core_vals = [
            row.line_of_business if hasattr(row, "line_of_business") else row.get("line_of_business", ""),
            row.exception_group_name if hasattr(row, "exception_group_name") else row.get("exception_group_name", ""),
            row.benefit_type if hasattr(row, "benefit_type") else row.get("benefit_type", ""),
            row.policy_state if hasattr(row, "policy_state") else row.get("policy_state", ""),
            row.drug_name if hasattr(row, "drug_name") else row.get("drug_name", ""),
            row.rendering_provider_network if hasattr(row, "rendering_provider_network") else row.get("rendering_provider_network", ""),
            row.preferred_language if hasattr(row, "preferred_language") else row.get("preferred_language", ""),
            row.entity_type if hasattr(row, "entity_type") else row.get("entity_type", ""),
            row.request_category if hasattr(row, "request_category") else row.get("request_category", ""),
            row.stacking_appeal_documents if hasattr(row, "stacking_appeal_documents") else row.get("stacking_appeal_documents", ""),
        ]
        for c_idx, val in enumerate(core_vals, start=1):
            cell = ws.cell(offset, c_idx, val)
            cell.alignment = wrap_left
            cell.border = border
            cell.font = Font(size=9)
        for col_letter in SHEET1_ALL_OUTPUT_COLS:
            c_idx = column_index_from_string(col_letter)
            cell = ws.cell(offset, c_idx, outputs.get(col_letter, ""))
            cell.alignment = wrap_left
            cell.border = border
            cell.font = Font(size=8)

    # Sensible widths
    for c_idx in range(1, 11):
        ws.column_dimensions[get_column_letter(c_idx)].width = 20
    for col_letter in SHEET1_ALL_OUTPUT_COLS:
        ws.column_dimensions[col_letter].width = 24
    ws.freeze_panes = "C10"


def _write_sheet2_ws(ws, rows: List[Any]):
    border = _thin_border()
    header_fill = PatternFill("solid", fgColor="42307D")
    header_font = Font(bold=True, size=9, color="FFFFFF")
    wrap_left = Alignment(horizontal="left", vertical="center", wrap_text=True)

    for idx, col_def in enumerate(SHEET2_COLUMNS, start=1):
        cell = ws.cell(1, idx, col_def["label"])
        cell.fill = header_fill
        cell.font = header_font
        cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        cell.border = border
        ws.column_dimensions[get_column_letter(idx)].width = 26 if idx in (1, 8, 12, 13) else 18

    for r_idx, row in enumerate(rows, start=2):
        vals = [
            row.mvp_letter_name if hasattr(row, "mvp_letter_name") else row.get("mvp_letter_name", ""),
            row.lob if hasattr(row, "lob") else row.get("lob", ""),
            row.recipient_version if hasattr(row, "recipient_version") else row.get("recipient_version", ""),
            row.letter_type_status if hasattr(row, "letter_type_status") else row.get("letter_type_status", ""),
            row.trigger_required if hasattr(row, "trigger_required") else row.get("trigger_required", ""),
            row.language if hasattr(row, "language") else row.get("language", ""),
            row.state if hasattr(row, "state") else row.get("state", ""),
            row.keyword_rule if hasattr(row, "keyword_rule") else row.get("keyword_rule", ""),
            row.dropdown_reasons if hasattr(row, "dropdown_reasons") else row.get("dropdown_reasons", ""),
            row.md_name_signature if hasattr(row, "md_name_signature") else row.get("md_name_signature", ""),
            row.reviewed_with_mvp if hasattr(row, "reviewed_with_mvp") else row.get("reviewed_with_mvp", ""),
            row.nlx_letter_name if hasattr(row, "nlx_letter_name") else row.get("nlx_letter_name", ""),
            row.notes if hasattr(row, "notes") else row.get("notes", ""),
        ]
        for c_idx, val in enumerate(vals, start=1):
            cell = ws.cell(r_idx, c_idx, val)
            cell.alignment = wrap_left
            cell.border = border
            cell.font = Font(size=9)
    ws.freeze_panes = "B2"


def export_sheet1_xlsx(rows: List[Any]) -> bytes:
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "Sheet1"
    _write_sheet1_ws(ws, rows)
    out = io.BytesIO()
    wb.save(out)
    return out.getvalue()


def export_sheet1_csv(rows: List[Any]) -> str:
    stream = io.StringIO()
    writer = csv.writer(stream)
    headers = [c["label"] for c in SHEET1_CORE_COLUMNS]
    for grp in SHEET1_OUTPUT_GROUPS:
        for c in grp["columns"]:
            headers.append(f"{grp['label']} | {c['channel']} | {c['recipient']}")
    writer.writerow(headers)
    for row in rows:
        outputs = json.loads(row.outputs_json or "{}")
        line = [
            row.line_of_business,
            row.exception_group_name,
            row.benefit_type,
            row.policy_state,
            row.drug_name,
            row.rendering_provider_network,
            row.preferred_language,
            row.entity_type,
            row.request_category,
            row.stacking_appeal_documents,
        ]
        line.extend(outputs.get(col_letter, "") for col_letter in SHEET1_ALL_OUTPUT_COLS)
        writer.writerow(line)
    return stream.getvalue()


def export_sheet2_xlsx(rows: List[Any]) -> bytes:
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "Sheet2"
    _write_sheet2_ws(ws, rows)
    out = io.BytesIO()
    wb.save(out)
    return out.getvalue()


def export_sheet2_csv(rows: List[Any]) -> str:
    stream = io.StringIO()
    writer = csv.writer(stream)
    writer.writerow([c["label"] for c in SHEET2_COLUMNS])
    for row in rows:
        writer.writerow([
            row.mvp_letter_name,
            row.lob,
            row.recipient_version,
            row.letter_type_status,
            row.trigger_required,
            row.language,
            row.state,
            row.keyword_rule,
            row.dropdown_reasons,
            row.md_name_signature,
            row.reviewed_with_mvp,
            row.nlx_letter_name,
            row.notes,
        ])
    return stream.getvalue()


def export_combined_workbook_xlsx(sheet1_rows: List[Any], sheet2_rows: List[Any]) -> bytes:
    wb = openpyxl.Workbook()
    ws1 = wb.active
    ws1.title = "Sheet1"
    _write_sheet1_ws(ws1, sheet1_rows)
    ws2 = wb.create_sheet("Sheet2")
    _write_sheet2_ws(ws2, sheet2_rows)
    out = io.BytesIO()
    wb.save(out)
    return out.getvalue()
