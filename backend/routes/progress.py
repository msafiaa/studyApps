from flask import Blueprint, jsonify
from db import db_session

progress_bp = Blueprint("progress", __name__, url_prefix="/api/progress")


@progress_bp.get("")
def get_progress():
    with db_session() as conn:
        totals = conn.execute(
            """
            SELECT
                COUNT(*) AS total_attempted,
                SUM(CASE WHEN is_correct = 1 THEN 1 ELSE 0 END) AS total_correct,
                SUM(CASE WHEN is_correct = 0 THEN 1 ELSE 0 END) AS total_incorrect
            FROM practice_attempts
            """
        ).fetchone()

        total_attempted = totals["total_attempted"] or 0
        total_correct = totals["total_correct"] or 0
        total_incorrect = totals["total_incorrect"] or 0
        overall_accuracy = round((total_correct / total_attempted) * 100.0, 1) if total_attempted > 0 else 0.0

        topic_rows = conn.execute(
            """
            SELECT
                topic,
                COUNT(*) AS attempted,
                SUM(CASE WHEN is_correct = 1 THEN 1 ELSE 0 END) AS correct
            FROM practice_attempts
            GROUP BY topic
            ORDER BY attempted DESC
            """
        ).fetchall()

        by_topic = []
        for r in topic_rows:
            att = r["attempted"] or 0
            cor = r["correct"] or 0
            by_topic.append(
                {
                    "topic": r["topic"] or "General",
                    "attempted": att,
                    "correct": cor,
                    "incorrect": att - cor,
                    "accuracy": round((cor / att) * 100.0, 1) if att > 0 else 0.0,
                }
            )

        weakest_topics = sorted(by_topic, key=lambda x: (x["accuracy"], -x["attempted"]))[:5]

        diff_rows = conn.execute(
            """
            SELECT
                difficulty,
                COUNT(*) AS attempted,
                SUM(CASE WHEN is_correct = 1 THEN 1 ELSE 0 END) AS correct
            FROM practice_attempts
            GROUP BY difficulty
            """
        ).fetchall()
        by_difficulty = []
        for r in diff_rows:
            att = r["attempted"] or 0
            cor = r["correct"] or 0
            by_difficulty.append(
                {
                    "difficulty": r["difficulty"] or "Medium",
                    "attempted": att,
                    "correct": cor,
                    "accuracy": round((cor / att) * 100.0, 1) if att > 0 else 0.0,
                }
            )

        fc_row = conn.execute(
            """
            SELECT
                COUNT(*) AS total,
                SUM(CASE WHEN status = 'know_it' THEN 1 ELSE 0 END) AS know_it,
                SUM(CASE WHEN status = 'need_practice' THEN 1 ELSE 0 END) AS need_practice,
                SUM(CASE WHEN status = 'unseen' THEN 1 ELSE 0 END) AS unseen
            FROM flashcards
            """
        ).fetchone()
        fc_total = fc_row["total"] or 0
        fc_know = fc_row["know_it"] or 0
        flashcards = {
            "total": fc_total,
            "know_it": fc_know,
            "need_practice": fc_row["need_practice"] or 0,
            "unseen": fc_row["unseen"] or 0,
            "completion_percent": round((fc_know / fc_total) * 100.0, 1) if fc_total > 0 else 0.0,
        }

        history_rows = conn.execute(
            """
            SELECT id, mode, title, difficulty, total_questions, correct_count, score_percent,
                   duration_seconds, status, created_at, completed_at
            FROM practice_sessions
            ORDER BY id DESC
            LIMIT 12
            """
        ).fetchall()

        notes_count = conn.execute("SELECT COUNT(*) AS cnt FROM notes").fetchone()["cnt"]
        mistakes_count = conn.execute("SELECT COUNT(*) AS cnt FROM mistakes WHERE resolved = 0").fetchone()["cnt"]

    return jsonify(
        {
            "summary": {
                "total_attempted": total_attempted,
                "total_correct": total_correct,
                "total_incorrect": total_incorrect,
                "overall_accuracy": overall_accuracy,
                "notes_count": notes_count,
                "unresolved_mistakes": mistakes_count,
            },
            "by_topic": by_topic,
            "by_difficulty": by_difficulty,
            "weakest_topics": weakest_topics,
            "flashcards": flashcards,
            "recent_history": [dict(r) for r in history_rows],
        }
    )
