import { Router } from "express";
import { nanoid } from "nanoid";
import db from "../db.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();

// Master catalog of all available badges
export const BADGE_CATALOG = {
  // Python & Coding Badges
  first_step: {
    id: "first_step",
    title: "First Steps Pioneer",
    category: "Milestone",
    rarity: "common",
    icon: "🌱",
    description: "Completed your first programming topic lecture on EduBridge AI.",
    xp_reward: 50,
  },
  python_functions: {
    id: "python_functions",
    title: "Function Wizard",
    category: "Python",
    rarity: "rare",
    icon: "⚡",
    description: "Mastered function signatures, return parameters, and call stacks.",
    xp_reward: 100,
  },
  python_master: {
    id: "python_master",
    title: "Python Grandmaster",
    category: "Python",
    rarity: "legendary",
    icon: "🐍",
    description: "Completed the entire Python Developer track from foundations to OOP.",
    xp_reward: 500,
  },
  c_architect: {
    id: "c_architect",
    title: "Memory Architect",
    category: "C Programming",
    rarity: "epic",
    icon: "⚙️",
    description: "Mastered direct memory management, pointer dereferencing, and stack/heap allocation.",
    xp_reward: 250,
  },
  cpp_templar: {
    id: "cpp_templar",
    title: "STL Templar",
    category: "C++",
    rarity: "epic",
    icon: "🛡️",
    description: "Built high-performance algorithms using C++ STL containers and RAII.",
    xp_reward: 250,
  },
  java_titan: {
    id: "java_titan",
    title: "Enterprise Titan",
    category: "Java",
    rarity: "rare",
    icon: "☕",
    description: "Mastered Object-Oriented Polymorphism and JVM runtime streams.",
    xp_reward: 200,
  },
  dsa_champion: {
    id: "dsa_champion",
    title: "Algorithm Champion",
    category: "Algorithms",
    rarity: "mythic",
    icon: "💎",
    description: "Mastered Binary Search, Graph Traversals, and Dynamic Programming.",
    xp_reward: 600,
  },
  sql_maestro: {
    id: "sql_maestro",
    title: "Relational Maestro",
    category: "Databases",
    rarity: "rare",
    icon: "🗄️",
    description: "Crafted complex multi-table SQL queries with INNER/LEFT JOINs and aggregation.",
    xp_reward: 150,
  },
  codelab_prodigy: {
    id: "codelab_prodigy",
    title: "Code Lab Prodigy",
    category: "Problem Solving",
    rarity: "legendary",
    icon: "🏆",
    description: "Solved multi-case coding challenges and passed automated test suites.",
    xp_reward: 350,
  },
  quiz_streak: {
    id: "quiz_streak",
    title: "Diagnostic Ace",
    category: "Retention",
    rarity: "common",
    icon: "🎯",
    description: "Scored 100% accuracy on adaptive diagnostic practice quizzes.",
    xp_reward: 75,
  },
};

/**
 * Award a badge to a user if not already earned
 */
export function awardBadge(userId, badgeId) {
  const badge = BADGE_CATALOG[badgeId];
  if (!badge) return null;

  const existing = db
    .prepare("SELECT id FROM user_badges WHERE user_id = ? AND badge_id = ?")
    .get(userId, badgeId);

  if (existing) return null; // Already unlocked

  const id = `b_${nanoid()}`;
  db.prepare(
    `INSERT INTO user_badges (id, user_id, badge_id, title, category, rarity, icon, description, xp_reward)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    userId,
    badge.id,
    badge.title,
    badge.category,
    badge.rarity,
    badge.icon,
    badge.description,
    badge.xp_reward
  );

  // Increase user XP
  db.prepare("UPDATE users SET xp = COALESCE(xp, 0) + ? WHERE id = ?").run(badge.xp_reward, userId);

  return { ...badge, id, unlocked_at: new Date().toISOString() };
}

// Ensure default user has starter badges if none exist
export function seedUserBadgesIfEmpty(userId) {
  const count = db.prepare("SELECT COUNT(*) as n FROM user_badges WHERE user_id = ?").get(userId).n;
  if (count === 0) {
    awardBadge(userId, "first_step");
    awardBadge(userId, "python_functions");
    awardBadge(userId, "codelab_prodigy");
    awardBadge(userId, "quiz_streak");
  }
}

// GET /api/badges/my-badges
router.get("/my-badges", requireAuth, (req, res) => {
  seedUserBadgesIfEmpty(req.user.id);

  const earned = db
    .prepare("SELECT * FROM user_badges WHERE user_id = ? ORDER BY unlocked_at DESC")
    .all(req.user.id);

  const earnedIds = new Set(earned.map((b) => b.badge_id));

  const allBadges = Object.values(BADGE_CATALOG).map((b) => {
    const isEarned = earnedIds.has(b.id);
    const userBadge = earned.find((ub) => ub.badge_id === b.id);
    return {
      ...b,
      is_unlocked: isEarned,
      unlocked_at: userBadge ? userBadge.unlocked_at : null,
    };
  });

  const totalXp = earned.reduce((sum, b) => sum + (b.xp_reward || 0), 0);

  res.json({
    earned_count: earned.length,
    total_available: Object.keys(BADGE_CATALOG).length,
    total_badge_xp: totalXp,
    earned_badges: earned,
    all_badges: allBadges,
  });
});

// POST /api/badges/unlock
router.post("/unlock", requireAuth, (req, res) => {
  const { badgeId } = req.body;
  if (!badgeId) return res.status(400).json({ error: "badgeId is required." });

  const newlyAwarded = awardBadge(req.user.id, badgeId);
  res.json({ success: true, newly_awarded: newlyAwarded });
});

export default router;
