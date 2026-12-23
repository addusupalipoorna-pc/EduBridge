import { useEffect, useState } from "react";
import { AlertTriangle, Sparkles, RefreshCw, ArrowRight, Layers } from "lucide-react";
import { useNavigate } from "react-router-dom";
import Sidebar from "../components/Sidebar.jsx";
import TopBar from "../components/TopBar.jsx";
import ProfileModal from "../components/ProfileModal.jsx";
import { useTheme } from "../auth/ThemeContext.jsx";
import { useToast } from "../components/ToastContext.jsx";
import { api } from "../api/client";

const TIER_STYLE = {
  critical: "bg-rose-500/15 text-rose-400 border-rose-500/30",
  weak: "bg-orange-500/15 text-orange-400 border-orange-500/30",
  average: "bg-amber-500/15 text-amber-400 border-amber-500/30",
  strong: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
};

export default function LearningGapsPage() {
  const { theme } = useTheme();
  const { toast } = useToast();
  const navigate = useNavigate();
  const isLight = theme === "light";

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [profileModalOpen, setProfileModalOpen] = useState(false);

  async function loadGaps(reanalyze = false) {
    setLoading(true);
    try {
      const res = reanalyze ? await api.analyzeStudyGaps() : await api.studyGaps();
      setData(res);
    } catch (err) {
      toast({ title: "Gap Detection Error", description: err.message, type: "error" });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadGaps(false);
  }, []);

  const cardCls = `rounded-3xl p-5 border ${
    isLight ? "bg-white border-slate-200 shadow-xs" : "bg-[#0F1526]/95 border-slate-800"
  }`;

  const summary = data?.summary || { strong: 0, average: 0, weak: 0, critical: 0 };

  return (
    <div className={`min-h-screen flex font-sans ${isLight ? "bg-[#F8FAFC] text-slate-800" : "bg-[#080B14] text-slate-100"}`}>
      <Sidebar onOpenProfile={() => setProfileModalOpen(true)} />
      <div className="flex-1 flex flex-col min-w-0">
        <TopBar title="Learning Gap Detection" onOpenProfile={() => setProfileModalOpen(true)} />

        <main className="flex-1 overflow-y-auto p-4 md:p-6 lg:p-7 space-y-6 max-w-6xl w-full mx-auto">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className={`font-display font-bold text-2xl flex items-center gap-2 ${isLight ? "text-slate-900" : "text-white"}`}>
                <AlertTriangle className="h-6 w-6 text-amber-400" />
                Intelligent Learning Gap & Prerequisite Detection
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Categorizes every tracked topic into Strong, Average, Weak, or Critical gaps using ML retention risk, quiz score trends, and chapter prerequisites.
              </p>
            </div>
            <button
              onClick={() => loadGaps(true)}
              disabled={loading}
              className="px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-bold flex items-center gap-2 self-start disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              Re-Scan Gaps
            </button>
          </div>

          {/* Tier Summary Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
            {[
              { label: "Strong Topics", count: summary.strong, cls: "text-emerald-400 border-emerald-500/30" },
              { label: "Average Topics", count: summary.average, cls: "text-amber-400 border-amber-500/30" },
              { label: "Weak Topics", count: summary.weak, cls: "text-orange-400 border-orange-500/30" },
              { label: "Critical Gaps", count: summary.critical, cls: "text-rose-400 border-rose-500/30" },
            ].map((item) => (
              <div key={item.label} className={`${cardCls} ${item.cls}`}>
                <span className="text-[11px] text-slate-400 block">{item.label}</span>
                <strong className="font-display font-black text-3xl">{item.count}</strong>
              </div>
            ))}
          </div>

          {/* Gemini Improvement Roadmap */}
          {data?.roadmap && (
            <div className={`${cardCls} bg-gradient-to-r from-violet-500/10 to-cyan-500/10 border-violet-500/30`}>
              <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
                <h3 className="font-display font-bold text-sm flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-violet-400" /> Personalized Improvement Roadmap
                </h3>
                <span className="text-[10px] font-mono px-2.5 py-0.5 rounded-full bg-slate-900/60 text-cyan-400 border border-cyan-500/30">
                  {data.isLiveGemini ? `Live Gemini (${data.aiProvider})` : data.aiProvider}
                </span>
              </div>
              <p className="text-xs leading-relaxed whitespace-pre-line text-slate-300">{data.roadmap}</p>
            </div>
          )}

          {/* Topic Gap Cards */}
          {(data?.topics || []).length === 0 ? (
            <div className={cardCls}>
              <p className="text-xs text-slate-400 text-center py-6">
                No tracked topics yet. Add topics in Study Tracker to run learning-gap detection.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {data.topics.map((t) => (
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
                    onClick={() => navigate("/quizzes")}
                    className="text-xs font-semibold text-violet-400 hover:text-violet-300 flex items-center gap-1"
                  >
                    Practice Quiz on Topic <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </main>
      </div>
      <ProfileModal isOpen={profileModalOpen} onClose={() => setProfileModalOpen(false)} />
    </div>
  );
}
