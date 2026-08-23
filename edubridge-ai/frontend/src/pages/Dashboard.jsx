import { useEffect, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import Sidebar from "../components/Sidebar.jsx";
import TopBar from "../components/TopBar.jsx";
import ProgressRing from "../components/ProgressRing.jsx";
import BranchingRoadmap from "../components/BranchingRoadmap.jsx";
import IdeSandboxMini from "../components/IdeSandboxMini.jsx";
import LearningActivityChart from "../components/LearningActivityChart.jsx";
import ProfileModal from "../components/ProfileModal.jsx";
import { api } from "../api/client";
import { useAuth } from "../auth/AuthContext.jsx";
import { useTheme } from "../auth/ThemeContext.jsx";

// Helper to format user display name cleanly
function formatUserName(user) {
  if (!user) return "Developer";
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
  return "Developer";
}

const DEFAULT_SUMMARY = {
  progressPct: 78,
  problemsSolved: 42,
  skillMastery: [
    { subject: "Python Core", score: 78 },
    { subject: "Algorithms & Logic", score: 45 },
    { subject: "Web APIs & Requests", score: 60 },
  ],
};

export default function Dashboard() {
  const { user } = useAuth();
  const { theme } = useTheme();
  const isLight = theme === "light";

  const navigate = useNavigate();
  const location = useLocation();

  const [summary, setSummary] = useState(DEFAULT_SUMMARY);
  const [loading, setLoading] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);

  useEffect(() => {
    Promise.all([api.dashboard(), api.roadmap()])
      .then(([s]) => {
        if (s) setSummary(s);
      })
      .catch((err) => {
        console.warn("Dashboard summary fallback:", err);
      })
      .finally(() => setLoading(false));
  }, []);

  // Hash scrolling support
  useEffect(() => {
    if (location.hash) {
      const id = location.hash.replace("#", "");
      setTimeout(() => {
        const el = document.getElementById(id);
        if (el) {
          el.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      }, 100);
    }
  }, [location.hash, loading]);

  const formattedName = formatUserName(user);
  const firstName = formattedName.split(" ")[0];

  return (
    <div
      className={`min-h-screen flex font-sans transition-colors duration-300 ${
        isLight ? "bg-[#F8FAFC] text-slate-800 selection:bg-violet-500/20" : "bg-[#080B14] text-slate-100 selection:bg-violet-500/30"
      }`}
    >
      {/* Sidebar with Profile Modal trigger */}
      <Sidebar onOpenProfile={() => setProfileModalOpen(true)} />

      {/* Main Center & Right Container */}
      <div
        className={`flex-1 flex flex-col min-w-0 relative overflow-hidden transition-colors duration-300 ${
          isLight ? "bg-[#F8FAFC]" : "bg-[#080B14]"
        }`}
      >
        {/* TopBar with Search and User Avatar */}
        <TopBar title="Dashboard" onOpenProfile={() => setProfileModalOpen(true)} />

        <main className="flex-1 overflow-y-auto p-4 md:p-6 lg:p-7 space-y-7 scroll-smooth">
          {/* ══════════════════════════════════════════════════════════════════ */}
          {/* HERO BANNER: "AI intelligence for real-time skill mastery"        */}
          {/* ══════════════════════════════════════════════════════════════════ */}
          <div className="text-center max-w-3xl mx-auto py-2 animate-fadeIn">
            <h1
              className={`font-display font-black text-3xl sm:text-4xl lg:text-5xl tracking-tight leading-tight transition-colors ${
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
            <p className={`text-xs sm:text-sm mt-2 transition-colors ${isLight ? "text-slate-600" : "text-slate-400"}`}>
              Welcome back, <strong className={isLight ? "text-slate-900" : "text-slate-200"}>{firstName}</strong>! Your diagnostic copilot is actively adapting your Python roadmap.
            </p>
          </div>

          {/* ══════════════════════════════════════════════════════════════════ */}
          {/* MAIN FULL-WIDTH HIGH-FIDELITY LAYOUT                              */}
          {/* ══════════════════════════════════════════════════════════════════ */}
          <div className="max-w-6xl mx-auto flex flex-col gap-6 w-full">

            {/* TOP: INTERACTIVE BRANCHING ROADMAP */}
            <div id="roadmap" className="scroll-mt-20">
              <BranchingRoadmap />
            </div>

            {/* MIDDLE ROW: IDE SANDBOX + CONTINUE LEARNING CARD */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* IDE Sandbox Component */}
              <IdeSandboxMini onRun={() => {}} />

              {/* Continue Learning Card */}
              <div
                className={`rounded-3xl p-5 flex items-center justify-between gap-4 relative overflow-hidden transition-all duration-300 border ${
                  isLight
                    ? "bg-white/95 border-slate-200 shadow-[0_10px_35px_rgba(0,0,0,0.06)] hover:border-slate-300"
                    : "bg-[#0F1424] border-slate-800/90 shadow-2xl hover:border-slate-700/80"
                }`}
              >
                <div className="relative z-10 flex-1">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="text-[10px] font-mono uppercase tracking-widest text-violet-400 font-bold px-2 py-0.5 rounded-full bg-violet-500/10 border border-violet-500/20">
                      CONTINUE LEARNING
                    </span>
                    <span className="text-xs text-slate-400">→</span>
                  </div>
                  <h4 className={`font-display font-bold text-base ${isLight ? "text-slate-900" : "text-white"}`}>
                    Functions & Returns
                  </h4>
                  <div className="flex items-center gap-4 mt-3 text-xs text-slate-400">
                    <div>
                      <span className="text-[10px] text-slate-500 block">Progress</span>
                      <strong className={`font-mono text-sm ${isLight ? "text-slate-900" : "text-slate-200"}`}>
                        {summary?.progressPct || 78}%
                      </strong>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-500 block">Problems</span>
                      <strong className={`font-mono text-sm ${isLight ? "text-slate-900" : "text-slate-200"}`}>
                        {summary?.problemsSolved || 42}
                      </strong>
                    </div>
                  </div>
                  <button
                    onClick={() => navigate("/learn/python-functions")}
                    className="mt-4 px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-bold shadow-md hover:scale-105 active:scale-95 transition-all flex items-center gap-1.5"
                  >
                    <span>Resume Learning</span>
                    <span className="text-xs">→</span>
                  </button>
                </div>

                <div className="relative z-10 shrink-0 flex flex-col items-center">
                  <ProgressRing
                    value={summary?.progressPct || 78}
                    size={80}
                    stroke={8}
                    label="mastery"
                  />
                </div>
              </div>
            </div>

            {/* BOTTOM ROW: LEARNING ACTIVITY AREA CHART */}
            <div id="progress" className="scroll-mt-20">
              <LearningActivityChart skillMastery={summary?.skillMastery} />
            </div>

            {/* PRACTICE & PROJECTS SECTION */}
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
                  <h3
                    className={`font-display font-bold text-sm flex items-center gap-2 transition-colors ${
                      isLight ? "text-slate-900" : "text-slate-100"
                    }`}
                  >
                    <span>🎯</span> Interactive Practice Challenges
                  </h3>
                  <p className={`text-[11px] ${isLight ? "text-slate-500" : "text-slate-400"}`}>
                    Diagnostically tuned to address detected gaps
                  </p>
                </div>
                <button
                  onClick={() => navigate("/learn/python-functions")}
                  className={`px-3 py-1.5 rounded-xl border text-xs font-bold transition-all ${
                    isLight
                      ? "bg-violet-50 text-violet-700 border-violet-200 hover:bg-violet-100"
                      : "bg-violet-600/20 text-violet-300 border border-violet-500/30 hover:bg-violet-600/30"
                  }`}
                >
                  Solve Quiz →
                </button>
              </div>

              <div className="grid sm:grid-cols-3 gap-3">
                <div
                  className={`p-3.5 rounded-2xl border transition-colors ${
                    isLight
                      ? "bg-slate-50/90 border-slate-200 hover:border-slate-300 shadow-xs"
                      : "bg-[#0B0F1D] border-slate-800 hover:border-slate-700"
                  }`}
                >
                  <span className="text-[9px] uppercase font-bold text-cyan-600 px-2 py-0.5 rounded-full bg-cyan-100 border border-cyan-300 font-mono">
                    Level 1
                  </span>
                  <h4 className={`font-bold text-xs mt-2 ${isLight ? "text-slate-900" : "text-slate-200"}`}>
                    Function Returns
                  </h4>
                  <p className={`text-[11px] mt-0.5 ${isLight ? "text-slate-600" : "text-slate-400"}`}>
                    Return vs print signature practice
                  </p>
                  <button
                    onClick={() => navigate("/learn/python-functions")}
                    className="mt-3 text-xs font-semibold text-violet-600 hover:underline text-left block"
                  >
                    Solve Quiz →
                  </button>
                </div>
                <div
                  className={`p-3.5 rounded-2xl border transition-colors ${
                    isLight
                      ? "bg-slate-50/90 border-slate-200 hover:border-slate-300 shadow-xs"
                      : "bg-[#0B0F1D] border-slate-800 hover:border-slate-700"
                  }`}
                >
                  <span className="text-[9px] uppercase font-bold text-emerald-600 px-2 py-0.5 rounded-full bg-emerald-100 border border-emerald-300 font-mono">
                    Level 2
                  </span>
                  <h4 className={`font-bold text-xs mt-2 ${isLight ? "text-slate-900" : "text-slate-200"}`}>
                    List Comprehensions
                  </h4>
                  <p className={`text-[11px] mt-0.5 ${isLight ? "text-slate-600" : "text-slate-400"}`}>
                    Clean loops & filter conditions
                  </p>
                  <button
                    onClick={() => navigate("/learn/python-lists-loops")}
                    className="mt-3 text-xs font-semibold text-violet-600 hover:underline text-left block"
                  >
                    Solve 5 Problems →
                  </button>
                </div>

                <div
                  id="projects"
                  className={`p-3.5 rounded-2xl border transition-colors scroll-mt-20 ${
                    isLight
                      ? "bg-slate-50/90 border-slate-200 hover:border-slate-300 shadow-xs"
                      : "bg-[#0B0F1D] border-slate-800 hover:border-slate-700"
                  }`}
                >
                  <span className="text-[9px] uppercase font-bold text-rose-600 px-2 py-0.5 rounded-full bg-rose-100 border border-rose-300 font-mono">
                    Capstone
                  </span>
                  <h4 className={`font-bold text-xs mt-2 ${isLight ? "text-slate-900" : "text-slate-200"}`}>
                    Data Pipeline Project
                  </h4>
                  <p className={`text-[11px] mt-0.5 ${isLight ? "text-slate-600" : "text-slate-400"}`}>
                    Build full ETL script with OOP
                  </p>
                  <button
                    onClick={() => navigate("/learn/python-functions")}
                    className="mt-3 text-xs font-semibold text-violet-600 hover:underline text-left block"
                  >
                    Launch in IDE →
                  </button>
                </div>
              </div>
            </div>

          </div>
        </main>
      </div>

      {/* User Profile Modal */}
      <ProfileModal
        isOpen={profileModalOpen}
        onClose={() => setProfileModalOpen(false)}
      />
    </div>
  );
}
