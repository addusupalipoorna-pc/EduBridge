import os
import re
import secrets
import sqlite3
import threading
import time
from contextlib import contextmanager
from pathlib import Path
from typing import Any, Iterable, Optional
from urllib.parse import quote_plus

BASE_DIR = Path(__file__).resolve().parent.parent
DB_PATH = os.getenv("DB_PATH") or str(BASE_DIR / "edubridge.sqlite")

_local = threading.local()
_schema_lock = threading.Lock()
_initialized = False
_pg_engine = None


def _build_postgres_url() -> Optional[str]:
    explicit_url = (os.getenv("DATABASE_URL") or "").strip()
    if explicit_url and explicit_url.lower().startswith(("postgres://", "postgresql://", "postgresql+")):
        if explicit_url.startswith("postgres://"):
            explicit_url = "postgresql+psycopg://" + explicit_url[len("postgres://") :]
        elif explicit_url.startswith("postgresql://"):
            explicit_url = "postgresql+psycopg://" + explicit_url[len("postgresql://") :]
        return explicit_url

    cloud_sql_conn = (os.getenv("CLOUD_SQL_CONNECTION_NAME") or "").strip()
    if cloud_sql_conn:
        db_name = (os.getenv("CLOUD_SQL_DB_NAME") or "edubridge").strip()
        db_user = (os.getenv("CLOUD_SQL_USER") or "edubridge_app").strip()
        db_pass = (os.getenv("CLOUD_SQL_PASSWORD") or "").strip()
        return f"postgresql+psycopg://{quote_plus(db_user)}:{quote_plus(db_pass)}@/{db_name}?host=/cloudsql/{cloud_sql_conn}"

    return None


def get_db_backend_info() -> dict[str, Any]:
    pg_url = _build_postgres_url()
    if pg_url:
        return {"dialect": "postgresql", "cloudSql": bool(os.getenv("CLOUD_SQL_CONNECTION_NAME")), "localSqlite": False}
    return {"dialect": "sqlite", "cloudSql": False, "localSqlite": True, "path": DB_PATH}


def _translate_sql_for_postgres(sql: str, params: tuple[Any, ...] | list[Any]) -> tuple[str, dict[str, Any]]:
    """
    Translates SQLite-style `?` positional placeholders and SQLite date helpers
    (`datetime('now')`, `date('now')`, `datetime('now', '-N days')`) to SQLAlchemy
    named parameters and standard ANSI PostgreSQL expressions without touching literals.
    """
    out_sql = re.sub(
        r"datetime\(\s*'now'\s*,\s*'-\s*(\d+)\s+days'\s*\)",
        r"(CURRENT_TIMESTAMP - INTERVAL '\1 days')",
        sql,
        flags=re.IGNORECASE,
    )
    out_sql = re.sub(r"datetime\(\s*'now'\s*\)", "CURRENT_TIMESTAMP", out_sql, flags=re.IGNORECASE)
    out_sql = re.sub(r"date\(\s*'now'\s*\)", "CURRENT_DATE", out_sql, flags=re.IGNORECASE)

    # Replace `?` placeholders outside single-quoted string literals
    parts: list[str] = []
    bind_params: dict[str, Any] = {}
    p_idx = 0
    in_quote = False
    i = 0
    while i < len(out_sql):
        ch = out_sql[i]
        if ch == "'":
            in_quote = not in_quote
            parts.append(ch)
        elif ch == "?" and not in_quote:
            key = f"p_{p_idx}"
            parts.append(f":{key}")
            bind_params[key] = params[p_idx] if p_idx < len(params) else None
            p_idx += 1
        else:
            parts.append(ch)
        i += 1
    return "".join(parts), bind_params


def _translate_ddl_for_postgres(ddl_script: str) -> list[str]:
    ddl = re.sub(r"\bREAL\b", "DOUBLE PRECISION", ddl_script)
    ddl = re.sub(r"datetime\(\s*'now'\s*\)", "CURRENT_TIMESTAMP", ddl, flags=re.IGNORECASE)
    ddl = re.sub(r"date\(\s*'now'\s*\)", "CURRENT_DATE", ddl, flags=re.IGNORECASE)
    return [stmt.strip() for stmt in ddl.split(";") if stmt.strip()]


class _PgResultAdapter:
    def __init__(self, result):
        self._res = result
        self.rowcount = getattr(result, "rowcount", 0) or 0

    def fetchall(self) -> list[dict[str, Any]]:
        return [dict(r._mapping) for r in self._res.fetchall()]

    def fetchone(self) -> Optional[dict[str, Any]]:
        row = self._res.fetchone()
        return dict(row._mapping) if row is not None else None


class _PgConnectionProxy:
    def __init__(self, sa_conn):
        self._conn = sa_conn

    def execute(self, sql: str, params: tuple[Any, ...] | list[Any] = ()):
        from sqlalchemy import text

        pg_sql, named_params = _translate_sql_for_postgres(sql, params)
        res = self._conn.execute(text(pg_sql), named_params)
        return _PgResultAdapter(res)

    def commit(self) -> None:
        self._conn.commit()

    def rollback(self) -> None:
        self._conn.rollback()


def _get_pg_engine():
    global _pg_engine
    if _pg_engine is None:
        from sqlalchemy import create_engine

        pg_url = _build_postgres_url()
        if not pg_url:
            return None
        _pg_engine = create_engine(
            pg_url,
            pool_size=5,
            max_overflow=5,
            pool_timeout=10,
            pool_pre_ping=True,
            connect_args={"connect_timeout": 10},
        )
    return _pg_engine


def new_id(prefix: str = "") -> str:
    token = secrets.token_urlsafe(12)
    return f"{prefix}{token}" if prefix else token


def _configure_connection(conn: sqlite3.Connection) -> sqlite3.Connection:
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode = WAL;")
    conn.execute("PRAGMA foreign_keys = ON;")
    conn.execute("PRAGMA busy_timeout = 10000;")
    return conn


def get_db():
    if _build_postgres_url():
        conn = getattr(_local, "pg_conn", None)
        if conn is None or getattr(conn._conn, "closed", False):
            engine = _get_pg_engine()
            conn = _PgConnectionProxy(engine.connect())
            _local.pg_conn = conn
        return conn

    conn = getattr(_local, "conn", None)
    if conn is None:
        conn = _configure_connection(sqlite3.connect(DB_PATH, timeout=15.0, check_same_thread=False))
        _local.conn = conn
    return conn


def rows_to_dicts(rows: Iterable[Any]) -> list[dict[str, Any]]:
    return [dict(r) for r in rows]


def query_all(sql: str, params: tuple[Any, ...] | list[Any] = ()) -> list[dict[str, Any]]:
    cur = get_db().execute(sql, params)
    return [dict(r) for r in cur.fetchall()]


