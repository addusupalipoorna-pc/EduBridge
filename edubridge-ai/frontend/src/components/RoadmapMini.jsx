import { useNavigate } from "react-router-dom";
import { useEffect, useRef } from "react";

const STATUS_CONFIG = {
  completed: {
    ringColor: "#2DD4E8",
    fillColor: "#071620",
    glowClass: "shadow-nodeCyanGlow",
    trackColor: "linear-gradient(90deg, #2DD4E8, #8B6BFF)",
    icon: "check",
    label: null,
    pulseColor: "rgba(45,212,232,0.4)",
  },
  current: {
    ringColor: "#8B6BFF",
    fillColor: "#0E0B24",
    glowClass: "shadow-nodeGlow",
    trackColor: "linear-gradient(90deg, #8B6BFF 50%, #2a3356 50%)",
    icon: "dot",
    label: "Current",
    pulseColor: "rgba(139,107,255,0.45)",
  },
  gap: {
    ringColor: "#F5A623",
    fillColor: "#1A1006",
    glowClass: "shadow-nodeAmberGlow",
    trackColor: "#2a3356",
    icon: "warn",
    label: "Gap",
    pulseColor: "rgba(245,166,35,0.4)",
  },
  locked: {
    ringColor: "#2A3356",
    fillColor: "#0D1220",
    glowClass: "",
    trackColor: "#1D2540",
    icon: "lock",
    label: null,
    pulseColor: null,
  },
};

