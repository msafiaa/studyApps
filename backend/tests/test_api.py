import io
import sys
from pathlib import Path
import fitz
import pytest

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app import create_app
from services.groq_service import GroqService, validate_mcq_item
from services.study_service import check_numeric_with_tolerance, parse_numeric_answer


@pytest.fixture
def client(tmp_path, monkeypatch):
    db_path = tmp_path / "test_studybuddy.db"
    upload_dir = tmp_path / "uploads"
    upload_dir.mkdir(parents=True, exist_ok=True)
    monkeypatch.setenv("STUDYBUDDY_DB_PATH", str(db_path))

    from config import Config
    monkeypatch.setattr(Config, "UPLOAD_FOLDER", str(upload_dir))

    app = create_app()
    app.config["TESTING"] = True
    with app.test_client() as test_client:
        yield test_client


def make_sample_pdf_bytes(pages_text):
    doc = fitz.open()
    for text in pages_text:
        page = doc.new_page()
        page.insert_text((72, 72), text)
    buf = io.BytesIO(doc.tobytes())
    doc.close()
    return buf


def test_shuffle_mcq_preserves_correct_answer_and_explanations():
    item = {
        "question": "Which security objective ensures data remains accurate?",
        "options": {
            "A": "Confidentiality",
            "B": "Availability",
            "C": "Integrity",
            "D": "Authentication",
        },
        "correct_answer": "C",
        "explanations": {
            "A": "Confidentiality prevents unauthorized disclosure.",
            "B": "Availability ensures uptime.",
            "C": "Integrity ensures accuracy and trustworthiness.",
            "D": "Authentication verifies identity.",
        },
        "topic": "CIA Triad",
        "source_page": 2,
    }
    for _ in range(15):
        validated = validate_mcq_item(dict(item))
        assert validated is not None
        correct_letter = validated["correct_answer"]
        assert validated["options"][correct_letter] == "Integrity"
        assert "Integrity ensures accuracy" in validated["explanations"][correct_letter]


def test_calculation_tolerance_helpers():
    assert parse_numeric_answer("12.5 ms") == 12.5
    assert parse_numeric_answer("1,250.0") == 1250.0
    assert parse_numeric_answer("abc") is None

    ok, margin = check_numeric_with_tolerance(102.0, 100.0, 0.05)
    assert ok is True
    assert margin == 5.0

    ok2, _ = check_numeric_with_tolerance(110.0, 100.0, 0.05)
    assert ok2 is False


def test_health_and_frontend_route(client):
    health = client.get("/api/health")
    assert health.status_code == 200
    assert health.get_json()["status"] == "ok"

    root = client.get("/")
    assert root.status_code == 200
    assert b"StudyBuddy AI" in root.data


def test_paste_note_endpoint(client):
    res = client.post(
        "/api/notes/paste",
        json={
            "title": "Pasted Lecture",
            "subject": "Algorithms",
            "topic": "Big-O",
            "content": "Big-O notation describes the upper bound of an algorithm's growth rate as input size grows.",
        },
    )
    assert res.status_code == 201
    note = res.get_json()["note"]
    assert note["title"] == "Pasted Lecture"
    assert note["page_count"] >= 1


def test_vercel_entrypoint_imports():
    root_dir = BACKEND_DIR.parent
    if str(root_dir) not in sys.path:
        sys.path.insert(0, str(root_dir))
    from api.index import app as vercel_app

    assert vercel_app is not None


def test_settings_never_expose_api_key(client):
    res = client.get("/api/settings")
    assert res.status_code == 200
    body = res.get_json()
    assert "api_key" not in str(body).lower()
    assert "groq_configured" in body

    upd = client.put("/api/settings", json={"default_tolerance": 0.1, "default_exam_minutes": 30})
    assert upd.status_code == 200
    assert upd.get_json()["settings"]["default_tolerance"] == 0.1
    assert upd.get_json()["settings"]["default_exam_minutes"] == 30


