import { Router } from "express";
import db from "../db.js";
import { requireAuth } from "../middleware/auth.js";
import { ensureRoadmap } from "./topics.js";

const router = Router();

router.get("/summary", requireAuth, (req, res) => {
  ensureRoadmap(req.user.id);
  const user = db.prepare("SELECT * FROM users WHERE id = ?").get(req.user.id);

  const currentNode = db
    .prepare(
      `SELECT rn.*, t.title, t.subject FROM roadmap_nodes rn JOIN topics t ON t.id=rn.topic_id
       WHERE rn.user_id=? AND (rn.status='current' OR rn.status='gap') ORDER BY rn.order_index ASC LIMIT 1`
    )
    .get(req.user.id);

  const currentMastery = currentNode
    ? db.prepare("SELECT * FROM mastery WHERE user_id=? AND topic_id=?").get(req.user.id, currentNode.topic_id)
    : null;

  const totalProblems = db
    .prepare("SELECT COUNT(*) as n FROM practice_attempts WHERE user_id=?")
    .get(req.user.id).n;

  const totalTopics = db.prepare("SELECT COUNT(*) as n FROM topics").get().n;
  const completedTopics = db
    .prepare("SELECT COUNT(*) as n FROM roadmap_nodes WHERE user_id=? AND status='completed'")
    .get(req.user.id).n;

  const skillMastery = db
    .prepare(
      `SELECT t.subject as subject, AVG(m.mastery_score) as avg
       FROM mastery m JOIN topics t ON t.id = m.topic_id
       WHERE m.user_id = ? GROUP BY t.subject`
    )
    .all(req.user.id);

  const activeGaps = db
    .prepare(
      `SELECT lg.*, c.title as concept_title, t.title as topic_title
       FROM learning_gaps lg JOIN concepts c ON c.id=lg.concept_id JOIN topics t ON t.id=lg.topic_id
       WHERE lg.user_id=? AND lg.status='active' ORDER BY lg.updated_at DESC LIMIT 5`
    )
    .all(req.user.id);

  res.json({
    user: { id: user.id, name: user.name, xp: user.xp, streak: user.streak, preferred_language: user.preferred_language, skill_level: user.skill_level },
    continueLearning: currentNode
      ? {
          topicId: currentNode.topic_id,
          title: currentNode.title,
          subject: currentNode.subject,
          progress: currentMastery?.mastery_score || 0,
        }
      : null,
    overallProgress: totalTopics ? Math.round((completedTopics / totalTopics) * 100) : 0,
    stats: {
      problems: totalProblems,
      topics: completedTopics,
      totalTopics,
      streak: user.streak,
    },
    skillMastery: skillMastery.map((s) => ({ subject: s.subject, score: Math.round(s.avg || 0) })),
    learningGaps: activeGaps.map((g) => ({
      topic: g.topic_title,
      concept: g.concept_title,
      severity: g.severity,
      evidence: g.evidence_summary,
    })),
  });
});

export default router;
