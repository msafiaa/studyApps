import os
from pathlib import Path
from flask import Flask, jsonify, send_from_directory
from flask_cors import CORS

from config import Config
from db import init_db
from routes.exam import exam_bp
from routes.flashcards import flashcards_bp
from routes.mistakes import mistakes_bp
from routes.notes import notes_bp
from routes.practice import practice_bp
from routes.progress import progress_bp
from routes.settings import settings_bp

FRONTEND_DIST = Path(__file__).resolve().parent.parent / "frontend" / "dist"


def create_app() -> Flask:
    app = Flask(__name__, static_folder=str(FRONTEND_DIST), static_url_path="")
    app.config.from_object(Config)
    CORS(app, resources={r"/api/*": {"origins": "*"}})

    init_db()

    app.register_blueprint(notes_bp)
    app.register_blueprint(practice_bp)
    app.register_blueprint(flashcards_bp)
    app.register_blueprint(mistakes_bp)
    app.register_blueprint(exam_bp)
    app.register_blueprint(progress_bp)
    app.register_blueprint(settings_bp)

    @app.get("/api/health")
    def health():
        return jsonify({"status": "ok", "app": "StudyBuddy AI"})

    @app.get("/")
    @app.get("/<path:path>")
    def serve_frontend(path: str = ""):
        if path.startswith("api/"):
            return jsonify({"error": "API endpoint not found."}), 404
        if FRONTEND_DIST.exists():
            candidate = FRONTEND_DIST / path
            if path and candidate.is_file():
                return send_from_directory(str(FRONTEND_DIST), path)
            index_file = FRONTEND_DIST / "index.html"
            if index_file.is_file():
                return send_from_directory(str(FRONTEND_DIST), "index.html")
        return jsonify(
            {
                "app": "StudyBuddy AI Backend",
                "status": "running",
                "frontend_url": "http://localhost:5173",
                "message": "Run `npm --prefix frontend run dev` and open http://localhost:5173, or run `npm --prefix frontend run build` to serve from port 5000.",
            }
        )

    @app.errorhandler(413)
    def file_too_large(_err):
        max_mb = Config.MAX_CONTENT_LENGTH // (1024 * 1024)
        return (
            jsonify(
                {
                    "error": f"File is too large. Maximum allowed upload size is {max_mb} MB. For larger notes, try pasting the text directly."
                }
            ),
            413,
        )

    return app


application = create_app()
app = application


if __name__ == "__main__":
    port = int(os.getenv("PORT", os.getenv("FLASK_PORT", "5000")))
    host = "0.0.0.0" if os.getenv("PORT") else "127.0.0.1"
    application.run(host=host, port=port, debug=not Config.IS_RENDER, use_reloader=False)