def query_one(sql: str, params: tuple[Any, ...] | list[Any] = ()) -> Optional[dict[str, Any]]:
    cur = get_db().execute(sql, params)
    row = cur.fetchone()
    return dict(row) if row is not None else None


def execute_sql(sql: str, params: tuple[Any, ...] | list[Any] = (), commit: bool = True) -> int:
    conn = get_db()
    try:
        cur = conn.execute(sql, params)
        if commit:
            conn.commit()
        return cur.rowcount
    except Exception:
        try:
            conn.rollback()
        except Exception:
            pass
        raise


def close_thread_db() -> None:
    conn = getattr(_local, "conn", None)
    if conn is not None:
        try:
            if getattr(conn, "in_transaction", False):
                conn.rollback()
        except Exception:
            pass
    pg_conn = getattr(_local, "pg_conn", None)
    if pg_conn is not None:
        try:
            pg_conn.rollback()
        except Exception:
            pass


@contextmanager
def transaction():
    conn = get_db()
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise


def check_db_health() -> dict[str, Any]:
    info = get_db_backend_info()
    t0 = time.time()
    try:
        query_one("SELECT 1 as ok")
        return {
            **info,
            "status": "CONNECTED",
            "healthy": True,
            "latencyMs": round((time.time() - t0) * 1000, 2),
        }
    except Exception as exc:
        return {
            **info,
            "status": "SERVICE UNAVAILABLE",
            "healthy": False,
            "error": str(exc)[:160],
        }


