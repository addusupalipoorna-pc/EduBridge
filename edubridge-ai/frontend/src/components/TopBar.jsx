import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { Bell, Menu, CheckCheck, Sparkles, Search, Sun, Moon } from "lucide-react";
import { useAuth } from "../auth/AuthContext.jsx";
import { useTheme } from "../auth/ThemeContext.jsx";
import { api } from "../api/client";

const SEARCH_INDEX = [
  { type: "Core", title: "Dashboard", path: "/dashboard", subtitle: "KPI overview, active topics, recommendations", keywords: "home overview summary kpi progress" },
  { type: "Core", title: "Study Tracker", path: "/tracker", subtitle: "Subjects, chapters, study sessions & confidence", keywords: "subjects topics chapters sessions log notes" },
  { type: "AI Suite", title: "Retention Predictor", path: "/retention", subtitle: "ML forgetting risk, 5-model benchmark & XAI", keywords: "ebbinghaus lstm random forest gradient boosting risk curve" },
  { type: "AI Suite", title: "Revision Planner", path: "/planner", subtitle: "Daily/weekly/monthly schedule & smart rescheduling", keywords: "sm-2 calendar overdue spaced repetition" },
  { type: "AI Suite", title: "Delayed Recall", path: "/recall", subtitle: "Day 1/3/7/14/30 recall validation & A/B testing", keywords: "memory test effectiveness ab strategy delta" },
  { type: "AI Suite", title: "Learning Gaps", path: "/gaps", subtitle: "Strong/weak/critical gap detection & roadmap", keywords: "weak topics prerequisite remediation" },
  { type: "AI Suite", title: "Quiz Studio", path: "/quizzes", subtitle: "Topic MCQs, scenario, short-answer & adaptive eval", keywords: "quiz assessment test questions" },
  { type: "AI Suite", title: "PDF/RAG Lab", path: "/pdf-lab", subtitle: "Multi-format document reader, flashcards & Q&A", keywords: "pdf docx pptx rag citations summary" },
  { type: "Analytics", title: "Analytics", path: "/analytics", subtitle: "Trends, subject mastery, knowledge graph & CSV", keywords: "charts export weekly report" },
  { type: "Assistant", title: "AI Tutor", path: "/tutor", subtitle: "Multilingual & voice-enabled Socratic mentor", keywords: "chat assistant tutor help" },
  { type: "Governance", title: "Privacy and AI Ethics", path: "/privacy", subtitle: "Consent controls, data export/delete, GCP & audit log", keywords: "consent gdpr ethics transparency security" },
];

