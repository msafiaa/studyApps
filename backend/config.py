import os
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env")

IS_VERCEL = bool(os.getenv("VERCEL") or os.getenv("VERCEL_ENV"))
IS_RENDER = bool(os.getenv("RENDER") or os.getenv("RENDER_EXTERNAL_URL"))


def _default_storage_paths():
    if IS_VERCEL:
        return "/tmp/studybuddy.db", "/tmp/studybuddy_uploads"
    if IS_RENDER:
        disk_dir = os.getenv("RENDER_DISK_PATH", "").strip()
        if disk_dir and Path(disk_dir).exists():
            return str(Path(disk_dir) / "studybuddy.db"), str(Path(disk_dir) / "uploads")
    return "data/studybuddy.db", "uploads"


_DEFAULT_DB, _DEFAULT_UPLOAD = _default_storage_paths()


class Config:
    BASE_DIR = BASE_DIR
    IS_VERCEL = IS_VERCEL
    IS_RENDER = IS_RENDER
    SECRET_KEY = os.getenv("SECRET_KEY", "studybuddy-dev-secret")
    GROQ_API_KEY = os.getenv("GROQ_API_KEY", "").strip()
    GROQ_MODEL = os.getenv("GROQ_MODEL", "openai/gpt-oss-120b").strip()

    _db_rel = os.getenv("DATABASE_PATH", _DEFAULT_DB)
    DATABASE_PATH = str((BASE_DIR / _db_rel).resolve()) if not os.path.isabs(_db_rel) else _db_rel

    _upload_rel = os.getenv("UPLOAD_FOLDER", _DEFAULT_UPLOAD)
    UPLOAD_FOLDER = str((BASE_DIR / _upload_rel).resolve()) if not os.path.isabs(_upload_rel) else _upload_rel

    MAX_CONTENT_LENGTH = int(os.getenv("MAX_CONTENT_LENGTH_MB", "4" if IS_VERCEL else "25")) * 1024 * 1024
    ALLOWED_EXTENSIONS = {"pdf", "txt", "md", "docx"}

    SUPPORTED_GROQ_MODELS = [
        {"id": "openai/gpt-oss-120b", "label": "GPT-OSS 120B (Recommended)"},
        {"id": "openai/gpt-oss-20b", "label": "GPT-OSS 20B (Fastest)"},
        {"id": "meta-llama/llama-4-scout-17b-16e-instruct", "label": "Llama 4 Scout 17B"},
        {"id": "qwen/qwen3-32b", "label": "Qwen 3 32B"},
    ]
