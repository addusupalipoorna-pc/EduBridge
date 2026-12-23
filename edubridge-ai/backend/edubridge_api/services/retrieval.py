import re
from typing import Any, Optional

from ..db import query_all


def _tokenize(text: str) -> list[str]:
    cleaned = re.sub(r"[^a-z0-9\u0C00-\u0C7F\u0900-\u097F\u0B80-\u0BFF\s]", " ", (text or "").lower())
    return [tok for tok in cleaned.split() if tok]


def _adjacent_level(a: str, b: str) -> bool:
    order = ["beginner", "intermediate", "advanced"]
    if a not in order or b not in order:
        return False
    return abs(order.index(a) - order.index(b)) == 1


def retrieve_context(
    *,
    question: str,
    topic_id: Optional[str],
    concept_id: Optional[str],
    level: str = "beginner",
    language: str = "en",
    limit: int = 3,
) -> dict[str, Any]:
    chunks = query_all(
        """SELECT sc.*, sd.title as source_title, sd.author_org, sd.license, sd.url, sd.section
           FROM source_chunks sc
           JOIN source_documents sd ON sd.id = sc.source_id
           WHERE (sc.topic_id = ? OR sc.concept_id = ?)""",
        (topic_id, concept_id),
    )
    if not chunks:
        return {"chunks": [], "sufficient": False}

    q_words = _tokenize(question)
    scored = []
    for c in chunks:
        score = 0
        kw = [s.strip() for s in (c.get("keywords") or "").lower().split(",") if s.strip()]
        content_words = set(_tokenize(c.get("content", "")))
        for w in q_words:
            if w in kw:
                score += 3
            if w in content_words:
                score += 1
        if c.get("concept_id") == concept_id:
            score += 4
        if c.get("level") == level:
            score += 3
        elif _adjacent_level(c.get("level", ""), level):
            score += 1
        if c.get("language") == language:
            score += 5
        elif c.get("language") == "en":
            score += 1
        scored.append({**c, "score": score})

    scored.sort(key=lambda x: x["score"], reverse=True)
    top = [c for c in scored if c["score"] > 0][:limit]
    return {"chunks": top, "sufficient": len(top) > 0}
