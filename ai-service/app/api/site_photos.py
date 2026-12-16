"""Local site photo checks. COCO detections describe the scene only."""
import hashlib
import io
import json
from datetime import datetime, timezone
from functools import lru_cache
from pathlib import Path
from threading import Lock

import cv2
import numpy as np
from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from PIL import Image, ImageOps

from app.services.detection_service import detect_infrastructure_features, MODEL_VERSION
from app.services.image_quality_service import assess_image_quality

router = APIRouter(prefix="/api/v1/site-photos")
WEIGHTS = Path(__file__).resolve().parents[2] / "weights" / "yolov8n.onnx"
DIGEST = "162ec5e9d2886fc411e4b81811c731e81a72c8f85571de1e0ab040833d92d4f2"
LABELS = {0: "person", 1: "bicycle", 2: "car", 3: "motorcycle", 5: "bus", 7: "truck"}
lock = Lock()


@lru_cache(maxsize=1)
def network():
    data = WEIGHTS.read_bytes()
    if hashlib.sha256(data).hexdigest() != DIGEST:
        raise ValueError("Unexpected weights")
    return cv2.dnn.readNetFromONNX(np.frombuffer(data, np.uint8))


def detect(image):
    h, w = image.shape[:2]
    scale = 640 / max(h, w)
    width, height = max(1, round(w * scale)), max(1, round(h * scale))
    x, y = (640 - width) // 2, (640 - height) // 2
    canvas = np.full((640, 640, 3), 114, dtype=np.uint8)
    canvas[y:y+height, x:x+width] = cv2.resize(image, (width, height))
    with lock:
        net = network()
        net.setInput(cv2.dnn.blobFromImage(canvas, 1 / 255., swapRB=True))
        rows = net.forward()[0].T
    if rows.shape != (8400, 84) or not np.isfinite(rows).all():
        raise ValueError("Invalid model output")
    classes = rows[:, 4:].argmax(axis=1)
    results = []
    for key, label in LABELS.items():
        candidates = rows[(classes == key) & (rows[:, 4+key] >= .35)]
        if not len(candidates):
            continue
        boxes = candidates[:, :4].copy()
        boxes[:, :2] -= boxes[:, 2:] / 2
        scores = candidates[:, 4+key].tolist()
        for i in cv2.dnn.NMSBoxes(boxes.tolist(), scores, .35, .45):
            a, b, c, d = boxes[i]
            left, top, right, bottom = np.clip(
                [(a-x)/width, (b-y)/height, (a+c-x)/width, (b+d-y)/height], 0, 1
            ).tolist()
            if right > left and bottom > top:
                results.append(dict(label=label, confidence=scores[i], x=left, y=top,
                                    w=right-left, h=bottom-top))
    return sorted(results, key=lambda d: -d["confidence"])[:50]


def coordinate(parts, ref, directions):
    deg, minutes, seconds = map(float, parts)
    if ref not in tuple(directions) or not (0 <= minutes < 60 and 0 <= seconds < 60):
        raise ValueError()
    value = deg + minutes / 60 + seconds / 3600
    if not 0 <= value <= (90 if directions == "NS" else 180):
        raise ValueError()
    return value if ref == directions[0] else -value


def metadata(exif):
    lat = lon = taken = None
    try:
        gps = exif.get_ifd(0x8825)
        lat, lon = coordinate(gps[2], gps[1], "NS"), coordinate(gps[4], gps[3], "EW")
    except (LookupError, TypeError, ValueError, ArithmeticError, AttributeError, OSError):
        pass
    try:
        tags = {**exif, **exif.get_ifd(0x8769)}
        # A camera's local wall clock without a UTC offset is ambiguous.
        taken = datetime.strptime(tags[0x9003] + tags[0x9011], "%Y:%m:%d %H:%M:%S%z")
    except (LookupError, TypeError, ValueError, AttributeError, OSError):
        pass
    return lat, lon, taken


def check_location(lat, lon, boundary):
    if lat is None or lon is None:
        return "Missing GPS"
    points = np.asarray(json.loads(boundary), dtype=np.float64)
    if points.ndim != 2 or points.shape[1] != 2 or len(points) < 3 or not np.isfinite(points).all():
        raise ValueError("Invalid site boundary")
    # Translate before converting to OpenCV float32 to retain precision near edges.
    ring = np.float32((points - [lon, lat]) * 100000)
    return "In segment" if cv2.pointPolygonTest(ring, (0., 0.), False) >= 0 else "Outside segment"


