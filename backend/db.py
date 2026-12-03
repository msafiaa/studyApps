import os
import sqlite3
from contextlib import contextmanager
from pathlib import Path
from config import Config


_INITIALIZED_DBS = set()


def get_db_path() -> str:
    return os.environ.get("STUDYBUDDY_DB_PATH", Config.DATABASE_PATH)


def ensure_directories():
    db_path = Path(get_db_path())
    db_path.parent.mkdir(parents=True, exist_ok=True)
    Path(Config.UPLOAD_FOLDER).mkdir(parents=True, exist_ok=True)


def _open_raw_connection() -> sqlite3.Connection:
    ensure_directories()
    conn = sqlite3.connect(get_db_path(), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


def get_connection() -> sqlite3.Connection:
    db_path_str = get_db_path()
    if db_path_str not in _INITIALIZED_DBS or not Path(db_path_str).exists():
        init_db()
    return _open_raw_connection()


@contextmanager
def db_session():
    conn = get_connection()
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db():
    ensure_directories()
    db_path_str = get_db_path()
    conn = _open_raw_connection()
    try:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS notes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                title TEXT NOT NULL,
                filename TEXT NOT NULL,
                stored_filename TEXT NOT NULL,
                file_type TEXT NOT NULL,
                subject TEXT DEFAULT 'General',
                chapter TEXT DEFAULT '',
                topic TEXT DEFAULT 'General',
                page_count INTEGER DEFAULT 1,
                summary TEXT DEFAULT '',
                key_concepts_json TEXT DEFAULT '[]',
                has_formulas INTEGER DEFAULT 0,
                formulas_json TEXT DEFAULT '[]',
                extracted_text TEXT DEFAULT '',
                created_at TEXT DEFAULT (datetime('now'))
            );

            CREATE TABLE IF NOT EXISTS note_pages (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                note_id INTEGER NOT NULL,
                page_number INTEGER NOT NULL,
                content TEXT NOT NULL,
                FOREIGN KEY (note_id) REFERENCES notes(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS questions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                note_id INTEGER NOT NULL,
                question_type TEXT NOT NULL,
                question_subtype TEXT DEFAULT '',
                difficulty TEXT DEFAULT 'Medium',
                topic TEXT DEFAULT 'General',
                source_page INTEGER DEFAULT 1,
                question_text TEXT NOT NULL,
                options_json TEXT DEFAULT '{}',
                correct_answer TEXT NOT NULL,
                explanations_json TEXT DEFAULT '{}',
                simple_explanation TEXT DEFAULT '',
                keywords_json TEXT DEFAULT '[]',
                model_answer TEXT DEFAULT '',
                formula TEXT DEFAULT '',
                tolerance REAL DEFAULT 0.05,
                steps_json TEXT DEFAULT '[]',
                common_mistakes_json TEXT DEFAULT '[]',
                created_at TEXT DEFAULT (datetime('now')),
                FOREIGN KEY (note_id) REFERENCES notes(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS flashcards (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                note_id INTEGER NOT NULL,
                topic TEXT DEFAULT 'General',
                source_page INTEGER DEFAULT 1,
                front TEXT NOT NULL,
                definition TEXT NOT NULL,
                explanation TEXT DEFAULT '',
                example TEXT DEFAULT '',
                status TEXT DEFAULT 'unseen',
                review_count INTEGER DEFAULT 0,
                last_reviewed_at TEXT,
                created_at TEXT DEFAULT (datetime('now')),
                FOREIGN KEY (note_id) REFERENCES notes(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS practice_sessions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                mode TEXT NOT NULL,
                title TEXT DEFAULT '',
                difficulty TEXT DEFAULT 'Mixed',
                total_questions INTEGER DEFAULT 0,
                correct_count INTEGER DEFAULT 0,
                score_percent REAL DEFAULT 0.0,
                duration_seconds INTEGER DEFAULT 0,
                time_limit_seconds INTEGER DEFAULT 0,
                status TEXT DEFAULT 'in_progress',
                config_json TEXT DEFAULT '{}',
                created_at TEXT DEFAULT (datetime('now')),
                completed_at TEXT
            );

            CREATE TABLE IF NOT EXISTS practice_attempts (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                session_id INTEGER,
                question_id INTEGER,
                note_id INTEGER,
                topic TEXT DEFAULT 'General',
                difficulty TEXT DEFAULT 'Medium',
                question_type TEXT NOT NULL,
                user_answer TEXT DEFAULT '',
                is_correct INTEGER DEFAULT 0,
                score_awarded REAL DEFAULT 0.0,
                max_score REAL DEFAULT 1.0,
                ai_feedback_json TEXT DEFAULT '{}',
                created_at TEXT DEFAULT (datetime('now')),
                FOREIGN KEY (session_id) REFERENCES practice_sessions(id) ON DELETE CASCADE,
                FOREIGN KEY (question_id) REFERENCES questions(id) ON DELETE SET NULL,
                FOREIGN KEY (note_id) REFERENCES notes(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS mistakes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                question_id INTEGER UNIQUE,
                note_id INTEGER,
                topic TEXT DEFAULT 'General',
                source_page INTEGER DEFAULT 1,
                question_type TEXT NOT NULL,
                question_text TEXT NOT NULL,
                user_answer TEXT DEFAULT '',
                correct_answer TEXT NOT NULL,
                explanation TEXT DEFAULT '',
                incorrect_count INTEGER DEFAULT 1,
                resolved INTEGER DEFAULT 0,
                last_attempted_at TEXT DEFAULT (datetime('now')),
                created_at TEXT DEFAULT (datetime('now')),
                FOREIGN KEY (question_id) REFERENCES questions(id) ON DELETE CASCADE,
                FOREIGN KEY (note_id) REFERENCES notes(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS app_settings (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL
            );
            """
        )

        defaults = {
            "groq_model": Config.GROQ_MODEL,
            "default_tolerance": "0.05",
            "default_question_count": "10",
            "default_exam_minutes": "20",
        }
        for key, value in defaults.items():
            conn.execute(
                "INSERT OR IGNORE INTO app_settings (key, value) VALUES (?, ?)",
                (key, value),
            )

        # Migrate deprecated Groq model IDs if present in existing local DBs
        conn.execute(
            "UPDATE app_settings SET value = 'openai/gpt-oss-120b' WHERE key = 'groq_model' AND value = 'llama-3.3-70b-versatile'"
        )
        conn.execute(
            "UPDATE app_settings SET value = 'openai/gpt-oss-20b' WHERE key = 'groq_model' AND value = 'llama-3.1-8b-instant'"
        )
        conn.commit()
        _INITIALIZED_DBS.add(db_path_str)
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()
