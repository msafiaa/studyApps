import json
import os
import uuid
from pathlib import Path
from flask import Blueprint, jsonify, request
from werkzeug.utils import secure_filename

from config import Config
from db import db_session
from services.groq_service import GroqServiceError
from services.pdf_service import (
    build_grounded_context,
    detect_formula_hints,
    extract_document_pages,
    paginate_text,
)
from services.study_service import get_active_groq_service, get_notes_with_pages, serialize_note

notes_bp = Blueprint("notes", __name__, url_prefix="/api/notes")


def allowed_file(filename: str) -> bool:
    return "." in filename and filename.rsplit(".", 1)[1].lower() in Config.ALLOWED_EXTENSIONS


@notes_bp.get("")
def list_notes():
    subject = request.args.get("subject", "").strip()
    topic = request.args.get("topic", "").strip()
    search = request.args.get("search", "").strip()

    query = "SELECT * FROM notes WHERE 1=1"
    params = []
    if subject and subject != "All":
        query += " AND subject = ?"
        params.append(subject)
    if topic and topic != "All":
        query += " AND topic = ?"
        params.append(topic)
    if search:
        query += " AND (title LIKE ? OR topic LIKE ? OR subject LIKE ? OR summary LIKE ?)"
        like = f"%{search}%"
        params.extend([like, like, like, like])
    query += " ORDER BY created_at DESC, id DESC"

    with db_session() as conn:
        rows = conn.execute(query, tuple(params)).fetchall()
        subjects = [
            r["subject"]
            for r in conn.execute("SELECT DISTINCT subject FROM notes WHERE subject != '' ORDER BY subject").fetchall()
        ]
        topics = [
            r["topic"]
            for r in conn.execute("SELECT DISTINCT topic FROM notes WHERE topic != '' ORDER BY topic").fetchall()
        ]
        notes = [serialize_note(r) for r in rows]

    return jsonify({"notes": notes, "subjects": subjects, "topics": topics})


