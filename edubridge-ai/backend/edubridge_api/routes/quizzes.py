import json
import re

from flask import Blueprint, g, jsonify, request

from ..db import execute_sql, new_id, query_all, query_one
from ..middleware.auth import require_auth
from ..middleware.consent import has_consent
from ..middleware.security import ai_limiter, clamp_int, rate_limit, sanitize_prompt_input, sanitize_text
from ..services.gemini_service import generate_quiz, get_ai_config_status, grade_short_answer_semantic

quizzes_bp = Blueprint("quizzes", __name__)
VALID_TYPES = {"mcq", "true_false", "short_answer", "conceptual", "application", "scenario", "delayed_recall"}


def _grade_open_answer(user_answer: object, canonical_answer: object) -> bool:
    u = str(user_answer or "").lower().strip()
    c = str(canonical_answer or "").lower().strip()
    if not u:
        return False
    if u == c:
        return True
    c_tokens = [w for w in re.split(r"\W+", c) if len(w) > 3]
    if not c_tokens:
        return len(u) > 5
    hits = sum(1 for t in c_tokens if t in u)
    return (hits / len(c_tokens) >= 0.35) or (len(u) >= 25 and hits >= 2)


@quizzes_bp.get("/")
@require_auth
def list_quizzes():
    quizzes = [
        {**q, "questions": json.loads(q.get("questions_json") or "[]")}
        for q in query_all(
            """SELECT id, subject, chapter, topic, difficulty, question_count, questions_json, source_type, pdf_document_id, ai_provider, assessment_purpose, created_at
               FROM ai_quizzes WHERE user_id = ? ORDER BY created_at DESC LIMIT 25""",
            (g.user["id"],),
        )
    ]
    raw_attempts = query_all(
        """SELECT a.*, q.subject, q.topic, q.difficulty, q.questions_json
           FROM ai_quiz_attempts a
           JOIN ai_quizzes q ON q.id = a.quiz_id
           WHERE a.user_id = ?
           ORDER BY a.created_at DESC LIMIT 30""",
        (g.user["id"],),
    )
    attempts = []
    for a in raw_attempts:
        q_list = json.loads(a.get("questions_json") or "[]")
        ans_map = json.loads(a.get("answers_json") or "{}")
        grading_list = json.loads(a.get("grading_details_json") or "[]")
        open_idx = 0
        breakdown = []
        for q in q_list:
            user_ans = ans_map.get(q.get("id"), "")
            choices = q.get("choices") or []
            sem_grade = None
            if not choices or q.get("type") in ("short_answer", "application"):
                if open_idx < len(grading_list) and isinstance(grading_list[open_idx], dict):
                    sem_grade = grading_list[open_idx]
                    is_correct = (sem_grade.get("score") or 0) >= 7
                else:
                    is_correct = _grade_open_answer(user_ans, q.get("correct_answer"))
                open_idx += 1
            else:
                is_correct = str(user_ans).strip().lower() == str(q.get("correct_answer", "")).strip().lower()
            breakdown.append(
                {
                    "id": q.get("id"),
                    "type": q.get("type"),
                    "prompt": q.get("prompt"),
                    "choices": choices,
                    "userAnswer": user_ans,
                    "correctAnswer": q.get("correct_answer"),
                    "isCorrect": is_correct,
                    "explanation": q.get("explanation"),
                    "concept": q.get("concept"),
                    "semanticGrade": sem_grade,
                }
            )
        attempt_item = {k: v for k, v in a.items() if k != "questions_json"}
        attempt_item["weak_concepts"] = json.loads(a.get("weak_concepts_json") or "[]")
        attempt_item["breakdown"] = breakdown
        attempts.append(attempt_item)
    return jsonify({"quizzes": quizzes, "attempts": attempts, "aiConfig": get_ai_config_status()})


