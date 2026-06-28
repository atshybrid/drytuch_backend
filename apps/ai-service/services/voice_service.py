import os
import subprocess
import tempfile
from typing import Optional

_whisper_model = None
_whisper_import_ok: Optional[bool] = None

MIME_BY_EXT = {
    ".mp3": "audio/mpeg",
    ".wav": "audio/wav",
    ".m4a": "audio/mp4",
    ".mp4": "audio/mp4",
    ".webm": "audio/webm",
    ".ogg": "audio/ogg",
}


def whisper_available() -> bool:
    global _whisper_import_ok
    if _whisper_import_ok is not None:
        return _whisper_import_ok
    try:
        import whisper  # noqa: F401

        _whisper_import_ok = True
    except ImportError:
        _whisper_import_ok = False
    return _whisper_import_ok


def _load_whisper():
    global _whisper_model
    if _whisper_model is not None:
        return _whisper_model
    import whisper
    from config import get_settings

    settings = get_settings()
    _whisper_model = whisper.load_model(settings["whisper_model"])
    return _whisper_model


def _mime_from_filename(filename: str) -> str:
    ext = os.path.splitext(filename)[1].lower()
    return MIME_BY_EXT.get(ext, "audio/mpeg")


def _normalize_to_wav(input_path: str) -> str:
    """Convert any audio to 16 kHz mono WAV — Whisper works best with this."""
    out_path = f"{input_path}.norm.wav"
    try:
        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-i",
                input_path,
                "-ar",
                "16000",
                "-ac",
                "1",
                "-c:a",
                "pcm_s16le",
                out_path,
            ],
            check=True,
            capture_output=True,
            timeout=60,
        )
        return out_path
    except (subprocess.CalledProcessError, FileNotFoundError, subprocess.TimeoutExpired):
        return input_path


def _is_garbled(text: str, language: Optional[str]) -> bool:
    text = text.strip()
    if not text or len(text) < 2:
        return True

    cyrillic = sum(1 for c in text if "\u0400" <= c <= "\u04FF")
    if cyrillic > 0:
        return True

    if language in (None, "auto", "te"):
        telugu = sum(1 for c in text if "\u0C00" <= c <= "\u0C7F")
        if telugu == 0 and len(text.split()) <= 4:
            return True

    return False


def _transcribe_whisper(audio_path: str, language: Optional[str]) -> tuple[str, Optional[str]]:
    lang = None if not language or language == "auto" else language
    initial_prompt = None
    if lang == "te":
        initial_prompt = (
            "తెలుగు దుకాణం ఆర్డర్. కస్టమర్ పేరు, వస్తువు పేరు, పరిమాణం, ధర."
        )
    elif lang == "hi":
        initial_prompt = "हिंदी ऑर्डर। ग्राहक का नाम, सामान, मात्रा, कीमत।"

    model = _load_whisper()
    options: dict = {
        "fp16": False,
        "task": "transcribe",
        "temperature": 0,
        "condition_on_previous_text": False,
    }
    if lang:
        options["language"] = lang
    if initial_prompt:
        options["initial_prompt"] = initial_prompt

    result = model.transcribe(audio_path, **options)
    text = (result.get("text") or "").strip()
    detected = result.get("language")
    return text, detected or lang


def transcribe_audio(
    audio_bytes: bytes,
    filename: str = "audio.wav",
    language: Optional[str] = None,
) -> tuple[str, Optional[str], str]:
    from config import get_settings
    from services.gemini_service import gemini_available, transcribe_audio_gemini

    settings = get_settings()
    ext = os.path.splitext(filename)[1] or ".wav"
    tmp_path = None
    norm_path = None

    try:
        with tempfile.NamedTemporaryFile(suffix=ext, delete=False) as tmp:
            tmp.write(audio_bytes)
            tmp_path = tmp.name

        norm_path = _normalize_to_wav(tmp_path)
        use_wav = norm_path != tmp_path
        with open(norm_path, "rb") as f:
            processed_bytes = f.read()
        mime = "audio/wav" if use_wav else _mime_from_filename(filename)

        lang = language or "auto"
        gemini_model = settings["gemini_model"]
        prefer_gemini = gemini_available() and lang in ("auto", "te", "hi")

        if prefer_gemini:
            try:
                text = transcribe_audio_gemini(processed_bytes, mime, lang)
                if text and not _is_garbled(text, lang if lang != "auto" else "te"):
                    detected = lang if lang != "auto" else "te"
                    return text, detected, f"gemini-{gemini_model}"
            except Exception:
                pass

        if not whisper_available():
            if prefer_gemini:
                raise RuntimeError("Whisper not installed and Gemini transcription failed")
            raise RuntimeError(
                "Whisper not installed. Run: pip install openai-whisper (and ffmpeg on system PATH)."
            )

        text, detected = _transcribe_whisper(norm_path, language)
        engine = f"whisper-{settings['whisper_model']}"

        if _is_garbled(text, lang if lang != "auto" else detected) and gemini_available():
            try:
                text = transcribe_audio_gemini(processed_bytes, mime, lang)
                if text:
                    return text, lang if lang != "auto" else (detected or "te"), f"gemini-{gemini_model}"
            except Exception:
                pass

        return text, detected, engine
    finally:
        for path in {p for p in (tmp_path, norm_path) if p}:
            try:
                os.unlink(path)
            except OSError:
                pass


def get_settings_whisper_model() -> str:
    from config import get_settings

    return get_settings()["whisper_model"]
