import { useEffect, useState } from "react";
import { useTheme } from "../auth/ThemeContext.jsx";

const RARITY_THEMES = {
  common: {
    label: "Common",
    glow: "shadow-[0_0_20px_rgba(16,185,129,0.25)]",
    border: "border-emerald-500/40",
    bg: "bg-emerald-500/10",
    text: "text-emerald-500",
    gradient: "from-emerald-500/20 to-teal-500/5",
    particle: "bg-emerald-400",
  },
  rare: {
    label: "Rare",
    glow: "shadow-[0_0_25px_rgba(59,130,246,0.3)]",
    border: "border-blue-500/40",
    bg: "bg-blue-500/10",
    text: "text-blue-500",
    gradient: "from-blue-500/20 to-indigo-500/5",
    particle: "bg-blue-400",
  },
  epic: {
    label: "Epic",
    glow: "shadow-[0_0_30px_rgba(168,85,247,0.35)]",
    border: "border-purple-500/50",
    bg: "bg-purple-500/10",
    text: "text-purple-500",
    gradient: "from-purple-500/20 to-violet-500/5",
    particle: "bg-purple-400",
  },
  legendary: {
    label: "Legendary",
    glow: "shadow-[0_0_35px_rgba(245,158,11,0.45)]",
    border: "border-amber-500/60 ring-1 ring-amber-400/40",
    bg: "bg-amber-500/15",
    text: "text-amber-500",
    gradient: "from-amber-500/25 via-yellow-500/10 to-orange-500/5",
    particle: "bg-amber-400",
  },
  mythic: {
    label: "Mythic",
    glow: "shadow-[0_0_40px_rgba(236,72,153,0.5)]",
    border: "border-pink-500/70 ring-2 ring-pink-400/40",
    bg: "bg-pink-500/20",
    text: "text-pink-500",
    gradient: "from-pink-500/30 via-fuchsia-500/15 to-rose-500/10",
    particle: "bg-pink-400",
  },
};

