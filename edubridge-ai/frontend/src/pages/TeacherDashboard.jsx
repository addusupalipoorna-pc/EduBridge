import { useEffect, useState } from "react";
import Sidebar from "../components/Sidebar.jsx";
import TopBar from "../components/TopBar.jsx";
import ProfileModal from "../components/ProfileModal.jsx";
import { api } from "../api/client";
import { useTheme } from "../auth/ThemeContext.jsx";

const RISK_STYLE = {
  high: {
    dot: "bg-rose-500",
    label: "High risk",
    badgeBg: "bg-rose-500/10 text-rose-500 border-rose-500/30",
    border: "border-rose-500/30",
    bgDark: "bg-rose-950/10",
    bgLight: "bg-rose-50/70",
  },
  medium: {
    dot: "bg-amber-500",
    label: "Medium risk",
    badgeBg: "bg-amber-500/10 text-amber-500 border-amber-500/30",
    border: "border-amber-500/30",
    bgDark: "bg-amber-950/10",
    bgLight: "bg-amber-50/70",
  },
  on_track: {
    dot: "bg-emerald-500",
    label: "On track",
    badgeBg: "bg-emerald-500/10 text-emerald-500 border-emerald-500/30",
    border: "border-emerald-500/30",
    bgDark: "bg-emerald-950/10",
    bgLight: "bg-emerald-50/70",
  },
};

