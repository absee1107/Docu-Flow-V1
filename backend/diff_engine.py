import difflib
import io
import re
import zipfile
import xml.etree.ElementTree as ET
from typing import Dict, Any, List


def extract_text_from_upload(filename: str, raw_bytes: bytes) -> str:
    """
    Extracts readable text from uploaded compliance documents.
    Supports .txt, .md, .csv, .json, .rtf, .docx (python-docx or stdlib ZIP XML fallback),
    and .pdf (PyPDF2 when installed).
    """
    lower = (filename or "").lower()

    if lower.endswith(".docx"):
        try:
            import docx  # type: ignore

            doc = docx.Document(io.BytesIO(raw_bytes))
            paragraphs = [p.text for p in doc.paragraphs if p.text.strip()]
            if paragraphs:
                return "\n".join(paragraphs)
        except Exception:
            pass
        # Pure-stdlib XML fallback for .docx files
        try:
            with zipfile.ZipFile(io.BytesIO(raw_bytes)) as zf:
                xml_bytes = zf.read("word/document.xml")
                root = ET.fromstring(xml_bytes)
                ns = {"w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main"}
                paras = []
                for p in root.findall(".//w:p", ns):
                    texts = [t.text for t in p.findall(".//w:t", ns) if t.text]
                    if texts:
                        paras.append("".join(texts))
                if paras:
                    return "\n".join(paras)
        except Exception:
            pass

    if lower.endswith(".pdf"):
        try:
            import PyPDF2  # type: ignore

            reader = PyPDF2.PdfReader(io.BytesIO(raw_bytes))
            pages = [page.extract_text() or "" for page in reader.pages]
            extracted = "\n".join(p.strip() for p in pages if p.strip())
            if extracted:
                return extracted
        except Exception:
            pass

    return raw_bytes.decode("utf-8", errors="replace").replace("\r\n", "\n")


def parse_sections(text: str) -> Dict[str, str]:
    """
    Parses documents structured with 'Header: Value' or 'Header:\nValue' blocks.
    """
    sections: Dict[str, str] = {}
    current_key = "General"
    buffer: List[str] = []

    for raw_line in text.splitlines():
        line = raw_line.strip()
        if not line:
            continue
        match = re.match(r"^([A-Za-z][A-Za-z0-9\s/\-]{1,42}):\s*(.*)$", line)
        if match:
            if buffer:
                sections[current_key] = "\n".join(buffer).strip()
                buffer = []
            current_key = match.group(1).strip()
            val = match.group(2).strip()
            if val:
                buffer.append(val)
        else:
            buffer.append(line)

    if buffer:
        sections[current_key] = "\n".join(buffer).strip()
    return sections


def compute_side_by_side_rows(old_lines: List[str], new_lines: List[str]) -> List[Dict[str, Any]]:
    """
    Produces aligned side-by-side diff rows for the Dual-Pane Diff Viewer.
    Each row contains left (old) and right (new) line numbers, texts, and change type.
    """
    sm = difflib.SequenceMatcher(None, old_lines, new_lines)
    rows: List[Dict[str, Any]] = []

    for tag, i1, i2, j1, j2 in sm.get_opcodes():
        if tag == "equal":
            for offset in range(i2 - i1):
                rows.append(
                    {
                        "old_line": i1 + offset + 1,
                        "old_text": old_lines[i1 + offset],
                        "new_line": j1 + offset + 1,
                        "new_text": new_lines[j1 + offset],
                        "type": "unchanged",
                    }
                )
        elif tag == "replace":
            max_len = max(i2 - i1, j2 - j1)
            for offset in range(max_len):
                has_old = offset < (i2 - i1)
                has_new = offset < (j2 - j1)
                rows.append(
                    {
                        "old_line": (i1 + offset + 1) if has_old else None,
                        "old_text": old_lines[i1 + offset] if has_old else "",
                        "new_line": (j1 + offset + 1) if has_new else None,
                        "new_text": new_lines[j1 + offset] if has_new else "",
                        "type": "modified" if (has_old and has_new) else ("deleted" if has_old else "added"),
                    }
                )
        elif tag == "delete":
            for offset in range(i2 - i1):
                rows.append(
                    {
                        "old_line": i1 + offset + 1,
                        "old_text": old_lines[i1 + offset],
                        "new_line": None,
                        "new_text": "",
                        "type": "deleted",
                    }
                )
        elif tag == "insert":
            for offset in range(j2 - j1):
                rows.append(
                    {
                        "old_line": None,
                        "old_text": "",
                        "new_line": j1 + offset + 1,
                        "new_text": new_lines[j1 + offset],
                        "type": "added",
                    }
                )

    return rows


def compute_document_diff(old_text: str, new_text: str) -> Dict[str, Any]:
    old_clean = (old_text or "").replace("\r\n", "\n")
    new_clean = (new_text or "").replace("\r\n", "\n")
    old_lines = old_clean.splitlines()
    new_lines = new_clean.splitlines()

    matcher = difflib.SequenceMatcher(None, old_clean, new_clean)
    delta_percent = round((1.0 - matcher.ratio()) * 100, 1)

    line_diffs: List[Dict[str, Any]] = []
    unified = list(difflib.unified_diff(old_lines, new_lines, lineterm="", n=max(len(old_lines), len(new_lines), 3)))
    old_ln, new_ln = 1, 1

    for row in unified:
        if row.startswith(("---", "+++", "@@")):
            continue
        if row.startswith("-"):
            line_diffs.append(
                {"old_line": old_ln, "new_line": None, "type": "deleted", "text": row[1:]}
            )
            old_ln += 1
        elif row.startswith("+"):
            line_diffs.append(
                {"old_line": None, "new_line": new_ln, "type": "added", "text": row[1:]}
            )
            new_ln += 1
        else:
            line_diffs.append(
                {
                    "old_line": old_ln,
                    "new_line": new_ln,
                    "type": "unchanged",
                    "text": row[1:] if row.startswith(" ") else row,
                }
            )
            old_ln += 1
            new_ln += 1

    side_by_side = compute_side_by_side_rows(old_lines, new_lines)

    old_sections = parse_sections(old_clean)
    new_sections = parse_sections(new_clean)
    all_keys = list(dict.fromkeys(list(old_sections.keys()) + list(new_sections.keys())))

    clause_summary: List[Dict[str, str]] = []
    for key in all_keys:
        o_val = old_sections.get(key, "")
        n_val = new_sections.get(key, "")
        if o_val == n_val:
            continue
        if not o_val and n_val:
            action = "ADDED"
        elif o_val and not n_val:
            action = "DELETED"
        else:
            action = "MODIFIED"
        clause_summary.append(
            {
                "section_name": key,
                "historical_wording": o_val or "—",
                "revised_wording": n_val or "—",
                "action": action,
            }
        )

    stats = {
        "added_lines": sum(1 for r in side_by_side if r["type"] == "added"),
        "deleted_lines": sum(1 for r in side_by_side if r["type"] == "deleted"),
        "modified_lines": sum(1 for r in side_by_side if r["type"] == "modified"),
        "unchanged_lines": sum(1 for r in side_by_side if r["type"] == "unchanged"),
        "clauses_changed": len(clause_summary),
    }

    return {
        "delta_percent": delta_percent,
        "stats": stats,
        "line_diffs": line_diffs,
        "side_by_side": side_by_side,
        "clause_summary": clause_summary,
    }
