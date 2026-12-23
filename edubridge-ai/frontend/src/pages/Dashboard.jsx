import { useEffect, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Brain,
  CheckCircle2,
  AlertTriangle,
  CalendarClock,
  Sparkles,
  Flame,
  Trophy,
  Clock,
  ArrowRight,
  BookOpen,
} from "lucide-react";
import Sidebar from "../components/Sidebar.jsx";
import TopBar from "../components/TopBar.jsx";
import ProgressRing from "../components/ProgressRing.jsx";
import BranchingRoadmap from "../components/BranchingRoadmap.jsx";
import IdeSandboxMini from "../components/IdeSandboxMini.jsx";
import LearningActivityChart from "../components/LearningActivityChart.jsx";
import ProfileModal from "../components/ProfileModal.jsx";
import { DashboardSkeleton } from "../components/SkeletonLoader.jsx";
import { api } from "../api/client";
import { useAuth } from "../auth/AuthContext.jsx";
import { useTheme } from "../auth/ThemeContext.jsx";

function formatUserName(user) {
  if (!user) return "Learner";
  if (user.name && !user.name.includes("@")) {
    return user.name
      .split(" ")
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
      .join(" ");
  }
  if (user.email) {
    const raw = user.email.split("@")[0].replace(/[._-]/g, " ");
    return raw
      .split(" ")
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(" ");
  }
  return "Learner";
}

