import { useEffect, useState } from "react";
import { CalendarClock, CheckCircle2, Sparkles, RefreshCw, Plus, Clock, AlertTriangle } from "lucide-react";
import Sidebar from "../components/Sidebar.jsx";
import TopBar from "../components/TopBar.jsx";
import ProfileModal from "../components/ProfileModal.jsx";
import { useTheme } from "../auth/ThemeContext.jsx";
import { useToast } from "../components/ToastContext.jsx";
import { api } from "../api/client";

const PRIORITY_BADGE = {
  critical: "bg-rose-500/15 text-rose-400 border-rose-500/30",
  high: "bg-orange-500/15 text-orange-400 border-orange-500/30",
  medium: "bg-amber-500/15 text-amber-400 border-amber-500/30",
  low: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
};

export default function RevisionPlanner() {
  const { theme } = useTheme();
  const { toast } = useToast();
  const isLight = theme === "light";

  const [plan, setPlan] = useState({
    dailyLimitMinutes: 45,
    todayTasks: [],
    overdueCount: 0,
    upcomingTasks: [],
    completedHistory: [],
    weeklyCalendar: [],
    monthlyCalendar: [],
    aiRecommendations: [],
  });
  const [calendarMode, setCalendarMode] = useState("weekly"); // "weekly" | "monthly"
  const [dailyLimit, setDailyLimit] = useState(45);
  const [loading, setLoading] = useState(true);
  const [newTitle, setNewTitle] = useState("");
  const [newDate, setNewDate] = useState(new Date().toISOString().slice(0, 10));
  const [newMinutes, setNewMinutes] = useState(25);
  const [profileModalOpen, setProfileModalOpen] = useState(false);

  async function loadPlanner() {
    setLoading(true);
    try {
      const res = await api.planner();
      setPlan(res);
      setDailyLimit(res.dailyLimitMinutes || 45);
    } catch (err) {
      toast({ title: "Planner Error", description: err.message, type: "error" });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadPlanner();
  }, []);

  async function handleGenerate() {
    try {
      const res = await api.generatePlan({ dailyTimeMinutes: dailyLimit });
      toast({
        title: "Revision Schedule Updated",
        description: `Generated ${res.createdCount} personalized tasks & Gemini study tactics within ${dailyLimit}m/day.`,
        type: "ai",
      });
      loadPlanner();
    } catch (err) {
      toast({ title: "Error", description: err.message, type: "error" });
    }
  }

  async function handleSmartReschedule() {
    try {
      const res = await api.smartReschedule();
      toast({
        title: "Smart Rescheduling Complete",
        description: `Balanced ${res.movedCount} overdue/overloaded task(s) within ${res.dailyLimitMinutes}m/day.`,
        type: "success",
      });
      loadPlanner();
    } catch (err) {
      toast({ title: "Error", description: err.message, type: "error" });
    }
  }

  async function handleComplete(task, confidence = 4) {
    try {
      const res = await api.completeRevisionTask(task.id, confidence, confidence * 20);
      toast({
        title: `Completed (+${res.xpEarned} XP)`,
        description: "Recorded recall score & scheduled next spaced-repetition cycle.",
        type: "success",
      });
      loadPlanner();
    } catch (err) {
      toast({ title: "Error", description: err.message, type: "error" });
    }
  }

  async function handleAddTask(e) {
    e.preventDefault();
    if (!newTitle.trim()) return;
    try {
      await api.createRevisionTask({
        title: newTitle,
        scheduledDate: newDate,
        estimatedMinutes: newMinutes,
        priority: "medium",
      });
      setNewTitle("");
      toast({ title: "Revision task scheduled", type: "success" });
      loadPlanner();
    } catch (err) {
      toast({ title: "Error", description: err.message, type: "error" });
    }
  }

  const cardCls = `rounded-3xl p-5 border ${
    isLight ? "bg-white border-slate-200 shadow-xs" : "bg-[#0F1526]/95 border-slate-800"
  }`;

  return (
    <div className={`min-h-screen flex font-sans ${isLight ? "bg-[#F8FAFC] text-slate-800" : "bg-[#080B14] text-slate-100"}`}>
      <Sidebar onOpenProfile={() => setProfileModalOpen(true)} />
      <div className="flex-1 flex flex-col min-w-0">
        <TopBar title="Personalized Revision Planner" onOpenProfile={() => setProfileModalOpen(true)} />

        <main className="flex-1 overflow-y-auto p-4 md:p-6 lg:p-7 space-y-6 max-w-6xl w-full mx-auto">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <h2 className={`font-display font-bold text-2xl flex items-center gap-2 ${isLight ? "text-slate-900" : "text-white"}`}>
                <CalendarClock className="h-6 w-6 text-cyan-400" />
                Adaptive Study & Revision Calendar
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Priority-ranked using ML forgetting risks, SM-2 spaced repetition, A/B strategy allocation, and Gemini study tactics.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs ${isLight ? "bg-white border-slate-200" : "bg-[#121829] border-slate-800"}`}>
                <Clock className="h-3.5 w-3.5 text-slate-400" />
                <span className="text-slate-400">Daily limit:</span>
                <input
                  type="number"
                  min={15}
                  max={360}
                  step={15}
                  value={dailyLimit}
                  onChange={(e) => setDailyLimit(Number(e.target.value))}
                  className="w-14 bg-transparent font-mono font-bold text-violet-400 focus:outline-none"
                />
                <span className="text-slate-400">min</span>
              </div>
              <button
                onClick={handleGenerate}
                className="px-3.5 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-bold flex items-center gap-1.5"
              >
                <Sparkles className="h-3.5 w-3.5" /> Auto-Plan Revisions
              </button>
              <button
                onClick={handleSmartReschedule}
                className="px-3.5 py-2 rounded-xl bg-cyan-600/20 hover:bg-cyan-600/30 border border-cyan-500/30 text-cyan-400 text-xs font-bold flex items-center gap-1.5"
              >
                <RefreshCw className="h-3.5 w-3.5" /> Smart Reschedule
              </button>
            </div>
          </div>

          {/* Weekly vs Monthly Revision Calendar */}
          <div className={cardCls}>
            <div className="flex items-center justify-between gap-2 mb-3 flex-wrap">
              <h3 className="font-display font-bold text-sm">
                {calendarMode === "weekly" ? "7-Day Revision Workload" : "30-Day Monthly Revision Calendar"}
              </h3>
              <div className="flex gap-1 bg-slate-900/60 p-1 rounded-xl border border-slate-800">
                <button
                  onClick={() => setCalendarMode("weekly")}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold ${calendarMode === "weekly" ? "bg-violet-600 text-white" : "text-slate-400"}`}
                >
                  Weekly (7d)
                </button>
                <button
                  onClick={() => setCalendarMode("monthly")}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold ${calendarMode === "monthly" ? "bg-violet-600 text-white" : "text-slate-400"}`}
                >
                  Monthly (30d)
                </button>
              </div>
            </div>

            {calendarMode === "weekly" ? (
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
                {plan.weeklyCalendar.map((day) => {
                  const pct = Math.min(100, Math.round((day.plannedMinutes / Math.max(15, dailyLimit)) * 100));
                  return (
                    <div
                      key={day.date}
                      className={`p-3 rounded-2xl border flex flex-col justify-between ${
                        isLight ? "bg-slate-50 border-slate-200" : "bg-[#080B14]/70 border-slate-800"
                      }`}
                    >
                      <div>
                        <p className="text-[11px] font-bold text-violet-400">{day.dayLabel}</p>
                        <p className="text-[10px] font-mono text-slate-400 mt-0.5">{day.plannedMinutes} / {dailyLimit}m</p>
                        <div className="h-1.5 rounded-full bg-slate-800 mt-1.5 overflow-hidden">
                          <div className="h-full bg-gradient-to-r from-violet-500 to-cyan-400" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                      <div className="mt-2.5 space-y-1">
                        {day.tasks.slice(0, 3).map((t) => (
                          <div key={t.id} className="text-[10px] truncate px-1.5 py-0.5 rounded bg-violet-500/10 text-slate-300">
                            {t.status === "completed" ? "✓ " : "• "}
                            {t.title.replace("Revise: ", "")}
                          </div>
                        ))}
                        {day.tasks.length === 0 && <span className="text-[10px] text-slate-500">Free day</span>}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="grid grid-cols-5 sm:grid-cols-6 lg:grid-cols-10 gap-2">
                {(plan.monthlyCalendar || []).map((day) => (
                  <div
                    key={day.date}
                    className={`p-2 rounded-xl border text-center ${
                      day.pendingCount > 0
                        ? "border-violet-500/40 bg-violet-500/10"
                        : day.completedCount > 0
                        ? "border-emerald-500/30 bg-emerald-500/10"
                        : isLight
                        ? "bg-slate-50 border-slate-200"
                        : "bg-[#080B14]/60 border-slate-800"
                    }`}
                  >
                    <p className="text-[10px] font-mono text-slate-400">{day.monthLabel} {day.dayNum}</p>
                    <p className="text-xs font-bold mt-0.5">{day.plannedMinutes}m</p>
                    <p className="text-[9px] text-slate-400">
                      {day.pendingCount} due · {day.completedCount} done
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Today's Priority Queue + Custom Scheduler */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className={`${cardCls} lg:col-span-2`}>
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-display font-bold text-sm">
                  Due Today & Overdue Queue ({plan.todayTasks.length})
                </h3>
                {plan.overdueCount > 0 && (
                  <span className="text-[10px] font-mono px-2.5 py-0.5 rounded-full bg-rose-500/15 text-rose-400 border border-rose-500/30 flex items-center gap-1">
                    <AlertTriangle className="h-3 w-3" /> {plan.overdueCount} Overdue
                  </span>
                )}
              </div>
              {loading ? (
                <p className="text-xs text-slate-400">Loading schedule...</p>
              ) : plan.todayTasks.length === 0 ? (
                <p className="text-xs text-slate-400 py-6 text-center">
                  All due revisions are complete! Check upcoming tasks or click Auto-Plan Revisions.
                </p>
              ) : (
                <div className="space-y-3">
                  {plan.todayTasks.map((t) => (
                    <div
                      key={t.id}
                      className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        isLight ? "bg-slate-50 border-slate-200" : "bg-[#080B14]/70 border-slate-800"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className={`text-[10px] font-mono uppercase px-2 py-0.5 rounded-full border ${PRIORITY_BADGE[t.priority] || PRIORITY_BADGE.medium}`}>
                            {t.priority}
                          </span>
                          {t.isOverdue && (
                            <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-400 border border-rose-500/30">
                              Overdue
                            </span>
                          )}
                          {t.strategy_type && (
                            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-slate-800 text-slate-300">
                              {t.strategy_type}
                            </span>
                          )}
                          <span className="text-[11px] text-slate-400">{t.subject_name}</span>
                          <span className="text-[11px] font-mono text-cyan-400">~{t.estimated_minutes}m</span>
                        </div>
                        <h4 className={`font-semibold text-sm mt-1.5 ${isLight ? "text-slate-900" : "text-white"}`}>{t.title}</h4>
                        {t.reason && <p className="text-[11px] text-slate-400 mt-0.5">{t.reason}</p>}
                        {t.ai_strategy_tip && (
                          <p className="text-[11px] text-violet-300 mt-1 flex items-start gap-1">
                            <Sparkles className="h-3 w-3 shrink-0 mt-0.5 text-violet-400" />
                            <span>{t.ai_strategy_tip}</span>
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          onClick={() => handleComplete(t, 3)}
                          className="px-2.5 py-1.5 rounded-xl bg-amber-600/20 hover:bg-amber-600/30 border border-amber-500/30 text-amber-400 text-[11px] font-bold"
                        >
                          Hard (60%)
                        </button>
                        <button
                          onClick={() => handleComplete(t, 5)}
                          className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" /> Recall Good
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <form onSubmit={handleAddTask} className={`${cardCls} space-y-3 self-start`}>
              <h3 className="font-display font-bold text-sm flex items-center gap-1.5">
                <Plus className="h-4 w-4 text-violet-400" /> Schedule Custom Task
              </h3>
              <input
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="e.g., Review SQL Joins"
                className={`w-full rounded-xl border px-3 py-2 text-xs ${
                  isLight ? "bg-slate-50 border-slate-200 text-slate-900" : "bg-[#080B14] border-slate-800 text-white"
                }`}
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="date"
                  value={newDate}
                  onChange={(e) => setNewDate(e.target.value)}
                  className={`rounded-xl border px-3 py-2 text-xs ${
                    isLight ? "bg-slate-50 border-slate-200 text-slate-900" : "bg-[#080B14] border-slate-800 text-white"
                  }`}
                />
                <input
                  type="number"
                  min={5}
                  max={180}
                  value={newMinutes}
                  onChange={(e) => setNewMinutes(Number(e.target.value))}
                  className={`rounded-xl border px-3 py-2 text-xs ${
                    isLight ? "bg-slate-50 border-slate-200 text-slate-900" : "bg-[#080B14] border-slate-800 text-white"
                  }`}
                />
              </div>
              <button type="submit" className="w-full py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-bold">
                Add to Calendar
              </button>
            </form>
          </div>

          {/* Completed Revision History */}
          <div className={cardCls}>
            <h3 className="font-display font-bold text-sm mb-3">Completed Revision History ({plan.completedHistory.length})</h3>
            {plan.completedHistory.length === 0 ? (
              <p className="text-xs text-slate-400">Complete your first scheduled revision above to build spaced-repetition history.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {plan.completedHistory.map((h) => (
                  <div
                    key={h.id}
                    className={`p-3 rounded-xl border flex items-center justify-between text-xs ${
                      isLight ? "bg-slate-50 border-slate-200" : "bg-[#080B14]/60 border-slate-800"
                    }`}
                  >
                    <div>
                      <p className="font-semibold text-emerald-400">✓ {h.title}</p>
                      <p className="text-[11px] text-slate-400">
                        {h.subject_name} · {h.estimated_minutes}m
                        {h.recall_score_pct !== null && h.recall_score_pct !== undefined ? ` · Recall: ${h.recall_score_pct}%` : ""}
                      </p>
                    </div>
                    <span className="text-[10px] font-mono text-slate-500">{String(h.completed_at || "").slice(0, 10)}</span>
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
