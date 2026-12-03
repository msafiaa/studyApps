import json
import random
import re
import time
from typing import Any, Dict, List, Optional
from groq import APIConnectionError, APIError, APITimeoutError, AuthenticationError, Groq, RateLimitError
from config import Config


class GroqServiceError(Exception):
    """Raised when Groq API fails, is unconfigured, or returns unusable output."""

    def __init__(self, message: str, status_code: int = 502):
        super().__init__(message)
        self.status_code = status_code


def _clean_json_text(raw_text: str) -> str:
    text = (raw_text or "").strip()
    # Strip markdown code fences if model returned them
    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*", "", text, flags=re.IGNORECASE)
        text = re.sub(r"\s*```$", "", text)
    # Extract outermost JSON object or array
    first_brace = text.find("{")
    first_bracket = text.find("[")
    starts = [i for i in (first_brace, first_bracket) if i != -1]
    if starts:
        start = min(starts)
        end_char = "}" if text[start] == "{" else "]"
        end = text.rfind(end_char)
        if end > start:
            text = text[start : end + 1]
    return text.strip()


def shuffle_mcq_options(mcq: Dict[str, Any]) -> Dict[str, Any]:
    """
    Randomize A/B/C/D option positions while keeping correct_answer and explanations synchronized.
    """
    options = mcq.get("options", {})
    explanations = mcq.get("explanations", {})
    correct_key = str(mcq.get("correct_answer", "A")).strip().upper()
    if correct_key not in {"A", "B", "C", "D"}:
        correct_key = "A"

    letters = ["A", "B", "C", "D"]
    entries = [
        {
            "old_key": k,
            "text": str(options.get(k, "")).strip(),
            "explanation": str(explanations.get(k, "")).strip(),
            "is_correct": k == correct_key,
        }
        for k in letters
    ]
    random.shuffle(entries)

    new_options: Dict[str, str] = {}
    new_explanations: Dict[str, str] = {}
    new_correct = "A"
    for idx, entry in enumerate(entries):
        new_key = letters[idx]
        new_options[new_key] = entry["text"]
        new_explanations[new_key] = entry["explanation"]
        if entry["is_correct"]:
            new_correct = new_key

    mcq["options"] = new_options
    mcq["explanations"] = new_explanations
    mcq["correct_answer"] = new_correct
    return mcq


def validate_mcq_item(item: Dict[str, Any], default_topic: str = "General") -> Optional[Dict[str, Any]]:
    if not isinstance(item, dict):
        return None
    question = str(item.get("question", "")).strip()
    options = item.get("options")
    correct = str(item.get("correct_answer", "")).strip().upper()
    explanations = item.get("explanations")

    if not question or not isinstance(options, dict) or correct not in {"A", "B", "C", "D"}:
        return None
    for k in ("A", "B", "C", "D"):
        if not str(options.get(k, "")).strip():
            return None

    if not isinstance(explanations, dict):
        explanations = {}
    cleaned_explanations: Dict[str, str] = {}
    for k in ("A", "B", "C", "D"):
        exp = str(explanations.get(k, "")).strip()
        if not exp or exp.lower() in {"this option is incorrect.", "incorrect.", "wrong."}:
            if k == correct:
                exp = f"Option {k} matches the definition/concept stated in the lecture notes."
            else:
                exp = f"Option {k} confuses this concept with another idea not supported by the lecture note for this question."
        cleaned_explanations[k] = exp

    keywords = item.get("keywords", [])
    if not isinstance(keywords, list):
        keywords = []

    try:
        source_page = max(1, int(item.get("source_page", 1)))
    except (TypeError, ValueError):
        source_page = 1

    normalized = {
        "question": question,
        "options": {k: str(options[k]).strip() for k in ("A", "B", "C", "D")},
        "correct_answer": correct,
        "explanations": cleaned_explanations,
        "simple_explanation": str(item.get("simple_explanation", "")).strip(),
        "keywords": [str(kw).strip() for kw in keywords if str(kw).strip()][:6],
        "difficulty": str(item.get("difficulty", "Medium")).strip() or "Medium",
        "question_subtype": str(item.get("question_subtype", "concept")).strip() or "concept",
        "topic": str(item.get("topic", default_topic)).strip() or default_topic,
        "source_page": source_page,
        "note_id": item.get("note_id"),
    }
    return shuffle_mcq_options(normalized)


