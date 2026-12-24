from __future__ import annotations

import io
import os
import re
import zipfile
import xml.etree.ElementTree as ET
from typing import Any, Dict, List

import numpy as np
from bs4 import BeautifulSoup
from pypdf import PdfReader
from sklearn.decomposition import TruncatedSVD
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity
from sklearn.preprocessing import normalize

SUPPORTED_TEXT_EXTS = {
    ".txt", ".md", ".csv", ".json", ".py", ".js", ".jsx", ".ts", ".tsx",
    ".sql", ".log", ".yaml", ".yml", ".xml", ".java", ".c", ".cpp",
}
SUPPORTED_IMAGE_EXTS = {".png", ".jpg", ".jpeg", ".webp"}


def _split_into_logical_pages(text: str, chars_per_page: int = 2200) -> List[Dict[str, Any]]:
    cleaned = re.sub(r"[ \t]+", " ", text).replace("\r\n", "\n").strip()
    if not cleaned:
        return []
    pages: List[Dict[str, Any]] = []
    start = 0
    page_num = 1
    while start < len(cleaned):
        end = min(len(cleaned), start + chars_per_page)
        if end < len(cleaned):
            nl = cleaned.rfind("\n", start + chars_per_page // 2, end)
            if nl > start:
                end = nl + 1
            else:
                sp = cleaned.rfind(" ", start + chars_per_page // 2, end)
                if sp > start:
                    end = sp
        seg = cleaned[start:end].strip()
        if seg:
            pages.append({"page_number": page_num, "text": seg})
            page_num += 1
        start = end
    return pages


def _resolve_ml_genai_client() -> tuple[Any, str, str]:
    """
    Resolves Google GenAI client for ML/RAG OCR & multimodal reading.
    Supports both Vertex AI (ADC + GCP project/location) and Google AI Studio API keys
    without silent fallback unless AI_ALLOW_STUDIO_FALLBACK=true.
    """
    from google import genai

    ai_provider = (os.getenv("AI_PROVIDER") or ("VERTEX_AI" if os.getenv("USE_VERTEX_AI", "").strip().lower() in ("1", "true", "yes") else "GOOGLE_AI_STUDIO")).strip().upper()
    allow_fallback = os.getenv("AI_ALLOW_STUDIO_FALLBACK", "false").strip().lower() in ("1", "true", "yes")
    project_id = (os.getenv("GOOGLE_CLOUD_PROJECT") or os.getenv("GCP_PROJECT_ID") or "").strip()
    location = (os.getenv("VERTEX_AI_LOCATION") or os.getenv("GOOGLE_CLOUD_LOCATION") or "us-central1").strip()
    vertex_model = (os.getenv("VERTEX_AI_MODEL") or os.getenv("GEMINI_MODEL") or "gemini-2.5-flash").strip()
    studio_model = (os.getenv("GEMINI_MODEL") or "gemini-2.5-flash").strip()
    api_key = (os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY") or "").strip()

    if ai_provider == "VERTEX_AI":
        if project_id:
            try:
                import pathlib
                import google.auth

                creds_path = (os.getenv("GOOGLE_APPLICATION_CREDENTIALS") or "").strip()
                gcloud_adc = pathlib.Path.home() / ("AppData/Roaming/gcloud/application_default_credentials.json" if os.name == "nt" else ".config/gcloud/application_default_credentials.json")
                in_cloud = bool(os.getenv("CLOUD_MODE", "").lower() == "true" or os.getenv("K_SERVICE") or os.getenv("CLOUD_RUN_JOB"))
                is_mocked = "mock" in getattr(google.auth.default, "__module__", "")
                if (creds_path and os.path.exists(creds_path)) or gcloud_adc.exists() or in_cloud or is_mocked:
                    creds, _ = google.auth.default()
                    if creds is not None:
                        return genai.Client(vertexai=True, project=project_id, location=location), "vertex-ai", vertex_model
            except Exception:
                pass
        if allow_fallback and api_key:
            return genai.Client(api_key=api_key), "google-ai-studio", studio_model
        return None, "vertex-ai-unconnected", vertex_model

    if api_key:
        return genai.Client(api_key=api_key), "google-ai-studio", studio_model
    return None, "local-fallback", studio_model


def get_ml_ai_provider_status() -> Dict[str, Any]:
    project_id = (os.getenv("GOOGLE_CLOUD_PROJECT") or os.getenv("GCP_PROJECT_ID") or "").strip()
    location = (os.getenv("VERTEX_AI_LOCATION") or os.getenv("GOOGLE_CLOUD_LOCATION") or "us-central1").strip()
    ai_provider = (os.getenv("AI_PROVIDER") or ("VERTEX_AI" if os.getenv("USE_VERTEX_AI", "").strip().lower() in ("1", "true", "yes") else "GOOGLE_AI_STUDIO")).strip().upper()
    api_key = (os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY") or "").strip()
    vertex_adc_ok = False
    if project_id and ai_provider == "VERTEX_AI":
        try:
            import google.auth

            creds, _ = google.auth.default()
            vertex_adc_ok = creds is not None
        except Exception:
            vertex_adc_ok = False
    return {
        "requested_provider": ai_provider,
        "gemini_configured": bool(api_key),
        "vertex_configured": bool(project_id and vertex_adc_ok),
        "vertex_project": project_id or None,
        "vertex_location": location,
        "model": (os.getenv("VERTEX_AI_MODEL") or os.getenv("GEMINI_MODEL") or "gemini-2.5-flash").strip(),
    }


def _extract_pdf_with_gemini_ocr(pdf_bytes: bytes) -> List[Dict[str, Any]]:
    try:
        from google.genai import types

        client, _provider, model = _resolve_ml_genai_client()
        if client is None:
            return []
        res = client.models.generate_content(
            model=model,
            contents=[
                types.Part.from_bytes(data=pdf_bytes, mime_type="application/pdf"),
                "Extract and transcribe ALL readable text, headings, tables, formulas, and slide/diagram notes from every page of this PDF. Prefix each page clearly as [Page 1], [Page 2], etc.",
            ],
        )
        txt = (res.text or "").strip()
        if not txt:
            return []
        # Split by [Page N] markers if Gemini included them, else split logically
        page_blocks = re.split(r"\[Page\s+(\d+)\]", txt)
        if len(page_blocks) >= 3:
            pages: List[Dict[str, Any]] = []
            for i in range(1, len(page_blocks), 2):
                p_num = int(page_blocks[i])
                p_text = re.sub(r"\s+", " ", page_blocks[i + 1]).strip()
                if p_text:
                    pages.append({"page_number": p_num, "text": p_text})
            if pages:
                return pages
        return _split_into_logical_pages(txt)
    except Exception:
        return []


def extract_pdf_pages(pdf_bytes: bytes) -> Dict[str, Any]:
    reader = PdfReader(io.BytesIO(pdf_bytes), strict=False)
    pages: List[Dict[str, Any]] = []
    for idx, page in enumerate(reader.pages):
        try:
            raw_text = page.extract_text() or ""
        except Exception:
            raw_text = ""
        cleaned = re.sub(r"\s+", " ", raw_text).strip()
        if cleaned:
            pages.append({"page_number": idx + 1, "text": cleaned})

    used_ocr = False
    if not pages and len(pdf_bytes) <= 10 * 1024 * 1024:
        # Scanned or image-only PDF: fall back to Gemini multimodal PDF extraction
        ocr_pages = _extract_pdf_with_gemini_ocr(pdf_bytes)
        if ocr_pages:
            pages = ocr_pages
            used_ocr = True

    full_text = "\n\n".join(f"[Page {p['page_number']}] {p['text']}" for p in pages)
    return {
        "page_count": max(len(reader.pages), len(pages)),
        "pages": pages,
        "full_text": full_text,
        "extracted_text_len": len(full_text),
        "used_ocr": used_ocr,
    }


def _extract_docx_pages(data: bytes) -> List[Dict[str, Any]]:
    with zipfile.ZipFile(io.BytesIO(data)) as zf:
        xml_bytes = zf.read("word/document.xml")
    root = ET.fromstring(xml_bytes)
    paragraphs: List[str] = []
    for p in root.iter():
        if p.tag.endswith("}p"):
            texts = [t.text for t in p.iter() if t.tag.endswith("}t") and t.text]
            line = "".join(texts).strip()
            if line:
                paragraphs.append(line)
    return _split_into_logical_pages("\n".join(paragraphs))


def _extract_pptx_pages(data: bytes) -> List[Dict[str, Any]]:
    pages: List[Dict[str, Any]] = []
    with zipfile.ZipFile(io.BytesIO(data)) as zf:
        slide_names = [
            n for n in zf.namelist()
            if re.match(r"ppt/slides/slide\d+\.xml$", n)
        ]
        slide_names.sort(key=lambda n: int(re.search(r"slide(\d+)\.xml", n).group(1)))
        for idx, name in enumerate(slide_names):
            root = ET.fromstring(zf.read(name))
            texts = [t.text.strip() for t in root.iter() if t.tag.endswith("}t") and t.text and t.text.strip()]
            if texts:
                pages.append({"page_number": idx + 1, "text": " ".join(texts)})
    return pages


def _extract_odt_pages(data: bytes) -> List[Dict[str, Any]]:
    with zipfile.ZipFile(io.BytesIO(data)) as zf:
        xml_bytes = zf.read("content.xml")
    root = ET.fromstring(xml_bytes)
    texts = [el.text.strip() for el in root.iter() if el.text and el.text.strip()]
    return _split_into_logical_pages("\n".join(texts))


def _extract_xlsx_pages(data: bytes) -> List[Dict[str, Any]]:
    import openpyxl

    wb = openpyxl.load_workbook(io.BytesIO(data), read_only=True, data_only=True)
    pages: List[Dict[str, Any]] = []
    for idx, sheet_name in enumerate(wb.sheetnames):
        ws = wb[sheet_name]
        rows_text: List[str] = [f"Sheet: {sheet_name}"]
        for row in ws.iter_rows(values_only=True):
            vals = [str(v).strip() for v in row if v is not None and str(v).strip()]
            if vals:
                rows_text.append(" | ".join(vals))
            if len(rows_text) > 500:
                break
        if len(rows_text) > 1:
            pages.append({"page_number": idx + 1, "text": "\n".join(rows_text)})
    wb.close()
    return pages


def _extract_image_with_gemini(data: bytes, ext: str) -> List[Dict[str, Any]]:
    from google.genai import types

    client, provider_tag, model = _resolve_ml_genai_client()
    if client is None:
        raise ValueError(
            "Image OCR & diagram reading requires GEMINI_API_KEY or connected Vertex AI ADC credentials."
            if provider_tag == "vertex-ai-unconnected"
            else "Image OCR & diagram reading requires GEMINI_API_KEY in backend/.env."
        )

    mime_map = {
        ".png": "image/png",
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
        ".webp": "image/webp",
    }
    res = client.models.generate_content(
        model=model,
        contents=[
            types.Part.from_bytes(data=data, mime_type=mime_map.get(ext, "image/png")),
            "Transcribe all readable text, headings, formulas, and describe any educational diagrams or charts accurately in plain text.",
        ],
    )
    txt = (res.text or "").strip()
    if not txt:
        raise ValueError("No readable text or concepts could be extracted from this image.")
    return _split_into_logical_pages(txt)


def extract_document_pages(file_bytes: bytes, filename: str) -> Dict[str, Any]:
    ext = os.path.splitext((filename or "").lower())[1]
    if ext == ".pdf":
        return extract_pdf_pages(file_bytes)

    pages: List[Dict[str, Any]] = []
    if ext == ".docx":
        pages = _extract_docx_pages(file_bytes)
    elif ext == ".pptx":
        pages = _extract_pptx_pages(file_bytes)
    elif ext == ".odt":
        pages = _extract_odt_pages(file_bytes)
    elif ext in {".xlsx", ".xlsm"}:
        pages = _extract_xlsx_pages(file_bytes)
    elif ext in {".html", ".htm"}:
        soup = BeautifulSoup(file_bytes.decode("utf-8", errors="ignore"), "html.parser")
        for tag in soup(["script", "style", "noscript"]):
            tag.decompose()
        pages = _split_into_logical_pages(soup.get_text(separator="\n"))
    elif ext in SUPPORTED_TEXT_EXTS or ext == "":
        text = file_bytes.decode("utf-8", errors="ignore")
        pages = _split_into_logical_pages(text)
    elif ext in SUPPORTED_IMAGE_EXTS:
        pages = _extract_image_with_gemini(file_bytes, ext)
    else:
        raise ValueError(
            f"Unsupported file format '{ext}'. Supported: PDF, DOCX, PPTX, ODT, XLSX, HTML, TXT, MD, CSV, JSON, code files, and PNG/JPG/WEBP."
        )

    full_text = "\n\n".join(f"[Page {p['page_number']}] {p['text']}" for p in pages)
    return {
        "page_count": max(1, len(pages)),
        "pages": pages,
        "full_text": full_text,
        "extracted_text_len": len(full_text),
    }


def chunk_pages(pages: List[Dict[str, Any]], chunk_size: int = 750, overlap: int = 120) -> List[Dict[str, Any]]:
    chunks: List[Dict[str, Any]] = []
    chunk_idx = 0
    for page in pages:
        text = page["text"]
        p_num = page["page_number"]
        if len(text) <= chunk_size:
            chunks.append({
                "chunk_index": chunk_idx,
                "page_number": p_num,
                "content": text,
            })
            chunk_idx += 1
            continue

        start = 0
        while start < len(text):
            end = min(len(text), start + chunk_size)
            if end < len(text):
                last_period = text.rfind(".", start + chunk_size // 2, end)
                if last_period > start:
                    end = last_period + 1
                else:
                    last_space = text.rfind(" ", start + chunk_size // 2, end)
                    if last_space > start:
                        end = last_space
            segment = text[start:end].strip()
            if segment:
                chunks.append({
                    "chunk_index": chunk_idx,
                    "page_number": p_num,
                    "content": segment,
                })
                chunk_idx += 1
            if end >= len(text):
                break
            start = max(0, end - overlap)
    return chunks


def _gemini_embed_texts(texts: List[str]) -> tuple[List[List[float]] | None, str | None]:
    api_key = (os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY") or "").strip()
    if not api_key:
        return None, "not_configured"
    if len(texts) > 25:
        return None, "large_doc_fast_local_svd"
    try:
        from google import genai

        client = genai.Client(api_key=api_key)
        res = client.models.embed_content(
            model="text-embedding-004",
            contents=[t[:3000] for t in texts],
        )
        vectors = [[float(x) for x in emb.values] for emb in (res.embeddings or [])]
        if len(vectors) == len(texts):
            return vectors, None
        return None, "embedding_count_mismatch"
    except Exception as exc:
        msg = str(exc).lower()
        reason = "quota_exceeded" if ("429" in msg or "quota" in msg or "resource_exhausted" in msg) else "api_unavailable"
        return None, reason


def compute_embeddings(texts: List[str]) -> Dict[str, Any]:
    if not texts:
        return {"embeddings": [], "provider": "none", "fallback_reason": None}

    gemini_vecs, fallback_reason = _gemini_embed_texts(texts)
    if gemini_vecs is not None:
        return {"embeddings": gemini_vecs, "provider": "gemini-text-embedding-004", "fallback_reason": None}

    vectorizer = TfidfVectorizer(stop_words="english", max_features=512)
    try:
        tfidf = vectorizer.fit_transform(texts)
        n_components = min(48, tfidf.shape[0], tfidf.shape[1])
        if n_components >= 2:
            svd = TruncatedSVD(n_components=n_components, random_state=42)
            dense = normalize(svd.fit_transform(tfidf))
        else:
            dense = normalize(tfidf.toarray())
        embs = [[round(float(x), 5) for x in row] for row in dense]
    except ValueError:
        embs = [[] for _ in texts]

    return {
        "embeddings": embs,
        "provider": "local-tfidf-svd",
        "fallback_reason": fallback_reason,
    }


def retrieve_top_chunks(question: str, chunks: List[Dict[str, Any]], top_k: int = 4) -> Dict[str, Any]:
    if not chunks:
        return {"matches": [], "provider": "none"}

    texts = [c["content"] for c in chunks]
    vectorizer = TfidfVectorizer(stop_words="english")
    try:
        matrix = vectorizer.fit_transform(texts + [question])
        doc_vecs = matrix[:-1]
        q_vec = matrix[-1]
        lexical_sims = cosine_similarity(q_vec, doc_vecs)[0]
    except ValueError:
        lexical_sims = np.zeros(len(texts))

    q_words = set(re.findall(r"[a-z0-9]{3,}", question.lower()))
    scored = []
    for idx, chunk in enumerate(chunks):
        c_words = set(re.findall(r"[a-z0-9]{3,}", chunk["content"].lower()))
        overlap = len(q_words & c_words) / max(1, len(q_words))
        sim = float(lexical_sims[idx]) * 0.75 + overlap * 0.25
        scored.append({
            "chunk_index": chunk.get("chunk_index", idx),
            "page_number": chunk.get("page_number", 1),
            "content": chunk["content"],
            "score": round(sim, 4),
        })

    scored.sort(key=lambda x: x["score"], reverse=True)
    matches = [m for m in scored[:top_k] if m["score"] > 0]
    if not matches and scored:
        matches = scored[:min(2, len(scored))]

    return {
        "matches": matches,
        "provider": "tfidf-cosine-hybrid",
    }


def extract_summary_and_concepts(pages: List[Dict[str, Any]]) -> Dict[str, Any]:
    all_text = " ".join(p["text"] for p in pages)
    if not all_text.strip():
        return {"summary": "No extractable text found in document.", "key_concepts": [], "concept_details": []}

    sentences = [s.strip() for s in re.split(r"(?<=[.!?])\s+", all_text) if len(s.strip()) > 30]
    summary_sentences = sentences[:5] if sentences else [all_text[:500]]
    summary = " ".join(summary_sentences)[:1400]

    docs = [p["text"] for p in pages] or [all_text]
    try:
        vec = TfidfVectorizer(stop_words="english", ngram_range=(1, 2), max_features=35)
        mat = vec.fit_transform(docs)
        scores = np.asarray(mat.sum(axis=0)).ravel()
        terms = vec.get_feature_names_out()
        ranked = sorted(zip(terms, scores), key=lambda x: x[1], reverse=True)
        key_concepts = [t.title() for t, _ in ranked[:12]]
    except Exception:
        words = re.findall(r"\b[A-Za-z]{4,}\b", all_text)
        seen = []
        for w in words:
            wt = w.title()
            if wt not in seen:
                seen.append(wt)
            if len(seen) >= 12:
                break
        key_concepts = seen

    # Build grounded concept explanations paired with page numbers
    concept_details = []
    for concept in key_concepts[:10]:
        c_low = concept.lower()
        found_page = 1
        found_excerpt = ""
        for p in pages:
            if c_low in p["text"].lower():
                found_page = p["page_number"]
                p_sents = [s.strip() for s in re.split(r"(?<=[.!?])\s+", p["text"]) if c_low in s.lower()]
                found_excerpt = (p_sents[0] if p_sents else p["text"])[:240]
                break
        concept_details.append({
            "name": concept,
            "page": found_page,
            "explanation": found_excerpt or f"Key term identified in {concept} section.",
            "importance": "Core",
        })

    return {
        "summary": summary,
        "key_concepts": key_concepts,
        "concept_details": concept_details,
    }
