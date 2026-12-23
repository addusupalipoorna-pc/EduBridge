import { useEffect, useState } from "react";
import { useAuth } from "../auth/AuthContext.jsx";
import { api } from "../api/client";
import BadgesShowcase from "./BadgesShowcase.jsx";
import { useTheme } from "../auth/ThemeContext.jsx";

export default function ProfileModal({ isOpen, onClose }) {
  const { user, updateUser } = useAuth();
  const { theme } = useTheme();
  const isLight = theme === "light";

  const [activeTab, setActiveTab] = useState("badges");
  const [name, setName] = useState(user?.name || "Student");
  const [skillLevel, setSkillLevel] = useState(user?.skill_level || "beginner");
  const [careerGoal, setCareerGoal] = useState(user?.career_goal || "Python Developer");
  const [language, setLanguage] = useState(user?.preferred_language || "en");
  const [dailyMinutes, setDailyMinutes] = useState(user?.daily_time_minutes || 30);
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    if (user && isOpen) {
      setName(user.name || "Student");
      setSkillLevel(user.skill_level || "beginner");
      setCareerGoal(user.career_goal || "Python Developer");
      setLanguage(user.preferred_language || "en");
      setDailyMinutes(user.daily_time_minutes || 30);
      setErrorMsg("");
      setSuccess(false);
    }
  }, [user?.id, user?.name, user?.skill_level, user?.preferred_language, user?.daily_time_minutes, isOpen]);

  if (!isOpen) return null;

  async function handleSave(e) {
    e.preventDefault();
    setErrorMsg("");
    setSuccess(false);

    const cleanName = name.trim();
    const mins = Number(dailyMinutes);
    if (cleanName.length < 2) {
      setErrorMsg("Display name must be at least 2 characters.");
      return;
    }
    if (!Number.isFinite(mins) || mins < 10 || mins > 480) {
      setErrorMsg("Daily study time must be between 10 and 480 minutes.");
      return;
    }

    setSaving(true);
    try {
      await api.onboarding({
        name: cleanName,
        skill_level: skillLevel,
        career_goal: careerGoal.trim(),
        preferred_language: language,
        daily_time_minutes: mins,
      });

      // Refresh profile directly from backend database
      const meRes = await api.me();
      if (meRes?.user) {
        updateUser(meRes.user);
      }

      setSuccess(true);
      setTimeout(() => {
        setSuccess(false);
        onClose();
      }, 900);
    } catch (err) {
      setErrorMsg(err.message || "Failed to save profile settings.");
    } finally {
      setSaving(false);
    }
  }

  const initials = (user?.name || "ST")
    .split(" ")
    .map((s) => s[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-md animate-fadeIn">
      <div
        className={`rounded-3xl border shadow-2xl max-w-xl w-full p-6 sm:p-7 relative overflow-hidden animate-scaleIn transition-colors ${
          isLight ? "bg-white border-slate-200 text-slate-900 shadow-[0_20px_60px_rgba(0,0,0,0.15)]" : "bg-[#0c101d] border-slate-800 text-white"
        }`}
      >
        <div className="flex items-center justify-between pb-4 border-b border-slate-200/60 dark:border-slate-800 mb-4">
          <div className="flex items-center gap-3">
            {user?.avatar_url ? (
              <img
                src={user.avatar_url}
                alt={user.name}
                className="h-12 w-12 rounded-2xl object-cover border-2 border-violet-500/50 shadow-md"
              />
            ) : (
              <div className="h-12 w-12 rounded-2xl bg-gradient-to-br from-violet-600 to-indigo-600 flex items-center justify-center text-white font-bold text-sm shadow-md">
                {initials}
              </div>
            )}
            <div>
              <div className="flex items-center gap-2">
                <h3 className={`text-base font-bold ${isLight ? "text-slate-900" : "text-white"}`}>
                  {user?.name || "Learner Profile"}
                </h3>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-violet-500/10 text-violet-500 border border-violet-500/20 font-bold capitalize">
                  {user?.role || "Student"}
                </span>
              </div>
              <p className={`text-xs ${isLight ? "text-slate-500" : "text-slate-400"}`}>
                {user?.email || ""}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile modal"
            className={`p-2 rounded-xl transition-colors cursor-pointer ${
              isLight ? "text-slate-400 hover:text-slate-700 hover:bg-slate-100" : "text-slate-400 hover:text-white hover:bg-slate-800"
            }`}
          >
            ✕
          </button>
        </div>

        <div
          className={`flex items-center p-1 rounded-2xl border mb-4 ${
            isLight ? "bg-slate-100 border-slate-200" : "bg-[#121829] border-slate-800"
          }`}
        >
          <button
            type="button"
            onClick={() => setActiveTab("badges")}
            className={`flex-1 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === "badges"
                ? "bg-violet-600 text-white shadow-md"
                : isLight
                ? "text-slate-600 hover:text-slate-900"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            🏆 Earned Badges & Rewards
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("settings")}
            className={`flex-1 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === "settings"
                ? "bg-violet-600 text-white shadow-md"
                : isLight
                ? "text-slate-600 hover:text-slate-900"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            ⚙️ Profile & Learning Goals
          </button>
        </div>

        {activeTab === "badges" && <BadgesShowcase />}

        {activeTab === "settings" && (
          <form onSubmit={handleSave} noValidate className="space-y-4 animate-fadeIn">
            <div
              className={`grid grid-cols-3 gap-2.5 p-3 rounded-2xl border ${
                isLight ? "bg-slate-50 border-slate-200" : "bg-[#121829] border-slate-800"
              }`}
            >
              <div className="text-center">
                <p className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold">Streak</p>
                <p className="text-xs sm:text-sm font-bold text-amber-500 mt-0.5">🔥 {user?.streak || 0} Days</p>
              </div>
              <div className="text-center border-x border-slate-200 dark:border-slate-800">
                <p className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold">XP Score</p>
                <p className="text-xs sm:text-sm font-bold text-violet-500 mt-0.5">⚡ {user?.xp || 0} XP</p>
              </div>
              <div className="text-center">
                <p className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold">Target Time</p>
                <p className="text-xs sm:text-sm font-bold text-cyan-500 mt-0.5">{dailyMinutes}m / day</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="profile-display-name" className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                  Display Name
                </label>
                <input
                  id="profile-display-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className={`w-full border rounded-xl px-3.5 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-violet-500 ${
                    isLight ? "bg-slate-50 border-slate-200 text-slate-900" : "bg-[#121829] border-slate-800 text-white"
                  }`}
                />
              </div>
              <div>
                <label htmlFor="profile-daily-minutes" className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                  Daily Study Limit (min)
                </label>
                <input
                  id="profile-daily-minutes"
                  type="number"
                  min={10}
                  max={480}
                  value={dailyMinutes}
                  onChange={(e) => setDailyMinutes(e.target.value)}
                  className={`w-full border rounded-xl px-3.5 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-violet-500 ${
                    isLight ? "bg-slate-50 border-slate-200 text-slate-900" : "bg-[#121829] border-slate-800 text-white"
                  }`}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                  Skill Level
                </label>
                <select
                  value={skillLevel}
                  onChange={(e) => setSkillLevel(e.target.value)}
                  className={`w-full border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-violet-500 ${
                    isLight ? "bg-slate-50 border-slate-200 text-slate-900" : "bg-[#121829] border-slate-800 text-white"
                  }`}
                >
                  <option value="beginner">Beginner (Level 1)</option>
                  <option value="intermediate">Intermediate (Level 2)</option>
                  <option value="advanced">Advanced (Level 3)</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                  AI Tutor Language
                </label>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className={`w-full border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-violet-500 ${
                    isLight ? "bg-slate-50 border-slate-200 text-slate-900" : "bg-[#121829] border-slate-800 text-white"
                  }`}
                >
                  <option value="en">English (Default)</option>
                  <option value="te">Telugu (తెలుగు)</option>
                  <option value="hi">Hindi (हिंदी)</option>
                  <option value="ta">Tamil (தமிழ்)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                Target Career Track
              </label>
              <input
                type="text"
                value={careerGoal}
                onChange={(e) => setCareerGoal(e.target.value)}
                placeholder="e.g. Python Backend Engineer, Full Stack Architect"
                className={`w-full border rounded-xl px-3.5 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-violet-500 ${
                  isLight ? "bg-slate-50 border-slate-200 text-slate-900" : "bg-[#121829] border-slate-800 text-white"
                }`}
              />
            </div>

            {errorMsg && (
              <div role="alert" className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs font-semibold text-center">
                {errorMsg}
              </div>
            )}

            {success && (
              <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-500 text-xs font-semibold text-center animate-fadeIn">
                ✓ Profile settings saved and synced with server!
              </div>
            )}

            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                onClick={onClose}
                className={`flex-1 py-2.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                  isLight ? "border-slate-200 text-slate-600 hover:bg-slate-100" : "border-slate-800 text-slate-400 hover:bg-slate-800"
                }`}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white text-xs font-bold shadow-md hover:scale-[1.02] active:scale-98 transition-all disabled:opacity-50 cursor-pointer"
              >
                {saving ? "Saving…" : "Save Changes →"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
