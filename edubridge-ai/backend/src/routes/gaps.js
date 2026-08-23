import { Router } from "express";
import db from "../db.js";
import { requireAuth, requireRole } from "../middleware/auth.js";

const router = Router();

router.get("/mine", requireAuth, (req, res) => {
  const gaps = db
    .prepare(
      `SELECT lg.*, t.title as topic_title, c.title as concept_title
       FROM learning_gaps lg
       JOIN topics t ON t.id = lg.topic_id
       JOIN concepts c ON c.id = lg.concept_id
       WHERE lg.user_id = ? AND lg.status = 'active'
       ORDER BY CASE lg.severity WHEN 'high' THEN 0 WHEN 'medium' THEN 1 ELSE 2 END, lg.updated_at DESC`
    )
    .all(req.user.id);

  res.json({
    gaps: gaps.map((g) => ({ ...g, recommended_actions: JSON.parse(g.recommended_actions || "[]") })),
  });
});

// Teacher-facing class insight: risk levels with explained evidence, never a black-box score.
router.get("/class", requireAuth, requireRole("teacher"), (req, res) => {
  let students = db
    .prepare(
      `SELECT u.* FROM teacher_students ts JOIN users u ON u.id = ts.student_id WHERE ts.teacher_id = ?`
    )
    .all(req.user.id);

  if (!students || students.length === 0) {
    students = db.prepare(`SELECT * FROM users WHERE role = 'student'`).all();
  }

  const rows = students.map((s) => {
    const gaps = db
      .prepare(
        `SELECT lg.*, c.title as concept_title, t.title as topic_title
         FROM learning_gaps lg JOIN concepts c ON c.id = lg.concept_id JOIN topics t ON t.id = lg.topic_id
         WHERE lg.user_id = ? AND lg.status='active'`
      )
      .all(s.id);

    const lastAttempt = db
      .prepare("SELECT created_at FROM practice_attempts WHERE user_id=? ORDER BY created_at DESC LIMIT 1")
      .get(s.id);

    const daysSinceActivity = lastAttempt
      ? Math.floor((Date.now() - new Date(lastAttempt.created_at + "Z").getTime()) / 86400000)
      : null;

    const highGaps = gaps.filter((g) => g.severity === "high").length;
    let risk = "on_track";
    const reasons = [];

    if (highGaps > 0) {
      risk = "high";
      reasons.push(`${highGaps} high-severity learning gap${highGaps > 1 ? "s" : ""} detected`);
    } else if (gaps.length > 0) {
      risk = "medium";
      reasons.push(`${gaps.length} active learning gap${gaps.length > 1 ? "s" : ""} detected`);
    }

    if (daysSinceActivity !== null && daysSinceActivity >= 5) {
      risk = risk === "high" ? "high" : "medium";
      reasons.push(`No practice activity for ${daysSinceActivity} days`);
    } else if (daysSinceActivity === null) {
      reasons.push("No practice activity recorded yet");
    }

    for (const g of gaps) {
      reasons.push(
        `Repeated confusion on "${g.concept_title}" (${g.topic_title}): ${g.evidence_summary}`
      );
    }

    const overallMastery = db
      .prepare("SELECT AVG(mastery_score) as avg FROM mastery WHERE user_id=?")
      .get(s.id).avg;

    return {
      student: { id: s.id, name: s.name, email: s.email, preferred_language: s.preferred_language },
      risk,
      reasons,
      gaps: gaps.map((g) => ({
        topic: g.topic_title,
        concept: g.concept_title,
        severity: g.severity,
        evidence: g.evidence_summary,
        recommended_actions: JSON.parse(g.recommended_actions || "[]"),
      })),
      masteryAvg: overallMastery ? Math.round(overallMastery) : 0,
      daysSinceActivity,
    };
  });

  rows.sort((a, b) => rank(b.risk) - rank(a.risk));
  res.json({ students: rows });
});

function rank(risk) {
  return risk === "high" ? 2 : risk === "medium" ? 1 : 0;
}

export default router;
