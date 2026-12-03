import json
import re
from typing import Any, Dict, List, Optional, Tuple
from db import get_connection
from services.groq_service import GroqService


def parse_json_field(raw: Any, default: Any):
    if raw is None or raw == "":
        return default
    if isinstance(raw, (dict, list)):
        return raw
    try:
        return json.loads(raw)
    except (json.JSONDecodeError, TypeError):
        return default


def get_setting(conn, key: str, default: str = "") -> str:
    row = conn.execute("SELECT value FROM app_settings WHERE key = ?", (key,)).fetchone()
    return row["value"] if row else default


def get_active_groq_service(conn) -> GroqService:
    model = get_setting(conn, "groq_model") or None
    return GroqService(default_model=model)


def serialize_note(row, pages: Optional[List[Dict]] = None) -> Dict[str, Any]:
    data = {
        "id": row["id"],
        "title": row["title"],
        "filename": row["filename"],
        "file_type": row["file_type"],
        "subject": row["subject"] or "General",
        "chapter": row["chapter"] or "",
        "topic": row["topic"] or "General",
        "page_count": row["page_count"] or 1,
        "summary": row["summary"] or "",
        "key_concepts": parse_json_field(row["key_concepts_json"], []),
        "has_formulas": bool(row["has_formulas"]),
        "formulas": parse_json_field(row["formulas_json"], []),
        "extracted_text": row["extracted_text"] or "",
        "created_at": row["created_at"],
    }
    if pages is not None:
        data["pages"] = pages
    return data


def serialize_question(row, hide_answers: bool = False) -> Dict[str, Any]:
    data = {
        "id": row["id"],
        "note_id": row["note_id"],
        "question_type": row["question_type"],
        "question_subtype": row["question_subtype"] or "",
        "difficulty": row["difficulty"] or "Medium",
        "topic": row["topic"] or "General",
        "source_page": row["source_page"] or 1,
        "question": row["question_text"],
        "options": parse_json_field(row["options_json"], {}),
        "keywords": parse_json_field(row["keywords_json"], []),
        "formula": row["formula"] or "",
        "tolerance": row["tolerance"] if row["tolerance"] is not None else 0.05,
        "created_at": row["created_at"],
    }
    if not hide_answers:
        data.update(
            {
                "correct_answer": row["correct_answer"],
                "explanations": parse_json_field(row["explanations_json"], {}),
                "simple_explanation": row["simple_explanation"] or "",
                "model_answer": row["model_answer"] or "",
                "steps": parse_json_field(row["steps_json"], []),
                "common_mistakes": parse_json_field(row["common_mistakes_json"], []),
            }
        )
    return data


def serialize_flashcard(row) -> Dict[str, Any]:
    return {
        "id": row["id"],
        "note_id": row["note_id"],
        "topic": row["topic"] or "General",
        "source_page": row["source_page"] or 1,
        "front": row["front"],
        "definition": row["definition"],
        "explanation": row["explanation"] or "",
        "example": row["example"] or "",
        "status": row["status"] or "unseen",
        "review_count": row["review_count"] or 0,
        "last_reviewed_at": row["last_reviewed_at"],
        "created_at": row["created_at"],
    }


def get_notes_with_pages(conn, note_ids: List[int]) -> List[Dict[str, Any]]:
    if not note_ids:
        rows = conn.execute("SELECT * FROM notes ORDER BY created_at DESC").fetchall()
    else:
        placeholders = ",".join("?" for _ in note_ids)
        rows = conn.execute(
            f"SELECT * FROM notes WHERE id IN ({placeholders}) ORDER BY id ASC",
            tuple(note_ids),
        ).fetchall()

    results = []
    for row in rows:
        page_rows = conn.execute(
            "SELECT page_number, content FROM note_pages WHERE note_id = ? ORDER BY page_number ASC",
            (row["id"],),
        ).fetchall()
        pages = [{"page_number": p["page_number"], "content": p["content"]} for p in page_rows]
        if not pages and row["extracted_text"]:
            pages = [{"page_number": 1, "content": row["extracted_text"]}]
        results.append(serialize_note(row, pages=pages))
    return results


