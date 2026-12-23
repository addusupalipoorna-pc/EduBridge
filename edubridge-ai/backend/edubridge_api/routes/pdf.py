import json
import re
from datetime import datetime, timedelta, timezone
from typing import Any

from flask import Blueprint, g, jsonify, request

from ..db import execute_sql, new_id, query_all, query_one, transaction
from ..middleware.auth import require_auth
from ..middleware.consent import has_consent
from ..middleware.security import (
    rate_limit,
    sanitize_prompt_input,
    sanitize_text,
    upload_limiter,
    validate_study_document_buffer,
)
from ..services.gcp_service import delete_gcs_object, generate_gcs_signed_url, get_gcp_config, upload_bytes_to_gcs
from ..services.gemini_service import (
    analyze_all_concepts,
    generate_flashcards_from_content,
    generate_text_with_gemini,
    get_ai_config_status,
)
from ..services.ml_client import (
    process_pdf_with_ml_service,
    process_text_with_ml_service,
    query_rag_chunks,
)

pdf_bp = Blueprint("pdf", __name__)


def _serialize_doc(d: dict[str, Any]) -> dict[str, Any]:
    return {
        **d,
        "key_concepts": json.loads(d.get("key_concepts_json") or "[]"),
        "concept_details": json.loads(d.get("concept_details_json") or "[]"),
    }


def _persist_processed_document(
    *,
    user_id: str,
    original_name: str,
    file_size: int,
    processed: dict[str, Any],
    raw_bytes: bytes | None = None,
    mimetype: str = "application/pdf",
) -> dict[str, Any]:
    doc_id = new_id()
    safe_name = re.sub(r"[^a-zA-Z0-9._-]", "_", original_name)[:140]

    gcs_object_name = None
    gcs_bucket = None
    gcs_status = "local-sqlite-only"
    gcp_cfg = get_gcp_config()
    if raw_bytes is not None and gcp_cfg.get("bucketName") and has_consent(user_id, "data_collection_consent"):
        candidate_key = f"users/{user_id}/documents/{doc_id}_{safe_name}"
        gcs_res = upload_bytes_to_gcs(
            raw_bytes,
            candidate_key,
            content_type=mimetype or "application/octet-stream",
            metadata={"document_id": doc_id, "user_id": user_id},
        )
        if gcs_res.get("uploaded"):
            gcs_object_name = candidate_key
            gcs_bucket = gcs_res.get("bucket")
            gcs_status = "uploaded-private"
        else:
            gcs_status = gcs_res.get("status") or "local-fallback"

    final_summary = processed.get("summary") or ""
    summary_provider = "local-extractive-summarizer"
    summary_is_live = False
    fallback_reason = None

    chunks = processed.get("chunks") or []
    if chunks:
        sample = "\n".join(f"[Page {c.get('page_number', 1)}] {c.get('content', '')}" for c in chunks[:8])
        gem_res = generate_text_with_gemini(
            system_instruction="Summarize this study material clearly in structured bullet points covering every major section/chapter, grounded strictly in the provided text.",
            prompt=sample,
        )
        if gem_res.get("text"):
            final_summary = gem_res["text"]
            summary_provider = gem_res["provider"]
            summary_is_live = True
        else:
            fallback_reason = gem_res.get("fallbackReason")

    concept_analysis = analyze_all_concepts(
        title=original_name,
        chunks=chunks,
        fallback_concepts=processed.get("concept_details") or [],
    )

    execute_sql(
        """INSERT INTO pdf_documents (id, user_id, filename, original_name, file_size, page_count, extracted_text_len, summary, key_concepts_json, concept_details_json, gcs_object_name, gcs_bucket, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ready')""",
        (
            doc_id,
            user_id,
            safe_name,
            original_name[:180],
            file_size,
            processed.get("page_count") or 1,
            processed.get("extracted_text_len") or 0,
            final_summary,
            json.dumps(processed.get("key_concepts") or []),
            json.dumps(concept_analysis.get("concepts") or []),
            gcs_object_name,
            gcs_bucket,
        ),
    )

    with transaction() as conn:
        for ch in chunks:
            conn.execute(
                """INSERT INTO pdf_chunks (id, document_id, user_id, chunk_index, page_number, content, embedding_json)
                   VALUES (?, ?, ?, ?, ?, ?, ?)""",
                (
                    new_id(),
                    doc_id,
                    user_id,
                    ch["chunk_index"],
                    ch.get("page_number") or 1,
                    ch["content"],
                    json.dumps(ch.get("embedding") or []),
                ),
            )

    card_gen = generate_flashcards_from_content(
        title=original_name,
        summary=final_summary,
        key_concepts=processed.get("key_concepts") or [],
        chunks=chunks,
    )
    saved_cards = []
    with transaction() as conn:
        for card in card_gen.get("flashcards") or []:
            cid = new_id()
            conn.execute(
                """INSERT INTO flashcards (id, user_id, document_id, topic_title, front, back, difficulty)
                   VALUES (?, ?, ?, ?, ?, ?, ?)""",
                (cid, user_id, doc_id, original_name, card["front"], card["back"], card["difficulty"]),
            )
            saved_cards.append({"id": cid, **card, "document_id": doc_id})

    execute_sql("UPDATE users SET xp = xp + 25 WHERE id = ?", (user_id,))

    return {
        "document": {
            "id": doc_id,
            "original_name": original_name,
            "file_size": file_size,
            "page_count": processed.get("page_count"),
            "extracted_text_len": processed.get("extracted_text_len"),
            "summary": final_summary,
            "key_concepts": processed.get("key_concepts") or [],
            "concept_details": concept_analysis.get("concepts") or [],
            "concepts_provider": concept_analysis.get("aiProvider"),
            "concepts_is_live_gemini": concept_analysis.get("isLiveGemini"),
            "embedding_provider": processed.get("embedding_provider"),
            "summary_provider": summary_provider,
            "summary_is_live_gemini": summary_is_live,
            "flashcards_provider": card_gen.get("aiProvider"),
            "gcs_storage_status": gcs_status,
            "gcs_object_name": gcs_object_name,
            "fallback_reason": fallback_reason,
            "chunk_count": len(chunks),
        },
        "chunks": [
            {
                "chunk_index": c["chunk_index"],
                "page_number": c.get("page_number") or 1,
                "content": c["content"],
            }
            for c in chunks
        ],
        "flashcards": saved_cards,
    }