export default function BadgesShowcase() {
  const { theme } = useTheme();
  const isLight = theme === "light";

  const [data, setData] = useState({
    earned_count: 0,
    total_available: 0,
    total_badge_xp: 0,
    all_badges: [],
  });
  const [loading, setLoading] = useState(true);
  const [filterRarity, setFilterRarity] = useState("all");
  const [selectedBadge, setSelectedBadge] = useState(null);

  useEffect(() => {
    fetchBadges();
  }, []);

  async function fetchBadges() {
    setLoading(true);
    try {
      const token = localStorage.getItem("edubridge_token");
      const res = await fetch("/api/badges/my-badges", {
        headers: {
          Authorization: token ? `Bearer ${token}` : "",
        },
      });
      const result = await res.json();
      setData(result);
    } catch (err) {
      console.warn("Failed to fetch badges:", err);
    } finally {
      setLoading(false);
    }
  }

  const filteredBadges = data.all_badges.filter((b) => {
    if (filterRarity === "all") return true;
    if (filterRarity === "unlocked") return b.is_unlocked;
    return b.rarity === filterRarity;
  });

  return (
    <div className="space-y-5 animate-fadeIn">
      {/* Top Badge Metrics Header */}
      <div
        className={`p-4 rounded-3xl border flex items-center justify-between gap-3 flex-wrap transition-colors ${
          isLight
            ? "bg-gradient-to-r from-violet-500/10 via-indigo-500/5 to-transparent border-slate-200"
            : "bg-gradient-to-r from-violet-900/30 via-indigo-900/10 to-transparent border-slate-800"
        }`}
      >
        <div className="flex items-center gap-3">
          <div className="h-11 w-11 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center text-xl shadow-lg animate-bounce">
            🏆
          </div>
          <div>
            <h4 className={`font-display font-bold text-sm ${isLight ? "text-slate-900" : "text-white"}`}>
              Achievement Showcase
            </h4>
            <p className={`text-xs ${isLight ? "text-slate-600" : "text-slate-400"}`}>
              Unlocked <strong>{data.earned_count}</strong> of <strong>{data.total_available}</strong> unique rewards
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`px-3 py-1 rounded-xl text-xs font-mono font-bold border ${
              isLight ? "bg-white border-slate-200 text-violet-600" : "bg-slate-900 border-slate-800 text-violet-300"
            }`}
          >
            ⚡ +{data.total_badge_xp} Bonus XP Earned
          </span>
        </div>
      </div>

      {/* Rarity Filter Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {["all", "unlocked", "common", "rare", "epic", "legendary", "mythic"].map((r) => (
          <button
            key={r}
            onClick={() => setFilterRarity(r)}
            className={`px-3 py-1 rounded-full text-[11px] font-bold capitalize transition-all cursor-pointer shrink-0 ${
              filterRarity === r
                ? "bg-violet-600 text-white shadow-md"
                : isLight
                ? "bg-slate-100 text-slate-600 hover:bg-slate-200"
                : "bg-[#121829] text-slate-400 hover:text-slate-200 border border-slate-800"
            }`}
          >
            {r === "all" ? "All Badges" : r === "unlocked" ? "Unlocked ✓" : r}
          </button>
        ))}
      </div>

      {/* Badges Grid */}
      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div
              key={i}
              className={`h-36 rounded-3xl animate-pulse ${isLight ? "bg-slate-200" : "bg-slate-800/60"}`}
            />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 max-h-[380px] overflow-y-auto pr-1">
          {filteredBadges.map((badge) => {
            const style = RARITY_THEMES[badge.rarity] || RARITY_THEMES.common;
            const isUnlocked = badge.is_unlocked;

            return (
              <div
                key={badge.id}
                onClick={() => setSelectedBadge(badge)}
                className={`relative group rounded-3xl p-4 border transition-all duration-300 cursor-pointer overflow-hidden ${
                  isUnlocked
                    ? `${style.border} ${style.glow} hover:scale-[1.03] active:scale-98 ${
                        isLight ? "bg-white" : "bg-[#101524]"
                      }`
                    : `opacity-55 grayscale hover:grayscale-0 hover:opacity-90 ${
                        isLight ? "bg-slate-50 border-slate-200" : "bg-[#090D18] border-slate-800"
                      }`
                }`}
              >
                {/* Background holographic glow gradient */}
                {isUnlocked && (
                  <div
                    className={`absolute inset-0 bg-gradient-to-br ${style.gradient} opacity-50 group-hover:opacity-100 transition-opacity`}
                  />
                )}

                {/* Shimmer light sweep animation */}
                {isUnlocked && (
                  <div className="absolute -inset-full bg-gradient-to-r from-transparent via-white/10 to-transparent transform -rotate-45 group-hover:translate-x-full duration-1000 transition-transform pointer-events-none" />
                )}

                <div className="relative z-10 flex flex-col h-full justify-between space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    {/* Animated Icon Avatar */}
                    <div
                      className={`h-12 w-12 rounded-2xl flex items-center justify-center text-2xl transition-transform duration-300 group-hover:scale-110 group-hover:rotate-6 shadow-inner ${
                        isUnlocked
                          ? `${style.bg} border ${style.border}`
                          : isLight
                          ? "bg-slate-200 text-slate-400"
                          : "bg-slate-800 text-slate-500"
                      }`}
                    >
                      <span>{badge.icon}</span>
                    </div>

                    <div className="text-right">
                      <span
                        className={`text-[9px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${style.bg} ${style.border} ${style.text}`}
                      >
                        {badge.rarity}
                      </span>
                      <p className="text-[10px] font-mono text-amber-500 font-bold mt-1">
                        +{badge.xp_reward} XP
                      </p>
                    </div>
                  </div>

                  <div>
                    <h5
                      className={`font-display font-bold text-xs truncate ${
                        isLight ? "text-slate-900" : "text-white"
                      }`}
                    >
                      {badge.title}
                    </h5>
                    <p
                      className={`text-[11px] leading-tight mt-1 line-clamp-2 ${
                        isLight ? "text-slate-600" : "text-slate-400"
                      }`}
                    >
                      {badge.description}
                    </p>
                  </div>

                  <div className="pt-2 border-t border-slate-200/50 dark:border-slate-800/80 flex items-center justify-between text-[10px]">
                    <span className="font-mono text-slate-400 truncate">{badge.category}</span>
                    <span
                      className={`font-bold ${
                        isUnlocked ? "text-emerald-500" : "text-slate-400"
                      }`}
                    >
                      {isUnlocked ? "✓ Unlocked" : "🔒 Locked"}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