def get_note_page_context(conn, note_id: Optional[int], page_number: int) -> str:
    if not note_id:
        return ""
    rows = conn.execute(
        """
        SELECT page_number, content FROM note_pages
        WHERE note_id = ? AND page_number BETWEEN ? AND ?
        ORDER BY page_number ASC
        """,
        (note_id, max(1, page_number - 1), page_number + 1),
    ).fetchall()
    if rows:
        return "\n\n".join(f"[Page {r['page_number']}]\n{r['content']}" for r in rows)
    note = conn.execute("SELECT extracted_text FROM notes WHERE id = ?", (note_id,)).fetchone()
    return (note["extracted_text"] or "")[:3500] if note else ""


def save_generated_questions(conn, questions: List[Dict[str, Any]], fallback_note_id: int) -> List[Dict[str, Any]]:
    saved = []
    for q in questions:
        note_id = q.get("note_id") or fallback_note_id
        # Verify note_id exists; otherwise use fallback
        exists = conn.execute("SELECT id FROM notes WHERE id = ?", (note_id,)).fetchone()
        if not exists:
            note_id = fallback_note_id

        cur = conn.execute(
            """
            INSERT INTO questions (
                note_id, question_type, question_subtype, difficulty, topic, source_page,
                question_text, options_json, correct_answer, explanations_json,
                simple_explanation, keywords_json, model_answer, formula, tolerance,
                steps_json, common_mistakes_json
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                note_id,
                q["question_type"],
                q.get("question_subtype", ""),
                q.get("difficulty", "Medium"),
                q.get("topic", "General"),
                int(q.get("source_page", 1) or 1),
                q["question"],
                json.dumps(q.get("options", {})),
                str(q.get("correct_answer", "")),
                json.dumps(q.get("explanations", {})),
                q.get("simple_explanation", ""),
                json.dumps(q.get("keywords", [])),
                q.get("model_answer", ""),
                q.get("formula", ""),
                float(q.get("tolerance", 0.05) or 0.05),
                json.dumps(q.get("steps", [])),
                json.dumps(q.get("common_mistakes", [])),
            ),
        )
        row = conn.execute("SELECT * FROM questions WHERE id = ?", (cur.lastrowid,)).fetchone()
        saved.append(serialize_question(row))
    return saved


def create_practice_session(
    conn,
    mode: str,
    title: str,
    difficulty: str,
    total_questions: int,
    time_limit_seconds: int = 0,
    config: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    cur = conn.execute(
        """
        INSERT INTO practice_sessions (
            mode, title, difficulty, total_questions, time_limit_seconds, status, config_json
        ) VALUES (?, ?, ?, ?, ?, 'in_progress', ?)
        """,
        (mode, title, difficulty, total_questions, time_limit_seconds, json.dumps(config or {})),
    )
    row = conn.execute("SELECT * FROM practice_sessions WHERE id = ?", (cur.lastrowid,)).fetchone()
    return dict(row)


def record_attempt_and_mistake(
    conn,
    session_id: Optional[int],
    question_row,
    user_answer: str,
    is_correct: bool,
    score_awarded: float,
    max_score: float,
    ai_feedback: Optional[Dict[str, Any]] = None,
    explanation_summary: str = "",
    from_mistake_practice: bool = False,
):
    conn.execute(
        """
        INSERT INTO practice_attempts (
            session_id, question_id, note_id, topic, difficulty, question_type,
            user_answer, is_correct, score_awarded, max_score, ai_feedback_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            session_id,
            question_row["id"],
            question_row["note_id"],
            question_row["topic"] or "General",
            question_row["difficulty"] or "Medium",
            question_row["question_type"],
            user_answer,
            1 if is_correct else 0,
            float(score_awarded),
            float(max_score),
            json.dumps(ai_feedback or {}),
        ),
    )

    if not is_correct:
        correct_disp = question_row["correct_answer"]
        if question_row["question_type"] == "mcq":
            opts = parse_json_field(question_row["options_json"], {})
            if correct_disp in opts:
                correct_disp = f"{correct_disp}. {opts[correct_disp]}"
        elif question_row["question_type"] == "short_answer" and question_row["model_answer"]:
            correct_disp = question_row["model_answer"]

        existing = conn.execute(
            "SELECT id FROM mistakes WHERE question_id = ?", (question_row["id"],)
        ).fetchone()
        if existing:
            conn.execute(
                """
                UPDATE mistakes
                SET user_answer = ?, explanation = ?, incorrect_count = incorrect_count + 1,
                    resolved = 0, last_attempted_at = datetime('now')
                WHERE question_id = ?
                """,
                (user_answer, explanation_summary, question_row["id"]),
            )
        else:
            conn.execute(
                """
                INSERT INTO mistakes (
                    question_id, note_id, topic, source_page, question_type,
                    question_text, user_answer, correct_answer, explanation,
                    incorrect_count, resolved
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0)
                """,
                (
                    question_row["id"],
                    question_row["note_id"],
                    question_row["topic"] or "General",
                    question_row["source_page"] or 1,
                    question_row["question_type"],
                    question_row["question_text"],
                    user_answer,
                    correct_disp,
                    explanation_summary,
                ),
            )
    elif from_mistake_practice:
        conn.execute(
            """
            UPDATE mistakes
            SET resolved = 1, last_attempted_at = datetime('now')
            WHERE question_id = ?
            """,
            (question_row["id"],),
        )