# Shape and colour candidates from the existing OpenCV pipeline. The hand-built
# scores are not probabilities. Expose only regions relevant to the assignment.
ROAD = {"ROAD_CRACK": "Possible surface crack", "POTHOLE": "Possible cavity",
        "SURFACE_DAMAGE": "Possible surface irregularity"}
TRENCH = {"EXCAVATION_VISIBLE": "Possible trench outline"}
FEATURES = {
    "Excavation": TRENCH, "Drainage construction": TRENCH, "Pipeline installation": TRENCH,
    "Backfilling and compaction": TRENCH, "Road resurfacing": ROAD,
    "Road markings and restoration": ROAD,
    "Concrete works": {"ROAD_CRACK": "Possible surface crack"},
}


def screen(image, activity):
    labels = FEATURES.get(activity)
    if not labels:
        return []
    if max(image.shape[:2]) > 1200:
        ratio = 1200 / max(image.shape[:2])
        image = cv2.resize(image, (max(1, round(image.shape[1]*ratio)),
                                   max(1, round(image.shape[0]*ratio))), interpolation=cv2.INTER_AREA)
    regions = []
    for feature in detect_infrastructure_features(image):
        if feature.class_id in labels:
            box = feature.bounding_box
            regions.append(dict(label=labels[feature.class_id], x=box.xmin, y=box.ymin,
                                w=box.xmax-box.xmin, h=box.ymax-box.ymin))
    return regions[:5]


@router.get("/health")
def health():
    try:
        with lock:
            network()
    except (OSError, ValueError, cv2.error):
        raise HTTPException(503, "Detector unavailable")
    return {"model": "YOLOv8n COCO", "sha256": DIGEST}


@router.post("")
def analyse(photo: UploadFile = File(...), boundary: str = Form(...),
            start: datetime = Form(...), end: datetime = Form(...),
            activity: str = Form(""), stage: str = Form(""), started: datetime | None = Form(None)):
    raw = photo.file.read(6 * 1024**2 + 1)
    if len(raw) > 6 * 1024**2:
        raise HTTPException(413, "Image too large")
    try:
        with Image.open(io.BytesIO(raw), formats=["JPEG", "PNG"]) as src:
            if src.width * src.height > 16_000_000 or getattr(src, "n_frames", 1) != 1:
                raise ValueError()
            media = Image.MIME[src.format]
            exif = src.getexif()
            lat, lon, taken = metadata(exif)
            orientation = exif.get(0x112, 1)
            image = cv2.cvtColor(np.asarray(ImageOps.exif_transpose(src).convert("RGB")), cv2.COLOR_RGB2BGR)
    except (OSError, SyntaxError, ValueError, TypeError, Image.DecompressionBombError):
        raise HTTPException(422, "Invalid image")
    if not start.tzinfo or not end.tzinfo or start >= end:
        raise HTTPException(400, "Invalid window")
    location = check_location(lat, lon, boundary)
    timing = ("Missing capture time or UTC offset" if taken is None else
              "Within window" if start <= taken < end and taken <= datetime.now(timezone.utc)
              else "Outside window or future")
    if started and not started.tzinfo:
        raise HTTPException(400, "Invalid activity start")
    if (timing == "Within window" and started and
            ((stage == "Before" and taken > started) or (stage in ("During", "After") and taken < started))):
        timing = "Capture time conflicts with work stage"
    quality = assess_image_quality(image, orientation)
    try:
        objects = detect(image)
        regions = [] if quality.warnings else screen(image, activity)
    except (cv2.error, OSError, ValueError):
        raise HTTPException(503, "Detector unavailable")
    return dict(model="YOLOv8n COCO", weights=DIGEST, mediaType=media, quality=quality,
                latitude=lat, longitude=lon, captured=taken, location=location, timing=timing,
                detections=objects, activity=activity, stage=stage,
                screeningVersion=MODEL_VERSION, regions=regions, assessment="Indeterminate",
                needsRetake=bool(quality.warnings) or location == "Outside segment"
                or timing in ("Outside window or future", "Capture time conflicts with work stage"))