def init_db() -> None:
    global _initialized
    with _schema_lock:
        if _initialized:
            return
        if _build_postgres_url():
            _init_postgres_schema()
            _initialized = True
            return
        conn = get_db()
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (
              id TEXT PRIMARY KEY,
              name TEXT NOT NULL,
              email TEXT UNIQUE NOT NULL,
              password_hash TEXT NOT NULL,
              role TEXT NOT NULL DEFAULT 'student',
              preferred_language TEXT NOT NULL DEFAULT 'en',
              skill_level TEXT NOT NULL DEFAULT 'beginner',
              career_goal TEXT,
              daily_time_minutes INTEGER DEFAULT 30,
              xp INTEGER NOT NULL DEFAULT 0,
              streak INTEGER NOT NULL DEFAULT 0,
              oauth_provider TEXT DEFAULT 'local',
              oauth_id TEXT,
              oauth_access_token TEXT,
              avatar_url TEXT,
              github_username TEXT,
              created_at TEXT NOT NULL DEFAULT (datetime('now'))
            );
            """
        )

        user_cols = [r["name"] for r in conn.execute("PRAGMA table_info(users)").fetchall()]
        migrations = [
            ("oauth_provider", "ALTER TABLE users ADD COLUMN oauth_provider TEXT DEFAULT 'local'"),
            ("oauth_id", "ALTER TABLE users ADD COLUMN oauth_id TEXT"),
            ("oauth_access_token", "ALTER TABLE users ADD COLUMN oauth_access_token TEXT"),
            ("avatar_url", "ALTER TABLE users ADD COLUMN avatar_url TEXT"),
            ("github_username", "ALTER TABLE users ADD COLUMN github_username TEXT"),
            ("phone", "ALTER TABLE users ADD COLUMN phone TEXT DEFAULT '+91 98765 43210'"),
            ("preferred_study_time", "ALTER TABLE users ADD COLUMN preferred_study_time TEXT DEFAULT '19:00'"),
            ("weekly_goal_minutes", "ALTER TABLE users ADD COLUMN weekly_goal_minutes INTEGER DEFAULT 300"),
        ]
        for col, stmt in migrations:
            if col not in user_cols:
                conn.execute(stmt)

        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS otps (
              id TEXT PRIMARY KEY,
              identifier TEXT NOT NULL,
              phone TEXT,
              code TEXT NOT NULL,
              expires_at INTEGER NOT NULL,
              created_at TEXT NOT NULL DEFAULT (datetime('now'))
            );

            CREATE TABLE IF NOT EXISTS topics (
              id TEXT PRIMARY KEY,
              subject TEXT NOT NULL,
              module TEXT NOT NULL,
              title TEXT NOT NULL,
              order_index INTEGER NOT NULL,
              description TEXT,
              youtube_url TEXT
            );

            CREATE TABLE IF NOT EXISTS concepts (
              id TEXT PRIMARY KEY,
              topic_id TEXT NOT NULL REFERENCES topics(id),
              title TEXT NOT NULL,
              description TEXT,
              starter_code TEXT
            );

            CREATE TABLE IF NOT EXISTS source_documents (
              id TEXT PRIMARY KEY,
              title TEXT NOT NULL,
              author_org TEXT NOT NULL,
              subject TEXT NOT NULL,
              topic_id TEXT REFERENCES topics(id),
              language TEXT NOT NULL DEFAULT 'en',
              license TEXT,
              url TEXT,
              section TEXT
            );

            CREATE TABLE IF NOT EXISTS source_chunks (
              id TEXT PRIMARY KEY,
              source_id TEXT NOT NULL REFERENCES source_documents(id),
              concept_id TEXT REFERENCES concepts(id),
              topic_id TEXT REFERENCES topics(id),
              language TEXT NOT NULL DEFAULT 'en',
              level TEXT NOT NULL DEFAULT 'beginner',
              content TEXT NOT NULL,
              keywords TEXT
            );

            CREATE TABLE IF NOT EXISTS practice_questions (
              id TEXT PRIMARY KEY,
              topic_id TEXT NOT NULL REFERENCES topics(id),
              concept_id TEXT NOT NULL REFERENCES concepts(id),
              difficulty TEXT NOT NULL DEFAULT 'easy',
              level_order INTEGER NOT NULL DEFAULT 1,
              prompt TEXT NOT NULL,
              choices TEXT NOT NULL,
              correct_answer TEXT NOT NULL,
              explanation TEXT
            );

            CREATE TABLE IF NOT EXISTS practice_attempts (
              id TEXT PRIMARY KEY,
              user_id TEXT NOT NULL REFERENCES users(id),
              question_id TEXT NOT NULL REFERENCES practice_questions(id),
              topic_id TEXT NOT NULL REFERENCES topics(id),
              concept_id TEXT NOT NULL REFERENCES concepts(id),
              selected_answer TEXT,
              is_correct INTEGER NOT NULL,
              time_taken_seconds INTEGER,
              created_at TEXT NOT NULL DEFAULT (datetime('now'))
            );

            CREATE TABLE IF NOT EXISTS mastery (
              id TEXT PRIMARY KEY,
              user_id TEXT NOT NULL REFERENCES users(id),
              topic_id TEXT NOT NULL REFERENCES topics(id),
              content_completed INTEGER NOT NULL DEFAULT 0,
              video_progress_pct INTEGER NOT NULL DEFAULT 0,
              practiced_pct INTEGER NOT NULL DEFAULT 0,
              practice_accuracy_pct INTEGER NOT NULL DEFAULT 0,
              mastery_status TEXT NOT NULL DEFAULT 'not_started',
              mastery_score INTEGER NOT NULL DEFAULT 0,
              updated_at TEXT NOT NULL DEFAULT (datetime('now')),
              UNIQUE(user_id, topic_id)
            );

            CREATE TABLE IF NOT EXISTS learning_gaps (
              id TEXT PRIMARY KEY,
              user_id TEXT NOT NULL REFERENCES users(id),
              topic_id TEXT NOT NULL REFERENCES topics(id),
              concept_id TEXT NOT NULL REFERENCES concepts(id),
              severity TEXT NOT NULL DEFAULT 'medium',
              confidence TEXT NOT NULL DEFAULT 'medium',
              wrong_count INTEGER NOT NULL DEFAULT 0,
              attempt_count INTEGER NOT NULL DEFAULT 0,
              evidence_summary TEXT,
              recommended_actions TEXT,
              status TEXT NOT NULL DEFAULT 'active',
              created_at TEXT NOT NULL DEFAULT (datetime('now')),
              updated_at TEXT NOT NULL DEFAULT (datetime('now')),
              UNIQUE(user_id, concept_id)
            );

            CREATE TABLE IF NOT EXISTS ai_conversations (
              id TEXT PRIMARY KEY,
              user_id TEXT NOT NULL REFERENCES users(id),
              topic_id TEXT REFERENCES topics(id),
              concept_id TEXT REFERENCES concepts(id),
              role TEXT NOT NULL,
              message TEXT NOT NULL,
              language TEXT NOT NULL DEFAULT 'en',
              action TEXT,
              sources_json TEXT,
              grounded INTEGER NOT NULL DEFAULT 0,
              created_at TEXT NOT NULL DEFAULT (datetime('now'))
            );

            CREATE TABLE IF NOT EXISTS roadmap_nodes (
              id TEXT PRIMARY KEY,
              user_id TEXT NOT NULL REFERENCES users(id),
              topic_id TEXT NOT NULL REFERENCES topics(id),
              status TEXT NOT NULL DEFAULT 'locked',
              order_index INTEGER NOT NULL,
              UNIQUE(user_id, topic_id)
            );

            CREATE TABLE IF NOT EXISTS teacher_students (
              id TEXT PRIMARY KEY,
              teacher_id TEXT NOT NULL REFERENCES users(id),
              student_id TEXT NOT NULL REFERENCES users(id),
              UNIQUE(teacher_id, student_id)
            );

            CREATE TABLE IF NOT EXISTS user_badges (
              id TEXT PRIMARY KEY,
              user_id TEXT NOT NULL REFERENCES users(id),
              badge_id TEXT NOT NULL,
              title TEXT NOT NULL,
              category TEXT NOT NULL,
              rarity TEXT NOT NULL DEFAULT 'rare',
              icon TEXT NOT NULL,
              description TEXT NOT NULL,
              xp_reward INTEGER NOT NULL DEFAULT 50,
              unlocked_at TEXT NOT NULL DEFAULT (datetime('now')),
              UNIQUE(user_id, badge_id)
            );

            CREATE TABLE IF NOT EXISTS subjects (
              id TEXT PRIMARY KEY,
              user_id TEXT NOT NULL REFERENCES users(id),
              name TEXT NOT NULL,
              description TEXT,
              color TEXT NOT NULL DEFAULT '#8B6BFF',
              icon TEXT NOT NULL DEFAULT '📘',
              created_at TEXT NOT NULL DEFAULT (datetime('now'))
            );

            CREATE TABLE IF NOT EXISTS chapters (
              id TEXT PRIMARY KEY,
              user_id TEXT NOT NULL REFERENCES users(id),
              subject_id TEXT NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
              title TEXT NOT NULL,
              order_index INTEGER NOT NULL DEFAULT 0,
              description TEXT,
              created_at TEXT NOT NULL DEFAULT (datetime('now'))
            );

            CREATE TABLE IF NOT EXISTS study_topics (
              id TEXT PRIMARY KEY,
              user_id TEXT NOT NULL REFERENCES users(id),
              subject_id TEXT NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
              chapter_id TEXT REFERENCES chapters(id) ON DELETE SET NULL,
              linked_topic_id TEXT REFERENCES topics(id),
              title TEXT NOT NULL,
              difficulty TEXT NOT NULL DEFAULT 'medium',
              confidence_level INTEGER NOT NULL DEFAULT 3,
              status TEXT NOT NULL DEFAULT 'learning',
              total_study_minutes INTEGER NOT NULL DEFAULT 0,
              revision_count INTEGER NOT NULL DEFAULT 0,
              last_studied_at TEXT,
              next_revision_at TEXT,
              notes TEXT,
              created_at TEXT NOT NULL DEFAULT (datetime('now')),
              updated_at TEXT NOT NULL DEFAULT (datetime('now'))
            );

            CREATE TABLE IF NOT EXISTS study_sessions (
              id TEXT PRIMARY KEY,
              user_id TEXT NOT NULL REFERENCES users(id),
              study_topic_id TEXT NOT NULL REFERENCES study_topics(id) ON DELETE CASCADE,
              subject_id TEXT NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
              duration_minutes INTEGER NOT NULL DEFAULT 25,
              confidence_level INTEGER NOT NULL DEFAULT 3,
              difficulty TEXT NOT NULL DEFAULT 'medium',
              session_type TEXT NOT NULL DEFAULT 'study',
              notes TEXT,
              studied_at TEXT NOT NULL DEFAULT (datetime('now'))
            );

            CREATE TABLE IF NOT EXISTS revision_tasks (
              id TEXT PRIMARY KEY,
              user_id TEXT NOT NULL REFERENCES users(id),
              study_topic_id TEXT REFERENCES study_topics(id) ON DELETE CASCADE,
              title TEXT NOT NULL,
              subject_name TEXT,
              scheduled_date TEXT NOT NULL,
              estimated_minutes INTEGER NOT NULL DEFAULT 20,
              priority TEXT NOT NULL DEFAULT 'medium',
              status TEXT NOT NULL DEFAULT 'pending',
              interval_days INTEGER NOT NULL DEFAULT 1,
              ease_factor REAL NOT NULL DEFAULT 2.5,
              retention_at_schedule REAL,
              reason TEXT,
              completed_at TEXT,
              created_at TEXT NOT NULL DEFAULT (datetime('now'))
            );

            CREATE TABLE IF NOT EXISTS retention_predictions (
              id TEXT PRIMARY KEY,
              user_id TEXT NOT NULL REFERENCES users(id),
              study_topic_id TEXT REFERENCES study_topics(id) ON DELETE CASCADE,
              topic_title TEXT NOT NULL,
              baseline_retention_pct REAL NOT NULL,
              ml_retention_pct REAL NOT NULL,
              blended_retention_pct REAL NOT NULL,
              risk_category TEXT NOT NULL,
              recommended_revision_date TEXT NOT NULL,
              reasons_json TEXT NOT NULL,
              model_metrics_json TEXT,
              created_at TEXT NOT NULL DEFAULT (datetime('now'))
            );

            CREATE TABLE IF NOT EXISTS ai_quizzes (
              id TEXT PRIMARY KEY,
              user_id TEXT NOT NULL REFERENCES users(id),
              subject TEXT NOT NULL,
              chapter TEXT,
              topic TEXT NOT NULL,
              difficulty TEXT NOT NULL DEFAULT 'medium',
              question_count INTEGER NOT NULL DEFAULT 5,
              questions_json TEXT NOT NULL,
              source_type TEXT NOT NULL DEFAULT 'topic',
              pdf_document_id TEXT,
              ai_provider TEXT NOT NULL DEFAULT 'grounded-fallback',
              created_at TEXT NOT NULL DEFAULT (datetime('now'))
            );

            CREATE TABLE IF NOT EXISTS ai_quiz_attempts (
              id TEXT PRIMARY KEY,
              user_id TEXT NOT NULL REFERENCES users(id),
              quiz_id TEXT NOT NULL REFERENCES ai_quizzes(id) ON DELETE CASCADE,
              study_topic_id TEXT REFERENCES study_topics(id) ON DELETE SET NULL,
              answers_json TEXT NOT NULL,
              score_pct INTEGER NOT NULL,
              correct_count INTEGER NOT NULL,
              total_count INTEGER NOT NULL,
              time_taken_seconds INTEGER DEFAULT 0,
              weak_concepts_json TEXT,
              created_at TEXT NOT NULL DEFAULT (datetime('now'))
            );

            CREATE TABLE IF NOT EXISTS pdf_documents (
              id TEXT PRIMARY KEY,
              user_id TEXT NOT NULL REFERENCES users(id),
              filename TEXT NOT NULL,
              original_name TEXT NOT NULL,
              file_size INTEGER NOT NULL,
              page_count INTEGER NOT NULL DEFAULT 1,
              extracted_text_len INTEGER NOT NULL DEFAULT 0,
              summary TEXT,
              key_concepts_json TEXT,
              concept_details_json TEXT,
              status TEXT NOT NULL DEFAULT 'ready',
              created_at TEXT NOT NULL DEFAULT (datetime('now'))
            );

            CREATE TABLE IF NOT EXISTS pdf_chunks (
              id TEXT PRIMARY KEY,
              document_id TEXT NOT NULL REFERENCES pdf_documents(id) ON DELETE CASCADE,
              user_id TEXT NOT NULL REFERENCES users(id),
              chunk_index INTEGER NOT NULL,
              page_number INTEGER NOT NULL DEFAULT 1,
              content TEXT NOT NULL,
              embedding_json TEXT
            );

            CREATE TABLE IF NOT EXISTS flashcards (
              id TEXT PRIMARY KEY,
              user_id TEXT NOT NULL REFERENCES users(id),
              document_id TEXT REFERENCES pdf_documents(id) ON DELETE CASCADE,
              study_topic_id TEXT REFERENCES study_topics(id) ON DELETE SET NULL,
              topic_title TEXT NOT NULL,
              front TEXT NOT NULL,
              back TEXT NOT NULL,
              difficulty TEXT NOT NULL DEFAULT 'medium',
              ease_factor REAL NOT NULL DEFAULT 2.5,
              interval_days INTEGER NOT NULL DEFAULT 1,
              next_review_at TEXT NOT NULL DEFAULT (date('now')),
              review_count INTEGER NOT NULL DEFAULT 0,
              created_at TEXT NOT NULL DEFAULT (datetime('now'))
            );

            CREATE TABLE IF NOT EXISTS ai_chat_sessions (
              id TEXT PRIMARY KEY,
              user_id TEXT NOT NULL REFERENCES users(id),
              title TEXT NOT NULL DEFAULT 'New Study Chat',
              topic_id TEXT,
              language TEXT NOT NULL DEFAULT 'en',
              created_at TEXT NOT NULL DEFAULT (datetime('now')),
              updated_at TEXT NOT NULL DEFAULT (datetime('now'))
            );

            CREATE TABLE IF NOT EXISTS notifications (
              id TEXT PRIMARY KEY,
              user_id TEXT NOT NULL REFERENCES users(id),
              type TEXT NOT NULL DEFAULT 'info',
              title TEXT NOT NULL,
              message TEXT NOT NULL,
              action_url TEXT,
              is_read INTEGER NOT NULL DEFAULT 0,
              created_at TEXT NOT NULL DEFAULT (datetime('now'))
            );

            -- ═══ DELAYED RECALL ASSESSMENTS (PHASE 4) ════════════════════════════
            CREATE TABLE IF NOT EXISTS recall_assessments (
              id TEXT PRIMARY KEY,
              user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
              study_topic_id TEXT NOT NULL REFERENCES study_topics(id) ON DELETE CASCADE,
              interval_day INTEGER NOT NULL DEFAULT 1, -- 1 | 3 | 7 | 14 | 30
              scheduled_date TEXT NOT NULL,
              status TEXT NOT NULL DEFAULT 'pending', -- pending | completed | skipped
              questions_json TEXT,
              answers_json TEXT,
              recall_score_pct REAL,
              previous_score_pct REAL,
              time_taken_seconds INTEGER DEFAULT 0,
              strategy_type TEXT DEFAULT 'adaptive_spaced', -- adaptive_spaced | fixed_interval
              completed_at TEXT,
              created_at TEXT NOT NULL DEFAULT (datetime('now'))
            );

            -- ═══ STUDY-TOPIC LEARNING GAPS (PHASE 9) ═════════════════════════════
            CREATE TABLE IF NOT EXISTS study_learning_gaps (
              id TEXT PRIMARY KEY,
              user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
              study_topic_id TEXT REFERENCES study_topics(id) ON DELETE CASCADE,
              subject_name TEXT,
              topic_title TEXT NOT NULL,
              gap_tier TEXT NOT NULL DEFAULT 'weak', -- strong | average | weak | critical
              severity TEXT NOT NULL DEFAULT 'medium', -- low | medium | high | critical
              retention_pct REAL DEFAULT 0,
              quiz_avg_pct REAL,
              score_trend REAL DEFAULT 0,
              weak_concepts_json TEXT,
              prerequisite_gaps_json TEXT,
              suggested_actions_json TEXT,
              ai_explanation TEXT,
              status TEXT NOT NULL DEFAULT 'active',
              updated_at TEXT NOT NULL DEFAULT (datetime('now')),
              created_at TEXT NOT NULL DEFAULT (datetime('now'))
            );

            -- ═══ AI RECOMMENDATIONS & MODEL VERSIONS (PHASE 5, 7, 12) ════════════
            CREATE TABLE IF NOT EXISTS ai_recommendations (
              id TEXT PRIMARY KEY,
              user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
              study_topic_id TEXT REFERENCES study_topics(id) ON DELETE CASCADE,
              category TEXT NOT NULL DEFAULT 'revision', -- revision | gap | strategy | recall
              priority TEXT NOT NULL DEFAULT 'medium',
              title TEXT NOT NULL,
              recommendation_text TEXT NOT NULL,
              reason TEXT,
              ai_provider TEXT,
              is_live_ai INTEGER NOT NULL DEFAULT 0,
              created_at TEXT NOT NULL DEFAULT (datetime('now'))
            );

            CREATE TABLE IF NOT EXISTS model_versions (
              id TEXT PRIMARY KEY,
              version TEXT NOT NULL,
              algorithm TEXT NOT NULL,
              model_status TEXT NOT NULL DEFAULT 'EXPERIMENTAL',
              training_mode TEXT NOT NULL,
              real_samples INTEGER NOT NULL DEFAULT 0,
              mae REAL,
              mse REAL,
              rmse REAL,
              r2_score REAL,
              metrics_json TEXT,
              created_at TEXT NOT NULL DEFAULT (datetime('now'))
            );

            -- ═══ ETHICAL AI, CONSENT & GOVERNANCE (PHASE 10) ═════════════════════
            CREATE TABLE IF NOT EXISTS user_consents (
              user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
              data_collection_consent INTEGER NOT NULL DEFAULT 1,
              ai_analytics_consent INTEGER NOT NULL DEFAULT 1,
              ab_testing_consent INTEGER NOT NULL DEFAULT 1,
              retention_policy_days INTEGER NOT NULL DEFAULT 365,
              updated_at TEXT NOT NULL DEFAULT (datetime('now'))
            );

            CREATE TABLE IF NOT EXISTS audit_logs (
              id TEXT PRIMARY KEY,
              user_id TEXT,
              action TEXT NOT NULL,
              resource TEXT NOT NULL,
              status TEXT NOT NULL DEFAULT 'ok',
              detail TEXT,
              created_at TEXT NOT NULL DEFAULT (datetime('now'))
            );

            CREATE TABLE IF NOT EXISTS ai_human_reviews (
              id TEXT PRIMARY KEY,
              user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
              target_type TEXT NOT NULL, -- quiz_question | retention_prediction | short_answer | recommendation
              target_id TEXT NOT NULL,
              decision TEXT NOT NULL DEFAULT 'flagged', -- flagged | approved | overridden
              reviewer_note TEXT,
              override_score REAL,
              created_at TEXT NOT NULL DEFAULT (datetime('now'))
            );

            -- ═══ A/B TESTING & AI TOKEN MONITORING ═══════════════════════════════
            CREATE TABLE IF NOT EXISTS ab_experiments (
              id TEXT PRIMARY KEY,
              user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
              study_topic_id TEXT NOT NULL REFERENCES study_topics(id) ON DELETE CASCADE,
              strategy TEXT NOT NULL DEFAULT 'adaptive_spaced', -- adaptive_spaced | fixed_interval
              baseline_recall_pct REAL,
              latest_recall_pct REAL,
              recall_delta_pct REAL,
              completed_revisions INTEGER NOT NULL DEFAULT 0,
              assigned_at TEXT NOT NULL DEFAULT (datetime('now')),
              UNIQUE(user_id, study_topic_id)
            );

            CREATE TABLE IF NOT EXISTS token_usage_logs (
              id TEXT PRIMARY KEY,
              user_id TEXT,
              provider TEXT NOT NULL,
              model TEXT NOT NULL,
              feature TEXT NOT NULL,
              prompt_chars INTEGER NOT NULL DEFAULT 0,
              output_chars INTEGER NOT NULL DEFAULT 0,
              estimated_tokens INTEGER NOT NULL DEFAULT 0,
              latency_ms INTEGER NOT NULL DEFAULT 0,
              status TEXT NOT NULL DEFAULT 'ok',
              created_at TEXT NOT NULL DEFAULT (datetime('now'))
            );

            CREATE TABLE IF NOT EXISTS oauth_states (
              nonce TEXT PRIMARY KEY,
              role TEXT NOT NULL DEFAULT 'student',
              expires_at INTEGER NOT NULL,
              created_at TEXT NOT NULL DEFAULT (datetime('now'))
            );

            CREATE TABLE IF NOT EXISTS project_submissions (
              id TEXT PRIMARY KEY,
              user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
              project_id TEXT NOT NULL,
              title TEXT NOT NULL,
              status TEXT NOT NULL DEFAULT 'not_started',
              progress_pct INTEGER NOT NULL DEFAULT 0,
              milestones_json TEXT,
              github_url TEXT,
              updated_at TEXT NOT NULL DEFAULT (datetime('now')),
              created_at TEXT NOT NULL DEFAULT (datetime('now')),
              UNIQUE(user_id, project_id)
            );
            """
        )

        # Safe column migrations on existing tables
        user_cols2 = [r["name"] for r in conn.execute("PRAGMA table_info(users)").fetchall()]
        if "risk_thresholds_json" not in user_cols2:
            conn.execute("ALTER TABLE users ADD COLUMN risk_thresholds_json TEXT")
        if "firebase_uid" not in user_cols2:
            conn.execute("ALTER TABLE users ADD COLUMN firebase_uid TEXT")

        # T1-G: Scrub unnecessary plaintext third-party OAuth access tokens at rest
        conn.execute("UPDATE users SET oauth_access_token = NULL WHERE oauth_access_token IS NOT NULL")

        st_cols = [r["name"] for r in conn.execute("PRAGMA table_info(study_topics)").fetchall()]
        for col, stmt in [
            ("initial_learned_at", "ALTER TABLE study_topics ADD COLUMN initial_learned_at TEXT"),
            ("revision_strategy", "ALTER TABLE study_topics ADD COLUMN revision_strategy TEXT DEFAULT 'adaptive_spaced'"),
            ("baseline_recall_pct", "ALTER TABLE study_topics ADD COLUMN baseline_recall_pct REAL"),
            ("latest_recall_pct", "ALTER TABLE study_topics ADD COLUMN latest_recall_pct REAL"),
            ("notes_nlp_json", "ALTER TABLE study_topics ADD COLUMN notes_nlp_json TEXT"),
        ]:
            if col not in st_cols:
                conn.execute(stmt)

        qa_cols = [r["name"] for r in conn.execute("PRAGMA table_info(ai_quiz_attempts)").fetchall()]
        for col, stmt in [
            ("grading_details_json", "ALTER TABLE ai_quiz_attempts ADD COLUMN grading_details_json TEXT"),
            ("grading_method", "ALTER TABLE ai_quiz_attempts ADD COLUMN grading_method TEXT DEFAULT 'deterministic'"),
        ]:
            if col not in qa_cols:
                conn.execute(stmt)

        rp_cols = [r["name"] for r in conn.execute("PRAGMA table_info(retention_predictions)").fetchall()]
        for col, stmt in [
            ("forgetting_probability_pct", "ALTER TABLE retention_predictions ADD COLUMN forgetting_probability_pct REAL"),
            ("expected_forgetting_window", "ALTER TABLE retention_predictions ADD COLUMN expected_forgetting_window TEXT"),
            ("xai_json", "ALTER TABLE retention_predictions ADD COLUMN xai_json TEXT"),
            ("measurement_basis", "ALTER TABLE retention_predictions ADD COLUMN measurement_basis TEXT DEFAULT 'estimated_theoretical_and_ml'"),
        ]:
            if col not in rp_cols:
                conn.execute(stmt)

        rt_cols = [r["name"] for r in conn.execute("PRAGMA table_info(revision_tasks)").fetchall()]
        for col, stmt in [
            ("strategy_type", "ALTER TABLE revision_tasks ADD COLUMN strategy_type TEXT DEFAULT 'adaptive_spaced'"),
            ("recall_score_pct", "ALTER TABLE revision_tasks ADD COLUMN recall_score_pct REAL"),
            ("ai_strategy_tip", "ALTER TABLE revision_tasks ADD COLUMN ai_strategy_tip TEXT"),
        ]:
            if col not in rt_cols:
                conn.execute(stmt)

        qz_cols = [r["name"] for r in conn.execute("PRAGMA table_info(ai_quizzes)").fetchall()]
        if "assessment_purpose" not in qz_cols:
            conn.execute("ALTER TABLE ai_quizzes ADD COLUMN assessment_purpose TEXT DEFAULT 'practice'")

        conn.executescript(
            """
            CREATE INDEX IF NOT EXISTS idx_study_topics_user ON study_topics(user_id, subject_id);
            CREATE INDEX IF NOT EXISTS idx_study_sessions_user ON study_sessions(user_id, study_topic_id);
            CREATE INDEX IF NOT EXISTS idx_revision_tasks_user_date ON revision_tasks(user_id, status, scheduled_date);
            CREATE INDEX IF NOT EXISTS idx_recall_user_date ON recall_assessments(user_id, status, scheduled_date);
            CREATE INDEX IF NOT EXISTS idx_retention_user_topic ON retention_predictions(user_id, study_topic_id, created_at);
            CREATE INDEX IF NOT EXISTS idx_audit_logs_user ON audit_logs(user_id, created_at);
            CREATE INDEX IF NOT EXISTS idx_users_firebase_uid ON users(firebase_uid);

            CREATE TABLE IF NOT EXISTS notification_preferences (
              user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
              daily_reminders INTEGER NOT NULL DEFAULT 1,
              upcoming_revisions INTEGER NOT NULL DEFAULT 1,
              quiz_reminders INTEGER NOT NULL DEFAULT 1,
              progress_alerts INTEGER NOT NULL DEFAULT 1,
              preferred_hour INTEGER NOT NULL DEFAULT 19,
              fcm_tokens_json TEXT NOT NULL DEFAULT '[]',
              updated_at TEXT NOT NULL DEFAULT (datetime('now'))
            );
            """
        )

        chat_cols = [r["name"] for r in conn.execute("PRAGMA table_info(ai_conversations)").fetchall()]
        if "session_id" not in chat_cols:
            conn.execute("ALTER TABLE ai_conversations ADD COLUMN session_id TEXT")

        pdf_cols = [r["name"] for r in conn.execute("PRAGMA table_info(pdf_documents)").fetchall()]
        for col, stmt in [
            ("concept_details_json", "ALTER TABLE pdf_documents ADD COLUMN concept_details_json TEXT"),
            ("gcs_object_name", "ALTER TABLE pdf_documents ADD COLUMN gcs_object_name TEXT"),
            ("gcs_bucket", "ALTER TABLE pdf_documents ADD COLUMN gcs_bucket TEXT"),
        ]:
            if col not in pdf_cols:
                conn.execute(stmt)

        conn.commit()
        _initialized = True


