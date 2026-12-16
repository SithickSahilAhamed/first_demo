from fastapi.testclient import TestClient
from app.main import app
import pytest
import hashlib

client = TestClient(app)
url = "/api/v1/intelligence/extract-contract-requirements"


@pytest.mark.parametrize("payload,reason", [
    (b"Agenda for a team meeting. No construction requirements supplied.", "NO_SUPPORTED_CLAUSE"),
    (b"Team catch-up on Wednesday. Discuss trench excavation.", "NO_SUPPORTED_CLAUSE"),
    (b"Excavation depth must not be 1.2 m.", "NO_SUPPORTED_CLAUSE"),
    (b"  ", "EMPTY"), (b"\xff", "UNREADABLE"), (b"\x00", "UNREADABLE"),
    (b"%PDF-1.4", "UNSUPPORTED_FORMAT"), ("வணக்கம்".encode(), "UNSUPPORTED_LANGUAGE")
])
def test_abstain(payload, reason):
    out = client.post(url, files={"file": ("construction.txt",payload)}).json()
    assert out["requirements"] == [] and out["reason_code"] == reason


@pytest.mark.parametrize("tolerance", [None, "0", "0.5"])
def test_grounded(tolerance):
    text = "TEST\nThe contractor shall install 120 m of duct at INR 2,000 per metre".replace("2,000","2000")
    if tolerance is not None:
        text += ", tolerance " + tolerance + " m"
    text += ".\fTest-only density must be at least 95% by TEST-01."
    out = client.post(url,data={"text_content":text,"revision":"3","correlation":"fixture"}).json()
    assert out["revision"] == 3 and out["digest"] == hashlib.sha256(text.encode()).hexdigest()
    a,b = out["requirements"]
    assert [a["page"],b["page"]] == [1,2] and a["permitted_tolerance"]==tolerance
    assert a["required_value"]=="120" and a["rate"]=="2000"
    for item in (a,b):
        assert text[item["start"]:item["end"]]==item["description"]


def test_limit():
    assert client.post(url, files={"file": ("large.txt", b"x"*524289)}).status_code==413

def test_grouped_rate_is_source_backed():
    text = "The contractor shall install 120 m of duct at INR 2,000 per metre, tolerance 0 m."
    item = client.post(url, files={"file": ("agreement.txt", text)}).json()["requirements"][0]
    assert item["rate"] == "2000" and item["description"] == text
