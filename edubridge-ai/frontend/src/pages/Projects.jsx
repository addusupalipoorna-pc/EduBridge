import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import Sidebar from "../components/Sidebar.jsx";
import TopBar from "../components/TopBar.jsx";
import ProfileModal from "../components/ProfileModal.jsx";
import { useToast } from "../components/ToastContext.jsx";
import { api } from "../api/client";

export default function Projects() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [projects, setProjects] = useState([]);
  const [activeId, setActiveId] = useState("");
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");
  const [githubUrl, setGithubUrl] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [toggling, setToggling] = useState(false);

  async function loadProjects() {
    setLoading(true);
    setErrorMsg("");
    try {
      const res = await api.projects();
      const list = res.projects || [];
      setProjects(list);
      if (list.length) {
        const chosen = list.find((p) => p.id === activeId) || list[0];
        setActiveId(chosen.id);
        setGithubUrl(chosen.githubUrl || "");
      }
    } catch (err) {
      setErrorMsg(err.message || "Failed to load project workspace.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadProjects();
  }, []);

  const activeProject = projects.find((p) => p.id === activeId) || projects[0] || null;

  async function handleToggleMilestone(milestoneId) {
    if (!activeProject || toggling) return;
    setToggling(true);
    try {
      await api.toggleProjectMilestone(activeProject.id, milestoneId);
      await loadProjects();
    } catch (err) {
      toast({ title: "Could not update milestone", description: err.message, type: "error" });
    } finally {
      setToggling(false);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!activeProject || !githubUrl.trim() || submitting) return;
    setSubmitting(true);
    try {
      const res = await api.submitProject(activeProject.id, githubUrl.trim());
      toast({
        title: "Project Submitted",
        description: `Saved repository submission (+${res.xpEarned} XP).`,
        type: "success",
      });
      await loadProjects();
    } catch (err) {
      toast({ title: "Submission Failed", description: err.message, type: "error" });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen flex bg-[#080B14] text-slate-100 selection:bg-violet-500/30 font-sans">
      <Sidebar onOpenProfile={() => setProfileModalOpen(true)} />

      <div className="flex-1 flex flex-col min-w-0 bg-[#080B14] relative overflow-hidden">
        <TopBar title="Capstone Projects" onOpenProfile={() => setProfileModalOpen(true)} />

        <main className="flex-1 overflow-y-auto p-4 md:p-6 lg:p-7 space-y-6 scroll-smooth">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-slate-800 animate-fadeIn">
            <div>
              <h1 className="font-display font-bold text-2xl text-white">Real-World Capstone Projects</h1>
              <p className="text-xs text-slate-400 mt-1">
                Track genuine project milestones and persist your repository submissions to your profile.
              </p>
            </div>
          </div>

          {errorMsg && (
            <div role="alert" className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs">
              {errorMsg}
            </div>
          )}

          {loading ? (
            <div className="p-8 text-center text-xs text-slate-400">Loading your project progress...</div>
          ) : !activeProject ? (
            <div className="p-8 text-center rounded-3xl border border-slate-800 bg-[#0F1424] text-xs text-slate-400">
              No projects configured yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
              <div className="lg:col-span-2 space-y-4">
                {projects.map((proj) => {
                  const isSelected = activeProject.id === proj.id;
                  return (
                    <div
                      key={proj.id}
                      onClick={() => {
                        setActiveId(proj.id);
                        setGithubUrl(proj.githubUrl || "");
                      }}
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
                          <h3 className="font-display font-bold text-base text-white mt-1.5">{proj.title}</h3>
                        </div>
                        <span className="text-xs font-mono font-bold uppercase text-violet-400 bg-violet-950/60 border border-violet-800/40 px-2.5 py-1 rounded-full">
                          {proj.status.replace("_", " ")}
                        </span>
                      </div>

                      <p className="text-xs text-slate-300 leading-relaxed mb-3">{proj.description}</p>

                      <div className="flex flex-wrap gap-1.5 mb-3">
                        {proj.technologies.map((t) => (
                          <span key={t} className="text-[10px] font-mono text-slate-400 bg-[#080B14] px-2 py-0.5 rounded-md border border-slate-800">
                            {t}
                          </span>
                        ))}
                      </div>

                      <div className="space-y-1 pt-2 border-t border-slate-800/80">
                        <div className="flex justify-between text-xs">
                          <span className="text-slate-400 text-[11px]">Milestones Progress (Saved)</span>
                          <span className="font-mono font-bold text-cyan-400">{proj.progress}%</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-slate-900 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-violet-500 transition-all"
                            style={{ width: `${proj.progress}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="rounded-3xl bg-[#121829]/95 border border-slate-800 p-5 shadow-2xl space-y-4 sticky top-4">
                <div>
                  <span className="text-[10px] font-mono text-slate-400 uppercase font-bold">PROJECT CHECKLIST</span>
                  <h3 className="font-display font-bold text-base text-white mt-0.5">{activeProject.title}</h3>
                </div>

                <div className="space-y-2 pt-2 border-t border-slate-800">
                  <p className="text-xs font-semibold text-slate-300">Click milestones to toggle completion:</p>
                  {activeProject.milestones.map((m) => (
                    <button
                      type="button"
                      key={m.id}
                      disabled={toggling}
                      onClick={() => handleToggleMilestone(m.id)}
                      className={`w-full text-left p-2.5 rounded-xl border text-xs flex items-center gap-2.5 transition-colors ${
                        m.done
                          ? "bg-emerald-950/30 border-emerald-800/40 text-emerald-300"
                          : "bg-slate-900 border-slate-800 text-slate-400 hover:border-slate-700"
                      }`}
                    >
                      <span className="font-bold">{m.done ? "✓" : "○"}</span>
                      <span>{m.name}</span>
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => navigate(`/tracker`)}
                  className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white text-xs font-bold shadow-md transition-all text-center block"
                >
                  Track Related Topics in Study Tracker →
                </button>

                <form onSubmit={handleSubmit} className="space-y-2 pt-3 border-t border-slate-800">
                  <label htmlFor="project-repo-url" className="block text-[11px] font-bold text-slate-400 uppercase">
                    Submit GitHub Repo / Live Demo:
                  </label>
                  <input
                    id="project-repo-url"
                    type="url"
                    required
                    value={githubUrl}
                    onChange={(e) => setGithubUrl(e.target.value)}
                    placeholder="https://github.com/username/project"
                    className="w-full bg-[#080B14] border border-slate-700/80 rounded-xl px-3 py-2 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-violet-500"
                  />
                  <button
                    type="submit"
                    disabled={submitting || !githubUrl.trim()}
                    className="w-full py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition-colors disabled:opacity-50"
                  >
                    {submitting
                      ? "Saving Submission..."
                      : activeProject.githubUrl
                      ? "Update Submitted Repository"
                      : "Submit Project"}
                  </button>
                  {activeProject.githubUrl && (
                    <p className="text-[11px] text-emerald-400 truncate">Saved: {activeProject.githubUrl}</p>
                  )}
                </form>
              </div>
            </div>
          )}
        </main>
      </div>

      <ProfileModal isOpen={profileModalOpen} onClose={() => setProfileModalOpen(false)} />
    </div>
  );
}
