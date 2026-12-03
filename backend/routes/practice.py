import random
from flask import Blueprint, jsonify, request
from db import db_session
from services.groq_service import GroqServiceError
from services.pdf_service import build_grounded_context
from services.study_service import (
    check_numeric_with_tolerance,
    create_practice_session,
    finalize_session,
    get_active_groq_service,
    get_note_page_context,
    get_notes_with_pages,
    get_setting,
    parse_json_field,
    parse_numeric_answer,
    record_attempt_and_mistake,
    save_generated_questions,
    serialize_question,
)

practice_bp = Blueprint("practice", __name__, url_prefix="/api/practice")


@practice_bp.post("/mcq/generate")
def generate_mcq_session():
    payload = request.get_json(silent=True) or {}
    note_ids = payload.get("note_ids") or []
    difficulty = str(payload.get("difficulty", "Medium")).strip() or "Medium"
    count = min(100, max(1, int(payload.get("count", 10))))
    question_types = payload.get("question_types") or None

    with db_session() as conn:
        notes = get_notes_with_pages(conn, note_ids)
        if not notes:
            return jsonify({"error": "Please upload and select at least one lecture note first."}), 400

        context = build_grounded_context(notes, max_chars=22000)
        existing_rows = conn.execute(
            "SELECT question_text FROM questions WHERE note_id IN ({}) AND question_type = 'mcq' ORDER BY id DESC LIMIT 40".format(
                ",".join("?" for _ in notes)
            ),
            tuple(n["id"] for n in notes),
        ).fetchall()
        existing_texts = [r["question_text"] for r in existing_rows]

        groq = get_active_groq_service(conn)
        try:
            generated = groq.generate_mcqs(
                context=context,
                count=count,
                difficulty=difficulty,
                question_types=question_types,
                existing_questions=existing_texts,
            )
        except GroqServiceError as exc:
            return jsonify({"error": str(exc)}), exc.status_code

        for item in generated:
            item["question_type"] = "mcq"

        random.shuffle(generated)
        saved = save_generated_questions(conn, generated, fallback_note_id=notes[0]["id"])
        session = create_practice_session(
            conn,
            mode="mcq",
            title=f"MCQ Practice ({difficulty})",
            difficulty=difficulty,
            total_questions=len(saved),
            config={"note_ids": [n["id"] for n in notes], "count": count},
        )
        # Hide answers until user submits each question
        public_questions = [
            {k: v for k, v in q.items() if k not in {"correct_answer", "explanations", "simple_explanation"}}
            for q in saved
        ]

    return jsonify({"session": session, "questions": public_questions}), 201


@practice_bp.post("/mcq/answer")
def submit_mcq_answer():
    payload = request.get_json(silent=True) or {}
    session_id = payload.get("session_id")
    question_id = payload.get("question_id")
    user_answer = str(payload.get("user_answer", "")).strip().upper()
    from_mistake_practice = bool(payload.get("from_mistake_practice", False))

    if user_answer not in {"A", "B", "C", "D"}:
        return jsonify({"error": "Please select an answer option (A, B, C, or D)."}), 400

    with db_session() as conn:
        q_row = conn.execute("SELECT * FROM questions WHERE id = ?", (question_id,)).fetchone()
        if not q_row:
            return jsonify({"error": "Question not found."}), 404

        correct_answer = str(q_row["correct_answer"]).strip().upper()
        is_correct = user_answer == correct_answer
        options = parse_json_field(q_row["options_json"], {})
        explanations = parse_json_field(q_row["explanations_json"], {})
        keywords = parse_json_field(q_row["keywords_json"], [])
        why_correct = explanations.get(correct_answer, "Matches the lecture notes.")
        simple_explanation = (
            q_row["simple_explanation"]
            or why_correct
        )

        record_attempt_and_mistake(
            conn,
            session_id=session_id,
            question_row=q_row,
            user_answer=f"{user_answer}. {options.get(user_answer, '')}".strip(),
            is_correct=is_correct,
            score_awarded=1.0 if is_correct else 0.0,
            max_score=1.0,
            ai_feedback={"explanations": explanations, "correct_answer": correct_answer},
            explanation_summary=why_correct,
            from_mistake_practice=from_mistake_practice,
        )

    return jsonify(
        {
            "is_correct": is_correct,
            "user_answer": user_answer,
            "correct_answer": correct_answer,
            "correct_option_text": options.get(correct_answer, ""),
            "why_correct": why_correct,
            "explanations": explanations,
            "simple_explanation": simple_explanation,
            "keywords": keywords,
            "topic": q_row["topic"] or "General",
            "source_page": q_row["source_page"] or 1,
            "question_id": q_row["id"],
        }
    )


