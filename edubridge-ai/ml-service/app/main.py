from __future__ import annotations

import os
from pathlib import Path
from typing import Any, Dict, List, Optional

from dotenv import load_dotenv
from fastapi import FastAPI, File, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from .rag_engine import (
    chunk_pages,
    compute_embeddings,
    extract_document_pages,
    extract_pdf_pages,
    extract_summary_and_concepts,
    get_ml_ai_provider_status,
    retrieve_top_chunks,
)
from .retention_model import generate_forgetting_curve, get_model_registry_status, predict_retention_batch

load_dotenv()
_backend_env = Path(__file__).resolve().parents[2] / "backend" / ".env"
if _backend_env.exists():
    load_dotenv(_backend_env, override=False)

app = FastAPI(
    title="EduBridge AI ML & RAG Microservice",
    version="1.0.0",
    description="Scikit-learn retention prediction engine, forgetting curve modeling, and PDF RAG pipeline.",
)

_allowed_origins = [
    o.strip().rstrip("/")
    for o in os.getenv(
        "ML_CORS_ORIGINS",
        f"{os.getenv('BACKEND_URL', 'http://localhost:4000')},{os.getenv('FRONTEND_URL', 'http://localhost:5174')},http://127.0.0.1:4000,http://127.0.0.1:5174",
    ).split(",")
    if o.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=_allowed_origins,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization", "X-Internal-Token"],
)


@app.middleware("http")
async def verify_internal_service_token(request: Request, call_next):
    expected_tok = (os.getenv("ML_INTERNAL_TOKEN") or "").strip()
    if expected_tok and request.url.path != "/health" and request.method != "OPTIONS":
        provided = (request.headers.get("X-Internal-Token") or "").strip()
        if provided != expected_tok:
            return JSONResponse(status_code=401, content={"detail": "Unauthorized internal service call."})
    return await call_next(request)


class TopicObservation(BaseModel):
    study_topic_id: Optional[str] = None
    title: str = "Topic"
    days_since_study: float = 0.0
    revision_count: int = 0
    quiz_score_pct: float = 70.0
    previous_performance_pct: Optional[float] = None
    difficulty: str = "medium"
    study_duration_minutes: float = 30.0
    confidence_level: float = 3.0
    revision_effectiveness: float = 0.0
    measured_recall_pct: Optional[float] = None
    observed_retention_pct: Optional[float] = None
    observed_at: Optional[str] = None
    notes_nlp: Optional[Dict[str, Any]] = None
    session_sequence: Optional[List[Dict[str, Any]]] = None


class RetentionPredictRequest(BaseModel):
    topics: List[TopicObservation] = Field(default_factory=list)
    historical_observations: List[TopicObservation] = Field(default_factory=list)
    thresholds: Optional[Dict[str, float]] = None
    force_retrain: bool = False


class CurveRequest(BaseModel):
    topic: TopicObservation
    horizon_days: int = 14


class ChunkInput(BaseModel):
    chunk_index: int = 0
    page_number: int = 1
    content: str


class RagQueryRequest(BaseModel):
    question: str
    chunks: List[ChunkInput]
    top_k: int = 4


@app.get("/health")
def health() -> Dict[str, Any]:
    ai_status = get_ml_ai_provider_status()
    return {
        "ok": True,
        "service": "edubridge-ml-rag-service",
        "gemini_configured": ai_status["gemini_configured"],
        "ai": ai_status,
    }


@app.post("/retention/predict")
def retention_predict(req: RetentionPredictRequest) -> Dict[str, Any]:
    if not req.topics:
        return {"predictions": [], "model_metrics": None}
    topics_dict = [t.model_dump() for t in req.topics]
    hist_dict = [h.model_dump() for h in req.historical_observations]
    return predict_retention_batch(
        topics_dict,
        hist_dict,
        thresholds=req.thresholds,
        force_retrain=req.force_retrain,
    )


@app.get("/retention/models")
def retention_models() -> Dict[str, Any]:
    return get_model_registry_status()


@app.post("/retention/curve")
def retention_curve(req: CurveRequest) -> Dict[str, Any]:
    return {
        "title": req.topic.title,
        "curve": generate_forgetting_curve(req.topic.model_dump(), horizon_days=max(7, min(30, req.horizon_days))),
    }


@app.post("/rag/process-pdf")
async def rag_process_pdf(file: UploadFile = File(...)) -> Dict[str, Any]:
    return await rag_process_document(file)


@app.post("/rag/process-document")
async def rag_process_document(file: UploadFile = File(...)) -> Dict[str, Any]:
    if not file.filename:
        raise HTTPException(status_code=400, detail="Filename is required.")
    file_bytes = await file.read()
    if len(file_bytes) == 0:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")
    if len(file_bytes) > 15 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="Document exceeds 15 MB limit.")

    try:
        extracted = extract_document_pages(file_bytes, file.filename)
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Could not extract text from file: {exc}")

    if not extracted["pages"]:
        raise HTTPException(status_code=400, detail="No readable text could be extracted from this file.")

    chunks = chunk_pages(extracted["pages"])
    emb_res = compute_embeddings([c["content"] for c in chunks])
    for idx, ch in enumerate(chunks):
        ch["embedding"] = emb_res["embeddings"][idx] if idx < len(emb_res["embeddings"]) else []

    summary_data = extract_summary_and_concepts(extracted["pages"])
    return {
        "page_count": extracted["page_count"],
        "extracted_text_len": extracted["extracted_text_len"],
        "full_text": extracted["full_text"],
        "summary": summary_data["summary"],
        "key_concepts": summary_data["key_concepts"],
        "concept_details": summary_data["concept_details"],
        "embedding_provider": emb_res["provider"],
        "chunks": chunks,
    }


class RawTextProcessRequest(BaseModel):
    title: str = "Pasted Study Notes"
    text: str


@app.post("/rag/process-text")
def rag_process_text(req: RawTextProcessRequest) -> Dict[str, Any]:
    if not req.text or not req.text.strip():
        raise HTTPException(status_code=400, detail="Text content cannot be empty.")
    extracted = extract_document_pages(req.text.encode("utf-8"), f"{req.title}.txt")
    chunks = chunk_pages(extracted["pages"])
    emb_res = compute_embeddings([c["content"] for c in chunks])
    for idx, ch in enumerate(chunks):
        ch["embedding"] = emb_res["embeddings"][idx] if idx < len(emb_res["embeddings"]) else []
    summary_data = extract_summary_and_concepts(extracted["pages"])
    return {
        "page_count": extracted["page_count"],
        "extracted_text_len": extracted["extracted_text_len"],
        "full_text": extracted["full_text"],
        "summary": summary_data["summary"],
        "key_concepts": summary_data["key_concepts"],
        "concept_details": summary_data["concept_details"],
        "embedding_provider": emb_res["provider"],
        "chunks": chunks,
    }


@app.post("/rag/query")
def rag_query(req: RagQueryRequest) -> Dict[str, Any]:
    chunks = [c.model_dump() for c in req.chunks]
    return retrieve_top_chunks(req.question, chunks, top_k=max(1, min(8, req.top_k)))
