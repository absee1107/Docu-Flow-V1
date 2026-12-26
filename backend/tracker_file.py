"""
Thread-safe reader/writer for the live tracker workbook (data/tracker.xlsx).

Two sheets:
  - TicketAnalytics
  - ErrorAnalytics
"""
import hashlib
import os
import threading
from datetime import datetime, date
from pathlib import Path
from typing import Any, Dict, List, Optional

from openpyxl import Workbook, load_workbook

TRACKER_LOCK = threading.Lock()

DEFAULT_TRACKER_PATH = Path(__file__).resolve().parent.parent / "data" / "tracker.xlsx"
TRACKER_PATH = os.getenv("TRACKER_FILE_PATH", str(DEFAULT_TRACKER_PATH))

SHEET_TICKETS = "TicketAnalytics"
SHEET_ERRORS = "ErrorAnalytics"

TICKET_COLUMNS = [
    "ticket_number", "assignee", "status", "priority", "task_category",
    "client", "scenario_group", "created_at", "due_date", "completed_at",
    "external_url", "notes",
]

ERROR_COLUMNS = [
    "error_id", "ticket_number", "assignee", "error_type", "severity",
    "description", "detected_at", "resolved_at", "resolved_by",
]

TICKET_STATUSES = ["Open", "In Progress", "Completed", "Blocked", "Reopened"]
ERROR_TYPES = ["Naming Convention", "Content", "Trigger", "Translation", "Formatting", "Other"]
SEVERITIES = ["Low", "Medium", "High", "Critical"]


def _coerce_dt(val: Any) -> Optional[str]:
    if val is None or val == "":
        return None
    if isinstance(val, (datetime, date)):
        return val.isoformat()
    try:
        return datetime.fromisoformat(str(val)).isoformat()
    except Exception:
        return str(val)


def _coerce_str(val: Any) -> str:
    if val is None:
        return ""
    if isinstance(val, (datetime, date)):
        return val.isoformat()
    return str(val)


def _ensure_workbook() -> Workbook:
    os.makedirs(os.path.dirname(os.path.abspath(TRACKER_PATH)), exist_ok=True)
    if not os.path.exists(TRACKER_PATH):
        wb = Workbook()
        wb.remove(wb.active)
        wb.create_sheet(SHEET_TICKETS)
        wb.create_sheet(SHEET_ERRORS)
        wb.save(TRACKER_PATH)
    wb = load_workbook(TRACKER_PATH)
    if SHEET_TICKETS not in wb.sheetnames:
        wb.create_sheet(SHEET_TICKETS)
    if SHEET_ERRORS not in wb.sheetnames:
        wb.create_sheet(SHEET_ERRORS)
    return wb


def _columns_for(sheet: str) -> List[str]:
    return TICKET_COLUMNS if sheet == SHEET_TICKETS else ERROR_COLUMNS


def _ensure_headers(ws, columns: List[str]) -> None:
    if ws.max_row == 0 or ws.cell(row=1, column=1).value is None:
        for i, col in enumerate(columns, start=1):
            ws.cell(row=1, column=i, value=col)


def get_file_hash() -> str:
    if not os.path.exists(TRACKER_PATH):
        return ""
    h = hashlib.sha256()
    with open(TRACKER_PATH, "rb") as f:
        for chunk in iter(lambda: f.read(8192), b""):
            h.update(chunk)
    return h.hexdigest()


def file_metadata() -> Dict[str, Any]:
    with TRACKER_LOCK:
        wb = _ensure_workbook()
        counts = {}
        for s in (SHEET_TICKETS, SHEET_ERRORS):
            ws = wb[s]
            _ensure_headers(ws, _columns_for(s))
            counts[s] = max(ws.max_row - 1, 0)
        wb.save(TRACKER_PATH)
    stat = os.stat(TRACKER_PATH) if os.path.exists(TRACKER_PATH) else None
    return {
        "path": TRACKER_PATH,
        "file_name": os.path.basename(TRACKER_PATH),
        "sheets": [SHEET_TICKETS, SHEET_ERRORS],
        "row_counts": counts,
        "last_modified": datetime.utcfromtimestamp(stat.st_mtime).isoformat() if stat else None,
        "file_hash": get_file_hash(),
    }


def read_sheet(sheet: str) -> List[Dict[str, Any]]:
    if sheet not in (SHEET_TICKETS, SHEET_ERRORS):
        raise ValueError(f"Unknown sheet: {sheet}")
    columns = _columns_for(sheet)
    with TRACKER_LOCK:
        wb = _ensure_workbook()
        ws = wb[sheet]
        _ensure_headers(ws, columns)
        rows: List[Dict[str, Any]] = []
        for r in range(2, ws.max_row + 1):
            row_vals = [ws.cell(row=r, column=c).value for c in range(1, len(columns) + 1)]
            if all(v is None or v == "" for v in row_vals):
                continue
            data: Dict[str, Any] = {}
            for i, col in enumerate(columns):
                v = row_vals[i]
                if col in ("created_at", "due_date", "completed_at", "detected_at", "resolved_at"):
                    data[col] = _coerce_dt(v)
                else:
                    data[col] = _coerce_str(v)
            data["_row_id"] = r - 1
            rows.append(data)
        wb.save(TRACKER_PATH)
    return rows


def update_row(sheet: str, row_id: int, patch: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    if sheet not in (SHEET_TICKETS, SHEET_ERRORS):
        raise ValueError(f"Unknown sheet: {sheet}")
    columns = _columns_for(sheet)
    with TRACKER_LOCK:
        wb = _ensure_workbook()
        ws = wb[sheet]
        _ensure_headers(ws, columns)
        excel_row = row_id + 1
        if excel_row < 2 or excel_row > ws.max_row:
            raise ValueError("Row id out of range")
        for col, val in patch.items():
            if col in columns:
                cidx = columns.index(col) + 1
                ws.cell(row=excel_row, column=cidx, value=val)
        wb.save(TRACKER_PATH)
    return next((r for r in read_sheet(sheet) if r["_row_id"] == row_id), None)


def append_row(sheet: str, row: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    if sheet not in (SHEET_TICKETS, SHEET_ERRORS):
        raise ValueError(f"Unknown sheet: {sheet}")
    columns = _columns_for(sheet)
    with TRACKER_LOCK:
        wb = _ensure_workbook()
        ws = wb[sheet]
        _ensure_headers(ws, columns)
        excel_row = ws.max_row + 1
        for i, col in enumerate(columns, start=1):
            ws.cell(row=excel_row, column=i, value=row.get(col, ""))
        wb.save(TRACKER_PATH)
    new_id = excel_row - 1
    return next((r for r in read_sheet(sheet) if r["_row_id"] == new_id), None)


def delete_row(sheet: str, row_id: int) -> bool:
    if sheet not in (SHEET_TICKETS, SHEET_ERRORS):
        raise ValueError(f"Unknown sheet: {sheet}")
    with TRACKER_LOCK:
        wb = _ensure_workbook()
        ws = wb[sheet]
        excel_row = row_id + 1
        if excel_row < 2 or excel_row > ws.max_row:
            return False
        ws.delete_rows(excel_row, 1)
        wb.save(TRACKER_PATH)
    return True