@practice_bp.post("/explain-simpler")
def explain_simpler():
    payload = request.get_json(silent=True) or {}
    question_id = payload.get("question_id")

    with db_session() as conn:
        q_row = conn.execute("SELECT * FROM questions WHERE id = ?", (question_id,)).fetchone()
        if not q_row:
            return jsonify({"error": "Question not found."}), 404

        options = parse_json_field(q_row["options_json"], {})
        explanations = parse_json_field(q_row["explanations_json"], {})
        correct_key = q_row["correct_answer"]
        correct_text = options.get(correct_key, q_row["model_answer"] or correct_key)
        existing_exp = explanations.get(correct_key, q_row["simple_explanation"] or "")
        source_ctx = get_note_page_context(conn, q_row["note_id"], q_row["source_page"] or 1)

        groq = get_active_groq_service(conn)
        try:
            simpler = groq.simplify_explanation(
                question=q_row["question_text"],
                correct_answer_text=correct_text,
                existing_explanation=existing_exp,
                source_context=source_ctx,
            )
        except GroqServiceError as exc:
            return jsonify({"error": str(exc)}), exc.status_code

        conn.execute(
            "UPDATE questions SET simple_explanation = ? WHERE id = ?",
            (simpler, question_id),
        )

    return jsonify({"simple_explanation": simpler, "question_id": question_id})


@practice_bp.post("/short-answer/generate")
def generate_short_answer_session():
    payload = request.get_json(silent=True) or {}
    note_ids = payload.get("note_ids") or []
    difficulty = str(payload.get("difficulty", "Medium")).strip() or "Medium"
    count = min(20, max(1, int(payload.get("count", 5))))
    subtypes = payload.get("subtypes") or None

    with db_session() as conn:
        notes = get_notes_with_pages(conn, note_ids)
        if not notes:
            return jsonify({"error": "Please upload and select at least one lecture note first."}), 400
        context = build_grounded_context(notes, max_chars=20000)
        groq = get_active_groq_service(conn)
        try:
            generated = groq.generate_short_answers(
                context=context, count=count, difficulty=difficulty, subtypes=subtypes
            )
        except GroqServiceError as exc:
            return jsonify({"error": str(exc)}), exc.status_code

        for item in generated:
            item["question_type"] = "short_answer"
            item["correct_answer"] = item["model_answer"]

        saved = save_generated_questions(conn, generated, fallback_note_id=notes[0]["id"])
        session = create_practice_session(
            conn,
            mode="short_answer",
            title=f"Short Answer Practice ({difficulty})",
            difficulty=difficulty,
            total_questions=len(saved),
            config={"note_ids": [n["id"] for n in notes], "count": count},
        )
        public_questions = [
            {k: v for k, v in q.items() if k not in {"correct_answer", "model_answer"}}
            for q in saved
        ]

    return jsonify({"session": session, "questions": public_questions}), 201


@practice_bp.post("/short-answer/evaluate")
def evaluate_short_answer():
    payload = request.get_json(silent=True) or {}
    session_id = payload.get("session_id")
    question_id = payload.get("question_id")
    student_answer = str(payload.get("student_answer", "")).strip()
    from_mistake_practice = bool(payload.get("from_mistake_practice", False))

    if not student_answer:
        return jsonify({"error": "Please write an answer before submitting."}), 400

    with db_session() as conn:
        q_row = conn.execute("SELECT * FROM questions WHERE id = ?", (question_id,)).fetchone()
        if not q_row:
            return jsonify({"error": "Question not found."}), 404

        keywords = parse_json_field(q_row["keywords_json"], [])
        model_answer = q_row["model_answer"] or q_row["correct_answer"]
        source_ctx = get_note_page_context(conn, q_row["note_id"], q_row["source_page"] or 1)
        groq = get_active_groq_service(conn)

        try:
            evaluation = groq.evaluate_short_answer(
                question=q_row["question_text"],
                student_answer=student_answer,
                model_answer=model_answer,
                keywords=keywords,
                source_context=source_ctx,
                max_marks=5,
            )
        except GroqServiceError as exc:
            return jsonify({"error": str(exc)}), exc.status_code

        record_attempt_and_mistake(
            conn,
            session_id=session_id,
            question_row=q_row,
            user_answer=student_answer,
            is_correct=evaluation["is_correct"],
            score_awarded=evaluation["marks_awarded"],
            max_score=evaluation["max_marks"],
            ai_feedback=evaluation,
            explanation_summary=evaluation.get("suggestions") or model_answer,
            from_mistake_practice=from_mistake_practice,
        )

    evaluation["topic"] = q_row["topic"] or "General"
    evaluation["source_page"] = q_row["source_page"] or 1
    evaluation["question_id"] = q_row["id"]
    return jsonify(evaluation)


