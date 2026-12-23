import { useState } from "react";
import { useTheme } from "../auth/ThemeContext.jsx";

export default function LearningActivityChart({ skillMastery = [], weeklyStudyStats = [] }) {
  const { theme } = useTheme();
  const isLight = theme === "light";
  const [activeTab, setActiveTab] = useState("activity");

  const weeklyData =
    Array.isArray(weeklyStudyStats) && weeklyStudyStats.length > 0
      ? weeklyStudyStats.map((d) => ({
          day: d.day,
          minutes: d.minutes || 0,
          xp: d.xp || 0,
        }))
      : [
          { day: "Mon", minutes: 0, xp: 0 },
          { day: "Tue", minutes: 0, xp: 0 },
          { day: "Wed", minutes: 0, xp: 0 },
          { day: "Thu", minutes: 0, xp: 0 },
          { day: "Fri", minutes: 0, xp: 0 },
          { day: "Sat", minutes: 0, xp: 0 },
          { day: "Sun", minutes: 0, xp: 0 },
        ];

  const maxMin = Math.max(60, ...weeklyData.map((d) => d.minutes));
  const points = weeklyData.map((d, i) => {
    const x = 16 + i * 53;
    const y = 105 - Math.round((d.minutes / maxMin) * 78);
    return { ...d, x, y };
  });

  const linePath = points.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ");
  const areaPath = `${linePath} L ${points[points.length - 1].x} 110 L ${points[0].x} 110 Z`;

  const peakDay = points.reduce((best, cur) => (cur.minutes > best.minutes ? cur : best), points[0]);
  const totalWeekMinutes = weeklyData.reduce((s, d) => s + d.minutes, 0);

  const skills =
    Array.isArray(skillMastery) && skillMastery.length
      ? skillMastery.map((s, i) => ({
          name: s.subject || "Skill",
          score: s.score || 0,
          color: i % 3 === 0 ? "#2DD4E8" : i % 3 === 1 ? "#8B6BFF" : "#3DDC97",
        }))
      : [{ name: "Python Foundations", score: 0, color: "#8B6BFF" }];

  return (
    <div
      className={`w-full rounded-3xl p-5 shadow-2xl backdrop-blur-xl transition-all duration-300 border ${
        isLight
          ? "bg-white/95 border-slate-200 shadow-[0_10px_35px_rgba(0,0,0,0.06)]"
          : "bg-[#121829]/95 border-slate-800 shadow-2xl"
      }`}
    >
      <div
        className={`flex items-center justify-between mb-4 pb-2 border-b ${
          isLight ? "border-slate-200" : "border-slate-800/80"
        }`}
      >
        <div>
          <h4 className={`font-display font-bold text-sm ${isLight ? "text-slate-800" : "text-slate-100"}`}>
            Weekly Study Activity & Skill Mastery
          </h4>
          <p className={`text-[11px] ${isLight ? "text-slate-500" : "text-slate-400"}`}>
            Real study minutes logged across the past 7 days
          </p>
        </div>
        <div
          className={`flex gap-1 p-1 rounded-xl border ${
            isLight ? "bg-slate-100 border-slate-200" : "bg-slate-900 border-slate-800"
          }`}
        >
          <button
            onClick={() => setActiveTab("activity")}
            className={`px-2.5 py-1 rounded-lg text-[10px] font-semibold transition-all ${
              activeTab === "activity"
                ? isLight
                  ? "bg-violet-600 text-white shadow-xs"
                  : "bg-violet-600/30 text-violet-300 border border-violet-500/40"
                : isLight
                ? "text-slate-600 hover:text-slate-900"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            7-Day Study Time
          </button>
          <button
            onClick={() => setActiveTab("skills")}
            className={`px-2.5 py-1 rounded-lg text-[10px] font-semibold transition-all ${
              activeTab === "skills"
                ? isLight
                  ? "bg-violet-600 text-white shadow-xs"
                  : "bg-violet-600/30 text-violet-300 border border-violet-500/40"
                : isLight
                ? "text-slate-600 hover:text-slate-900"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            Mastery Breakdown
          </button>
        </div>
      </div>

      {activeTab === "activity" ? (
        <div className="space-y-3">
          <div className="h-32 w-full relative">
            <svg viewBox="0 0 360 124" className="w-full h-full overflow-visible">
              <defs>
                <linearGradient id="areaGlow" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#8B6BFF" stopOpacity={isLight ? "0.35" : "0.5"} />
                  <stop offset="50%" stopColor="#2DD4E8" stopOpacity="0.15" />
                  <stop offset="100%" stopColor={isLight ? "#FFFFFF" : "#080B14"} stopOpacity="0" />
                </linearGradient>
                <linearGradient id="lineGlow" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#8B6BFF" />
                  <stop offset="100%" stopColor="#2DD4E8" />
                </linearGradient>
              </defs>

              <line x1="0" y1="30" x2="360" y2="30" stroke={isLight ? "#E2E8F0" : "#1E293B"} strokeDasharray="3 3" strokeWidth="0.8" />
              <line x1="0" y1="70" x2="360" y2="70" stroke={isLight ? "#E2E8F0" : "#1E293B"} strokeDasharray="3 3" strokeWidth="0.8" />
              <line x1="0" y1="110" x2="360" y2="110" stroke={isLight ? "#CBD5E1" : "#1E293B"} strokeWidth="1" />

              <path d={areaPath} fill="url(#areaGlow)" />
              <path d={linePath} fill="none" stroke="url(#lineGlow)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />

              {points.map((d) => (
                <g key={d.day} className="group cursor-pointer">
                  <circle cx={d.x} cy={d.y} r="4.5" fill={isLight ? "#FFFFFF" : "#080B14"} stroke="#2DD4E8" strokeWidth="2.5" />
                  <circle cx={d.x} cy={d.y} r="2" fill="#8B6BFF" />
                  <text
                    x={d.x}
                    y={d.y - 10}
                    textAnchor="middle"
                    fill={isLight ? "#0284C7" : "#2DD4E8"}
                    fontSize="9"
                    fontFamily="monospace"
                    fontWeight="bold"
                  >
                    {d.minutes}m
                  </text>
                  <text x={d.x} y="122" textAnchor="middle" fill="#64748B" fontSize="9" fontFamily="sans-serif">
                    {d.day}
                  </text>
                </g>
              ))}
            </svg>
          </div>

          <div
            className={`flex items-center justify-between text-[11px] pt-1 font-mono ${
              isLight ? "text-slate-600" : "text-slate-400"
            }`}
          >
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-cyan-400" />
              Peak Day: <strong className={isLight ? "text-slate-900" : "text-slate-200"}>{peakDay.day} ({peakDay.minutes} mins)</strong>
            </span>
            <span className="text-emerald-500 font-semibold">{totalWeekMinutes} mins total this week</span>
          </div>
        </div>
      ) : (
        <div className="space-y-3.5 py-1">
          {skills.map((skill) => (
            <div key={skill.name}>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className={`font-medium ${isLight ? "text-slate-700" : "text-slate-300"}`}>
                  {skill.name}
                </span>
                <span className="font-mono font-bold" style={{ color: skill.color }}>
                  {skill.score}%
                </span>
              </div>
              <div
                className={`h-2 rounded-full overflow-hidden border ${
                  isLight ? "bg-slate-100 border-slate-200" : "bg-slate-900 border-slate-800"
                }`}
              >
                <div
                  className="h-full rounded-full transition-all duration-1000"
                  style={{
                    width: `${skill.score}%`,
                    background: `linear-gradient(90deg, ${skill.color}, #8B6BFF)`,
                    boxShadow: `0 0 10px ${skill.color}50`,
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
