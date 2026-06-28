from typing import Optional
import re

_paddle = None
_paddle_checked = False

_ITEM_SKIP_KEYWORDS = (
    "gstin",
    "invoice",
    "bill no",
    "bill date",
    "inv no",
    "inv date",
    "sub total",
    "subtotal",
    "grand total",
    "total amount",
    "total:",
    "taxable",
    "cgst",
    "sgst",
    "igst",
    "phone",
    "mobile",
    "email",
    "address",
    "thank you",
    "terms",
    "authorised",
    "authorized",
    "signature",
    "money saver",
    "flipkart",
    "amazon",
    "add to cart",
    "buy now",
)

_UOM_PATTERN = re.compile(
    r"\b(kg|kgs|kilogram|gm|g|gram|grams|ml|ltr|liter|litre|pack|pcs|pc|piece|pieces|dozen|"
    r"atta|salt|oil|powder|soap|shampoo|rice|dal|sugar|tea|coffee|milk)\b",
    re.I,
)

# Single-char / UI chrome from e-commerce screenshots
_UI_NOISE = re.compile(r"^(x|close|back|home|menu|search|\d+%|\d+\s*%)$", re.I)


def _is_skip_header(line: str) -> bool:
    lower = line.strip().lower()
    return any(k in lower for k in _ITEM_SKIP_KEYWORDS)


def merge_split_product_lines(lines: list[str]) -> list[str]:
    """Merge brand-only OCR line with next line that has qty/size — e.g. AASHIRVAAD + Atta 2 kg."""
    merged: list[str] = []
    i = 0
    while i < len(lines):
        cur = lines[i].strip()
        if i + 1 < len(lines):
            nxt = lines[i + 1].strip()
            cur_has_digit = bool(re.search(r"\d", cur))
            nxt_has_digit = bool(re.search(r"\d", nxt))
            if (
                not cur_has_digit
                and nxt_has_digit
                and len(cur) >= 3
                and len(cur) <= 48
                and re.search(r"[a-zA-Z\u0c00-\u0c7F]", cur)
                and not _is_skip_header(cur)
                and not _is_skip_header(nxt)
                and not _UI_NOISE.match(cur)
            ):
                merged.append(f"{cur} {nxt}".strip())
                i += 2
                continue
        merged.append(cur)
        i += 1
    return merged


def is_likely_item_line(line: str) -> bool:
    """Heuristic: product name + qty/rate numbers → likely invoice item row."""
    s = line.strip()
    if len(s) < 3:
        return False

    if _UI_NOISE.match(s):
        return False

    lower = s.lower()
    if any(k in lower for k in _ITEM_SKIP_KEYWORDS):
        return False

    has_letter = bool(re.search(r"[a-zA-Z\u0c00-\u0c7F]", s))
    has_digit = bool(re.search(r"\d", s))
    if not has_letter:
        return False

    letters = len(re.findall(r"[a-zA-Z\u0c00-\u0c7F]", s))
    numbers = re.findall(r"\d+\.?\d*", s)

    # Full product row: name + qty/rate numbers
    if has_digit and letters >= 2 and len(numbers) >= 1:
        return True

    # Product with UOM/size word but OCR missed qty: "Atta Whole Wheat 2 kg"
    if _UOM_PATTERN.search(s) and letters >= 4:
        return True

    # Size pattern: 2 kg, 500g, 1L
    if re.search(r"\d+\s*(kg|g|gm|ml|l|ltr|litre|pack|pcs)\b", s, re.I):
        return True

    return False


def classify_ocr_lines(lines: list[str]) -> list[dict[str, object]]:
    merged = merge_split_product_lines(lines)
    return [{"text": ln, "isLikelyItemLine": is_likely_item_line(ln)} for ln in merged]


def paddle_available() -> bool:
    global _paddle_checked, _paddle
    if _paddle_checked:
        return _paddle is not None
    _paddle_checked = True
    try:
        from paddleocr import PaddleOCR  # noqa: F401

        _paddle = True
    except ImportError:
        _paddle = None
    return _paddle is not None


def extract_text_from_image(image_bytes: bytes, lang: str = "en") -> tuple[str, str]:
    """Returns (text, engine)."""
    if paddle_available():
        import io
        import numpy as np
        from PIL import Image
        from paddleocr import PaddleOCR

        image = Image.open(io.BytesIO(image_bytes)).convert("RGB")
        arr = np.array(image)
        ocr = PaddleOCR(use_angle_cls=True, lang=lang, show_log=False)
        result = ocr.ocr(arr, cls=True)
        lines: list[str] = []
        for block in result or []:
            for line in block or []:
                if line and len(line) > 1 and line[1]:
                    lines.append(str(line[1][0]))
        text = "\n".join(lines).strip()
        if text:
            return text, "paddleocr"

    from services.gemini_service import gemini_available, ocr_with_vision

    if gemini_available():
        text = ocr_with_vision(image_bytes)
        return text.strip(), "gemini-vision"

    raise RuntimeError(
        "No OCR engine available. Install paddleocr+paddlepaddle or set GEMINI_API_KEY for vision fallback."
    )
