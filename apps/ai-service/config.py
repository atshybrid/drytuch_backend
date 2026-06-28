import os
from functools import lru_cache

from dotenv import load_dotenv

load_dotenv(dotenv_path=os.path.join(os.path.dirname(__file__), "../../.env"))
load_dotenv()


@lru_cache
def get_settings():
    return {
        "gemini_api_key": os.getenv("GEMINI_API_KEY", ""),
        "gemini_model": os.getenv("GEMINI_MODEL", "gemini-2.0-flash"),
        "openai_api_key": os.getenv("OPENAI_API_KEY", ""),
        "whisper_model": os.getenv("WHISPER_MODEL", "small"),
        "paddle_lang": os.getenv("PADDLE_OCR_LANG", "en"),
        "ai_timeout_ms": int(os.getenv("AI_TIMEOUT_MS", "120000")),
    }