def finalize_session(conn, session_id: int, duration_seconds: int = 0) -> Optional[Dict[str, Any]]:
    stats = conn.execute(
        """
        SELECT COUNT(*) AS attempted, SUM(CASE WHEN is_correct = 1 THEN 1 ELSE 0 END) AS correct
        FROM practice_attempts WHERE session_id = ?
        """,
        (session_id,),
    ).fetchone()
    attempted = stats["attempted"] or 0
    correct = stats["correct"] or 0
    score_percent = round((correct / attempted) * 100.0, 1) if attempted > 0 else 0.0

    conn.execute(
        """
        UPDATE practice_sessions
        SET total_questions = CASE WHEN ? > 0 THEN ? ELSE total_questions END,
            correct_count = ?,
            score_percent = ?,
            duration_seconds = CASE WHEN ? > 0 THEN ? ELSE duration_seconds END,
            status = 'completed',
            completed_at = datetime('now')
        WHERE id = ?
        """,
        (attempted, attempted, correct, score_percent, duration_seconds, duration_seconds, session_id),
    )
    row = conn.execute("SELECT * FROM practice_sessions WHERE id = ?", (session_id,)).fetchone()
    return dict(row) if row else None


def parse_numeric_answer(raw_value: str) -> Optional[float]:
    if raw_value is None:
        return None
    cleaned = str(raw_value).strip().replace(",", "")
    match = re.search(r"[-+]?\d*\.?\d+(?:[eE][-+]?\d+)?", cleaned)
    if not match:
        return None
    try:
        return float(match.group(0))
    except ValueError:
        return None


def check_numeric_with_tolerance(user_value: float, correct_value: float, tolerance: float) -> Tuple[bool, float]:
    """
    Checks numerical closeness allowing either relative tolerance (e.g. 0.05 = 5%)
    or small absolute tolerance when the true answer is close to zero.
    Returns (is_correct, allowed_margin).
    """
    tol = max(0.0, float(tolerance))
    allowed_margin = max(tol, abs(correct_value) * tol)
    is_correct = abs(user_value - correct_value) <= allowed_margin + 1e-9
    return is_correct, round(allowed_margin, 6)
