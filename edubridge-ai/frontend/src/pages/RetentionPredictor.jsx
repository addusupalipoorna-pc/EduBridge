import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { Brain, RefreshCw, AlertTriangle, Calendar, Activity, Cpu, Sliders, Flag, Info } from "lucide-react";
import Sidebar from "../components/Sidebar.jsx";
import TopBar from "../components/TopBar.jsx";
import ProfileModal from "../components/ProfileModal.jsx";
import { useTheme } from "../auth/ThemeContext.jsx";
import { useToast } from "../components/ToastContext.jsx";
import { api } from "../api/client";

const RISK_STYLES = {
  "Critical risk": "bg-rose-500/15 text-rose-400 border-rose-500/40",
  "High risk": "bg-orange-500/15 text-orange-400 border-orange-500/40",
  "Medium risk": "bg-amber-500/15 text-amber-400 border-amber-500/40",
  "Low risk": "bg-emerald-500/15 text-emerald-400 border-emerald-500/40",
};

export default function RetentionPredictor() {
  const { theme } = useTheme();
  const { toast } = useToast();
  const navigate = useNavigate();
  const isLight = theme === "light";

  const [data, setData] = useState({ predictions: [], modelMetrics: null, thresholds: null, engine: "", summary: {} });
  const [loading, setLoading] = useState(true);
  const [selectedTopicId, setSelectedTopicId] = useState(null);
  const [curve, setCurve] = useState([]);
  const [thresholds, setThresholds] = useState({ low_min: 75, medium_min: 50, high_min: 25 });
  const [showThresholdEditor, setShowThresholdEditor] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);

  async function runPrediction() {
    setLoading(true);
    try {
      const res = await api.predictRetention();
      setData(res);
      if (res.thresholds) setThresholds(res.thresholds);
      if (res.predictions?.length) {
        const firstId = selectedTopicId || res.predictions[0].study_topic_id;
        setSelectedTopicId(firstId);
        loadCurve(firstId);
      }
    } catch (err) {
      toast({ title: "Retention ML Error", description: err.message, type: "error" });
    } finally {
      setLoading(false);
    }
  }

  async function loadCurve(topicId) {
    if (!topicId) return;
    try {
      const res = await api.retentionCurve(topicId, 14);
      setCurve(res.curve || []);
    } catch {}
  }

  async function handleSaveThresholds() {
    try {
      await api.updateRetentionThresholds(thresholds);
      toast({ title: "Risk thresholds updated", type: "success" });
      setShowThresholdEditor(false);
      runPrediction();
    } catch (err) {
      toast({ title: "Threshold update failed", description: err.message, type: "error" });
    }
  }

  async function handleFlagPrediction(pred) {
    try {
      await api.submitHumanReview({
        targetType: "retention_prediction",
        targetId: pred.study_topic_id || pred.title,
        decision: "flagged",
        reviewerNote: `Flagged retention estimate (${pred.blended_retention_pct}% · ${pred.risk_category}) for ${pred.title}`,
      });
      toast({ title: "Flagged for human review", type: "info" });
    } catch (err) {
      toast({ title: "Flag failed", description: err.message, type: "error" });
    }
  }

  useEffect(() => {
    runPrediction();
  }, []);

  const cardCls = `rounded-3xl p-5 border ${
    isLight ? "bg-white border-slate-200 shadow-xs" : "bg-[#0F1526]/95 border-slate-800"
  }`;

  const selectedPred = data.predictions.find((p) => p.study_topic_id === selectedTopicId) || data.predictions[0];
  const metrics = data.modelMetrics;

  return (
    <div className={`h-screen h-[100dvh] overflow-hidden flex font-sans ${isLight ? "bg-[#F8FAFC] text-slate-800" : "bg-[#080B14] text-slate-100"}`}>
      <Sidebar onOpenProfile={() => setProfileModalOpen(true)} />
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        <TopBar title="AI Knowledge Retention Predictor" onOpenProfile={() => setProfileModalOpen(true)} />

        <main className="flex-1 overflow-y-auto p-4 md:p-6 lg:p-7 space-y-6 max-w-6xl w-full mx-auto">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className={`font-display font-bold text-2xl flex items-center gap-2 ${isLight ? "text-slate-900" : "text-white"}`}>
                <Brain className="h-6 w-6 text-violet-400" />
                ML Forgetting Risk & Explainable Retention Engine
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Compares 5 models (Linear, Random Forest, Gradient Boosting, HistGradientBoosting, and experimental LSTM) blended with Ebbinghaus memory stability.
              </p>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <button
                onClick={() => setShowThresholdEditor((v) => !v)}
                className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5"
              >
                <Sliders className="h-3.5 w-3.5" /> Thresholds
              </button>
              <button
                onClick={runPrediction}
                disabled={loading}
                className="px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-bold flex items-center gap-2 disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
                Re-Evaluate ML
              </button>
            </div>
          </div>

          {/* Honest Experimental / Real Data Status Banner */}
          {metrics?.honesty_notice && (
            <div className={`rounded-2xl p-3.5 border text-xs flex items-start gap-2.5 ${
              metrics.model_status === "EXPERIMENTAL"
                ? "bg-amber-500/10 border-amber-500/30 text-amber-300"
                : "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
            }`}>
              <Info className="h-4 w-4 shrink-0 mt-0.5" />
              <div>
                <strong className="font-mono uppercase mr-2">MODEL STATUS: {metrics.model_status}</strong>
                <span>{metrics.honesty_notice}</span>
              </div>
            </div>
          )}

          {/* Configurable Risk Thresholds */}
          {showThresholdEditor && (
            <div className={`${cardCls} grid grid-cols-1 sm:grid-cols-4 gap-3 items-end`}>
              <div>
                <label className="text-[10px] text-slate-400 block mb-1">Low Risk Min (%)</label>
                <input type="number" value={thresholds.low_min} onChange={(e) => setThresholds((t) => ({ ...t, low_min: Number(e.target.value) }))} className={`w-full rounded-xl border px-3 py-2 text-xs ${isLight ? "bg-slate-50 border-slate-200" : "bg-[#080B14] border-slate-800"}`} />
              </div>
              <div>
                <label className="text-[10px] text-slate-400 block mb-1">Medium Risk Min (%)</label>
                <input type="number" value={thresholds.medium_min} onChange={(e) => setThresholds((t) => ({ ...t, medium_min: Number(e.target.value) }))} className={`w-full rounded-xl border px-3 py-2 text-xs ${isLight ? "bg-slate-50 border-slate-200" : "bg-[#080B14] border-slate-800"}`} />
              </div>
              <div>
                <label className="text-[10px] text-slate-400 block mb-1">High Risk Min (%)</label>
                <input type="number" value={thresholds.high_min} onChange={(e) => setThresholds((t) => ({ ...t, high_min: Number(e.target.value) }))} className={`w-full rounded-xl border px-3 py-2 text-xs ${isLight ? "bg-slate-50 border-slate-200" : "bg-[#080B14] border-slate-800"}`} />
              </div>
              <button onClick={handleSaveThresholds} className="py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold">
                Save & Apply Thresholds
              </button>
            </div>
          )}

          {/* Model Evaluation Metrics & Risk Summary */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className={`${cardCls} lg:col-span-2`}>
              <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
                <h3 className="font-display font-bold text-sm flex items-center gap-2">
                  <Cpu className="h-4 w-4 text-cyan-400" /> Model Evaluation & Version Registry
                </h3>
                <div className="flex items-center gap-2 flex-wrap">
                  {metrics?.data_provenance && (
                    <span className="text-[10px] font-mono px-2.5 py-0.5 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/30">
                      {metrics.data_provenance.replace(/_/g, " ")}
                    </span>
                  )}
                  <span className="text-[10px] font-mono px-2.5 py-0.5 rounded-full bg-cyan-500/10 text-cyan-400 border border-cyan-500/30">
                    {metrics?.version || data.engine || "analyzing..."} {metrics?.cache_hit ? "· cached" : ""}
                  </span>
                </div>
              </div>
              {metrics ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                    <div className={`p-3 rounded-2xl border ${isLight ? "bg-slate-50 border-slate-200" : "bg-[#080B14] border-slate-800"}`}>
                      <span className="text-[10px] text-slate-400 block">Selected Model</span>
                      <strong className="text-[11px] font-mono text-violet-400 truncate block">{metrics.algorithm}</strong>
                    </div>
                    <div className={`p-3 rounded-2xl border ${isLight ? "bg-slate-50 border-slate-200" : "bg-[#080B14] border-slate-800"}`}>
                      <span className="text-[10px] text-slate-400 block">Holdout MAE / MSE / RMSE</span>
                      <strong className="text-xs font-mono">
                        {metrics.mae ?? "N/A"} / {metrics.mse ?? "N/A"} / {metrics.rmse ?? "N/A"}
                      </strong>
                    </div>
                    <div className={`p-3 rounded-2xl border ${isLight ? "bg-slate-50 border-slate-200" : "bg-[#080B14] border-slate-800"}`}>
                      <span className="text-[10px] text-slate-400 block">Holdout R²</span>
                      <strong className="text-sm font-mono text-emerald-400">{metrics.r2_score ?? "N/A"}</strong>
                    </div>
                    <div className={`p-3 rounded-2xl border ${isLight ? "bg-slate-50 border-slate-200" : "bg-[#080B14] border-slate-800"}`}>
                      <span className="text-[10px] text-slate-400 block">Risk F1 / ROC-AUC</span>
                      <strong className="text-xs font-mono text-cyan-400">
                        {metrics.classification?.f1_score ?? "N/A"} / {metrics.classification?.roc_auc ?? "N/A"}
                      </strong>
                    </div>
                    <div className={`p-3 rounded-2xl border ${isLight ? "bg-slate-50 border-slate-200" : "bg-[#080B14] border-slate-800"}`}>
                      <span className="text-[10px] text-slate-400 block">Real / Synth Samples</span>
                      <strong className="text-sm font-mono text-amber-400">
                        {metrics.real_student_samples ?? 0} / {metrics.synthetic_prior_samples ?? 0}
                      </strong>
                    </div>
                  </div>

                  {/* Provenance, Tuning & Timestamp Summary */}
                  <div className={`p-2.5 rounded-xl border text-[11px] flex flex-wrap gap-x-4 gap-y-1 ${isLight ? "bg-slate-50 border-slate-200 text-slate-600" : "bg-[#080B14] border-slate-800 text-slate-400"}`}>
                    <span>Status: <strong className="text-amber-400">{metrics.model_status || "EXPERIMENTAL"}</strong></span>
                    {metrics.split_strategy && <span>Split: <strong className="font-mono">{metrics.split_strategy}</strong></span>}
                    {metrics.lstm_sequence_status && <span>LSTM: <strong className="font-mono">{metrics.lstm_sequence_status}</strong></span>}
                    {metrics.last_trained_at && <span>Trained: <strong className="font-mono">{String(metrics.last_trained_at).slice(0, 19).replace("T", " ")}Z</strong></span>}
                    {metrics.best_params && Object.keys(metrics.best_params).length > 0 && (
                      <span>Tuned Params: <strong className="font-mono">{JSON.stringify(metrics.best_params)}</strong></span>
                    )}
                    {metrics.classification?.target_definition && (
                      <span className="w-full text-[10px] text-slate-500">Target: {metrics.classification.target_definition}</span>
                    )}
                  </div>

                  {/* 5-Model Comparison Table */}
                  {metrics.model_comparison?.length > 0 && (
                    <div className="overflow-x-auto">
                      <table className="w-full text-[11px] text-left">
                        <thead>
                          <tr className="text-slate-400 border-b border-slate-800/60">
                            <th className="py-1.5 pr-2">Model</th>
                            <th className="py-1.5 px-2">CV MAE</th>
                            <th className="py-1.5 px-2">MAE</th>
                            <th className="py-1.5 px-2">RMSE</th>
                            <th className="py-1.5 px-2">R²</th>
                            <th className="py-1.5 px-2">Risk Acc</th>
                            <th className="py-1.5 px-2">F1</th>
                          </tr>
                        </thead>
                        <tbody>
                          {metrics.model_comparison.map((m) => (
                            <tr key={m.algorithm} className="border-b border-slate-800/30">
                              <td className="py-1.5 pr-2 font-mono font-semibold">
                                {m.algorithm}
                                {m.experimental && <span className="ml-1.5 text-[9px] px-1.5 py-0.5 rounded bg-violet-500/15 text-violet-400">DL</span>}
                              </td>
                              <td className="py-1.5 px-2 font-mono">{m.cv_mae ?? "—"}</td>
                              <td className="py-1.5 px-2 font-mono">{m.mae}</td>
                              <td className="py-1.5 px-2 font-mono">{m.rmse}</td>
                              <td className="py-1.5 px-2 font-mono text-emerald-400">{m.r2_score}</td>
                              <td className="py-1.5 px-2 font-mono">{Math.round(m.risk_accuracy * 100)}%</td>
                              <td className="py-1.5 px-2 font-mono text-cyan-400">{m.risk_f1}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-xs text-slate-400">Add topics in Study Tracker to train and evaluate retention predictions.</p>
              )}
            </div>

            <div className={cardCls}>
              <h3 className="font-display font-bold text-sm mb-3 flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-amber-400" /> Risk Distribution
              </h3>
              <div className="space-y-2.5 text-xs">
                {["Critical risk", "High risk", "Medium risk", "Low risk"].map((cat) => {
                  const cnt = data.predictions.filter((p) => p.risk_category === cat).length;
                  return (
                    <div key={cat} className="flex items-center justify-between">
                      <span className={`px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${RISK_STYLES[cat]}`}>{cat}</span>
                      <strong className="font-mono text-sm">{cnt} topics</strong>
                    </div>
                  );
                })}
              </div>
              <button
                onClick={() => navigate("/planner")}
                className="w-full mt-4 py-2 rounded-xl bg-cyan-600/20 hover:bg-cyan-600/30 border border-cyan-500/30 text-cyan-400 text-xs font-bold"
              >
                Auto-Schedule Revisions →
              </button>
            </div>
          </div>

          {/* Interactive 14-Day Forgetting Curve Chart */}
          {curve.length > 0 && selectedPred && (
            <div className={cardCls}>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
                <div>
                  <h3 className="font-display font-bold text-sm flex items-center gap-2">
                    <Activity className="h-4 w-4 text-cyan-400" />
                    14-Day Forgetting Curve: {selectedPred.title}
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Natural memory decay (rose) vs scheduled spaced-repetition boost (cyan).
                  </p>
                </div>
                <select
                  value={selectedPred.study_topic_id}
                  onChange={(e) => {
                    setSelectedTopicId(e.target.value);
                    loadCurve(e.target.value);
                  }}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                    isLight ? "bg-slate-50 border-slate-200 text-slate-900" : "bg-[#080B14] border-slate-800 text-white"
                  }`}
                >
                  {data.predictions.map((p) => (
                    <option key={p.study_topic_id} value={p.study_topic_id}>{p.title}</option>
                  ))}
                </select>
              </div>

              <div className="h-52 w-full">
                <svg viewBox="0 0 600 170" className="w-full h-full overflow-visible">
                  {[25, 50, 75, 100].map((val) => {
                    const y = 145 - (val / 100) * 125;
                    return (
                      <g key={val}>
                        <line x1="35" y1={y} x2="585" y2={y} stroke={isLight ? "#E2E8F0" : "#1E293B"} strokeDasharray="3 3" />
                        <text x="5" y={y + 3} fontSize="10" fill="#64748B" fontFamily="monospace">{val}%</text>
                      </g>
                    );
                  })}
                  <line x1="35" y1={145 - 0.75 * 125} x2="585" y2={145 - 0.75 * 125} stroke="#F5A623" strokeDasharray="5 4" strokeWidth="1.2" />
                  <path
                    d={curve.map((pt, i) => `${i === 0 ? "M" : "L"} ${40 + i * 38} ${145 - (pt.without_revision / 100) * 125}`).join(" ")}
                    fill="none"
                    stroke="#F14668"
                    strokeWidth="2.5"
                  />
                  <path
                    d={curve.map((pt, i) => `${i === 0 ? "M" : "L"} ${40 + i * 38} ${145 - (pt.with_revision / 100) * 125}`).join(" ")}
                    fill="none"
                    stroke="#2DD4E8"
                    strokeWidth="2.5"
                  />
                  {curve.filter((_, i) => i % 2 === 0).map((pt) => (
                    <text key={pt.day} x={40 + pt.day * 38} y="164" textAnchor="middle" fontSize="10" fill="#64748B">
                      D{pt.day}
                    </text>
                  ))}
                </svg>
              </div>
            </div>
          )}

          {/* Explainable AI (XAI) Topic Predictions */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {data.predictions.map((p, idx) => (
              <motion.div
                key={p.study_topic_id || idx}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.04 }}
                onClick={() => {
                  setSelectedTopicId(p.study_topic_id);
                  loadCurve(p.study_topic_id);
                }}
                className={`${cardCls} cursor-pointer hover:border-violet-500/40 transition-all`}
              >
                <div className="flex items-start justify-between gap-2 mb-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[10px] font-mono text-violet-400">{p.subject_name}</span>
                      <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
                        {p.measurement_basis === "calibrated_with_delayed_recall" ? "Recall-Calibrated" : "Estimated (Theoretical/ML)"}
                      </span>
                    </div>
                    <h4 className={`font-display font-bold text-base mt-0.5 ${isLight ? "text-slate-900" : "text-white"}`}>{p.title}</h4>
                  </div>
                  <span className={`text-[11px] px-2.5 py-0.5 rounded-full border font-semibold ${RISK_STYLES[p.risk_category] || ""}`}>
                    {p.risk_category}
                  </span>
                </div>

                <div className="grid grid-cols-4 gap-2 mb-3 text-center">
                  <div className={`p-2 rounded-xl border ${isLight ? "bg-slate-50 border-slate-200" : "bg-[#080B14] border-slate-800"}`}>
                    <span className="text-[10px] text-slate-400 block">Est. Retention</span>
                    <strong className="font-mono text-sm text-cyan-400">{Math.round(p.blended_retention_pct)}%</strong>
                  </div>
                  <div className={`p-2 rounded-xl border ${isLight ? "bg-slate-50 border-slate-200" : "bg-[#080B14] border-slate-800"}`}>
                    <span className="text-[10px] text-slate-400 block">Forget Prob.</span>
                    <strong className="font-mono text-sm text-rose-400">{Math.round(p.forgetting_probability_pct ?? 100 - p.blended_retention_pct)}%</strong>
                  </div>
                  <div className={`p-2 rounded-xl border ${isLight ? "bg-slate-50 border-slate-200" : "bg-[#080B14] border-slate-800"}`}>
                    <span className="text-[10px] text-slate-400 block">LSTM Exp.</span>
                    <strong className="font-mono text-sm text-violet-400">{Math.round(p.lstm_experimental_pct ?? p.ml_retention_pct)}%</strong>
                  </div>
                  <div className={`p-2 rounded-xl border ${isLight ? "bg-slate-50 border-slate-200" : "bg-[#080B14] border-slate-800"}`}>
                    <span className="text-[10px] text-slate-400 block">Measured Recall</span>
                    <strong className="font-mono text-sm text-emerald-400">
                      {p.measured_recall_pct !== null && p.measured_recall_pct !== undefined ? `${Math.round(p.measured_recall_pct)}%` : "N/A"}
                    </strong>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-amber-400 mb-2">
                  <span className="flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5" />
                    Next Review: <strong>{p.recommended_revision_date}</strong> ({p.expected_forgetting_window})
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleFlagPrediction(p);
                    }}
                    className="text-[10px] text-slate-400 hover:text-amber-400 flex items-center gap-1"
                  >
                    <Flag className="h-3 w-3" /> Flag
                  </button>
                </div>

                {/* XAI Top Factor Attribution */}
                {p.xai?.top_factors?.length > 0 && (
                  <div className="mt-2 pt-2 border-t border-slate-800/40 space-y-1">
                    <p className="text-[10px] font-mono uppercase text-slate-400">Explainable AI (XAI) Contributing Factors</p>
                    {p.xai.top_factors.slice(0, 4).map((f) => (
                      <div key={f.factor} className="flex items-center justify-between text-[11px]">
                        <span className="text-slate-400">{f.factor} ({f.value})</span>
                        <span className={`font-mono font-bold ${f.impact_pct >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                          {f.impact_pct >= 0 ? `+${f.impact_pct}%` : `${f.impact_pct}%`}
                        </span>
                      </div>
                    ))}
                    <p className="text-[10px] text-slate-500 italic pt-1">{p.xai.explanation_note}</p>
                  </div>
                )}

                <ul className="space-y-1 text-[11px] text-slate-400 list-disc pl-4 mt-2">
                  {(p.reasons || []).map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
                {p.notes_nlp?.has_notes && p.notes_nlp?.uncertainty_cues?.length > 0 && (
                  <p className="mt-2 text-[10px] text-amber-400 bg-amber-500/10 border border-amber-500/20 rounded-lg px-2 py-1">
                    Notes NLP Cues: {p.notes_nlp.uncertainty_cues.join(", ")} (Confusion score: {p.notes_nlp.confusion_score})
                  </p>
                )}
              </motion.div>
            ))}
          </div>
        </main>
      </div>
      <ProfileModal isOpen={profileModalOpen} onClose={() => setProfileModalOpen(false)} />
    </div>
  );
}
