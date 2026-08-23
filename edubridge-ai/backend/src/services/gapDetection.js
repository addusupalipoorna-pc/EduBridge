import { nanoid } from "nanoid";
import db from "../db.js";

const MIN_ATTEMPTS_FOR_SIGNAL = 3;

/**
 * Re-analyzes a student's performance on a concept after every practice
 * attempt and updates (or clears) the learning_gaps row + mastery row.
 * Content completion is intentionally NOT sufficient for "mastered" -
 * mastery requires demonstrated accuracy over multiple attempts.
 */
export function analyzeConcept({ userId, topicId, conceptId }) {
  const attempts = db
    .prepare(
      `SELECT * FROM practice_attempts WHERE user_id = ? AND concept_id = ? ORDER BY created_at ASC`
    )
    .all(userId, conceptId);

  const attemptCount = attempts.length;
  const wrongCount = attempts.filter((a) => !a.is_correct).length;
  const accuracyPct = attemptCount ? Math.round(((attemptCount - wrongCount) / attemptCount) * 100) : 0;

  // Recent-window signal: has the student improved on their last 3 tries?
  const recent = attempts.slice(-3);
  const recentAccuracy = recent.length
    ? Math.round((recent.filter((a) => a.is_correct).length / recent.length) * 100)
    : 0;

  const existingGap = db
    .prepare(`SELECT * FROM learning_gaps WHERE user_id = ? AND concept_id = ?`)
    .get(userId, conceptId);

  const shouldFlag =
    attemptCount >= MIN_ATTEMPTS_FOR_SIGNAL && accuracyPct < 60 && wrongCount >= 2;
  const shouldResolve = existingGap && recentAccuracy >= 80 && recent.length >= 2;

  if (shouldFlag && !shouldResolve) {
    const severity = accuracyPct < 35 ? "high" : accuracyPct < 55 ? "medium" : "low";
    const confidence =
      attemptCount >= 6 ? "high" : attemptCount >= 4 ? "medium" : "low";

    const concept = db.prepare("SELECT * FROM concepts WHERE id = ?").get(conceptId);
    const evidence = `${wrongCount} incorrect answers from ${attemptCount} attempts on "${concept?.title}" (${accuracyPct}% accuracy)`;

    const actions = [
      "Watch a simplified explanation of the concept",
      "Read a short concept summary",
      "Ask the AI Tutor to explain in your preferred language",
      "Solve 3 beginner-level practice questions",
      "Take a short reassessment",
    ];

    if (existingGap) {
      db.prepare(
        `UPDATE learning_gaps SET severity=?, confidence=?, wrong_count=?, attempt_count=?,
          evidence_summary=?, recommended_actions=?, status='active', updated_at=datetime('now')
         WHERE id = ?`
      ).run(severity, confidence, wrongCount, attemptCount, evidence, JSON.stringify(actions), existingGap.id);
    } else {
      db.prepare(
        `INSERT INTO learning_gaps (id, user_id, topic_id, concept_id, severity, confidence, wrong_count, attempt_count, evidence_summary, recommended_actions, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')`
      ).run(nanoid(), userId, topicId, conceptId, severity, confidence, wrongCount, attemptCount, evidence, JSON.stringify(actions));
    }
  } else if (shouldResolve) {
    db.prepare(`UPDATE learning_gaps SET status='resolved', updated_at=datetime('now') WHERE id = ?`).run(
      existingGap.id
    );
  }

  updateMastery({ userId, topicId });

  return { attemptCount, wrongCount, accuracyPct, flagged: shouldFlag && !shouldResolve };
}

/**
 * Mastery is derived from real signals, not a "mark complete" click:
 * content completion + practice coverage + accuracy across ALL concepts
 * in the topic. This keeps "Practiced 100%, mastery still Developing"
 * scenarios possible and honest.
 */
export function updateMastery({ userId, topicId }) {
  const concepts = db.prepare("SELECT id FROM concepts WHERE topic_id = ?").all(topicId);
  const conceptIds = concepts.map((c) => c.id);

  let totalAttempts = 0;
  let totalCorrect = 0;
  const practicedConcepts = new Set();

  for (const cid of conceptIds) {
    const attempts = db
      .prepare("SELECT is_correct FROM practice_attempts WHERE user_id = ? AND concept_id = ?")
      .all(userId, cid);
    if (attempts.length > 0) practicedConcepts.add(cid);
    totalAttempts += attempts.length;
    totalCorrect += attempts.filter((a) => a.is_correct).length;
  }

  const practicedPct = conceptIds.length
    ? Math.round((practicedConcepts.size / conceptIds.length) * 100)
    : 0;
  const accuracyPct = totalAttempts ? Math.round((totalCorrect / totalAttempts) * 100) : 0;

  const activeGaps = db
    .prepare(`SELECT COUNT(*) as n FROM learning_gaps WHERE user_id = ? AND topic_id = ? AND status='active'`)
    .get(userId, topicId).n;

  const existing = db.prepare("SELECT * FROM mastery WHERE user_id = ? AND topic_id = ?").get(userId, topicId);
  const contentCompleted = existing?.content_completed ?? 0;

  let masteryStatus = "not_started";
  if (contentCompleted || totalAttempts > 0) masteryStatus = "developing";
  if (practicedPct >= 80 && accuracyPct >= 75 && activeGaps === 0) masteryStatus = "mastered";

  const masteryScore = Math.round(practicedPct * 0.35 + accuracyPct * 0.55 + (contentCompleted ? 10 : 0));

  if (existing) {
    db.prepare(
      `UPDATE mastery SET practiced_pct=?, practice_accuracy_pct=?, mastery_status=?, mastery_score=?, updated_at=datetime('now')
       WHERE user_id = ? AND topic_id = ?`
    ).run(practicedPct, accuracyPct, masteryStatus, Math.min(masteryScore, 100), userId, topicId);
  } else {
    db.prepare(
      `INSERT INTO mastery (id, user_id, topic_id, content_completed, practiced_pct, practice_accuracy_pct, mastery_status, mastery_score)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(nanoid(), userId, topicId, contentCompleted, practicedPct, accuracyPct, masteryStatus, Math.min(masteryScore, 100));
  }

  // Roadmap node reflects gap state even if content was "completed"
  const gapForTopic = db
    .prepare(`SELECT COUNT(*) as n FROM learning_gaps WHERE user_id=? AND topic_id=? AND status='active'`)
    .get(userId, topicId).n;
  const node = db.prepare("SELECT * FROM roadmap_nodes WHERE user_id=? AND topic_id=?").get(userId, topicId);
  if (node && node.status !== "locked") {
    const newStatus = gapForTopic > 0 ? "gap" : masteryStatus === "mastered" ? "completed" : "current";
    db.prepare("UPDATE roadmap_nodes SET status=? WHERE id=?").run(newStatus, node.id);

    if (newStatus === "completed") {
      unlockNextNode({ userId, topicId });
    }
  }
}

function unlockNextNode({ userId, topicId }) {
  const current = db.prepare("SELECT * FROM roadmap_nodes WHERE user_id=? AND topic_id=?").get(userId, topicId);
  if (!current) return;
  const next = db
    .prepare(
      `SELECT * FROM roadmap_nodes WHERE user_id=? AND order_index = ? AND status='locked'`
    )
    .get(userId, current.order_index + 1);
  if (next) {
    db.prepare("UPDATE roadmap_nodes SET status='current' WHERE id=?").run(next.id);
  }
}
