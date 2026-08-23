import { useState } from "react";
import { useNavigate } from "react-router-dom";
import Sidebar from "../components/Sidebar.jsx";
import TopBar from "../components/TopBar.jsx";
import ProfileModal from "../components/ProfileModal.jsx";

const PROJECTS = [
  {
    id: "proj-data-analyzer",
    title: "Real-Time Telemetry Data Analyzer & Exporter",
    difficulty: "Intermediate",
    technologies: ["Python", "JSON", "OOP", "CSV"],
    status: "In Progress",
    progress: 65,
    milestones: [
      { name: "1. Ingest telemetry log files & handle missing fields", done: true },
      { name: "2. Implement outlier detection algorithm", done: true },
      { name: "3. Format summary statistics & return JSON payload", done: false },
      { name: "4. Add CLI arguments & unit test suite", done: false },
    ],
    topicId: "python-functions",
    description: "Architect a robust command-line utility in Python that parses raw IoT sensor streams, performs outlier filtering, and exports structured reports.",
  },
  {
    id: "proj-ai-cli-assistant",
    title: "Grounded CLI Diagnostic Copilot",
    difficulty: "Advanced",
    technologies: ["Python", "APIs", "RAG", "CLI"],
    status: "Ready to Start",
    progress: 0,
    milestones: [
      { name: "1. Setup argument parser & environment secrets", done: false },
      { name: "2. Integrate grounded knowledge base retriever", done: false },
      { name: "3. Format multilingual responses with colorized terminal output", done: false },
    ],
    topicId: "python-functions",
    description: "Develop an offline-first terminal assistant that inspects local syntax error traces and generates step-by-step diagnostic guidance.",
  },
  {
    id: "proj-web-expense-tracker",
    title: "Full-Stack Financial Expense Tracker",
    difficulty: "Intermediate",
    technologies: ["React", "Express", "SQLite", "TailwindCSS"],
    status: "Locked",
    progress: 0,
    milestones: [
      { name: "1. Build CRUD endpoints & auth middleware", done: false },
      { name: "2. Create dynamic charts & category breakdown", done: false },
    ],
    topicId: "python-functions",
    description: "Build an interactive web application allowing users to track recurring budgets, categorize expenses, and generate downloadable analytics.",
  },
];