@pdf_bp.get("/")
@require_auth
def list_pdfs():
    documents = [
        _serialize_doc(d)
        for d in query_all(
            """SELECT id, original_name, file_size, page_count, extracted_text_len, summary, key_concepts_json, concept_details_json, status, created_at
               FROM pdf_documents WHERE user_id = ? ORDER BY created_at DESC""",
            (g.user["id"],),
        )
    ]
    flashcards = query_all(
        "SELECT * FROM flashcards WHERE user_id = ? ORDER BY next_review_at ASC, created_at DESC",
        (g.user["id"],),
    )
    return jsonify({"documents": documents, "flashcards": flashcards, "aiConfig": get_ai_config_status()})


@pdf_bp.post("/upload")
@require_auth
@rate_limit(upload_limiter)
def upload_pdf():
    try:
        file_obj = request.files.get("file")
        if not file_obj or not file_obj.filename:
            return jsonify({"error": "Please select a study file to upload."}), 400
        buf = file_obj.read()
        ok, err_or_ext = validate_study_document_buffer(buf, file_obj.filename, file_obj.mimetype or "", False)
        if not ok:
            return jsonify({"error": err_or_ext}), 400

        processed = process_pdf_with_ml_service(buf, file_obj.filename, file_obj.mimetype or "application/octet-stream")
        saved = _persist_processed_document(
            user_id=g.user["id"],
            original_name=file_obj.filename,
            file_size=len(buf),
            processed=processed,
            raw_bytes=buf,
            mimetype=file_obj.mimetype or "application/octet-stream",
        )
        return jsonify(saved), 201
    except Exception as exc:
        print(f"Document upload error: {exc}")
        status = 400 if "(400)" in str(exc) else 500
        return jsonify({"error": str(exc) or "Failed to process document. Ensure ML service is running."}), status


