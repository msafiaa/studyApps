import random
from flask import Blueprint, jsonify, request
from db import db_session
from services.groq_service import GroqServiceError
from services.pdf_service import build_grounded_context
from services.study_service import (
    create_practice_session,
    finalize_session,
    get_active_groq_service,
    get_note_page_context,
    get_notes_with_pages,
    parse_json_field,
    record_attempt_and_mistake,
    save_generated_questions,
)

exam_bp = Blueprint("exam", __name__, url_prefix="/api/exam")


@exam_bp.post("/start")
def start_exam():
    payload = request.get_json(silent=True) or {}
    note_ids = payload.get("note_ids") or []
    count = min(100, max(3, int(payload.get("count", 15))))
    difficulty = str(payload.get("difficulty", "Exam Mode")).strip() or "Exam Mode"
    time_limit_minutes = min(180, max(5, int(payload.get("time_limit_minutes", 20))))
    include_mcq = bool(payload.get("include_mcq", True))
    include_short = bool(payload.get("include_short_answer", True))

    if not include_mcq and not include_short:
        include_mcq = True

    with db_session() as conn:
        notes = get_notes_with_pages(conn, note_ids)
        if not notes:
            return jsonify({"error": "Please upload and select at least one lecture note first."}), 400

        context = build_grounded_context(notes, max_chars=22000)
        groq = get_active_groq_service(conn)

        if include_mcq and include_short:
            short_count = max(1, min(6, count // 4))
            mcq_count = count - short_count
        elif include_short:
            short_count = count
            mcq_count = 0
        else:
            mcq_count = count
            short_count = 0

        generated = []
        try:
            if mcq_count > 0:
                mcqs = groq.generate_mcqs(context=context, count=mcq_count, difficulty=difficulty)
                for m in mcqs:
                    m["question_type"] = "mcq"
                generated.extend(mcqs)
            if short_count > 0:
                shorts = groq.generate_short_answers(context=context, count=short_count, difficulty=difficulty)
                for s in shorts:
                    s["question_type"] = "short_answer"
                    s["correct_answer"] = s["model_answer"]
                generated.extend(shorts)
        except GroqServiceError as exc:
            return jsonify({"error": str(exc)}), exc.status_code

        random.shuffle(generated)
        saved = save_generated_questions(conn, generated, fallback_note_id=notes[0]["id"])
        session = create_practice_session(
            conn,
            mode="exam",
            title=f"Simulated Exam ({difficulty})",
            difficulty=difficulty,
            total_questions=len(saved),
            time_limit_seconds=time_limit_minutes * 60,
            config={
                "note_ids": [n["id"] for n in notes],
                "time_limit_minutes": time_limit_minutes,
            },
        )
        # Strictly hide answers and explanations until submission
        exam_questions = [
            {
                "id": q["id"],
                "note_id": q["note_id"],
                "question_type": q["question_type"],
                "question_subtype": q["question_subtype"],
                "difficulty": q["difficulty"],
                "topic": q["topic"],
                "source_page": q["source_page"],
                "question": q["question"],
                "options": q["options"],
            }
            for q in saved
        ]

    return jsonify({"session": session, "questions": exam_questions}), 201


@exam_bp.post("/<int:session_id>/submit")
def submit_exam(session_id: int):
    payload = request.get_json(silent=True) or {}
    answers = payload.get("answers", [])
    duration_seconds = int(payload.get("duration_seconds", 0) or 0)

    with db_session() as conn:
        sess = conn.execute("SELECT * FROM practice_sessions WHERE id = ?", (session_id,)).fetchone()
        if not sess:
            return jsonify({"error": "Exam session not found."}), 404

        groq = get_active_groq_service(conn)
        review_items = []
        total_score = 0.0
        max_total_score = 0.0

        for item in answers:
            q_id = item.get("question_id")
            user_ans = str(item.get("user_answer", "")).strip()
            q_row = conn.execute("SELECT * FROM questions WHERE id = ?", (q_id,)).fetchone()
            if not q_row:
                continue

            q_type = q_row["question_type"]
            options = parse_json_field(q_row["options_json"], {})
            explanations = parse_json_field(q_row["explanations_json"], {})
            keywords = parse_json_field(q_row["keywords_json"], [])

            if q_type == "mcq":
                chosen = user_ans.upper()
                correct_key = str(q_row["correct_answer"]).strip().upper()
                is_correct = chosen == correct_key
                awarded = 1.0 if is_correct else 0.0
                max_pts = 1.0
                why_correct = explanations.get(correct_key, "Matches the lecture notes.")
                feedback = {
                    "correct_answer": correct_key,
                    "why_correct": why_correct,
                    "explanations": explanations,
                    "simple_explanation": q_row["simple_explanation"] or why_correct,
                    "keywords": keywords,
                }
                record_attempt_and_mistake(
                    conn,
                    session_id=session_id,
                    question_row=q_row,
                    user_answer=f"{chosen}. {options.get(chosen, '')}".strip() if chosen else "Unanswered",
                    is_correct=is_correct,
                    score_awarded=awarded,
                    max_score=max_pts,
                    ai_feedback=feedback,
                    explanation_summary=why_correct,
                )
                review_items.append(
                    {
                        "question_id": q_row["id"],
                        "question_type": "mcq",
                        "question": q_row["question_text"],
                        "options": options,
                        "user_answer": chosen or "Unanswered",
                        "correct_answer": correct_key,
                        "is_correct": is_correct,
                        "marks_awarded": awarded,
                        "max_marks": max_pts,
                        "explanations": explanations,
                        "why_correct": why_correct,
                        "simple_explanation": q_row["simple_explanation"] or why_correct,
                        "keywords": keywords,
                        "topic": q_row["topic"],
                        "source_page": q_row["source_page"],
                    }
                )
            else:
                # Short answer question
                max_pts = 5.0
                model_answer = q_row["model_answer"] or q_row["correct_answer"]
                if not user_ans:
                    evaluation = {
                        "marks_awarded": 0.0,
                        "max_marks": 5,
                        "is_correct": False,
                        "model_answer": model_answer,
                        "missing_keywords": keywords,
                        "correct_concepts": [],
                        "incorrect_statements": [],
                        "suggestions": "No answer was submitted for this question.",
                    }
                else:
                    source_ctx = get_note_page_context(conn, q_row["note_id"], q_row["source_page"] or 1)
                    try:
                        evaluation = groq.evaluate_short_answer(
                            question=q_row["question_text"],
                            student_answer=user_ans,
                            model_answer=model_answer,
                            keywords=keywords,
                            source_context=source_ctx,
                            max_marks=5,
                        )
                    except GroqServiceError:
                        # Graceful deterministic fallback if Groq errors mid-exam grading
                        matched = [kw for kw in keywords if kw.lower() in user_ans.lower()]
                        ratio = len(matched) / max(1, len(keywords)) if keywords else 0.5
                        awarded_fallback = round(ratio * 5.0, 1)
                        evaluation = {
                            "marks_awarded": awarded_fallback,
                            "max_marks": 5,
                            "is_correct": awarded_fallback >= 3.0,
                            "model_answer": model_answer,
                            "missing_keywords": [kw for kw in keywords if kw not in matched],
                            "correct_concepts": matched,
                            "incorrect_statements": [],
                            "suggestions": "Compare your response against the model answer and key terms.",
                        }

                awarded = float(evaluation["marks_awarded"])
                is_correct = bool(evaluation["is_correct"])
                record_attempt_and_mistake(
                    conn,
                    session_id=session_id,
                    question_row=q_row,
                    user_answer=user_ans or "Unanswered",
                    is_correct=is_correct,
                    score_awarded=awarded,
                    max_score=max_pts,
                    ai_feedback=evaluation,
                    explanation_summary=evaluation.get("suggestions") or model_answer,
                )
                review_items.append(
                    {
                        "question_id": q_row["id"],
                        "question_type": "short_answer",
                        "question": q_row["question_text"],
                        "user_answer": user_ans or "Unanswered",
                        "correct_answer": model_answer,
                        "is_correct": is_correct,
                        "marks_awarded": awarded,
                        "max_marks": max_pts,
                        "evaluation": evaluation,
                        "keywords": keywords,
                        "topic": q_row["topic"],
                        "source_page": q_row["source_page"],
                    }
                )

            total_score += awarded
            max_total_score += max_pts

        final_session = finalize_session(conn, session_id, duration_seconds=duration_seconds)

    weighted_percent = round((total_score / max_total_score) * 100.0, 1) if max_total_score > 0 else 0.0
    return jsonify(
        {
            "session": final_session,
            "weighted_score": round(total_score, 1),
            "max_score": round(max_total_score, 1),
            "weighted_percent": weighted_percent,
            "review": review_items,
        }
    )