export default function Projects() {
  const navigate = useNavigate();
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [activeProject, setActiveProject] = useState(PROJECTS[0]);
  const [githubUrl, setGithubUrl] = useState("");
  const [submitted, setSubmitted] = useState(false);

  function handleSubmit(e) {
    e.preventDefault();
    if (!githubUrl.trim()) return;
    setSubmitted(true);
    setTimeout(() => {
      setSubmitted(false);
      setGithubUrl("");
    }, 2500);
  }

  return (
    <div className="min-h-screen flex bg-[#080B14] text-slate-100 selection:bg-violet-500/30 font-sans">
      <Sidebar onOpenProfile={() => setProfileModalOpen(true)} />

      <div className="flex-1 flex flex-col min-w-0 bg-[#080B14] relative overflow-hidden">
        <TopBar title="Capstone Projects" onOpenProfile={() => setProfileModalOpen(true)} />

        <main className="flex-1 overflow-y-auto p-4 md:p-6 lg:p-7 space-y-6 scroll-smooth">
          {/* Top Banner */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-slate-800 animate-fadeIn">
            <div>
              <h1 className="font-display font-bold text-2xl text-white">Real-World Capstone Projects</h1>
              <p className="text-xs text-slate-400 mt-1">
                Apply your demonstrated knowledge to production-grade portfolio projects.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
            {/* Left 2 Cols: Projects list */}
            <div className="lg:col-span-2 space-y-4">
              {PROJECTS.map((proj) => {
                const isSelected = activeProject.id === proj.id;
                return (
                  <div
                    key={proj.id}
                    onClick={() => setActiveProject(proj)}
                    className={`rounded-3xl p-5 border transition-all cursor-pointer ${
                      isSelected
                        ? "bg-[#121829] border-violet-500/60 shadow-glowViolet"
                        : "bg-[#0F1424] border-slate-800 hover:border-slate-700"
                    }`}
                  >
                    <div className="flex items-start justify-between mb-2">
                      <div>
                        <span className="text-[10px] font-mono font-bold uppercase text-cyan-400 bg-cyan-950/60 border border-cyan-800/40 px-2 py-0.5 rounded-full">
                          {proj.difficulty}
                        </span>
                        <h3 className="font-display font-bold text-base text-white mt-1.5">
                          {proj.title}
                        </h3>
                      </div>
                      <span className="text-xs font-mono font-bold text-violet-400 bg-violet-950/60 border border-violet-800/40 px-2.5 py-1 rounded-full">
                        {proj.status}
                      </span>
                    </div>

                    <p className="text-xs text-slate-300 leading-relaxed mb-3">
                      {proj.description}
                    </p>

                    <div className="flex flex-wrap gap-1.5 mb-3">
                      {proj.technologies.map((t) => (
                        <span key={t} className="text-[10px] font-mono text-slate-400 bg-[#080B14] px-2 py-0.5 rounded-md border border-slate-800">
                          {t}
                        </span>
                      ))}
                    </div>

                    {/* Progress Bar */}
                    <div className="space-y-1 pt-2 border-t border-slate-800/80">
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-400 text-[11px]">Milestones Progress</span>
                        <span className="font-mono font-bold text-cyan-400">{proj.progress}%</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-900 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-violet-500"
                          style={{ width: `${proj.progress}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Right Column: Active Project Milestones & Submission */}
            <div className="rounded-3xl bg-[#121829]/95 border border-slate-800 p-5 shadow-2xl space-y-4 sticky top-4">
              <div>
                <span className="text-[10px] font-mono text-slate-400 uppercase font-bold">
                  PROJECT ROADMAP
                </span>
                <h3 className="font-display font-bold text-base text-white mt-0.5">
                  {activeProject.title}
                </h3>
              </div>

              {/* Milestones list */}
              <div className="space-y-2 pt-2 border-t border-slate-800">
                <p className="text-xs font-semibold text-slate-300">Milestone Checkpoints:</p>
                {activeProject.milestones.map((m, i) => (
                  <div
                    key={i}
                    className={`p-2.5 rounded-xl border text-xs flex items-center gap-2.5 ${
                      m.done
                        ? "bg-emerald-950/30 border-emerald-800/40 text-emerald-300"
                        : "bg-slate-900 border-slate-800 text-slate-400"
                    }`}
                  >
                    <span className="font-bold">{m.done ? "✓" : "○"}</span>
                    <span>{m.name}</span>
                  </div>
                ))}
              </div>

              {/* Action Buttons */}
              <button
                onClick={() => navigate(`/learn/${activeProject.topicId}`)}
                className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white text-xs font-bold shadow-md transition-all text-center block"
              >
                Launch in Code Workspace →
              </button>

              {/* GitHub Submission Form */}
              <form onSubmit={handleSubmit} className="space-y-2 pt-3 border-t border-slate-800">
                <label className="block text-[11px] font-bold text-slate-400 uppercase">
                  Submit GitHub Repo / Live Demo:
                </label>
                <input
                  type="url"
                  required
                  value={githubUrl}
                  onChange={(e) => setGithubUrl(e.target.value)}
                  placeholder="https://github.com/username/project"
                  className="w-full bg-[#080B14] border border-slate-700/80 rounded-xl px-3 py-2 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-violet-500"
                />
                <button
                  type="submit"
                  className="w-full py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition-colors"
                >
                  {submitted ? "✓ Submitted for AI Code Review!" : "Submit for Evaluation"}
                </button>
              </form>
            </div>
          </div>
        </main>
      </div>

      <ProfileModal isOpen={profileModalOpen} onClose={() => setProfileModalOpen(false)} />
    </div>
  );
}
