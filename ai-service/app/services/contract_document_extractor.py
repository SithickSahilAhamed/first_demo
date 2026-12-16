"""Conservative review-only extraction. Positions count UTF-16 code units for .NET and JS."""
import hashlib
import re
import time
from app.schemas.intelligence import DocumentExtractionResponse, ExtractedRequirementItem

EXTRACTOR_VERSION = "terms-2.0"
MAX_BYTES = 512 * 1024
NUMBER = r"\d{1,13}(?:\.\d{1,6})?"
_PREFIX = r"(?:(?:Clause|Section)\s+[\d.]+:\s*)?"
# Require the complete affirmative statement. Unknown wording goes to human review.
LINE = re.compile(_PREFIX + rf"(?:The )?contractor (?:shall|must) (?:install|excavate|construct|resurface|provide) "
                  rf"(?P<q>{NUMBER}) (?P<u>m|m2|m3|hour|lot) of (?P<scope>[\w -]{{1,80}}?) at INR "
                  rf"(?P<rate>(?:\d{{1,11}}|\d{{1,3}}(?:,\d{{3}}){{1,3}})(?:\.\d{{1,4}})?) per (?P<per>metre|m|m2|m3|hour|lot)"
                  rf"(?:, tolerance (?P<tol>{NUMBER}) (?P=u))?\.?", re.I)
TEST = re.compile(_PREFIX + rf"(?:Test-only )?(?:compaction )?density (?:must|shall) be at least (?P<q>{NUMBER})%"
                  r" by (?P<method>[a-z0-9-]{1,48})\.?", re.I)
DIMENSION = re.compile(_PREFIX + rf"(?:minimum )?(?P<scope>asphalt thickness|trench depth|excavation depth|pavement thickness)"
                       rf" (?:must|shall) be (?P<q>{NUMBER}) (?P<u>mm|cm|m|meter|metre)s?\.?", re.I)
SAFETY = re.compile(_PREFIX + r"(?:retroreflective )?barricade required\.?", re.I)


def _pos(text):
    return len(text.encode("utf-16-le")) // 2


def extract_document(data, filename, revision=1, correlation=""):
    started = time.monotonic()
    items = []
    text = ""

    def result(code):
        return DocumentExtractionResponse(
            status="SUCCESS" if items else "MANUAL_REVIEW", reason_code=code,
            document_name=filename, detected_contract_type="EXPLICIT_TERMS" if items else "UNCLASSIFIED",
            total_requirements_extracted=len(items), requirements=items, extracted_text_preview=text[:500],
            extractor_version=EXTRACTOR_VERSION, digest=hashlib.sha256(data).hexdigest(),
            revision=revision, correlation=correlation, extraction_duration_ms=int((time.monotonic()-started)*1000))

    if len(data) > MAX_BYTES:
        return result("TOO_LARGE")
    if not filename.lower().endswith(".txt") or data.startswith((b"%PDF", b"PK\x03\x04", b"\x89PNG")):
        return result("UNSUPPORTED_FORMAT")
    try:
        text = data.decode("utf-8")
    except UnicodeDecodeError:
        return result("UNREADABLE")
    if any(ord(c) < 32 and c not in "\t\n\r\f" for c in text):
        text = ""
        return result("UNREADABLE")
    if not text.strip():
        return result("EMPTY")
    if any(c.isalpha() and not c.isascii() for c in text):
        return result("UNSUPPORTED_LANGUAGE")
    position = 0
    page = 1
    for token in re.finditer(r"[^\r\n\f]+|[\r\n\f]", text):
        raw = token.group()
        passage = raw.strip(" \t\ufeff")
        start = position + _pos(raw[:raw.find(passage)])
        position += _pos(raw)
        if raw == "\f":
            page += 1
        if not passage or len(passage) > 2048:
            continue
        for sentence in re.finditer(r".+?(?:\.(?=\s+(?:Clause|Section)\s)|$)", passage, re.I):
            value = sentence.group().strip()
            if re.search(r"\b(?:not|never|no|optional|example|hypothetical|waived|without)\b", value, re.I):
                continue
            line, test, dim = LINE.fullmatch(value), TEST.fullmatch(value), DIMENSION.fullmatch(value)
            if line and line["u"].lower() == line["per"].lower().replace("metre", "m"):
                kind, title, method = "BOQ", line["scope"].strip(), "PHYSICAL_MEASUREMENT"
                unit, amount = line["u"].lower(), line["q"]
            elif test:
                kind, title, method = "DENSITY", "Density", "LAB_REPORT_VERIFICATION"
                unit, amount = "%", test["q"]
            elif dim:
                kind, title, method = "DIMENSIONAL", dim["scope"].title(), "PHYSICAL_MEASUREMENT"
                unit, amount = dim["u"], dim["q"]
            elif SAFETY.fullmatch(value):
                kind, title, method = "SAFETY_RULE", "Barricade", "ON_SITE_AUDIT"
                unit, amount = None, None
            else:
                continue
            offset = start + _pos(passage[:sentence.start()+len(sentence.group())-len(sentence.group().lstrip())])
            items.append(ExtractedRequirementItem(
                work_package=title, title=title, description=value, category=kind,
                acceptance_criteria=value, measurement_unit=unit, required_value=amount,
                rate=line["rate"].replace(",", "") if line else None, permitted_tolerance=line["tol"] if line else None,
                test_method=test["method"] if test else None, page=page, start=offset, end=offset+_pos(value),
                uncertainty="MISSING_TOLERANCE" if line and line["tol"] is None else "REVIEW_REQUIRED",
                verification_method=method, requires_physical_measurement=method=="PHYSICAL_MEASUREMENT"))
            if len(items)>100:
                items.clear()
                return result("REVIEW_LIMIT")
    return result("REVIEW_REQUIRED" if items else "NO_SUPPORTED_CLAUSE")


def extract_requirements_from_text(text, filename="manual_text_input.txt"):
    return extract_document(text.encode("utf-8"), filename)
