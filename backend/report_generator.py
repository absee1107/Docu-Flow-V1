import io
import json
import textwrap
from datetime import datetime
from typing import Dict, Any, List


def generate_audit_markdown(comparison: Any, diff_data: Dict[str, Any]) -> str:
    delta = comparison.delta_percent
    severity = "HIGH RISK" if delta >= 30 else ("MEDIUM RISK" if delta >= 10 else "LOW RISK")
    stats = diff_data.get("stats", {})
    clauses: List[Dict[str, str]] = diff_data.get("clause_summary", [])

    lines = [
        f"# DOCU-FLOW Compliance Audit Report",
        "",
        f"**Document:** `{comparison.document_name}`  ",
        f"**Client:** {comparison.client}  ",
        f"**Folder Group:** {comparison.folder_group}  ",
        f"**Scenario:** {comparison.scenario_group}  ",
        f"**Version Transition:** `{comparison.old_version}` -> `{comparison.new_version}`  ",
        f"**Modification Delta:** **{delta}%** ({severity})  ",
        f"**Audit Status:** {comparison.audit_status}  ",
        f"**Compared Date:** {comparison.compared_date}  ",
        f"**Generated At:** {datetime.utcnow().isoformat()}Z  ",
        "",
        "## Executive Summary",
        "",
        f"This automated regulatory audit detected a **{delta}%** wording shift between version `{comparison.old_version}` and `{comparison.new_version}`.",
        "",
        f"- **Modified Lines:** {stats.get('modified_lines', 0)}",
        f"- **Added Lines:** {stats.get('added_lines', 0)}",
        f"- **Deleted Lines:** {stats.get('deleted_lines', 0)}",
        f"- **Clauses Changed:** {stats.get('clauses_changed', len(clauses))}",
        "",
        "## Clause-by-Clause Change Summary",
        "",
        "| Section Name | Historical Wording | Revised Active Wording | Action |",
        "|---|---|---|---|",
    ]

    if clauses:
        for c in clauses:
            old_w = c.get("historical_wording", "—").replace("\n", " ").replace("|", "\\|")
            new_w = c.get("revised_wording", "—").replace("\n", " ").replace("|", "\\|")
            lines.append(f"| {c.get('section_name', '')} | {old_w} | {new_w} | **{c.get('action', '')}** |")
    else:
        lines.append("| — | No structural clause differences detected. | — | UNCHANGED |")

    lines.extend([
        "",
        "## Compliance Recommendations",
        "",
        "1. Verify any **Medicaid Only** translation packs remain synchronized if scenario is Denial, Split Decision, Admin Denial, or Approval.",
        "2. Confirm **Exception Trigger Matrix** FTP/FAX routing rules match the revised document template naming convention.",
        "3. Mark audit status as **Reviewed** once legal/clinical sign-off is archived.",
    ])

    return "\n".join(lines)


def _pdf_escape(text: str) -> str:
    safe = text.encode("latin-1", "replace").decode("latin-1")
    return safe.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")


def build_minimal_pdf(title: str, body_lines: List[str]) -> bytes:
    """
    Generates a valid multi-page PDF document using pure Python (zero external binaries required).
    """
    wrapped: List[str] = [title, "=" * min(78, len(title)), ""]
    for raw in body_lines:
        if not raw.strip():
            wrapped.append("")
            continue
        chunks = textwrap.wrap(raw, width=90) or [""]
        wrapped.extend(chunks)

    lines_per_page = 48
    pages = [wrapped[i : i + lines_per_page] for i in range(0, max(1, len(wrapped)), lines_per_page)]

    objects: List[bytes] = []
    # Object 1: Catalog
    # Object 2: Pages
    # Object 3: Font (Helvetica)
    page_obj_ids = []
    content_obj_ids = []
    next_id = 4
    for _ in pages:
        page_obj_ids.append(next_id)
        content_obj_ids.append(next_id + 1)
        next_id += 2

    objects.append(b"1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n")
    kids = " ".join(f"{pid} 0 R" for pid in page_obj_ids)
    objects.append(f"2 0 obj\n<< /Type /Pages /Kids [{kids}] /Count {len(pages)} >>\nendobj\n".encode("latin-1"))
    objects.append(b"3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n")

    for idx, page_lines in enumerate(pages):
        pid = page_obj_ids[idx]
        cid = content_obj_ids[idx]
        stream_parts = ["BT", "/F1 9 Tf", "45 760 Td", "13 TL"]
        for line in page_lines:
            stream_parts.append(f"({_pdf_escape(line)}) Tj T*")
        stream_parts.append("ET")
        stream_data = "\n".join(stream_parts).encode("latin-1")

        objects.append(
            f"{pid} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] "
            f"/Resources << /Font << /F1 3 0 R >> >> /Contents {cid} 0 R >>\nendobj\n".encode("latin-1")
        )
        objects.append(
            f"{cid} 0 obj\n<< /Length {len(stream_data)} >>\nstream\n".encode("latin-1")
            + stream_data
            + b"\nendstream\nendobj\n"
        )

    out = io.BytesIO()
    out.write(b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n")
    offsets = [0]
    for obj in objects:
        offsets.append(out.tell())
        out.write(obj)

    xref_pos = out.tell()
    out.write(f"xref\n0 {len(objects) + 1}\n".encode("latin-1"))
    out.write(b"0000000000 65535 f \n")
    for off in offsets[1:]:
        out.write(f"{off:010d} 00000 n \n".encode("latin-1"))

    out.write(
        f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\nstartxref\n{xref_pos}\n%%EOF\n".encode("latin-1")
    )
    return out.getvalue()


def generate_audit_pdf(comparison: Any, diff_data: Dict[str, Any]) -> bytes:
    md_lines = [
        f"Document: {comparison.document_name}",
        f"Client: {comparison.client} | Folder: {comparison.folder_group} | Scenario: {comparison.scenario_group}",
        f"Version Shift: {comparison.old_version} -> {comparison.new_version} | Delta: {comparison.delta_percent}%",
        f"Audit Status: {comparison.audit_status} | Compared Date: {comparison.compared_date}",
        f"Generated: {datetime.utcnow().strftime('%Y-%m-%d %H:%M:%S UTC')}",
        "",
        "--- CLAUSE CHANGE AUDIT SUMMARY ---",
    ]
    for c in diff_data.get("clause_summary", []):
        md_lines.append(f"[{c.get('action')}] {c.get('section_name')}")
        md_lines.append(f"  Historical ({comparison.old_version}): {c.get('historical_wording', '').replace(chr(10), ' ')}")
        md_lines.append(f"  Revised ({comparison.new_version}): {c.get('revised_wording', '').replace(chr(10), ' ')}")
        md_lines.append("")

    stats = diff_data.get("stats", {})
    md_lines.extend([
        "--- LINE DIFF STATISTICS ---",
        f"Modified Lines: {stats.get('modified_lines', 0)}",
        f"Added Lines: {stats.get('added_lines', 0)}",
        f"Deleted Lines: {stats.get('deleted_lines', 0)}",
        f"Unchanged Lines: {stats.get('unchanged_lines', 0)}",
    ])
    return build_minimal_pdf("DOCU-FLOW COMPLIANCE HUB - AUDIT REPORT", md_lines)
