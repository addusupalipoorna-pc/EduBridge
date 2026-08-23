import { useState } from "react";
import { useNavigate } from "react-router-dom";
import Sidebar from "../components/Sidebar.jsx";
import TopBar from "../components/TopBar.jsx";
import ProfileModal from "../components/ProfileModal.jsx";
import CodeLab from "../components/CodeLab.jsx";
import { useTheme } from "../auth/ThemeContext.jsx";
import { CODING_QUESTIONS } from "../data/codingQuestions.js";

export default function Practice() {
  const navigate = useNavigate();
  const { theme } = useTheme();
  const isLight = theme === "light";

  const [activeView, setActiveView] = useState("codelab"); // "codelab" | "list"
  const [selectedQuestionId, setSelectedQuestionId] = useState(CODING_QUESTIONS?.[0]?.id || "py_two_sum");
  const [filterDifficulty, setFilterDifficulty] = useState("all");
  const [search, setSearch] = useState("");
  const [profileModalOpen, setProfileModalOpen] = useState(false);

  const filtered = (CODING_QUESTIONS || []).filter((p) => {
    const matchesDiff =
      filterDifficulty === "all" || (p.difficulty || "").toLowerCase() === filterDifficulty.toLowerCase();
    const matchesSearch =
      (p.title || "").toLowerCase().includes(search.toLowerCase()) ||
      (p.tags || []).some((t) => t.toLowerCase().includes(search.toLowerCase()));
    return matchesDiff && matchesSearch;
  });

  return (
    <div
      className={`min-h-screen flex font-sans transition-colors duration-300 ${
        isLight ? "bg-[#F8FAFC] text-slate-800" : "bg-[#080B14] text-slate-100"
      }`}
    >
      <Sidebar onOpenProfile={() => setProfileModalOpen(true)} />

      <div className="flex-1 flex flex-col min-w-0">
        <TopBar title="Practice & Code Lab" onOpenProfile={() => setProfileModalOpen(true)} />

        <main className="flex-1 overflow-y-auto p-4 md:p-6 lg:p-7 space-y-6 scroll-smooth">
          {/* Top Banner & View Switcher */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-slate-200/50 dark:border-slate-800 animate-fadeIn">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xl">💻</span>
                <h1 className={`font-display font-bold text-2xl ${isLight ? "text-slate-900" : "text-white"}`}>
                  Adaptive Practice & Code Lab
                </h1>
              </div>
              <p className={`text-xs mt-1 ${isLight ? "text-slate-600" : "text-slate-400"}`}>
                Real-time compiler, hints & clues, and automated test-case evaluation.
              </p>
            </div>

            {/* View Mode Switcher */}
            <div
              className={`flex items-center p-1 rounded-2xl border ${
                isLight ? "bg-slate-100 border-slate-200" : "bg-slate-900 border-slate-800"
              }`}
            >
              <button
                onClick={() => setActiveView("codelab")}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  activeView === "codelab"
                    ? "bg-violet-600 text-white shadow-md"
                    : isLight
                    ? "text-slate-600 hover:text-slate-900"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                ⚡ Interactive Code Lab
              </button>
              <button
                onClick={() => setActiveView("list")}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  activeView === "list"
                    ? "bg-violet-600 text-white shadow-md"
                    : isLight
                    ? "text-slate-600 hover:text-slate-900"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                📋 Problem Bank ({CODING_QUESTIONS.length})
              </button>
            </div>
          </div>

          {/* ─── VIEW 1: INTERACTIVE CODE LAB ─── */}
          {activeView === "codelab" && (
            <div className="animate-fadeIn">
              <CodeLab initialQuestionId={selectedQuestionId} />
            </div>
          )}

          {/* ─── VIEW 2: PROBLEM BANK LIST ─── */}
          {activeView === "list" && (
            <div className="space-y-4 animate-fadeIn">
              {/* Filter controls */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search problem title or tags (#Functions, #Hash Map)…"
                  className={`border rounded-xl px-3.5 py-2 text-xs max-w-sm w-full focus:outline-none focus:ring-1 focus:ring-violet-500 ${
                    isLight
                      ? "bg-white border-slate-300 text-slate-900 placeholder:text-slate-400"
                      : "bg-[#080B14] border-slate-700 text-slate-200 placeholder:text-slate-500"
                  }`}
                />

                <div className="flex gap-1.5">
                  {["all", "Easy", "Medium", "Hard"].map((d) => (
                    <button
                      key={d}
                      onClick={() => setFilterDifficulty(d)}
                      className={`px-3 py-1 rounded-xl text-xs font-semibold capitalize transition-all cursor-pointer ${
                        filterDifficulty === d
                          ? "bg-violet-600 text-white shadow-md"
                          : isLight
                          ? "bg-white text-slate-600 border border-slate-200 hover:bg-slate-100"
                          : "bg-[#121829] text-slate-400 hover:text-slate-200 border border-slate-800"
                      }`}
                    >
                      {d}
                    </button>
                  ))}
                </div>
              </div>

              {/* Problem List Table */}
              <div
                className={`rounded-3xl border overflow-hidden shadow-2xl transition-colors ${
                  isLight
                    ? "bg-white border-slate-200 shadow-[0_4px_20px_rgba(0,0,0,0.04)]"
                    : "bg-[#121829]/95 border-slate-800 shadow-2xl"
                }`}
              >
                <div className="divide-y divide-slate-200/50 dark:divide-slate-800/70">
                  {filtered.map((prob) => {
                    const isEasy = prob.difficulty === "Easy";
                    const isMedium = prob.difficulty === "Medium";

                    return (
                      <div
                        key={prob.id}
                        className="p-4 sm:p-5 hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4 group"
                      >
                        <div className="space-y-1.5 flex-1">
                          <div className="flex items-center gap-2.5 flex-wrap">
                            <span
                              className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full border uppercase ${
                                isEasy
                                  ? "bg-emerald-500/10 text-emerald-500 border-emerald-500/20"
                                  : isMedium
                                  ? "bg-amber-500/10 text-amber-500 border-amber-500/20"
                                  : "bg-rose-500/10 text-rose-500 border-rose-500/20"
                              }`}
                            >
                              {prob.difficulty}
                            </span>
                            <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full border ${
                              isLight ? "bg-slate-100 border-slate-200 text-slate-700" : "bg-slate-900 border-slate-800 text-slate-300"
                            }`}>
                              {prob.category}
                            </span>
                            <h3 className={`font-display font-semibold text-sm group-hover:text-violet-600 dark:group-hover:text-violet-300 transition-colors ${
                              isLight ? "text-slate-900" : "text-slate-200"
                            }`}>
                              {prob.title}
                            </h3>
                          </div>
                          <p className={`text-xs max-w-2xl leading-relaxed ${isLight ? "text-slate-600" : "text-slate-400"}`}>
                            {prob.description.split("\n")[0]}
                          </p>
                          <div className="flex gap-1.5 pt-1">
                            {prob.tags.map((t) => (
                              <span
                                key={t}
                                className={`text-[9px] font-mono px-1.5 py-0.5 rounded border ${
                                  isLight
                                    ? "text-slate-600 bg-slate-100 border-slate-200"
                                    : "text-slate-400 bg-slate-900 border-slate-800"
                                }`}
                              >
                                #{t}
                              </span>
                            ))}
                          </div>
                        </div>

                        <button
                          onClick={() => {
                            setSelectedQuestionId(prob.id);
                            setActiveView("codelab");
                          }}
                          className="px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-bold shadow-md hover:scale-105 active:scale-95 transition-all shrink-0 cursor-pointer"
                        >
                          Launch in Code Lab →
                        </button>
                      </div>
                    );
                  })}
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
