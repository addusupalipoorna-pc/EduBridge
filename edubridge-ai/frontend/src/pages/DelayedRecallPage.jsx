import { useEffect, useState } from "react";
import { Clock, CheckCircle2, Play, FlaskConical, TrendingUp, AlertCircle } from "lucide-react";
import Sidebar from "../components/Sidebar.jsx";
import TopBar from "../components/TopBar.jsx";
import ProfileModal from "../components/ProfileModal.jsx";
import { useTheme } from "../auth/ThemeContext.jsx";
import { useToast } from "../components/ToastContext.jsx";
import { api } from "../api/client";

export default function DelayedRecallPage() {
  const { theme } = useTheme();
  const { toast } = useToast();
  const isLight = theme === "light";

  const [data, setData] = useState({ assessments: [], abTesting: null, learningEffectiveness: null });
  const [loading, setLoading] = useState(true);
  const [activeAssessment, setActiveAssessment] = useState(null);
  const [answers, setAnswers] = useState({});
  const [startTime, setStartTime] = useState(0);
  const [result, setResult] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);

  async function loadRecalls() {
    setLoading(true);
    try {
      const res = await api.recalls();
      setData(res);
    } catch (err) {
      toast({ title: "Delayed Recall Error", description: err.message, type: "error" });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadRecalls();
  }, []);

  async function handleStart(item) {
    try {
      const res = await api.startRecall(item.id);
      setActiveAssessment(res.assessment);
      setAnswers({});
      setResult(null);
      setStartTime(Date.now());
    } catch (err) {
      toast({ title: "Could not start assessment", description: err.message, type: "error" });
    }
  }

  async function handleSubmit() {
    if (!activeAssessment) return;
    setSubmitting(true);
    const elapsed = Math.max(1, Math.round((Date.now() - startTime) / 1000));
    try {
      const res = await api.submitRecall(activeAssessment.id, {
        answers,
        timeTakenSeconds: elapsed,
      });
      setResult(res);
      toast({
        title: `Delayed Recall Recorded: ${res.recallScorePct}%`,
        description: `Earned +${res.xpEarned} XP and updated your retention dataset.`,
        type: "success",
      });
      loadRecalls();
    } catch (err) {
      toast({ title: "Submission failed", description: err.message, type: "error" });
    } finally {
      setSubmitting(false);
    }
  }

  const pending = data.assessments.filter((a) => a.status === "pending");
  const completed = data.assessments.filter((a) => a.status === "completed");
  const eff = data.learningEffectiveness;
  const ab = data.abTesting;

  const cardCls = `rounded-3xl p-5 border ${
    isLight ? "bg-white border-slate-200 shadow-xs" : "bg-[#0F1526]/95 border-slate-800"
  }`;

  return (
    <div className={`min-h-screen flex font-sans ${isLight ? "bg-[#F8FAFC] text-slate-800" : "bg-[#080B14] text-slate-100"}`}>
      <Sidebar onOpenProfile={() => setProfileModalOpen(true)} />
      <div className="flex-1 flex flex-col min-w-0">
        <TopBar title="Delayed Recall & Effectiveness" onOpenProfile={() => setProfileModalOpen(true)} />

        <main className="flex-1 overflow-y-auto p-4 md:p-6 lg:p-7 space-y-6 max-w-6xl w-full mx-auto">
          <div>
            <h2 className={`font-display font-bold text-2xl flex items-center gap-2 ${isLight ? "text-slate-900" : "text-white"}`}>
              <Clock className="h-6 w-6 text-cyan-400" />
              Delayed-Recall Memory Validation (Day 1 · 3 · 7 · 14 · 30)
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Measures real unassisted recall over time to validate retention predictions, measure revision effectiveness, and compare revision strategies.
            </p>
          </div>

          {/* Active Delayed-Recall Test Runner */}
          {activeAssessment && (
            <div className={`${cardCls} border-cyan-500/40 bg-gradient-to-br from-cyan-500/5 to-violet-500/5 space-y-4`}>
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div>
                  <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-400 border border-cyan-500/30">
                    Day {activeAssessment.interval_day} Recall Check
                  </span>
                  <h3 className={`font-display font-bold text-lg mt-1 ${isLight ? "text-slate-900" : "text-white"}`}>
                    {activeAssessment.topic_title} ({activeAssessment.subject_name})
                  </h3>
                </div>
                <button
                  onClick={() => {
                    setActiveAssessment(null);
                    setResult(null);
                  }}
                  className="text-xs text-slate-400 hover:text-white"
                >
                  Close
                </button>
              </div>

              {result ? (
                <div className="space-y-3">
                  <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between flex-wrap gap-3">
                    <div>
                      <p className="text-xs text-emerald-400 font-bold">Measured Delayed Recall Score</p>
                      <p className="text-2xl font-display font-black text-white">
                        {result.recallScorePct}% ({result.correctCount}/{result.totalCount})
                      </p>
                      <p className="text-[11px] text-slate-300 mt-1">{result.cautionNote}</p>
                    </div>
                    {result.scoreChangePct !== null && (
                      <span className="text-xs font-mono px-3 py-1 rounded-full bg-slate-900 text-cyan-400 border border-cyan-500/30">
                        Change vs prior: {result.scoreChangePct >= 0 ? `+${result.scoreChangePct}%` : `${result.scoreChangePct}%`}
                      </span>
                    )}
                  </div>
                  {result.breakdown.map((b, i) => (
                    <div key={b.id || i} className={`p-3 rounded-2xl border text-xs ${b.isCorrect ? "border-emerald-500/30 bg-emerald-500/5" : "border-rose-500/30 bg-rose-500/5"}`}>
                      <p className="font-semibold">{i + 1}. {b.prompt}</p>
                      <p className="text-slate-400 mt-1">Your answer: <strong>{b.userAnswer || "(empty)"}</strong> · Expected: <strong>{b.correctAnswer}</strong></p>
                      <p className="text-slate-400 mt-1">{b.explanation}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="space-y-4">
                  {(activeAssessment.questions || []).map((q, idx) => (
                    <div key={q.id} className={`p-4 rounded-2xl border ${isLight ? "bg-slate-50 border-slate-200" : "bg-[#080B14]/70 border-slate-800"}`}>
                      <p className="text-sm font-semibold mb-2.5">{idx + 1}. {q.prompt}</p>
                      {q.choices?.length > 0 ? (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {q.choices.map((ch) => (
                            <button
                              key={ch}
                              type="button"
                              onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: ch }))}
                              className={`text-left text-xs p-2.5 rounded-xl border transition-all ${
                                answers[q.id] === ch
                                  ? "bg-violet-600/20 border-violet-500 text-white font-semibold"
                                  : isLight
                                  ? "bg-white border-slate-200 text-slate-700"
                                  : "bg-[#121829] border-slate-800 text-slate-300"
                              }`}
                            >
                              {ch}
                            </button>
                          ))}
                        </div>
                      ) : (
                        <textarea
                          rows={2}
                          value={answers[q.id] || ""}
                          onChange={(e) => setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                          placeholder="Type your unassisted recall answer..."
                          className={`w-full rounded-xl border px-3 py-2 text-xs ${isLight ? "bg-white border-slate-200" : "bg-[#121829] border-slate-800 text-white"}`}
                        />
                      )}
                    </div>
                  ))}
                  <button
                    onClick={handleSubmit}
                    disabled={submitting}
                    className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold disabled:opacity-50"
                  >
                    {submitting ? "Scoring..." : "Submit Delayed Recall Assessment"}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Learning Effectiveness & A/B Strategy Comparison */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className={cardCls}>
              <h3 className="font-display font-bold text-sm flex items-center gap-2 mb-3">
                <TrendingUp className="h-4 w-4 text-emerald-400" /> Learning Effectiveness Measurement
              </h3>
              <div className="grid grid-cols-3 gap-2.5 text-center mb-3">
                <div className={`p-3 rounded-2xl border ${isLight ? "bg-slate-50 border-slate-200" : "bg-[#080B14] border-slate-800"}`}>
                  <span className="text-[10px] text-slate-400 block">Baseline Recall</span>
                  <strong className="font-mono text-base">{eff?.avgBaselineRecallPct ?? "N/A"}{eff?.avgBaselineRecallPct !== null && eff?.avgBaselineRecallPct !== undefined ? "%" : ""}</strong>
                </div>
                <div className={`p-3 rounded-2xl border ${isLight ? "bg-slate-50 border-slate-200" : "bg-[#080B14] border-slate-800"}`}>
                  <span className="text-[10px] text-slate-400 block">Latest Recall</span>
                  <strong className="font-mono text-base text-cyan-400">{eff?.avgLatestRecallPct ?? "N/A"}{eff?.avgLatestRecallPct !== null && eff?.avgLatestRecallPct !== undefined ? "%" : ""}</strong>
                </div>
                <div className={`p-3 rounded-2xl border ${isLight ? "bg-slate-50 border-slate-200" : "bg-[#080B14] border-slate-800"}`}>
                  <span className="text-[10px] text-slate-400 block">Net Recall Delta</span>
                  <strong className="font-mono text-base text-emerald-400">
                    {eff?.avgImprovementPct !== null && eff?.avgImprovementPct !== undefined
                      ? `${eff.avgImprovementPct >= 0 ? "+" : ""}${eff.avgImprovementPct}%`
                      : "N/A"}
                  </strong>
                </div>
              </div>
              {eff?.limitationNotice && (
                <p className="text-[11px] text-amber-400/90 flex items-start gap-1.5 bg-amber-500/10 border border-amber-500/20 rounded-xl p-2.5">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                  <span>{eff.limitationNotice}</span>
                </p>
              )}
            </div>

            <div className={cardCls}>
              <h3 className="font-display font-bold text-sm flex items-center gap-2 mb-3">
                <FlaskConical className="h-4 w-4 text-violet-400" /> A/B Testing: Adaptive Spaced vs Fixed Interval
              </h3>
              <div className="grid grid-cols-2 gap-3 mb-3">
                {[
                  { key: "adaptive_spaced", label: "Arm A: Adaptive SM-2 + ML", color: "text-cyan-400" },
                  { key: "fixed_interval", label: "Arm B: Fixed 3-Day Interval", color: "text-violet-400" },
                ].map((arm) => {
                  const s = ab?.strategies?.[arm.key] || {};
                  return (
                    <div key={arm.key} className={`p-3 rounded-2xl border ${isLight ? "bg-slate-50 border-slate-200" : "bg-[#080B14] border-slate-800"}`}>
                      <p className={`text-[11px] font-bold ${arm.color}`}>{arm.label}</p>
                      <p className="text-xs mt-1">Topics: <strong>{s.topicCount ?? 0}</strong> (Measured: <strong>{s.measuredCount ?? 0}</strong>)</p>
                      <p className="text-xs text-slate-400">
                        Avg Recall: <strong>{s.avgRecallPct !== null && s.avgRecallPct !== undefined ? `${s.avgRecallPct}%` : "N/A"}</strong> · Delta: <strong>{s.avgDeltaPct !== null && s.avgDeltaPct !== undefined ? `${s.avgDeltaPct}%` : "N/A"}</strong>
                      </p>
                    </div>
                  );
                })}
              </div>
              {ab?.welchPValue !== null && ab?.welchPValue !== undefined && (
                <div className="mb-2 flex flex-wrap gap-3 text-[11px] font-mono text-cyan-400">
                  <span>Welch t = {ab.welchTStat}</span>
                  <span>p-value = {ab.welchPValue}</span>
                  <span>{ab.isStatisticallySignificant ? "Statistically Significant (p < 0.05)" : "Not Yet Significant"}</span>
                </div>
              )}
              {ab?.statisticalLimitation && (
                <p className="text-[11px] text-slate-400 bg-slate-800/30 border border-slate-700/40 rounded-xl p-2.5">
                  {ab.statisticalLimitation}
                </p>
              )}
            </div>
          </div>

          {/* Cohort Readiness & Measured Recall Timeline Chart */}
          <div className={cardCls}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
              <div>
                <h3 className="font-display font-bold text-sm">Measured Recall Progress & Validation Milestones</h3>
                <p className="text-[11px] text-slate-400">
                  Real delayed-recall observations accumulate toward validated ML training (25) and statistically significant A/B evaluation (40).
                </p>
              </div>
              <div className="flex items-center gap-4 text-xs font-mono">
                <span>
                  ML Data: <strong className="text-cyan-400">{data.cohortProgress?.realObservations ?? completed.length}/{data.cohortProgress?.mlValidationTarget ?? 25}</strong>
                </span>
                <span>
                  A/B Outcomes: <strong className="text-violet-400">{data.cohortProgress?.abMeasuredTotal ?? 0}/{data.cohortProgress?.abSignificanceTarget ?? 40}</strong>
                </span>
              </div>
            </div>
            {(eff?.timeline || []).length >= 2 ? (
              <div className="h-36 w-full">
                <svg viewBox="0 0 600 120" className="w-full h-full overflow-visible">
                  {[25, 50, 75, 100].map((v) => {
                    const y = 105 - (v / 100) * 90;
                    return (
                      <g key={v}>
                        <line x1="35" y1={y} x2="585" y2={y} stroke={isLight ? "#E2E8F0" : "#1E293B"} strokeDasharray="3 3" />
                        <text x="5" y={y + 3} fontSize="9" fill="#64748B" fontFamily="monospace">{v}%</text>
                      </g>
                    );
                  })}
                  <path
                    d={(eff.timeline || [])
                      .map((pt, idx, arr) => {
                        const x = 45 + (arr.length > 1 ? (idx / (arr.length - 1)) * 525 : 0);
                        const y = 105 - (Math.max(0, Math.min(100, pt.recall_score_pct || 0)) / 100) * 90;
                        return `${idx === 0 ? "M" : "L"} ${x} ${y}`;
                      })
                      .join(" ")}
                    fill="none"
                    stroke="#06B6D4"
                    strokeWidth="2.5"
                  />
                  {(eff.timeline || []).map((pt, idx, arr) => {
                    const x = 45 + (arr.length > 1 ? (idx / (arr.length - 1)) * 525 : 0);
                    const y = 105 - (Math.max(0, Math.min(100, pt.recall_score_pct || 0)) / 100) * 90;
                    return <circle key={pt.id || idx} cx={x} cy={y} r="4" fill="#8B5CF6" />;
                  })}
                </svg>
              </div>
            ) : (
              <p className="text-xs text-slate-400">Complete at least 2 delayed-recall assessments to plot your longitudinal recall effectiveness curve.</p>
            )}
          </div>

          {/* Pending Checkpoints & Timeline */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className={cardCls}>
              <h3 className="font-display font-bold text-sm mb-3">Scheduled Recall Assessments ({pending.length})</h3>
              {loading ? (
                <p className="text-xs text-slate-400">Loading checkpoints...</p>
              ) : pending.length === 0 ? (
                <p className="text-xs text-slate-400 py-4">Add topics in Study Tracker to auto-schedule Day 1, 3, 7, 14, and 30 recall checks.</p>
              ) : (
                <div className="space-y-2.5 max-h-80 overflow-y-auto">
                  {pending.map((item) => (
                    <div key={item.id} className={`p-3 rounded-2xl border flex items-center justify-between gap-3 ${isLight ? "bg-slate-50 border-slate-200" : "bg-[#080B14]/70 border-slate-800"}`}>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-violet-500/15 text-violet-400 border border-violet-500/30">
                            Day {item.interval_day}
                          </span>
                          <span className="text-[10px] font-mono text-slate-400">{item.scheduled_date}</span>
                        </div>
                        <p className="font-semibold text-xs mt-1 truncate">{item.topic_title} ({item.subject_name})</p>
                      </div>
                      <button
                        onClick={() => handleStart(item)}
                        className="px-3 py-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold flex items-center gap-1 shrink-0"
                      >
                        <Play className="h-3 w-3" /> Start Test
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className={cardCls}>
              <h3 className="font-display font-bold text-sm mb-3">Recall Timeline & Measured History ({completed.length})</h3>
              {completed.length === 0 ? (
                <p className="text-xs text-slate-400 py-4">Complete a scheduled delayed-recall check to record real memory observations.</p>
              ) : (
                <div className="space-y-2.5 max-h-80 overflow-y-auto">
                  {completed.map((c) => (
                    <div key={c.id} className={`p-3 rounded-2xl border flex items-center justify-between text-xs ${isLight ? "bg-slate-50 border-slate-200" : "bg-[#080B14]/70 border-slate-800"}`}>
                      <div>
                        <p className="font-semibold flex items-center gap-1.5">
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                          {c.topic_title} (Day {c.interval_day})
                        </p>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          Time: {c.time_taken_seconds}s · Strategy: {c.strategy_type}
                        </p>
                      </div>
                      <div className="text-right font-mono">
                        <strong className="text-sm text-cyan-400">{c.recall_score_pct}%</strong>
                        <span className="block text-[10px] text-slate-500">{String(c.completed_at || "").slice(0, 10)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </main>
      </div>
      <ProfileModal isOpen={profileModalOpen} onClose={() => setProfileModalOpen(false)} />
    </div>
  );
}
