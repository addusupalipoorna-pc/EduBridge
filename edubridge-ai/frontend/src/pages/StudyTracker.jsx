import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { Plus, Trash2, Clock, BookOpen, CheckCircle2, History, Brain, CalendarClock, AlertCircle, Sparkles } from "lucide-react";
import Sidebar from "../components/Sidebar.jsx";
import TopBar from "../components/TopBar.jsx";
import ProfileModal from "../components/ProfileModal.jsx";
import { useTheme } from "../auth/ThemeContext.jsx";
import { useToast } from "../components/ToastContext.jsx";
import { api } from "../api/client";

const COURSE_TOPIC_CATALOG = [
  {
    match: ["machine learning", "ml", "ai", "artificial intelligence"],
    topics: [
      "Linear Regression",
      "Logistic Regression",
      "Gradient Descent",
      "Decision Trees & Random Forests",
      "Overfitting & Regularization",
      "Cross-Validation & Metrics",
      "Support Vector Machines",
      "K-Means Clustering",
    ],
  },
  {
    match: ["deep learning", "neural", "dl"],
    topics: [
      "Perceptron & Backpropagation",
      "Activation Functions",
      "Convolutional Neural Networks (CNN)",
      "Recurrent Neural Networks & LSTM",
      "Transformers & Self-Attention",
      "Batch Normalization & Dropout",
    ],
  },
  {
    match: ["python"],
    topics: [
      "Functions & Return vs print()",
      "Lists, Tuples, Sets & Dictionaries",
      "List Comprehensions & Generators",
      "Object-Oriented Programming",
      "Exception Handling & File I/O",
      "Decorators & AsyncIO",
    ],
  },
  {
    match: ["operating system", "os"],
    topics: [
      "Processes & Threads",
      "CPU Scheduling Algorithms",
      "Deadlocks & Banker's Algorithm",
      "Mutex & Semaphores",
      "Virtual Memory & Paging",
      "Page Replacement Algorithms",
    ],
  },
  {
    match: ["data structure", "algorithm", "dsa"],
    topics: [
      "Arrays & Two Pointers",
      "Stacks & Queues",
      "Linked Lists",
      "Trees & Binary Search Trees",
      "Graphs (BFS & DFS)",
      "Dynamic Programming",
    ],
  },
  {
    match: ["dbms", "database", "sql"],
    topics: [
      "ER Diagrams & Relational Schema",
      "Normalization (1NF, 2NF, 3NF, BCNF)",
      "SQL Joins & Subqueries",
      "Transactions & ACID Properties",
      "Indexing & B-Trees",
    ],
  },
  {
    match: ["network", "cn"],
    topics: [
      "OSI & TCP/IP Layers",
      "IP Addressing & Subnetting",
      "TCP vs UDP & Congestion Control",
      "HTTP, DNS & TLS Handshake",
    ],
  },
  {
    match: ["c++", "cpp"],
    topics: ["Pointers & References", "OOP & Inheritance", "STL Containers & Iterators", "Smart Pointers", "Templates"],
  },
  {
    match: ["java"],
    topics: ["JVM & Memory Model", "OOP & Interfaces", "Collections Framework", "Exception Handling", "Multithreading"],
  },
  {
    match: ["javascript", "react", "web", "frontend"],
    topics: ["Closures & Event Loop", "Promises & Async/Await", "React Hooks & State", "REST APIs & Auth"],
  },
];

function getCourseTopicSuggestions(subjectName) {
  const lower = String(subjectName || "").toLowerCase();
  const hit = COURSE_TOPIC_CATALOG.find((entry) => entry.match.some((kw) => lower.includes(kw)));
  return hit
    ? hit.topics
    : ["Core Concepts & Definitions", "Key Formulas & Examples", "Common Mistakes & Edge Cases", "Practice Problems"];
}

