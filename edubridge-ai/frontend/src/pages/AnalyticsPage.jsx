import { useEffect, useState } from "react";
import { BarChart3, Download, GitFork, Sparkles, AlertCircle } from "lucide-react";
import Sidebar from "../components/Sidebar.jsx";
import TopBar from "../components/TopBar.jsx";
import ProfileModal from "../components/ProfileModal.jsx";
import { useTheme } from "../auth/ThemeContext.jsx";
import { useToast } from "../components/ToastContext.jsx";
import { api } from "../api/client";

export default function AnalyticsPage() {
  const { theme } = useTheme();
  const { toast } = useToast();
  const isLight = theme === "light";

  const [subjectFilter, setSubjectFilter] = useState("all");
  const [data, setData] = useState(null);
  const [abData, setAbData] = useState(null);
  const [selectedNode, setSelectedNode] = useState(null);
  const [profileModalOpen, setProfileModalOpen] = useState(false);

  async function loadAnalytics(subj = subjectFilter) {
    try {
      const [res, ab] = await Promise.all([api.analytics(subj), api.abTesting().catch(() => null)]);
      setData(res);
      if (ab) setAbData(ab);
    } catch (err) {
      toast({ title: "Analytics Error", description: err.message, type: "error" });
    }
  }

  useEffect(() => {
    loadAnalytics(subjectFilter);
  }, [subjectFilter]);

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
  // Compute deterministic circular/layered coordinates for SVG knowledge graph
  const subjectNodes = graphNodes.filter((n) => n.type === "subject");
  const topicNodes = graphNodes.filter((n) => n.type === "topic");
  const nodePositions = {};
  subjectNodes.forEach((n, i) => {
    const x = ((i + 1) / (subjectNodes.length + 1)) * 560 + 20;
    nodePositions[n.id] = { x, y: 55 };
  });
  topicNodes.forEach((n, i) => {
    const cols = Math.max(1, topicNodes.length);
    const x = ((i + 0.8) / (cols + 0.6)) * 560 + 20;
    const y = i % 2 === 0 ? 150 : 215;
    nodePositions[n.id] = { x, y };
  });

  return (
    <div className={`min-h-screen flex font-sans ${isLight ? "bg-[#F8FAFC] text-slate-800" : "bg-[#080B14] text-slate-100"}`}>
      <Sidebar onOpenProfile={() => setProfileModalOpen(true)} />
      <div className="flex-1 flex flex-col min-w-0">
        <TopBar title="Advanced Analytics & Knowledge Graph" onOpenProfile={() => setProfileModalOpen(true)} />

        <main className="flex-1 overflow-y-auto p-4 md:p-6 lg:p-7 space-y-6 max-w-6xl w-full mx-auto">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className={`font-display font-bold text-2xl flex items-center gap-2 ${isLight ? "text-slate-900" : "text-white"}`}>
                <BarChart3 className="h-6 w-6 text-violet-400" />
                Learning Analytics, Weekly Report & Knowledge Graph
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Real database metrics across retention trends, revision effectiveness, subject performance, and weak-topic detection.
              </p>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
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
            </div>
          </div>

          {/* AI Weekly Report */}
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
                    ? `Live Gemini (${data.weeklyReport.aiProvider})`
                    : `Local Analytics Summary (${data.weeklyReport.fallbackReason || "local"})`}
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

          {/* Subject Performance & Monthly Progress */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className={cardCls}>
              <h3 className="font-display font-bold text-sm mb-4">Subject-Wise Retention & Study Volume</h3>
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
              <h3 className="font-display font-bold text-sm mb-4">Monthly Progress & Revision Effectiveness</h3>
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
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className="font-display font-bold text-sm flex items-center gap-2">
                  <GitFork className="h-4 w-4 text-cyan-400" /> AI Knowledge Graph
                </h3>
                <p className="text-[11px] text-slate-400">Click any node to inspect topic mastery & retention risk.</p>
              </div>
              {selectedNode && (
                <span className="text-xs px-3 py-1 rounded-full bg-violet-500/15 border border-violet-500/30 text-violet-300">
                  {selectedNode.label} {selectedNode.retentionPct !== undefined ? `· ${selectedNode.retentionPct}% (${selectedNode.riskCategory})` : ""}
                </span>
              )}
            </div>
            <div className="w-full overflow-x-auto">
              <svg viewBox="0 0 600 250" className="w-full min-w-[500px] h-64">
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
                  const fill = isSub
                    ? node.color || "#8B6BFF"
                    : node.retentionPct >= 75
                    ? "#3DDC97"
                    : node.retentionPct >= 55
                    ? "#F5A623"
                    : "#F14668";
                  return (
                    <g key={node.id} onClick={() => setSelectedNode(node)} className="cursor-pointer">
                      <circle cx={pos.x} cy={pos.y} r={isSub ? 18 : 13} fill={fill} fillOpacity={0.22} stroke={fill} strokeWidth="2" />
                      <text x={pos.x} y={pos.y + (isSub ? 30 : 25)} textAnchor="middle" fontSize="9.5" fill={isLight ? "#1E293B" : "#CBD5E1"} fontWeight="600">
                        {node.label.length > 18 ? node.label.slice(0, 16) + "…" : node.label}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>

          {/* A/B Testing & Learning Effectiveness Comparison */}
          {abData && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className={cardCls}>
                <h3 className="font-display font-bold text-sm mb-3">A/B Revision Strategy Outcomes</h3>
                <div className="grid grid-cols-2 gap-3 text-xs mb-2">
                  {[
                    { k: "adaptive_spaced", label: "Adaptive Spaced (SM-2 + ML)" },
                    { k: "fixed_interval", label: "Fixed 3-Day Interval" },
                  ].map((arm) => {
                    const s = abData.abTesting?.strategies?.[arm.k] || {};
                    return (
                      <div key={arm.k} className={`p-3 rounded-2xl border ${isLight ? "bg-slate-50 border-slate-200" : "bg-[#080B14] border-slate-800"}`}>
                        <p className="font-bold text-violet-400">{arm.label}</p>
                        <p className="mt-1">Topics: <strong>{s.topicCount ?? 0}</strong> · Measured: <strong>{s.measuredCount ?? 0}</strong></p>
                        <p className="text-slate-400">Avg Recall: <strong>{s.avgRecallPct !== null && s.avgRecallPct !== undefined ? `${s.avgRecallPct}%` : "N/A"}</strong></p>
                      </div>
                    );
                  })}
                </div>
                <p className="text-[11px] text-slate-400">{abData.abTesting?.statisticalLimitation}</p>
              </div>

              <div className={cardCls}>
                <h3 className="font-display font-bold text-sm mb-3">Delayed-Recall Learning Effectiveness</h3>
                <div className="grid grid-cols-3 gap-2 text-center text-xs mb-2">
                  <div className={`p-2.5 rounded-xl border ${isLight ? "bg-slate-50 border-slate-200" : "bg-[#080B14] border-slate-800"}`}>
                    <span className="text-[10px] text-slate-400 block">Baseline</span>
                    <strong className="font-mono">{abData.learningEffectiveness?.avgBaselineRecallPct ?? "N/A"}</strong>
                  </div>
                  <div className={`p-2.5 rounded-xl border ${isLight ? "bg-slate-50 border-slate-200" : "bg-[#080B14] border-slate-800"}`}>
                    <span className="text-[10px] text-slate-400 block">Latest</span>
                    <strong className="font-mono text-cyan-400">{abData.learningEffectiveness?.avgLatestRecallPct ?? "N/A"}</strong>
                  </div>
                  <div className={`p-2.5 rounded-xl border ${isLight ? "bg-slate-50 border-slate-200" : "bg-[#080B14] border-slate-800"}`}>
                    <span className="text-[10px] text-slate-400 block">Delta</span>
                    <strong className="font-mono text-emerald-400">{abData.learningEffectiveness?.avgImprovementPct ?? "N/A"}</strong>
                  </div>
                </div>
                <p className="text-[11px] text-amber-400">{abData.learningEffectiveness?.limitationNotice}</p>
              </div>
            </div>
          )}

          {/* Weak Topics Table */}
          <div className={cardCls}>
            <h3 className="font-display font-bold text-sm flex items-center gap-2 mb-3">
              <AlertCircle className="h-4 w-4 text-rose-400" /> Weak Topic Identification ({data?.weakTopics?.length || 0})
            </h3>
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
        </main>
      </div>
      <ProfileModal isOpen={profileModalOpen} onClose={() => setProfileModalOpen(false)} />
    </div>
  );
}
