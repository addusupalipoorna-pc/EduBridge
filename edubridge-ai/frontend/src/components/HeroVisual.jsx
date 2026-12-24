import { useState, useEffect, useRef } from "react";

// ─── Phase machine for the Live AI Simulation ─────────────────────────────────
const PHASES = [
  { id: "initial",    dur: 2200 },  // show gap at 42%
  { id: "analyzing",  dur: 800  },  // AI dots
  { id: "retrieving", dur: 900  },  // source retrieval
  { id: "explaining", dur: 1400 },  // recommendation streams in
  { id: "improving",  dur: 1000 },  // bar fills to 82%
  { id: "resolved",   dur: 2000 },  // gap resolved badge
  { id: "reset",      dur: 500  },  // brief blank before loop
];

function TypingDots() {
  return (
    <div className="flex gap-1 items-center">
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="h-1.5 w-1.5 rounded-full bg-violet"
          style={{ animation: `typingDot 1s ${i * 0.18}s ease-in-out infinite` }}
        />
      ))}
    </div>
  );
}

export default function HeroVisual() {
  const [activeTab, setActiveTab] = useState("video"); // "video" | "simulation"
  const [phaseIdx, setPhaseIdx] = useState(0);
  const [understanding, setUnderstanding] = useState(42);
  const [resolved, setResolved] = useState(false);
  const videoRef = useRef(null);

  const phase = PHASES[phaseIdx].id;

  // Advance phases for simulation
  useEffect(() => {
    const t = setTimeout(
      () => setPhaseIdx((i) => (i + 1) % PHASES.length),
      PHASES[phaseIdx].dur
    );
    return () => clearTimeout(t);
  }, [phaseIdx]);

  // Animate understanding bar during "improving"
  useEffect(() => {
    if (phase === "improving") {
      setResolved(false);
      let v = 42;
      const interval = setInterval(() => {
        v += 2;
        setUnderstanding(v);
        if (v >= 82) clearInterval(interval);
      }, 20);
      return () => clearInterval(interval);
    }
    if (phase === "resolved") setResolved(true);
    if (phase === "reset")    { setUnderstanding(42); setResolved(false); }
  }, [phase]);

  // Ensure video plays smoothly
  useEffect(() => {
    const p = videoRef.current?.play?.();
    if (p && typeof p.catch === "function") {
      p.catch(() => {});
    }
  }, [activeTab]);

  const showGap    = !resolved && phase !== "reset";
  const showRec    = ["explaining", "improving"].includes(phase);

  const understandingColor =
    resolved || understanding >= 75 ? "#3DDC97"
    : understanding >= 55           ? "#F5A623"
    :                                  "#F14668";

  return (
    <div className="relative w-full">
      {/* Background glow */}
      <div
        className="absolute -inset-6 rounded-3xl pointer-events-none"
        style={{
          background:
            "radial-gradient(ellipse 85% 70% at 55% 50%, rgba(139,107,255,0.18), rgba(45,212,232,0.1) 40%, transparent 70%)",
        }}
      />

      {/* ── Main Frame ── */}
      <div
        className="relative rounded-2xl overflow-hidden border border-border/70 shadow-2xl backdrop-blur-xl"
        style={{
          background: "linear-gradient(160deg, #0F1526 0%, #080B14 100%)",
          boxShadow:
            "0 24px 64px rgba(0,0,0,0.65), 0 0 0 1px rgba(139,107,255,0.15), inset 0 1px 0 rgba(255,255,255,0.06)",
        }}
      >
        {/* Header with Switcher Tabs */}
        <div
          className="flex items-center justify-between px-4 sm:px-5 py-3 border-b border-border/50"
          style={{ background: "rgba(255,255,255,0.03)" }}
        >
          {/* Window dots + title */}
          <div className="flex items-center gap-2.5">
            <div className="flex gap-1.5 items-center">
              <span className="w-2.5 h-2.5 rounded-full bg-rose/80" />
              <span className="w-2.5 h-2.5 rounded-full bg-amber/80" />
              <span className="w-2.5 h-2.5 rounded-full bg-mint/80" />
            </div>
            <span className="text-[11px] font-mono text-ink-faint ml-2 hidden sm:inline">
              edubridge.ai/intelligence
            </span>
          </div>

          {/* Tab selector */}
          <div className="flex items-center gap-1 bg-surface-raised/80 p-1 rounded-xl border border-border/60">
            <button
              onClick={() => setActiveTab("video")}
              className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all duration-200 flex items-center gap-1.5 ${
                activeTab === "video"
                  ? "bg-gradient-to-r from-violet to-cyan text-bg shadow-sm"
                  : "text-ink-muted hover:text-ink"
              }`}
            >
              <span className="text-[10px]">▶</span> Demo Animation
            </button>
            <button
              onClick={() => setActiveTab("simulation")}
              className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all duration-200 flex items-center gap-1.5 ${
                activeTab === "simulation"
                  ? "bg-gradient-to-r from-violet to-cyan text-bg shadow-sm"
                  : "text-ink-muted hover:text-ink"
              }`}
            >
              <span className="text-[10px]">⚡</span> Live Gap Flow
            </button>
          </div>
        </div>

        {/* ── View 1: Animated Video Demo with Live Intelligence Overlays ── */}
        {activeTab === "video" && (
          <div className="relative aspect-video w-full bg-bg-soft flex items-center justify-center overflow-hidden group">
            <video
              ref={videoRef}
              src="/hero-video.mp4"
              autoPlay
              loop
              muted
              playsInline
              className="w-full h-full object-cover object-center"
            />

            {/* Video gradient overlay */}
            <div className="absolute inset-0 bg-gradient-to-t from-bg via-transparent to-transparent opacity-60 pointer-events-none" />

            {/* Floating Live Telemetry Badge over Video */}
            <div className="absolute top-3 left-3 bg-surface/90 backdrop-blur-md border border-violet/30 rounded-xl px-3 py-1.5 flex items-center gap-2 shadow-lg animate-float">
              <span className="h-2 w-2 rounded-full bg-mint animate-pulseGlow" />
              <div>
                <p className="text-[9px] font-mono text-ink-faint uppercase tracking-wider">Detection Engine</p>
                <p className="text-[11px] font-bold text-ink flex items-center gap-1">
                  Active Real-Time
                </p>
              </div>
            </div>

            {/* Floating Gap Alert on Video */}
            <div className="absolute bottom-3 right-3 bg-surface/95 backdrop-blur-md border border-amber/40 rounded-xl p-2.5 shadow-xl max-w-[210px] animate-gapPulse">
              <div className="flex items-center gap-1 text-amber text-[10px] font-bold uppercase mb-0.5">
                <span>⚠</span> Gap Detected
              </div>
              <p className="text-[11px] font-semibold text-ink leading-tight">Return Values vs Print</p>
              <p className="text-[9px] text-ink-muted mt-0.5">Adapting practice questions...</p>
            </div>
          </div>
        )}

        {/* ── View 2: Detailed Interactive AI Intelligence Simulation ── */}
        {activeTab === "simulation" && (
          <div className="p-5 space-y-3.5">
            {/* Header info */}
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[9px] font-mono text-ink-faint uppercase tracking-widest leading-none mb-0.5">
                  Student Learning Intelligence
                </p>
                <p className="text-xs font-bold text-ink">Python Functions</p>
              </div>
              <div className="flex items-center gap-1.5">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    phase === "analyzing" || phase === "retrieving"
                      ? "bg-amber animate-pulse"
                      : resolved
                      ? "bg-mint animate-pulseGlow"
                      : "bg-rose animate-pulseGlow"
                  }`}
                />
                <span className="text-[9px] font-mono text-ink-faint">
                  {phase === "analyzing" || phase === "retrieving"
                    ? "Processing…"
                    : resolved
                    ? "Gap Resolved"
                    : "Gap Active"}
                </span>
              </div>
            </div>

            {/* Content Completed */}
            <div>
              <div className="flex justify-between items-center mb-1.5">
                <span className="text-[11px] text-ink-muted font-medium">Content Completed</span>
                <span className="text-[11px] font-bold text-cyan">100%</span>
              </div>
              <div className="h-1.5 rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,0.06)" }}>
                <div
                  className="h-full rounded-full"
                  style={{ width: "100%", background: "linear-gradient(90deg,#2DD4E8,#3DDC97)" }}
                />
              </div>
            </div>

            {/* Understanding */}
            <div>
              <div className="flex justify-between items-center mb-1.5">
                <span className="text-[11px] text-ink-muted font-medium">Understanding</span>
                <span
                  className="text-[11px] font-bold transition-colors duration-300"
                  style={{ color: understandingColor }}
                >
                  {understanding}%
                </span>
              </div>
              <div className="h-1.5 rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,0.06)" }}>
                <div
                  className="h-full rounded-full transition-all duration-75"
                  style={{
                    width: `${understanding}%`,
                    background:
                      resolved || understanding >= 75
                        ? "linear-gradient(90deg,#2DD4E8,#3DDC97)"
                        : understanding >= 55
                        ? "linear-gradient(90deg,#F5A623,#8B6BFF)"
                        : "linear-gradient(90deg,#F14668,#F5A623)",
                  }}
                />
              </div>
            </div>

            {/* Gap Alert */}
            {showGap && (
              <div
                className="rounded-xl p-3.5 border animate-gapPulse"
                style={{ borderColor: "rgba(245,166,35,0.28)", background: "rgba(245,166,35,0.05)" }}
              >
                <div className="flex items-center gap-1.5 mb-2">
                  <span className="text-xs text-amber">⚠</span>
                  <span className="text-[10px] font-bold tracking-wider uppercase text-amber">
                    Learning Gap Detected
                  </span>
                </div>
                <p className="text-sm font-semibold text-ink mb-1.5">Return Values</p>
                <div className="space-y-0.5">
                  <p className="text-[11px] text-ink-muted">· 6 incorrect answers</p>
                  <p className="text-[11px] text-ink-muted">· 2 repeated mistakes</p>
                </div>
              </div>
            )}

            {/* Resolved */}
            {resolved && (
              <div
                className="rounded-xl p-3.5 border animate-resolveGlow"
                style={{ borderColor: "rgba(61,220,151,0.30)", background: "rgba(61,220,151,0.06)" }}
              >
                <div className="flex items-center gap-2">
                  <span className="text-mint text-base">✓</span>
                  <span className="text-sm font-bold text-mint">GAP RESOLVED</span>
                </div>
                <p className="text-[11px] text-ink-muted mt-1">
                  Return Values — Understanding improved from 42% → 82%
                </p>
              </div>
            )}

            {/* AI Analyzing */}
            {phase === "analyzing" && (
              <div
                className="rounded-xl p-3 border border-violet/20 animate-streamIn"
                style={{ background: "rgba(139,107,255,0.05)" }}
              >
                <div className="flex items-center gap-2">
                  <TypingDots />
                  <span className="text-[11px] text-violet-glow">AI analysing learning pattern…</span>
                </div>
              </div>
            )}

            {/* Retrieving sources */}
            {phase === "retrieving" && (
              <div
                className="rounded-xl p-3 border border-cyan/20 animate-streamIn"
                style={{ background: "rgba(45,212,232,0.05)" }}
              >
                <div className="flex items-center gap-1.5 mb-2">
                  <span className="text-cyan text-xs">🔍</span>
                  <span className="text-[11px] font-semibold text-cyan">Retrieving educational sources…</span>
                </div>
                {["Open Educational Repository", "Python Docs — Functions"].map((s, i) => (
                  <div
                    key={s}
                    className="flex items-center gap-1.5 animate-slideDown"
                    style={{ animationDelay: `${i * 140}ms` }}
                  >
                    <span className="h-1 w-1 rounded-full bg-cyan/50" />
                    <span className="text-[10px] font-mono text-ink-muted">{s}</span>
                  </div>
                ))}
              </div>
            )}

            {/* AI Recommendation */}
            {showRec && (
              <div
                className="rounded-xl p-3.5 border border-violet/20 animate-streamIn"
                style={{ background: "rgba(139,107,255,0.05)" }}
              >
                <div className="flex items-center gap-1.5 mb-2">
                  <div
                    className="h-5 w-5 rounded-md flex items-center justify-center flex-shrink-0"
                    style={{ background: "linear-gradient(135deg,#8B6BFF,#2DD4E8)", fontSize: 9, color: "white" }}
                  >
                    ✦
                  </div>
                  <span className="text-[10px] font-bold uppercase tracking-wide text-violet-glow">
                    AI Recommendation
                  </span>
                </div>
                {[
                  "→ Simplified explanation",
                  "→ Telugu explanation",
                  "→ 3 targeted questions",
                ].map((r, i) => (
                  <p
                    key={r}
                    className="text-[11px] text-ink-muted animate-slideDown"
                    style={{ animationDelay: `${i * 100}ms` }}
                  >
                    {r}
                  </p>
                ))}
                <button
                  className="mt-3 w-full py-2 rounded-xl text-[11px] font-bold text-bg transition-all duration-150 hover:scale-[1.02] active:scale-95"
                  style={{ background: "linear-gradient(90deg,#8B6BFF,#2DD4E8)" }}
                >
                  Fix My Gap →
                </button>
              </div>
            )}

            {/* Phase indicator dots */}
            <div className="flex justify-center gap-1 pt-0.5">
              {PHASES.filter((p) => p.id !== "reset").map((p) => (
                <div
                  key={p.id}
                  className="h-1 rounded-full transition-all duration-300"
                  style={{
                    width: p.id === phase ? 16 : 4,
                    background: p.id === phase ? "#8B6BFF" : "rgba(255,255,255,0.12)",
                  }}
                />
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Floating accent badges */}
      <div
        className="absolute -top-3 -right-4 hidden lg:block"
        style={{ animation: "float 5s ease-in-out infinite" }}
      >
        <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl glass-panel text-[10px]">
          <span className="h-1.5 w-1.5 rounded-full bg-mint" />
          <span className="text-mint font-semibold">Grounded AI</span>
        </div>
      </div>
      <div
        className="absolute -bottom-3 -left-4 hidden lg:block"
        style={{ animation: "float 6s 1.8s ease-in-out infinite" }}
      >
        <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl glass-panel text-[10px]">
          <span className="h-1.5 w-1.5 rounded-full bg-cyan" />
          <span className="text-cyan font-semibold">తెలుగు · हिंदी · EN</span>
        </div>
      </div>
    </div>
  );
}
