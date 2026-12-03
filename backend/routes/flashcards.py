import random
from flask import Blueprint, jsonify, request
from db import db_session
from services.groq_service import GroqServiceError
from services.pdf_service import build_grounded_context
from services.study_service import get_active_groq_service, get_notes_with_pages, serialize_flashcard

flashcards_bp = Blueprint("flashcards", __name__, url_prefix="/api/flashcards")


@flashcards_bp.get("")
def list_flashcards():
    note_id = request.args.get("note_id", type=int)
    topic = request.args.get("topic", "").strip()
    status = request.args.get("status", "").strip()
    shuffle = request.args.get("shuffle", "false").lower() == "true"

    query = "SELECT * FROM flashcards WHERE 1=1"
    params = []
    if note_id:
        query += " AND note_id = ?"
        params.append(note_id)
    if topic and topic != "All":
        query += " AND topic = ?"
        params.append(topic)
    if status and status != "all":
        query += " AND status = ?"
        params.append(status)
    query += " ORDER BY id DESC"

    with db_session() as conn:
        rows = conn.execute(query, tuple(params)).fetchall()
        cards = [serialize_flashcard(r) for r in rows]
        if shuffle:
            random.shuffle(cards)

        summary_row = conn.execute(
            """
            SELECT
                COUNT(*) AS total,
                SUM(CASE WHEN status = 'know_it' THEN 1 ELSE 0 END) AS know_it,
                SUM(CASE WHEN status = 'need_practice' THEN 1 ELSE 0 END) AS need_practice,
                SUM(CASE WHEN status = 'unseen' THEN 1 ELSE 0 END) AS unseen
            FROM flashcards
            """
        ).fetchone()

    total = summary_row["total"] or 0
    know_it = summary_row["know_it"] or 0
    return jsonify(
        {
            "flashcards": cards,
            "stats": {
                "total": total,
                "know_it": know_it,
                "need_practice": summary_row["need_practice"] or 0,
                "unseen": summary_row["unseen"] or 0,
                "completion_percent": round((know_it / total) * 100.0, 1) if total > 0 else 0.0,
            },
        }
    )


@flashcards_bp.post("/generate")
def generate_flashcards():
    payload = request.get_json(silent=True) or {}
    note_ids = payload.get("note_ids") or []
    count = min(30, max(3, int(payload.get("count", 12))))

    with db_session() as conn:
        notes = get_notes_with_pages(conn, note_ids)
        if not notes:
            return jsonify({"error": "Please upload and select at least one lecture note first."}), 400
        context = build_grounded_context(notes, max_chars=20000)
        groq = get_active_groq_service(conn)
        try:
            generated = groq.generate_flashcards(context=context, count=count)
        except GroqServiceError as exc:
            return jsonify({"error": str(exc)}), exc.status_code

        fallback_id = notes[0]["id"]
        valid_ids = {n["id"] for n in notes}
        created = []
        for card in generated:
            target_note_id = card.get("note_id") if card.get("note_id") in valid_ids else fallback_id
            cur = conn.execute(
                """
                INSERT INTO flashcards (note_id, topic, source_page, front, definition, explanation, example, status)
                VALUES (?, ?, ?, ?, ?, ?, ?, 'unseen')
                """,
                (
                    target_note_id,
                    card["topic"],
                    card["source_page"],
                    card["front"],
                    card["definition"],
                    card["explanation"],
                    card["example"],
                ),
            )
            row = conn.execute("SELECT * FROM flashcards WHERE id = ?", (cur.lastrowid,)).fetchone()
            created.append(serialize_flashcard(row))

    return jsonify({"flashcards": created}), 201


@flashcards_bp.patch("/<int:card_id>/status")
def update_flashcard_status(card_id: int):
    payload = request.get_json(silent=True) or {}
    status = str(payload.get("status", "")).strip()
    if status not in {"know_it", "need_practice", "unseen"}:
        return jsonify({"error": "Invalid status. Expected 'know_it' or 'need_practice'."}), 400

    with db_session() as conn:
        row = conn.execute("SELECT * FROM flashcards WHERE id = ?", (card_id,)).fetchone()
        if not row:
            return jsonify({"error": "Flashcard not found."}), 404
        conn.execute(
            """
            UPDATE flashcards
            SET status = ?, review_count = review_count + 1, last_reviewed_at = datetime('now')
            WHERE id = ?
            """,
            (status, card_id),
        )
        updated = conn.execute("SELECT * FROM flashcards WHERE id = ?", (card_id,)).fetchone()
    return jsonify({"flashcard": serialize_flashcard(updated)})


@flashcards_bp.delete("/<int:card_id>")
def delete_flashcard(card_id: int):
    with db_session() as conn:
        cur = conn.execute("DELETE FROM flashcards WHERE id = ?", (card_id,))
        if cur.rowcount == 0:
            return jsonify({"error": "Flashcard not found."}), 404
    return jsonify({"deleted": True, "id": card_id})
