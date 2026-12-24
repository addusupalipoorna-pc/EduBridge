import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { BarChart3, Download, GitFork, Sparkles, AlertCircle, AlertTriangle, RefreshCw, ArrowRight, Layers, FlaskConical, BookOpen, CheckCircle2 } from "lucide-react";
import Sidebar from "../components/Sidebar.jsx";
import TopBar from "../components/TopBar.jsx";
import ProfileModal from "../components/ProfileModal.jsx";
import { useTheme } from "../auth/ThemeContext.jsx";
import { useToast } from "../components/ToastContext.jsx";
import { api } from "../api/client";

const COURSE_LEARNING_SYLLABUS = [
  {
    match: ["machine learning", "ml", "ai"],
    topics: [
      "Linear Regression",
      "Logistic Regression",
      "Gradient Descent & Cost Functions",
      "Decision Trees & Random Forests",
      "Overfitting, Bias-Variance & Regularization",
      "Cross-Validation & Evaluation Metrics",
      "Support Vector Machines & K-Means",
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
    match: ["java"],
    topics: [
      "JVM Architecture & Data Types",
      "OOP, Inheritance & Polymorphism",
      "Interfaces & Abstract Classes",
      "Collections Framework (List, Set, Map)",
      "Exception Handling & Generics",
      "Multithreading & Concurrency",
    ],
  },
  {
    match: ["reason", "resoing", "aptitude", "logic"],
    topics: [
      "Number & Letter Series",
      "Syllogisms & Venn Diagrams",
      "Coding-Decoding & Blood Relations",
      "Seating Arrangement & Puzzles",
      "Data Sufficiency & Logical Deduction",
    ],
  },
  {
    match: ["math", "calculus", "algebra", "probab", "stat"],
    topics: [
      "Linear Algebra (Vectors & Matrices)",
      "Probability & Bayes' Theorem",
      "Statistics & Distributions",
      "Derivatives & Chain Rule",
      "Optimization & Gradients",
    ],
  },
  {
    match: ["operating system", "os"],
    topics: ["Processes & Threads", "CPU Scheduling", "Deadlocks & Banker's Algorithm", "Mutex & Semaphores", "Virtual Memory & Paging"],
  },
  {
    match: ["data structure", "algorithm", "dsa"],
    topics: ["Arrays & Two Pointers", "Stacks & Queues", "Linked Lists", "Trees & BST", "Graphs (BFS/DFS)", "Dynamic Programming"],
  },
  {
    match: ["dbms", "sql", "database"],
    topics: ["ER Model & Keys", "Normalization (1NF–BCNF)", "SQL Joins & Indexing", "Transactions & ACID"],
  },
];

function getTopicsToLearn(subjectName) {
  const lower = String(subjectName || "").toLowerCase();
  const found = COURSE_LEARNING_SYLLABUS.find((s) => s.match.some((kw) => lower.includes(kw)));
  return found
    ? found.topics
    : ["Core Foundations & Terminology", "Key Techniques & Problem Solving", "Common Mistakes & Edge Cases", "Timed Practice Assessment"];
}

const TIER_STYLE = {
  critical: "bg-rose-500/15 text-rose-400 border-rose-500/30",
  weak: "bg-orange-500/15 text-orange-400 border-orange-500/30",
  average: "bg-amber-500/15 text-amber-400 border-amber-500/30",
  strong: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
};

export default function AnalyticsPage() {
  const { theme } = useTheme();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get("tab");
  const activeTab = rawTab === "gaps" || rawTab === "ab" ? rawTab : "overview";
  const isLight = theme === "light";

  const [subjectFilter, setSubjectFilter] = useState("all");
  const [data, setData] = useState(null);
  const [abData, setAbData] = useState(null);
  const [gapsData, setGapsData] = useState(null);
  const [gapsLoading, setGapsLoading] = useState(false);
  const [selectedNode, setSelectedNode] = useState(null);
  const [profileModalOpen, setProfileModalOpen] = useState(false);

  function switchTab(nextTab) {
    setSearchParams(nextTab === "overview" ? {} : { tab: nextTab }, { replace: true });
  }

  async function loadAnalytics(subj = subjectFilter) {
    try {
      const [res, ab] = await Promise.all([api.analytics(subj), api.abTesting().catch(() => null)]);
      setData(res);
      if (ab) setAbData(ab);
    } catch (err) {
      toast({ title: "Analytics Error", description: err.message, type: "error" });
    }
  }

  async function loadGaps(reanalyze = false) {
    setGapsLoading(true);
    try {
      const res = reanalyze ? await api.analyzeStudyGaps() : await api.studyGaps();
      setGapsData(res);
    } catch (err) {
      toast({ title: "Gap Detection Error", description: err.message, type: "error" });
    } finally {
      setGapsLoading(false);
    }
  }

  useEffect(() => {
    loadAnalytics(subjectFilter);
  }, [subjectFilter]);

  useEffect(() => {
    loadGaps(false);
  }, []);

  async function handleDownload(format) {
    try {
      const content = await api.exportAnalytics(format);
      const blob = new Blob(
        [format === "csv" ? content : JSON.stringify(content, null, 2)],
        { type: format === "csv" ? "text/csv" : "application/json" }
      );
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `edubridge-report.${format}`;
      a.click();
      URL.revokeObjectURL(url);
      toast({ title: `Exported ${format.toUpperCase()} report`, type: "success" });
    } catch (err) {
      toast({ title: "Export Failed", description: err.message, type: "error" });
    }
  }

  const cardCls = `rounded-3xl p-5 border ${
    isLight ? "bg-white border-slate-200 shadow-xs" : "bg-[#0F1526]/95 border-slate-800"
  }`;

  const graphNodes = data?.knowledgeGraph?.nodes || [];
  const graphEdges = data?.knowledgeGraph?.edges || [];
  const subjectNodes = graphNodes.filter((n) => n.type === "subject");
  const topicNodes = graphNodes.filter((n) => n.type === "topic");
  const svgWidth = Math.max(660, subjectNodes.length * 165);
  const nodePositions = {};
  subjectNodes.forEach((sub, i) => {
    const sx = ((i + 1) / (subjectNodes.length + 1)) * (svgWidth - 80) + 40;
    nodePositions[sub.id] = { x: sx, y: 52 };
    const childIds = graphEdges.filter((e) => e.from === sub.id && e.label === "contains").map((e) => e.to);
    childIds.forEach((cid, cIdx) => {
      const offset = (cIdx - (childIds.length - 1) / 2) * 85;
      nodePositions[cid] = {
        x: Math.max(55, Math.min(svgWidth - 55, sx + offset)),
        y: 155 + (cIdx % 2) * 48,
      };
    });
  });
  topicNodes.forEach((n, i) => {
    if (!nodePositions[n.id]) {
      const cols = Math.max(1, topicNodes.length);
      nodePositions[n.id] = {
        x: ((i + 0.8) / (cols + 0.6)) * (svgWidth - 80) + 40,
        y: i % 2 === 0 ? 155 : 205,
      };
    }
  });
  const activeNode = selectedNode || graphNodes[0] || null;

  const gapSummary = gapsData?.summary || { strong: 0, average: 0, weak: 0, critical: 0 };

  return (
    <div className={`h-screen h-[100dvh] overflow-hidden flex font-sans ${isLight ? "bg-[#F8FAFC] text-slate-800" : "bg-[#080B14] text-slate-100"}`}>
      <Sidebar onOpenProfile={() => setProfileModalOpen(true)} />
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        <TopBar title="Analytics, Learning Gaps & Knowledge Graph" onOpenProfile={() => setProfileModalOpen(true)} />

        <main className="flex-1 overflow-y-auto p-4 md:p-6 lg:p-7 space-y-6 max-w-6xl w-full mx-auto">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h2 className={`font-display font-bold text-2xl flex items-center gap-2 ${isLight ? "text-slate-900" : "text-white"}`}>
                <BarChart3 className="h-6 w-6 text-violet-400" />
                Learning Analytics, Gap Detection &amp; Knowledge Graph
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Real database metrics across retention trends, weak-topic gap detection, prerequisite chains, and spaced-strategy validation.
              </p>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              {activeTab === "overview" && (
                <>
                  <select
                    value={subjectFilter}
                    onChange={(e) => setSubjectFilter(e.target.value)}
                    className={`rounded-xl border px-3 py-2 text-xs font-semibold ${
                      isLight ? "bg-white border-slate-200 text-slate-900" : "bg-[#121829] border-slate-800 text-white"
                    }`}
                  >
                    <option value="all">All Subjects</option>
                    {(data?.subjects || []).map((s) => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </select>
                  <button
                    onClick={() => handleDownload("csv")}
                    className="px-3 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-bold flex items-center gap-1"
                  >
                    <Download className="h-3.5 w-3.5" /> CSV
                  </button>
                  <button
                    onClick={() => handleDownload("json")}
                    className="px-3 py-2 rounded-xl bg-cyan-600/20 hover:bg-cyan-600/30 border border-cyan-500/30 text-cyan-400 text-xs font-bold flex items-center gap-1"
                  >
                    <Download className="h-3.5 w-3.5" /> JSON
                  </button>
                </>
              )}
              {activeTab === "gaps" && (
                <button
                  onClick={() => loadGaps(true)}
                  disabled={gapsLoading}
                  className="px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-bold flex items-center gap-2 disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${gapsLoading ? "animate-spin" : ""}`} />
                  Re-Scan Gaps
                </button>
              )}
            </div>
          </div>

          {/* Merged Tabs Switcher */}
          <div
            className={`inline-flex flex-wrap p-1 rounded-2xl border ${
              isLight ? "bg-white border-slate-200 shadow-xs" : "bg-[#121829] border-slate-800"
            }`}
          >
            {[
              { id: "overview", label: "Overview & Knowledge Graph", icon: GitFork },
              {
                id: "gaps",
                label: `Learning Gaps & Roadmap (${(gapSummary.weak || 0) + (gapSummary.critical || 0)})`,
                icon: AlertTriangle,
              },
              { id: "ab", label: "A/B & Recall Metrics", icon: FlaskConical },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => switchTab(t.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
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

          {/* ─── TAB 1: ANALYTICS OVERVIEW & KNOWLEDGE GRAPH ─── */}
          {activeTab === "overview" && (
            <div className="space-y-6">
              {data?.weeklyReport && (
                <div className={`${cardCls} bg-gradient-to-r from-violet-500/10 to-cyan-500/10 border-violet-500/30`}>
                  <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
                    <div className="flex items-center gap-2">
                      <Sparkles className="h-4 w-4 text-violet-400" />
                      <h3 className="font-display font-bold text-sm">AI Weekly Learning Report</h3>
                    </div>
                    <span
                      className={`text-[10px] font-mono px-2.5 py-0.5 rounded-full border ${
                        data.weeklyReport.isLiveGemini
                          ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/30"
                          : "bg-slate-500/10 text-slate-400 border-slate-700/40"
                      }`}
                    >
                      {data.weeklyReport.isLiveGemini
                        ? "Adaptive AI"
                        : "Local Analytics Summary"}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-slate-300">{data.weeklyReport.summaryText}</p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4 text-xs">
                    <div><span className="text-slate-400 block text-[10px]">Study Time</span><strong className="font-mono text-sm">{data.weeklyReport.totalStudyMinutes}m</strong></div>
                    <div><span className="text-slate-400 block text-[10px]">Sessions</span><strong className="font-mono text-sm">{data.weeklyReport.sessionsCount}</strong></div>
                    <div><span className="text-slate-400 block text-[10px]">Revisions Done</span><strong className="font-mono text-sm text-emerald-400">{data.weeklyReport.completedRevisions}</strong></div>
                    <div><span className="text-slate-400 block text-[10px]">Avg Quiz Score</span><strong className="font-mono text-sm text-cyan-400">{data.weeklyReport.averageQuizScorePct}%</strong></div>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div className={cardCls}>
                  <h3 className="font-display font-bold text-sm mb-4">Subject-Wise Retention &amp; Study Volume</h3>
                  <div className="space-y-3.5">
                    {(data?.subjectPerformance || []).map((sp) => (
                      <div key={sp.subjectId}>
                        <div className="flex justify-between text-xs mb-1">
                          <span className="font-semibold">{sp.subject} ({sp.topicCount} topics · {sp.totalMinutes}m)</span>
                          <span className="font-mono text-cyan-400">{sp.retentionPct}% retention</span>
                        </div>
                        <div className="h-2.5 rounded-full bg-slate-800 overflow-hidden">
                          <div
                            className="h-full rounded-full"
                            style={{ width: `${sp.retentionPct}%`, backgroundColor: sp.color || "#8B6BFF" }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className={cardCls}>
                  <h3 className="font-display font-bold text-sm mb-4">Monthly Progress &amp; Revision Effectiveness</h3>
                  <div className="grid grid-cols-4 gap-2 items-end h-32 mb-4 pt-2">
                    {(data?.monthlyProgress || []).map((wk) => {
                      const maxM = Math.max(60, ...(data?.monthlyProgress || []).map((x) => x.minutes));
                      const h = Math.max(10, Math.round((wk.minutes / maxM) * 100));
                      return (
                        <div key={wk.label} className="flex flex-col items-center gap-1 h-full justify-end">
                          <span className="text-[10px] font-mono text-cyan-400">{wk.minutes}m</span>
                          <div className="w-full max-w-[44px] rounded-t-xl bg-gradient-to-t from-violet-600 to-cyan-400" style={{ height: `${h}%` }} />
                          <span className="text-[10px] text-slate-400 text-center">{wk.label}</span>
                        </div>
                      );
                    })}
                  </div>
                  {data?.revisionEffectiveness && (
                    <div className="pt-3 border-t border-slate-800/50 flex justify-between text-xs text-slate-400">
                      <span>Revised (2+ times) confidence: <strong className="text-emerald-400">{data.revisionEffectiveness.avgConfidenceRevised}/5</strong></span>
                      <span>Unrevised confidence: <strong className="text-amber-400">{data.revisionEffectiveness.avgConfidenceUnrevised}/5</strong></span>
                    </div>
                  )}
                </div>
              </div>

              {/* Interactive AI Knowledge Graph */}
              <div className={cardCls}>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div>
                    <h3 className="font-display font-bold text-sm flex items-center gap-2">
                      <GitFork className="h-4 w-4 text-cyan-400" /> AI Knowledge Graph
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      Click any subject or topic node to inspect mastery, retention risk, and what to learn next.
                    </p>
                  </div>
                  {activeNode && (
                    <span className="text-xs px-3 py-1 rounded-full bg-violet-500/15 border border-violet-500/30 text-violet-400 font-semibold">
                      {activeNode.label}
                      {activeNode.retentionPct !== undefined ? ` · ${activeNode.retentionPct}% (${activeNode.riskCategory})` : ""}
                    </span>
                  )}
                </div>

                {graphNodes.length === 0 ? (
                  <div className="py-8 text-center space-y-2">
                    <p className="text-xs text-slate-400">No subjects or topics tracked yet in your Knowledge Graph.</p>
                    <button
                      type="button"
                      onClick={() => navigate("/tracker")}
                      className="px-3.5 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-bold cursor-pointer"
                    >
                      Add Subjects &amp; Topics in Study Tracker →
                    </button>
                  </div>
                ) : (
                  <>
                    {/* Quick-Select Node Pills */}
                    <div className="flex flex-wrap gap-1.5 mb-3">
                      {graphNodes.map((n) => {
                        const isSel = activeNode?.id === n.id;
                        return (
                          <button
                            key={n.id}
                            type="button"
                            onClick={() => setSelectedNode(n)}
                            className={`px-2.5 py-1 rounded-xl text-[11px] font-semibold border transition-all cursor-pointer ${
                              isSel
                                ? "bg-violet-600 text-white border-violet-500 shadow-xs"
                                : isLight
                                ? "bg-slate-50 border-slate-200 text-slate-700 hover:border-violet-400"
                                : "bg-[#080B14] border-slate-800 text-slate-300 hover:border-violet-500/40"
                            }`}
                          >
                            {n.type === "subject" ? "📘 " : "• "}
                            {n.label}
                          </button>
                        );
                      })}
                    </div>

                    <div className="w-full overflow-x-auto">
                      <svg viewBox={`0 0 ${svgWidth} 255`} className="w-full min-w-[540px] h-64">
                        {graphEdges.map((edge, idx) => {
                          const p1 = nodePositions[edge.from];
                          const p2 = nodePositions[edge.to];
                          if (!p1 || !p2) return null;
                          return (
                            <line
                              key={idx}
                              x1={p1.x}
                              y1={p1.y}
                              x2={p2.x}
                              y2={p2.y}
                              stroke={edge.label === "builds_on" ? "#2DD4E8" : "#475569"}
                              strokeOpacity={0.45}
                              strokeDasharray={edge.label === "builds_on" ? "4 3" : undefined}
                              strokeWidth="1.5"
                            />
                          );
                        })}
                        {graphNodes.map((node) => {
                          const pos = nodePositions[node.id];
                          if (!pos) return null;
                          const isSub = node.type === "subject";
                          const isSel = activeNode?.id === node.id;
                          const fill = isSub
                            ? node.color || "#8B6BFF"
                            : node.retentionPct >= 75
                            ? "#3DDC97"
                            : node.retentionPct >= 55
                            ? "#F5A623"
                            : "#F14668";
                          return (
                            <g key={node.id} onClick={() => setSelectedNode(node)} className="cursor-pointer">
                              <circle
                                cx={pos.x}
                                cy={pos.y}
                                r={isSub ? 19 : 13}
                                fill={fill}
                                fillOpacity={isSel ? 0.38 : 0.22}
                                stroke={fill}
                                strokeWidth={isSel ? "3" : "2"}
                              />
                              <text
                                x={pos.x}
                                y={pos.y + (isSub ? 32 : 25)}
                                textAnchor="middle"
                                fontSize="10"
                                fill={isLight ? "#1E293B" : "#CBD5E1"}
                                fontWeight={isSel ? "700" : "600"}
                              >
                                {node.label.length > 20 ? node.label.slice(0, 18) + "…" : node.label}
                              </text>
                            </g>
                          );
                        })}
                      </svg>
                    </div>

                    {/* Clear Learning Path & Node Inspector */}
                    {activeNode && (
                      <div
                        className={`mt-4 p-4 rounded-2xl border space-y-3 ${
                          isLight ? "bg-slate-50 border-slate-200" : "bg-[#080B14]/70 border-slate-800"
                        }`}
                      >
                        {activeNode.type === "subject" ? (
                          (() => {
                            const childTopics = topicNodes.filter(
                              (t) =>
                                t.subject?.toLowerCase() === activeNode.label?.toLowerCase() ||
                                graphEdges.some((e) => e.from === activeNode.id && e.to === t.id)
                            );
                            const trackedTitles = new Set(childTopics.map((t) => t.label.toLowerCase()));
                            const toLearn = getTopicsToLearn(activeNode.label).filter(
                              (t) => !trackedTitles.has(t.toLowerCase())
                            );
                            return (
                              <>
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div>
                                    <span className="text-[10px] font-mono uppercase text-violet-400">Subject Learning Map</span>
                                    <h4 className="font-display font-bold text-sm flex items-center gap-1.5">
                                      <BookOpen className="h-4 w-4 text-violet-400" />
                                      {activeNode.label} ({childTopics.length} tracked · {toLearn.length} to learn)
                                    </h4>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => navigate("/tracker")}
                                    className="px-3 py-1.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-[11px] font-bold cursor-pointer"
                                  >
                                    + Track Topic in {activeNode.label}
                                  </button>
                                </div>

                                {childTopics.length > 0 && (
                                  <div>
                                    <p className="text-[10px] font-mono uppercase text-slate-400 mb-1.5">
                                      Tracked Topics &amp; Retention Risk
                                    </p>
                                    <div className="flex flex-wrap gap-2">
                                      {childTopics.map((ct) => (
                                        <button
                                          key={ct.id}
                                          type="button"
                                          onClick={() => setSelectedNode(ct)}
                                          className={`px-2.5 py-1.5 rounded-xl border text-xs flex items-center gap-2 cursor-pointer ${
                                            isLight ? "bg-white border-slate-200" : "bg-[#0F1526] border-slate-800"
                                          }`}
                                        >
                                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                                          <span className="font-semibold">{ct.label}</span>
                                          <span className="font-mono text-[10px] text-cyan-400">
                                            {ct.retentionPct}% · {ct.riskCategory}
                                          </span>
                                        </button>
                                      ))}
                                    </div>
                                  </div>
                                )}

                                <div>
                                  <p className="text-[10px] font-mono uppercase text-cyan-400 mb-1.5">
                                    What To Learn Next in {activeNode.label}
                                  </p>
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                    {toLearn.map((topicName, idx) => (
                                      <div
                                        key={topicName}
                                        className={`px-3 py-2 rounded-xl border flex items-center justify-between gap-2 text-xs ${
                                          isLight ? "bg-white border-slate-200" : "bg-[#0F1526] border-slate-800"
                                        }`}
                                      >
                                        <span className="font-medium truncate">
                                          <span className="font-mono text-[10px] text-slate-400 mr-1.5">{idx + 1}.</span>
                                          {topicName}
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            navigate(
                                              `/quizzes?subject=${encodeURIComponent(activeNode.label)}&topic=${encodeURIComponent(
                                                topicName
                                              )}`
                                            )
                                          }
                                          className="text-[10px] font-bold text-violet-400 hover:text-violet-300 shrink-0 cursor-pointer"
                                        >
                                          Quiz →
                                        </button>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              </>
                            );
                          })()
                        ) : (
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                              <span className="text-[10px] font-mono uppercase text-cyan-400">
                                {activeNode.subject || "Topic"} · {activeNode.status || "learning"}
                              </span>
                              <h4 className="font-display font-bold text-sm">{activeNode.label}</h4>
                              <p className="text-xs text-slate-400 mt-0.5">
                                Estimated Retention: <strong className="text-cyan-400">{activeNode.retentionPct}%</strong> ({activeNode.riskCategory})
                              </p>
                            </div>
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  navigate(
                                    `/quizzes?subject=${encodeURIComponent(activeNode.subject || "")}&topic=${encodeURIComponent(
                                      activeNode.label
                                    )}`
                                  )
                                }
                                className="px-3 py-1.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-bold cursor-pointer"
                              >
                                Practice Quiz →
                              </button>
                              <button
                                type="button"
                                onClick={() => navigate("/retention")}
                                className="px-3 py-1.5 rounded-xl bg-cyan-600/20 border border-cyan-500/30 text-cyan-400 text-xs font-bold cursor-pointer"
                              >
                                Retention AI
                              </button>
                              <button
                                type="button"
                                onClick={() => navigate("/tracker")}
                                className="px-3 py-1.5 rounded-xl bg-emerald-600/20 border border-emerald-500/30 text-emerald-400 text-xs font-bold cursor-pointer"
                              >
                                Study Tracker
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </>
                )}
              </div>

              {/* Weak Topics Quick Summary linking directly to Learning Gaps Tab */}
              <div className={cardCls}>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <h3 className="font-display font-bold text-sm flex items-center gap-2">
                    <AlertCircle className="h-4 w-4 text-rose-400" /> Weak Topic Identification ({data?.weakTopics?.length || 0})
                  </h3>
                  <button
                    type="button"
                    onClick={() => switchTab("gaps")}
                    className="text-xs font-semibold text-violet-400 hover:text-violet-300 flex items-center gap-1 cursor-pointer"
                  >
                    Open Full Learning Gaps &amp; Roadmap <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
                {!data?.weakTopics?.length ? (
                  <p className="text-xs text-slate-400">No weak topics detected under 70% retention.</p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {data.weakTopics.map((wt) => (
                      <div key={wt.id} className={`p-3.5 rounded-2xl border flex items-center justify-between text-xs ${isLight ? "bg-slate-50 border-slate-200" : "bg-[#080B14]/70 border-slate-800"}`}>
                        <div>
                          <p className="font-semibold">{wt.title}</p>
                          <p className="text-[11px] text-slate-400">{wt.subject} · {wt.difficulty} · Confidence {wt.confidence}/5</p>
                        </div>
                        <div className="text-right">
                          <strong className="font-mono text-rose-400">{wt.retentionPct}%</strong>
                          <span className="block text-[10px] text-slate-400">{wt.riskCategory}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ─── TAB 2: INTELLIGENT LEARNING GAPS & PREREQUISITE ROADMAP ─── */}
          {activeTab === "gaps" && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                {[
                  { label: "Strong Topics", count: gapSummary.strong, cls: "text-emerald-400 border-emerald-500/30" },
                  { label: "Average Topics", count: gapSummary.average, cls: "text-amber-400 border-amber-500/30" },
                  { label: "Weak Topics", count: gapSummary.weak, cls: "text-orange-400 border-orange-500/30" },
                  { label: "Critical Gaps", count: gapSummary.critical, cls: "text-rose-400 border-rose-500/30" },
                ].map((item) => (
                  <div key={item.label} className={`${cardCls} ${item.cls}`}>
                    <span className="text-[11px] text-slate-400 block">{item.label}</span>
                    <strong className="font-display font-black text-3xl">{item.count}</strong>
                  </div>
                ))}
              </div>

              {gapsData?.roadmap && (
                <div className={`${cardCls} bg-gradient-to-r from-violet-500/10 to-cyan-500/10 border-violet-500/30`}>
                  <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
                    <h3 className="font-display font-bold text-sm flex items-center gap-2">
                      <Sparkles className="h-4 w-4 text-violet-400" /> Personalized Improvement Roadmap
                    </h3>
                    <span className="text-[10px] font-mono px-2.5 py-0.5 rounded-full bg-slate-900/60 text-cyan-400 border border-cyan-500/30">
                      {gapsData.isLiveGemini ? "Adaptive AI" : "Local Gap Analysis"}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed whitespace-pre-line text-slate-300">{gapsData.roadmap}</p>
                </div>
              )}

              {(gapsData?.topics || []).length === 0 ? (
                <div className={cardCls}>
                  <p className="text-xs text-slate-400 text-center py-6">
                    No tracked topics yet. Add topics in Study Tracker to run learning-gap detection.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {gapsData.topics.map((t) => (
                    <div key={t.study_topic_id} className={cardCls}>
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <div>
                          <span className="text-[10px] font-mono text-violet-400">{t.subject_name}</span>
                          <h4 className={`font-display font-bold text-base ${isLight ? "text-slate-900" : "text-white"}`}>{t.topic_title}</h4>
                        </div>
                        <span className={`text-[10px] font-mono uppercase px-2.5 py-0.5 rounded-full border font-bold ${TIER_STYLE[t.gap_tier] || TIER_STYLE.average}`}>
                          {t.gap_tier}
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-3 text-xs text-slate-400 mb-3">
                        <span>Est. Retention: <strong className="text-cyan-400">{t.retention_pct}%</strong></span>
                        <span>Quiz Avg: <strong>{t.quiz_avg_pct !== null ? `${t.quiz_avg_pct}%` : "N/A"}</strong></span>
                        <span>Trend: <strong>{t.score_trend >= 0 ? `+${t.score_trend}%` : `${t.score_trend}%`}</strong></span>
                        <span>Revisions: <strong>{t.revision_count}</strong></span>
                      </div>

                      {t.weak_concepts?.length > 0 && (
                        <div className="mb-2 flex flex-wrap gap-1.5">
                          {t.weak_concepts.map((wc) => (
                            <span key={wc} className="text-[10px] px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-400 border border-rose-500/20">
                              Weak: {wc}
                            </span>
                          ))}
                        </div>
                      )}

                      {t.prerequisite_gaps?.length > 0 && (
                        <p className="text-[11px] text-amber-400 mb-2 flex items-center gap-1">
                          <Layers className="h-3.5 w-3.5 shrink-0" /> {t.prerequisite_gaps[0]}
                        </p>
                      )}

                      <ul className="space-y-1 text-[11px] text-slate-400 list-disc pl-4 mb-3">
                        {(t.suggested_actions || []).map((act, idx) => (
                          <li key={idx}>{act}</li>
                        ))}
                      </ul>

                      <button
                        onClick={() => navigate(`/quizzes?purpose=diagnostic&topic=${encodeURIComponent(t.topic_title)}`)}
                        className="text-xs font-semibold text-violet-400 hover:text-violet-300 flex items-center gap-1 cursor-pointer"
                      >
                        Practice Diagnostic Quiz on Topic <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ─── TAB 3: A/B REVISION STRATEGY & DELAYED RECALL METRICS ─── */}
          {activeTab === "ab" && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className={cardCls}>
                <h3 className="font-display font-bold text-sm mb-3">A/B Revision Strategy Outcomes</h3>
                <div className="grid grid-cols-2 gap-3 text-xs mb-2">
                  {[
                    { k: "adaptive_spaced", label: "Adaptive Spaced (SM-2 + ML)" },
                    { k: "fixed_interval", label: "Fixed 3-Day Interval" },
                  ].map((arm) => {
                    const s = abData?.abTesting?.strategies?.[arm.k] || {};
                    return (
                      <div key={arm.k} className={`p-3 rounded-2xl border ${isLight ? "bg-slate-50 border-slate-200" : "bg-[#080B14] border-slate-800"}`}>
                        <p className="font-bold text-violet-400">{arm.label}</p>
                        <p className="mt-1">Topics: <strong>{s.topicCount ?? 0}</strong> · Measured: <strong>{s.measuredCount ?? 0}</strong></p>
                        <p className="text-slate-400">Avg Recall: <strong>{s.avgRecallPct !== null && s.avgRecallPct !== undefined ? `${s.avgRecallPct}%` : "N/A"}</strong></p>
                      </div>
                    );
                  })}
                </div>
                <p className="text-[11px] text-slate-400">
                  {abData?.abTesting?.statisticalLimitation || "Track topics and complete spaced revisions to accumulate A/B cohort observations."}
                </p>
              </div>

              <div className={cardCls}>
                <h3 className="font-display font-bold text-sm mb-3">Delayed-Recall Learning Effectiveness</h3>
                <div className="grid grid-cols-3 gap-2 text-center text-xs mb-2">
                  <div className={`p-2.5 rounded-xl border ${isLight ? "bg-slate-50 border-slate-200" : "bg-[#080B14] border-slate-800"}`}>
                    <span className="text-[10px] text-slate-400 block">Baseline</span>
                    <strong className="font-mono">{abData?.learningEffectiveness?.avgBaselineRecallPct ?? "N/A"}</strong>
                  </div>
                  <div className={`p-2.5 rounded-xl border ${isLight ? "bg-slate-50 border-slate-200" : "bg-[#080B14] border-slate-800"}`}>
                    <span className="text-[10px] text-slate-400 block">Latest</span>
                    <strong className="font-mono text-cyan-400">{abData?.learningEffectiveness?.avgLatestRecallPct ?? "N/A"}</strong>
                  </div>
                  <div className={`p-2.5 rounded-xl border ${isLight ? "bg-slate-50 border-slate-200" : "bg-[#080B14] border-slate-800"}`}>
                    <span className="text-[10px] text-slate-400 block">Delta</span>
                    <strong className="font-mono text-emerald-400">{abData?.learningEffectiveness?.avgImprovementPct ?? "N/A"}</strong>
                  </div>
                </div>
                <p className="text-[11px] text-amber-400">
                  {abData?.learningEffectiveness?.limitationNotice || "Recall scores improve as spaced revisions are recorded."}
                </p>
              </div>
            </div>
          )}
        </main>
      </div>
      <ProfileModal isOpen={profileModalOpen} onClose={() => setProfileModalOpen(false)} />
    </div>
  );
}
