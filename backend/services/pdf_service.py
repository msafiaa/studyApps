import re
from pathlib import Path
from typing import Dict, List, Tuple
import fitz  # PyMuPDF

try:
    from docx import Document as DocxDocument
except ImportError:  # pragma: no cover
    DocxDocument = None


FORMULA_HINT_REGEX = re.compile(
    r"(=|\\frac|\\sum|\\int|±|≤|≥|≈|√|\^2|\^3|∑|∫|Δ|λ|μ|σ|θ|α|β|π|×|÷|\bformula\b|\bequation\b|\bcalculate\b)",
    re.IGNORECASE,
)


def paginate_text(raw_text: str, page_char_limit: int = 2500) -> Tuple[List[Dict], str]:
    """Split raw text into logical pages at paragraph boundaries."""
    raw = (raw_text or "").strip()
    if not raw:
        return [{"page_number": 1, "content": ""}], ""

    paragraphs = [p.strip() for p in raw.split("\n\n") if p.strip()]
    if not paragraphs:
        paragraphs = [raw]

    pages: List[Dict] = []
    current: List[str] = []
    current_len = 0
    page_num = 1
    for para in paragraphs:
        if current and current_len + len(para) > page_char_limit:
            pages.append({"page_number": page_num, "content": "\n\n".join(current).strip()})
            page_num += 1
            current = [para]
            current_len = len(para)
        else:
            current.append(para)
            current_len += len(para)
    if current:
        pages.append({"page_number": page_num, "content": "\n\n".join(current).strip()})

    full_text = "\n\n".join(
        f"--- Page {p['page_number']} ---\n{p['content']}" for p in pages if p["content"].strip()
    )
    return pages, full_text


def extract_document_pages(file_path: str, file_type: str) -> Tuple[List[Dict], str]:
    """
    Extract text page-by-page from PDF, TXT, MD, or DOCX files.
    Returns (pages_list, full_text) where each page is {"page_number": int, "content": str}.
    """
    ext = file_type.lower().lstrip(".")
    pages: List[Dict] = []

    if ext == "pdf":
        doc = fitz.open(file_path)
        try:
            for idx, page in enumerate(doc, start=1):
                text = (page.get_text("text") or "").strip()
                if text:
                    pages.append({"page_number": idx, "content": text})
                else:
                    pages.append(
                        {
                            "page_number": idx,
                            "content": "[Page contains no extractable text — possibly scanned image or blank slide]",
                        }
                    )
        finally:
            doc.close()

    elif ext in {"txt", "md"}:
        raw = Path(file_path).read_text(encoding="utf-8", errors="replace").strip()
        return paginate_text(raw)

    elif ext == "docx":
        if DocxDocument is None:
            raise ValueError("DOCX support is unavailable because python-docx is not installed.")
        doc = DocxDocument(file_path)
        paragraphs = [p.text.strip() for p in doc.paragraphs if p.text and p.text.strip()]
        return paginate_text("\n\n".join(paragraphs))
    else:
        raise ValueError(f"Unsupported file format: .{ext}")

    if not pages:
        pages = [{"page_number": 1, "content": ""}]

    full_text = "\n\n".join(
        f"--- Page {p['page_number']} ---\n{p['content']}" for p in pages if p["content"].strip()
    )
    return pages, full_text


def detect_formula_hints(text: str) -> bool:
    """Quick heuristic check for mathematical equations or calculation content."""
    if not text:
        return False
    matches = FORMULA_HINT_REGEX.findall(text)
    return len(matches) >= 2


def build_grounded_context(notes_with_pages: List[Dict], max_chars: int = 22000) -> str:
    """
    Build a concise, page-labeled context string from one or more notes
    so Groq prompts preserve exact terminology and page numbers.
    """
    if not notes_with_pages:
        return ""

    chunks: List[str] = []
    total_chars = 0
    per_note_budget = max(3000, max_chars // max(1, len(notes_with_pages)))

    for note in notes_with_pages:
        header = (
            f"=== NOTE ID: {note['id']} | TITLE: {note['title']} | "
            f"SUBJECT: {note.get('subject', 'General')} | TOPIC: {note.get('topic', 'General')} ==="
        )
        chunks.append(header)
        total_chars += len(header)
        note_chars = 0

        for page in note.get("pages", []):
            content = (page.get("content") or "").strip()
            if not content or content.startswith("[Page contains no extractable text"):
                continue
            page_block = f"[Note {note['id']} | Page {page['page_number']}]\n{content}"
            if note_chars + len(page_block) > per_note_budget:
                remaining = per_note_budget - note_chars
                if remaining > 250:
                    chunks.append(page_block[:remaining] + "...")
                    total_chars += remaining
                break
            chunks.append(page_block)
            note_chars += len(page_block)
            total_chars += len(page_block)
            if total_chars >= max_chars:
                break
        if total_chars >= max_chars:
            break

    return "\n\n".join(chunks)
