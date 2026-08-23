import { useState } from "react";
import { useTheme } from "../auth/ThemeContext.jsx";

export default function LearningActivityChart({ skillMastery = [] }) {
  const { theme } = useTheme();
  const isLight = theme === "light";
  const [activeTab, setActiveTab] = useState("activity");

  const weeklyData = [
    { day: "Mon", score: 45, xp: 80 },
    { day: "Tue", score: 62, xp: 120 },
    { day: "Wed", score: 55, xp: 90 },
    { day: "Thu", score: 85, xp: 180 },
    { day: "Fri", score: 70, xp: 140 },
    { day: "Sat", score: 92, xp: 210 },
    { day: "Sun", score: 78, xp: 160 },
  ];

  const defaultSkills = [
    { name: "Python Core", score: 78, color: "#2DD4E8" },
    { name: "Algorithms & Logic", score: 45, color: "#8B6BFF" },
    { name: "Web APIs & Requests", score: 60, color: "#3DDC97" },
  ];

  const skills = Array.isArray(skillMastery) && skillMastery.length
    ? skillMastery.map((s, i) => ({
        name: s.subject || "Skill",
        score: s.score || 50,
        color: i === 0 ? "#2DD4E8" : i === 1 ? "#8B6BFF" : "#3DDC97",
      }))
    : defaultSkills;

  return (
    <div
      className={`w-full rounded-3xl p-5 shadow-2xl backdrop-blur-xl transition-all duration-300 border ${
        isLight
          ? "bg-white/95 border-slate-200 shadow-[0_10px_35px_rgba(0,0,0,0.06)]"
          : "bg-[#121829]/95 border-slate-800 shadow-2xl"
      }`}
    >
      {/* Header */}
      <div
        className={`flex items-center justify-between mb-4 pb-2 border-b ${
          isLight ? "border-slate-200" : "border-slate-800/80"
        }`}
      >
        <div>
          <h4 className={`font-display font-bold text-sm ${isLight ? "text-slate-800" : "text-slate-100"}`}>
            Learning Activity & Skill Mastery
          </h4>
          <p className={`text-[11px] ${isLight ? "text-slate-500" : "text-slate-400"}`}>
            Weekly progress velocity & conceptual retention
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
            Activity Graph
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
          {/* Smooth Area Sparkline */}
          <div className="h-32 w-full relative">
            <svg viewBox="0 0 350 120" className="w-full h-full overflow-visible">
              <defs>
                <linearGradient id="areaGlow" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#8B6BFF" stopOpacity={isLight ? "0.35" : "0.5"} />
                  <stop offset="50%" stopColor="#2DD4E8" stopOpacity={isLight ? "0.15" : "0.15"} />
                  <stop offset="100%" stopColor={isLight ? "#FFFFFF" : "#080B14"} stopOpacity="0" />
                </linearGradient>
                <linearGradient id="lineGlow" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#8B6BFF" />
                  <stop offset="100%" stopColor="#2DD4E8" />
                </linearGradient>
              </defs>

              {/* Grid Lines */}
              <line x1="0" y1="30" x2="350" y2="30" stroke={isLight ? "#E2E8F0" : "#1E293B"} strokeDasharray="3 3" strokeWidth="0.8" />
              <line x1="0" y1="70" x2="350" y2="70" stroke={isLight ? "#E2E8F0" : "#1E293B"} strokeDasharray="3 3" strokeWidth="0.8" />
              <line x1="0" y1="110" x2="350" y2="110" stroke={isLight ? "#CBD5E1" : "#1E293B"} strokeWidth="1" />

              {/* Area Gradient */}
              <path
                d="M 10 90 Q 60 70, 110 80 T 210 40 T 310 20 L 340 35 L 340 110 L 10 110 Z"
                fill="url(#areaGlow)"
              />

              {/* Glowing Line */}
              <path
                d="M 10 90 Q 60 70, 110 80 T 210 40 T 310 20 L 340 35"
                fill="none"
                stroke="url(#lineGlow)"
                strokeWidth="3"
                strokeLinecap="round"
              />

              {/* Interactive Data Points */}
              {weeklyData.map((d, i) => {
                const x = 10 + i * 53;
                const y = 110 - (d.score / 100) * 85;
                return (
                  <g key={d.day} className="group cursor-pointer">
                    <circle cx={x} cy={y} r="4.5" fill={isLight ? "#FFFFFF" : "#080B14"} stroke="#2DD4E8" strokeWidth="2.5" />
                    <circle cx={x} cy={y} r="2" fill="#8B6BFF" />
                    {/* Tooltip on hover */}
                    <text
                      x={x}
                      y={y - 10}
                      textAnchor="middle"
                      fill={isLight ? "#0284C7" : "#2DD4E8"}
                      fontSize="9"
                      fontFamily="monospace"
                      fontWeight="bold"
                    >
                      {d.score}%
                    </text>
                    <text
                      x={x}
                      y="120"
                      textAnchor="middle"
                      fill={isLight ? "#64748B" : "#64748B"}
                      fontSize="9"
                      fontFamily="sans-serif"
                    >
                      {d.day}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          <div
            className={`flex items-center justify-between text-[11px] pt-1 font-mono ${
              isLight ? "text-slate-600" : "text-slate-400"
            }`}
          >
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-cyan-400" />
              Peak Activity: <strong className={isLight ? "text-slate-900" : "text-slate-200"}>Saturday (92% Accuracy)</strong>
            </span>
            <span className="text-emerald-500 font-semibold">↑ 18% vs Last Week</span>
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
