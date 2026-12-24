import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  ListChecks,
  Sparkles,
  Clock,
  CheckCircle2,
  XCircle,
  Play,
  Search,
  Trophy,
  AlertTriangle,
  RotateCcw,
  History,
  Trash2,
  Flag,
} from "lucide-react";
import Sidebar from "../components/Sidebar.jsx";
import TopBar from "../components/TopBar.jsx";
import ProfileModal from "../components/ProfileModal.jsx";
import { useTheme } from "../auth/ThemeContext.jsx";
import { useToast } from "../components/ToastContext.jsx";
import { api } from "../api/client";

const TYPE_OPTIONS = [
  { id: "mcq", label: "MCQ" },
  { id: "true_false", label: "True / False" },
  { id: "short_answer", label: "Short Answer" },
  { id: "conceptual", label: "Conceptual" },
  { id: "application", label: "Application" },
  { id: "scenario", label: "Scenario" },
  { id: "delayed_recall", label: "Delayed Recall" },
];

export default function QuizStudio() {
  const { theme } = useTheme();
  const { toast } = useToast();
  const [searchParams] = useSearchParams();
  const isLight = theme === "light";

  const [subject, setSubject] = useState(searchParams.get("subject") || "Python Programming");
  const [chapter, setChapter] = useState("Functions & Scope");
  const [topic, setTopic] = useState(searchParams.get("topic") || "Return Statement vs print()");
  const [difficulty, setDifficulty] = useState("medium");
  const [questionCount, setQuestionCount] = useState(5);
  const [questionTypes, setQuestionTypes] = useState(["mcq"]);
  const [assessmentPurpose, setAssessmentPurpose] = useState(
    ["practice", "diagnostic", "delayed_recall", "exam_prep"].includes(searchParams.get("purpose"))
      ? searchParams.get("purpose")
      : "practice"
  );
  const [studyTopicId, setStudyTopicId] = useState("");
  const [trackedTopics, setTrackedTopics] = useState([]);
  const [trackedSubjects, setTrackedSubjects] = useState([]);
  const [pdfDocumentId, setPdfDocumentId] = useState(searchParams.get("pdfId") || "");
  const [pdfs, setPdfs] = useState([]);

  const [aiConfig, setAiConfig] = useState({ geminiConfigured: false });
  const [history, setHistory] = useState({ quizzes: [], attempts: [] });
  const [activeQuiz, setActiveQuiz] = useState(null);
  const [answers, setAnswers] = useState({});
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [result, setResult] = useState(null);
  const [reviewFilter, setReviewFilter] = useState("all"); // all | correct | wrong
  const [reviewSearch, setReviewSearch] = useState("");
  const [showHistory, setShowHistory] = useState(false);
  const [selectedAttempt, setSelectedAttempt] = useState(null);
  const [historyFilter, setHistoryFilter] = useState("all");
  const [generating, setGenerating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const resultBannerRef = useRef(null);
  const historyRef = useRef(null);

  async function loadInitial() {
    try {
      const [qRes, pRes, tRes] = await Promise.all([api.quizzes(), api.pdfs(), api.tracker().catch(() => ({}))]);
      setHistory({ quizzes: qRes.quizzes || [], attempts: qRes.attempts || [] });
      if (qRes.aiConfig) setAiConfig(qRes.aiConfig);
      setPdfs(pRes.documents || []);
      setTrackedTopics(tRes?.topics || []);
      setTrackedSubjects(tRes?.subjects || []);
    } catch {}
  }

  useEffect(() => {
    loadInitial();
  }, []);

  useEffect(() => {
    if (!activeQuiz || result) return;
    const id = setInterval(() => setElapsedSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [activeQuiz, result]);

  function toggleType(id) {
    setQuestionTypes((prev) =>
      prev.includes(id) ? (prev.length > 1 ? prev.filter((t) => t !== id) : prev) : [...prev, id]
    );
  }

  async function generateQuizRun(overrideDifficulty = difficulty) {
    setGenerating(true);
    setResult(null);
    setAnswers({});
    setElapsedSeconds(0);
    setReviewFilter("all");
    setReviewSearch("");
    try {
      const res = await api.generateQuiz({
        subject,
        chapter,
        topic,
        difficulty: overrideDifficulty,
        questionCount,
        questionTypes,
        assessmentPurpose,
        studyTopicId: studyTopicId || null,
        pdfDocumentId: pdfDocumentId || null,
      });
      setActiveQuiz(res.quiz);
      if (res.aiConfig) setAiConfig(res.aiConfig);
      toast({
        title: res.isLiveGemini ? "AI Quiz Generated" : "Local Grounded Quiz Generated",
        description: `${res.quiz.questions.length} validated questions ready.`,
        type: "ai",
      });
      loadInitial();
    } catch (err) {
      toast({ title: "Quiz Generation Failed", description: err.message, type: "error" });
    } finally {
      setGenerating(false);
    }
  }

  async function handleGenerate(e) {
    e.preventDefault();
    await generateQuizRun(difficulty);
  }

  async function handleSubmitQuiz() {
    if (!activeQuiz) return;
    setSubmitting(true);
    try {
      const res = await api.submitQuiz(activeQuiz.id, {
        answers,
        timeTakenSeconds: elapsedSeconds,
        studyTopicId: activeQuiz.studyTopicId || studyTopicId || null,
      });
      setResult(res);
      setReviewFilter("all");
      setReviewSearch("");
      setTimeout(() => {
        resultBannerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 100);
      toast({
        title: `Scored ${res.scorePct}% (+${res.xpEarned} XP)`,
        description: res.adaptiveRecommendation,
        type: res.scorePct >= 70 ? "success" : "info",
      });
      loadInitial();
    } catch (err) {
      toast({ title: "Submission failed", description: err.message, type: "error" });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteAttempt(attemptId) {
    try {
      await api.deleteQuizAttempt(attemptId);
      setHistory((prev) => ({
        ...prev,
        attempts: prev.attempts.filter((a) => a.id !== attemptId),
      }));
      toast({ title: "Quiz attempt deleted", type: "info" });
    } catch (err) {
      toast({ title: "Delete failed", description: err.message, type: "error" });
    }
  }

  function toggleHistoryView() {
    setShowHistory((prev) => {
      const next = !prev;
      if (next) {
        setTimeout(() => historyRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 80);
      }
      return next;
    });
  }

  const cardCls = `rounded-3xl p-5 border ${
    isLight ? "bg-white border-slate-200 shadow-xs" : "bg-[#0F1526]/95 border-slate-800"
  }`;

  const inputCls = `w-full rounded-xl border px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-violet-500 ${
    isLight ? "bg-slate-50 border-slate-200 text-slate-900" : "bg-[#080B14] border-slate-800 text-slate-100"
  }`;

  const wrongCount = result ? result.totalCount - result.correctCount : 0;
  const scoreRingColor = !result
    ? "#8B6BFF"
    : result.scorePct >= 80
    ? "#3DDC97"
    : result.scorePct >= 55
    ? "#F5A623"
    : "#F14668";

  const filteredQuestions = (activeQuiz?.questions || []).filter((q) => {
    if (!result) return true;
    const graded = result.breakdown?.find((b) => b.id === q.id);
    if (!graded) return true;

    if (reviewFilter === "correct" && !graded.isCorrect) return false;
    if (reviewFilter === "wrong" && graded.isCorrect) return false;

    const qText = reviewSearch.trim().toLowerCase();
    if (!qText) return true;

    const statusLabel = graded.isCorrect ? "correct right passed" : "wrong incorrect review failed";
    return (
      q.prompt.toLowerCase().includes(qText) ||
      (q.concept || "").toLowerCase().includes(qText) ||
      String(graded.userAnswer || "").toLowerCase().includes(qText) ||
      String(graded.correctAnswer || "").toLowerCase().includes(qText) ||
      statusLabel.includes(qText)
    );
  });

  return (
    <div className={`h-screen h-[100dvh] overflow-hidden flex font-sans ${isLight ? "bg-[#F8FAFC] text-slate-800" : "bg-[#080B14] text-slate-100"}`}>
      <Sidebar onOpenProfile={() => setProfileModalOpen(true)} />
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        <TopBar title="AI Quiz Studio" onOpenProfile={() => setProfileModalOpen(true)} />

        <main className="flex-1 overflow-y-auto p-4 md:p-6 lg:p-7 space-y-6 max-w-6xl w-full mx-auto">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className={`font-display font-bold text-2xl flex items-center gap-2 ${isLight ? "text-slate-900" : "text-white"}`}>
                <ListChecks className="h-6 w-6 text-violet-400" />
                AI Quiz Generator & Adaptive Evaluator
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Generate validated MCQs, True/False, Short-Answer, and Application questions from any topic or uploaded PDF.
              </p>
            </div>
            <div className="flex items-center gap-2 flex-wrap self-start">
              <button
                type="button"
                onClick={toggleHistoryView}
                className={`text-xs font-bold px-3.5 py-1.5 rounded-full border flex items-center gap-1.5 transition-all cursor-pointer ${
                  showHistory
                    ? "bg-violet-600 text-white border-violet-500 shadow-sm"
                    : isLight
                    ? "bg-white border-slate-200 text-slate-700 hover:border-violet-400"
                    : "bg-[#121829] border-slate-800 text-slate-300 hover:border-violet-500/40"
                }`}
              >
                <History className="h-3.5 w-3.5" />
                <span>{showHistory ? "Hide Past Attempts" : `Quiz History (${history.attempts.length})`}</span>
              </button>
              <span
                title={aiConfig.status === "connected" ? "Adaptive AI Ready" : "Local Adaptive Mode"}
                className={`text-[11px] font-mono px-3 py-1 rounded-full border ${
                  aiConfig.status === "connected"
                    ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/30"
                    : aiConfig.status === "quota_exceeded" || aiConfig.status === "unavailable"
                    ? "bg-amber-500/10 text-amber-400 border-amber-500/30"
                    : "bg-cyan-500/10 text-cyan-400 border-cyan-500/30"
                }`}
              >
                {aiConfig.status === "connected" ? "Adaptive AI Ready" : "Local Adaptive Mode"}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* Generator Config Form */}
            <form onSubmit={handleGenerate} className={`${cardCls} space-y-3.5 self-start`}>
              <h3 className="font-display font-bold text-sm flex items-center gap-1.5">
                <Sparkles className="h-4 w-4 text-violet-400" /> Configure Quiz
              </h3>
              {trackedTopics.length > 0 && (
                <div>
                  <label className="text-[11px] text-slate-400 block mb-1">Link Tracked Topic (Calibrates Retention ML)</label>
                  <select
                    value={studyTopicId}
                    onChange={(e) => {
                      const id = e.target.value;
                      setStudyTopicId(id);
                      const found = trackedTopics.find((t) => t.id === id);
                      if (found) {
                        const sub = trackedSubjects.find((s) => s.id === found.subject_id);
                        if (sub) setSubject(sub.name);
                        setTopic(found.title);
                        setDifficulty(found.difficulty || "medium");
                      }
                    }}
                    className={inputCls}
                  >
                    <option value="">Custom Topic (Not Linked)</option>
                    {trackedTopics.map((t) => (
                      <option key={t.id} value={t.id}>{t.title}</option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="text-[11px] text-slate-400 block mb-1">Subject</label>
                <input value={subject} onChange={(e) => setSubject(e.target.value)} className={inputCls} required />
              </div>
              <div>
                <label className="text-[11px] text-slate-400 block mb-1">Chapter</label>
                <input value={chapter} onChange={(e) => setChapter(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label className="text-[11px] text-slate-400 block mb-1">Topic</label>
                <input value={topic} onChange={(e) => setTopic(e.target.value)} className={inputCls} required />
              </div>

              <div>
                <label className="text-[11px] text-slate-400 block mb-1">Assessment Purpose</label>
                <select value={assessmentPurpose} onChange={(e) => setAssessmentPurpose(e.target.value)} className={inputCls}>
                  <option value="practice">Practice & Mastery</option>
                  <option value="diagnostic">Learning-Gap Diagnostic</option>
                  <option value="delayed_recall">Delayed Recall Check</option>
                  <option value="exam_prep">Exam / Interview Prep</option>
                </select>
              </div>

              {pdfs.length > 0 && (
                <div>
                  <label className="text-[11px] text-slate-400 block mb-1">Optional: Ground in Uploaded PDF</label>
                  <select value={pdfDocumentId} onChange={(e) => setPdfDocumentId(e.target.value)} className={inputCls}>
                    <option value="">Topic / Curriculum Only</option>
                    {pdfs.map((d) => (
                      <option key={d.id} value={d.id}>{d.original_name}</option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] text-slate-400 block mb-1">Difficulty</label>
                  <select value={difficulty} onChange={(e) => setDifficulty(e.target.value)} className={inputCls}>
                    <option value="easy">Easy</option>
                    <option value="medium">Medium</option>
                    <option value="hard">Hard</option>
                  </select>
                </div>
                <div>
                  <label className="text-[11px] text-slate-400 block mb-1">Questions (1-15)</label>
                  <input
                    type="number"
                    min={1}
                    max={15}
                    value={questionCount}
                    onChange={(e) => setQuestionCount(Number(e.target.value))}
                    className={inputCls}
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-[11px] text-slate-400">
                    Question Format (Select one or more)
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setQuestionTypes(
                        questionTypes.length === TYPE_OPTIONS.length
                          ? ["mcq"]
                          : TYPE_OPTIONS.map((o) => o.id)
                      )
                    }
                    className="text-[10px] font-semibold text-violet-400 hover:text-violet-300"
                  >
                    {questionTypes.length === TYPE_OPTIONS.length ? "MCQ Only" : "Select All"}
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {TYPE_OPTIONS.map((opt) => {
                    const active = questionTypes.includes(opt.id);
                    return (
                      <button
                        type="button"
                        key={opt.id}
                        onClick={() => toggleType(opt.id)}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-all flex items-center justify-between ${
                          active
                            ? "bg-violet-600 text-white border-violet-500 shadow-xs"
                            : isLight
                            ? "bg-slate-50 border-slate-200 text-slate-600 hover:border-violet-300"
                            : "bg-[#080B14] border-slate-800 text-slate-400 hover:border-slate-700"
                        }`}
                      >
                        <span>{opt.label}</span>
                        <span className="text-[10px]">{active ? "✓" : "+"}</span>
                      </button>
                    );
                  })}
                </div>
                <p className="text-[10px] text-slate-500 mt-1">
                  Only selected format(s) will be generated.
                </p>
              </div>

              <button
                type="submit"
                disabled={generating}
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <Play className="h-3.5 w-3.5" />
                {generating ? "Generating Validated Quiz..." : "Generate AI Quiz"}
              </button>
            </form>

            {/* Active Quiz Runner / Results */}
            <div className={`${cardCls} lg:col-span-2`}>
              {!activeQuiz ? (
                <div className="py-16 text-center space-y-2">
                  <p className="text-sm font-semibold">Configure your quiz on the left and click Generate AI Quiz</p>
                  <p className="text-xs text-slate-400">
                    Or launch any previously generated quiz from your history below.
                  </p>
                </div>
              ) : (
                <div className="space-y-5">
                  <div className="flex items-center justify-between border-b border-slate-800/50 pb-3">
                    <div>
                      <span className="text-[10px] font-mono uppercase text-violet-400">
                        {activeQuiz.subject} · {activeQuiz.difficulty} · {activeQuiz.ai_provider}
                      </span>
                      <h3 className={`font-display font-bold text-base ${isLight ? "text-slate-900" : "text-white"}`}>
                        {activeQuiz.topic}
                      </h3>
                    </div>
                    <div className="flex items-center gap-1.5 font-mono text-xs px-3 py-1 rounded-full bg-cyan-500/10 text-cyan-400 border border-cyan-500/30">
                      <Clock className="h-3.5 w-3.5" />
                      <span>{Math.floor(elapsedSeconds / 60)}:{String(elapsedSeconds % 60).padStart(2, "0")}</span>
                    </div>
                  </div>

                  {/* ═══ MAIN ATTENTION: SCORE & PERFORMANCE ANALYSIS HERO ═══ */}
                  {result && (
                    <div
                      ref={resultBannerRef}
                      className={`rounded-3xl p-5 sm:p-6 border-2 shadow-xl space-y-5 ${
                        result.scorePct >= 75
                          ? isLight
                            ? "bg-gradient-to-br from-emerald-50 to-cyan-50 border-emerald-400"
                            : "bg-gradient-to-br from-emerald-950/40 via-[#0E1628] to-cyan-950/30 border-emerald-500/50"
                          : result.scorePct >= 50
                          ? isLight
                            ? "bg-gradient-to-br from-amber-50 to-violet-50 border-amber-400"
                            : "bg-gradient-to-br from-amber-950/30 via-[#0E1628] to-violet-950/30 border-amber-500/50"
                          : isLight
                          ? "bg-gradient-to-br from-rose-50 to-amber-50 border-rose-400"
                          : "bg-gradient-to-br from-rose-950/40 via-[#0E1628] to-slate-900 border-rose-500/50"
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row items-center gap-5">
                        {/* Prominent Score Ring */}
                        <div className="relative h-28 w-28 shrink-0 flex items-center justify-center">
                          <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
                            <circle cx="50" cy="50" r="42" fill="none" stroke={isLight ? "#E2E8F0" : "#1E293B"} strokeWidth="9" />
                            <circle
                              cx="50"
                              cy="50"
                              r="42"
                              fill="none"
                              stroke={scoreRingColor}
                              strokeWidth="9"
                              strokeLinecap="round"
                              strokeDasharray={`${(result.scorePct / 100) * 264} 264`}
                            />
                          </svg>
                          <div className="absolute inset-0 flex flex-col items-center justify-center">
                            <span className={`font-display font-black text-2xl ${isLight ? "text-slate-900" : "text-white"}`}>
                              {result.scorePct}%
                            </span>
                            <span className="text-[10px] font-mono uppercase text-slate-400">Score</span>
                          </div>
                        </div>

                        {/* Analysis Headline & Stat Tiles */}
                        <div className="flex-1 w-full space-y-3">
                          <div className="flex items-center justify-between flex-wrap gap-2">
                            <div className="flex items-center gap-2">
                              <Trophy className="h-5 w-5 text-amber-400" />
                              <h4 className={`font-display font-black text-lg ${isLight ? "text-slate-900" : "text-white"}`}>
                                Quiz Performance Analysis
                              </h4>
                            </div>
                            <span className="px-3 py-1 rounded-full bg-violet-600 text-white text-xs font-bold font-mono">
                              +{result.xpEarned} XP Earned
                            </span>
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                            <div className={`p-2.5 rounded-2xl border ${isLight ? "bg-white border-emerald-200" : "bg-emerald-500/10 border-emerald-500/30"}`}>
                              <span className="text-[10px] text-emerald-400 uppercase font-mono block">Correct</span>
                              <strong className="font-display text-lg text-emerald-400">{result.correctCount}</strong>
                            </div>
                            <div className={`p-2.5 rounded-2xl border ${isLight ? "bg-white border-rose-200" : "bg-rose-500/10 border-rose-500/30"}`}>
                              <span className="text-[10px] text-rose-400 uppercase font-mono block">Wrong</span>
                              <strong className="font-display text-lg text-rose-400">{wrongCount}</strong>
                            </div>
                            <div className={`p-2.5 rounded-2xl border ${isLight ? "bg-white border-slate-200" : "bg-slate-900/80 border-slate-700"}`}>
                              <span className="text-[10px] text-slate-400 uppercase font-mono block">Time</span>
                              <strong className={`font-mono text-base ${isLight ? "text-slate-900" : "text-white"}`}>
                                {Math.floor(elapsedSeconds / 60)}:{String(elapsedSeconds % 60).padStart(2, "0")}
                              </strong>
                            </div>
                            <div className={`p-2.5 rounded-2xl border ${isLight ? "bg-white border-slate-200" : "bg-slate-900/80 border-slate-700"}`}>
                              <span className="text-[10px] text-slate-400 uppercase font-mono block">Next Level</span>
                              <strong className="font-mono text-sm uppercase text-cyan-400">{result.nextDifficulty}</strong>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Accuracy Split Bar */}
                      <div className="space-y-1.5">
                        <div className="h-2.5 w-full rounded-full overflow-hidden flex bg-rose-500/30">
                          <div
                            className="h-full bg-emerald-500 transition-all duration-500"
                            style={{ width: `${result.scorePct}%` }}
                          />
                        </div>
                        <p className={`text-xs leading-relaxed ${isLight ? "text-slate-700" : "text-slate-200"}`}>
                          <strong>AI Diagnosis:</strong> {result.adaptiveRecommendation}
                        </p>
                      </div>

                      {/* Weak Concepts + Next Adaptive Quiz CTA */}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-700/30">
                        <div className="flex items-center gap-2 flex-wrap">
                          {result.weakConcepts?.length > 0 ? (
                            <>
                              <span className="text-[11px] font-semibold text-rose-400 flex items-center gap-1">
                                <AlertTriangle className="h-3.5 w-3.5" /> Focus Areas:
                              </span>
                              {result.weakConcepts.map((wc) => (
                                <span
                                  key={wc}
                                  className="text-[11px] px-2.5 py-0.5 rounded-full bg-rose-500/15 border border-rose-500/30 text-rose-300 font-medium"
                                >
                                  {wc}
                                </span>
                              ))}
                            </>
                          ) : (
                            <span className="text-xs font-semibold text-emerald-400 flex items-center gap-1">
                              <CheckCircle2 className="h-4 w-4" /> Zero weak concepts detected in this quiz!
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setDifficulty(result.nextDifficulty);
                            generateQuizRun(result.nextDifficulty);
                          }}
                          className="px-3.5 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-bold flex items-center gap-1.5 self-start shrink-0"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Practice Next ({result.nextDifficulty})
                        </button>
                      </div>
                    </div>
                  )}

                  {/* ═══ SEARCH & FILTER BAR FOR GRADED ANSWERS ═══ */}
                  {result && (
                    <div
                      className={`p-3 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        isLight ? "bg-slate-50 border-slate-200" : "bg-[#080B14]/80 border-slate-800"
                      }`}
                    >
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <button
                          type="button"
                          onClick={() => setReviewFilter("all")}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                            reviewFilter === "all"
                              ? "bg-violet-600 text-white border-violet-500"
                              : isLight
                              ? "bg-white border-slate-200 text-slate-600"
                              : "bg-[#121829] border-slate-800 text-slate-400"
                          }`}
                        >
                          All ({result.totalCount})
                        </button>
                        <button
                          type="button"
                          onClick={() => setReviewFilter("correct")}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all flex items-center gap-1 ${
                            reviewFilter === "correct"
                              ? "bg-emerald-600 text-white border-emerald-500"
                              : isLight
                              ? "bg-white border-slate-200 text-emerald-700"
                              : "bg-[#121829] border-slate-800 text-emerald-400"
                          }`}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" /> Correct ({result.correctCount})
                        </button>
                        <button
                          type="button"
                          onClick={() => setReviewFilter("wrong")}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all flex items-center gap-1 ${
                            reviewFilter === "wrong"
                              ? "bg-rose-600 text-white border-rose-500"
                              : isLight
                              ? "bg-white border-slate-200 text-rose-700"
                              : "bg-[#121829] border-slate-800 text-rose-400"
                          }`}
                        >
                          <XCircle className="h-3.5 w-3.5" /> Wrong ({wrongCount})
                        </button>
                      </div>

                      <div className="relative flex-1 sm:max-w-xs">
                        <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input
                          type="text"
                          value={reviewSearch}
                          onChange={(e) => setReviewSearch(e.target.value)}
                          placeholder='Search answer, question, "correct", "wrong"...'
                          aria-label="Search graded questions and selected answers"
                          className={`${inputCls} pl-8`}
                        />
                      </div>
                    </div>
                  )}

                  {/* ═══ QUESTION LIST & CLEAR CORRECT/WRONG REVIEW ═══ */}
                  <div className="space-y-4">
                    {filteredQuestions.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-400 rounded-2xl border border-slate-800/60">
                        No questions match your current filter or search query.
                      </div>
                    ) : (
                      filteredQuestions.map((q) => {
                        const originalIdx = (activeQuiz.questions || []).findIndex((x) => x.id === q.id);
                        const graded = result?.breakdown?.find((b) => b.id === q.id);

                        return (
                          <div
                            key={q.id}
                            className={`p-4 rounded-2xl border-2 space-y-3 transition-all ${
                              graded
                                ? graded.isCorrect
                                  ? isLight
                                    ? "bg-emerald-50/40 border-emerald-400"
                                    : "bg-emerald-950/15 border-emerald-500/45"
                                  : isLight
                                  ? "bg-rose-50/40 border-rose-400"
                                  : "bg-rose-950/20 border-rose-500/50"
                                : isLight
                                ? "bg-slate-50 border-slate-200"
                                : "bg-[#080B14]/70 border-slate-800"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <div className="flex items-center gap-2">
                                <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-violet-500/10 text-violet-400 border border-violet-500/20">
                                  Q{originalIdx + 1} · {q.type.replace("_", " ")}
                                </span>
                                {q.concept && (
                                  <span className="text-[10px] font-mono text-slate-400">{q.concept}</span>
                                )}
                              </div>
                              {graded && (
                                <span
                                  className={`text-xs font-bold px-2.5 py-0.5 rounded-full border flex items-center gap-1 ${
                                    graded.isCorrect
                                      ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/40"
                                      : "bg-rose-500/15 text-rose-400 border-rose-500/40"
                                  }`}
                                >
                                  {graded.isCorrect ? (
                                    <>
                                      <CheckCircle2 className="h-3.5 w-3.5" /> CORRECT
                                    </>
                                  ) : (
                                    <>
                                      <XCircle className="h-3.5 w-3.5" /> WRONG
                                    </>
                                  )}
                                </span>
                              )}
                            </div>

                            <p className={`text-sm font-medium ${isLight ? "text-slate-900" : "text-slate-100"}`}>
                              {q.prompt}
                            </p>

                            {q.choices && q.choices.length > 0 ? (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                {q.choices.map((ch) => {
                                  const selected = answers[q.id] === ch;
                                  const isCorrectChoice =
                                    graded &&
                                    String(ch).trim().toLowerCase() ===
                                      String(graded.correctAnswer).trim().toLowerCase();
                                  const isWrongSelected = graded && selected && !isCorrectChoice;

                                  let optionCls = isLight
                                    ? "bg-white border-slate-200 text-slate-700 hover:border-violet-300"
                                    : "bg-[#121829] border-slate-800 text-slate-300 hover:border-slate-700";

                                  if (!graded && selected) {
                                    optionCls = "bg-violet-600/20 border-violet-500 text-violet-300 font-semibold";
                                  } else if (graded && isCorrectChoice) {
                                    optionCls = isLight
                                      ? "bg-emerald-100 border-emerald-500 text-emerald-900 font-semibold"
                                      : "bg-emerald-500/15 border-emerald-500 text-emerald-300 font-semibold";
                                  } else if (graded && isWrongSelected) {
                                    optionCls = isLight
                                      ? "bg-rose-100 border-rose-500 text-rose-900 font-semibold"
                                      : "bg-rose-500/15 border-rose-500 text-rose-300 font-semibold";
                                  } else if (graded) {
                                    optionCls = isLight
                                      ? "bg-white/60 border-slate-200 text-slate-400"
                                      : "bg-[#0B0F1D] border-slate-800/60 text-slate-500";
                                  }

                                  return (
                                    <button
                                      type="button"
                                      key={ch}
                                      disabled={Boolean(result)}
                                      onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: ch }))}
                                      className={`text-left p-3 rounded-xl border text-xs transition-all flex items-start justify-between gap-2 ${optionCls}`}
                                    >
                                      <span>{ch}</span>
                                      {graded && isCorrectChoice && (
                                        <span className="shrink-0 text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-400">
                                          {selected ? "✓ Your Pick · Correct" : "✓ Correct Answer"}
                                        </span>
                                      )}
                                      {graded && isWrongSelected && (
                                        <span className="shrink-0 text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-400">
                                          ✕ Your Pick · Wrong
                                        </span>
                                      )}
                                    </button>
                                  );
                                })}
                              </div>
                            ) : (
                              <textarea
                                rows={2}
                                disabled={Boolean(result)}
                                value={answers[q.id] || ""}
                                onChange={(e) => setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                                placeholder="Write your explanation or solution here..."
                                className={inputCls}
                              />
                            )}

                            {/* Clear Side-by-Side Comparison + Explanation */}
                            {graded && (
                              <div
                                className={`rounded-xl p-3 border text-xs space-y-1.5 ${
                                  isLight ? "bg-white border-slate-200" : "bg-[#0B1020] border-slate-800"
                                }`}
                              >
                                <div className="flex flex-wrap items-center gap-2">
                                  <span
                                    className={`font-semibold ${
                                      graded.isCorrect ? "text-emerald-400" : "text-rose-400"
                                    }`}
                                  >
                                    Your Selected Answer:{" "}
                                    {graded.userAnswer ? `"${graded.userAnswer}"` : "No answer selected"}{" "}
                                    ({graded.isCorrect ? "Correct" : "Wrong"})
                                  </span>
                                </div>
                                {!graded.isCorrect && (
                                  <p className="text-emerald-400 font-semibold">
                                    ✓ Correct Answer: {graded.correctAnswer}
                                  </p>
                                )}
                                {graded.learningObjective && (
                                  <p className="text-[10px] font-mono text-cyan-400">Objective: {graded.learningObjective}</p>
                                )}
                                {graded.semanticGrade && (
                                  <div className="p-2.5 rounded-lg bg-violet-500/10 border border-violet-500/20 space-y-1">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <span className="text-[10px] font-mono uppercase text-violet-400">
                                        {graded.semanticGrade.grading_method === "gemini_semantic"
                                          ? "Automated AI Semantic Estimate"
                                          : "Deterministic Rubric Estimate"}{" "}
                                        · {graded.semanticGrade.score}/{graded.semanticGrade.max_score} ({graded.semanticGrade.correctness})
                                      </span>
                                      <span className="text-[10px] font-mono text-slate-400">
                                        Confidence: {Math.round((graded.semanticGrade.confidence ?? 0.65) * 100)}%
                                      </span>
                                    </div>
                                    <p className="text-slate-300">{graded.semanticGrade.feedback}</p>
                                    {graded.semanticGrade.concepts_covered?.length > 0 && (
                                      <p className="text-[11px] text-emerald-400">
                                        Covered: {graded.semanticGrade.concepts_covered.join(", ")}
                                      </p>
                                    )}
                                    {graded.semanticGrade.missing_concepts?.length > 0 && (
                                      <p className="text-[11px] text-amber-400">
                                        Missing points: {graded.semanticGrade.missing_concepts.join(", ")}
                                      </p>
                                    )}
                                    {graded.semanticGrade.improvement_suggestion && (
                                      <p className="text-[11px] text-cyan-400">
                                        Tip: {graded.semanticGrade.improvement_suggestion}
                                      </p>
                                    )}
                                  </div>
                                )}
                                <div className="flex items-start justify-between gap-2">
                                  <p className="text-slate-400 leading-relaxed">{graded.explanation}</p>
                                  <div className="flex items-center gap-2 shrink-0">
                                    {graded.needsHumanReview && result?.attemptId && (
                                      <button
                                        type="button"
                                        onClick={async () => {
                                          try {
                                            const res = await api.humanReviewQuiz({
                                              targetId: `${activeQuiz.id}:${q.id}`,
                                              attemptId: result.attemptId,
                                              decision: "overridden",
                                              overrideScore: 100,
                                              note: "Human-verified short answer approved at 100%",
                                            });
                                            if (res.updatedAttempt) {
                                              setResult((prev) => prev ? { ...prev, scorePct: res.updatedAttempt.score_pct, gradingMethod: "human_verified" } : prev);
                                            }
                                            toast({ title: "Marked as Human-Verified (100%)", type: "success" });
                                          } catch {}
                                        }}
                                        className="text-[10px] text-emerald-400 hover:underline flex items-center gap-1"
                                      >
                                        Approve Human Review
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        try {
                                          await api.humanReviewQuiz({
                                            targetId: `${activeQuiz.id}:${q.id}`,
                                            decision: "flagged",
                                            note: `Flagged question/grade on "${q.prompt.slice(0, 80)}"`,
                                          });
                                          toast({ title: "Flagged for human review", type: "info" });
                                        } catch {}
                                      }}
                                      className="text-[10px] text-slate-400 hover:text-amber-400 flex items-center gap-1"
                                    >
                                      <Flag className="h-3 w-3" /> Review
                                    </button>
                                  </div>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>

                  {!result && (
                    <button
                      onClick={handleSubmitQuiz}
                      disabled={submitting}
                      className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-lg"
                    >
                      {submitting ? "Grading..." : "Submit Quiz & View Score Analysis"}
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Quiz Attempt History (Only shown when clicked) */}
          {showHistory && (
            <div ref={historyRef} className={cardCls}>
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-display font-bold text-sm flex items-center gap-2">
                  <History className="h-4 w-4 text-violet-400" />
                  Quiz History & Past Attempts ({history.attempts.length})
                </h3>
                <button
                  type="button"
                  onClick={() => setShowHistory(false)}
                  className="text-xs text-slate-400 hover:text-slate-200 cursor-pointer"
                >
                  Close ✕
                </button>
              </div>
              {history.attempts.length === 0 ? (
                <p className="text-xs text-slate-400">No quizzes submitted yet.</p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {history.attempts.map((a) => {
                    const isSelected = selectedAttempt?.id === a.id;
                    return (
                      <div
                        key={a.id}
                        onClick={() => {
                          setSelectedAttempt(isSelected ? null : a);
                          setHistoryFilter("all");
                        }}
                        className={`p-3.5 rounded-2xl border text-xs flex flex-col justify-between gap-2 cursor-pointer transition-all ${
                          isSelected
                            ? "border-violet-500 bg-violet-500/10 shadow-sm"
                            : isLight
                            ? "bg-slate-50 border-slate-200 hover:border-violet-300"
                            : "bg-[#080B14]/70 border-slate-800 hover:border-violet-500/40"
                        }`}
                      >
                        <div>
                          <div className="flex justify-between items-center gap-2">
                            <span className="font-mono text-[10px] uppercase text-violet-400 truncate">{a.subject}</span>
                            <div className="flex items-center gap-2 shrink-0">
                              <strong className={`font-mono text-sm ${a.score_pct >= 70 ? "text-emerald-400" : "text-amber-400"}`}>
                                {a.score_pct}%
                              </strong>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (selectedAttempt?.id === a.id) setSelectedAttempt(null);
                                  handleDeleteAttempt(a.id);
                                }}
                                title="Delete quiz attempt"
                                aria-label={`Delete quiz attempt ${a.topic}`}
                                className="p-1 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                          <p className="font-semibold mt-1 truncate">{a.topic}</p>
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            {a.correct_count}/{a.total_count} correct · {a.time_taken_seconds}s
                          </p>
                        </div>
                        <div className="flex items-center justify-between gap-2 pt-1">
                          <span className="text-[10px] font-mono text-slate-500">
                            {String(a.created_at || "").slice(0, 16).replace("T", " ")}
                          </span>
                          <span className="text-[10px] font-semibold text-violet-400">
                            {isSelected ? "Viewing Details ▲" : "View Answers →"}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Selected Past Attempt Full Question-by-Question Review */}
              {selectedAttempt && (
                <div
                  className={`mt-5 pt-5 border-t space-y-4 ${
                    isLight ? "border-slate-200" : "border-slate-800"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-[10px] font-mono uppercase text-violet-400">
                        {selectedAttempt.subject} · {selectedAttempt.difficulty}
                      </p>
                      <h4 className="font-display font-bold text-base">
                        {selectedAttempt.topic} — {selectedAttempt.score_pct}% ({selectedAttempt.correct_count}/
                        {selectedAttempt.total_count} correct)
                      </h4>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      {[
                        { id: "all", label: `All (${(selectedAttempt.breakdown || []).length})` },
                        {
                          id: "wrong",
                          label: `Wrong (${(selectedAttempt.breakdown || []).filter((b) => !b.isCorrect).length})`,
                        },
                        {
                          id: "correct",
                          label: `Correct (${(selectedAttempt.breakdown || []).filter((b) => b.isCorrect).length})`,
                        },
                      ].map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setHistoryFilter(tab.id)}
                          className={`px-2.5 py-1 rounded-xl text-[11px] font-semibold border cursor-pointer ${
                            historyFilter === tab.id
                              ? tab.id === "wrong"
                                ? "bg-rose-500/20 text-rose-400 border-rose-500/40"
                                : "bg-violet-600 text-white border-violet-500"
                              : isLight
                              ? "bg-white border-slate-200 text-slate-600"
                              : "bg-[#080B14] border-slate-800 text-slate-400"
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => setSelectedAttempt(null)}
                        className="text-xs text-slate-400 hover:text-slate-200 ml-2 cursor-pointer"
                      >
                        Close Review ✕
                      </button>
                    </div>
                  </div>

                  {!(selectedAttempt.breakdown || []).length ? (
                    <p className="text-xs text-slate-400">No question details available for this attempt.</p>
                  ) : (
                    <div className="space-y-3">
                      {(selectedAttempt.breakdown || [])
                        .filter((item) =>
                          historyFilter === "wrong" ? !item.isCorrect : historyFilter === "correct" ? item.isCorrect : true
                        )
                        .map((item, idx) => (
                          <div
                            key={item.id || idx}
                            className={`p-4 rounded-2xl border text-xs space-y-2 ${
                              item.isCorrect
                                ? isLight
                                  ? "bg-emerald-50/60 border-emerald-200"
                                  : "bg-emerald-500/5 border-emerald-500/30"
                                : isLight
                                ? "bg-rose-50/70 border-rose-200"
                                : "bg-rose-500/5 border-rose-500/30"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <span className="font-mono text-[10px] uppercase text-slate-400">
                                Q{idx + 1} · {item.type || "question"} {item.concept ? `· ${item.concept}` : ""}
                              </span>
                              <span
                                className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
                                  item.isCorrect
                                    ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30"
                                    : "bg-rose-500/15 text-rose-400 border-rose-500/30"
                                }`}
                              >
                                {item.isCorrect ? "✓ Correct" : "✗ Wrong"}
                              </span>
                            </div>
                            <p className="font-semibold text-sm">{item.prompt}</p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                              <div
                                className={`p-2.5 rounded-xl border ${
                                  item.isCorrect
                                    ? "border-emerald-500/30 bg-emerald-500/10"
                                    : "border-rose-500/30 bg-rose-500/10"
                                }`}
                              >
                                <span className="block text-[10px] font-mono uppercase text-slate-400 mb-0.5">
                                  Your Answer
                                </span>
                                <span className={item.isCorrect ? "text-emerald-400 font-semibold" : "text-rose-400 font-semibold"}>
                                  {item.userAnswer || "(No answer submitted)"}
                                </span>
                              </div>
                              <div className="p-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10">
                                <span className="block text-[10px] font-mono uppercase text-slate-400 mb-0.5">
                                  Correct Answer
                                </span>
                                <span className="text-emerald-400 font-semibold">{item.correctAnswer}</span>
                              </div>
                            </div>
                            {item.explanation && (
                              <p className="text-[11px] text-slate-400 leading-relaxed pt-1">
                                <strong className="text-slate-300">Explanation:</strong> {item.explanation}
                              </p>
                            )}
                          </div>
                        ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </main>
      </div>
      <ProfileModal isOpen={profileModalOpen} onClose={() => setProfileModalOpen(false)} />
    </div>
  );
}
