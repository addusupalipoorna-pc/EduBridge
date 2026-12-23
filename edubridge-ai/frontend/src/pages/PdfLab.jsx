import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  FileText,
  Upload,
  Send,
  Trash2,
  Layers,
  Sparkles,
  RotateCw,
  BookOpenText,
  BrainCircuit,
  MessageSquareText,
  ClipboardPaste,
  Search,
} from "lucide-react";
import Sidebar from "../components/Sidebar.jsx";
import TopBar from "../components/TopBar.jsx";
import ProfileModal from "../components/ProfileModal.jsx";
import { useTheme } from "../auth/ThemeContext.jsx";
import { useToast } from "../components/ToastContext.jsx";
import { api } from "../api/client";

const ACCEPTED_FORMATS =
  ".pdf,.docx,.pptx,.odt,.xlsx,.xlsm,.txt,.md,.csv,.json,.html,.htm,.xml,.py,.js,.jsx,.ts,.tsx,.sql,.log,.yaml,.yml,.java,.c,.cpp,.png,.jpg,.jpeg,.webp";

const QUICK_PROMPTS = [
  "Analyze and explain all key concepts in this document",
  "Summarize every chapter or section clearly",
  "List the 5 most important exam or interview questions from this text",
  "Create a structured step-by-step study guide from this material",
];

