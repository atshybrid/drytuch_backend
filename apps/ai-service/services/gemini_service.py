import json
import re
from typing import Any, Optional

from config import get_settings

_model = None


def _get_model():
    global _model
    if _model is not None:
        return _model

    settings = get_settings()
    if not settings["gemini_api_key"]:
        return None

    import google.generativeai as genai

    genai.configure(api_key=settings["gemini_api_key"])
    _model = genai.GenerativeModel(settings["gemini_model"])
    return _model


def gemini_available() -> bool:
    return bool(get_settings()["gemini_api_key"])


def _parse_json(text: str) -> dict[str, Any]:
    cleaned = text.strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned)
        cleaned = re.sub(r"\s*```$", "", cleaned)
    return json.loads(cleaned)


def _generate(
    prompt: str,
    media_bytes: Optional[bytes] = None,
    mime_type: str = "image/jpeg",
) -> str:
    model = _get_model()
    if model is None:
        raise RuntimeError("GEMINI_API_KEY is not configured")

    if media_bytes:
        parts = [
            prompt,
            {"mime_type": mime_type, "data": media_bytes},
        ]
        response = model.generate_content(parts)
    else:
        response = model.generate_content(prompt)

    return (response.text or "").strip()


def transcribe_audio_gemini(
    audio_bytes: bytes,
    mime_type: str = "audio/wav",
    language: str = "auto",
) -> str:
    lang_hints = {
        "te": "The speaker is placing a shop order in Telugu (తెలుగు). Transcribe in Telugu script.",
        "hi": "The speaker is placing a shop order in Hindi. Transcribe in Devanagari script.",
        "en": "The speaker is placing a shop order in English.",
        "auto": (
            "The speaker may use Telugu (తెలుగు), Hindi, or English — common in Indian shops. "
            "Transcribe in the same language/script spoken."
        ),
    }
    prompt = f"""Transcribe this voice recording of a distributor/kirana sales order in India.

{lang_hints.get(language, lang_hints["auto"])}

Include customer name, product names, quantities, and units exactly as spoken.
Return ONLY the transcription as plain text — no JSON, no translation, no commentary."""
    return _generate(prompt, media_bytes=audio_bytes, mime_type=mime_type)


def extract_purchase_draft(raw_text: str, catalog_hints: Optional[list[dict]] = None) -> dict[str, Any]:
    catalog_block = ""
    if catalog_hints:
        catalog_block = f"\nKnown catalog items (match if possible):\n{json.dumps(catalog_hints[:40], ensure_ascii=False)}\n"

    prompt = f"""You are an Indian ERP purchase invoice parser.
Extract structured purchase data from OCR text of a supplier invoice/bill.
Return ONLY valid JSON (no markdown) with this shape:
{{
  "vendorName": string|null,
  "vendorGstin": string|null,
  "invoiceNo": string|null,
  "invoiceDate": "YYYY-MM-DD"|null,
  "lines": [{{"productName": string, "qty": number, "rate": number|null, "amount": number|null, "barcode": string|null, "hsn": string|null, "uom": string|null}}],
  "subtotal": number|null,
  "taxAmount": number|null,
  "grandTotal": number|null,
  "confidence": number between 0 and 1
}}
{catalog_block}
OCR TEXT:
{raw_text}
"""
    result = _parse_json(_generate(prompt))
    result["rawText"] = raw_text
    return result