def test_theoretical_notes_calculation_returns_unsupported(client, monkeypatch):
    monkeypatch.setattr(GroqService, "is_configured", lambda self: True)
    monkeypatch.setattr(
        GroqService,
        "summarize_note",
        lambda self, title, context, model=None: {
            "suggested_topic": "History of Ethics",
            "summary": "Purely theoretical notes on ethics.",
            "key_concepts": ["Virtue Ethics", "Deontology"],
            "has_formulas": False,
            "formulas": [],
        },
    )
    monkeypatch.setattr(
        GroqService,
        "generate_calculations",
        lambda self, context, count=4, tolerance=0.05, model=None: {
            "supported": False,
            "message": "No mathematical formulas were found in these theoretical notes.",
            "exercises": [],
        },
    )

    txt_buf = io.BytesIO(b"Virtue ethics focuses on character rather than rules or consequences.")
    up = client.post(
        "/api/notes/upload",
        data={"file": (txt_buf, "ethics.txt"), "title": "Ethics Notes", "subject": "Philosophy"},
        content_type="multipart/form-data",
    )
    assert up.status_code == 201
    note_id = up.get_json()["note"]["id"]

    calc_res = client.post("/api/practice/calculations/generate", json={"note_ids": [note_id], "count": 3})
    assert calc_res.status_code == 200
    assert calc_res.get_json()["supported"] is False
    assert calc_res.get_json()["exercises"] == []