export default function RoadmapMini({ nodes = [], compact = false }) {
  const navigate = useNavigate();
  const svgRef = useRef(null);

  if (!nodes.length) return null;

  return (
    <div className={`relative overflow-x-auto pb-4 ${compact ? "" : "pt-3"}`}>
      {/* SVG flowing connection lines */}
      <svg
        ref={svgRef}
        className="absolute top-0 left-0 w-full pointer-events-none"
        style={{ height: compact ? "80px" : "120px" }}
        preserveAspectRatio="none"
      />

      <div className="flex items-center gap-0 min-w-max relative">
        {nodes.map((node, i) => {
          const cfg = STATUS_CONFIG[node.status] || STATUS_CONFIG.locked;
          const clickable = node.status !== "locked";
          const isCompleted = node.status === "completed";
          const isCurrent = node.status === "current";

          return (
            <div key={node.topic_id} className="flex items-center shrink-0">
              {/* Node */}
              <button
                disabled={!clickable}
                onClick={() => clickable && navigate(`/learn/${node.topic_id}`)}
                className={`group relative flex flex-col items-center gap-2 px-3 ${clickable ? "cursor-pointer" : "cursor-not-allowed"}`}
                title={node.title}
              >
                {/* Outer ripple ring for active/completed */}
                {(isCompleted || isCurrent) && (
                  <span
                    className="absolute rounded-full animate-pulseGlow pointer-events-none"
                    style={{
                      inset: "-8px",
                      border: `1.5px solid ${cfg.ringColor}`,
                      opacity: 0.5,
                    }}
                  />
                )}

                {/* Second ripple ring for current node */}
                {isCurrent && (
                  <span
                    className="absolute rounded-full pointer-events-none"
                    style={{
                      inset: "-16px",
                      border: `1px solid ${cfg.ringColor}`,
                      opacity: 0.2,
                      animation: "ripple-ring 2s ease-out infinite 0.5s",
                    }}
                  />
                )}

                {/* Node circle */}
                <div
                  className={`relative h-14 w-14 rounded-full flex items-center justify-center border-2 transition-all duration-300 ${cfg.glowClass} ${
                    clickable ? "group-hover:scale-110" : "opacity-60"
                  }`}
                  style={{
                    borderColor: cfg.ringColor,
                    background: cfg.fillColor,
                    boxShadow: isCurrent
                      ? `0 0 0 3px ${cfg.pulseColor}, 0 0 30px ${cfg.pulseColor}, 0 0 60px ${cfg.pulseColor}`
                      : isCompleted
                      ? `0 0 0 2px ${cfg.pulseColor}, 0 0 20px ${cfg.pulseColor}`
                      : undefined,
                  }}
                >
                  {/* Spinning conic gradient ring for completed */}
                  {isCompleted && (
                    <span
                      className="absolute inset-[-3px] rounded-full pointer-events-none"
                      style={{
                        background: "conic-gradient(from 0deg, #2DD4E8, #8B6BFF, #2DD4E8)",
                        mask: "radial-gradient(circle at center, transparent 44%, black 46%)",
                        WebkitMask: "radial-gradient(circle at center, transparent 44%, black 46%)",
                        opacity: 0.7,
                      }}
                    />
                  )}

                  {/* Animated conic ring for current node */}
                  {isCurrent && (
                    <span
                      className="absolute inset-[-3px] rounded-full animate-spin3d pointer-events-none"
                      style={{
                        background: "conic-gradient(from 0deg, #8B6BFF, transparent, #8B6BFF)",
                        mask: "radial-gradient(circle at center, transparent 44%, black 46%)",
                        WebkitMask: "radial-gradient(circle at center, transparent 44%, black 46%)",
                        opacity: 0.85,
                        animationDuration: "4s",
                      }}
                    />
                  )}

                  <NodeIcon type={cfg.icon} color={cfg.ringColor} />

                  {/* Particle dots floating from current node */}
                  {isCurrent && [0, 1, 2].map((k) => (
                    <span
                      key={k}
                      className="absolute rounded-full pointer-events-none"
                      style={{
                        width: 4,
                        height: 4,
                        background: cfg.ringColor,
                        left: `${30 + k * 20}%`,
                        bottom: "100%",
                        animation: `particle-rise 2s ease-out ${k * 0.7}s infinite`,
                      }}
                    />
                  ))}
                </div>

                {/* Label */}
                <span
                  className={`text-[11px] font-medium max-w-[80px] text-center leading-tight transition-colors ${
                    node.status === "locked" ? "text-ink-faint" : "text-ink-muted group-hover:text-ink"
                  }`}
                >
                  {node.title}
                </span>

                {/* Status badge */}
                {cfg.label && (
                  <span
                    className="text-[9px] uppercase tracking-widest font-bold px-2 py-0.5 rounded-full"
                    style={{
                      color: cfg.ringColor,
                      background: `${cfg.ringColor}18`,
                      border: `1px solid ${cfg.ringColor}40`,
                    }}
                  >
                    {cfg.label}
                  </span>
                )}
              </button>

              {/* Animated connector between nodes */}
              {i < nodes.length - 1 && (
                <ConnectorLine
                  fromStatus={node.status}
                  toStatus={nodes[i + 1].status}
                  compact={compact}
                />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ConnectorLine({ fromStatus, toStatus, compact }) {
  const isActive = fromStatus === "completed";
  const width = compact ? 32 : 48;

  return (
    <svg
      width={width}
      height={compact ? 16 : 20}
      viewBox={`0 0 ${width} 20`}
      className="-mt-8 shrink-0"
      style={{ overflow: "visible" }}
    >
      {/* Base track */}
      <line
        x1="0" y1="10" x2={width} y2="10"
        stroke="#1D2540"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      {/* Animated flowing overlay */}
      {isActive && (
        <>
          <line
            x1="0" y1="10" x2={width} y2="10"
            stroke="url(#lineGrad)"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          {/* Animated dots flowing along the line */}
          <circle r="3" fill="#2DD4E8" opacity="0.9">
            <animateMotion
              dur="1.5s"
              repeatCount="indefinite"
              path={`M0,10 L${width},10`}
            />
          </circle>
          <circle r="2" fill="#8B6BFF" opacity="0.7">
            <animateMotion
              dur="1.5s"
              begin="0.5s"
              repeatCount="indefinite"
              path={`M0,10 L${width},10`}
            />
          </circle>
        </>
      )}
      <defs>
        <linearGradient id="lineGrad" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#2DD4E8" />
          <stop offset="100%" stopColor="#8B6BFF" />
        </linearGradient>
      </defs>
    </svg>
  );
}

function NodeIcon({ type, color }) {
  if (type === "check")
    return (
      <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke={color} strokeWidth="2.5">
        <path d="M5 13l4 4L19 7" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  if (type === "lock")
    return (
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke={color} strokeWidth="2">
        <rect x="5" y="11" width="14" height="9" rx="2" />
        <path d="M8 11V8a4 4 0 0 1 8 0v3" />
      </svg>
    );
  if (type === "warn")
    return (
      <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke={color} strokeWidth="2.2">
        <path d="M12 9v4" strokeLinecap="round" />
        <circle cx="12" cy="16.5" r="0.6" fill={color} stroke="none" />
        <path d="M10.3 3.9 2.9 17a2 2 0 0 0 1.7 3h14.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" />
      </svg>
    );
  // dot (current)
  return (
    <span
      className="h-4 w-4 rounded-full animate-pulseGlow"
      style={{ background: color, boxShadow: `0 0 10px ${color}` }}
    />
  );
}
