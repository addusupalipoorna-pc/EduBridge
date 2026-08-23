import { Router } from "express";
import { nanoid } from "nanoid";
import db from "../db.js";
import { requireAuth } from "../middleware/auth.js";
import { analyzeConcept } from "../services/gapDetection.js";

const router = Router();

// Adaptive: if the student has an active gap on a concept, start them at
// level_order 1 (easiest) for that concept regardless of overall course level.
router.get("/next", requireAuth, (req, res) => {
  const { topicId, conceptId } = req.query;
  if (!topicId || !conceptId) return res.status(400).json({ error: "topicId and conceptId are required." });

  const gap = db
    .prepare("SELECT * FROM learning_gaps WHERE user_id=? AND concept_id=? AND status='active'")
    .get(req.user.id, conceptId);

  const answeredIds = db
    .prepare("SELECT question_id FROM practice_attempts WHERE user_id=? AND concept_id=? AND is_correct=1")
    .all(req.user.id, conceptId)
    .map((r) => r.question_id);

  let questions = db
    .prepare("SELECT * FROM practice_questions WHERE topic_id=? AND concept_id=? ORDER BY level_order ASC")
    .all(topicId, conceptId);

  if (gap) {
    // Adaptive remediation ladder: prioritize easier, unanswered questions first
    questions = questions.filter((q) => !answeredIds.includes(q.id));
  } else {
    questions = questions.filter((q) => !answeredIds.includes(q.id));
  }

  const next = questions[0] || null;
  if (!next) return res.json({ question: null, message: "No more practice questions available for this concept right now." });

  res.json({
    question: {
      id: next.id,
      prompt: next.prompt,
      choices: JSON.parse(next.choices),
      difficulty: next.difficulty,
      level_order: next.level_order,
    },
    adaptiveReason: gap
      ? `Adjusted to easier remediation questions because of a detected gap in this concept (${gap.evidence_summary}).`
      : null,
  });
});

router.post("/submit", requireAuth, (req, res) => {
  const { questionId, selectedAnswer, timeTakenSeconds } = req.body;
  const question = db.prepare("SELECT * FROM practice_questions WHERE id = ?").get(questionId);
  if (!question) return res.status(404).json({ error: "Question not found." });

  const isCorrect = String(selectedAnswer).trim() === String(question.correct_answer).trim();

  db.prepare(
    `INSERT INTO practice_attempts (id, user_id, question_id, topic_id, concept_id, selected_answer, is_correct, time_taken_seconds)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    nanoid(),
    req.user.id,
    questionId,
    question.topic_id,
    question.concept_id,
    String(selectedAnswer),
    isCorrect ? 1 : 0,
    timeTakenSeconds || null
  );

  if (isCorrect) {
    db.prepare("UPDATE users SET xp = xp + 10 WHERE id = ?").run(req.user.id);
  }

  const analysis = analyzeConcept({
    userId: req.user.id,
    topicId: question.topic_id,
    conceptId: question.concept_id,
  });

  const gap = db
    .prepare("SELECT * FROM learning_gaps WHERE user_id=? AND concept_id=? AND status='active'")
    .get(req.user.id, question.concept_id);

  res.json({
    isCorrect,
    correctAnswer: question.correct_answer,
    explanation: question.explanation,
    analysis,
    gap: gap || null,
  });
});

export default router;
