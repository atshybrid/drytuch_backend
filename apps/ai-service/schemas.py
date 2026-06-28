from typing import Any, Literal, Optional

from pydantic import BaseModel, Field


class OcrRawLine(BaseModel):
    text: str
    isLikelyItemLine: bool = False


class HealthResponse(BaseModel):
    status: str
    service: str
    paddle_ocr: bool
    whisper: bool
    gemini: bool


class PurchaseLineDraft(BaseModel):
    productName: str
    qty: float
    rate: Optional[float] = None
    amount: Optional[float] = None
    barcode: Optional[str] = None
    hsn: Optional[str] = None
    uom: Optional[str] = None


class PurchaseDraft(BaseModel):
    vendorName: Optional[str] = None
    vendorGstin: Optional[str] = None
    invoiceNo: Optional[str] = None
    invoiceDate: Optional[str] = None
    lines: list[PurchaseLineDraft] = Field(default_factory=list)
    subtotal: Optional[float] = None
    taxAmount: Optional[float] = None
    grandTotal: Optional[float] = None
    confidence: float = 0.0
    rawText: Optional[str] = None


class OcrRawTextResponse(BaseModel):
    text: str
    lines: list[OcrRawLine]
    engine: str
    lineCount: int


class SalesLineDraft(BaseModel):
    productName: str
    qty: float
    rate: Optional[float] = None
    amount: Optional[float] = None
    uom: Optional[str] = None
    spokenProductName: Optional[str] = None
    catalogVariantId: Optional[str] = None
    ambiguousVariantIds: Optional[list[str]] = None


class SalesDraft(BaseModel):
    customerName: Optional[str] = None
    invoiceDate: Optional[str] = None
    lines: list[SalesLineDraft] = Field(default_factory=list)
    subtotal: Optional[float] = None
    taxAmount: Optional[float] = None
    grandTotal: Optional[float] = None
    confidence: float = 0.0
    transcript: Optional[str] = None
    correctedTranscript: Optional[str] = None
    voiceEngine: Optional[str] = None


class SmartParseRequest(BaseModel):
    transcript: str
    language: Literal["te", "en", "hi", "auto"] = "te"
    catalogHints: list[dict[str, Any]] = Field(default_factory=list)


class AssistantRequest(BaseModel):
    question: str
    language: Literal["te", "en", "hi", "auto"] = "auto"
    businessContext: dict[str, Any] = Field(default_factory=dict)


class AssistantResponse(BaseModel):
    answer: str
    language: str
    suggestedActions: list[str] = Field(default_factory=list)
    confidence: float = 0.0


class TranscribeResponse(BaseModel):
    text: str
    language: Optional[str] = None
    engine: str
