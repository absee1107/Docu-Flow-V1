"""
Creates data/tracker.xlsx with TicketAnalytics & ErrorAnalytics sheets if missing.
"""
import os
import random
from datetime import datetime, timedelta

from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill

from tracker_file import (
    TRACKER_PATH, SHEET_TICKETS, SHEET_ERRORS,
    TICKET_COLUMNS, ERROR_COLUMNS,
)

USERS = ["Clara Admin", "Rahul Verma", "Priya Nair"]
CLIENTS = ["Johnson & Johnson", "Pfizer Inc.", "Everest Clinical Care"]
CATS = [
    "FAX Forms Content Tests", "Fax Form Trigger Tests", "Fax Form Builds",
    "Letter Builds/Edit", "Letter Content Tests", "Letter Trigger Tests",
    "Med Policy Builds", "Med Policy Content Tests", "Med Policy Trigger Tests",
    "Other Items",
]
SCENARIOS = ["Denial", "Approval", "Split Decision", "IRE Review", "Dismissal", "Withdrawal"]
STATUSES = ["Completed", "Completed", "Completed", "In Progress", "Open", "Blocked", "Reopened"]
ERROR_TYPES = ["Naming Convention", "Content", "Trigger", "Translation", "Formatting", "Other"]
SEVERITIES = ["Low", "Medium", "High", "Critical"]


def seed_tracker_file(force: bool = False):
    if os.path.exists(TRACKER_PATH) and not force:
        return
    os.makedirs(os.path.dirname(os.path.abspath(TRACKER_PATH)), exist_ok=True)
    rng = random.Random(2026)
    wb = Workbook()

    ws_t = wb.active
    ws_t.title = SHEET_TICKETS
    ws_t.append(TICKET_COLUMNS)

    ws_e = wb.create_sheet(SHEET_ERRORS)
    ws_e.append(ERROR_COLUMNS)

    hdr_fill = PatternFill("solid", fgColor="42307D")
    hdr_font = Font(bold=True, color="FFFFFF")
    for ws, cols in ((ws_t, TICKET_COLUMNS), (ws_e, ERROR_COLUMNS)):
        for c in range(1, len(cols) + 1):
            cell = ws.cell(1, c)
            cell.fill = hdr_fill
            cell.font = hdr_font

    now = datetime.utcnow()
    ticket_numbers = []
    for i in range(60):
        day_offset = rng.randint(0, 150)
        created = now - timedelta(days=day_offset, hours=rng.randint(0, 23))
        due = created + timedelta(days=rng.randint(2, 10))
        status = rng.choice(STATUSES)
        completed = created + timedelta(days=rng.randint(1, 9)) if status == "Completed" else None
        num = f"DF-{3000 + i}"
        ticket_numbers.append(num)
        ws_t.append([
            num,
            rng.choice(USERS),
            status,
            rng.choice(["Low", "Medium", "High"]),
            rng.choice(CATS),
            rng.choice(CLIENTS),
            rng.choice(SCENARIOS),
            created.isoformat(),
            due.isoformat(),
            completed.isoformat() if completed else "",
            f"https://jira.example.local/browse/{num}",
            "",
        ])

    for i in range(25):
        day_offset = rng.randint(0, 150)
        detected = now - timedelta(days=day_offset)
        resolved = detected + timedelta(days=rng.randint(1, 6)) if rng.random() < 0.6 else None
        etype = rng.choice(ERROR_TYPES)
        ws_e.append([
            f"E-{1000 + i}",
            rng.choice(ticket_numbers),
            rng.choice(USERS),
            etype,
            rng.choice(SEVERITIES),
            f"Auto-seeded {etype} issue",
            detected.isoformat(),
            resolved.isoformat() if resolved else "",
            rng.choice(USERS) if resolved else "",
        ])

    wb.save(TRACKER_PATH)