def _sales_draft_prompt(catalog_hints: Optional[list[dict]] = None, from_audio: bool = False) -> str:
    catalog_block = ""
    if catalog_hints:
        catalog_block = f"""
SHOP CATALOG (use variantId as catalogVariantId when you match an item):
{json.dumps(catalog_hints[:100], ensure_ascii=False)}

Matching rules:
- Match spoken words to catalog productName, variantName, aliases (Telugu/Hindi/English).
- If ONE clear catalog match → set catalogVariantId to that variantId, productName to catalog name.
- If MULTIPLE catalog items match (e.g. 3 tea powders) → catalogVariantId=null, ambiguousVariantIds=[...variant ids...].
- If no match → catalogVariantId=null, productName=best guess spoken name.
- Ignore bad ASR noise — use catalog context to infer intent (e.g. "tep powder" → tea powder).
"""

    source_note = (
        "Listen to the attached audio of a kirana/distributor sales order."
        if from_audio
        else "Parse the transcript below (may contain ASR errors — use catalog to correct)."
    )

    return f"""You are an Indian kirana ERP sales assistant.
{source_note}

Telugu numbers: okati/ఒకటి=1, rendu/రెండు=2, moodu=3, aidu=5, padi=10.
Units: kilo/కిలో, packet, piece, litre, gram.

Return ONLY valid JSON:
{{
  "transcript": string,
  "correctedTranscript": string,
  "customerName": string|null,
  "invoiceDate": "YYYY-MM-DD"|null,
  "lines": [{{
    "spokenProductName": string,
    "productName": string,
    "catalogVariantId": string|null,
    "ambiguousVariantIds": [string]|null,
    "qty": number,
    "rate": number|null,
    "amount": number|null,
    "uom": string|null
  }}],
  "subtotal": number|null,
  "taxAmount": number|null,
  "grandTotal": number|null,
  "confidence": number between 0 and 1
}}
{catalog_block}
"""


def voice_to_sales_draft_from_audio(
    audio_bytes: bytes,
    mime_type: str = "audio/wav",
    language: str = "te",
    catalog_hints: Optional[list[dict]] = None,
) -> dict[str, Any]:
    lang_hints = {
        "te": "Speaker uses Telugu (తెలుగు) for a shop order.",
        "hi": "Speaker uses Hindi.",
        "en": "Speaker uses English.",
        "auto": "Telugu/Hindi/English mix.",
    }.get(language, "Telugu/Hindi/English mix.")

    prompt = _sales_draft_prompt(catalog_hints, from_audio=True) + f"\nLanguage hint: {lang_hints}"
    result = _parse_json(_generate(prompt, media_bytes=audio_bytes, mime_type=mime_type))
    if not result.get("transcript") and result.get("correctedTranscript"):
        result["transcript"] = result["correctedTranscript"]
    return result


def smart_parse_sales_transcript(
    transcript: str,
    catalog_hints: Optional[list[dict]] = None,
    language: str = "te",
) -> dict[str, Any]:
    prompt = (
        _sales_draft_prompt(catalog_hints, from_audio=False)
        + f"\nLanguage: {language}\n\nTRANSCRIPT (may be wrong):\n{transcript}"
    )
    result = _parse_json(_generate(prompt))
    result["transcript"] = transcript
    if not result.get("correctedTranscript"):
        result["correctedTranscript"] = transcript
    return result


def extract_sales_draft(transcript: str, catalog_hints: Optional[list[dict]] = None) -> dict[str, Any]:
    prompt = (
        _sales_draft_prompt(catalog_hints, from_audio=False)
        + f"\nSPOKEN ORDER:\n{transcript}"
    )
    result = _parse_json(_generate(prompt))
    result["transcript"] = transcript
    result["correctedTranscript"] = result.get("correctedTranscript") or transcript
    return result


def answer_business_question(
    question: str,
    business_context: dict[str, Any],
    language: str = "auto",
) -> dict[str, Any]:
    lang_hint = {
        "te": "Answer in Telugu (తెలుగు).",
        "hi": "Answer in Hindi.",
        "en": "Answer in English.",
        "auto": "Answer in the same language as the question (Telugu/Hindi/English).",
    }.get(language, "Answer in the same language as the question.")

    prompt = f"""You are Gumasta AI — a helpful ERP business assistant for Indian distributors/traders.
Use ONLY the business context JSON below. If data is missing, say so clearly.
Be concise, practical, and mention amounts in INR where relevant.
{lang_hint}

Return ONLY valid JSON:
{{
  "answer": string,
  "language": "te"|"hi"|"en",
  "suggestedActions": [string],
  "confidence": number between 0 and 1
}}

BUSINESS CONTEXT:
{json.dumps(business_context, ensure_ascii=False, default=str)}

USER QUESTION:
{question}
"""
    return _parse_json(_generate(prompt))


def ocr_with_vision(image_bytes: bytes, mime_type: str = "image/jpeg") -> str:
    prompt = """Extract ALL text from this invoice/bill image exactly as printed.
Return plain text only, preserve line breaks. Include vendor name, GSTIN, invoice no, date, item table, totals."""
    return _generate(prompt, media_bytes=image_bytes, mime_type=mime_type)