class GroqService:
    def __init__(self, api_key: Optional[str] = None, default_model: Optional[str] = None):
        self.api_key = (api_key if api_key is not None else Config.GROQ_API_KEY).strip()
        self.default_model = (default_model or Config.GROQ_MODEL).strip()

    def is_configured(self) -> bool:
        return bool(self.api_key) and self.api_key != "your_groq_api_key_here"

    def _get_client(self) -> Groq:
        if not self.is_configured():
            if Config.IS_VERCEL:
                hint = "Add GROQ_API_KEY in Vercel Project Settings → Environment Variables and redeploy."
            elif Config.IS_RENDER:
                hint = "Add GROQ_API_KEY in Render Dashboard → Environment and redeploy."
            else:
                hint = "Add GROQ_API_KEY to backend/.env and restart the backend."
            raise GroqServiceError(
                f"Groq API key is not configured. {hint}",
                status_code=503,
            )
        return Groq(api_key=self.api_key, timeout=25.0, max_retries=1)

    def _chat_json(
        self,
        system_prompt: str,
        user_prompt: str,
        model: Optional[str] = None,
        temperature: float = 0.4,
        max_tokens: int = 4096,
    ) -> Dict[str, Any]:
        client = self._get_client()
        chosen_model = model or self.default_model
        last_error: Optional[Exception] = None

        for attempt in range(3):
            try:
                response = client.chat.completions.create(
                    model=chosen_model,
                    messages=[
                        {"role": "system", "content": system_prompt},
                        {"role": "user", "content": user_prompt},
                    ],
                    temperature=temperature,
                    max_tokens=max_tokens,
                    response_format={"type": "json_object"},
                )
                content = response.choices[0].message.content or "{}"
                parsed = json.loads(_clean_json_text(content))
                if isinstance(parsed, dict):
                    return parsed
                return {"items": parsed}
            except AuthenticationError as exc:
                raise GroqServiceError(
                    "Invalid Groq API key. Please check GROQ_API_KEY in backend/.env.",
                    status_code=401,
                ) from exc
            except RateLimitError as exc:
                last_error = exc
                if attempt < 2:
                    time.sleep(1.5 * (attempt + 1))
                    continue
                raise GroqServiceError(
                    "Groq API rate limit reached. Please wait a moment and try again.",
                    status_code=429,
                ) from exc
            except APITimeoutError as exc:
                last_error = exc
                if attempt < 2:
                    continue
                raise GroqServiceError(
                    "Groq API timed out while generating study material. Try fewer questions or retry.",
                    status_code=504,
                ) from exc
            except APIConnectionError as exc:
                raise GroqServiceError(
                    "Unable to reach Groq API. Check your internet connection.",
                    status_code=503,
                ) from exc
            except json.JSONDecodeError as exc:
                last_error = exc
                if attempt < 2:
                    temperature = max(0.1, temperature - 0.15)
                    continue
                raise GroqServiceError(
                    "AI returned an invalid JSON format. Please retry generation.",
                    status_code=502,
                ) from exc
            except APIError as exc:
                raise GroqServiceError(f"Groq API error: {str(exc)}", status_code=502) from exc

        raise GroqServiceError(f"Groq API request failed: {last_error}", status_code=502)

    def test_connection(self, model: Optional[str] = None) -> Dict[str, Any]:
        result = self._chat_json(
            system_prompt="Return a valid JSON object with status='ok'.",
            user_prompt='Respond with {"status": "ok", "message": "StudyBuddy AI connected"}',
            model=model,
            temperature=0.0,
            max_tokens=100,
        )
        return {"connected": True, "model": model or self.default_model, "response": result}

    def list_models(self) -> List[Dict[str, str]]:
        client = self._get_client()
        try:
            resp = client.models.list()
            models = []
            for m in getattr(resp, "data", []) or []:
                mid = getattr(m, "id", "")
                if not mid:
                    continue
                lower = mid.lower()
                if any(skip in lower for skip in ("whisper", "tts", "guard", "safeguard")):
                    continue
                models.append({"id": mid, "label": mid})
            models.sort(key=lambda x: x["id"])
            return models or Config.SUPPORTED_GROQ_MODELS
        except AuthenticationError as exc:
            raise GroqServiceError(
                "Invalid Groq API key. Please check GROQ_API_KEY in backend/.env.",
                status_code=401,
            ) from exc
        except Exception as exc:
            raise GroqServiceError(f"Could not fetch models from Groq: {exc}", status_code=502) from exc

    def summarize_note(self, title: str, context: str, model: Optional[str] = None) -> Dict[str, Any]:
        system_prompt = (
            "You are StudyBuddy AI, an academic study assistant. "
            "Analyze ONLY the provided lecture note text. Do NOT invent external facts or formulas. "
            "Preserve the lecturer's exact terminology. Always respond with valid JSON."
        )
        user_prompt = f"""
Analyze the following lecture notes titled "{title}".

Return a JSON object with this exact structure:
{{
  "suggested_topic": "concise main topic name from the notes",
  "summary": "clear 3-5 sentence student-friendly summary strictly grounded in the notes",
  "key_concepts": ["concept 1", "concept 2", "... up to 8 key concepts"],
  "has_formulas": true or false,
  "formulas": [
    {{
      "name": "formula name",
      "expression": "exact formula expression as shown in notes",
      "variables": "brief meaning of variables from notes",
      "source_page": 1
    }}
  ]
}}

Rules:
- Only set has_formulas to true if the notes explicitly contain mathematical formulas, equations, or numerical calculation procedures.
- If no formulas exist, return "has_formulas": false and "formulas": [].

LECTURE NOTES:
{context}
"""
        data = self._chat_json(system_prompt, user_prompt, model=model, temperature=0.2)
        return {
            "suggested_topic": str(data.get("suggested_topic", "")).strip(),
            "summary": str(data.get("summary", "")).strip(),
            "key_concepts": [str(c).strip() for c in data.get("key_concepts", []) if str(c).strip()][:10],
            "has_formulas": bool(data.get("has_formulas", False)) and bool(data.get("formulas")),
            "formulas": data.get("formulas", []) if isinstance(data.get("formulas"), list) else [],
        }

    def generate_mcqs(
        self,
        context: str,
        count: int,
        difficulty: str,
        question_types: Optional[List[str]] = None,
        existing_questions: Optional[List[str]] = None,
        model: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        allowed_types = question_types or [
            "definition",
            "concept",
            "scenario",
            "application",
            "comparison",
            "misconception",
            "calculation",
        ]
        avoid_block = ""
        if existing_questions:
            sample = existing_questions[-25:]
            avoid_block = "Avoid repeating or closely duplicating these existing questions:\n- " + "\n- ".join(sample)

        difficulty_guide = {
            "Easy": "Focus on basic recall, definitions, and clear terminology directly from the notes.",
            "Medium": "Focus on concept understanding, relationships, and comparisons.",
            "Hard": "Focus on application, multi-step reasoning, subtle scenarios, and plausible misconception distractors.",
            "Exam Mode": "Mix Easy, Medium, and Hard exam-style questions testing deep understanding.",
        }.get(difficulty, "Mix understanding and application questions.")

        system_prompt = (
            "You are StudyBuddy AI, an expert university tutor creating grounded multiple-choice questions. "
            "CRITICAL RULES:\n"
            "1. Every question, option, correct answer, and explanation MUST be strictly grounded in the provided lecture notes.\n"
            "2. NEVER invent definitions, facts, formulas, or concepts not supported by the notes.\n"
            "3. Preserve the lecturer's terminology.\n"
            "4. Associate each question with its exact source_page integer and note_id integer from the [Note X | Page Y] tags.\n"
            "5. If the notes lack enough information for a requested question type (e.g., no calculations exist), use another supported type.\n"
            "6. Never write vague explanations like 'This option is incorrect.' Explain the actual misconception or why that option does not apply.\n"
            "Return valid JSON only."
        )

        # Generate in batches of up to 15 to guarantee quality and avoid token truncation for 20/30/50/100
        collected: List[Dict[str, Any]] = []
        seen_texts = set(q.lower().strip() for q in (existing_questions or []))
        remaining = count
        batch_num = 0

        while remaining > 0 and batch_num < 10:
            batch_size = min(remaining, 12)
            batch_num += 1
            batch_avoid = avoid_block
            if collected:
                recent = [q["question"] for q in collected[-20:]]
                batch_avoid = "Avoid duplicating any of these questions:\n- " + "\n- ".join(recent)

            user_prompt = f"""
Generate exactly {batch_size} unique multiple-choice questions strictly from the lecture notes below.

Difficulty: {difficulty} ({difficulty_guide})
Allowed question types to vary across: {', '.join(allowed_types)}
{batch_avoid}

Return a JSON object with a "questions" array. Each item must match this exact schema:
{{
  "question": "Clear question text grounded in the notes",
  "options": {{
    "A": "Option A text",
    "B": "Option B text",
    "C": "Option C text",
    "D": "Option D text"
  }},
  "correct_answer": "A" or "B" or "C" or "D",
  "explanations": {{
    "A": "Specific explanation of why A is right OR the specific misconception making A wrong",
    "B": "Specific explanation of why B is right OR the specific misconception making B wrong",
    "C": "Specific explanation of why C is right OR the specific misconception making C wrong",
    "D": "Specific explanation of why D is right OR the specific misconception making D wrong"
  }},
  "simple_explanation": "Beginner-friendly 2-3 sentence explanation using everyday language or an analogy",
  "keywords": ["keyword1", "keyword2", "keyword3"],
  "difficulty": "{difficulty}",
  "question_subtype": "one of definition, concept, scenario, application, comparison, misconception, calculation",
  "topic": "Topic name from the notes",
  "source_page": 1,
  "note_id": 1
}}

LECTURE NOTES:
{context}
"""
            raw = self._chat_json(system_prompt, user_prompt, model=model, temperature=0.45, max_tokens=4096)
            items = raw.get("questions", [])
            if not isinstance(items, list) or not items:
                break

            added_in_batch = 0
            for item in items:
                validated = validate_mcq_item(item)
                if not validated:
                    continue
                norm_q = validated["question"].lower().strip()
                if norm_q in seen_texts:
                    continue
                seen_texts.add(norm_q)
                collected.append(validated)
                added_in_batch += 1
                if len(collected) >= count:
                    break

            remaining = count - len(collected)
            if added_in_batch == 0:
                break

        if not collected:
            raise GroqServiceError(
                "Could not generate valid source-grounded questions from these notes. Check that the notes have sufficient text.",
                status_code=422,
            )
        return collected[:count]

    def simplify_explanation(
        self,
        question: str,
        correct_answer_text: str,
        existing_explanation: str,
        source_context: str,
        model: Optional[str] = None,
    ) -> str:
        system_prompt = (
            "You are a warm, patient tutor explaining a concept to a beginner student before an exam. "
            "Stay strictly accurate to the provided lecture notes. Return valid JSON."
        )
        user_prompt = f"""
Question: {question}
Correct Answer: {correct_answer_text}
Current Explanation: {existing_explanation}

Relevant Lecture Note Excerpt:
{source_context[:3500]}

Provide a much simpler, beginner-friendly explanation with a short memorable analogy or step-by-step breakdown.
Return JSON:
{{
  "simple_explanation": "..."
}}
"""
        data = self._chat_json(system_prompt, user_prompt, model=model, temperature=0.3, max_tokens=700)
        text = str(data.get("simple_explanation", "")).strip()
        return text or existing_explanation

    def generate_flashcards(
        self, context: str, count: int = 12, model: Optional[str] = None
    ) -> List[Dict[str, Any]]:
        system_prompt = (
            "You are StudyBuddy AI creating active-recall flashcards strictly grounded in the uploaded lecture notes. "
            "Preserve the lecturer's terminology and include exact source_page and note_id. Return valid JSON."
        )
        user_prompt = f"""
Create {count} high-yield flashcards from the lecture notes below.

Return JSON:
{{
  "flashcards": [
    {{
      "front": "Concise question, keyword, or concept prompt",
      "definition": "Clear, accurate definition or direct answer from the notes",
      "explanation": "Short 1-2 sentence explanation clarifying why it matters",
      "example": "Concrete example from the notes (or empty string if none in notes)",
      "topic": "Topic name",
      "source_page": 1,
      "note_id": 1
    }}
  ]
}}

LECTURE NOTES:
{context}
"""
        data = self._chat_json(system_prompt, user_prompt, model=model, temperature=0.35, max_tokens=3500)
        cards = []
        for item in data.get("flashcards", []):
            if not isinstance(item, dict):
                continue
            front = str(item.get("front", "")).strip()
            definition = str(item.get("definition", "")).strip()
            if not front or not definition:
                continue
            try:
                page = max(1, int(item.get("source_page", 1)))
            except (TypeError, ValueError):
                page = 1
            cards.append(
                {
                    "front": front,
                    "definition": definition,
                    "explanation": str(item.get("explanation", "")).strip(),
                    "example": str(item.get("example", "")).strip(),
                    "topic": str(item.get("topic", "General")).strip() or "General",
                    "source_page": page,
                    "note_id": item.get("note_id"),
                }
            )
        if not cards:
            raise GroqServiceError("Could not generate flashcards from these notes.", status_code=422)
        return cards[:count]

    def generate_short_answers(
        self,
        context: str,
        count: int = 5,
        difficulty: str = "Medium",
        subtypes: Optional[List[str]] = None,
        model: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        allowed = subtypes or [
            "define",
            "explain",
            "list",
            "describe",
            "differentiate",
            "compare",
            "examples",
            "scenario",
            "calculation",
        ]
        system_prompt = (
            "You are StudyBuddy AI creating short-answer exam practice questions strictly grounded in the lecture notes. "
            "Do not invent facts or formulas outside the notes. Preserve lecturer terminology. Return valid JSON."
        )
        user_prompt = f"""
Generate {count} short-answer questions strictly from the lecture notes below.
Difficulty: {difficulty}
Question styles to include: {', '.join(allowed)} (only include calculation if supported by formulas in the notes).

Return JSON:
{{
  "questions": [
    {{
      "question": "Short-answer question prompt (e.g., 'Explain...', 'Differentiate between...', 'List...')",
      "question_subtype": "one of define, explain, list, describe, differentiate, compare, examples, scenario, calculation",
      "model_answer": "Complete, accurate model answer grounded in the lecture notes",
      "keywords": ["essential keyword 1", "keyword 2", "keyword 3"],
      "difficulty": "{difficulty}",
      "topic": "Topic name",
      "source_page": 1,
      "note_id": 1
    }}
  ]
}}

LECTURE NOTES:
{context}
"""
        data = self._chat_json(system_prompt, user_prompt, model=model, temperature=0.35, max_tokens=3500)
        results = []
        for item in data.get("questions", []):
            if not isinstance(item, dict):
                continue
            q = str(item.get("question", "")).strip()
            ans = str(item.get("model_answer", "")).strip()
            if not q or not ans:
                continue
            try:
                page = max(1, int(item.get("source_page", 1)))
            except (TypeError, ValueError):
                page = 1
            kws = [str(k).strip() for k in item.get("keywords", []) if str(k).strip()]
            results.append(
                {
                    "question": q,
                    "question_subtype": str(item.get("question_subtype", "explain")).strip(),
                    "model_answer": ans,
                    "keywords": kws[:8],
                    "difficulty": str(item.get("difficulty", difficulty)).strip() or difficulty,
                    "topic": str(item.get("topic", "General")).strip() or "General",
                    "source_page": page,
                    "note_id": item.get("note_id"),
                }
            )
        if not results:
            raise GroqServiceError("Could not generate short-answer questions from these notes.", status_code=422)
        return results[:count]

    def evaluate_short_answer(
        self,
        question: str,
        student_answer: str,
        model_answer: str,
        keywords: List[str],
        source_context: str,
        max_marks: int = 5,
        model: Optional[str] = None,
    ) -> Dict[str, Any]:
        system_prompt = (
            "You are a fair, encouraging university examiner grading a student's short-answer response. "
            "CRITICAL GRADING RULES:\n"
            "1. Grade semantically based on meaning and understanding, NOT exact wording.\n"
            "2. Do NOT penalize students for using equivalent phrasing or synonyms if the concept is right.\n"
            "3. Ground evaluation strictly in the model answer and lecture notes.\n"
            "Return valid JSON."
        )
        user_prompt = f"""
Question: {question}
Model Answer: {model_answer}
Expected Key Concepts/Keywords: {', '.join(keywords)}
Maximum Marks: {max_marks}

Relevant Lecture Notes:
{source_context[:4000]}

Student's Submitted Answer:
{student_answer}

Return JSON:
{{
  "marks_awarded": number from 0 to {max_marks} (can use .5 increments),
  "max_marks": {max_marks},
  "is_correct": true if marks_awarded >= {max_marks * 0.6} else false,
  "model_answer": "{model_answer}",
  "missing_keywords": ["concepts or keywords missing from student's answer"],
  "correct_concepts": ["concepts the student explained accurately, even in different words"],
  "incorrect_statements": ["any factual errors or misconceptions in student's answer, empty list if none"],
  "suggestions": "Specific, beginner-friendly advice on how to improve the answer for full exam marks"
}}
"""
        data = self._chat_json(system_prompt, user_prompt, model=model, temperature=0.2, max_tokens=1500)
        try:
            awarded = float(data.get("marks_awarded", 0))
        except (TypeError, ValueError):
            awarded = 0.0
        awarded = max(0.0, min(float(max_marks), awarded))
        is_correct = bool(data.get("is_correct", awarded >= max_marks * 0.6))

        return {
            "marks_awarded": awarded,
            "max_marks": max_marks,
            "is_correct": is_correct,
            "model_answer": str(data.get("model_answer", model_answer)).strip() or model_answer,
            "missing_keywords": [str(x).strip() for x in data.get("missing_keywords", []) if str(x).strip()],
            "correct_concepts": [str(x).strip() for x in data.get("correct_concepts", []) if str(x).strip()],
            "incorrect_statements": [str(x).strip() for x in data.get("incorrect_statements", []) if str(x).strip()],
            "suggestions": str(data.get("suggestions", "")).strip(),
        }

    def generate_calculations(
        self,
        context: str,
        count: int = 4,
        tolerance: float = 0.05,
        model: Optional[str] = None,
    ) -> Dict[str, Any]:
        system_prompt = (
            "You are StudyBuddy AI creating numerical calculation exercises ONLY from formulas explicitly present in the lecture notes. "
            "CRITICAL RULE: Do NOT invent mathematical formulas or create calculation problems unrelated to the uploaded material. "
            "If the lecture notes are purely theoretical and contain NO mathematical formulas or numerical calculation methods, "
            "return supported=false and an empty exercises array. "
            "Double-check all arithmetic carefully! Return valid JSON."
        )
        user_prompt = f"""
Inspect the lecture notes below for explicit mathematical formulas, equations, or numerical calculation methods.

If NO formulas or numerical calculations are present in the notes, return:
{{
  "supported": false,
  "message": "No mathematical formulas or calculation methods were found in the selected lecture notes.",
  "exercises": []
}}

If formulas ARE present, generate {count} calculation exercises with varied numerical values.
Return JSON:
{{
  "supported": true,
  "message": "Generated calculation exercises from formulas found in your notes.",
  "exercises": [
    {{
      "question": "Clear word problem or calculation prompt giving all input values and requested units",
      "formula": "Exact formula from the lecture notes",
      "correct_answer": 12.5,
      "unit": "unit string (e.g. 'ms', '%', 'bytes', or '')",
      "tolerance": {tolerance},
      "steps": [
        {{
          "step_number": 1,
          "calculation": "Substitute values into formula...",
          "purpose": "Explain why this step is performed"
        }}
      ],
      "common_mistakes": [
        "Common mistake 1 (e.g., forgetting unit conversion or sign error)"
      ],
      "topic": "Topic name",
      "source_page": 1,
      "note_id": 1
    }}
  ]
}}

LECTURE NOTES:
{context}
"""
        data = self._chat_json(system_prompt, user_prompt, model=model, temperature=0.25, max_tokens=3800)
        supported = bool(data.get("supported", False))
        exercises = []
        for item in data.get("exercises", []):
            if not isinstance(item, dict):
                continue
            q = str(item.get("question", "")).strip()
            formula = str(item.get("formula", "")).strip()
            try:
                ans = float(item.get("correct_answer"))
            except (TypeError, ValueError):
                continue
            if not q or not formula:
                continue
            try:
                page = max(1, int(item.get("source_page", 1)))
            except (TypeError, ValueError):
                page = 1
            exercises.append(
                {
                    "question": q,
                    "formula": formula,
                    "correct_answer": ans,
                    "unit": str(item.get("unit", "")).strip(),
                    "tolerance": float(item.get("tolerance", tolerance) or tolerance),
                    "steps": item.get("steps", []) if isinstance(item.get("steps"), list) else [],
                    "common_mistakes": [
                        str(m).strip() for m in item.get("common_mistakes", []) if str(m).strip()
                    ],
                    "topic": str(item.get("topic", "General")).strip() or "General",
                    "source_page": page,
                    "note_id": item.get("note_id"),
                }
            )

        if not exercises:
            return {
                "supported": False,
                "message": str(
                    data.get(
                        "message",
                        "No mathematical formulas or numerical calculation exercises were detected in these lecture notes.",
                    )
                ),
                "exercises": [],
            }

        return {
            "supported": supported or len(exercises) > 0,
            "message": str(data.get("message", "Calculation exercises ready.")),
            "exercises": exercises[:count],
        }
