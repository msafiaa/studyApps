from flask import Blueprint, jsonify, request
from config import Config
from db import db_session
from services.groq_service import GroqService, GroqServiceError
from services.study_service import get_active_groq_service

settings_bp = Blueprint("settings", __name__, url_prefix="/api/settings")


@settings_bp.get("")
def get_settings():
    with db_session() as conn:
        rows = conn.execute("SELECT key, value FROM app_settings").fetchall()
        settings = {r["key"]: r["value"] for r in rows}
        groq = GroqService()

    return jsonify(
        {
            "settings": {
                "groq_model": settings.get("groq_model", Config.GROQ_MODEL),
                "default_tolerance": float(settings.get("default_tolerance", "0.05")),
                "default_question_count": int(settings.get("default_question_count", "10")),
                "default_exam_minutes": int(settings.get("default_exam_minutes", "20")),
            },
            "groq_configured": groq.is_configured(),
            "is_vercel": Config.IS_VERCEL,
            "is_render": Config.IS_RENDER,
            "max_upload_mb": Config.MAX_CONTENT_LENGTH // (1024 * 1024),
            "supported_models": Config.SUPPORTED_GROQ_MODELS,
        }
    )


@settings_bp.put("")
def update_settings():
    payload = request.get_json(silent=True) or {}
    allowed_updates = {}

    if "groq_model" in payload:
        model = str(payload["groq_model"]).strip()
        if model:
            allowed_updates["groq_model"] = model

    if "default_tolerance" in payload:
        try:
            tol = float(payload["default_tolerance"])
            if 0.0 <= tol <= 1.0:
                allowed_updates["default_tolerance"] = str(tol)
        except (TypeError, ValueError):
            return jsonify({"error": "Tolerance must be a number between 0 and 1."}), 400

    if "default_question_count" in payload:
        try:
            cnt = int(payload["default_question_count"])
            if cnt in {10, 20, 30, 50, 100}:
                allowed_updates["default_question_count"] = str(cnt)
        except (TypeError, ValueError):
            return jsonify({"error": "Default question count must be 10, 20, 30, 50, or 100."}), 400

    if "default_exam_minutes" in payload:
        try:
            mins = int(payload["default_exam_minutes"])
            if 5 <= mins <= 180:
                allowed_updates["default_exam_minutes"] = str(mins)
        except (TypeError, ValueError):
            return jsonify({"error": "Exam duration must be between 5 and 180 minutes."}), 400

    with db_session() as conn:
        for k, v in allowed_updates.items():
            conn.execute(
                "INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
                (k, v),
            )

    return get_settings()


@settings_bp.post("/test-groq")
def test_groq_connection():
    with db_session() as conn:
        groq = get_active_groq_service(conn)
        try:
            res = groq.test_connection()
            return jsonify(res)
        except GroqServiceError as exc:
            return jsonify({"connected": False, "error": str(exc)}), exc.status_code


@settings_bp.get("/models")
def fetch_live_models():
    with db_session() as conn:
        groq = get_active_groq_service(conn)
        try:
            models = groq.list_models()
            return jsonify({"models": models, "source": "live"})
        except GroqServiceError as exc:
            return jsonify({"models": Config.SUPPORTED_GROQ_MODELS, "source": "fallback", "warning": str(exc)}), exc.status_code


@settings_bp.post("/reset-progress")
def reset_progress():
    with db_session() as conn:
        conn.execute("DELETE FROM practice_attempts")
        conn.execute("DELETE FROM practice_sessions")
        conn.execute("DELETE FROM mistakes")
        conn.execute("UPDATE flashcards SET status = 'unseen', review_count = 0, last_reviewed_at = NULL")
    return jsonify({"reset": True, "message": "Practice history, mistakes, and flashcard progress have been reset."})
