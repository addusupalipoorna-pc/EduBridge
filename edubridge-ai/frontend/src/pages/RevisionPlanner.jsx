import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  CalendarClock,
  CheckCircle2,
  Sparkles,
  RefreshCw,
  Plus,
  Clock,
  AlertTriangle,
  Play,
  Calendar,
  Brain,
  ArrowRight,
  ListChecks,
} from "lucide-react";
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

function getRetentionBadgeStyle(pct) {
  if (pct < 50) return "bg-rose-500/15 text-rose-400 border-rose-500/35";
  if (pct < 75) return "bg-amber-500/15 text-amber-400 border-amber-500/35";
  return "bg-emerald-500/15 text-emerald-400 border-emerald-500/35";
}

function getTaskRetention(task) {
  const raw =
    task?.retentionPct ??
    task?.retention_at_schedule ??
    task?.blended_retention_pct ??
    50;
  return Math.round(Math.max(0, Math.min(100, Number(raw))));
}

function getTaskTopicLabel(task) {
  if (task?.topicTitle) return task.topicTitle;
  return String(task?.title || "").replace(/^Revise:\s*/i, "").trim() || "Revision Topic";
}

function addDaysIso(days) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export default function RevisionPlanner() {
  const { theme } = useTheme();
  const { toast } = useToast();
  const navigate = useNavigate();
  const isLight = theme === "light";

  const [plan, setPlan] = useState({
    dailyLimitMinutes: 45,
    dueTodayTasks: null,
    thisWeekTasks: null,
    overdueTasks: null,
    todayTasks: [],
    overdueCount: 0,
    upcomingTasks: [],
    completedHistory: [],
  });
  const [activeTab, setActiveTab] = useState("today"); // "today" | "week" | "overdue"
  const [dailyLimit, setDailyLimit] = useState(45);
  const [loading, setLoading] = useState(true);

  // Active "Start Revision" focused session
  const [activeTask, setActiveTask] = useState(null);
  const [sessionSeconds, setSessionSeconds] = useState(0);
  const [confidenceRating, setConfidenceRating] = useState(4);
  const [busyTaskId, setBusyTaskId] = useState(null);

  // Inline "Reschedule" editor per task
  const [rescheduleId, setRescheduleId] = useState(null);
  const [rescheduleDate, setRescheduleDate] = useState(addDaysIso(1));

  // Optional custom task creator
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newDate, setNewDate] = useState(new Date().toISOString().slice(0, 10));
  const [newMinutes, setNewMinutes] = useState(25);
  const [profileModalOpen, setProfileModalOpen] = useState(false);

  async function loadPlanner() {
    setLoading(true);
    try {
      const res = await api.planner();
      if (res) {
        setPlan(res);
        setDailyLimit(res.dailyLimitMinutes || 45);
      }
    } catch (err) {
      toast({ title: "Planner Error", description: err.message, type: "error" });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadPlanner();
  }, []);

  useEffect(() => {
    if (!activeTask) return;
    const id = setInterval(() => setSessionSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [activeTask]);

  const todayStr = new Date().toISOString().slice(0, 10);
  const weekEndStr = addDaysIso(7);

  // Compute real Today / This Week / Overdue buckets cleanly and sort lowest retention first
  const { todayList, weekList, overdueList } = useMemo(() => {
    const safePlan = plan || {};
    const rawDueToday =
      safePlan.dueTodayTasks ??
      (safePlan.todayTasks || []).filter((t) => !t.isOverdue && t.scheduled_date === todayStr);
    const rawOverdue =
      safePlan.overdueTasks ??
      (safePlan.todayTasks || []).filter((t) => t.isOverdue || t.scheduled_date < todayStr);
    const rawWeek =
      safePlan.thisWeekTasks ??
      [...(rawDueToday || []), ...(safePlan.upcomingTasks || [])].filter(
        (t) => t.scheduled_date >= todayStr && t.scheduled_date <= weekEndStr
      );

    const byLowestRetention = (a, b) => {
      const diff = getTaskRetention(a) - getTaskRetention(b);
      if (diff !== 0) return diff;
      return String(a.scheduled_date || "").localeCompare(String(b.scheduled_date || ""));
    };

    return {
      todayList: [...rawDueToday].sort(byLowestRetention),
      weekList: [...rawWeek].sort(byLowestRetention),
      overdueList: [...rawOverdue].sort(byLowestRetention),
    };
  }, [plan, todayStr, weekEndStr]);

  const visibleTasks =
    activeTab === "today" ? todayList : activeTab === "week" ? weekList : overdueList;

  async function handleGenerate() {
    try {
      const res = await api.generatePlan({ dailyTimeMinutes: dailyLimit });
      toast({
        title: "Revision Schedule Updated",
        description: `Planned ${res.createdCount} spaced-repetition task(s) within ${dailyLimit}m/day.`,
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
        title: "Overdue & Load Balanced",
        description: `Rescheduled ${res.movedCount} task(s) within ${res.dailyLimitMinutes}m/day.`,
        type: "success",
      });
      loadPlanner();
    } catch (err) {
      toast({ title: "Error", description: err.message, type: "error" });
    }
  }

  function handleStartRevision(task) {
    setActiveTask(task);
    setSessionSeconds(0);
    setConfidenceRating(4);
    setRescheduleId(null);
  }

  async function handleMarkDone(task, confidence = 4) {
    setBusyTaskId(task.id);
    try {
      const recallPct = Math.round((confidence / 5) * 100);
      const res = await api.completeRevisionTask(task.id, confidence, recallPct);
      const nextInfo = res.nextScheduledDate
        ? `Retention updated to ${res.updatedRetentionPct ?? recallPct}% · Next spaced review on ${res.nextScheduledDate}.`
        : `Updated spaced-repetition progress (+${res.xpEarned} XP).`;
      toast({
        title: `Revision Completed (+${res.xpEarned} XP)`,
        description: nextInfo,
        type: "success",
      });
      if (activeTask?.id === task.id) setActiveTask(null);
      await loadPlanner();
    } catch (err) {
      toast({ title: "Could not complete revision", description: err.message, type: "error" });
    } finally {
      setBusyTaskId(null);
    }
  }

  async function handleSaveReschedule(task, targetDate) {
    if (!targetDate) return;
    setBusyTaskId(task.id);
    try {
      const res = await api.rescheduleRevisionTask(task.id, targetDate);
      toast({
        title: "Task Rescheduled",
        description: `Moved "${getTaskTopicLabel(task)}" to ${res.scheduledDate}.`,
        type: "info",
      });
      setRescheduleId(null);
      await loadPlanner();
    } catch (err) {
      toast({ title: "Reschedule failed", description: err.message, type: "error" });
    } finally {
      setBusyTaskId(null);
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
      setShowCustomForm(false);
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
    <div className={`h-screen h-[100dvh] overflow-hidden flex font-sans ${isLight ? "bg-[#F8FAFC] text-slate-800" : "bg-[#080B14] text-slate-100"}`}>
      <Sidebar onOpenProfile={() => setProfileModalOpen(true)} />
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        <TopBar title="Revision Planner" onOpenProfile={() => setProfileModalOpen(true)} />

        <main className="flex-1 overflow-y-auto p-4 md:p-6 lg:p-7 space-y-5 max-w-5xl w-full mx-auto">
          {/* Action-Focused Header */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <h2 className={`font-display font-bold text-2xl flex items-center gap-2 ${isLight ? "text-slate-900" : "text-white"}`}>
                <CalendarClock className="h-6 w-6 text-cyan-400" />
                Revision Planner
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Sorted by lowest retention first so you revise at-risk topics right before forgetting.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs ${isLight ? "bg-white border-slate-200" : "bg-[#121829] border-slate-800"}`}>
                <Clock className="h-3.5 w-3.5 text-slate-400" />
                <span className="text-slate-400">Daily:</span>
                <input
                  type="number"
                  min={15}
                  max={360}
                  step={15}
                  value={dailyLimit}
                  onChange={(e) => setDailyLimit(Number(e.target.value))}
                  aria-label="Daily study minutes"
                  className="w-12 bg-transparent font-mono font-bold text-violet-400 focus:outline-none"
                />
                <span className="text-slate-400">m</span>
              </div>
              <button
                type="button"
                onClick={handleGenerate}
                className="px-3.5 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5" /> Auto-Plan
              </button>
              <button
                type="button"
                onClick={handleSmartReschedule}
                className="px-3.5 py-2 rounded-xl bg-cyan-600/20 hover:bg-cyan-600/30 border border-cyan-500/30 text-cyan-400 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" /> Balance Load
              </button>
              <button
                type="button"
                onClick={() => setShowCustomForm((v) => !v)}
                className={`px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-1 cursor-pointer ${
                  isLight ? "bg-white border-slate-200 text-slate-700" : "bg-[#121829] border-slate-800 text-slate-200"
                }`}
              >
                <Plus className="h-3.5 w-3.5" /> Add Task
              </button>
            </div>
          </div>

          {/* Optional Custom Task Quick Drawer */}
          {showCustomForm && (
            <form onSubmit={handleAddTask} className={`${cardCls} grid grid-cols-1 sm:grid-cols-4 gap-3 items-end`}>
              <div className="sm:col-span-2">
                <label className="text-[10px] text-slate-400 block mb-1">Topic / Task Title</label>
                <input
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g., Review SQL Joins"
                  required
                  className={`w-full rounded-xl border px-3 py-2 text-xs ${
                    isLight ? "bg-slate-50 border-slate-200 text-slate-900" : "bg-[#080B14] border-slate-800 text-white"
                  }`}
                />
              </div>
              <div>
                <label className="text-[10px] text-slate-400 block mb-1">Due Date</label>
                <input
                  type="date"
                  value={newDate}
                  onChange={(e) => setNewDate(e.target.value)}
                  className={`w-full rounded-xl border px-3 py-2 text-xs ${
                    isLight ? "bg-slate-50 border-slate-200 text-slate-900" : "bg-[#080B14] border-slate-800 text-white"
                  }`}
                />
              </div>
              <div className="flex gap-2">
                <input
                  type="number"
                  min={5}
                  max={180}
                  value={newMinutes}
                  onChange={(e) => setNewMinutes(Number(e.target.value))}
                  aria-label="Estimated minutes"
                  className={`w-20 rounded-xl border px-2.5 py-2 text-xs ${
                    isLight ? "bg-slate-50 border-slate-200 text-slate-900" : "bg-[#080B14] border-slate-800 text-white"
                  }`}
                />
                <button type="submit" className="flex-1 py-2 px-3 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-bold cursor-pointer">
                  Save
                </button>
              </div>
            </form>
          )}

          {/* Active Guided Revision Panel (when user clicks "Start Revision") */}
          {activeTask && (
            <div className={`${cardCls} border-cyan-500/40 bg-gradient-to-br from-cyan-500/10 to-violet-500/10 space-y-4`}>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-400 border border-cyan-500/30">
                    Active Revision Session · {Math.floor(sessionSeconds / 60)}:{String(sessionSeconds % 60).padStart(2, "0")}
                  </span>
                  <h3 className={`font-display font-bold text-lg mt-1 ${isLight ? "text-slate-900" : "text-white"}`}>
                    {getTaskTopicLabel(activeTask)}
                  </h3>
                  <p className="text-xs text-slate-400">
                    {activeTask.subject_name} · Current Retention: <strong className="text-cyan-400">{getTaskRetention(activeTask)}%</strong>
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => navigate(`/quizzes?purpose=diagnostic&topic=${encodeURIComponent(getTaskTopicLabel(activeTask))}`)}
                    className="px-3 py-1.5 rounded-xl bg-violet-600/20 border border-violet-500/30 text-violet-300 text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <ListChecks className="h-3.5 w-3.5" /> Quick Quiz
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTask(null)}
                    className="px-2.5 py-1.5 rounded-xl text-xs text-slate-400 hover:text-white cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </div>

              {(activeTask.ai_strategy_tip || activeTask.reason) && (
                <p className="text-xs text-slate-300 bg-black/20 border border-slate-800/60 rounded-2xl p-3 flex items-start gap-2">
                  <Sparkles className="h-4 w-4 text-violet-400 shrink-0 mt-0.5" />
                  <span>{activeTask.ai_strategy_tip || activeTask.reason}</span>
                </p>
              )}

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs text-slate-400">Recall Confidence:</span>
                  {[1, 2, 3, 4, 5].map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setConfidenceRating(lvl)}
                      className={`h-8 w-8 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                        confidenceRating === lvl
                          ? "bg-violet-600 border-violet-500 text-white"
                          : isLight
                          ? "bg-white border-slate-200 text-slate-700"
                          : "bg-[#080B14] border-slate-800 text-slate-300"
                      }`}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  disabled={busyTaskId === activeTask.id}
                  onClick={() => handleMarkDone(activeTask, confidenceRating)}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Complete Revision &amp; Update Retention
                </button>
              </div>
            </div>
          )}

          {/* Main Tabs: Today | This Week | Overdue */}
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div
              className={`inline-flex p-1 rounded-2xl border ${
                isLight ? "bg-white border-slate-200 shadow-xs" : "bg-[#121829] border-slate-800"
              }`}
            >
              {[
                { id: "today", label: "Today", count: todayList.length },
                { id: "week", label: "This Week", count: weekList.length },
                { id: "overdue", label: "Overdue", count: overdueList.length, alert: overdueList.length > 0 },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${
                    activeTab === t.id
                      ? "bg-violet-600 text-white shadow-sm"
                      : isLight
                      ? "text-slate-600 hover:text-slate-900"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  <span>{t.label}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono ${
                      activeTab === t.id
                        ? "bg-white/20 text-white"
                        : t.alert
                        ? "bg-rose-500/20 text-rose-400"
                        : "bg-slate-800 text-slate-400"
                    }`}
                  >
                    {t.count}
                  </span>
                </button>
              ))}
            </div>

            <span className="text-[11px] font-mono text-slate-400 flex items-center gap-1.5">
              <Brain className="h-3.5 w-3.5 text-cyan-400" />
              Lowest retention first
            </span>
          </div>

          {/* Action-Focused Revision Queue */}
          <div className="space-y-3">
            {loading ? (
              <div className={`${cardCls} text-center py-10 text-xs text-slate-400`}>
                Loading your spaced-repetition queue...
              </div>
            ) : visibleTasks.length === 0 ? (
              <div className={`${cardCls} py-12 px-6 text-center space-y-4`}>
                <div className="h-12 w-12 rounded-2xl bg-violet-500/10 border border-violet-500/25 text-violet-400 flex items-center justify-center mx-auto">
                  <CalendarClock className="h-6 w-6" />
                </div>
                <div className="max-w-md mx-auto space-y-1.5">
                  <h3 className={`font-display font-bold text-base ${isLight ? "text-slate-900" : "text-white"}`}>
                    {activeTab === "overdue"
                      ? "No overdue revisions!"
                      : activeTab === "today"
                      ? "Nothing due today yet"
                      : "No revisions scheduled this week"}
                  </h3>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Take a quick diagnostic quiz to measure your current recall and automatically generate personalized spaced revisions.
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => navigate("/quizzes?purpose=diagnostic")}
                    className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-md cursor-pointer"
                  >
                    <span>Take a Diagnostic Quiz</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleGenerate}
                    className="px-4 py-2.5 rounded-xl bg-cyan-600/15 hover:bg-cyan-600/25 border border-cyan-500/30 text-cyan-400 text-xs font-bold cursor-pointer"
                  >
                    Auto-Plan From Tracked Topics
                  </button>
                </div>
              </div>
            ) : (
              visibleTasks.map((t) => {
                const retPct = getTaskRetention(t);
                const topicLabel = getTaskTopicLabel(t);
                const isRescheduling = rescheduleId === t.id;
                const isBusy = busyTaskId === t.id;
                const dueLabel =
                  t.scheduled_date < todayStr
                    ? `${t.scheduled_date} (${t.daysOverdue || 1}d overdue)`
                    : t.scheduled_date === todayStr
                    ? `${t.scheduled_date} (Today)`
                    : t.scheduled_date;

                return (
                  <div
                    key={t.id}
                    className={`${cardCls} transition-all hover:border-violet-500/35`}
                  >
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div className="min-w-0 space-y-1.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className={`text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-full border ${getRetentionBadgeStyle(retPct)}`}>
                            {retPct}% retention
                          </span>
                          <span className={`text-[10px] font-mono uppercase px-2 py-0.5 rounded-full border font-bold ${PRIORITY_BADGE[t.priority] || PRIORITY_BADGE.medium}`}>
                            {t.priority || "medium"}
                          </span>
                          <span className="text-[11px] text-slate-400">{t.subject_name || "General"}</span>
                        </div>

                        <h3 className={`font-display font-bold text-base truncate ${isLight ? "text-slate-900" : "text-white"}`}>
                          {topicLabel}
                        </h3>

                        <div className="flex items-center gap-4 text-[11px] text-slate-400 flex-wrap">
                          <span className="flex items-center gap-1 font-mono text-cyan-400">
                            <Clock className="h-3.5 w-3.5" /> {t.estimated_minutes}m est.
                          </span>
                          <span className={`flex items-center gap-1 font-mono ${t.scheduled_date < todayStr ? "text-rose-400 font-semibold" : ""}`}>
                            {t.scheduled_date < todayStr ? <AlertTriangle className="h-3.5 w-3.5" /> : <Calendar className="h-3.5 w-3.5" />}
                            Due: {dueLabel}
                          </span>
                        </div>
                      </div>

                      {/* Exact 3 Task Action Buttons */}
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleStartRevision(t)}
                          className="px-3.5 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <Play className="h-3.5 w-3.5" /> Start Revision
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleMarkDone(t, 4)}
                          className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" /> Mark Done
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            if (isRescheduling) {
                              setRescheduleId(null);
                            } else {
                              setRescheduleId(t.id);
                              setRescheduleDate(addDaysIso(1));
                            }
                          }}
                          className={`px-3 py-2 rounded-xl border text-xs font-bold cursor-pointer disabled:opacity-50 ${
                            isLight
                              ? "bg-slate-50 border-slate-200 text-slate-700 hover:border-cyan-400"
                              : "bg-[#080B14] border-slate-700 text-slate-300 hover:border-cyan-500/50"
                          }`}
                        >
                          Reschedule
                        </button>
                      </div>
                    </div>

                    {/* Inline Reschedule Controls */}
                    {isRescheduling && (
                      <div className="mt-3 pt-3 border-t border-slate-800/50 flex flex-wrap items-center gap-2 text-xs">
                        <span className="text-slate-400">Move due date:</span>
                        <button
                          type="button"
                          onClick={() => handleSaveReschedule(t, addDaysIso(1))}
                          className="px-2.5 py-1 rounded-lg bg-cyan-500/15 text-cyan-400 border border-cyan-500/30 font-semibold cursor-pointer"
                        >
                          Tomorrow
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSaveReschedule(t, addDaysIso(3))}
                          className="px-2.5 py-1 rounded-lg bg-cyan-500/15 text-cyan-400 border border-cyan-500/30 font-semibold cursor-pointer"
                        >
                          +3 Days
                        </button>
                        <input
                          type="date"
                          value={rescheduleDate}
                          onChange={(e) => setRescheduleDate(e.target.value)}
                          aria-label="Custom reschedule date"
                          className={`rounded-lg border px-2.5 py-1 text-xs ${
                            isLight ? "bg-slate-50 border-slate-200 text-slate-900" : "bg-[#080B14] border-slate-700 text-white"
                          }`}
                        />
                        <button
                          type="button"
                          onClick={() => handleSaveReschedule(t, rescheduleDate)}
                          className="px-3 py-1 rounded-lg bg-violet-600 text-white font-bold cursor-pointer"
                        >
                          Save Date
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Completed Revision History */}
          {plan.completedHistory?.length > 0 && (
            <div className={cardCls}>
              <h3 className="font-display font-bold text-sm mb-3">
                Completed Revisions ({plan.completedHistory.length})
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {plan.completedHistory.slice(0, 8).map((h) => (
                  <div
                    key={h.id}
                    className={`p-3 rounded-xl border flex items-center justify-between text-xs ${
                      isLight ? "bg-slate-50 border-slate-200" : "bg-[#080B14]/60 border-slate-800"
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-emerald-400 truncate">✓ {getTaskTopicLabel(h)}</p>
                      <p className="text-[11px] text-slate-400">
                        {h.subject_name} · {h.estimated_minutes}m
                        {h.recall_score_pct !== null && h.recall_score_pct !== undefined
                          ? ` · Recall: ${Math.round(h.recall_score_pct)}%`
                          : ""}
                      </p>
                    </div>
                    <span className="text-[10px] font-mono text-slate-500 shrink-0">
                      {String(h.completed_at || "").slice(0, 10)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </main>
      </div>
      <ProfileModal isOpen={profileModalOpen} onClose={() => setProfileModalOpen(false)} />
    </div>
  );
}
