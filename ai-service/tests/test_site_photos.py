from io import BytesIO
import pytest
from fastapi.testclient import TestClient
from PIL import Image
from PIL.TiffImagePlugin import IFDRational

from app.api import site_photos
from app.main import app

client = TestClient(app)
url = "/api/v1/site-photos"
window = {"start": "2025-12-12T01:00:00+00:00", "end": "2025-12-12T10:00:00+00:00",
          "boundary": "[[72,18],[73,18],[73,19],[72,19],[72,18]]"}


def submit(data, form=window):
    return client.post(url, files={"photo": ("photo.jpg", data, "image/jpeg")}, data=form)


def fixture(tags=False):
    buf = BytesIO()
    exif = Image.Exif()
    if tags:
        exif[0x8825] = {1: "N", 2: tuple(map(IFDRational, [18, 30, 0])),
                        3: "E", 4: tuple(map(IFDRational, [72, 30, 0]))}
        exif[0x8769] = {0x9003: "2025:12:12 12:00:00", 0x9011: "+05:30"}
    Image.new("RGB", (420, 300)).save(buf, "JPEG", exif=exif)
    return buf.getvalue()


def test_metadata_and_rules(monkeypatch):
    monkeypatch.setattr(site_photos, "detect", lambda _: [])
    result = submit(fixture(True)).json()
    assert result["location"] == "In segment"
    assert result["timing"] == "Within window"
    assert result["needsRetake"] and result["quality"]["warnings"]
    assert result["assessment"] == "Indeterminate"
    moved = submit(fixture(True), dict(window, boundary="[[71,18],[72,18],[72,19]]",
                                      end="2025-12-12T06:30:00Z")).json()
    assert moved["location"] == "Outside segment"
    assert moved["timing"] == "Outside window or future"
    plain = submit(fixture()).json()
    assert plain["location"] == "Missing GPS" and plain["timing"].startswith("Missing")


def test_bad_photo_or_offline(monkeypatch):
    def offline(_):
        raise OSError()
    monkeypatch.setattr(site_photos, "detect", offline)
    assert submit(b"not jpeg").status_code == 422
    assert submit(fixture()).status_code == 503


@pytest.mark.skipif(not site_photos.WEIGHTS.exists(), reason="Run Sprint06.ps1 Vision to install YOLOv8n")
def test_real_inference():
    response = submit(fixture())
    assert response.status_code == 200
    assert response.json()["weights"] == site_photos.DIGEST
    assert response.json()["detections"] == []

def test_stage_conflict(monkeypatch):
    monkeypatch.setattr(site_photos, "detect", lambda _: [])
    result = submit(fixture(True), dict(window, activity="Excavation", stage="Before",
                                        started="2025-12-12T06:00:00Z")).json()
    assert result["timing"] == "Capture time conflicts with work stage"
    assert result["needsRetake"]


def test_scope_of_screening(monkeypatch):
    from types import SimpleNamespace
    import numpy as np
    image = np.zeros((100, 100, 3), dtype=np.uint8)
    box = SimpleNamespace(xmin=.2, ymin=.4, xmax=.6, ymax=.8)
    features = [SimpleNamespace(class_id=label, bounding_box=box)
                for label in ("ROAD_CRACK", "EXCAVATION_VISIBLE")]
    monkeypatch.setattr(site_photos, "detect_infrastructure_features", lambda _: features)
    assert site_photos.screen(image, "Electrical works") == []
    assert [r["label"] for r in site_photos.screen(image, "Road resurfacing")] == ["Possible surface crack"]
    assert [r["label"] for r in site_photos.screen(image, "Excavation")] == ["Possible trench outline"]