def _init_postgres_schema() -> None:
    """
    Applies full idempotent PostgreSQL schema creation on Cloud SQL when DATABASE_URL /
    CLOUD_SQL_CONNECTION_NAME is configured. Leaves SQLite untouched.
    """
    from sqlalchemy import text

    engine = _get_pg_engine()
    if engine is None:
        return

    pg_ddl = """
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'student',
      preferred_language TEXT NOT NULL DEFAULT 'en',
      skill_level TEXT NOT NULL DEFAULT 'beginner',
      career_goal TEXT,
      daily_time_minutes INTEGER DEFAULT 30,
      xp INTEGER NOT NULL DEFAULT 0,
      streak INTEGER NOT NULL DEFAULT 0,
      oauth_provider TEXT DEFAULT 'local',
      oauth_id TEXT,
      oauth_access_token TEXT,
      avatar_url TEXT,
      github_username TEXT,
      phone TEXT DEFAULT '+91 98765 43210',
      preferred_study_time TEXT DEFAULT '19:00',
      weekly_goal_minutes INTEGER DEFAULT 300,
      risk_thresholds_json TEXT,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS otps (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL,
      code TEXT NOT NULL,
      purpose TEXT NOT NULL,
      expires_at TIMESTAMP NOT NULL,
      used INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS topics (
      id TEXT PRIMARY KEY,
      slug TEXT UNIQUE NOT NULL,
      title TEXT NOT NULL,
      subject TEXT NOT NULL,
      difficulty TEXT NOT NULL,
      order_index INTEGER NOT NULL DEFAULT 0,
      description TEXT,
      theory_json TEXT,
      examples_json TEXT,
      prerequisites_json TEXT
    );
    CREATE TABLE IF NOT EXISTS concepts (
      id TEXT PRIMARY KEY,
      topic_id TEXT NOT NULL REFERENCES topics(id),
      title TEXT NOT NULL,
      description TEXT
    );
    CREATE TABLE IF NOT EXISTS questions (
      id TEXT PRIMARY KEY,
      topic_id TEXT NOT NULL REFERENCES topics(id),
      concept_id TEXT NOT NULL REFERENCES concepts(id),
      difficulty TEXT NOT NULL,
      prompt TEXT NOT NULL,
      choices_json TEXT NOT NULL,
      correct_answer TEXT NOT NULL,
      hint TEXT,
      explanation TEXT
    );
    CREATE TABLE IF NOT EXISTS practice_attempts (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id),
      topic_id TEXT NOT NULL REFERENCES topics(id),
      concept_id TEXT NOT NULL REFERENCES concepts(id),
      question_id TEXT NOT NULL REFERENCES questions(id),
      is_correct INTEGER NOT NULL,
      selected_answer TEXT,
      time_spent_seconds INTEGER DEFAULT 0,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS mastery (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id),
      topic_id TEXT NOT NULL REFERENCES topics(id),
      concept_id TEXT NOT NULL REFERENCES concepts(id),
      mastery_score DOUBLE PRECISION NOT NULL DEFAULT 50,
      attempts_count INTEGER NOT NULL DEFAULT 0,
      correct_count INTEGER NOT NULL DEFAULT 0,
      last_practiced_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(user_id, concept_id)
    );
    CREATE TABLE IF NOT EXISTS roadmap_nodes (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id),
      topic_id TEXT NOT NULL REFERENCES topics(id),
      status TEXT NOT NULL DEFAULT 'locked',
      order_index INTEGER NOT NULL DEFAULT 0,
      unlocked_at TIMESTAMP,
      completed_at TIMESTAMP,
      UNIQUE(user_id, topic_id)
    );
    CREATE TABLE IF NOT EXISTS learning_gaps (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id),
      topic_id TEXT NOT NULL REFERENCES topics(id),
      concept_id TEXT NOT NULL REFERENCES concepts(id),
      severity TEXT NOT NULL,
      evidence_summary TEXT,
      recommended_actions_json TEXT,
      status TEXT NOT NULL DEFAULT 'active',
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(user_id, concept_id)
    );
    CREATE TABLE IF NOT EXISTS ai_conversations (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id),
      session_id TEXT,
      topic_id TEXT REFERENCES topics(id),
      role TEXT NOT NULL,
      message TEXT NOT NULL,
      language TEXT DEFAULT 'en',
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS teacher_students (
      id TEXT PRIMARY KEY,
      teacher_id TEXT NOT NULL REFERENCES users(id),
      student_id TEXT NOT NULL REFERENCES users(id),
      UNIQUE(teacher_id, student_id)
    );
    CREATE TABLE IF NOT EXISTS user_badges (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id),
      badge_id TEXT NOT NULL,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      rarity TEXT NOT NULL DEFAULT 'rare',
      icon TEXT NOT NULL,
      description TEXT NOT NULL,
      xp_reward INTEGER NOT NULL DEFAULT 50,
      unlocked_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(user_id, badge_id)
    );
    CREATE TABLE IF NOT EXISTS subjects (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id),
      name TEXT NOT NULL,
      description TEXT,
      color TEXT NOT NULL DEFAULT '#8B6BFF',
      icon TEXT NOT NULL DEFAULT '📘',
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS chapters (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id),
      subject_id TEXT NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      order_index INTEGER NOT NULL DEFAULT 0,
      description TEXT,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS study_topics (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id),
      subject_id TEXT NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
      chapter_id TEXT REFERENCES chapters(id) ON DELETE SET NULL,
      linked_topic_id TEXT REFERENCES topics(id),
      title TEXT NOT NULL,
      difficulty TEXT NOT NULL DEFAULT 'medium',
      confidence_level INTEGER NOT NULL DEFAULT 3,
      status TEXT NOT NULL DEFAULT 'learning',
      total_study_minutes INTEGER NOT NULL DEFAULT 0,
      revision_count INTEGER NOT NULL DEFAULT 0,
      last_studied_at TEXT,
      next_revision_at TEXT,
      notes TEXT,
      initial_learned_at TEXT,
      revision_strategy TEXT DEFAULT 'adaptive_spaced',
      baseline_recall_pct DOUBLE PRECISION,
      latest_recall_pct DOUBLE PRECISION,
      notes_nlp_json TEXT,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS study_sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id),
      study_topic_id TEXT NOT NULL REFERENCES study_topics(id) ON DELETE CASCADE,
      subject_id TEXT NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
      duration_minutes INTEGER NOT NULL DEFAULT 25,
      confidence_level INTEGER NOT NULL DEFAULT 3,
      difficulty TEXT NOT NULL DEFAULT 'medium',
      session_type TEXT NOT NULL DEFAULT 'study',
      notes TEXT,
      studied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS revision_tasks (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id),
      study_topic_id TEXT REFERENCES study_topics(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      subject_name TEXT,
      scheduled_date TEXT NOT NULL,
      estimated_minutes INTEGER NOT NULL DEFAULT 20,
      priority TEXT NOT NULL DEFAULT 'medium',
      status TEXT NOT NULL DEFAULT 'pending',
      interval_days INTEGER NOT NULL DEFAULT 1,
      ease_factor DOUBLE PRECISION NOT NULL DEFAULT 2.5,
      reason TEXT,
      strategy_type TEXT DEFAULT 'adaptive_spaced',
      recall_score_pct DOUBLE PRECISION,
      ai_strategy_tip TEXT,
      completed_at TEXT,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS retention_predictions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id),
      study_topic_id TEXT NOT NULL REFERENCES study_topics(id) ON DELETE CASCADE,
      topic_title TEXT NOT NULL,
      baseline_retention_pct DOUBLE PRECISION NOT NULL,
      ml_retention_pct DOUBLE PRECISION NOT NULL,
      blended_retention_pct DOUBLE PRECISION NOT NULL,
      risk_category TEXT NOT NULL,
      recommended_revision_date TEXT NOT NULL,
      reasons_json TEXT NOT NULL,
      model_metrics_json TEXT,
      forgetting_probability_pct DOUBLE PRECISION,
      expected_forgetting_window TEXT,
      xai_json TEXT,
      measurement_basis TEXT DEFAULT 'estimated_theoretical_and_ml',
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS ai_quizzes (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id),
      subject TEXT NOT NULL,
      chapter TEXT,
      topic TEXT NOT NULL,
      difficulty TEXT NOT NULL DEFAULT 'medium',
      question_count INTEGER NOT NULL DEFAULT 5,
      questions_json TEXT NOT NULL,
      source_type TEXT NOT NULL DEFAULT 'topic',
      pdf_document_id TEXT,
      ai_provider TEXT,
      assessment_purpose TEXT DEFAULT 'practice',
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS ai_quiz_attempts (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id),
      quiz_id TEXT NOT NULL REFERENCES ai_quizzes(id) ON DELETE CASCADE,
      study_topic_id TEXT,
      answers_json TEXT NOT NULL,
      score_pct DOUBLE PRECISION NOT NULL,
      correct_count INTEGER NOT NULL,
      total_count INTEGER NOT NULL,
      time_taken_seconds INTEGER DEFAULT 0,
      weak_concepts_json TEXT,
      grading_details_json TEXT,
      grading_method TEXT DEFAULT 'deterministic',
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS pdf_documents (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id),
      filename TEXT NOT NULL,
      original_name TEXT NOT NULL,
      file_size INTEGER NOT NULL,
      page_count INTEGER NOT NULL DEFAULT 1,
      extracted_text_len INTEGER NOT NULL DEFAULT 0,
      summary TEXT,
      key_concepts_json TEXT,
      concept_details_json TEXT,
      gcs_object_name TEXT,
      gcs_bucket TEXT,
      status TEXT NOT NULL DEFAULT 'ready',
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS pdf_chunks (
      id TEXT PRIMARY KEY,
      document_id TEXT NOT NULL REFERENCES pdf_documents(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id),
      chunk_index INTEGER NOT NULL,
      page_number INTEGER NOT NULL DEFAULT 1,
      content TEXT NOT NULL,
      embedding_json TEXT
    );
    CREATE TABLE IF NOT EXISTS flashcards (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id),
      document_id TEXT REFERENCES pdf_documents(id) ON DELETE CASCADE,
      study_topic_id TEXT REFERENCES study_topics(id) ON DELETE SET NULL,
      topic_title TEXT NOT NULL,
      front TEXT NOT NULL,
      back TEXT NOT NULL,
      difficulty TEXT NOT NULL DEFAULT 'medium',
      ease_factor DOUBLE PRECISION NOT NULL DEFAULT 2.5,
      interval_days INTEGER NOT NULL DEFAULT 1,
      next_review_at TEXT NOT NULL DEFAULT CURRENT_DATE,
      review_count INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS ai_chat_sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id),
      title TEXT NOT NULL DEFAULT 'New Study Chat',
      topic_id TEXT,
      language TEXT NOT NULL DEFAULT 'en',
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id),
      type TEXT NOT NULL DEFAULT 'info',
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      action_url TEXT,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS recall_assessments (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      study_topic_id TEXT NOT NULL REFERENCES study_topics(id) ON DELETE CASCADE,
      interval_day INTEGER NOT NULL DEFAULT 1,
      scheduled_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      questions_json TEXT,
      answers_json TEXT,
      recall_score_pct DOUBLE PRECISION,
      previous_score_pct DOUBLE PRECISION,
      time_taken_seconds INTEGER DEFAULT 0,
      strategy_type TEXT DEFAULT 'adaptive_spaced',
      completed_at TEXT,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS study_learning_gaps (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      study_topic_id TEXT REFERENCES study_topics(id) ON DELETE CASCADE,
      subject_name TEXT,
      topic_title TEXT NOT NULL,
      gap_tier TEXT NOT NULL DEFAULT 'weak',
      severity TEXT NOT NULL DEFAULT 'medium',
      retention_pct DOUBLE PRECISION DEFAULT 0,
      quiz_avg_pct DOUBLE PRECISION,
      score_trend DOUBLE PRECISION DEFAULT 0,
      weak_concepts_json TEXT,
      prerequisite_gaps_json TEXT,
      suggested_actions_json TEXT,
      ai_explanation TEXT,
      status TEXT NOT NULL DEFAULT 'active',
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS ai_recommendations (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      study_topic_id TEXT REFERENCES study_topics(id) ON DELETE CASCADE,
      category TEXT NOT NULL DEFAULT 'revision',
      priority TEXT NOT NULL DEFAULT 'medium',
      title TEXT NOT NULL,
      recommendation_text TEXT NOT NULL,
      reason TEXT,
      ai_provider TEXT,
      is_live_ai INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS model_versions (
      id TEXT PRIMARY KEY,
      version TEXT NOT NULL,
      algorithm TEXT NOT NULL,
      model_status TEXT NOT NULL DEFAULT 'EXPERIMENTAL',
      training_mode TEXT NOT NULL,
      real_samples INTEGER NOT NULL DEFAULT 0,
      mae DOUBLE PRECISION,
      mse DOUBLE PRECISION,
      rmse DOUBLE PRECISION,
      r2_score DOUBLE PRECISION,
      metrics_json TEXT,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS user_consents (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      data_collection_consent INTEGER NOT NULL DEFAULT 1,
      ai_analytics_consent INTEGER NOT NULL DEFAULT 1,
      ab_testing_consent INTEGER NOT NULL DEFAULT 1,
      retention_policy_days INTEGER NOT NULL DEFAULT 365,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      action TEXT NOT NULL,
      resource TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'ok',
      detail TEXT,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS ai_human_reviews (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      target_type TEXT NOT NULL,
      target_id TEXT NOT NULL,
      decision TEXT NOT NULL DEFAULT 'flagged',
      reviewer_note TEXT,
      override_score DOUBLE PRECISION,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS ab_experiments (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      study_topic_id TEXT NOT NULL REFERENCES study_topics(id) ON DELETE CASCADE,
      strategy TEXT NOT NULL DEFAULT 'adaptive_spaced',
      baseline_recall_pct DOUBLE PRECISION,
      latest_recall_pct DOUBLE PRECISION,
      recall_delta_pct DOUBLE PRECISION,
      completed_revisions INTEGER NOT NULL DEFAULT 0,
      assigned_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(user_id, study_topic_id)
    );
    CREATE TABLE IF NOT EXISTS token_usage_logs (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      provider TEXT NOT NULL,
      model TEXT NOT NULL,
      feature TEXT NOT NULL,
      prompt_chars INTEGER NOT NULL DEFAULT 0,
      output_chars INTEGER NOT NULL DEFAULT 0,
      estimated_tokens INTEGER NOT NULL DEFAULT 0,
      latency_ms INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'ok',
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS oauth_states (
      nonce TEXT PRIMARY KEY,
      role TEXT NOT NULL DEFAULT 'student',
      expires_at INTEGER NOT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS project_submissions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      project_id TEXT NOT NULL,
      title TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'not_started',
      progress_pct INTEGER NOT NULL DEFAULT 0,
      milestones_json TEXT,
      github_url TEXT,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(user_id, project_id)
    );
    """
    with engine.begin() as conn:
        for stmt in _translate_ddl_for_postgres(pg_ddl):
            conn.execute(text(stmt))
