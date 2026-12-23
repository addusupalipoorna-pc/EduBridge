"""
Safe, non-destructive SQLite -> Cloud SQL PostgreSQL migration & validation utility.
Does NOT run automatically or move real user records without explicit invocation.

Usage:
  python scripts/migrate_sqlite_to_postgres.py --source backend/edubridge.sqlite --target postgresql+psycopg://... --dry-run
  python scripts/migrate_sqlite_to_postgres.py --source backend/edubridge.sqlite --target postgresql+psycopg://...
"""
from __future__ import annotations

import argparse
import os
import sqlite3
import sys
from pathlib import Path

from sqlalchemy import create_engine, text

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

# Parent-first FK topological order
TABLES_IN_ORDER = [
    "users",
    "topics",
    "concepts",
    "questions",
    "subjects",
    "chapters",
    "study_topics",
    "study_sessions",
    "revision_tasks",
    "retention_predictions",
    "recall_assessments",
    "ai_quizzes",
    "ai_quiz_attempts",
    "pdf_documents",
    "pdf_chunks",
    "flashcards",
    "ai_chat_sessions",
    "ai_conversations",
    "study_learning_gaps",
    "learning_gaps",
    "mastery",
    "roadmap_nodes",
    "practice_attempts",
    "ai_recommendations",
    "user_consents",
    "audit_logs",
    "ai_human_reviews",
    "ab_experiments",
    "token_usage_logs",
    "user_badges",
    "notifications",
    "project_submissions",
]


def migrate_sqlite_to_postgres(source_sqlite: str, target_url: str, *, dry_run: bool = False) -> dict[str, dict[str, int]]:
    src = sqlite3.connect(source_sqlite)
    src.row_factory = sqlite3.Row
    summary: dict[str, dict[str, int]] = {}

    if dry_run:
        for tbl in TABLES_IN_ORDER:
            try:
                cnt = src.execute(f"SELECT COUNT(*) FROM {tbl}").fetchone()[0]
                summary[tbl] = {"source_rows": cnt, "migrated_rows": 0}
            except sqlite3.Error:
                summary[tbl] = {"source_rows": 0, "migrated_rows": 0}
        src.close()
        return summary

    os.environ["DATABASE_URL"] = target_url
    from edubridge_api.db import _init_postgres_schema

    _init_postgres_schema()
    engine = create_engine(target_url, pool_pre_ping=True)

    with engine.begin() as pg_conn:
        for tbl in TABLES_IN_ORDER:
            try:
                rows = [dict(r) for r in src.execute(f"SELECT * FROM {tbl}").fetchall()]
            except sqlite3.Error:
                summary[tbl] = {"source_rows": 0, "migrated_rows": 0}
                continue

            migrated = 0
            for row in rows:
                cols = list(row.keys())
                col_list = ", ".join(cols)
                val_list = ", ".join(f":{c}" for c in cols)
                stmt = text(f"INSERT INTO {tbl} ({col_list}) VALUES ({val_list}) ON CONFLICT DO NOTHING")
                res = pg_conn.execute(stmt, row)
                migrated += res.rowcount or 0
            summary[tbl] = {"source_rows": len(rows), "migrated_rows": migrated}

    src.close()
    return summary


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Safe EduBridge SQLite -> Cloud SQL PostgreSQL Migrator")
    parser.add_argument("--source", default=str(BACKEND_ROOT / "edubridge.sqlite"))
    parser.add_argument("--target", default=os.getenv("DATABASE_URL", ""))
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()

    if not args.dry_run and not args.target:
        raise SystemExit("Provide --target DATABASE_URL (or use --dry-run to inspect source counts safely).")

    res = migrate_sqlite_to_postgres(args.source, args.target, dry_run=args.dry_run)
    for tbl, counts in res.items():
        print(f"{tbl}: source={counts['source_rows']} migrated={counts['migrated_rows']}")