export default function StudyTracker() {
  const { theme } = useTheme();
  const { toast } = useToast();
  const navigate = useNavigate();
  const isLight = theme === "light";

  const [data, setData] = useState({ subjects: [], chapters: [], topics: [], sessions: [] });
  const [loading, setLoading] = useState(true);
  const [selectedSubjectId, setSelectedSubjectId] = useState("all");
  const [profileModalOpen, setProfileModalOpen] = useState(false);

  const [subName, setSubName] = useState("");
  const [subColor, setSubColor] = useState("#8B6BFF");
  const [chapterTitle, setChapterTitle] = useState("");
  const [chapterSubjectId, setChapterSubjectId] = useState("");

  const [topicTitle, setTopicTitle] = useState("");
  const [topicSubjectId, setTopicSubjectId] = useState("");
  const [topicChapterId, setTopicChapterId] = useState("");
  const [topicDifficulty, setTopicDifficulty] = useState("medium");
  const [topicConfidence, setTopicConfidence] = useState(3);
  const [topicMinutes, setTopicMinutes] = useState(30);
  const [topicNotes, setTopicNotes] = useState("");
  const [markWeak, setMarkWeak] = useState(false);
  const [topicFilter, setTopicFilter] = useState("all");

  const [sessionTopicId, setSessionTopicId] = useState("");
  const [sessionMinutes, setSessionMinutes] = useState(25);
  const [sessionType, setSessionType] = useState("revision");
  const [sessionConfidence, setSessionConfidence] = useState(4);
  const [sessionNotes, setSessionNotes] = useState("");

  async function loadTracker() {
    setLoading(true);
    try {
      const res = await api.tracker();
      setData(res);
      if (res.subjects?.length) {
        setChapterSubjectId((prev) => prev || res.subjects[0].id);
        setTopicSubjectId((prev) => prev || res.subjects[0].id);
      }
      if (res.topics?.length) {
        setSessionTopicId((prev) => prev || res.topics[0].id);
      }
    } catch (err) {
      toast({ title: "Failed to load tracker", description: err.message, type: "error" });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadTracker();
  }, []);

  async function handleCreateSubject(e) {
    e.preventDefault();
    if (!subName.trim()) return;
    try {
      const res = await api.createSubject({ name: subName, color: subColor });
      setSubName("");
      if (res?.subject?.id) {
        setChapterSubjectId(res.subject.id);
        setTopicSubjectId(res.subject.id);
      }
      toast({ title: "Step 1 complete: Subject created", type: "success" });
      loadTracker();
    } catch (err) {
      toast({ title: "Error", description: err.message, type: "error" });
    }
  }

  async function handleCreateChapter(e) {
    e.preventDefault();
    if (!chapterTitle.trim() || !chapterSubjectId) return;
    try {
      const res = await api.createChapter({ subjectId: chapterSubjectId, title: chapterTitle });
      setChapterTitle("");
      if (res?.chapter?.id) {
        setTopicSubjectId(chapterSubjectId);
        setTopicChapterId(res.chapter.id);
      }
      toast({ title: "Chapter added — now add a topic in Step 2!", type: "success" });
      loadTracker();
    } catch (err) {
      toast({ title: "Error", description: err.message, type: "error" });
    }
  }

  async function handleCreateTopic(e) {
    e.preventDefault();
    if (!topicTitle.trim() || !topicSubjectId) return;
    try {
      const res = await api.createStudyTopic({
        subjectId: topicSubjectId,
        chapterId: topicChapterId || null,
        title: topicTitle,
        difficulty: topicDifficulty,
        confidenceLevel: markWeak ? Math.min(topicConfidence, 2) : topicConfidence,
        studyMinutes: topicMinutes,
        notes: topicNotes,
        markWeak,
      });
      setTopicTitle("");
      setTopicNotes("");
      setMarkWeak(false);
      if (res?.topic?.id) {
        setSessionTopicId(res.topic.id);
      }
      toast({
        title: markWeak || topicConfidence <= 2 ? "Weak topic saved for pending recall (+15 XP)" : "Topic tracked (+15 XP)",
        description:
          markWeak || topicConfidence <= 2
            ? "Queued in Pending Recall & Revision Planner (Today) plus Day 1/3/7/14/30 checkpoints!"
            : "Initial session saved & Day 1/3/7/14/30 delayed recall scheduled!",
        type: "success",
      });
      loadTracker();
    } catch (err) {
      toast({ title: "Error", description: err.message, type: "error" });
    }
  }

  async function handleLogSession(e) {
    e.preventDefault();
    if (!sessionTopicId) return;
    try {
      await api.logStudySession({
        studyTopicId: sessionTopicId,
        durationMinutes: sessionMinutes,
        sessionType,
        confidenceLevel: sessionConfidence,
        notes: sessionNotes,
      });
      setSessionNotes("");
      toast({
        title: `${sessionType === "revision" ? "Revision" : "Study"} session saved`,
        description: `Logged ${sessionMinutes} minutes and updated retention features.`,
        type: "success",
      });
      loadTracker();
    } catch (err) {
      toast({ title: "Error", description: err.message, type: "error" });
    }
  }

  async function handleQuickLog(topic, type = "revision", minutes = 25) {
    try {
      await api.logStudySession({
        studyTopicId: topic.id,
        durationMinutes: minutes,
        sessionType: type,
        confidenceLevel:
          type === "revision"
            ? Math.max(3, Math.min(5, (topic.confidence_level || 3) + 1))
            : topic.confidence_level || 3,
        notes: `Quick ${type} check on ${topic.title}`,
      });
      toast({ title: `Logged +${minutes}m ${type} for ${topic.title}`, type: "success" });
      loadTracker();
    } catch (err) {
      toast({ title: "Failed to log session", description: err.message, type: "error" });
    }
  }

  async function handleToggleMastered(t) {
    const nextStatus = t.status === "mastered" ? "learning" : "mastered";
    try {
      await api.updateStudyTopic(t.id, { status: nextStatus });
      loadTracker();
    } catch (err) {
      toast({ title: "Update failed", description: err.message, type: "error" });
    }
  }

  async function handleDeleteTopic(id) {
    try {
      await api.deleteStudyTopic(id);
      toast({ title: "Topic removed", type: "info" });
      loadTracker();
    } catch (err) {
      toast({ title: "Delete failed", description: err.message, type: "error" });
    }
  }

  const todayIso = new Date().toISOString().slice(0, 10);
  const isPendingRecall = (t) =>
    t.status !== "mastered" && ((t.confidence_level || 3) <= 2 || (t.next_revision_at && t.next_revision_at <= todayIso));

  const subjectFiltered =
    selectedSubjectId === "all"
      ? data.topics
      : data.topics.filter((t) => t.subject_id === selectedSubjectId);

  const pendingRecallCount = subjectFiltered.filter(isPendingRecall).length;
  const masteredCount = subjectFiltered.filter((t) => t.status === "mastered").length;

  const visibleTopics =
    topicFilter === "pending"
      ? subjectFiltered.filter(isPendingRecall)
      : topicFilter === "mastered"
      ? subjectFiltered.filter((t) => t.status === "mastered")
      : subjectFiltered;

  const selectedTopicSubject = data.subjects.find((s) => s.id === topicSubjectId);
  const suggestedTopics = getCourseTopicSuggestions(selectedTopicSubject?.name);

  const cardCls = `rounded-3xl p-5 border transition-colors ${
    isLight ? "bg-white border-slate-200 shadow-xs" : "bg-[#0F1526]/95 border-slate-800"
  }`;

  const inputCls = `w-full rounded-xl border px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-violet-500 ${
    isLight ? "bg-slate-50 border-slate-200 text-slate-900" : "bg-[#080B14] border-slate-800 text-slate-100"
  }`;

  return (
    <div className={`h-screen h-[100dvh] overflow-hidden flex font-sans ${isLight ? "bg-[#F8FAFC] text-slate-800" : "bg-[#080B14] text-slate-100"}`}>
      <Sidebar onOpenProfile={() => setProfileModalOpen(true)} />
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        <TopBar title="Smart Learning Tracker" onOpenProfile={() => setProfileModalOpen(true)} />

        <main className="flex-1 overflow-y-auto p-4 md:p-6 lg:p-7 space-y-6 max-w-6xl w-full mx-auto">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className={`font-display font-bold text-2xl ${isLight ? "text-slate-900" : "text-white"}`}>
                Subjects, Chapters & Study Sessions
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Every study duration, confidence rating, difficulty level, and revision note feeds directly into Retention AI and Revision Planner.
              </p>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => navigate("/retention")}
                className="px-3 py-2 rounded-xl bg-violet-600/20 border border-violet-500/30 text-violet-400 text-xs font-bold flex items-center gap-1.5"
              >
                <Brain className="h-3.5 w-3.5" /> Retention AI
              </button>
              <button
                onClick={() => navigate("/planner")}
                className="px-3 py-2 rounded-xl bg-cyan-600/20 border border-cyan-500/30 text-cyan-400 text-xs font-bold flex items-center gap-1.5"
              >
                <CalendarClock className="h-3.5 w-3.5" /> Revision Planner
              </button>
            </div>
          </div>

          {/* 3-Step Workflow Guide Banner */}
          <div className={`rounded-2xl p-4 border grid grid-cols-1 md:grid-cols-3 gap-3 text-xs ${
            isLight ? "bg-violet-50/70 border-violet-200" : "bg-gradient-to-r from-violet-500/10 to-cyan-500/10 border-violet-500/25"
          }`}>
            <div className="flex items-start gap-2.5">
              <span className="h-6 w-6 rounded-full bg-violet-600 text-white font-bold flex items-center justify-center shrink-0">1</span>
              <div>
                <p className="font-bold">Create Subject & Chapter</p>
                <p className="text-slate-400 text-[11px]">Organize your courses (e.g., Python → Deadlocks). Done? Move to Step 2!</p>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <span className="h-6 w-6 rounded-full bg-cyan-600 text-white font-bold flex items-center justify-center shrink-0">2</span>
              <div>
                <p className="font-bold">Track New Topic</p>
                <p className="text-slate-400 text-[11px]">Save a topic with difficulty, confidence, and minutes. Auto-schedules Day 1/3/7/14/30 recall!</p>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <span className="h-6 w-6 rounded-full bg-emerald-600 text-white font-bold flex items-center justify-center shrink-0">3</span>
              <div>
                <p className="font-bold">Log Extra Revisions</p>
                <p className="text-slate-400 text-[11px]">After studying a topic again later, log sessions to update ML stability & XP.</p>
              </div>
            </div>
          </div>

          {/* Subject Filter Pills */}
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => setSelectedSubjectId("all")}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all ${
                selectedSubjectId === "all"
                  ? "bg-violet-600 text-white border-violet-500"
                  : isLight
                  ? "bg-white border-slate-200 text-slate-600"
                  : "bg-[#121829] border-slate-800 text-slate-400"
              }`}
            >
              All Subjects ({data.subjects.length})
            </button>
            {data.subjects.map((s) => (
              <button
                key={s.id}
                onClick={() => setSelectedSubjectId(s.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border flex items-center gap-1.5 transition-all ${
                  selectedSubjectId === s.id
                    ? "bg-violet-600/20 text-violet-400 border-violet-500/50"
                    : isLight
                    ? "bg-white border-slate-200 text-slate-700"
                    : "bg-[#121829] border-slate-800 text-slate-300"
                }`}
              >
                <span>{s.icon}</span>
                <span>{s.name}</span>
              </button>
            ))}
          </div>

          {/* Creation Forms Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* Step 1: Subject + Chapter */}
            <div className={`${cardCls} space-y-5`}>
              <form onSubmit={handleCreateSubject} className="space-y-3">
                <h3 className="font-display font-bold text-sm flex items-center gap-2">
                  <BookOpen className="h-4 w-4 text-violet-400" /> Step 1A: Add Subject
                </h3>
                <div className="flex gap-2">
                  <input
                    value={subName}
                    onChange={(e) => setSubName(e.target.value)}
                    placeholder="e.g., Operating Systems"
                    className={inputCls}
                  />
                  <input
                    type="color"
                    value={subColor}
                    onChange={(e) => setSubColor(e.target.value)}
                    aria-label="Subject color"
                    className="h-9 w-11 rounded-xl border border-slate-700 bg-transparent cursor-pointer shrink-0"
                  />
                </div>
                <button type="submit" className="w-full py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-bold flex items-center justify-center gap-1">
                  <Plus className="h-3.5 w-3.5" /> Create Subject
                </button>
              </form>

              <div className={`h-px ${isLight ? "bg-slate-200" : "bg-slate-800"}`} />

              <form onSubmit={handleCreateChapter} className="space-y-3">
                <h3 className="font-display font-bold text-sm">Step 1B: Add Chapter (Optional)</h3>
                <select value={chapterSubjectId} onChange={(e) => setChapterSubjectId(e.target.value)} className={inputCls}>
                  {data.subjects.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
                <input
                  value={chapterTitle}
                  onChange={(e) => setChapterTitle(e.target.value)}
                  placeholder="e.g., Chapter 3: Deadlocks & Mutex"
                  className={inputCls}
                />
                <button type="submit" disabled={!data.subjects.length} className="w-full py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold disabled:opacity-40">
                  + Add Chapter
                </button>
              </form>
            </div>

            {/* Step 2: Add Study Topic */}
            <form onSubmit={handleCreateTopic} className={`${cardCls} space-y-3`}>
              <h3 className="font-display font-bold text-sm flex items-center gap-2">
                <Plus className="h-4 w-4 text-cyan-400" /> Step 2: Track New Topic
              </h3>
              <div className="grid grid-cols-2 gap-2">
                <select value={topicSubjectId} onChange={(e) => setTopicSubjectId(e.target.value)} className={inputCls}>
                  {data.subjects.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
                <select value={topicChapterId} onChange={(e) => setTopicChapterId(e.target.value)} className={inputCls}>
                  <option value="">No Chapter</option>
                  {data.chapters
                    .filter((c) => c.subject_id === topicSubjectId)
                    .map((c) => (
                      <option key={c.id} value={c.id}>{c.title}</option>
                    ))}
                </select>
              </div>
              <input
                value={topicTitle}
                onChange={(e) => setTopicTitle(e.target.value)}
                placeholder="Topic title (e.g., Banker's Algorithm)"
                className={inputCls}
              />
              {data.subjects.length > 0 && (
                <div>
                  <p className="text-[10px] font-mono uppercase tracking-wider text-slate-400 mb-1.5 flex items-center gap-1">
                    <Sparkles className="h-3 w-3 text-cyan-400" />
                    Suggested {selectedTopicSubject?.name || "Course"} Topics (click to select)
                  </p>
                  <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                    {suggestedTopics.map((sug) => (
                      <button
                        key={sug}
                        type="button"
                        onClick={() => setTopicTitle(sug)}
                        className={`px-2 py-1 rounded-lg text-[11px] border transition-colors cursor-pointer ${
                          topicTitle === sug
                            ? "bg-cyan-500/20 border-cyan-500/50 text-cyan-400 font-semibold"
                            : isLight
                            ? "bg-slate-50 border-slate-200 text-slate-600 hover:border-cyan-400"
                            : "bg-[#080B14] border-slate-800 text-slate-300 hover:border-cyan-500/40"
                        }`}
                      >
                        {sug}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <button
                type="button"
                onClick={() => {
                  const next = !markWeak;
                  setMarkWeak(next);
                  if (next) setTopicConfidence(1);
                }}
                className={`w-full px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-between transition-all cursor-pointer ${
                  markWeak || topicConfidence <= 2
                    ? "bg-rose-500/15 border-rose-500/40 text-rose-400"
                    : isLight
                    ? "bg-slate-50 border-slate-200 text-slate-600 hover:border-rose-300"
                    : "bg-[#080B14] border-slate-800 text-slate-300 hover:border-rose-500/40"
                }`}
              >
                <span className="flex items-center gap-1.5">
                  <AlertCircle className="h-3.5 w-3.5" />
                  Mark as Weak Topic (Needs Pending Recall)
                </span>
                <span className="text-[10px] font-mono uppercase">
                  {markWeak || topicConfidence <= 2 ? "Weak · Due Today" : "Optional"}
                </span>
              </button>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="text-[10px] text-slate-400 block mb-1">Difficulty</label>
                  <select value={topicDifficulty} onChange={(e) => setTopicDifficulty(e.target.value)} className={inputCls}>
                    <option value="easy">Easy</option>
                    <option value="medium">Medium</option>
                    <option value="hard">Hard</option>
                  </select>
                </div>
                <div>
                  <label className="text-[10px] text-slate-400 block mb-1">Confidence (1-5)</label>
                  <input type="number" min={1} max={5} value={topicConfidence} onChange={(e) => setTopicConfidence(Number(e.target.value))} className={inputCls} />
                </div>
                <div>
                  <label className="text-[10px] text-slate-400 block mb-1">Minutes</label>
                  <input type="number" min={5} max={480} value={topicMinutes} onChange={(e) => setTopicMinutes(Number(e.target.value))} className={inputCls} />
                </div>
              </div>
              <textarea
                rows={2}
                value={topicNotes}
                onChange={(e) => setTopicNotes(e.target.value)}
                placeholder="Learning notes, formulas, or areas of confusion..."
                className={inputCls}
              />
              <button type="submit" disabled={!data.subjects.length} className="w-full py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold disabled:opacity-40">
                Save Topic & Initial Session (+15 XP)
              </button>
            </form>

            {/* Step 3: Log Study / Revision Session */}
            <form onSubmit={handleLogSession} className={`${cardCls} space-y-3`}>
              <h3 className="font-display font-bold text-sm flex items-center gap-2">
                <Clock className="h-4 w-4 text-emerald-400" /> Step 3: Log Extra Study / Revision
              </h3>
              {data.topics.length === 0 ? (
                <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-[11px] text-amber-400">
                  First save a topic in <strong>Step 2</strong> (for example under your existing subject) before logging extra revision sessions.
                </div>
              ) : null}
              <select value={sessionTopicId} onChange={(e) => setSessionTopicId(e.target.value)} className={inputCls} disabled={!data.topics.length}>
                {data.topics.length === 0 && <option value="">No topics tracked yet</option>}
                {data.topics.map((t) => (
                  <option key={t.id} value={t.id}>{t.title}</option>
                ))}
              </select>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="text-[10px] text-slate-400 block mb-1">Type</label>
                  <select value={sessionType} onChange={(e) => setSessionType(e.target.value)} className={inputCls}>
                    <option value="study">Study</option>
                    <option value="revision">Revision</option>
                    <option value="practice">Practice</option>
                  </select>
                </div>
                <div>
                  <label className="text-[10px] text-slate-400 block mb-1">Duration (m)</label>
                  <input type="number" min={5} max={300} value={sessionMinutes} onChange={(e) => setSessionMinutes(Number(e.target.value))} className={inputCls} />
                </div>
                <div>
                  <label className="text-[10px] text-slate-400 block mb-1">Confidence (1-5)</label>
                  <input type="number" min={1} max={5} value={sessionConfidence} onChange={(e) => setSessionConfidence(Number(e.target.value))} className={inputCls} />
                </div>
              </div>
              <textarea
                rows={3}
                value={sessionNotes}
                onChange={(e) => setSessionNotes(e.target.value)}
                placeholder="What did you revise or solve in this session?"
                className={inputCls}
              />
              <button type="submit" disabled={!data.topics.length} className="w-full py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold disabled:opacity-40">
                Log Session (+XP)
              </button>
            </form>
          </div>

          {/* Tracked Topics Grid */}
          <div className={cardCls}>
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <h3 className="font-display font-bold text-sm">Tracked Topics ({visibleTopics.length})</h3>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: "all", label: `All (${subjectFiltered.length})` },
                  { id: "pending", label: `Weak & Pending Recall (${pendingRecallCount})` },
                  { id: "mastered", label: `Mastered (${masteredCount})` },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setTopicFilter(tab.id)}
                    className={`px-2.5 py-1 rounded-xl text-[11px] font-semibold border transition-all cursor-pointer ${
                      topicFilter === tab.id
                        ? tab.id === "pending"
                          ? "bg-amber-500/20 text-amber-400 border-amber-500/40"
                          : "bg-violet-600 text-white border-violet-500"
                        : isLight
                        ? "bg-slate-50 border-slate-200 text-slate-600"
                        : "bg-[#080B14] border-slate-800 text-slate-400"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>
            {visibleTopics.length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center">No topics tracked yet. Enter a topic title in Step 2 above and click Save Topic!</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {visibleTopics.map((t) => {
                  const sub = data.subjects.find((s) => s.id === t.subject_id);
                  const chap = data.chapters.find((c) => c.id === t.chapter_id);
                  return (
                    <motion.div
                      key={t.id}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className={`p-4 rounded-2xl border flex flex-col justify-between gap-2 ${
                        isLight ? "bg-slate-50 border-slate-200" : "bg-[#080B14]/70 border-slate-800"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-violet-500/10 text-violet-400 border border-violet-500/20">
                              {sub?.name || "Subject"}
                            </span>
                            {chap && (
                              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
                                {chap.title}
                              </span>
                            )}
                            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-slate-500/10 text-slate-400 border border-slate-700/40 uppercase">
                              {t.difficulty}
                            </span>
                            <span
                              className={`text-[10px] font-mono px-2 py-0.5 rounded-full border ${
                                t.status === "mastered"
                                  ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/30"
                                  : isPendingRecall(t)
                                  ? "bg-rose-500/10 text-rose-400 border-rose-500/30"
                                  : "bg-amber-500/10 text-amber-400 border-amber-500/30"
                              }`}
                            >
                              {t.status === "mastered" ? "mastered" : isPendingRecall(t) ? "weak · pending recall" : t.status}
                            </span>
                          </div>
                          <h4 className={`font-semibold text-sm mt-2 ${isLight ? "text-slate-900" : "text-white"}`}>{t.title}</h4>
                          {t.notes && <p className="text-[11px] text-slate-400 mt-1">{t.notes}</p>}
                        </div>
                        <button
                          onClick={() => handleDeleteTopic(t.id)}
                          aria-label={`Delete ${t.title}`}
                          className="p-1.5 text-slate-500 hover:text-rose-400 transition-colors"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <div className="flex items-center justify-between pt-2 border-t border-slate-800/40 text-[11px] text-slate-400 flex-wrap gap-2">
                        <div className="flex items-center gap-3">
                          <span>Confidence: <strong className="text-cyan-400">{t.confidence_level}/5</strong></span>
                          <span>Time: <strong>{t.total_study_minutes}m</strong></span>
                          <span>Revisions: <strong>{t.revision_count}</strong></span>
                        </div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <button
                            onClick={() => handleQuickLog(t, "revision", 25)}
                            className="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25 font-semibold text-[11px]"
                          >
                            Recall Now (+25m)
                          </button>
                          <button
                            onClick={() =>
                              navigate(
                                `/quizzes?topic=${encodeURIComponent(t.title)}&subject=${encodeURIComponent(sub?.name || "")}&purpose=delayed_recall`
                              )
                            }
                            className="px-2.5 py-1 rounded-lg bg-cyan-500/15 text-cyan-400 hover:bg-cyan-500/25 font-semibold text-[11px]"
                          >
                            Recall Quiz
                          </button>
                          <button
                            onClick={() => handleToggleMastered(t)}
                            className="flex items-center gap-1 text-xs font-semibold text-violet-400 hover:text-violet-300"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            {t.status === "mastered" ? "Mastered" : "Mark Mastered"}
                          </button>
                        </div>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Revision & Study History */}
          <div className={cardCls}>
            <h3 className="font-display font-bold text-sm flex items-center gap-2 mb-3">
              <History className="h-4 w-4 text-violet-400" /> Recent Study & Revision History
            </h3>
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {data.sessions.length === 0 ? (
                <p className="text-xs text-slate-400">No study sessions recorded yet.</p>
              ) : (
                data.sessions.map((s) => (
                  <div
                    key={s.id}
                    className={`px-3.5 py-2.5 rounded-xl border flex items-center justify-between gap-3 text-xs ${
                      isLight ? "bg-slate-50 border-slate-200" : "bg-[#080B14]/60 border-slate-800"
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="font-semibold truncate">
                        <span className="uppercase text-[10px] font-mono text-violet-400 mr-2">[{s.session_type}]</span>
                        {s.topic_title} <span className="text-slate-400 font-normal">({s.subject_name})</span>
                      </p>
                      {s.notes && <p className="text-[11px] text-slate-400 truncate mt-0.5">{s.notes}</p>}
                    </div>
                    <div className="shrink-0 text-right font-mono text-[11px]">
                      <span className="text-cyan-400 font-bold">{s.duration_minutes}m</span>
                      <span className="block text-[10px] text-slate-500">{String(s.studied_at).slice(0, 10)}</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </main>
      </div>
      <ProfileModal isOpen={profileModalOpen} onClose={() => setProfileModalOpen(false)} />
    </div>
  );
}