def test_full_backend_workflow(client, monkeypatch):
    monkeypatch.setattr(GroqService, "is_configured", lambda self: True)
    monkeypatch.setattr(
        GroqService,
        "summarize_note",
        lambda self, title, context, model=None: {
            "suggested_topic": "CIA Triad & Throughput",
            "summary": "Covers Confidentiality, Integrity, Availability and network throughput calculation.",
            "key_concepts": ["Confidentiality", "Integrity", "Availability", "Throughput = Data / Time"],
            "has_formulas": True,
            "formulas": [
                {
                    "name": "Throughput",
                    "expression": "Throughput = Data / Time",
                    "variables": "Data in bits, Time in seconds",
                    "source_page": 2,
                }
            ],
        },
    )
    monkeypatch.setattr(
        GroqService,
        "generate_mcqs",
        lambda self, context, count, difficulty, question_types=None, existing_questions=None, model=None: [
            validate_mcq_item(
                {
                    "question": f"Sample grounded question #{i+1} on CIA Triad?",
                    "options": {
                        "A": "Confidentiality",
                        "B": "Integrity",
                        "C": "Availability",
                        "D": "Non-repudiation",
                    },
                    "correct_answer": "B",
                    "explanations": {
                        "A": "Confidentiality keeps secrets private rather than accurate.",
                        "B": "Integrity ensures data remains accurate and unaltered.",
                        "C": "Availability ensures systems stay accessible.",
                        "D": "Non-repudiation prevents denial of actions.",
                    },
                    "simple_explanation": "Integrity is like a tamper-proof seal on a package.",
                    "keywords": ["Integrity", "Accuracy"],
                    "difficulty": difficulty,
                    "question_subtype": "definition",
                    "topic": "CIA Triad",
                    "source_page": 1,
                }
            )
            for i in range(count)
        ],
    )
    monkeypatch.setattr(
        GroqService,
        "simplify_explanation",
        lambda self, question, correct_answer_text, existing_explanation, source_context, model=None: (
            "Think of Integrity like checking that a letter wasn't rewritten on its way to you."
        ),
    )
    monkeypatch.setattr(
        GroqService,
        "generate_flashcards",
        lambda self, context, count=12, model=None: [
            {
                "front": "What is Integrity?",
                "definition": "Ensuring data remains accurate and unaltered.",
                "explanation": "Protects against unauthorized modification.",
                "example": "Using SHA-256 checksums.",
                "topic": "CIA Triad",
                "source_page": 1,
            }
        ],
    )
    monkeypatch.setattr(
        GroqService,
        "generate_short_answers",
        lambda self, context, count=5, difficulty="Medium", subtypes=None, model=None: [
            {
                "question": "Explain the difference between Confidentiality and Integrity.",
                "question_subtype": "differentiate",
                "model_answer": "Confidentiality prevents unauthorized reading, whereas Integrity prevents unauthorized modification.",
                "keywords": ["unauthorized reading", "modification", "accuracy"],
                "difficulty": difficulty,
                "topic": "CIA Triad",
                "source_page": 1,
            }
        ],
    )
    monkeypatch.setattr(
        GroqService,
        "evaluate_short_answer",
        lambda self, question, student_answer, model_answer, keywords, source_context, max_marks=5, model=None: {
            "marks_awarded": 4.5,
            "max_marks": 5,
            "is_correct": True,
            "model_answer": model_answer,
            "missing_keywords": [],
            "correct_concepts": ["Distinguished privacy from accuracy"],
            "incorrect_statements": [],
            "suggestions": "Great semantic understanding!",
        },
    )
    monkeypatch.setattr(
        GroqService,
        "generate_calculations",
        lambda self, context, count=4, tolerance=0.05, model=None: {
            "supported": True,
            "message": "Generated calculation exercises.",
            "exercises": [
                {
                    "question": "Calculate throughput if 500 bits are sent in 10 seconds.",
                    "formula": "Throughput = Data / Time",
                    "correct_answer": 50.0,
                    "unit": "bps",
                    "tolerance": tolerance,
                    "steps": [{"step_number": 1, "calculation": "500 / 10 = 50", "purpose": "Divide data by time"}],
                    "common_mistakes": ["Multiplying instead of dividing"],
                    "topic": "Throughput",
                    "source_page": 2,
                }
            ],
        },
    )

    # 1. Upload PDF & edit metadata
    pdf_buf = make_sample_pdf_bytes(
        [
            "Page 1: CIA Triad. Confidentiality, Integrity, Availability.",
            "Page 2: Throughput = Data / Time.",
        ]
    )
    res = client.post(
        "/api/notes/upload",
        data={
            "file": (pdf_buf, "security_lecture.pdf"),
            "title": "Security Basics",
            "subject": "Cybersecurity",
            "chapter": "Chapter 1",
        },
        content_type="multipart/form-data",
    )
    assert res.status_code == 201
    note = res.get_json()["note"]
    note_id = note["id"]
    assert note["page_count"] == 2
    assert note["has_formulas"] is True

    patch_res = client.patch(f"/api/notes/{note_id}", json={"chapter": "Chapter 2"})
    assert patch_res.status_code == 200
    assert patch_res.get_json()["note"]["chapter"] == "Chapter 2"

    # 2. Generate 10 MCQs
    res = client.post(
        "/api/practice/mcq/generate",
        json={"note_ids": [note_id], "difficulty": "Easy", "count": 10},
    )
    assert res.status_code == 201
    mcq_data = res.get_json()
    assert len(mcq_data["questions"]) == 10
    assert "correct_answer" not in mcq_data["questions"][0]
    session_id = mcq_data["session"]["id"]
    q0 = mcq_data["questions"][0]

    # Pick wrong answer intentionally to test Mistake Bank capture
    wrong_letter = next(k for k, v in q0["options"].items() if v != "Integrity")
    ans_res = client.post(
        "/api/practice/mcq/answer",
        json={"session_id": session_id, "question_id": q0["id"], "user_answer": wrong_letter},
    )
    assert ans_res.status_code == 200
    ans_json = ans_res.get_json()
    assert ans_json["is_correct"] is False
    assert len(ans_json["explanations"]) == 4

    # 3. Explain it more simply
    simp = client.post("/api/practice/explain-simpler", json={"question_id": q0["id"]})
    assert simp.status_code == 200
    assert "tamper" in simp.get_json()["simple_explanation"] or "letter" in simp.get_json()["simple_explanation"]

    # 4. Mistake Bank should contain that question and let us practice & resolve it
    m_res = client.get("/api/mistakes")
    assert m_res.status_code == 200
    mistakes = m_res.get_json()["mistakes"]
    assert len(mistakes) == 1
    assert mistakes[0]["incorrect_count"] == 1

    mp_res = client.post("/api/mistakes/practice", json={"limit": 10})
    assert mp_res.status_code == 200
    mp_q = mp_res.get_json()["questions"][0]
    right_letter = next(k for k, v in mp_q["options"].items() if v == "Integrity")
    resolve_res = client.post(
        "/api/practice/mcq/answer",
        json={
            "session_id": mp_res.get_json()["session"]["id"],
            "question_id": mp_q["id"],
            "user_answer": right_letter,
            "from_mistake_practice": True,
        },
    )
    assert resolve_res.get_json()["is_correct"] is True
    assert len(client.get("/api/mistakes").get_json()["mistakes"]) == 0

    # 5. Flashcards
    fc_gen = client.post("/api/flashcards/generate", json={"note_ids": [note_id], "count": 5})
    assert fc_gen.status_code == 201
    fc_id = fc_gen.get_json()["flashcards"][0]["id"]
    fc_upd = client.patch(f"/api/flashcards/{fc_id}/status", json={"status": "know_it"})
    assert fc_upd.status_code == 200
    assert fc_upd.get_json()["flashcard"]["status"] == "know_it"

    # 6. Short Answer
    sa_gen = client.post("/api/practice/short-answer/generate", json={"note_ids": [note_id], "count": 1})
    assert sa_gen.status_code == 201
    sa_q = sa_gen.get_json()["questions"][0]
    sa_eval = client.post(
        "/api/practice/short-answer/evaluate",
        json={
            "session_id": sa_gen.get_json()["session"]["id"],
            "question_id": sa_q["id"],
            "student_answer": "Confidentiality hides data, Integrity keeps data accurate.",
        },
    )
    assert sa_eval.status_code == 200
    assert sa_eval.get_json()["marks_awarded"] == 4.5

    # 7. Calculation Practice
    calc_gen = client.post("/api/practice/calculations/generate", json={"note_ids": [note_id], "count": 1})
    assert calc_gen.status_code == 201
    calc_ex = calc_gen.get_json()["exercises"][0]
    calc_chk = client.post(
        "/api/practice/calculations/check",
        json={
            "session_id": calc_gen.get_json()["session"]["id"],
            "question_id": calc_ex["id"],
            "user_answer": "50.5",
        },
    )
    assert calc_chk.status_code == 200
    assert calc_chk.get_json()["is_correct"] is True

    # 8. Random Practice Mix
    rand_res = client.post(
        "/api/practice/random/generate",
        json={
            "note_ids": [note_id],
            "difficulty": "Medium",
            "count": 5,
            "include_mcq": True,
            "include_short_answer": True,
            "include_calculation": True,
        },
    )
    assert rand_res.status_code == 201
    assert len(rand_res.get_json()["questions"]) >= 3

    # 9. Exam Mode
    ex_start = client.post(
        "/api/exam/start",
        json={"note_ids": [note_id], "count": 4, "difficulty": "Exam Mode", "time_limit_minutes": 15},
    )
    assert ex_start.status_code == 201
    ex_data = ex_start.get_json()
    ex_answers = [
        {"question_id": q["id"], "user_answer": "A" if q["question_type"] == "mcq" else "Integrity keeps data accurate"}
        for q in ex_data["questions"]
    ]
    ex_submit = client.post(
        f"/api/exam/{ex_data['session']['id']}/submit",
        json={"answers": ex_answers, "duration_seconds": 120},
    )
    assert ex_submit.status_code == 200
    assert len(ex_submit.get_json()["review"]) == 4

    # 10. Progress Dashboard & Note Delete
    prog = client.get("/api/progress")
    assert prog.status_code == 200
    prog_json = prog.get_json()
    assert prog_json["summary"]["total_attempted"] >= 4
    assert prog_json["flashcards"]["completion_percent"] == 100.0

    del_res = client.delete(f"/api/notes/{note_id}")
    assert del_res.status_code == 200
    assert del_res.get_json()["deleted"] is True