@practice_bp.post("/calculations/generate")
def generate_calculations():
    payload = request.get_json(silent=True) or {}
    note_ids = payload.get("note_ids") or []
    count = min(15, max(1, int(payload.get("count", 4))))

    with db_session() as conn:
        notes = get_notes_with_pages(conn, note_ids)
        if not notes:
            return jsonify({"error": "Please upload and select at least one lecture note first."}), 400

        default_tol = float(get_setting(conn, "default_tolerance", "0.05"))
        tolerance = float(payload.get("tolerance", default_tol))
        context = build_grounded_context(notes, max_chars=20000)
        groq = get_active_groq_service(conn)

        try:
            res = groq.generate_calculations(context=context, count=count, tolerance=tolerance)
        except GroqServiceError as exc:
            return jsonify({"error": str(exc)}), exc.status_code

        if not res["supported"] or not res["exercises"]:
            return jsonify({"supported": False, "message": res["message"], "session": None, "exercises": []})

        prepared = []
        for ex in res["exercises"]:
            prepared.append(
                {
                    "question_type": "calculation",
                    "question_subtype": "calculation",
                    "difficulty": "Medium",
                    "question": ex["question"],
                    "formula": ex["formula"],
                    "correct_answer": str(ex["correct_answer"]),
                    "tolerance": ex.get("tolerance", tolerance),
                    "steps": ex.get("steps", []),
                    "common_mistakes": ex.get("common_mistakes", []),
                    "keywords": [ex["unit"]] if ex.get("unit") else [],
                    "model_answer": f"{ex['correct_answer']} {ex.get('unit', '')}".strip(),
                    "topic": ex.get("topic", "General"),
                    "source_page": ex.get("source_page", 1),
                    "note_id": ex.get("note_id"),
                }
            )

        saved = save_generated_questions(conn, prepared, fallback_note_id=notes[0]["id"])
        session = create_practice_session(
            conn,
            mode="calculation",
            title="Calculation Practice",
            difficulty="Medium",
            total_questions=len(saved),
            config={"note_ids": [n["id"] for n in notes], "tolerance": tolerance},
        )
        public_exercises = []
        for q in saved:
            public_exercises.append(
                {
                    "id": q["id"],
                    "note_id": q["note_id"],
                    "question_type": "calculation",
                    "question": q["question"],
                    "formula": q["formula"],
                    "unit": (q["keywords"][0] if q["keywords"] else ""),
                    "tolerance": q["tolerance"],
                    "topic": q["topic"],
                    "source_page": q["source_page"],
                }
            )

    return jsonify(
        {
            "supported": True,
            "message": res["message"],
            "session": session,
            "exercises": public_exercises,
        }
    ), 201


@practice_bp.post("/calculations/check")
def check_calculation():
    payload = request.get_json(silent=True) or {}
    session_id = payload.get("session_id")
    question_id = payload.get("question_id")
    raw_answer = str(payload.get("user_answer", "")).strip()
    from_mistake_practice = bool(payload.get("from_mistake_practice", False))

    parsed_user = parse_numeric_answer(raw_answer)
    if parsed_user is None:
        return jsonify({"error": "Please enter a valid numerical answer."}), 400

    with db_session() as conn:
        q_row = conn.execute("SELECT * FROM questions WHERE id = ?", (question_id,)).fetchone()
        if not q_row:
            return jsonify({"error": "Calculation exercise not found."}), 404

        correct_val = parse_numeric_answer(q_row["correct_answer"])
        if correct_val is None:
            return jsonify({"error": "Stored answer is not numeric."}), 500

        tol = payload.get("tolerance")
        tolerance = float(tol) if tol is not None else float(q_row["tolerance"] or 0.05)
        is_correct, allowed_margin = check_numeric_with_tolerance(parsed_user, correct_val, tolerance)

        steps = parse_json_field(q_row["steps_json"], [])
        common_mistakes = parse_json_field(q_row["common_mistakes_json"], [])
        keywords = parse_json_field(q_row["keywords_json"], [])
        unit = keywords[0] if keywords else ""

        step_summary = " | ".join(
            f"Step {s.get('step_number', i + 1)}: {s.get('calculation', '')}" for i, s in enumerate(steps)
        )

        record_attempt_and_mistake(
            conn,
            session_id=session_id,
            question_row=q_row,
            user_answer=raw_answer,
            is_correct=is_correct,
            score_awarded=1.0 if is_correct else 0.0,
            max_score=1.0,
            ai_feedback={"user_value": parsed_user, "correct_value": correct_val, "allowed_margin": allowed_margin},
            explanation_summary=step_summary or f"Formula: {q_row['formula']} -> {correct_val} {unit}",
            from_mistake_practice=from_mistake_practice,
        )

    return jsonify(
        {
            "is_correct": is_correct,
            "user_value": parsed_user,
            "correct_answer": correct_val,
            "unit": unit,
            "tolerance": tolerance,
            "allowed_margin": allowed_margin,
            "formula": q_row["formula"],
            "steps": steps,
            "common_mistakes": common_mistakes,
            "topic": q_row["topic"] or "General",
            "source_page": q_row["source_page"] or 1,
            "question_id": q_row["id"],
        }
    )


