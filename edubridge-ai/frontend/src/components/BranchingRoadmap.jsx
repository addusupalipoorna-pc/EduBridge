import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTheme } from "../auth/ThemeContext.jsx";
import { api } from "../api/client";

const BASE_LAYOUT = [
  { key: "Python Basics", id: "basics", topicId: "python-basics", x: 140, y: 70 },
  { key: "Variables", id: "variables", topicId: "python-variables", x: 140, y: 155 },
  { key: "Functions", id: "functions", topicId: "python-functions", x: 370, y: 200 },
  { key: "Conditions", id: "conditions", topicId: "python-conditions", x: 600, y: 70 },
  { key: "Loops", id: "loops", topicId: "python-lists-loops", x: 600, y: 150 },
  { key: "OOP", id: "oop", topicId: "python-dicts-oop", x: 600, y: 220 },
  { key: "APIs", id: "apis", topicId: "python-apis", x: 600, y: 285 },
  { key: "Projects", id: "projects", topicId: "python-projects", x: 600, y: 350 },
];

export default function BranchingRoadmap({ onNodeSelect }) {
  const navigate = useNavigate();
  const { theme } = useTheme();
  const isLight = theme === "light";

  const [zoom, setZoom] = useState(1);
  const [activeNode, setActiveNode] = useState("basics");
  const [roadmapNodes, setRoadmapNodes] = useState([]);
  const [currentProgress, setCurrentProgress] = useState(0);

  useEffect(() => {
    Promise.all([api.roadmap().catch(() => null), api.dashboard().catch(() => null)])
      .then(([rm, dash]) => {
        if (rm?.nodes) setRoadmapNodes(rm.nodes);
        if (dash?.continueLearning?.progress !== undefined) {
          setCurrentProgress(dash.continueLearning.progress);
        }
      });
  }, []);

  const nodes = BASE_LAYOUT.map((slot, idx) => {
    const dbNode = roadmapNodes.find(
      (rn) => rn.title?.toLowerCase() === slot.key.toLowerCase()
    );
    const status = dbNode?.status || (idx === 0 ? "current" : "locked");
    const badge =
      status === "completed"
        ? "Completed"
        : status === "gap"
        ? "Needs Review"
        : status === "current"
        ? `CURRENT • ${currentProgress}%`
        : "Locked";

    return {
      id: slot.id,
      title: dbNode?.title || slot.key,
      topicId: dbNode?.topic_id || slot.topicId,
      status,
      x: slot.x,
      y: slot.y,
      badge,
      progress: status === "current" ? currentProgress : status === "completed" ? 100 : 0,
    };
  });

  function handleNodeClick(node) {
    setActiveNode(node.id);
    if (onNodeSelect) onNodeSelect(node);
    if (node.status !== "locked") {
      navigate(`/learn/${node.topicId}`);
    }
  }

  function handleZoomIn() {
    setZoom((z) => Math.min(z + 0.15, 1.4));
  }

  function handleZoomOut() {
    setZoom((z) => Math.max(z - 0.15, 0.75));
  }

  function handleZoomReset() {
    setZoom(1);
  }

  return (
    <div
      className={`relative w-full rounded-3xl p-5 shadow-2xl backdrop-blur-xl overflow-hidden transition-all duration-300 border ${
        isLight
          ? "bg-white/95 border-slate-200/90 shadow-[0_10px_35px_rgba(0,0,0,0.06)]"
          : "bg-[#121829]/90 border-slate-800/80 shadow-2xl"
      }`}
    >
      {/* Top Header & Zoom Controls */}
      <div className="flex items-center justify-between mb-2 relative z-20">
        <div className="flex items-center gap-2.5">
          <span
            className={`font-mono text-xs font-bold uppercase tracking-widest ${
              isLight ? "text-slate-600" : "text-slate-400"
            }`}
          >
            ROADMAP
          </span>
          <span className="text-[10px] px-2 py-0.5 rounded-full bg-cyan-500/10 text-cyan-500 border border-cyan-500/30 font-mono font-semibold">
            Interactive Graph
          </span>
        </div>

        {/* Zoom Controls Bar */}
        <div
          className={`flex items-center gap-1.5 border rounded-xl px-2 py-1 shadow-xs transition-colors ${
            isLight
              ? "bg-slate-100 border-slate-300 text-slate-700"
              : "bg-slate-900/90 border-slate-700/60 text-slate-300"
          }`}
        >
          <span
            className={`text-[11px] font-mono flex items-center gap-1 px-1.5 ${
              isLight ? "text-slate-600" : "text-slate-400"
            }`}
          >
            <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <circle cx="11" cy="11" r="8" strokeWidth="2" />
              <path d="m21 21-4.35-4.35" strokeWidth="2" strokeLinecap="round" />
            </svg>
            Zoom canvas
          </span>
          <button
            onClick={handleZoomOut}
            title="Zoom Out"
            className={`w-6 h-6 rounded-lg flex items-center justify-center font-bold text-xs transition-colors ${
              isLight
                ? "bg-white hover:bg-slate-200 text-slate-800 border border-slate-300"
                : "bg-slate-800 hover:bg-slate-700 text-slate-300"
            }`}
          >
            −
          </button>
          <button
            onClick={handleZoomReset}
            title="Reset Zoom"
            className={`px-1.5 h-6 rounded-lg flex items-center justify-center font-mono text-[10px] transition-colors ${
              isLight
                ? "bg-white hover:bg-slate-200 text-slate-800 border border-slate-300"
                : "bg-slate-800 hover:bg-slate-700 text-slate-300"
            }`}
          >
            {Math.round(zoom * 100)}%
          </button>
          <button
            onClick={handleZoomIn}
            title="Zoom In"
            className={`w-6 h-6 rounded-lg flex items-center justify-center font-bold text-xs transition-colors ${
              isLight
                ? "bg-white hover:bg-slate-200 text-slate-800 border border-slate-300"
                : "bg-slate-800 hover:bg-slate-700 text-slate-300"
            }`}
          >
            +
          </button>
        </div>
      </div>

      {/* Graph Canvas */}
      <div className="w-full overflow-x-auto overflow-y-hidden py-4 flex justify-center scrollbar-none">
        <div
          className="relative min-w-[760px] h-[410px] transition-transform duration-200 origin-top-left"
          style={{ transform: `scale(${zoom})` }}
        >
          {/* SVG Connection Lines */}
          <svg className="absolute inset-0 w-full h-full pointer-events-none" style={{ overflow: "visible" }}>
            <defs>
              <linearGradient id="cyanTealGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#2DD4E8" stopOpacity="0.9" />
                <stop offset="100%" stopColor="#8B6BFF" stopOpacity="0.9" />
              </linearGradient>

              <linearGradient id="violetGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#8B6BFF" stopOpacity="0.9" />
                <stop offset="100%" stopColor="#2DD4E8" stopOpacity="0.9" />
              </linearGradient>

              <filter id="glowTeal" x="-20%" y="-20%" width="140%" height="140%">
                <feGaussianBlur stdDeviation="3" result="blur" />
                <feComposite in="SourceGraphic" in2="blur" operator="over" />
              </filter>
            </defs>

            {/* Left to Center Curves (Basics & Variables -> Functions) */}
            <path
              d="M 230 75 C 300 75, 300 190, 360 195"
              fill="none"
              stroke={isLight ? "#0284C7" : "#2DD4E8"}
              strokeWidth="2.5"
              strokeLinecap="round"
              opacity="0.85"
              filter="url(#glowTeal)"
            />
            <path
              d="M 220 160 C 290 160, 300 195, 360 200"
              fill="none"
              stroke={isLight ? "#0284C7" : "#2DD4E8"}
              strokeWidth="2.5"
              strokeLinecap="round"
              opacity="0.85"
              filter="url(#glowTeal)"
            />

            {/* Center to Top Right Curves (Functions -> Conditions & Loops) */}
            <path
              d="M 470 195 C 530 190, 520 75, 590 75"
              fill="none"
              stroke={isLight ? "#0284C7" : "#2DD4E8"}
              strokeWidth="2.5"
              strokeLinecap="round"
              opacity="0.85"
              filter="url(#glowTeal)"
            />
            <path
              d="M 470 200 C 530 200, 530 155, 590 155"
              fill="none"
              stroke={isLight ? "#0284C7" : "#2DD4E8"}
              strokeWidth="2.5"
              strokeLinecap="round"
              opacity="0.85"
              filter="url(#glowTeal)"
            />

            {/* Center to Bottom Right Curves (Functions -> OOP, APIs, Projects) */}
            <path
              d="M 470 205 C 520 205, 530 225, 590 225"
              fill="none"
              stroke={isLight ? "#94A3B8" : "#334155"}
              strokeWidth="2"
              strokeLinecap="round"
              strokeDasharray="4 4"
              opacity={isLight ? "0.8" : "0.6"}
            />
            <path
              d="M 470 205 C 520 205, 530 290, 590 290"
              fill="none"
              stroke={isLight ? "#94A3B8" : "#334155"}
              strokeWidth="2"
              strokeLinecap="round"
              strokeDasharray="4 4"
              opacity={isLight ? "0.8" : "0.6"}
            />
            <path
              d="M 470 205 C 520 205, 530 355, 590 355"
              fill="none"
              stroke={isLight ? "#94A3B8" : "#334155"}
              strokeWidth="2"
              strokeLinecap="round"
              strokeDasharray="4 4"
              opacity={isLight ? "0.8" : "0.6"}
            />
          </svg>

          {/* Render Nodes */}
          {nodes.map((node) => {
            const isCompleted = node.status === "completed";
            const isCurrent = node.status === "current";
            const isLocked = node.status === "locked";

            return (
              <div
                key={node.id}
                onClick={() => handleNodeClick(node)}
                style={{
                  left: `${node.x}px`,
                  top: `${node.y}px`,
                  transform: "translate(-50%, -50%)",
                }}
                className={`absolute cursor-pointer transition-all duration-300 group z-10 select-none ${
                  isCurrent ? "scale-105 z-20" : "hover:scale-105"
                }`}
              >
                {/* Completed Node Style */}
                {isCompleted && (
                  <div
                    className={`flex items-center gap-2.5 px-4 py-2 rounded-2xl border-2 transition-all ${
                      isLight
                        ? "bg-emerald-50/95 border-emerald-500 text-emerald-950 shadow-[0_2px_12px_rgba(16,185,129,0.25)] hover:shadow-[0_4px_20px_rgba(16,185,129,0.4)]"
                        : "bg-[#091B24] border-[#2DD4E8] text-white shadow-[0_0_20px_rgba(45,212,232,0.4)] hover:shadow-[0_0_30px_rgba(45,212,232,0.7)]"
                    }`}
                  >
                    <div
                      className={`h-5 w-5 rounded-full flex items-center justify-center font-bold text-xs shrink-0 ${
                        isLight ? "bg-emerald-500 text-white" : "bg-[#2DD4E8] text-[#071620]"
                      }`}
                    >
                      ✓
                    </div>
                    <span
                      className={`font-bold text-xs tracking-tight whitespace-nowrap ${
                        isLight ? "text-slate-800" : "text-slate-100"
                      }`}
                    >
                      {node.title}
                    </span>
                  </div>
                )}

                {/* Current Active Node Style */}
                {isCurrent && (
                  <div className="relative flex flex-col items-center">
                    {/* Breathing Outer Aura */}
                    <div
                      className="absolute -inset-2 rounded-3xl animate-pulse pointer-events-none opacity-80"
                      style={{
                        background: isLight
                          ? "radial-gradient(circle, rgba(139,107,255,0.4) 0%, rgba(45,212,232,0.2) 70%, transparent 100%)"
                          : "radial-gradient(circle, rgba(139,107,255,0.6) 0%, rgba(45,212,232,0.3) 70%, transparent 100%)",
                        filter: "blur(10px)",
                      }}
                    />
                    <div
                      className={`relative flex items-center gap-3 px-5 py-3 rounded-2xl border-2 transition-all ${
                        isLight
                          ? "bg-gradient-to-r from-violet-600 to-indigo-600 border-violet-400 text-white shadow-[0_6px_25px_rgba(124,58,237,0.35)]"
                          : "bg-[#1E143C] border-[#8B6BFF] text-white shadow-[0_0_30px_rgba(139,107,255,0.7),0_0_60px_rgba(45,212,232,0.3)]"
                      }`}
                    >
                      <div
                        className={`h-5 w-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                          isLight
                            ? "border-white/80 bg-violet-900"
                            : "border-[#8B6BFF] bg-[#0E0B24]"
                        }`}
                      >
                        <span className="h-2.5 w-2.5 rounded-full bg-cyan-300 animate-ping" />
                      </div>
                      <span className="font-bold text-sm text-white tracking-tight whitespace-nowrap">
                        {node.title}
                      </span>
                    </div>
                    {/* Sub-label badge */}
                    <div
                      className={`mt-2 text-[10px] font-mono font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full shadow-xs ${
                        isLight
                          ? "bg-violet-100 text-violet-800 border border-violet-300"
                          : "bg-violet-950/80 text-violet-300 border border-violet-700/50"
                      }`}
                    >
                      {node.badge}
                    </div>
                  </div>
                )}

                {/* Locked Node Style */}
                {isLocked && (
                  <div
                    className={`flex items-center gap-2 px-3.5 py-2 rounded-2xl border shadow-sm transition-all ${
                      isLight
                        ? "bg-slate-100/90 border-slate-300 text-slate-600 hover:border-slate-400 hover:bg-slate-200/90"
                        : "bg-[#0F1422]/90 border-slate-800 text-slate-400 opacity-80 hover:opacity-100 hover:border-slate-700"
                    }`}
                  >
                    <svg className="w-3.5 h-3.5 text-slate-400" fill="currentColor" viewBox="0 0 24 24">
                      <path fillRule="evenodd" clipRule="evenodd" d="M12 1.5a5.25 5.25 0 00-5.25 5.25v3a3 3 0 00-3 3v6.75a3 3 0 003 3h10.5a3 3 0 003-3V12.75a3 3 0 00-3-3v-3A5.25 5.25 0 0012 1.5zm-3.75 5.25a3.75 3.75 0 017.5 0v3h-7.5v-3z" />
                    </svg>
                    <span
                      className={`font-semibold text-xs whitespace-nowrap ${
                        isLight ? "text-slate-700" : "text-slate-400"
                      }`}
                    >
                      {node.title}
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
