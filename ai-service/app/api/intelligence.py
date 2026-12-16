from typing import Optional
from fastapi import APIRouter, UploadFile, File, Form, HTTPException
from app.schemas.intelligence import (
    DocumentExtractionResponse,
    DefectComparisonRequest,
    DefectComparisonResponse,
)
from app.services.contract_document_extractor import extract_document, MAX_BYTES
from app.services.defect_intelligence_service import evaluate_defect_recurrence

router = APIRouter(prefix="/api/v1/intelligence", tags=["InfraPulse Intelligence Suite"])

MAX_DOCUMENT_SIZE = MAX_BYTES


@router.post("/extract-contract-requirements", response_model=DocumentExtractionResponse)
async def extract_contract_requirements(
    file: Optional[UploadFile] = File(None),
    text_content: Optional[str] = Form(None),
    revision: int = Form(1, ge=1),
    correlation: str = Form("", max_length=100),
):
    if file is None and text_content is None:
        raise HTTPException(status_code=400, detail="Supply a UTF-8 text agreement.")
    raw = await file.read(MAX_BYTES + 1) if file else text_content.encode("utf-8")
    if len(raw)>MAX_BYTES:
        raise HTTPException(status_code=413, detail="Maximum 512 KiB.")
    name = (file.filename or "unknown") if file else "manual_text_input.txt"
    return extract_document(raw, name, revision, correlation)


@router.post("/compare-defects", response_model=DefectComparisonResponse)
async def compare_defects(request: DefectComparisonRequest):
    """
    Evaluates candidate historical defects against a reference defect to detect
    spatial, categorical, and geometric recurrences.
    """
    try:
        return evaluate_defect_recurrence(request)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Defect comparison error: {str(e)}")


@router.get("/health")
def intelligence_health():
    return {
        "status": "UP",
        "module": "InfraPulse Intelligence Suite AI Engine",
        "capabilities": [
            "Contract Requirements Extraction",
            "Defect Recurrence & Spatial Proximity Comparison",
            "Predictive Risk Support",
        ],
    }

