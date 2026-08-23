import db from "../db.js";

/**
 * Naive but real lexical retrieval over the curated knowledge base.
 * Scores chunks by keyword overlap with the question, then boosts
 * chunks that match the student's concept, level, and language.
 * This keeps the RAG pipeline honest: only chunks that exist in the
 * knowledge base can ever be cited. Nothing is fabricated.
 */
export function retrieveContext({ question, topicId, conceptId, level = "beginner", language = "en", limit = 3 }) {
  const chunks = db
    .prepare(
      `SELECT sc.*, sd.title as source_title, sd.author_org, sd.license, sd.url, sd.section
       FROM source_chunks sc
       JOIN source_documents sd ON sd.id = sc.source_id
       WHERE (sc.topic_id = ? OR sc.concept_id = ?)`
    )
    .all(topicId, conceptId);

  if (chunks.length === 0) return { chunks: [], sufficient: false };

  const qWords = tokenize(question);

  const scored = chunks.map((c) => {
    let score = 0;
    const kw = (c.keywords || "").toLowerCase().split(",").map((s) => s.trim());
    const contentWords = tokenize(c.content);

    for (const w of qWords) {
      if (kw.includes(w)) score += 3;
      if (contentWords.includes(w)) score += 1;
    }
    if (c.concept_id === conceptId) score += 4;
    if (c.level === level) score += 3;
    else if (adjacentLevel(c.level, level)) score += 1;
    if (c.language === language) score += 5;
    else if (c.language === "en") score += 1; // English fallback always usable for terminology

    return { ...c, score };
  });

  scored.sort((a, b) => b.score - a.score);
  const top = scored.filter((c) => c.score > 0).slice(0, limit);

  return {
    chunks: top,
    sufficient: top.length > 0,
  };
}

function tokenize(text) {
  return (text || "")
    .toLowerCase()
    .replace(/[^a-z0-9\u0C00-\u0C7F\u0900-\u097F\u0B80-\u0BFF\s]/gi, " ")
    .split(/\s+/)
    .filter(Boolean);
}

function adjacentLevel(a, b) {
  const order = ["beginner", "intermediate", "advanced"];
  return Math.abs(order.indexOf(a) - order.indexOf(b)) === 1;
}
