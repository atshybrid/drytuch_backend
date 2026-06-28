"""
Gumasta AI Service — OCR, Voice, Business Assistant

Stack:
  - PaddleOCR (local, free) — invoice text extraction
  - Whisper (local, free) — voice to text
  - Gemini (free tier) — structured drafts + business Q&A

Run: uvicorn main:app --reload --port 8000
"""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from routers.ai import router as ai_router
from schemas import HealthResponse
from services.gemini_service import gemini_available
from services.ocr_service import paddle_available
from services.voice_service import whisper_available

app = FastAPI(
    title="Gumasta AI Service",
    description="Invoice OCR, Voice-to-Invoice, Business AI Assistant",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(ai_router, prefix="/v1")


@app.get("/health", response_model=HealthResponse)
def health():
    return HealthResponse(
        status="ok",
        service="ai-service",
        paddle_ocr=paddle_available(),
        whisper=whisper_available(),
        gemini=gemini_available(),
    )


@app.get("/")
def root():
    return {
        "service": "Gumasta AI Service",
        "docs": "/docs",
        "health": "/health",
        "capabilities": "/v1/capabilities",
    }