export default function TopBar({ title = "Dashboard", onOpenProfile }) {
  const { user } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const isLight = theme === "light";
  const navigate = useNavigate();

  const [query, setQuery] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [sysStatus, setSysStatus] = useState(null);
  const searchRef = useRef(null);
  const notifRef = useRef(null);

  const results = query.trim()
    ? SEARCH_INDEX.filter((item) => {
        const q = query.toLowerCase();
        return (
          item.title.toLowerCase().includes(q) ||
          item.subtitle.toLowerCase().includes(q) ||
          item.type.toLowerCase().includes(q) ||
          (item.keywords || "").toLowerCase().includes(q)
        );
      })
    : [];

  useEffect(() => {
    api
      .notifications()
      .then((res) => {
        setNotifications(res.notifications || []);
        setUnreadCount(res.unreadCount || 0);
      })
      .catch(() => {});
    api
      .systemStatus()
      .then((res) => setSysStatus(res))
      .catch(() => {});
  }, []);

  useEffect(() => {
    function handleClickOutside(e) {
      if (searchRef.current && !searchRef.current.contains(e.target)) setIsOpen(false);
      if (notifRef.current && !notifRef.current.contains(e.target)) setNotifOpen(false);
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  async function markAllRead() {
    try {
      await api.markAllNotificationsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: 1 })));
      setUnreadCount(0);
    } catch {}
  }

  async function openNotification(n) {
    if (!n.is_read) {
      api.markNotificationRead(n.id).catch(() => {});
      setNotifications((prev) => prev.map((x) => (x.id === n.id ? { ...x, is_read: 1 } : x)));
      setUnreadCount((c) => Math.max(0, c - 1));
    }
    setNotifOpen(false);
    if (n.action_url) navigate(n.action_url);
  }

  const initials = (user?.name || "?")
    .split(" ")
    .map((s) => s[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <header
      className={`h-16 shrink-0 border-b backdrop-blur-xl flex items-center gap-3 px-4 md:px-6 transition-colors duration-300 relative z-30 ${
        isLight ? "border-slate-200 bg-white/85" : "border-slate-800 bg-[#080B14]/80"
      }`}
    >
      {/* Mobile Menu Button */}
      <button
        type="button"
        onClick={() => window.dispatchEvent(new CustomEvent("edubridge:toggle-mobile-nav"))}
        aria-label="Open navigation menu"
        className={`md:hidden h-9 w-9 rounded-xl border flex items-center justify-center ${
          isLight
            ? "bg-slate-100 border-slate-200 text-slate-700"
            : "bg-[#121829] border-slate-800 text-slate-300"
        }`}
      >
        <Menu className="h-4 w-4" />
      </button>

      <h1
        className={`font-display font-semibold text-base md:text-lg hidden sm:block truncate ${
          isLight ? "text-slate-900" : "text-white"
        }`}
      >
        {title}
      </h1>

      {/* Global Search Bar */}
      <div ref={searchRef} className="flex-1 max-w-md ml-1 relative">
        <div className="relative">
          <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIdx(0);
              setIsOpen(true);
            }}
            onFocus={() => setIsOpen(true)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown" && results.length) {
                e.preventDefault();
                setActiveIdx((i) => (i + 1) % results.length);
              } else if (e.key === "ArrowUp" && results.length) {
                e.preventDefault();
                setActiveIdx((i) => (i - 1 + results.length) % results.length);
              } else if (e.key === "Enter" && results[activeIdx]) {
                e.preventDefault();
                navigate(results[activeIdx].path);
                setIsOpen(false);
                setQuery("");
              } else if (e.key === "Escape") {
                setIsOpen(false);
              }
            }}
            placeholder="Search tracker, retention AI, delayed recall, quizzes, privacy…"
            aria-label="Global search"
            className={`w-full border rounded-xl pl-9 pr-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-violet-500 focus:border-violet-500 transition-all ${
              isLight
                ? "bg-slate-50 border-slate-200 text-slate-800 placeholder:text-slate-400"
                : "bg-[#121829] border-slate-800 text-slate-200 placeholder:text-slate-500"
            }`}
          />
        </div>

        {isOpen && query.trim() && (
          <div
            className={`absolute top-full left-0 right-0 mt-2 border rounded-2xl shadow-2xl overflow-hidden z-50 divide-y ${
              isLight
                ? "bg-white border-slate-200 divide-slate-100"
                : "bg-[#121829] border-slate-800 divide-slate-800/60"
            }`}
          >
            {results.length === 0 ? (
              <div className="p-4 text-xs text-slate-400 text-center">
                No matching pages found for &quot;{query}&quot;. Try &quot;recall&quot;, &quot;retention&quot;, &quot;gaps&quot;, or &quot;privacy&quot;.
              </div>
            ) : (
              results.map((r, i) => (
                <div
                  key={r.path}
                  onClick={() => {
                    navigate(r.path);
                    setIsOpen(false);
                    setQuery("");
                  }}
                  className={`p-3 cursor-pointer flex items-center justify-between transition-colors group ${
                    i === activeIdx
                      ? isLight
                        ? "bg-violet-50"
                        : "bg-violet-600/20"
                      : isLight
                      ? "hover:bg-slate-50"
                      : "hover:bg-slate-800/40"
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-[9px] font-mono font-bold uppercase px-1.5 py-0.5 rounded bg-violet-500/10 text-violet-400 border border-violet-500/20">
                        {r.type}
                      </span>
                      <p className={`text-xs font-semibold ${isLight ? "text-slate-900" : "text-slate-200"}`}>
                        {r.title}
                      </p>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5">{r.subtitle}</p>
                  </div>
                  <span className="text-xs text-slate-500 group-hover:text-violet-400">→</span>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      <div className="ml-auto flex items-center gap-2 sm:gap-2.5">
        {/* Live AI & ML Provider Status Indicator */}
        {sysStatus?.aiConfig && (
          <div
            title={`${sysStatus.aiConfig.statusLabel} | ML: ${sysStatus.mlService}`}
            className={`hidden xl:flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-mono ${
              sysStatus.aiConfig.status === "connected"
                ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-400"
                : sysStatus.aiConfig.status === "quota_exceeded" || sysStatus.aiConfig.status === "unavailable"
                ? "bg-amber-500/10 border-amber-500/30 text-amber-400"
                : "bg-cyan-500/10 border-cyan-500/30 text-cyan-400"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                sysStatus.aiConfig.status === "connected"
                  ? "bg-emerald-400"
                  : sysStatus.aiConfig.status === "quota_exceeded" || sysStatus.aiConfig.status === "unavailable"
                  ? "bg-amber-400"
                  : "bg-cyan-400"
              }`}
            />
            <span>
              {sysStatus.aiConfig.status === "connected"
                ? "Gemini Ready"
                : sysStatus.aiConfig.status === "quota_exceeded"
                ? "Quota Fallback"
                : sysStatus.aiConfig.status === "unavailable"
                ? "Gemini Offline"
                : "Local AI & ML"}
            </span>
          </div>
        )}

        {/* Notifications Bell */}
        <div ref={notifRef} className="relative">
          <button
            type="button"
            onClick={() => setNotifOpen((o) => !o)}
            aria-label="Smart notifications"
            className={`h-9 w-9 rounded-xl border flex items-center justify-center relative transition-all ${
              isLight
                ? "bg-slate-50 border-slate-200 text-slate-700 hover:border-violet-400"
                : "bg-[#121829] border-slate-800 text-slate-300 hover:border-violet-500/40 hover:text-white"
            }`}
          >
            <Bell className="h-4 w-4" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 h-4 min-w-[16px] px-1 rounded-full bg-rose-500 text-white text-[9px] font-bold flex items-center justify-center">
                {unreadCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div
              className={`absolute right-0 mt-2 w-80 max-w-[90vw] rounded-2xl border shadow-2xl z-50 overflow-hidden ${
                isLight ? "bg-white border-slate-200" : "bg-[#121829] border-slate-800"
              }`}
            >
              <div
                className={`px-4 py-3 border-b flex items-center justify-between ${
                  isLight ? "border-slate-100" : "border-slate-800"
                }`}
              >
                <span className="text-xs font-bold flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-violet-400" />
                  Smart Alerts
                </span>
                {unreadCount > 0 && (
                  <button
                    onClick={markAllRead}
                    className="text-[11px] text-violet-400 hover:text-violet-300 flex items-center gap-1"
                  >
                    <CheckCheck className="h-3 w-3" /> Mark all read
                  </button>
                )}
              </div>
              <div className="max-h-72 overflow-y-auto divide-y divide-slate-800/40">
                {notifications.length === 0 ? (
                  <div className="p-5 text-center text-xs text-slate-400">
                    No alerts right now. Run Retention AI to monitor forgetting risks.
                  </div>
                ) : (
                  notifications.map((n) => (
                    <button
                      key={n.id}
                      onClick={() => openNotification(n)}
                      className={`w-full text-left px-4 py-3 hover:bg-violet-500/5 transition-colors ${
                        !n.is_read ? "bg-violet-500/10" : ""
                      }`}
                    >
                      <p className={`text-xs font-semibold ${isLight ? "text-slate-900" : "text-slate-100"}`}>
                        {n.title}
                      </p>
                      <p className="text-[11px] text-slate-400 mt-0.5">{n.message}</p>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* Theme Toggle */}
        <button
          onClick={toggleTheme}
          title={`Switch to ${theme === "dark" ? "Light" : "Dark"} Mode`}
          aria-label="Toggle color theme"
          className={`h-9 w-9 rounded-xl border flex items-center justify-center transition-all ${
            isLight
              ? "bg-slate-50 border-slate-200 text-violet-600 hover:border-violet-400"
              : "bg-[#121829] border-slate-800 text-amber-400 hover:border-violet-500/40"
          }`}
        >
          {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>

        {/* Learning Streak */}
        <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/10 border border-amber-500/25 text-amber-400 text-xs font-medium">
          <span>🔥</span>
          <span>{user?.streak ?? 0}d</span>
        </div>

        {/* XP */}
        <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-violet-500/10 border border-violet-500/25 text-violet-400 text-xs font-medium">
          <span>⚡ {user?.xp ?? 0} XP</span>
        </div>

        {/* Profile Avatar */}
        <button onClick={onOpenProfile} title="Open User Profile Settings" className="focus:outline-none">
          {user?.avatar_url ? (
            <img
              src={user.avatar_url}
              alt={user.name}
              className="h-9 w-9 rounded-full object-cover border border-violet-500/40 shadow-glowViolet shrink-0 hover:scale-105 transition-transform cursor-pointer"
            />
          ) : (
            <div className="h-9 w-9 rounded-full bg-gradient-to-br from-violet-600 to-cyan-500 flex items-center justify-center text-xs font-semibold text-white shrink-0 shadow-glowViolet cursor-pointer hover:scale-105 transition-transform">
              {initials}
            </div>
          )}
        </button>
      </div>
    </header>
  );
}
