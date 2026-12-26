import re
from typing import Dict, List, Any

# Enforced naming convention pattern:
# {LOB}_{Product}_{TaskCode}_{DocumentOrRule}_{Scenario}_{Channel}_{Client}_v{Version}.{ext}
CONVENTION_STRING = "{LOB}_{Product}_{TaskCode}_{DocumentOrRule}_{Scenario}_{Channel}_{Client}_v{Version}.{ext}"

CLIENT_CODES = {
    "Johnson & Johnson": "JJ",
    "Pfizer Inc.": "Pfizer",
    "Everest Clinical Care": "Everest",
}
VALID_LOBS = {"MEDICAID", "COMMERCIAL"}
VALID_CHANNELS = {"FTP", "FAX"}
VALID_EXTENSIONS = {"pdf", "docx", "json", "csv", "xlsx", "png", "md", "txt"}


def build_convention_string() -> str:
    return CONVENTION_STRING


def parse_template_filename(file_name: str) -> Dict[str, Any]:
    """
    Parses a template/document filename into structured naming convention segments.
    Returns: {"parsed": dict, "issues": list[str]}
    """
    issues: List[str] = []
    if not file_name or "." not in file_name:
        return {"parsed": {}, "issues": ["Missing filename or file extension"]}

    stem, _, ext = file_name.rpartition(".")
    if not stem:
        return {"parsed": {}, "issues": ["Missing filename before extension"]}

    parts = stem.split("_")
    parsed: Dict[str, Any] = {
        "raw_stem": stem,
        "extension": ext.lower(),
        "LOB": "",
        "Product": "",
        "TaskCode": "",
        "DocumentOrRule": "",
        "Scenario": "",
        "Channel": "",
        "Client": "",
        "Version": None,
    }

    if len(parts) < 5:
        issues.append("Filename has too few underscore-separated segments (expected ≥ 5)")
        parsed["segments"] = parts
        return {"parsed": parsed, "issues": issues}

    parsed["LOB"] = parts[0]
    parsed["Product"] = parts[1]
    parsed["TaskCode"] = parts[2]

    # Version is the final segment (e.g. v1, v2, v10)
    version_seg = parts[-1]
    if re.fullmatch(r"v\d+", version_seg):
        parsed["Version"] = version_seg
    else:
        issues.append(f"Version segment '{version_seg}' must match v<number> (e.g. v2)")
        parsed["Version"] = None

    # Client code is immediately before Version
    parsed["Client"] = parts[-2]

    # Remaining middle segments: DocumentOrRule [+ Scenario + Channel]
    middle = parts[3:-2]
    if len(middle) >= 3:
        # Take Channel from end of middle if it looks like a channel code
        parsed["Channel"] = middle[-1]
        parsed["Scenario"] = middle[-2]
        parsed["DocumentOrRule"] = "_".join(middle[:-2])
    elif len(middle) == 2:
        parsed["DocumentOrRule"] = middle[0]
        parsed["Scenario"] = middle[1]
    elif len(middle) == 1:
        parsed["DocumentOrRule"] = middle[0]

    if parsed["LOB"] and parsed["LOB"] not in VALID_LOBS:
        issues.append(f"LOB '{parsed['LOB']}' not in {sorted(VALID_LOBS)}")

    if parsed["extension"] not in VALID_EXTENSIONS:
        issues.append(f"Extension '.{parsed['extension']}' not in {sorted(VALID_EXTENSIONS)}")

    if parsed["Channel"] and parsed["Channel"] not in VALID_CHANNELS:
        issues.append(f"Channel '{parsed['Channel']}' not in {sorted(VALID_CHANNELS)}")

    return {"parsed": parsed, "issues": issues}


def validate_against_template(template_file_name: str, candidate_file_name: str) -> Dict[str, Any]:
    """
    Validates a candidate document filename against its parent template's naming convention.
    NOTE: Version numbers are allowed to increment (e.g. v3 -> v4) as long as format is v<digits>.
    """
    tpl = parse_template_filename(template_file_name)
    cand = parse_template_filename(candidate_file_name)

    tpl_parsed = tpl["parsed"]
    cand_parsed = cand["parsed"]

    mismatches: List[Dict[str, Any]] = []
    suggestions: List[str] = []

    strict_fields = ["LOB", "Product", "TaskCode", "Client", "Channel", "extension"]
    for field in strict_fields:
        expected = tpl_parsed.get(field)
        actual = cand_parsed.get(field)
        if expected and actual != expected:
            mismatches.append({"field": field, "expected": expected, "actual": actual or None})
            suggestions.append(f"Set {field} to '{expected}'")

    if not cand_parsed.get("Version"):
        mismatches.append({
            "field": "Version",
            "expected": "v<number>",
            "actual": None,
        })
        suggestions.append("Append a valid version segment like '_v2' before the file extension")

    for issue in cand["issues"]:
        # Avoid duplicate messages for fields already reported
        if not any(m["field"].lower() in issue.lower() for m in mismatches):
            mismatches.append({"field": "format", "expected": "valid convention", "actual": issue})

    matches = len(mismatches) == 0

    # Deduplicate suggestions while keeping order
    dedup_suggestions = list(dict.fromkeys(suggestions))

    return {
        "matches": matches,
        "mismatches": mismatches,
        "parsed": cand_parsed,
        "template_parsed": tpl_parsed,
        "suggestions": dedup_suggestions,
    }