export default function Dashboard() {
  const { user } = useAuth();
  const { theme } = useTheme();
  const isLight = theme === "light";

  const navigate = useNavigate();
  const location = useLocation();

  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [profileModalOpen, setProfileModalOpen] = useState(false);

  useEffect(() => {
    setLoading(true);
    Promise.all([api.dashboard(), api.roadmap().catch(() => null)])
      .then(([s]) => {
        if (s) setSummary(s);
      })
      .catch((err) => {
        console.warn("Dashboard load error:", err);
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (location.hash) {
      const id = location.hash.replace("#", "");
      setTimeout(() => {
        const el = document.getElementById(id);
        if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 120);
    }
  }, [location.hash, loading]);

  const formattedName = formatUserName(summary?.user || user);
  const firstName = formattedName.split(" ")[0];

  const kpiCards = [
    {
      label: "Overall Progress",
      value: `${summary?.overallProgress ?? 0}%`,
      sub: `${summary?.stats?.topics ?? 0} of ${summary?.stats?.totalTopics ?? 8} roadmap nodes`,
      icon: BookOpen,
      color: "text-violet-400",
      bg: "bg-violet-500/10 border-violet-500/20",
      onClick: () => navigate("/tracker"),
    },
    {
      label: "Retention Score",
      value: `${summary?.retentionScore ?? 0}%`,
      sub: "ML + Ebbinghaus estimate",
      icon: Brain,
      color: "text-cyan-400",
      bg: "bg-cyan-500/10 border-cyan-500/20",
      onClick: () => navigate("/retention"),
    },
    {
      label: "Topics Mastered",
      value: `${summary?.topicsMastered ?? 0}`,
      sub: `${summary?.totalTopicsLearned ?? 0} total tracked`,
      icon: CheckCircle2,
      color: "text-emerald-400",
      bg: "bg-emerald-500/10 border-emerald-500/20",
      onClick: () => navigate("/tracker"),
    },
    {
      label: "Topics At Risk",
      value: `${summary?.topicsAtRisk ?? 0}`,
      sub: "Flagged for decay or gaps",
      icon: AlertTriangle,
      color: "text-rose-400",
      bg: "bg-rose-500/10 border-rose-500/20",
      onClick: () => navigate("/retention"),
    },
    {
      label: "Pending Revisions",
      value: `${summary?.pendingRevisions ?? 0}`,
      sub: "Spaced-repetition queue",
      icon: CalendarClock,
      color: "text-amber-400",
      bg: "bg-amber-500/10 border-amber-500/20",
      onClick: () => navigate("/planner"),
    },
    {
      label: "Quiz Performance",
      value: `${summary?.quizPerformancePct ?? 0}%`,
      sub: `${summary?.quizAttemptsCount ?? 0} quizzes completed`,
      icon: Trophy,
      color: "text-indigo-400",
      bg: "bg-indigo-500/10 border-indigo-500/20",
      onClick: () => navigate("/quizzes"),
    },
    {
      label: "Learning Streak",
      value: `${summary?.stats?.streak ?? user?.streak ?? 0}d`,
      sub: `${summary?.user?.xp ?? user?.xp ?? 0} total XP`,
      icon: Flame,
      color: "text-orange-400",
      bg: "bg-orange-500/10 border-orange-500/20",
      onClick: () => navigate("/analytics"),
    },
    {
      label: "Study Time (30d)",
      value: `${summary?.monthlyStudyMinutes ?? 0}m`,
      sub: `${summary?.weeklyStudyMinutes ?? 0}m in last 7 days`,
      icon: Clock,
      color: "text-teal-400",
      bg: "bg-teal-500/10 border-teal-500/20",
      onClick: () => navigate("/analytics"),
    },
  ];

  return (
    <div
      className={`min-h-screen flex font-sans transition-colors duration-300 ${
        isLight ? "bg-[#F8FAFC] text-slate-800 selection:bg-violet-500/20" : "bg-[#080B14] text-slate-100 selection:bg-violet-500/30"
      }`}
    >
      <Sidebar onOpenProfile={() => setProfileModalOpen(true)} />

      <div className="flex-1 flex flex-col min-w-0 relative overflow-hidden">
        <TopBar title="Intelligent Dashboard" onOpenProfile={() => setProfileModalOpen(true)} />

        <main className="flex-1 overflow-y-auto p-4 md:p-6 lg:p-7 space-y-6 scroll-smooth">
          {/* HERO BANNER */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            className="text-center max-w-3xl mx-auto py-1"
          >
            <h1
              className={`font-display font-black text-3xl sm:text-4xl lg:text-5xl tracking-tight leading-tight ${
                isLight ? "text-slate-900" : "text-white"
              }`}
            >
              AI intelligence for <br className="hidden sm:block" />
              <span
                className={`bg-clip-text text-transparent ${
                  isLight
                    ? "bg-gradient-to-r from-violet-600 via-indigo-600 to-cyan-600"
                    : "bg-gradient-to-r from-violet-400 via-indigo-300 to-cyan-400"
                }`}
              >
                real-time skill mastery
              </span>
            </h1>
            <p className={`text-xs sm:text-sm mt-2 ${isLight ? "text-slate-600" : "text-slate-400"}`}>
              Welcome back, <strong className={isLight ? "text-slate-900" : "text-slate-200"}>{firstName}</strong>! Your ML retention engine, spaced planner, and adaptive tutor are synced to your real progress.
            </p>
          </motion.div>

          {loading ? (
            <DashboardSkeleton />
          ) : (
            <div className="max-w-6xl mx-auto flex flex-col gap-6 w-full">
              {/* REAL-TIME KPI GRID */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                {kpiCards.map((card, idx) => (
                  <motion.button
                    key={card.label}
                    type="button"
                    onClick={card.onClick}
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.25, delay: idx * 0.03 }}
                    className={`text-left rounded-2xl p-4 border transition-all hover:-translate-y-0.5 ${
                      isLight
                        ? "bg-white border-slate-200 shadow-xs hover:border-violet-300"
                        : "bg-[#0F1526]/90 border-slate-800 hover:border-violet-500/40"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[11px] font-medium text-slate-400">{card.label}</span>
                      <div className={`p-1.5 rounded-lg border ${card.bg}`}>
                        <card.icon className={`h-3.5 w-3.5 ${card.color}`} />
                      </div>
                    </div>
                    <div className={`font-display font-bold text-2xl ${isLight ? "text-slate-900" : "text-white"}`}>
                      {card.value}
                    </div>
                    <p className="text-[11px] text-slate-400 mt-1 truncate">{card.sub}</p>
                  </motion.button>
                ))}
              </div>

              {/* AI-GENERATED PERSONALIZED RECOMMENDATIONS */}
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3 }}
                className={`rounded-3xl p-5 border ${
                  isLight
                    ? "bg-gradient-to-br from-violet-50/80 to-cyan-50/60 border-violet-200"
                    : "bg-gradient-to-br from-[#121829] to-[#0E1322] border-violet-500/25"
                }`}
              >
                <div className="flex items-center justify-between mb-3">
                  <h2 className={`font-display font-bold text-sm flex items-center gap-2 ${isLight ? "text-slate-900" : "text-white"}`}>
                    <Sparkles className="h-4 w-4 text-violet-400" />
                    AI-Recommended Next Actions
                  </h2>
                  <button
                    onClick={() => navigate("/planner")}
                    className="text-xs font-semibold text-violet-400 hover:text-violet-300 flex items-center gap-1"
                  >
                    Open Full Planner <ArrowRight className="h-3 w-3" />
                  </button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {(summary?.recommendations || []).map((rec) => (
                    <div
                      key={rec.id}
                      className={`rounded-2xl p-3.5 border flex flex-col justify-between ${
                        isLight ? "bg-white border-slate-200" : "bg-[#080B14]/70 border-slate-800"
                      }`}
                    >
                      <div>
                        <span
                          className={`inline-block text-[9px] font-mono uppercase px-2 py-0.5 rounded-full border mb-2 ${
                            rec.priority === "high"
                              ? "bg-rose-500/10 text-rose-400 border-rose-500/30"
                              : rec.priority === "medium"
                              ? "bg-amber-500/10 text-amber-400 border-amber-500/30"
                              : "bg-emerald-500/10 text-emerald-400 border-emerald-500/30"
                          }`}
                        >
                          {rec.priority} priority
                        </span>
                        <h3 className={`font-semibold text-xs ${isLight ? "text-slate-900" : "text-slate-100"}`}>
                          {rec.title}
                        </h3>
                        <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">{rec.reason}</p>
                      </div>
                      <button
                        onClick={() => navigate(rec.actionUrl)}
                        className="mt-3 text-xs font-semibold text-violet-400 hover:text-violet-300 flex items-center gap-1"
                      >
                        {rec.actionLabel} <ArrowRight className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </motion.div>

              {/* EXISTING INTERACTIVE BRANCHING ROADMAP (PRESERVED) */}
              <div id="roadmap" className="scroll-mt-20">
                <BranchingRoadmap />
              </div>

              {/* MIDDLE ROW: IDE SANDBOX + CONTINUE LEARNING */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <IdeSandboxMini onRun={() => {}} />

                <div
                  className={`rounded-3xl p-5 flex items-center justify-between gap-4 relative overflow-hidden transition-all duration-300 border ${
                    isLight
                      ? "bg-white/95 border-slate-200 shadow-[0_10px_35px_rgba(0,0,0,0.06)]"
                      : "bg-[#0F1424] border-slate-800/90 shadow-2xl"
                  }`}
                >
                  <div className="relative z-10 flex-1">
                    <div className="flex items-center gap-2 mb-2">
                      <span className="text-[10px] font-mono uppercase tracking-widest text-violet-400 font-bold px-2 py-0.5 rounded-full bg-violet-500/10 border border-violet-500/20">
                        {summary?.continueLearning ? "CONTINUE LEARNING" : "GET STARTED"}
                      </span>
                      {summary?.continueLearning?.subject && (
                        <span className="text-[10px] font-mono text-cyan-400">{summary.continueLearning.subject}</span>
                      )}
                    </div>
                    {summary?.continueLearning ? (
                      <>
                        <h4 className={`font-display font-bold text-base ${isLight ? "text-slate-900" : "text-white"}`}>
                          {summary.continueLearning.title}
                        </h4>
                        <div className="flex items-center gap-4 mt-3 text-xs text-slate-400">
                          <div>
                            <span className="text-[10px] text-slate-500 block">Retention / Mastery</span>
                            <strong className={`font-mono text-sm ${isLight ? "text-slate-900" : "text-slate-200"}`}>
                              {summary.continueLearning.progress ?? 0}%
                            </strong>
                          </div>
                          <div>
                            <span className="text-[10px] text-slate-500 block">Studied Time</span>
                            <strong className={`font-mono text-sm ${isLight ? "text-slate-900" : "text-slate-200"}`}>
                              {summary.continueLearning.totalMinutes ?? 0}m
                            </strong>
                          </div>
                        </div>
                        <button
                          onClick={() => navigate(summary.continueLearning.actionUrl || "/tracker")}
                          className="mt-4 px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-bold shadow-md hover:scale-105 active:scale-95 transition-all flex items-center gap-1.5"
                        >
                          <span>Resume Topic</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      </>
                    ) : (
                      <>
                        <h4 className={`font-display font-bold text-base ${isLight ? "text-slate-900" : "text-white"}`}>
                          No topics tracked yet
                        </h4>
                        <p className="text-xs text-slate-400 mt-1">
                          Add your first subject and study topic in Study Tracker to unlock ML retention & revision scheduling.
                        </p>
                        <button
                          onClick={() => navigate("/tracker")}
                          className="mt-4 px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-bold shadow-md hover:scale-105 active:scale-95 transition-all flex items-center gap-1.5"
                        >
                          <span>Open Study Tracker</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                  </div>

                  <div className="relative z-10 shrink-0 flex flex-col items-center">
                    <ProgressRing
                      value={summary?.continueLearning?.progress ?? 0}
                      size={80}
                      stroke={8}
                      label={summary?.continueLearning ? "retention" : "tracked"}
                    />
                  </div>
                </div>
              </div>

              {/* WEEKLY STUDY STATS & SKILL MASTERY */}
              <div id="progress" className="scroll-mt-20">
                <LearningActivityChart
                  skillMastery={summary?.skillMastery}
                  weeklyStudyStats={summary?.weeklyStudyStats}
                />
              </div>

              {/* INTERACTIVE PRACTICE CHALLENGES (PRESERVED) */}
              <div
                id="practice"
                className={`rounded-3xl p-5 shadow-2xl scroll-mt-20 transition-all duration-300 border ${
                  isLight
                    ? "bg-white/95 border-slate-200 shadow-[0_10px_35px_rgba(0,0,0,0.06)]"
                    : "bg-[#121829]/95 border-slate-800 shadow-2xl"
                }`}
              >
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className={`font-display font-bold text-sm flex items-center gap-2 ${isLight ? "text-slate-900" : "text-slate-100"}`}>
                      <span>🎯</span> Interactive Practice & AI Quizzes
                    </h3>
                    <p className={`text-[11px] ${isLight ? "text-slate-500" : "text-slate-400"}`}>
                      Diagnostically tuned to close learning gaps & strengthen memory retention
                    </p>
                  </div>
                  <button
                    onClick={() => navigate("/quizzes")}
                    className={`px-3 py-1.5 rounded-xl border text-xs font-bold transition-all ${
                      isLight
                        ? "bg-violet-50 text-violet-700 border-violet-200 hover:bg-violet-100"
                        : "bg-violet-600/20 text-violet-300 border border-violet-500/30 hover:bg-violet-600/30"
                    }`}
                  >
                    Open AI Quiz Studio →
                  </button>
                </div>

                <div className="grid sm:grid-cols-3 gap-3">
                  <div className={`p-3.5 rounded-2xl border ${isLight ? "bg-slate-50 border-slate-200" : "bg-[#0B0F1D] border-slate-800"}`}>
                    <span className="text-[9px] uppercase font-bold text-cyan-500 px-2 py-0.5 rounded-full bg-cyan-500/10 border border-cyan-500/30 font-mono">
                      Diagnostic
                    </span>
                    <h4 className={`font-bold text-xs mt-2 ${isLight ? "text-slate-900" : "text-slate-200"}`}>
                      Function Returns
                    </h4>
                    <p className={`text-[11px] mt-0.5 ${isLight ? "text-slate-600" : "text-slate-400"}`}>
                      Return vs print remediation practice
                    </p>
                    <button onClick={() => navigate("/learn/python-functions")} className="mt-3 text-xs font-semibold text-violet-500 hover:underline">
                      Solve Quiz →
                    </button>
                  </div>

                  <div className={`p-3.5 rounded-2xl border ${isLight ? "bg-slate-50 border-slate-200" : "bg-[#0B0F1D] border-slate-800"}`}>
                    <span className="text-[9px] uppercase font-bold text-emerald-500 px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 font-mono">
                      Code Lab
                    </span>
                    <h4 className={`font-bold text-xs mt-2 ${isLight ? "text-slate-900" : "text-slate-200"}`}>
                      List Comprehensions
                    </h4>
                    <p className={`text-[11px] mt-0.5 ${isLight ? "text-slate-600" : "text-slate-400"}`}>
                      Live Python & JS test-case runner
                    </p>
                    <button onClick={() => navigate("/codelab")} className="mt-3 text-xs font-semibold text-violet-500 hover:underline">
                      Open Code Lab →
                    </button>
                  </div>

                  <div id="projects" className={`p-3.5 rounded-2xl border ${isLight ? "bg-slate-50 border-slate-200" : "bg-[#0B0F1D] border-slate-800"}`}>
                    <span className="text-[9px] uppercase font-bold text-violet-500 px-2 py-0.5 rounded-full bg-violet-500/10 border border-violet-500/30 font-mono">
                      RAG + PDF
                    </span>
                    <h4 className={`font-bold text-xs mt-2 ${isLight ? "text-slate-900" : "text-slate-200"}`}>
                      Study From Uploaded PDFs
                    </h4>
                    <p className={`text-[11px] mt-0.5 ${isLight ? "text-slate-600" : "text-slate-400"}`}>
                      Summaries, flashcards & grounded Q&A
                    </p>
                    <button onClick={() => navigate("/pdf-lab")} className="mt-3 text-xs font-semibold text-violet-500 hover:underline">
                      Open PDF Lab →
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      <ProfileModal isOpen={profileModalOpen} onClose={() => setProfileModalOpen(false)} />
    </div>
  );
}
