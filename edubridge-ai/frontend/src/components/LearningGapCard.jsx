const SEVERITY_STYLE = {
  high: { badge: "bg-rose/15 text-rose border-rose/30", label: "High severity" },
  medium: { badge: "bg-amber/15 text-amber border-amber/30", label: "Medium severity" },
  low: { badge: "bg-cyan/15 text-cyan border-cyan/30", label: "Low severity" },
};

export default function LearningGapCard({ gap, onReview }) {
  const s = SEVERITY_STYLE[gap.severity] || SEVERITY_STYLE.medium;
  return (
    <div className="rounded-xl border border-amber/20 bg-amber/[0.04] p-4 animate-floatUp">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-amber">⚠️</span>
            <p className="font-display font-semibold text-sm text-ink">{gap.topic}</p>
          </div>
          <p className="text-xs text-ink-muted">
            Gap: <span className="text-ink font-medium">{gap.concept}</span>
          </p>
        </div>
        <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border shrink-0 ${s.badge}`}>{s.label}</span>
      </div>
      <p className="text-xs text-ink-faint mt-2 leading-relaxed">Evidence: {gap.evidence}</p>
      {onReview && (
        <button
          onClick={onReview}
          className="mt-3 text-xs font-semibold text-violet-glow hover:text-violet flex items-center gap-1"
        >
          Review now
          <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.5">
            <path d="M5 12h14M13 6l6 6-6 6" />
          </svg>
        </button>
      )}
    </div>
  );
}
