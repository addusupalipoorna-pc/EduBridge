from datetime import datetime, timezone
from typing import Any, Optional

from flask import Blueprint, g, jsonify, request

from ..db import execute_sql, new_id, query_all, query_one
from ..middleware.auth import require_auth

badges_bp = Blueprint("badges", __name__)

BADGE_CATALOG: dict[str, dict[str, Any]] = {
    "first_step": {
        "id": "first_step",
        "title": "First Steps Pioneer",
        "category": "Milestone",
        "rarity": "common",
        "icon": "🌱",
        "description": "Completed your first programming topic lecture on EduBridge AI.",
        "xp_reward": 50,
    },
    "python_functions": {
        "id": "python_functions",
        "title": "Function Wizard",
        "category": "Python",
        "rarity": "rare",
        "icon": "⚡",
        "description": "Mastered function signatures, return parameters, and call stacks.",
        "xp_reward": 100,
    },
    "python_master": {
        "id": "python_master",
        "title": "Python Grandmaster",
        "category": "Python",
        "rarity": "legendary",
        "icon": "🐍",
        "description": "Completed the entire Python Developer track from foundations to OOP.",
        "xp_reward": 500,
    },
    "c_architect": {
        "id": "c_architect",
        "title": "Memory Architect",
        "category": "C Programming",
        "rarity": "epic",
        "icon": "⚙️",
        "description": "Mastered direct memory management, pointer dereferencing, and stack/heap allocation.",
        "xp_reward": 250,
    },
    "cpp_templar": {
        "id": "cpp_templar",
        "title": "STL Templar",
        "category": "C++",
        "rarity": "epic",
        "icon": "🛡️",
        "description": "Built high-performance algorithms using C++ STL containers and RAII.",
        "xp_reward": 250,
    },
    "java_titan": {
        "id": "java_titan",
        "title": "Enterprise Titan",
        "category": "Java",
        "rarity": "rare",
        "icon": "☕",
        "description": "Mastered Object-Oriented Polymorphism and JVM runtime streams.",
        "xp_reward": 200,
    },
    "dsa_champion": {
        "id": "dsa_champion",
        "title": "Algorithm Champion",
        "category": "Algorithms",
        "rarity": "mythic",
        "icon": "💎",
        "description": "Mastered Binary Search, Graph Traversals, and Dynamic Programming.",
        "xp_reward": 600,
    },
    "sql_maestro": {
        "id": "sql_maestro",
        "title": "Relational Maestro",
        "category": "Databases",
        "rarity": "rare",
        "icon": "🗄️",
        "description": "Crafted complex multi-table SQL queries with INNER/LEFT JOINs and aggregation.",
        "xp_reward": 150,
    },
    "codelab_prodigy": {
        "id": "codelab_prodigy",
        "title": "Code Lab Prodigy",
        "category": "Problem Solving",
        "rarity": "legendary",
        "icon": "🏆",
        "description": "Solved multi-case coding challenges and passed automated test suites.",
        "xp_reward": 350,
    },
    "quiz_streak": {
        "id": "quiz_streak",
        "title": "Diagnostic Ace",
        "category": "Retention",
        "rarity": "common",
        "icon": "🎯",
        "description": "Scored 100% accuracy on adaptive diagnostic practice quizzes.",
        "xp_reward": 75,
    },
}


def award_badge(user_id: str, badge_id: str) -> Optional[dict[str, Any]]:
    badge = BADGE_CATALOG.get(badge_id)
    if not badge:
        return None
    existing = query_one("SELECT id FROM user_badges WHERE user_id = ? AND badge_id = ?", (user_id, badge_id))
    if existing:
        return None

    row_id = new_id("b_")
    execute_sql(
        """INSERT INTO user_badges (id, user_id, badge_id, title, category, rarity, icon, description, xp_reward)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        (
            row_id,
            user_id,
            badge["id"],
            badge["title"],
            badge["category"],
            badge["rarity"],
            badge["icon"],
            badge["description"],
            badge["xp_reward"],
        ),
    )
    execute_sql("UPDATE users SET xp = COALESCE(xp, 0) + ? WHERE id = ?", (badge["xp_reward"], user_id))
    return {**badge, "id": row_id, "unlocked_at": datetime.now(timezone.utc).isoformat()}


@badges_bp.get("/my-badges")
@require_auth
def my_badges():
    earned = query_all("SELECT * FROM user_badges WHERE user_id = ? ORDER BY unlocked_at DESC", (g.user["id"],))
    earned_map = {b["badge_id"]: b for b in earned}
    all_badges = []
    for b in BADGE_CATALOG.values():
        ub = earned_map.get(b["id"])
        all_badges.append({**b, "is_unlocked": ub is not None, "unlocked_at": ub["unlocked_at"] if ub else None})
    total_xp = sum(b.get("xp_reward") or 0 for b in earned)
    return jsonify(
        {
            "earned_count": len(earned),
            "total_available": len(BADGE_CATALOG),
            "total_badge_xp": total_xp,
            "earned_badges": earned,
            "all_badges": all_badges,
        }
    )


@badges_bp.post("/unlock")
@require_auth
def unlock_badge():
    body = request.get_json(silent=True) or {}
    badge_id = body.get("badgeId")
    if not badge_id:
        return jsonify({"error": "badgeId is required."}), 400
    newly_awarded = award_badge(g.user["id"], badge_id)
    return jsonify({"success": True, "newly_awarded": newly_awarded})