export default function PdfLab() {
  const { theme } = useTheme();
  const { toast } = useToast();
  const navigate = useNavigate();
  const isLight = theme === "light";

  const [documents, setDocuments] = useState([]);
  const [flashcards, setFlashcards] = useState([]);
  const [aiConfig, setAiConfig] = useState(null);
  const [selectedDoc, setSelectedDoc] = useState(null);
  const [docChunks, setDocChunks] = useState([]);
  const [loadingChunks, setLoadingChunks] = useState(false);

  const [activeTab, setActiveTab] = useState("concepts"); // concepts | read | prompt | flashcards
  const [textSearch, setTextSearch] = useState("");
  const [uploading, setUploading] = useState(false);
  const [analyzingConcepts, setAnalyzingConcepts] = useState(false);

  // Paste raw text panel
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [pasteTitle, setPasteTitle] = useState("");
  const [pasteText, setPasteText] = useState("");

  // Prompt / RAG Q&A
  const [question, setQuestion] = useState("");
  const [qaMessages, setQaMessages] = useState([]);
  const [asking, setAsking] = useState(false);
  const [flippedCardId, setFlippedCardId] = useState(null);
  const [profileModalOpen, setProfileModalOpen] = useState(false);

  async function loadDocChunks(docId) {
    if (!docId) {
      setDocChunks([]);
      return;
    }
    setLoadingChunks(true);
    try {
      const detail = await api.pdfDetail(docId);
      setDocChunks(detail.chunks || []);
      if (detail.document) {
        setSelectedDoc(detail.document);
      }
    } catch {
      setDocChunks([]);
    } finally {
      setLoadingChunks(false);
    }
  }

  async function loadPdfs(selectId = null) {
    try {
      const res = await api.pdfs();
      const docs = res.documents || [];
      setDocuments(docs);
      setFlashcards(res.flashcards || []);
      if (res.aiConfig) setAiConfig(res.aiConfig);
      const target = selectId ? docs.find((d) => d.id === selectId) : selectedDoc ? docs.find((d) => d.id === selectedDoc.id) : docs[0];
      if (target) {
        setSelectedDoc(target);
        loadDocChunks(target.id);
      } else {
        setSelectedDoc(null);
        setDocChunks([]);
      }
    } catch (err) {
      toast({ title: "Failed to load documents", description: err.message, type: "error" });
    }
  }

  useEffect(() => {
    loadPdfs();
  }, []);

  async function handleFileUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const res = await api.uploadPdf(file);
      toast({
        title: "Document Processed & Indexed",
        description: `Read ${res.document.page_count} page(s), ${res.document.concept_details?.length || 0} concepts analyzed, ${res.flashcards.length} flashcards (+25 XP).`,
        type: "success",
      });
      await loadPdfs(res.document.id);
      setSelectedDoc(res.document);
      setDocChunks(res.chunks || []);
      setQaMessages([]);
      setActiveTab("concepts");
    } catch (err) {
      toast({ title: "Upload Failed", description: err.message, type: "error" });
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  async function handleProcessPastedText(e) {
    e.preventDefault();
    if (!pasteText.trim()) return;
    setUploading(true);
    try {
      const res = await api.processStudyText(pasteTitle || "Study Notes", pasteText);
      toast({
        title: "Text Indexed & Concepts Analyzed",
        description: `Extracted ${res.document.concept_details?.length || 0} concepts and ${res.flashcards.length} flashcards (+25 XP).`,
        type: "success",
      });
      setPasteTitle("");
      setPasteText("");
      setShowPasteBox(false);
      await loadPdfs(res.document.id);
      setSelectedDoc(res.document);
      setDocChunks(res.chunks || []);
      setQaMessages([]);
      setActiveTab("concepts");
    } catch (err) {
      toast({ title: "Text Analysis Failed", description: err.message, type: "error" });
    } finally {
      setUploading(false);
    }
  }

  async function handleAnalyzeAllConcepts() {
    if (!selectedDoc || analyzingConcepts) return;
    setAnalyzingConcepts(true);
    try {
      const res = await api.analyzePdfConcepts(selectedDoc.id);
      setSelectedDoc((prev) =>
        prev
          ? {
              ...prev,
              concept_details: res.concepts || [],
              concepts_provider: res.aiProvider,
              concepts_is_live_gemini: res.isLiveGemini,
            }
          : prev
      );
      toast({
        title: res.isLiveGemini ? "Gemini Analyzed All Concepts" : "Local Concept Extraction Complete",
        description: `${res.concepts?.length || 0} concepts analyzed (${res.aiProvider}).`,
        type: "ai",
      });
    } catch (err) {
      toast({ title: "Concept Analysis Failed", description: err.message, type: "error" });
    } finally {
      setAnalyzingConcepts(false);
    }
  }

  async function sendPrompt(promptText) {
    const q = (promptText || question).trim();
    if (!selectedDoc || !q || asking) return;
    if (!promptText) setQuestion("");
    setActiveTab("prompt");
    setQaMessages((prev) => [...prev, { role: "user", text: q }]);
    setAsking(true);
    try {
      const res = await api.askPdf(selectedDoc.id, q);
      setQaMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          text: res.answer,
          sources: res.sources || [],
          aiProvider: res.aiProvider,
          isLiveGemini: Boolean(res.isLiveGemini),
          retrievalProvider: res.retrievalProvider,
          fallbackReason: res.fallbackReason || null,
        },
      ]);
    } catch (err) {
      toast({ title: "RAG Query Error", description: err.message, type: "error" });
    } finally {
      setAsking(false);
    }
  }

  async function handleAskPdf(e) {
    e.preventDefault();
    await sendPrompt();
  }

  async function handleDeleteDoc(id) {
    try {
      await api.deletePdf(id);
      toast({ title: "Document deleted", type: "info" });
      setQaMessages([]);
      loadPdfs();
    } catch (err) {
      toast({ title: "Delete error", description: err.message, type: "error" });
    }
  }

  async function handleGradeCard(card, rating) {
    try {
      const res = await api.reviewFlashcard(card.id, rating);
      toast({
        title: "Flashcard Reviewed (+5 XP)",
        description: `Next review scheduled for ${res.nextReviewAt} (${res.intervalDays}d).`,
        type: "success",
      });
      setFlippedCardId(null);
      loadPdfs(selectedDoc?.id);
    } catch {}
  }

  const cardCls = `rounded-3xl p-5 border ${
    isLight ? "bg-white border-slate-200 shadow-xs" : "bg-[#0F1526]/95 border-slate-800"
  }`;

  const docFlashcards = selectedDoc
    ? flashcards.filter((f) => f.document_id === selectedDoc.id)
    : flashcards;

  const filteredChunks = textSearch.trim()
    ? docChunks.filter((c) => c.content.toLowerCase().includes(textSearch.trim().toLowerCase()))
    : docChunks;

  const conceptDetails = selectedDoc?.concept_details || [];

  return (
    <div className={`min-h-screen flex font-sans ${isLight ? "bg-[#F8FAFC] text-slate-800" : "bg-[#080B14] text-slate-100"}`}>
      <Sidebar onOpenProfile={() => setProfileModalOpen(true)} />
      <div className="flex-1 flex flex-col min-w-0">
        <TopBar title="Document Reader, Concept Analyzer & RAG Lab" onOpenProfile={() => setProfileModalOpen(true)} />

        <main className="flex-1 overflow-y-auto p-4 md:p-6 lg:p-7 space-y-6 max-w-6xl w-full mx-auto">
          {/* Header & Upload / Paste Controls */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h2 className={`font-display font-bold text-2xl flex items-center gap-2 ${isLight ? "text-slate-900" : "text-white"}`}>
                <FileText className="h-6 w-6 text-cyan-400" />
                Multi-Format Reader, Concept Analyzer & RAG Q&A
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Reads <strong>PDF, DOCX, PPTX, ODT, XLSX, HTML, TXT, MD, CSV, JSON, code files, and Images</strong> · Uses{" "}
                {aiConfig?.status === "connected" ? "Gemini + local RAG" : "local TF-IDF/SVD RAG"} · Read extracted text, analyze all concepts, and prompt anything.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 self-start">
              <button
                type="button"
                onClick={() => setShowPasteBox((v) => !v)}
                className={`px-3.5 py-2.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all ${
                  isLight ? "bg-white border-slate-200 text-slate-700 hover:border-violet-400" : "bg-[#121829] border-slate-800 text-slate-200 hover:border-violet-500/40"
                }`}
              >
                <ClipboardPaste className="h-4 w-4 text-violet-400" />
                <span>Paste Text</span>
              </button>
              <label className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-600 hover:opacity-95 text-white text-xs font-bold flex items-center gap-2 cursor-pointer shadow-md">
                <Upload className="h-4 w-4" />
                <span>{uploading ? "Extracting & Analyzing..." : "Upload Any Document"}</span>
                <input
                  type="file"
                  accept={ACCEPTED_FORMATS}
                  onChange={handleFileUpload}
                  disabled={uploading}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          {/* Paste Raw Study Text Form */}
          {showPasteBox && (
            <form onSubmit={handleProcessPastedText} className={`${cardCls} space-y-3`}>
              <div className="flex items-center justify-between">
                <h3 className="font-display font-bold text-sm flex items-center gap-2">
                  <ClipboardPaste className="h-4 w-4 text-violet-400" /> Paste Notes or Study Text
                </h3>
                <button type="button" onClick={() => setShowPasteBox(false)} className="text-xs text-slate-400 hover:text-slate-200">
                  Close ✕
                </button>
              </div>
              <input
                value={pasteTitle}
                onChange={(e) => setPasteTitle(e.target.value)}
                placeholder="Document title (e.g., Operating Systems Chapter 4 Notes)"
                className={`w-full rounded-xl border px-3 py-2 text-xs ${
                  isLight ? "bg-slate-50 border-slate-200 text-slate-900" : "bg-[#080B14] border-slate-800 text-white"
                }`}
              />
              <textarea
                rows={5}
                required
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                placeholder="Paste any lecture notes, textbook chapter, code, or article here to read, analyze all concepts, generate flashcards, and ask prompts..."
                className={`w-full rounded-xl border px-3 py-2 text-xs ${
                  isLight ? "bg-slate-50 border-slate-200 text-slate-900" : "bg-[#080B14] border-slate-800 text-white"
                }`}
              />
              <button
                type="submit"
                disabled={uploading || pasteText.trim().length < 20}
                className="px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-bold disabled:opacity-40"
              >
                {uploading ? "Analyzing..." : "Read & Analyze Pasted Text"}
              </button>
            </form>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* Uploaded Documents List */}
            <div className={`${cardCls} space-y-3 self-start`}>
              <h3 className="font-display font-bold text-sm">Your Study Documents ({documents.length})</h3>
              {documents.length === 0 ? (
                <p className="text-xs text-slate-400 py-6 text-center">
                  Upload a PDF, DOCX, PPTX, TXT, CSV, XLSX, HTML, or Image—or paste text—to read, analyze all concepts, and ask prompts.
                </p>
              ) : (
                <div className="space-y-2 max-h-[520px] overflow-y-auto">
                  {documents.map((doc) => (
                    <div
                      key={doc.id}
                      onClick={() => {
                        setSelectedDoc(doc);
                        setQaMessages([]);
                        loadDocChunks(doc.id);
                      }}
                      className={`p-3 rounded-2xl border cursor-pointer flex items-start justify-between gap-2 transition-all ${
                        selectedDoc?.id === doc.id
                          ? "bg-violet-600/15 border-violet-500/40"
                          : isLight
                          ? "bg-slate-50 border-slate-200 hover:border-violet-300"
                          : "bg-[#080B14]/70 border-slate-800 hover:border-slate-700"
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold truncate">{doc.original_name}</p>
                        <p className="text-[10px] font-mono text-slate-400 mt-0.5">
                          {doc.page_count} page(s) · {(doc.file_size / 1024).toFixed(1)} KB
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteDoc(doc.id);
                        }}
                        aria-label={`Delete ${doc.original_name}`}
                        className="text-slate-500 hover:text-rose-400 p-1"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Selected Document Workspace */}
            <div className={`${cardCls} lg:col-span-2 space-y-4`}>
              {!selectedDoc ? (
                <div className="py-16 text-center text-xs text-slate-400">
                  Select or upload any document to read its extracted text, analyze all concepts, and ask prompts.
                </div>
              ) : (
                <>
                  {/* Document Header */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800/50 pb-3">
                    <div>
                      <h3 className={`font-display font-bold text-base ${isLight ? "text-slate-900" : "text-white"}`}>
                        {selectedDoc.original_name}
                      </h3>
                      <p className="text-[11px] text-slate-400">
                        {selectedDoc.page_count} page(s)/section(s) · {selectedDoc.extracted_text_len?.toLocaleString() || 0} characters extracted
                      </p>
                    </div>
                    <button
                      onClick={() => navigate(`/quizzes?pdfId=${selectedDoc.id}`)}
                      className="px-3 py-1.5 rounded-xl bg-violet-600/20 hover:bg-violet-600/30 border border-violet-500/30 text-violet-400 text-xs font-bold flex items-center gap-1.5 self-start"
                    >
                      <Sparkles className="h-3.5 w-3.5" /> Generate Quiz from Document
                    </button>
                  </div>

                  {/* Workspace Tabs */}
                  <div
                    className={`flex flex-wrap gap-1.5 p-1 rounded-2xl border ${
                      isLight ? "bg-slate-100 border-slate-200" : "bg-[#080B14] border-slate-800"
                    }`}
                  >
                    {[
                      { id: "concepts", label: "Analyze Concepts", icon: BrainCircuit },
                      { id: "read", label: `Read Text (${docChunks.length})`, icon: BookOpenText },
                      { id: "prompt", label: "Ask Prompt (RAG)", icon: MessageSquareText },
                      { id: "flashcards", label: `Flashcards (${docFlashcards.length})`, icon: Layers },
                    ].map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setActiveTab(t.id)}
                        className={`flex-1 min-w-[120px] py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                          activeTab === t.id
                            ? "bg-violet-600 text-white shadow-sm"
                            : isLight
                            ? "text-slate-600 hover:text-slate-900"
                            : "text-slate-400 hover:text-slate-200"
                        }`}
                      >
                        <t.icon className="h-3.5 w-3.5" />
                        <span>{t.label}</span>
                      </button>
                    ))}
                  </div>

                  {/* ─── TAB 1: SUMMARY & ANALYZE ALL CONCEPTS ─── */}
                  {activeTab === "concepts" && (
                    <div className="space-y-4">
                      <div>
                        <h4 className="text-xs font-bold uppercase tracking-wider text-cyan-400 mb-1.5">
                          Document Summary
                        </h4>
                        <p className={`text-xs leading-relaxed whitespace-pre-line ${isLight ? "text-slate-700" : "text-slate-300"}`}>
                          {selectedDoc.summary}
                        </p>
                      </div>

                      {selectedDoc.key_concepts?.length > 0 && (
                        <div>
                          <h4 className="text-xs font-bold uppercase tracking-wider text-violet-400 mb-1.5">
                            Extracted Topics & Keywords
                          </h4>
                          <div className="flex flex-wrap gap-1.5">
                            {selectedDoc.key_concepts.map((kc) => (
                              <button
                                type="button"
                                key={kc}
                                onClick={() => sendPrompt(`Explain the concept "${kc}" from this document with examples.`)}
                                title="Click to ask AI about this concept"
                                className="text-[11px] px-2.5 py-0.5 rounded-full bg-violet-500/10 border border-violet-500/25 text-violet-300 hover:bg-violet-500/25 transition-colors cursor-pointer"
                              >
                                {kc}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="flex items-center justify-between pt-2 border-t border-slate-800/40">
                        <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                          All Analyzed Concepts ({conceptDetails.length})
                        </h4>
                        <button
                          type="button"
                          onClick={handleAnalyzeAllConcepts}
                          disabled={analyzingConcepts}
                          className="px-3 py-1.5 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/30 text-emerald-400 text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
                        >
                          <BrainCircuit className="h-3.5 w-3.5" />
                          {analyzingConcepts ? "Analyzing..." : "Analyze All Concepts"}
                        </button>
                      </div>

                      {conceptDetails.length === 0 ? (
                        <p className="text-xs text-slate-400">
                          Click &quot;Analyze All Concepts&quot; above to generate a structured concept-by-concept breakdown.
                        </p>
                      ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          {conceptDetails.map((c, idx) => (
                            <div
                              key={idx}
                              className={`p-3.5 rounded-2xl border space-y-1.5 ${
                                isLight ? "bg-slate-50 border-slate-200" : "bg-[#080B14]/70 border-slate-800"
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <strong className={`text-xs font-bold ${isLight ? "text-slate-900" : "text-white"}`}>
                                  {c.name}
                                </strong>
                                <div className="flex items-center gap-1 shrink-0">
                                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-cyan-500/10 text-cyan-400">
                                    Page {c.page || 1}
                                  </span>
                                  {c.importance && (
                                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-violet-500/10 text-violet-400">
                                      {c.importance}
                                    </span>
                                  )}
                                </div>
                              </div>
                              <p className="text-[11px] text-slate-400 leading-relaxed">{c.explanation}</p>
                              {c.exam_tip && (
                                <p className="text-[10px] text-emerald-400 font-medium">💡 Tip: {c.exam_tip}</p>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* ─── TAB 2: READ EXTRACTED DOCUMENT TEXT ─── */}
                  {activeTab === "read" && (
                    <div className="space-y-3">
                      <div className="relative">
                        <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input
                          value={textSearch}
                          onChange={(e) => setTextSearch(e.target.value)}
                          placeholder="Search inside extracted document text..."
                          className={`w-full rounded-xl border pl-8 pr-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-cyan-500 ${
                            isLight ? "bg-slate-50 border-slate-200 text-slate-900" : "bg-[#080B14] border-slate-800 text-white"
                          }`}
                        />
                      </div>

                      {loadingChunks ? (
                        <p className="text-xs text-slate-400 py-8 text-center">Loading extracted text...</p>
                      ) : filteredChunks.length === 0 ? (
                        <p className="text-xs text-slate-400 py-8 text-center">No matching text passages found.</p>
                      ) : (
                        <div className="max-h-[460px] overflow-y-auto space-y-3 pr-1">
                          {filteredChunks.map((ch, idx) => (
                            <div
                              key={ch.id || idx}
                              className={`p-3.5 rounded-2xl border space-y-1.5 ${
                                isLight ? "bg-slate-50 border-slate-200" : "bg-[#080B14]/80 border-slate-800"
                              }`}
                            >
                              <div className="flex items-center justify-between text-[10px] font-mono text-cyan-400">
                                <span>Page / Section {ch.page_number} · Segment #{ch.chunk_index + 1}</span>
                                <button
                                  type="button"
                                  onClick={() => sendPrompt(`Explain this passage from Page ${ch.page_number} in simple terms:\n"${ch.content.slice(0, 300)}"`)}
                                  className="text-violet-400 hover:underline cursor-pointer"
                                >
                                  Explain Passage →
                                </button>
                              </div>
                              <p className={`text-xs leading-relaxed whitespace-pre-wrap select-text ${isLight ? "text-slate-800" : "text-slate-200"}`}>
                                {ch.content}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* ─── TAB 3: PROMPT & RAG Q&A ─── */}
                  {activeTab === "prompt" && (
                    <div className={`rounded-2xl border p-4 space-y-3 ${isLight ? "bg-slate-50 border-slate-200" : "bg-[#080B14]/80 border-slate-800"}`}>
                      <div className="flex flex-wrap gap-1.5">
                        {QUICK_PROMPTS.map((qp) => (
                          <button
                            key={qp}
                            type="button"
                            disabled={asking}
                            onClick={() => sendPrompt(qp)}
                            className={`text-[11px] px-2.5 py-1 rounded-xl border font-semibold transition-all cursor-pointer disabled:opacity-40 ${
                              isLight
                                ? "bg-white border-slate-200 text-slate-700 hover:border-violet-400"
                                : "bg-[#121829] border-slate-800 text-slate-300 hover:border-violet-500/40"
                            }`}
                          >
                            ✦ {qp}
                          </button>
                        ))}
                      </div>

                      <div className="max-h-72 overflow-y-auto space-y-3">
                        {qaMessages.length === 0 ? (
                          <p className="text-[11px] text-slate-400 py-4">
                            Enter any prompt or click a quick prompt above — replies are grounded in this document with exact page citations.
                          </p>
                        ) : (
                          qaMessages.map((m, i) => (
                            <div
                              key={i}
                              className={`text-xs rounded-xl p-3 ${
                                m.role === "user"
                                  ? "bg-violet-600/20 text-violet-200 ml-8"
                                  : isLight
                                  ? "bg-white text-slate-800 mr-4 border border-slate-200"
                                  : "bg-slate-900/80 text-slate-200 mr-4 border border-slate-800"
                              }`}
                            >
                              <p className="whitespace-pre-line leading-relaxed">{m.text}</p>
                              {m.role === "assistant" && m.aiProvider && (
                                <div className="mt-2 flex flex-wrap gap-1.5 text-[10px] font-mono">
                                  <span
                                    className={`px-2 py-0.5 rounded-full border ${
                                      m.isLiveGemini
                                        ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/30"
                                        : "bg-slate-700/30 text-slate-400 border-slate-700"
                                    }`}
                                  >
                                    {m.isLiveGemini ? `Live Gemini (${m.aiProvider})` : `Local RAG Fallback (${m.fallbackReason || "local"})`}
                                  </span>
                                  {m.retrievalProvider && (
                                    <span className="px-2 py-0.5 rounded-full bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
                                      Retrieval: {m.retrievalProvider}
                                    </span>
                                  )}
                                </div>
                              )}
                              {m.sources?.length > 0 && (
                                <div className="mt-2 pt-2 border-t border-slate-800/60 space-y-1">
                                  <span className="text-[10px] font-mono uppercase text-cyan-400">Grounded Sources:</span>
                                  {m.sources.map((s, si) => (
                                    <p key={si} className="text-[10px] text-slate-400">
                                      <strong>[Page {s.page_number} · score {s.score}]</strong> {s.excerpt}
                                    </p>
                                  ))}
                                </div>
                              )}
                            </div>
                          ))
                        )}
                      </div>

                      <form onSubmit={handleAskPdf} className="flex gap-2">
                        <input
                          value={question}
                          onChange={(e) => setQuestion(e.target.value)}
                          placeholder="Ask any prompt about this document (summarize, explain concepts, quiz me)..."
                          className={`flex-1 rounded-xl border px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-cyan-500 ${
                            isLight ? "bg-white border-slate-200 text-slate-900" : "bg-[#121829] border-slate-800 text-white"
                          }`}
                        />
                        <button
                          type="submit"
                          disabled={asking || !question.trim()}
                          className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold flex items-center gap-1 disabled:opacity-40"
                        >
                          <Send className="h-3.5 w-3.5" /> {asking ? "Replying..." : "Reply"}
                        </button>
                      </form>
                    </div>
                  )}

                  {/* ─── TAB 4: AI FLASHCARDS ─── */}
                  {activeTab === "flashcards" && (
                    <div>
                      {docFlashcards.length === 0 ? (
                        <p className="text-xs text-slate-400 py-6 text-center">No flashcards generated for this document yet.</p>
                      ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                          {docFlashcards.map((card) => {
                            const flipped = flippedCardId === card.id;
                            return (
                              <div
                                key={card.id}
                                className={`p-4 rounded-2xl border flex flex-col justify-between min-h-[160px] ${
                                  isLight ? "bg-slate-50 border-slate-200" : "bg-[#080B14]/70 border-slate-800"
                                }`}
                              >
                                <div
                                  onClick={() => setFlippedCardId(flipped ? null : card.id)}
                                  className="cursor-pointer space-y-2 flex-1"
                                >
                                  <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
                                    <span className="uppercase text-violet-400">{flipped ? "Answer" : "Prompt"}</span>
                                    <span className="flex items-center gap-1"><RotateCw className="h-3 w-3" /> Flip</span>
                                  </div>
                                  <p className={`text-xs leading-relaxed ${isLight ? "text-slate-800" : "text-slate-100"}`}>
                                    {flipped ? card.back : card.front}
                                  </p>
                                </div>

                                <div className="pt-3 mt-3 border-t border-slate-800/40 flex items-center justify-between gap-1">
                                  {["again", "hard", "good", "easy"].map((r) => (
                                    <button
                                      key={r}
                                      onClick={() => handleGradeCard(card, r)}
                                      className="flex-1 py-1 rounded-lg text-[10px] font-semibold capitalize bg-slate-800/70 hover:bg-violet-600 text-slate-300 hover:text-white transition-colors"
                                    >
                                      {r}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </main>
      </div>
      <ProfileModal isOpen={profileModalOpen} onClose={() => setProfileModalOpen(false)} />
    </div>
  );
}
