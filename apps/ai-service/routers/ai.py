from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from typing import Any, Optional
import json

from schemas import (
    AssistantRequest,
    AssistantResponse,
    OcrRawLine,
    OcrRawTextResponse,
    PurchaseDraft,
    SalesDraft,
    SmartParseRequest,
    TranscribeResponse,
)
from services.gemini_service import (
    answer_business_question,
    extract_purchase_draft,
    extract_sales_draft,
    gemini_available,
    smart_parse_sales_transcript,
    voice_to_sales_draft_from_audio,
)
from services.ocr_service import (
    classify_ocr_lines,
    extract_text_from_image,
    paddle_available,
)
from services.voice_service import transcribe_audio, whisper_available

router = APIRouter()


@router.get("/capabilities")
def capabilities():
    return {
        "paddleOcr": paddle_available(),
        "whisper": whisper_available(),
        "gemini": gemini_available(),
    }


@router.post("/ocr/raw-text", response_model=OcrRawTextResponse)
async def ocr_raw_text(file: UploadFile = File(...)):
    """OCR only — no Gemini. For live preview / debug on mobile."""
    if not gemini_available() and not paddle_available():
        raise HTTPException(
            status_code=503,
            detail="Configure GEMINI_API_KEY or install PaddleOCR",
        )

    image_bytes = await file.read()
    if not image_bytes:
        raise HTTPException(status_code=400, detail="Empty file")

    raw_text, ocr_engine = extract_text_from_image(image_bytes)
    plain_lines = [ln.strip() for ln in raw_text.splitlines() if ln.strip()]
    if not plain_lines and raw_text.strip():
        plain_lines = [raw_text.strip()]

    classified = classify_ocr_lines(plain_lines)
    lines = [OcrRawLine(**row) for row in classified]

    return OcrRawTextResponse(
        text=raw_text,
        lines=lines,
        engine=ocr_engine,
        lineCount=len(lines),
    )


@router.post("/ocr/purchase-draft", response_model=PurchaseDraft)
async def ocr_purchase_draft(
    file: UploadFile = File(...),
    catalogHints: Optional[str] = Form(None),
):
    if not gemini_available() and not paddle_available():
        raise HTTPException(
            status_code=503,
            detail="Configure GEMINI_API_KEY or install PaddleOCR",
        )

    image_bytes = await file.read()
    if not image_bytes:
        raise HTTPException(status_code=400, detail="Empty file")

    mime = file.content_type or "image/jpeg"
    raw_text, ocr_engine = extract_text_from_image(image_bytes)
    if not raw_text:
        raise HTTPException(status_code=422, detail="Could not read text from image")

    hints = json.loads(catalogHints) if catalogHints else None
    draft = extract_purchase_draft(raw_text, hints)
    draft["ocrEngine"] = ocr_engine
    return PurchaseDraft(**draft)


@router.post("/voice/transcribe", response_model=TranscribeResponse)
async def voice_transcribe(
    file: UploadFile = File(...),
    language: Optional[str] = Form(None),
):
    audio_bytes = await file.read()
    if not audio_bytes:
        raise HTTPException(status_code=400, detail="Empty audio file")

    text, detected_lang, engine = transcribe_audio(
        audio_bytes, file.filename or "audio.wav", language
    )
    if not text:
        raise HTTPException(status_code=422, detail="Could not transcribe audio")

    return TranscribeResponse(text=text, language=detected_lang, engine=engine)


@router.post("/voice/sales-draft", response_model=SalesDraft)
async def voice_sales_draft(
    file: UploadFile = File(...),
    catalogHints: Optional[str] = Form(None),
    language: Optional[str] = Form(None),
):
    if not gemini_available():
        raise HTTPException(status_code=503, detail="GEMINI_API_KEY required")

    audio_bytes = await file.read()
    if not audio_bytes:
        raise HTTPException(status_code=400, detail="Empty audio file")

    hints = json.loads(catalogHints) if catalogHints else None
    lang = language or "te"
    mime = file.content_type or "audio/mpeg"

    # Best path: Gemini hears audio + reads full shop catalog together
    if hints:
        try:
            draft = voice_to_sales_draft_from_audio(audio_bytes, mime, lang, hints)
            draft["voiceEngine"] = "gemini-audio-catalog"
            return SalesDraft(**draft)
        except Exception:
            pass

    text, _, engine = transcribe_audio(audio_bytes, file.filename or "audio.wav", lang)
    if not text:
        raise HTTPException(status_code=422, detail="Could not transcribe audio")

    draft = extract_sales_draft(text, hints)
    draft["voiceEngine"] = engine
    return SalesDraft(**draft)


@router.post("/voice/smart-parse", response_model=SalesDraft)
async def voice_smart_parse(body: SmartParseRequest):
    """Re-parse edited/garbled transcript using shop catalog (no audio)."""
    if not gemini_available():
        raise HTTPException(status_code=503, detail="GEMINI_API_KEY required")

    draft = smart_parse_sales_transcript(
        body.transcript,
        body.catalogHints or None,
        body.language,
    )
    draft["voiceEngine"] = "gemini-smart-parse"
    return SalesDraft(**draft)


@router.post("/assistant/answer", response_model=AssistantResponse)
async def assistant_answer(body: AssistantRequest):
    if not gemini_available():
        raise HTTPException(status_code=503, detail="GEMINI_API_KEY required")

    result = answer_business_question(
        body.question,
        body.businessContext,
        body.language,
    )
    return AssistantResponse(**result)