@quizzes_bp.post("/generate")
@require_auth
@rate_limit(ai_limiter)
def generate_quiz_route():
    body = request.get_json(silent=True) or {}
    subject = sanitize_text(body.get("subject") or "Python Programming", 120)
    chapter = sanitize_text(body.get("chapter") or "", 120)
    topic, _ = sanitize_prompt_input(body.get("topic") or "Functions & Return Values", 160)
    difficulty = body.get("difficulty") if body.get("difficulty") in ("easy", "medium", "hard") else "medium"
    question_count = clamp_int(body.get("questionCount"), 1, 15, 5)
    assessment_purpose = sanitize_text(body.get("assessmentPurpose") or ("adaptive" if body.get("adaptive") else "practice"), 40)

    raw_types = body.get("questionTypes")
    allowed = [t for t in raw_types if t in VALID_TYPES] if isinstance(raw_types, list) else []
    question_types = allowed or ["mcq"]
    pdf_doc_id = str(body["pdfDocumentId"]) if body.get("pdfDocumentId") else None
    study_topic_id = str(body["studyTopicId"]) if body.get("studyTopicId") else None

    pdf_context = ""
    source_type = "adaptive" if body.get("adaptive") else "topic"

    if pdf_doc_id:
        doc = query_one("SELECT * FROM pdf_documents WHERE id = ? AND user_id = ?", (pdf_doc_id, g.user["id"]))
        if not doc:
            return jsonify({"error": "PDF document not found."}), 404
        chunks = query_all(
            "SELECT page_number, content FROM pdf_chunks WHERE document_id = ? AND user_id = ? ORDER BY chunk_index ASC LIMIT 10",
            (pdf_doc_id, g.user["id"]),
        )
        pdf_context = "\n".join(f"[Page {c['page_number']}] {c['content']}" for c in chunks)
        source_type = "pdf"
    elif study_topic_id and has_consent(g.user["id"], "ai_analytics_consent"):
        st = query_one("SELECT title, notes FROM study_topics WHERE id = ? AND user_id = ?", (study_topic_id, g.user["id"]))
        if st and st.get("notes"):
            pdf_context = f"Learner Study Notes on {st['title']}: {st['notes']}"

    try:
        gen = generate_quiz(
            subject=subject,
            chapter=chapter,
            topic=topic or subject,
            difficulty=difficulty,
            question_count=question_count,
            question_types=question_types,
            pdf_context=pdf_context,
            assessment_purpose=assessment_purpose,
            user_id=g.user["id"],
        )
        questions = gen.get("questions") or []
        if not questions:
            return jsonify({"error": "Failed to produce valid quiz questions."}), 500

        qid = new_id()
        execute_sql(
            """INSERT INTO ai_quizzes (id, user_id, subject, chapter, topic, difficulty, question_count, questions_json, source_type, pdf_document_id, ai_provider, assessment_purpose)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                qid,
                g.user["id"],
                subject,
                chapter,
                topic or subject,
                difficulty,
                len(questions),
                json.dumps(questions),
                source_type,
                pdf_doc_id,
                gen["aiProvider"],
                assessment_purpose,
            ),
        )
        quiz = query_one("SELECT * FROM ai_quizzes WHERE id = ?", (qid,))
        assert quiz is not None
        return (
            jsonify(
                {
                    "quiz": {
                        **quiz,
                        "questions": questions,
                        "studyTopicId": study_topic_id,
                        "isLiveGemini": gen["isLiveGemini"],
                        "fallbackReason": gen["fallbackReason"],
                    },
                    "aiProvider": gen["aiProvider"],
                    "isLiveGemini": gen["isLiveGemini"],
                    "fallbackReason": gen["fallbackReason"],
                    "aiConfig": get_ai_config_status(),
                }
            ),
            201,
        )
    except Exception as exc:
        print(f"Quiz generation error: {exc}")
        return jsonify({"error": "Quiz generation failed."}), 500


@quizzes_bp.post("/<quiz_id>/submit")
@require_auth
def submit_quiz(quiz_id: str):
    quiz = query_one("SELECT * FROM ai_quizzes WHERE id = ? AND user_id = ?", (quiz_id, g.user["id"]))
    if not quiz:
        return jsonify({"error": "Quiz not found."}), 404

    body = request.get_json(silent=True) or {}
    questions = json.loads(quiz.get("questions_json") or "[]")
    answers = body.get("answers") or {}
    time_taken = clamp_int(body.get("timeTakenSeconds"), 0, 7200, 0)
    study_topic_id = body.get("studyTopicId") or None

    # Auto-match tracked topic by exact title when student did not pick one explicitly
    if not study_topic_id and quiz.get("topic"):
        matched = query_one(
            "SELECT id FROM study_topics WHERE user_id = ? AND lower(title) = lower(?)",
            (g.user["id"], quiz["topic"]),
        )
        if matched:
            study_topic_id = matched["id"]

    correct_count = 0
    earned_points = 0.0
    weak_concepts: list[str] = []
    breakdown = []
    grading_methods_used: set[str] = set()
    ai_allowed = has_consent(g.user["id"], "ai_analytics_consent")

    for q in questions:
        user_ans = answers.get(q["id"], "")
        choices = q.get("choices") or []
        semantic_grade = None
        if not choices or q.get("type") in ("short_answer", "application"):
            semantic_grade = grade_short_answer_semantic(
                topic=quiz.get("topic") or "Topic",
                question_prompt=q.get("prompt") or "",
                canonical_answer=str(q.get("correct_answer") or ""),
                student_answer=str(user_ans or ""),
                concept=str(q.get("concept") or ""),
                allow_ai=ai_allowed,
                user_id=g.user["id"],
            )
            grading_methods_used.add(semantic_grade["grading_method"])
            is_correct = semantic_grade["score"] >= 7
            earned_points += semantic_grade["score"] / 10.0
            needs_human_review = True
        else:
            grading_methods_used.add("exact_choice_match")
            is_correct = str(user_ans).strip().lower() == str(q.get("correct_answer", "")).strip().lower()
            if is_correct:
                earned_points += 1.0
            needs_human_review = False

        if is_correct:
            correct_count += 1
        elif q.get("concept"):
            weak_concepts.append(q["concept"])

        breakdown.append(
            {
                "id": q["id"],
                "type": q.get("type"),
                "prompt": q["prompt"],
                "userAnswer": user_ans,
                "correctAnswer": q.get("correct_answer"),
                "isCorrect": is_correct,
                "needsHumanReview": needs_human_review,
                "semanticGrade": semantic_grade,
                "gradingMethod": semantic_grade["grading_method"] if semantic_grade else "exact_choice_match",
                "isAutomatedEstimate": True,
                "explanation": q.get("explanation"),
                "concept": q.get("concept"),
                "learningObjective": q.get("learning_objective"),
            }
        )

    total_count = len(questions) or 1
    score_pct = round((earned_points / total_count) * 100)
    attempt_id = new_id()
    unique_weak = list(dict.fromkeys(weak_concepts))
    primary_method = (
        "gemini_semantic"
        if "gemini_semantic" in grading_methods_used
        else ("deterministic_rubric_fallback" if "deterministic_rubric_fallback" in grading_methods_used else "exact_choice_match")
    )

    execute_sql(
        """INSERT INTO ai_quiz_attempts (id, user_id, quiz_id, study_topic_id, answers_json, score_pct, correct_count, total_count, time_taken_seconds, weak_concepts_json, grading_details_json, grading_method)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        (
            attempt_id,
            g.user["id"],
            quiz["id"],
            study_topic_id,
            json.dumps(answers),
            score_pct,
            correct_count,
            total_count,
            time_taken,
            json.dumps(unique_weak),
            json.dumps([b.get("semanticGrade") for b in breakdown if b.get("semanticGrade")]),
            primary_method,
        ),
    )

    xp_earned = max(10, correct_count * 15)
    execute_sql("UPDATE users SET xp = xp + ? WHERE id = ?", (xp_earned, g.user["id"]))

    next_difficulty = quiz["difficulty"]
    if score_pct >= 85:
        next_difficulty = "medium" if quiz["difficulty"] == "easy" else "hard"
        adaptive_rec = f'Excellent mastery ({score_pct}%). Difficulty unlocked to "{next_difficulty}" for your next session.'
    elif score_pct < 55:
        next_difficulty = "medium" if quiz["difficulty"] == "hard" else "easy"
        weak_label = ", ".join(unique_weak) or quiz["topic"]
        adaptive_rec = f'Score {score_pct}% indicates conceptual friction. Recommending "{next_difficulty}" remediation + AI Tutor review on: {weak_label}.'
    else:
        adaptive_rec = f"Solid progress ({score_pct}%). Schedule a spaced revision in 2 days to cement recall."

    if study_topic_id:
        st = query_one("SELECT * FROM study_topics WHERE id = ? AND user_id = ?", (study_topic_id, g.user["id"]))
        if st:
            next_conf = min(5, st["confidence_level"] + 1) if score_pct >= 85 else (max(1, st["confidence_level"] - 1) if score_pct < 50 else st["confidence_level"])
            execute_sql(
                "UPDATE study_topics SET confidence_level = ?, updated_at = datetime('now') WHERE id = ?",
                (next_conf, st["id"]),
            )

    return jsonify(
        {
            "attemptId": attempt_id,
            "studyTopicId": study_topic_id,
            "scorePct": score_pct,
            "correctCount": correct_count,
            "totalCount": total_count,
            "xpEarned": xp_earned,
            "weakConcepts": unique_weak,
            "nextDifficulty": next_difficulty,
            "adaptiveRecommendation": adaptive_rec,
            "gradingMethod": primary_method,
            "aiAnalyticsConsentUsed": ai_allowed,
            "breakdown": breakdown,
        }
    )


