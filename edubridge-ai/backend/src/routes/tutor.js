import { Router } from "express";
import db from "../db.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { askTutor } from "../services/tutor.js";

const router = Router();

// Student asking AI Tutor
router.post("/ask", requireAuth, async (req, res) => {
  const { topicId, conceptId, question, action, language } = req.body;
  if (!topicId || !question) {
    return res.status(400).json({ error: "topicId and question are required." });
  }
  const user = db.prepare("SELECT * FROM users WHERE id = ?").get(req.user.id);
  try {
    const answer = await askTutor({ user, topicId, conceptId, question, action, language });
    res.json(answer);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "The AI Tutor couldn't respond right now. Please try again." });
  }
});

// Student history
router.get("/history", requireAuth, (req, res) => {
  const { topicId } = req.query;
  const rows = db
    .prepare(
      `SELECT * FROM ai_conversations WHERE user_id = ? AND topic_id = ? ORDER BY created_at ASC`
    )
    .all(req.user.id, topicId);
  res.json({
    messages: rows.map((r) => ({ ...r, sources: JSON.parse(r.sources_json || "[]") })),
  });
});

// Teacher Monitoring of Student AI Conversations
router.get("/teacher/conversations", requireAuth, requireRole("teacher"), (req, res) => {
  try {
    const logs = db
      .prepare(
        `SELECT c.id, c.user_id, u.name as student_name, u.email as student_email,
                c.topic_id, t.title as topic_title, c.role, c.message, c.language,
                c.action, c.created_at
         FROM ai_conversations c
         JOIN users u ON u.id = c.user_id
         LEFT JOIN topics t ON t.id = c.topic_id
         WHERE u.role = 'student'
         ORDER BY c.created_at DESC
         LIMIT 50`
      )
      .all();

    res.json({ logs });
  } catch (err) {
    console.error("Failed to retrieve student conversations for teacher:", err);
    res.status(500).json({ error: "Failed to retrieve student AI conversation logs." });
  }
});

export default router;