export default function TeacherDashboard() {
  const { theme } = useTheme();
  const isLight = theme === "light";

  const [activeTab, setActiveTab] = useState("overview"); // "overview" | "ai-logs" | "governance"
  const [students, setStudents] = useState([]);
  const [conversations, setConversations] = useState([]);
  const [adminReviews, setAdminReviews] = useState([]);
  const [cohortStats, setCohortStats] = useState(null);
  const [govLoading, setGovLoading] = useState(false);
  const [govMsg, setGovMsg] = useState("");
  const [loading, setLoading] = useState(true);
  const [logsLoading, setLogsLoading] = useState(false);
  const [filter, setFilter] = useState("all");
  const [searchLog, setSearchLog] = useState("");
  const [profileModalOpen, setProfileModalOpen] = useState(false);

  useEffect(() => {
    api
      .classGaps()
      .then((d) => setStudents(d.students || []))
      .catch((err) => console.error("Error loading class gaps:", err))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (activeTab === "ai-logs") {
      fetchAiLogs();
    } else if (activeTab === "governance") {
      fetchGovernance();
    }
  }, [activeTab]);

  async function fetchGovernance() {
    setGovLoading(true);
    try {
      const data = await api.adminReviews();
      setAdminReviews(data.reviews || []);
      setCohortStats(data.cohort || null);
    } catch (err) {
      setGovMsg(err.message || "Failed to load governance queue.");
    } finally {
      setGovLoading(false);
    }
  }

  async function handleResolveReview(reviewId, decision) {
    try {
      await api.adminResolveReview(reviewId, {
        decision,
        overrideScore: decision === "overridden" ? 100 : undefined,
      });
      setGovMsg(`Updated review ${reviewId} to "${decision}".`);
      fetchGovernance();
    } catch (err) {
      setGovMsg(err.message || "Failed to update review.");
    }
  }

  async function handleAdminCleanup() {
    try {
      const res = await api.adminCleanup();
      setGovMsg(`Retention policy cleanup complete: evaluated ${res.usersEvaluated} user(s), purged ${res.recordsDeleted} expired record(s).`);
      fetchGovernance();
    } catch (err) {
      setGovMsg(err.message || "Cleanup failed.");
    }
  }

  async function fetchAiLogs() {
    setLogsLoading(true);
    try {
      const token = localStorage.getItem("edubridge_token");
      const res = await fetch("/api/tutor/teacher/conversations", {
        headers: {
          Authorization: token ? `Bearer ${token}` : "",
        },
      });
      const data = await res.json();
      setConversations(data.logs || []);
    } catch (err) {
      console.warn("Failed to fetch tutor conversation logs:", err);
    } finally {
      setLogsLoading(false);
    }
  }

  const filtered = filter === "all" ? students : students.filter((s) => s.risk === filter);
  const counts = {
    high: students.filter((s) => s.risk === "high").length,
    medium: students.filter((s) => s.risk === "medium").length,
    on_track: students.filter((s) => s.risk === "on_track").length,
  };

  const filteredLogs = conversations.filter(
    (c) =>
      c.student_name?.toLowerCase().includes(searchLog.toLowerCase()) ||
      c.message?.toLowerCase().includes(searchLog.toLowerCase()) ||
      c.topic_title?.toLowerCase().includes(searchLog.toLowerCase())
  );

  return (
    <div
      className={`min-h-screen flex font-sans transition-colors duration-300 ${
        isLight ? "bg-[#F8FAFC] text-slate-800" : "bg-[#080B14] text-slate-100"
      }`}
    >
      <Sidebar onOpenProfile={() => setProfileModalOpen(true)} />

      <div className="flex-1 flex flex-col min-w-0">
        <TopBar title="Teacher Dashboard" onOpenProfile={() => setProfileModalOpen(true)} />

        <main className="flex-1 overflow-y-auto p-4 md:p-6 lg:p-7 space-y-6">
          {/* Header Section with Navigation Tabs */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-slate-200/50 dark:border-slate-800">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xl">👨‍🏫</span>
                <h1 className={`font-display text-2xl font-bold tracking-tight ${isLight ? "text-slate-900" : "text-white"}`}>
                  Teacher Portal & Class Oversight
                </h1>
              </div>
              <p className={`text-xs sm:text-sm mt-1 ${isLight ? "text-slate-600" : "text-slate-400"}`}>
                Monitor student learning gaps, risk factors, and real-time AI Tutor inquiries.
              </p>
            </div>

            {/* View Tab Switcher */}
            <div
              className={`flex items-center p-1 rounded-2xl border ${
                isLight ? "bg-slate-100 border-slate-200" : "bg-slate-900 border-slate-800"
              }`}
            >
              <button
                onClick={() => setActiveTab("overview")}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  activeTab === "overview"
                    ? "bg-violet-600 text-white shadow-md"
                    : isLight
                    ? "text-slate-600 hover:text-slate-900"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                📊 Class Risk & Gaps ({students.length})
              </button>
              <button
                onClick={() => setActiveTab("ai-logs")}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  activeTab === "ai-logs"
                    ? "bg-violet-600 text-white shadow-md"
                    : isLight
                    ? "text-slate-600 hover:text-slate-900"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                🤖 AI Tutor Inquiry Monitor
              </button>
              <button
                onClick={() => setActiveTab("governance")}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  activeTab === "governance"
                    ? "bg-violet-600 text-white shadow-md"
                    : isLight
                    ? "text-slate-600 hover:text-slate-900"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                ⚖️ AI Review &amp; Governance
              </button>
            </div>
          </div>

          {/* ═════════════════════════════════════════════════════════════════ */}
          {/* TAB 1: CLASS RISK OVERVIEW & LEARNING GAPS                        */}
          {/* ═════════════════════════════════════════════════════════════════ */}
          {activeTab === "overview" && (
            <div className="space-y-6 animate-fadeIn">
              {/* Risk Level Filter Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <FilterCard
                  label="High Risk (Immediate Intervention)"
                  count={counts.high}
                  active={filter === "high"}
                  onClick={() => setFilter(filter === "high" ? "all" : "high")}
                  color="rose"
                  isLight={isLight}
                  icon="🔴"
                />
                <FilterCard
                  label="Medium Risk (Needs Practice)"
                  count={counts.medium}
                  active={filter === "medium"}
                  onClick={() => setFilter(filter === "medium" ? "all" : "medium")}
                  color="amber"
                  isLight={isLight}
                  icon="🟡"
                />
                <FilterCard
                  label="On Track (Mastery on Pace)"
                  count={counts.on_track}
                  active={filter === "on_track"}
                  onClick={() => setFilter(filter === "on_track" ? "all" : "on_track")}
                  color="emerald"
                  isLight={isLight}
                  icon="🟢"
                />
              </div>

              {/* Student Rows List */}
              {loading ? (
                <div className="animate-pulse space-y-4">
                  <div className={`h-28 rounded-3xl ${isLight ? "bg-slate-200" : "bg-slate-800/60"}`} />
                  <div className={`h-28 rounded-3xl ${isLight ? "bg-slate-200" : "bg-slate-800/60"}`} />
                </div>
              ) : filtered.length === 0 ? (
                <div
                  className={`p-10 text-center rounded-3xl border transition-all ${
                    isLight ? "bg-white border-slate-200 text-slate-600" : "bg-[#121829] border-slate-800 text-slate-400"
                  }`}
                >
                  <span className="text-3xl block mb-2">📋</span>
                  <p className="font-semibold text-sm">
                    {students.length === 0 ? "No student accounts found in active cohort." : "No students match the selected filter."}
                  </p>
                  {filter !== "all" && (
                    <button
                      onClick={() => setFilter("all")}
                      className="mt-3 text-xs text-violet-500 hover:underline font-semibold cursor-pointer"
                    >
                      Show All Students
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  {filtered.map((row) => (
                    <StudentRow key={row.student.id} row={row} isLight={isLight} />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ═════════════════════════════════════════════════════════════════ */}
          {/* TAB 2: AI TUTOR INQUIRY MONITOR                                   */}
          {/* ═════════════════════════════════════════════════════════════════ */}
          {activeTab === "ai-logs" && (
            <div className="space-y-4 animate-fadeIn">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <input
                  type="text"
                  value={searchLog}
                  onChange={(e) => setSearchLog(e.target.value)}
                  placeholder="Search student inquiry, question, or topic…"
                  className={`border rounded-xl px-3.5 py-2 text-xs max-w-sm w-full focus:outline-none focus:ring-1 focus:ring-violet-500 ${
                    isLight
                      ? "bg-white border-slate-300 text-slate-900 placeholder:text-slate-400"
                      : "bg-[#080B14] border-slate-700 text-slate-200 placeholder:text-slate-500"
                  }`}
                />
                <button
                  onClick={fetchAiLogs}
                  className="text-xs px-3 py-1.5 rounded-xl border border-violet-500/30 text-violet-500 hover:bg-violet-500/10 font-bold transition-all cursor-pointer self-start sm:self-auto"
                >
                  🔄 Refresh Live Feed
                </button>
              </div>

              {logsLoading ? (
                <div className="animate-pulse space-y-3">
                  <div className={`h-20 rounded-2xl ${isLight ? "bg-slate-200" : "bg-slate-800"}`} />
                  <div className={`h-20 rounded-2xl ${isLight ? "bg-slate-200" : "bg-slate-800"}`} />
                </div>
              ) : filteredLogs.length === 0 ? (
                <div
                  className={`p-10 text-center rounded-3xl border ${
                    isLight ? "bg-white border-slate-200 text-slate-600" : "bg-[#121829] border-slate-800 text-slate-400"
                  }`}
                >
                  <span className="text-3xl block mb-2">💬</span>
                  <p className="font-bold text-sm">No student AI Tutor interactions recorded yet.</p>
                  <p className="text-xs mt-1 opacity-80">
                    When students ask questions to the AI Tutor in the workspace, their inquiries will appear here live.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredLogs.map((log) => {
                    const isUser = log.role === "user";
                    return (
                      <div
                        key={log.id}
                        className={`p-4 rounded-2xl border transition-all ${
                          isUser
                            ? isLight
                              ? "bg-violet-50/70 border-violet-200"
                              : "bg-[#16122C] border-violet-900/50"
                            : isLight
                            ? "bg-white border-slate-200 shadow-xs"
                            : "bg-[#0B0F1D] border-slate-800"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 flex-wrap mb-1.5">
                          <div className="flex items-center gap-2">
                            <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full ${
                              isUser
                                ? "bg-violet-600 text-white"
                                : "bg-emerald-500/10 text-emerald-500 border border-emerald-500/20"
                            }`}>
                              {isUser ? `🙋 Question from ${log.student_name}` : `🤖 AI Tutor Response`}
                            </span>
                            {log.topic_title && (
                              <span className="text-[10px] font-mono text-slate-500">
                                Topic: {log.topic_title}
                              </span>
                            )}
                            {log.language && log.language !== "en" && (
                              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-cyan-500/10 text-cyan-500 border border-cyan-500/20">
                                {log.language.toUpperCase()}
                              </span>
                            )}
                          </div>
                          <span className="text-[10px] font-mono text-slate-400">
                            {new Date(log.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>

                        <p className={`text-xs leading-relaxed whitespace-pre-wrap ${
                          isLight ? "text-slate-800 font-medium" : "text-slate-200"
                        }`}>
                          {log.message}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ═════════════════════════════════════════════════════════════════ */}
          {/* TAB 3: HUMAN REVIEW QUEUE & COHORT DATA GOVERNANCE                */}
          {/* ═════════════════════════════════════════════════════════════════ */}
          {activeTab === "governance" && (
            <div className="space-y-5 animate-fadeIn">
              <div className={`p-5 rounded-3xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                isLight ? "bg-white border-slate-200" : "bg-[#121829] border-slate-800"
              }`}>
                <div>
                  <h3 className="font-display font-bold text-base">Cohort Validation &amp; Retention Policy Controls</h3>
                  <p className="text-xs text-slate-400 mt-1">
                    Completed Delayed Recall Observations:{" "}
                    <strong className="text-cyan-400">
                      {cohortStats?.completedRecallObservations ?? 0}/{cohortStats?.mlValidationTarget ?? 25}
                    </strong>{" "}
                    ({cohortStats?.mlReady ? "Validated Student Data Ready" : "Experimental Status"}) · Total Users:{" "}
                    <strong>{cohortStats?.totalUsers ?? students.length}</strong>
                  </p>
                </div>
                <button
                  onClick={handleAdminCleanup}
                  className="px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-bold cursor-pointer self-start"
                >
                  Run Global Retention Cleanup
                </button>
              </div>

              {govMsg && (
                <div className="p-3 rounded-2xl bg-cyan-500/10 border border-cyan-500/30 text-cyan-400 text-xs font-semibold">
                  {govMsg}
                </div>
              )}

              {govLoading ? (
                <p className="text-xs text-slate-400">Loading human review queue...</p>
              ) : adminReviews.length === 0 ? (
                <div className={`p-10 text-center rounded-3xl border ${isLight ? "bg-white border-slate-200" : "bg-[#121829] border-slate-800 text-slate-400"}`}>
                  <p className="font-bold text-sm">No AI human-review flags in queue.</p>
                  <p className="text-xs mt-1">Student flags from Quiz Studio, Retention AI, or Privacy page appear here.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {adminReviews.map((rev) => (
                    <div key={rev.id} className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      isLight ? "bg-white border-slate-200" : "bg-[#121829] border-slate-800"
                    }`}>
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/30">
                            {rev.target_type} · {rev.decision}
                          </span>
                          <span className="text-xs font-bold">{rev.student_name} ({rev.student_email})</span>
                        </div>
                        <p className="text-xs text-slate-400">Target: <code className="font-mono">{rev.target_id}</code> — {rev.reviewer_note || "No note"}</p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          onClick={() => handleResolveReview(rev.id, "approved")}
                          className="px-3 py-1.5 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/30 text-emerald-400 text-xs font-bold"
                        >
                          Approve
                        </button>
                        <button
                          onClick={() => handleResolveReview(rev.id, "overridden")}
                          className="px-3 py-1.5 rounded-xl bg-violet-600/20 hover:bg-violet-600/30 border border-violet-500/30 text-violet-400 text-xs font-bold"
                        >
                          Override (100%)
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </main>
      </div>

      <ProfileModal
        isOpen={profileModalOpen}
        onClose={() => setProfileModalOpen(false)}
      />
    </div>
  );
}

function FilterCard({ label, count, active, onClick, color, isLight, icon }) {
  const activeBorders = {
    rose: "border-rose-500 ring-2 ring-rose-500/20",
    amber: "border-amber-500 ring-2 ring-amber-500/20",
    emerald: "border-emerald-500 ring-2 ring-emerald-500/20",
  };

  return (
    <button
      onClick={onClick}
      className={`p-5 rounded-3xl text-left transition-all duration-200 border cursor-pointer ${
        isLight
          ? "bg-white/95 border-slate-200 shadow-[0_4px_20px_rgba(0,0,0,0.04)] hover:border-slate-300"
          : "bg-[#121829]/95 border-slate-800 shadow-2xl hover:border-slate-700"
      } ${active ? activeBorders[color] : ""}`}
    >
      <div className="flex items-center justify-between">
        <span className="text-2xl font-display font-black tracking-tight">{count}</span>
        <span className="text-lg">{icon}</span>
      </div>
      <p className={`text-xs mt-1 font-medium ${isLight ? "text-slate-600" : "text-slate-400"}`}>{label}</p>
    </button>
  );
}

function StudentRow({ row, isLight }) {
  const style = RISK_STYLE[row.risk] || RISK_STYLE.on_track;

  return (
    <div
      className={`p-5 md:p-6 rounded-3xl border transition-all duration-200 ${
        isLight
          ? `${style.bgLight} border-slate-200 shadow-[0_4px_20px_rgba(0,0,0,0.04)]`
          : `${style.bgDark} ${style.border} shadow-2xl backdrop-blur-xl`
      }`}
    >
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className={`h-2.5 w-2.5 rounded-full ${style.dot} animate-pulse`} />
            <h3 className={`font-display font-bold text-base ${isLight ? "text-slate-900" : "text-white"}`}>
              {row.student.name}
            </h3>
            <span className={`text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-full border ${style.badgeBg}`}>
              {style.label}
            </span>
          </div>

          <div className={`flex items-center gap-3 text-xs mt-2 flex-wrap ${isLight ? "text-slate-600" : "text-slate-400"}`}>
            <span>
              Avg Mastery: <strong className={isLight ? "text-slate-900 font-bold" : "text-cyan-400 font-bold"}>{row.masteryAvg}%</strong>
            </span>
            <span>•</span>
            <span>
              {row.daysSinceActivity !== null
                ? `Last Active: ${row.daysSinceActivity === 0 ? "Today" : `${row.daysSinceActivity}d ago`}`
                : "No recent activity"}
            </span>
            {row.student.preferred_language && (
              <>
                <span>•</span>
                <span>Language: <strong>{row.student.preferred_language.toUpperCase()}</strong></span>
              </>
            )}
            <span>•</span>
            <span className="font-mono text-[11px] opacity-75">{row.student.email}</span>
          </div>
        </div>
      </div>

      {/* Why Flagged (Reasons) */}
      {row.reasons && row.reasons.length > 0 && (
        <div className="mt-4 pt-3 border-t border-slate-200/40 dark:border-slate-800/60">
          <p className={`text-[10px] uppercase font-mono tracking-wider font-bold mb-2 ${
            isLight ? "text-slate-500" : "text-slate-400"
          }`}>
            Diagnostic Evidence & Reason Flags
          </p>
          <ul className="space-y-1.5 text-xs list-disc list-inside">
            {row.reasons.map((r, i) => (
              <li key={i} className={isLight ? "text-slate-700" : "text-slate-300"}>
                {r}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Active Knowledge Gaps & Interventions */}
      {row.gaps && row.gaps.length > 0 && (
        <div className="mt-4 pt-3 border-t border-slate-200/40 dark:border-slate-800/60">
          <p className={`text-[10px] uppercase font-mono tracking-wider font-bold mb-2 ${
            isLight ? "text-slate-500" : "text-slate-400"
          }`}>
            Specific Concept Gaps & Recommended Interventions
          </p>
          <div className="grid sm:grid-cols-2 gap-3">
            {row.gaps.map((g, i) => (
              <div
                key={i}
                className={`p-3.5 rounded-2xl border ${
                  isLight
                    ? "bg-white/95 border-slate-200 shadow-xs"
                    : "bg-[#0B0F1D] border-slate-800/90"
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <p className={`text-xs font-bold ${isLight ? "text-slate-900" : "text-slate-100"}`}>
                    {g.topic} — {g.concept}
                  </p>
                  <span className={`text-[9px] font-mono uppercase font-bold px-2 py-0.5 rounded-full ${
                    g.severity === "high"
                      ? "bg-rose-500/10 text-rose-500 border border-rose-500/20"
                      : "bg-amber-500/10 text-amber-500 border border-amber-500/20"
                  }`}>
                    {g.severity}
                  </span>
                </div>
                <p className={`text-[11px] leading-relaxed mt-1 ${isLight ? "text-slate-600" : "text-slate-400"}`}>
                  {g.evidence}
                </p>
                {g.recommended_actions && g.recommended_actions[0] && (
                  <p className="text-[11px] text-violet-600 font-semibold mt-2">
                    💡 Action: {g.recommended_actions[0]}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
