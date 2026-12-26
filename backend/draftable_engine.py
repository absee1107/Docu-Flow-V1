import difflib
import html
import io
import re
from datetime import datetime
from typing import Any, Dict, List, Tuple

from bs4 import BeautifulSoup
from diff_match_patch import diff_match_patch
from docx import Document
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import RGBColor

from diff_engine import extract_text_from_upload


def _sanitize_html_fragment(raw_html: str) -> str:
    """Strips dangerous tags/attributes while preserving rich document structure and <ins>/<del>."""
    soup = BeautifulSoup(raw_html, "html.parser")
    for tag in soup.find_all(["script", "iframe", "object", "embed", "style", "link"]):
        tag.decompose()
    for tag in soup.find_all(True):
        for attr in list(tag.attrs.keys()):
            if attr.lower().startswith("on") or attr.lower() == "srcdoc":
                del tag.attrs[attr]
    return str(soup)


def _extract_rich_html_and_text(filename: str, raw_bytes: bytes) -> Tuple[str, str]:
    """Converts .docx to rich HTML (via mammoth) or other formats to safe paragraph HTML, all in RAM."""
    lower = (filename or "").lower()
    if lower.endswith(".docx"):
        try:
            import mammoth

            stream = io.BytesIO(raw_bytes)
            html_res = mammoth.convert_to_html(stream)
            stream.seek(0)
            text_res = mammoth.extract_raw_text(stream)
            return _sanitize_html_fragment(html_res.value), (text_res.value or "").replace("\r\n", "\n")
        except Exception:
            pass

    plain = extract_text_from_upload(filename, raw_bytes)
    paragraphs = [f"<p>{html.escape(line)}</p>" if line.strip() else "<p>&nbsp;</p>" for line in plain.splitlines()]
    return "\n".join(paragraphs), plain


def _generate_html_diff(old_html: str, new_html: str, old_text: str, new_text: str) -> str:
    """Runs htmldiff2 for rich formatting preservation; falls back to diff-match-patch if needed."""
    try:
        from htmldiff2 import render_html_diff

        raw_diff = render_html_diff(old_html, new_html)
        return _sanitize_html_fragment(raw_diff)
    except Exception:
        dmp = diff_match_patch()
        diffs = dmp.diff_main(old_text, new_text)
        dmp.diff_cleanupSemantic(diffs)
        parts: List[str] = []
        for op, text in diffs:
            esc = html.escape(text).replace("\n", "<br/>")
            if op == 1:
                parts.append(f"<ins>{esc}</ins>")
            elif op == -1:
                parts.append(f"<del>{esc}</del>")
            else:
                parts.append(esc)
        return "".join(parts)


def compute_draftable_comparison(
    old_filename: str,
    old_bytes: bytes,
    new_filename: str,
    new_bytes: bytes,
) -> Dict[str, Any]:
    """
    100% local, in-memory Draftable-style comparison returning:
    - old_html, new_html, redline_html (preserving headings/bold/tables/lists)
    - tokens: interactive array [{id, type: 'equal'|'insert'|'delete', text}] for 3-pane workspace
    - changes: structured JSON list of insertions & deletions with IDs
    - summary: exact delta %, counts, filenames
    """
    old_html, old_text = _extract_rich_html_and_text(old_filename, old_bytes)
    new_html, new_text = _extract_rich_html_and_text(new_filename, new_bytes)

    diff_body_html = _generate_html_diff(old_html, new_html, old_text, new_text)

    # Compute exact semantic token diff for interactive 3-pane viewer & native Track Changes export
    dmp = diff_match_patch()
    dmp.Diff_Timeout = 2.0
    diffs = dmp.diff_main(old_text, new_text)
    dmp.diff_cleanupSemantic(diffs)

    tokens: List[Dict[str, Any]] = []
    changes: List[Dict[str, Any]] = []
    add_count = 0
    del_count = 0
    c_num = 1

    for op, text in diffs:
        if not text:
            continue
        if op == 1:
            cid = f"c-{c_num}"
            c_num += 1
            tokens.append({"id": cid, "type": "insert", "text": text})
            if text.strip():
                add_count += 1
                changes.append({"id": cid, "type": "insert", "text": text.strip()[:280]})
        elif op == -1:
            cid = f"c-{c_num}"
            c_num += 1
            tokens.append({"id": cid, "type": "delete", "text": text})
            if text.strip():
                del_count += 1
                changes.append({"id": cid, "type": "delete", "text": text.strip()[:280]})
        else:
            tokens.append({"id": None, "type": "equal", "text": text})

    ratio = difflib.SequenceMatcher(None, old_text, new_text).ratio()
    delta_percent = round((1.0 - ratio) * 100, 1)

    return {
        "summary": {
            "old_filename": old_filename,
            "new_filename": new_filename,
            "delta_percent": delta_percent,
            "total_changes": len(changes),
            "additions": add_count,
            "deletions": del_count,
            "old_chars": len(old_text),
            "new_chars": len(new_text),
        },
        "old_html": old_html,
        "new_html": new_html,
        "redline_html": diff_body_html,
        "old_text": old_text,
        "new_text": new_text,
        "tokens": tokens,
        "changes": changes,
    }