@practice_bp.post("/random/generate")
def generate_random_practice():
    payload = request.get_json(silent=True) or {}
    note_ids = payload.get("note_ids") or []
    difficulty = str(payload.get("difficulty", "Medium")).strip() or "Medium"
    count = min(50, max(3, int(payload.get("count", 10))))
    include_mcq = bool(payload.get("include_mcq", True))
    include_short = bool(payload.get("include_short_answer", True))
    include_calc = bool(payload.get("include_calculation", True))

    if not any([include_mcq, include_short, include_calc]):
        include_mcq = True

    with db_session() as conn:
        notes = get_notes_with_pages(conn, note_ids)
        if not notes:
            return jsonify({"error": "Please upload and select at least one lecture note first."}), 400
        context = build_grounded_context(notes, max_chars=22000)
        groq = get_active_groq_service(conn)
        default_tol = float(get_setting(conn, "default_tolerance", "0.05"))

        any_formulas = any(n.get("has_formulas") for n in notes)
        calc_count = 0
        if include_calc and any_formulas:
            calc_count = max(1, min(3, count // 4))

        remaining = count - calc_count
        if include_mcq and include_short:
            short_count = max(1, remaining // 3)
            mcq_count = remaining - short_count
        elif include_short:
            short_count = remaining
            mcq_count = 0
        else:
            mcq_count = remaining
            short_count = 0

        all_generated = []
        try:
            if calc_count > 0:
                calc_res = groq.generate_calculations(context=context, count=calc_count, tolerance=default_tol)
                if calc_res["supported"] and calc_res["exercises"]:
                    for ex in calc_res["exercises"]:
                        all_generated.append(
                            {
                                "question_type": "calculation",
                                "question_subtype": "calculation",
                                "difficulty": difficulty,
                                "question": ex["question"],
                                "formula": ex["formula"],
                                "correct_answer": str(ex["correct_answer"]),
                                "tolerance": ex.get("tolerance", default_tol),
                                "steps": ex.get("steps", []),
                                "common_mistakes": ex.get("common_mistakes", []),
                                "keywords": [ex["unit"]] if ex.get("unit") else [],
                                "model_answer": f"{ex['correct_answer']} {ex.get('unit', '')}".strip(),
                                "topic": ex.get("topic", "General"),
                                "source_page": ex.get("source_page", 1),
                                "note_id": ex.get("note_id"),
                            }
                        )
                else:
                    mcq_count += calc_count

            if mcq_count > 0:
                mcqs = groq.generate_mcqs(
                    context=context,
                    count=mcq_count,
                    difficulty=difficulty,
                    question_types=["concept", "scenario", "application", "comparison", "misconception"],
                )
                for m in mcqs:
                    m["question_type"] = "mcq"
                all_generated.extend(mcqs)

            if short_count > 0:
                shorts = groq.generate_short_answers(context=context, count=short_count, difficulty=difficulty)
                for s in shorts:
                    s["question_type"] = "short_answer"
                    s["correct_answer"] = s["model_answer"]
                all_generated.extend(shorts)
        except GroqServiceError as exc:
            return jsonify({"error": str(exc)}), exc.status_code

        random.shuffle(all_generated)
        saved = save_generated_questions(conn, all_generated, fallback_note_id=notes[0]["id"])
        session = create_practice_session(
            conn,
            mode="random",
            title=f"Random Practice Mix ({difficulty})",
            difficulty=difficulty,
            total_questions=len(saved),
            config={
                "note_ids": [n["id"] for n in notes],
                "include_mcq": include_mcq,
                "include_short_answer": include_short,
                "include_calculation": include_calc,
            },
        )
        public_questions = [
            {
                k: v
                for k, v in q.items()
                if k not in {"correct_answer", "explanations", "simple_explanation", "model_answer", "steps"}
            }
            for q in saved
        ]

    return jsonify({"session": session, "questions": public_questions}), 201


@practice_bp.post("/session/<int:session_id>/complete")
def complete_session(session_id: int):
    payload = request.get_json(silent=True) or {}
    duration_seconds = int(payload.get("duration_seconds", 0) or 0)
    with db_session() as conn:
        session = finalize_session(conn, session_id, duration_seconds=duration_seconds)
        if not session:
            return jsonify({"error": "Practice session not found."}), 404
    return jsonify({"session": session})