@pdf_bp.post("/from-text")
@require_auth
def from_text():
    try:
        body = request.get_json(silent=True) or {}
        title = sanitize_text(body.get("title") or "Pasted Study Notes", 140) or "Pasted Study Notes"
        raw_text = body.get("text")
        text = raw_text.strip() if isinstance(raw_text, str) else ""
        if len(text) < 20:
            return jsonify({"error": "Please enter at least 20 characters of study text to analyze."}), 400

        processed = process_text_with_ml_service(title, text[:200000])
        saved = _persist_processed_document(
            user_id=g.user["id"],
            original_name=f"{title}.txt",
            file_size=len(text.encode("utf-8")),
            processed=processed,
        )
        return jsonify(saved), 201
    except Exception as exc:
        print(f"Raw text processing error: {exc}")
        return jsonify({"error": str(exc) or "Failed to process study text."}), 500


@pdf_bp.get("/<doc_id>")
@require_auth
def get_pdf_detail(doc_id: str):
    doc = query_one("SELECT * FROM pdf_documents WHERE id = ? AND user_id = ?", (doc_id, g.user["id"]))
    if not doc:
        return jsonify({"error": "Document not found."}), 404
    chunks = query_all(
        "SELECT id, chunk_index, page_number, content FROM pdf_chunks WHERE document_id = ? AND user_id = ? ORDER BY chunk_index ASC",
        (doc["id"], g.user["id"]),
    )
    flashcards = query_all(
        "SELECT * FROM flashcards WHERE document_id = ? AND user_id = ?",
        (doc["id"], g.user["id"]),
    )
    return jsonify({"document": _serialize_doc(doc), "chunks": chunks, "flashcards": flashcards})


@pdf_bp.post("/<doc_id>/analyze")
@require_auth
def analyze_pdf(doc_id: str):
    doc = query_one("SELECT * FROM pdf_documents WHERE id = ? AND user_id = ?", (doc_id, g.user["id"]))
    if not doc:
        return jsonify({"error": "Document not found."}), 404
    chunks = query_all(
        "SELECT chunk_index, page_number, content FROM pdf_chunks WHERE document_id = ? AND user_id = ? ORDER BY chunk_index ASC",
        (doc["id"], g.user["id"]),
    )
    existing_details = json.loads(doc.get("concept_details_json") or "[]")
    analysis = analyze_all_concepts(
        title=doc["original_name"],
        chunks=chunks,
        fallback_concepts=existing_details,
    )
    execute_sql(
        "UPDATE pdf_documents SET concept_details_json = ? WHERE id = ? AND user_id = ?",
        (json.dumps(analysis["concepts"]), doc["id"], g.user["id"]),
    )
    return jsonify(analysis)


@pdf_bp.post("/<doc_id>/ask")
@require_auth
def ask_pdf(doc_id: str):
    doc = query_one("SELECT * FROM pdf_documents WHERE id = ? AND user_id = ?", (doc_id, g.user["id"]))
    if not doc:
        return jsonify({"error": "Document not found."}), 404

    body = request.get_json(silent=True) or {}
    question, flagged = sanitize_prompt_input(body.get("question"), 1500)
    if not question:
        return jsonify({"error": "Prompt or question is required."}), 400

    chunks = query_all(
        "SELECT chunk_index, page_number, content FROM pdf_chunks WHERE document_id = ? AND user_id = ? ORDER BY chunk_index ASC",
        (doc["id"], g.user["id"]),
    )
    is_broad = bool(re.search(r"all concepts|summarize|overview|every|full document|study guide|exam questions", question, re.I))
    retrieval = query_rag_chunks(question, chunks, 8 if is_broad else 5)
    matches = retrieval.get("matches") or []

    if not matches:
        return jsonify(
            {
                "answer": "No relevant passages were found in this document for that prompt.",
                "sources": [],
                "grounded": True,
                "retrievalProvider": retrieval.get("provider"),
                "isLiveGemini": False,
                "flaggedPrompt": flagged,
            }
        )

    context_block = "\n\n".join(
        f"[Source {i + 1} · Page {m['page_number']}] {m['content']}" for i, m in enumerate(matches)
    )
    gem_res = generate_text_with_gemini(
        system_instruction="You are EduBridge AI's Document Study Assistant. Reply thoroughly to the student's prompt STRICTLY using the retrieved document excerpts below. Always cite page numbers like [Page X]. Never invent facts outside the document.",
        prompt=f"Document: {doc['original_name']}\n\nRetrieved Excerpts:\n{context_block}\n\nStudent Prompt: {question}",
    )

    if gem_res.get("text"):
        answer = gem_res["text"]
        ai_provider = gem_res["provider"]
        is_live = True
        fallback_reason = None
    else:
        ai_provider = "local-rag-extractive-fallback"
        is_live = False
        fallback_reason = gem_res.get("fallbackReason") or "not_configured"
        hint = (
            "Gemini API quota reached — displaying direct local TF-IDF/SVD retrieved excerpts."
            if fallback_reason == "quota_exceeded"
            else (
                "Gemini API key not configured — displaying direct local TF-IDF/SVD retrieved excerpts."
                if fallback_reason == "not_configured"
                else "Gemini API temporarily unavailable — displaying direct local TF-IDF/SVD retrieved excerpts."
            )
        )
        excerpts = "\n\n".join(f"- **[Page {m['page_number']}]** {m['content']}" for m in matches)
        answer = f'### Grounded Reply from "{doc["original_name"]}"\n\nBased on the retrieved sections of your uploaded document:\n\n{excerpts}\n\n*({hint})*'

    return jsonify(
        {
            "answer": answer,
            "grounded": True,
            "aiProvider": ai_provider,
            "isLiveGemini": is_live,
            "fallbackReason": fallback_reason,
            "retrievalProvider": retrieval.get("provider"),
            "flaggedPrompt": flagged,
            "sources": [
                {
                    "page_number": m["page_number"],
                    "chunk_index": m["chunk_index"],
                    "score": m["score"],
                    "excerpt": m["content"][:220] + ("..." if len(m["content"]) > 220 else ""),
                }
                for m in matches
            ],
        }
    )