def _add_tracked_run(paragraph, text: str, kind: str, rev_id: int, author: str, iso_date: str):
    """Emits native Word OOXML <w:ins> / <w:del> elements so Word can Accept/Reject changes!"""
    if kind == "equal":
        run = paragraph.add_run(text)
        return
    if kind == "insert":
        ins = OxmlElement("w:ins")
        ins.set(qn("w:id"), str(rev_id))
        ins.set(qn("w:author"), author)
        ins.set(qn("w:date"), iso_date)
        r = OxmlElement("w:r")
        rPr = OxmlElement("w:rPr")
        color = OxmlElement("w:color")
        color.set(qn("w:val"), "166534")
        rPr.append(color)
        u = OxmlElement("w:u")
        u.set(qn("w:val"), "single")
        rPr.append(u)
        r.append(rPr)
        t = OxmlElement("w:t")
        t.set(qn("xml:space"), "preserve")
        t.text = text
        r.append(t)
        ins.append(r)
        paragraph._p.append(ins)
    elif kind == "delete":
        dele = OxmlElement("w:del")
        dele.set(qn("w:id"), str(rev_id))
        dele.set(qn("w:author"), author)
        dele.set(qn("w:date"), iso_date)
        r = OxmlElement("w:r")
        rPr = OxmlElement("w:rPr")
        color = OxmlElement("w:color")
        color.set(qn("w:val"), "991B1B")
        rPr.append(color)
        strike = OxmlElement("w:strike")
        rPr.append(strike)
        r.append(rPr)
        dt = OxmlElement("w:delText")
        dt.set(qn("xml:space"), "preserve")
        dt.text = text
        r.append(dt)
        dele.append(r)
        paragraph._p.append(dele)


def export_redline_docx_bytes(
    tokens: List[Dict[str, Any]],
    old_filename: str = "Original",
    new_filename: str = "Modified",
    author: str = "DOCU-FLOW Reviewer",
) -> bytes:
    """Builds a genuine Word (.docx) redline document with native <w:ins>/<w:del> Track Changes."""
    doc = Document()
    doc.add_heading("Document Comparison Redline", level=1)
    meta = doc.add_paragraph()
    r = meta.add_run(f"Original: {old_filename}  ->  Modified: {new_filename}")
    r.bold = True
    r.font.color.rgb = RGBColor(105, 65, 198)

    iso_date = datetime.utcnow().strftime("%Y-%m-%dT%H:%M:%SZ")
    rev_id = 1
    current_p = doc.add_paragraph()

    for tok in tokens:
        kind = tok.get("type", "equal")
        text = tok.get("text", "")
        if not text:
            continue
        lines = text.split("\n")
        for i, segment in enumerate(lines):
            if segment:
                _add_tracked_run(current_p, segment, kind, rev_id, author, iso_date)
                rev_id += 1
            if i < len(lines) - 1:
                current_p = doc.add_paragraph()

    stream = io.BytesIO()
    doc.save(stream)
    return stream.getvalue()


def export_redline_docx_from_html(redline_html: str) -> bytes:
    """Fallback HTML-to-DOCX redline exporter when tokens aren't supplied."""
    soup = BeautifulSoup(redline_html or "", "html.parser")
    doc = Document()
    doc.add_heading("Document Comparison Redline", level=1)
    iso_date = datetime.utcnow().strftime("%Y-%m-%dT%H:%M:%SZ")
    rev_id = 1

    blocks = soup.find_all(["p", "h1", "h2", "h3", "li", "tr"])
    if not blocks:
        blocks = [soup]

    for block in blocks:
        p = doc.add_paragraph()
        for node in block.descendants:
            if isinstance(node, str) and node:
                parents = [pr.name for pr in node.parents]
                if "ins" in parents:
                    _add_tracked_run(p, str(node), "insert", rev_id, "DOCU-FLOW Reviewer", iso_date)
                    rev_id += 1
                elif "del" in parents:
                    _add_tracked_run(p, str(node), "delete", rev_id, "DOCU-FLOW Reviewer", iso_date)
                    rev_id += 1
                else:
                    p.add_run(str(node))

    stream = io.BytesIO()
    doc.save(stream)
    return stream.getvalue()
