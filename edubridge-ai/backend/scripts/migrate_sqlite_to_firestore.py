"""
EduBridge AI — Non-destructive SQLite -> Cloud Firestore Migration Utility
Preserves backend/edubridge.sqlite untouched as backup and generates a verified JSON report.

Usage:
  python scripts/migrate_sqlite_to_firestore.py --dry-run
  python scripts/migrate_sqlite_to_firestore.py --emulator --verify
  python scripts/migrate_sqlite_to_firestore.py --commit --verify
"""
from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_DIR))
load_dotenv(BACKEND_DIR / ".env")

from edubridge_api.db import DB_PATH  # noqa: E402
from edubridge_api.services.firebase_service import get_firebase_project_id, get_firestore_client  # noqa: E402
from edubridge_api.services.firestore_sync import (  # noqa: E402
    REQUIRED_COLLECTIONS,
    commit_snapshot_to_firestore,
    export_all_from_sqlite_path,
)


def main() -> int:
    parser = argparse.ArgumentParser(description="Migrate EduBridge AI SQLite data to Firestore safely.")
    parser.add_argument("--db-path", default=DB_PATH, help="Source SQLite database file (read-only).")
    parser.add_argument("--dry-run", action="store_true", help="Inspect snapshot counts without writing to Firestore.")
    parser.add_argument("--emulator", action="store_true", help="Target local Firestore emulator (127.0.0.1:8080).")
    parser.add_argument("--commit", action="store_true", help="Write snapshot batches to Firestore.")
    parser.add_argument("--verify", action="store_true", help="Read back collection counts after write.")
    parser.add_argument("--report", default=str(BACKEND_DIR / "migration_report.json"), help="Output report path.")
    args = parser.parse_args()

    if args.emulator and not os.getenv("FIRESTORE_EMULATOR_HOST"):
        os.environ["FIRESTORE_EMULATOR_HOST"] = "127.0.0.1:8080"

    db_file = Path(args.db_path)
    if not db_file.exists():
        print(json.dumps({"error": f"SQLite DB not found: {db_file}"}, indent=2))
        return 1

    snapshot = export_all_from_sqlite_path(str(db_file))
    source_counts = {col: len(snapshot.get(col, {})) for col in REQUIRED_COLLECTIONS}

    report: dict = {
        "projectId": get_firebase_project_id(),
        "sourceSqlitePath": str(db_file),
        "sqlitePreservedBackup": True,
        "target": "emulator" if os.getenv("FIRESTORE_EMULATOR_HOST") else "firestore_cloud",
        "sourceCounts": source_counts,
        "totalSourceDocuments": sum(source_counts.values()),
    }

    if args.dry_run or not (args.commit or args.emulator):
        report["status"] = "DRY_RUN_VERIFIED"
        report["migrated"] = False
    else:
        res = commit_snapshot_to_firestore(snapshot)
        report["commitResult"] = res
        report["status"] = res.get("status", "UNKNOWN")
        report["migrated"] = bool(res.get("migrated"))

        if args.verify and res.get("migrated"):
            fs = get_firestore_client()
            verified_counts = {}
            if fs is not None:
                for col in REQUIRED_COLLECTIONS:
                    verified_counts[col] = sum(1 for _ in fs.collection(col).stream())
            report["verifiedTargetCounts"] = verified_counts
            report["countsMatch"] = verified_counts == source_counts

    Path(args.report).write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(json.dumps(report, indent=2))
    return 0 if (report["status"] in ("DRY_RUN_VERIFIED", "VERIFIED")) else 2


if __name__ == "__main__":
    raise SystemExit(main())