@pdf_bp.post("/flashcards/<card_id>/review")
@require_auth
def review_flashcard(card_id: str):
    card = query_one("SELECT * FROM flashcards WHERE id = ? AND user_id = ?", (card_id, g.user["id"]))
    if not card:
        return jsonify({"error": "Flashcard not found."}), 404

    body = request.get_json(silent=True) or {}
    rating = body.get("rating") or "good"
    q = {"again": 1, "hard": 3, "good": 4, "easy": 5}.get(rating, 4)

    new_ease = max(1.3, (card.get("ease_factor") or 2.5) + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)))
    if q < 3:
        new_interval = 1
    elif card["review_count"] == 0:
        new_interval = 1
    elif card["review_count"] == 1:
        new_interval = 3
    else:
        new_interval = round((card.get("interval_days") or 1) * new_ease)
    next_date = (datetime.now(timezone.utc).date() + timedelta(days=new_interval)).isoformat()

    execute_sql(
        "UPDATE flashcards SET ease_factor = ?, interval_days = ?, next_review_at = ?, review_count = review_count + 1 WHERE id = ?",
        (round(new_ease, 2), new_interval, next_date, card["id"]),
    )
    execute_sql("UPDATE users SET xp = xp + 5 WHERE id = ?", (g.user["id"],))
    return jsonify({"ok": True, "nextReviewAt": next_date, "intervalDays": new_interval})


@pdf_bp.get("/<doc_id>/download-url")
@require_auth
def get_pdf_download_url(doc_id: str):
    doc = query_one("SELECT id, user_id, gcs_object_name, original_name FROM pdf_documents WHERE id = ? AND user_id = ?", (doc_id, g.user["id"]))
    if not doc:
        return jsonify({"error": "Document not found."}), 404
    if not doc.get("gcs_object_name"):
        return jsonify({"ok": False, "storage": "local", "reason": "Document is stored in local chunks without GCS object key."})
    signed = generate_gcs_signed_url(doc["gcs_object_name"], expiration_minutes=15)
    if not signed.get("ok"):
        return jsonify(signed), 503
    return jsonify(signed)


@pdf_bp.delete("/<doc_id>")
@require_auth
def delete_pdf(doc_id: str):
    doc = query_one("SELECT id, gcs_object_name FROM pdf_documents WHERE id = ? AND user_id = ?", (doc_id, g.user["id"]))
    if not doc:
        return jsonify({"error": "Document not found."}), 404
    if doc.get("gcs_object_name"):
        delete_gcs_object(doc["gcs_object_name"])
    execute_sql("DELETE FROM pdf_documents WHERE id = ? AND user_id = ?", (doc_id, g.user["id"]))
    return jsonify({"ok": True})
