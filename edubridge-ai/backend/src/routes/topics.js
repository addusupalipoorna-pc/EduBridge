import { Router } from "express";
import db from "../db.js";
import { requireAuth } from "../middleware/auth.js";
import { nanoid } from "nanoid";

const router = Router();

router.get("/", requireAuth, (req, res) => {
  const topics = db.prepare("SELECT * FROM topics ORDER BY order_index ASC").all();
  res.json({ topics });
});

router.get("/roadmap/mine", requireAuth, (req, res) => {
  ensureRoadmap(req.user.id);
  const nodes = db
    .prepare(
      `SELECT rn.*, t.title, t.subject, t.module
       FROM roadmap_nodes rn JOIN topics t ON t.id = rn.topic_id
       WHERE rn.user_id = ? ORDER BY rn.order_index ASC`
    )
    .all(req.user.id);
  res.json({ nodes });
});

const topicAliases = {
  "python-basics": "Python Basics",
  "python-variables": "Variables",
  "python-conditions": "Conditions",
  "python-lists-loops": "Loops",
  "python-functions": "Functions",
  "python-dicts-oop": "OOP",
  "python-apis": "APIs",
  "python-projects": "Projects",
  "python-programming": "Functions",
  "c-programming": "Python Basics",
  "c": "Python Basics",
  "cpp-programming": "Python Basics",
  "cpp": "Python Basics",
  "java-programming": "OOP",
  "java": "OOP",
  "javascript": "Variables",
  "html-css": "Python Basics",
  "dsa": "Loops",
  "sql": "APIs",
  "dbms": "OOP",
  "operating-systems": "Python Basics",
  "os": "Python Basics",
  "react": "APIs",
  "nodejs": "APIs",
  "machine-learning": "Projects",
};

router.get("/:id", requireAuth, (req, res) => {
  const reqId = req.params.id;
  let topic = db
    .prepare("SELECT * FROM topics WHERE id = ? OR title = ?")
    .get(reqId, topicAliases[reqId] || "");

  if (!topic) {
    // If not directly found, match first available topic as base
    topic = db.prepare("SELECT * FROM topics ORDER BY order_index ASC LIMIT 1").get();
  }

  if (!topic) return res.status(404).json({ error: "Topic not found." });
  const concepts = db.prepare("SELECT * FROM concepts WHERE topic_id = ?").all(topic.id);
  const mastery = db
    .prepare("SELECT * FROM mastery WHERE user_id = ? AND topic_id = ?")
    .get(req.user.id, topic.id);
  const gaps = db
    .prepare("SELECT * FROM learning_gaps WHERE user_id = ? AND topic_id = ? AND status='active'")
    .all(req.user.id, topic.id);
  res.json({ topic, concepts, mastery: mastery || null, gaps });
});

import { awardBadge } from "./badges.js";

router.post("/:id/complete-content", requireAuth, (req, res) => {
  const topicId = req.params.id;
  const topic = db.prepare("SELECT id FROM topics WHERE id=?").get(topicId);
  if (topic) {
    const existing = db.prepare("SELECT * FROM mastery WHERE user_id=? AND topic_id=?").get(req.user.id, topicId);
    if (existing) {
      db.prepare("UPDATE mastery SET content_completed=1, video_progress_pct=100, updated_at=datetime('now') WHERE id=?").run(existing.id);
    } else {
      db.prepare(
        `INSERT INTO mastery (id, user_id, topic_id, content_completed, video_progress_pct, mastery_status)
         VALUES (?, ?, ?, 1, 100, 'developing')`
      ).run(nanoid(), req.user.id, topicId);
    }
  }

  // Automatically check and award completion badges
  awardBadge(req.user.id, "first_step");
  if (topicId.includes("function")) awardBadge(req.user.id, "python_functions");
  if (topicId.includes("c-") || topicId === "c-programming") awardBadge(req.user.id, "c_architect");
  if (topicId.includes("cpp")) awardBadge(req.user.id, "cpp_templar");
  if (topicId.includes("java")) awardBadge(req.user.id, "java_titan");
  if (topicId.includes("dsa")) awardBadge(req.user.id, "dsa_champion");
  if (topicId.includes("sql") || topicId.includes("dbms")) awardBadge(req.user.id, "sql_maestro");
  if (topicId.includes("project") || topicId.includes("oop")) awardBadge(req.user.id, "python_master");

  res.json({ ok: true });
});

export function ensureRoadmap(userId) {
  const topics = db.prepare("SELECT * FROM topics ORDER BY order_index ASC").all();
  const existingCount = db.prepare("SELECT COUNT(*) as n FROM roadmap_nodes WHERE user_id=?").get(userId).n;
  if (existingCount >= topics.length) return;

  topics.forEach((t, i) => {
    const has = db.prepare("SELECT id FROM roadmap_nodes WHERE user_id=? AND topic_id=?").get(userId, t.id);
    if (has) return;
    const status = i === 0 ? "current" : "locked";
    db.prepare(
      "INSERT INTO roadmap_nodes (id, user_id, topic_id, status, order_index) VALUES (?, ?, ?, ?, ?)"
    ).run(nanoid(), userId, t.id, status, i);
  });
}

export default router;
