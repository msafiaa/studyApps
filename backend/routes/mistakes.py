from flask import Blueprint, jsonify, request
from db import db_session
from services.study_service import create_practice_session, serialize_question

mistakes_bp = Blueprint("mistakes", __name__, url_prefix="/api/mistakes")


@mistakes_bp.get("")
def list_mistakes():
    topic = request.args.get("topic", "").strip()
    include_resolved = request.args.get("include_resolved", "false").lower() == "true"

    query = "SELECT * FROM mistakes WHERE 1=1"
    params = []
    if not include_resolved:
        query += " AND resolved = 0"
    if topic and topic != "All":
        query += " AND topic = ?"
        params.append(topic)
    query += " ORDER BY resolved ASC, incorrect_count DESC, last_attempted_at DESC"

    with db_session() as conn:
        rows = conn.execute(query, tuple(params)).fetchall()
        mistakes = [dict(r) for r in rows]

        weak_topics = conn.execute(
            """
            SELECT topic, COUNT(*) AS mistake_items, SUM(incorrect_count) AS total_errors
            FROM mistakes
            WHERE resolved = 0
            GROUP BY topic
            ORDER BY total_errors DESC, mistake_items DESC
            """
        ).fetchall()

    return jsonify(
        {
            "mistakes": mistakes,
            "weak_topics": [dict(t) for t in weak_topics],
        }
    )


@mistakes_bp.post("/practice")
def start_mistake_practice():
    payload = request.get_json(silent=True) or {}
    topic = str(payload.get("topic", "")).strip()
    limit = min(50, max(1, int(payload.get("limit", 20))))

    with db_session() as conn:
        # Prioritize unresolved mistakes and topics with the highest error counts
        query = """
            SELECT m.question_id, m.incorrect_count, q.*
            FROM mistakes m
            JOIN questions q ON q.id = m.question_id
            WHERE m.resolved = 0
        """
        params = []
        if topic and topic != "All":
            query += " AND m.topic = ?"
            params.append(topic)
        query += " ORDER BY m.incorrect_count DESC, m.last_attempted_at ASC LIMIT ?"
        params.append(limit)

        rows = conn.execute(query, tuple(params)).fetchall()
        if not rows:
            return jsonify({"error": "No unresolved mistakes found to practice!"}), 404

        questions = [serialize_question(r, hide_answers=True) for r in rows]
        session = create_practice_session(
            conn,
            mode="mistake_practice",
            title=f"Mistake Bank Review{f' ({topic})' if topic and topic != 'All' else ''}",
            difficulty="Targeted",
            total_questions=len(questions),
            config={"topic": topic or "All"},
        )

    return jsonify({"session": session, "questions": questions})


@mistakes_bp.patch("/<int:mistake_id>/resolve")
def toggle_resolve_mistake(mistake_id: int):
    payload = request.get_json(silent=True) or {}
    resolved = 1 if payload.get("resolved", True) else 0
    with db_session() as conn:
        cur = conn.execute("UPDATE mistakes SET resolved = ? WHERE id = ?", (resolved, mistake_id))
        if cur.rowcount == 0:
            return jsonify({"error": "Mistake entry not found."}), 404
        row = conn.execute("SELECT * FROM mistakes WHERE id = ?", (mistake_id,)).fetchone()
    return jsonify({"mistake": dict(row)})


@mistakes_bp.delete("/<int:mistake_id>")
def delete_mistake(mistake_id: int):
    with db_session() as conn:
        cur = conn.execute("DELETE FROM mistakes WHERE id = ?", (mistake_id,))
        if cur.rowcount == 0:
            return jsonify({"error": "Mistake entry not found."}), 404
    return jsonify({"deleted": True, "id": mistake_id})
