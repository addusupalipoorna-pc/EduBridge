import json

from flask import Blueprint, g, jsonify, request

from ..db import execute_sql, new_id, query_all, query_one
from ..middleware.auth import require_auth
from ..services.gap_detection import analyze_concept

practice_bp = Blueprint("practice", __name__)


@practice_bp.get("/next")
@require_auth
def next_question():
    topic_id = request.args.get("topicId")
    concept_id = request.args.get("conceptId")
    if not topic_id or not concept_id:
        return jsonify({"error": "topicId and conceptId are required."}), 400

    gap = query_one(
        "SELECT * FROM learning_gaps WHERE user_id=? AND concept_id=? AND status='active'",
        (g.user["id"], concept_id),
    )
    answered_ids = {
        r["question_id"]
        for r in query_all(
            "SELECT question_id FROM practice_attempts WHERE user_id=? AND concept_id=? AND is_correct=1",
            (g.user["id"], concept_id),
        )
    }
    questions = [
        q
        for q in query_all(
            "SELECT * FROM practice_questions WHERE topic_id=? AND concept_id=? ORDER BY level_order ASC",
            (topic_id, concept_id),
        )
        if q["id"] not in answered_ids
    ]

    nxt = questions[0] if questions else None
    if not nxt:
        return jsonify({"question": None, "message": "No more practice questions available for this concept right now."})

    return jsonify(
        {
            "question": {
                "id": nxt["id"],
                "prompt": nxt["prompt"],
                "choices": json.loads(nxt["choices"]),
                "difficulty": nxt["difficulty"],
                "level_order": nxt["level_order"],
            },
            "adaptiveReason": (
                f"Adjusted to easier remediation questions because of a detected gap in this concept ({gap['evidence_summary']})."
                if gap
                else None
            ),
        }
    )


@practice_bp.post("/submit")
@require_auth
def submit_practice():
    body = request.get_json(silent=True) or {}
    question_id = body.get("questionId")
    selected_answer = body.get("selectedAnswer")
    time_taken = body.get("timeTakenSeconds")

    question = query_one("SELECT * FROM practice_questions WHERE id = ?", (question_id,))
    if not question:
        return jsonify({"error": "Question not found."}), 404

    is_correct = str(selected_answer).strip() == str(question["correct_answer"]).strip()
    execute_sql(
        """INSERT INTO practice_attempts (id, user_id, question_id, topic_id, concept_id, selected_answer, is_correct, time_taken_seconds)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
        (
            new_id(),
            g.user["id"],
            question_id,
            question["topic_id"],
            question["concept_id"],
            str(selected_answer),
            1 if is_correct else 0,
            time_taken,
        ),
    )
    if is_correct:
        execute_sql("UPDATE users SET xp = xp + 10 WHERE id = ?", (g.user["id"],))

    analysis = analyze_concept(user_id=g.user["id"], topic_id=question["topic_id"], concept_id=question["concept_id"])
    gap = query_one(
        "SELECT * FROM learning_gaps WHERE user_id=? AND concept_id=? AND status='active'",
        (g.user["id"], question["concept_id"]),
    )
    return jsonify(
        {
            "isCorrect": is_correct,
            "correctAnswer": question["correct_answer"],
            "explanation": question["explanation"],
            "analysis": analysis,
            "gap": gap,
        }
    )
