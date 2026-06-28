# AI Service (Phase 9+ — OCR, Voice, Assistant)

Placeholder for OCR, Voice, and AI Assistant.

## Stack

| Layer | Tool | Cost | API Key |
|-------|------|------|---------|
| Invoice OCR | PaddleOCR (local) | Free | No |
| OCR fallback | Gemini Vision | Free tier | GEMINI_API_KEY |
| Voice | Whisper (local) | Free | No |
| Structuring + Q&A | Gemini | Free tier | GEMINI_API_KEY |

## Setup

```bash
cd apps/ai-service
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

# Optional — local OCR (no API key):
pip install paddlepaddle paddleocr

# Optional — local voice (needs ffmpeg: brew install ffmpeg):
pip install openai-whisper

# Copy root .env or set GEMINI_API_KEY
uvicorn main:app --reload --port 8000
```

## Endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/health` | GET | Service + engine status |
| `/v1/capabilities` | GET | paddle/whisper/gemini available |
| `/v1/ocr/purchase-draft` | POST | Invoice image → purchase draft |
| `/v1/voice/transcribe` | POST | Audio → text |
| `/v1/voice/sales-draft` | POST | Audio → sales invoice draft |
| `/v1/assistant/answer` | POST | Business Q&A with context JSON |

NestJS API proxies these at `/api/v1/ai/*` with tenant context enrichment.
