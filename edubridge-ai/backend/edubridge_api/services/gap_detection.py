import json
from typing import Any

from ..db import execute_sql, new_id, query_all, query_one

MIN_ATTEMPTS_FOR_SIGNAL = 3


def analyze_concept(*, user_id: str, topic_id: str, concept_id: str) -> dict[str, Any]:
    attempts = query_all(
        "SELECT * FROM practice_attempts WHERE user_id = ? AND concept_id = ? ORDER BY created_at ASC",
        (user_id, concept_id),
    )
    attempt_count = len(attempts)
    wrong_count = sum(1 for a in attempts if not a["is_correct"])
    accuracy_pct = round(((attempt_count - wrong_count) / attempt_count) * 100) if attempt_count else 0

    recent = attempts[-3:]
    recent_accuracy = round((sum(1 for a in recent if a["is_correct"]) / len(recent)) * 100) if recent else 0

    existing_gap = query_one(
        "SELECT * FROM learning_gaps WHERE user_id = ? AND concept_id = ?",
        (user_id, concept_id),
    )

    should_flag = attempt_count >= MIN_ATTEMPTS_FOR_SIGNAL and accuracy_pct < 60 and wrong_count >= 2
    should_resolve = bool(existing_gap) and recent_accuracy >= 80 and len(recent) >= 2

    if should_flag and not should_resolve:
        severity = "high" if accuracy_pct < 35 else ("medium" if accuracy_pct < 55 else "low")
        confidence = "high" if attempt_count >= 6 else ("medium" if attempt_count >= 4 else "low")
        concept = query_one("SELECT * FROM concepts WHERE id = ?", (concept_id,))
        concept_title = concept["title"] if concept else "Concept"
        evidence = f'{wrong_count} incorrect answers from {attempt_count} attempts on "{concept_title}" ({accuracy_pct}% accuracy)'
        actions = [
            "Watch a simplified explanation of the concept",
            "Read a short concept summary",
            "Ask the AI Tutor to explain in your preferred language",
            "Solve 3 beginner-level practice questions",
            "Take a short reassessment",
        ]
        if existing_gap:
            execute_sql(
                """UPDATE learning_gaps SET severity=?, confidence=?, wrong_count=?, attempt_count=?,
                   evidence_summary=?, recommended_actions=?, status='active', updated_at=datetime('now')
                   WHERE id = ?""",
                (severity, confidence, wrong_count, attempt_count, evidence, json.dumps(actions), existing_gap["id"]),
            )
        else:
            execute_sql(
                """INSERT INTO learning_gaps (id, user_id, topic_id, concept_id, severity, confidence, wrong_count, attempt_count, evidence_summary, recommended_actions, status)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')""",
                (
                    new_id(),
                    user_id,
                    topic_id,
                    concept_id,
                    severity,
                    confidence,
                    wrong_count,
                    attempt_count,
                    evidence,
                    json.dumps(actions),
                ),
            )
    elif should_resolve and existing_gap:
        execute_sql(
            "UPDATE learning_gaps SET status='resolved', updated_at=datetime('now') WHERE id = ?",
            (existing_gap["id"],),
        )

    update_mastery(user_id=user_id, topic_id=topic_id)
    return {
        "attemptCount": attempt_count,
        "wrongCount": wrong_count,
        "accuracyPct": accuracy_pct,
        "flagged": should_flag and not should_resolve,
    }


def _unlock_next_node(*, user_id: str, topic_id: str) -> None:
    current = query_one("SELECT * FROM roadmap_nodes WHERE user_id=? AND topic_id=?", (user_id, topic_id))
    if not current:
        return
    nxt = query_one(
        "SELECT * FROM roadmap_nodes WHERE user_id=? AND order_index = ? AND status='locked'",
        (user_id, current["order_index"] + 1),
    )
    if nxt:
        execute_sql("UPDATE roadmap_nodes SET status='current' WHERE id=?", (nxt["id"],))


def update_mastery(*, user_id: str, topic_id: str) -> None:
    concepts = query_all("SELECT id FROM concepts WHERE topic_id = ?", (topic_id,))
    concept_ids = [c["id"] for c in concepts]

    total_attempts = 0
    total_correct = 0
    practiced_concepts = set()

    for cid in concept_ids:
        attempts = query_all(
            "SELECT is_correct FROM practice_attempts WHERE user_id = ? AND concept_id = ?",
            (user_id, cid),
        )
        if attempts:
            practiced_concepts.add(cid)
        total_attempts += len(attempts)
        total_correct += sum(1 for a in attempts if a["is_correct"])

    practiced_pct = round((len(practiced_concepts) / len(concept_ids)) * 100) if concept_ids else 0
    accuracy_pct = round((total_correct / total_attempts) * 100) if total_attempts else 0

    row = query_one(
        "SELECT COUNT(*) as n FROM learning_gaps WHERE user_id = ? AND topic_id = ? AND status='active'",
        (user_id, topic_id),
    )
    active_gaps = row["n"] if row else 0

    existing = query_one("SELECT * FROM mastery WHERE user_id = ? AND topic_id = ?", (user_id, topic_id))
    content_completed = existing["content_completed"] if existing else 0

    mastery_status = "not_started"
    if content_completed or total_attempts > 0:
        mastery_status = "developing"
    if practiced_pct >= 80 and accuracy_pct >= 75 and active_gaps == 0:
        mastery_status = "mastered"

    mastery_score = min(100, round(practiced_pct * 0.35 + accuracy_pct * 0.55 + (10 if content_completed else 0)))

    if existing:
        execute_sql(
            """UPDATE mastery SET practiced_pct=?, practice_accuracy_pct=?, mastery_status=?, mastery_score=?, updated_at=datetime('now')
               WHERE user_id = ? AND topic_id = ?""",
            (practiced_pct, accuracy_pct, mastery_status, mastery_score, user_id, topic_id),
        )
    else:
        execute_sql(
            """INSERT INTO mastery (id, user_id, topic_id, content_completed, practiced_pct, practice_accuracy_pct, mastery_status, mastery_score)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
            (new_id(), user_id, topic_id, content_completed, practiced_pct, accuracy_pct, mastery_status, mastery_score),
        )

    gap_row = query_one(
        "SELECT COUNT(*) as n FROM learning_gaps WHERE user_id=? AND topic_id=? AND status='active'",
        (user_id, topic_id),
    )
    gap_for_topic = gap_row["n"] if gap_row else 0
    node = query_one("SELECT * FROM roadmap_nodes WHERE user_id=? AND topic_id=?", (user_id, topic_id))
    if node and node["status"] != "locked":
        new_status = "gap" if gap_for_topic > 0 else ("completed" if mastery_status == "mastered" else "current")
        execute_sql("UPDATE roadmap_nodes SET status=? WHERE id=?", (new_status, node["id"]))
        if new_status == "completed":
            _unlock_next_node(user_id=user_id, topic_id=topic_id)