def _save_extracted_note(
    title: str,
    original_name: str,
    stored_name: str,
    ext: str,
    subject: str,
    chapter: str,
    topic: str,
    pages,
    full_text: str,
):
    has_formula_hint = detect_formula_hints(full_text)
    summary = ""
    key_concepts = []
    formulas = []
    has_formulas = has_formula_hint
    ai_warning = None

    with db_session() as conn:
        groq = get_active_groq_service(conn)
        if groq.is_configured():
            try:
                sample_note = {
                    "id": 0,
                    "title": title,
                    "subject": subject,
                    "topic": topic,
                    "pages": pages,
                }
                context = build_grounded_context([sample_note], max_chars=14000)
                ai_info = groq.summarize_note(title, context)
                summary = ai_info.get("summary", "")
                key_concepts = ai_info.get("key_concepts", [])
                has_formulas = ai_info.get("has_formulas", has_formula_hint)
                formulas = ai_info.get("formulas", [])
                if topic == "General" and ai_info.get("suggested_topic"):
                    topic = ai_info["suggested_topic"]
            except GroqServiceError as exc:
                ai_warning = str(exc)

        if not summary:
            first_excerpt = pages[0]["content"][:380].strip().replace("\n", " ")
            summary = f"Extracted {len(pages)} page(s) from {original_name}. Preview: {first_excerpt}..."

        cur = conn.execute(
            """
            INSERT INTO notes (
                title, filename, stored_filename, file_type, subject, chapter, topic,
                page_count, summary, key_concepts_json, has_formulas, formulas_json, extracted_text
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                title,
                original_name,
                stored_name,
                ext,
                subject,
                chapter,
                topic,
                len(pages),
                summary,
                json.dumps(key_concepts),
                1 if has_formulas else 0,
                json.dumps(formulas),
                full_text,
            ),
        )
        note_id = cur.lastrowid
        for page in pages:
            conn.execute(
                "INSERT INTO note_pages (note_id, page_number, content) VALUES (?, ?, ?)",
                (note_id, page["page_number"], page["content"]),
            )
        row = conn.execute("SELECT * FROM notes WHERE id = ?", (note_id,)).fetchone()
        note_data = serialize_note(row, pages=pages)

    response = {"note": note_data}
    if ai_warning:
        response["warning"] = ai_warning
    return response


@notes_bp.post("/upload")
def upload_note():
    if "file" not in request.files:
        return jsonify({"error": "No file was provided in the upload request."}), 400

    file = request.files["file"]
    if not file or not file.filename:
        return jsonify({"error": "Please select a file to upload."}), 400

    if not allowed_file(file.filename):
        return (
            jsonify(
                {
                    "error": "Unsupported file format. Please upload PDF, TXT, MD, or DOCX lecture notes."
                }
            ),
            400,
        )

    original_name = secure_filename(file.filename)
    ext = original_name.rsplit(".", 1)[1].lower()
    stored_name = f"{uuid.uuid4().hex}_{original_name}"
    upload_dir = Path(Config.UPLOAD_FOLDER)
    upload_dir.mkdir(parents=True, exist_ok=True)
    saved_path = upload_dir / stored_name
    file.save(str(saved_path))

    try:
        pages, full_text = extract_document_pages(str(saved_path), ext)
    except Exception as exc:
        if saved_path.exists():
            saved_path.unlink()
        return jsonify({"error": f"Failed to extract text from document: {exc}"}), 400

    if not full_text.strip():
        if saved_path.exists():
            saved_path.unlink()
        return (
            jsonify(
                {
                    "error": "No readable text could be extracted from this file. If it is a scanned PDF, please upload a text-based PDF or TXT/MD document."
                }
            ),
            400,
        )

    title = request.form.get("title", "").strip() or Path(original_name).stem.replace("_", " ").replace("-", " ").title()
    subject = request.form.get("subject", "").strip() or "General"
    chapter = request.form.get("chapter", "").strip()
    topic = request.form.get("topic", "").strip() or "General"

    response = _save_extracted_note(
        title, original_name, stored_name, ext, subject, chapter, topic, pages, full_text
    )
    return jsonify(response), 201


@notes_bp.post("/paste")
def paste_note():
    payload = request.get_json(silent=True) or {}
    content = str(payload.get("content", "")).strip()
    if len(content) < 20:
        return jsonify({"error": "Please paste at least 20 characters of lecture notes."}), 400

    title = str(payload.get("title", "")).strip() or "Pasted Lecture Notes"
    subject = str(payload.get("subject", "")).strip() or "General"
    chapter = str(payload.get("chapter", "")).strip()
    topic = str(payload.get("topic", "")).strip() or "General"

    pages, full_text = paginate_text(content)
    response = _save_extracted_note(
        title, f"{secure_filename(title) or 'pasted_notes'}.txt", "", "txt", subject, chapter, topic, pages, full_text
    )
    return jsonify(response), 201


@notes_bp.get("/<int:note_id>")
def get_note(note_id: int):
    with db_session() as conn:
        notes = get_notes_with_pages(conn, [note_id])
        if not notes:
            return jsonify({"error": "Lecture note not found."}), 404
        return jsonify({"note": notes[0]})


@notes_bp.patch("/<int:note_id>")
def update_note(note_id: int):
    payload = request.get_json(silent=True) or {}
    with db_session() as conn:
        row = conn.execute("SELECT * FROM notes WHERE id = ?", (note_id,)).fetchone()
        if not row:
            return jsonify({"error": "Lecture note not found."}), 404

        title = str(payload.get("title", row["title"])).strip() or row["title"]
        subject = str(payload.get("subject", row["subject"])).strip() or "General"
        chapter = str(payload.get("chapter", row["chapter"])).strip()
        topic = str(payload.get("topic", row["topic"])).strip() or "General"

        conn.execute(
            "UPDATE notes SET title = ?, subject = ?, chapter = ?, topic = ? WHERE id = ?",
            (title, subject, chapter, topic, note_id),
        )
        updated = get_notes_with_pages(conn, [note_id])[0]
    return jsonify({"note": updated})


@notes_bp.post("/<int:note_id>/summarize")
def summarize_note(note_id: int):
    with db_session() as conn:
        notes = get_notes_with_pages(conn, [note_id])
        if not notes:
            return jsonify({"error": "Lecture note not found."}), 404
        note = notes[0]
        groq = get_active_groq_service(conn)
        context = build_grounded_context([note], max_chars=16000)
        try:
            ai_info = groq.summarize_note(note["title"], context)
        except GroqServiceError as exc:
            return jsonify({"error": str(exc)}), exc.status_code

        new_topic = note["topic"]
        if new_topic == "General" and ai_info.get("suggested_topic"):
            new_topic = ai_info["suggested_topic"]

        conn.execute(
            """
            UPDATE notes
            SET summary = ?, key_concepts_json = ?, has_formulas = ?, formulas_json = ?, topic = ?
            WHERE id = ?
            """,
            (
                ai_info.get("summary") or note["summary"],
                json.dumps(ai_info.get("key_concepts", [])),
                1 if ai_info.get("has_formulas") else 0,
                json.dumps(ai_info.get("formulas", [])),
                new_topic,
                note_id,
            ),
        )
        updated = get_notes_with_pages(conn, [note_id])[0]
    return jsonify({"note": updated})


@notes_bp.delete("/<int:note_id>")
def delete_note(note_id: int):
    with db_session() as conn:
        row = conn.execute("SELECT stored_filename FROM notes WHERE id = ?", (note_id,)).fetchone()
        if not row:
            return jsonify({"error": "Lecture note not found."}), 404
        stored_name = row["stored_filename"] or ""
        stored_path = Path(Config.UPLOAD_FOLDER) / stored_name if stored_name else None
        conn.execute("DELETE FROM notes WHERE id = ?", (note_id,))

    if stored_path and stored_path.is_file():
        try:
            os.remove(stored_path)
        except OSError:
            pass
    return jsonify({"deleted": True, "id": note_id})