@quizzes_bp.post("/human-review")
@require_auth
def human_review_question():
    body = request.get_json(silent=True) or {}
    target_id = sanitize_text(body.get("targetId") or "question", 100)
    decision = body.get("decision") if body.get("decision") in ("flagged", "approved", "overridden") else "flagged"
    note = sanitize_text(body.get("note") or "", 400)
    override_score = body.get("overrideScore")
    attempt_id = str(body.get("attemptId") or "").strip()

    rid = new_id()
    execute_sql(
        "INSERT INTO ai_human_reviews (id, user_id, target_type, target_id, decision, reviewer_note, override_score) VALUES (?, ?, 'short_answer', ?, ?, ?, ?)",
        (rid, g.user["id"], target_id, decision, note, override_score),
    )

    updated_attempt = None
    if decision == "overridden" and override_score is not None and attempt_id:
        new_score_pct = clamp_int(override_score, 0, 100, 70)
        execute_sql(
            "UPDATE ai_quiz_attempts SET score_pct = ?, grading_method = 'human_verified' WHERE id = ? AND user_id = ?",
            (new_score_pct, attempt_id, g.user["id"]),
        )
        updated_attempt = query_one("SELECT id, score_pct, grading_method FROM ai_quiz_attempts WHERE id = ? AND user_id = ?", (attempt_id, g.user["id"]))

    return jsonify({"ok": True, "reviewId": rid, "decision": decision, "updatedAttempt": updated_attempt}), 201


@quizzes_bp.delete("/attempts/<attempt_id>")
@require_auth
def delete_attempt(attempt_id: str):
    changed = execute_sql("DELETE FROM ai_quiz_attempts WHERE id = ? AND user_id = ?", (attempt_id, g.user["id"]))
    if changed == 0:
        return jsonify({"error": "Quiz attempt not found."}), 404
    return jsonify({"ok": True})
