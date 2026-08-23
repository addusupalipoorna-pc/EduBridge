import { Link } from "react-router-dom";
import { useEffect, useState, useRef } from "react";
import HeroVisual from "../components/HeroVisual";

// ─── Scroll reveal hook ───────────────────────────────────────────────────────
function useInView(threshold = 0.12) {
  const ref = useRef(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    const timer = setTimeout(() => setInView(true), 400);
    if (!el) return () => clearTimeout(timer);
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setInView(true);
          observer.disconnect();
          clearTimeout(timer);
        }
      },
      { threshold }
    );
    observer.observe(el);
    return () => {
      observer.disconnect();
      clearTimeout(timer);
    };
  }, [threshold]);
  return [ref, inView];
}

// ─── Section reveal wrapper ───────────────────────────────────────────────────
function Reveal({ children, delay = 0, className = "", threshold = 0.12 }) {
  const [ref, inView] = useInView(threshold);
  return (
    <div
      ref={ref}
      className={className}
      style={{
        opacity: inView ? 1 : 0,
        transform: inView ? "translateY(0)" : "translateY(22px)",
        transition: `opacity 0.55s ease ${delay}ms, transform 0.55s ease ${delay}ms`,
      }}
    >
      {children}
    </div>
  );
}

// ─── Static particles (seeded) ────────────────────────────────────────────────
const PARTICLES = [
  { id: 0, x: 7,  y: 14, s: 2.5, c: "#8B6BFF", d: 0,   dur: 5.2 },
  { id: 1, x: 22, y: 48, s: 2,   c: "#2DD4E8", d: 1.1, dur: 6.0 },
  { id: 2, x: 38, y: 72, s: 3,   c: "#3DDC97", d: 0.5, dur: 4.8 },
  { id: 3, x: 52, y: 22, s: 2,   c: "#8B6BFF", d: 1.7, dur: 5.5 },
  { id: 4, x: 67, y: 83, s: 2.5, c: "#2DD4E8", d: 0.3, dur: 6.2 },
  { id: 5, x: 79, y: 55, s: 2,   c: "#3DDC97", d: 2.1, dur: 4.6 },
  { id: 6, x: 90, y: 30, s: 3,   c: "#8B6BFF", d: 0.9, dur: 5.8 },
  { id: 7, x: 95, y: 68, s: 2,   c: "#2DD4E8", d: 1.4, dur: 5.0 },
];

// ─── Background (Dark Theme) ──────────────────────────────────────────────────
function BackgroundFX() {
  return (
    <div className="fixed inset-0 pointer-events-none overflow-hidden" style={{ zIndex: 0 }}>
      {/* Faint grid */}
      <div
        className="absolute inset-0"
        style={{
          backgroundImage:
            "linear-gradient(rgba(139,107,255,0.028) 1px, transparent 1px), linear-gradient(90deg, rgba(139,107,255,0.028) 1px, transparent 1px)",
          backgroundSize: "52px 52px",
        }}
      />
      {/* Violet orb top-left */}
      <div
        className="absolute rounded-full"
        style={{
          top: "-10%", left: "15%", width: 520, height: 520,
          background: "radial-gradient(circle, rgba(139,107,255,0.18), transparent 68%)",
          filter: "blur(80px)",
        }}
      />
      {/* Cyan orb mid-right */}
      <div
        className="absolute rounded-full"
        style={{
          top: "35%", right: "-5%", width: 360, height: 360,
          background: "radial-gradient(circle, rgba(45,212,232,0.12), transparent 68%)",
          filter: "blur(70px)",
          animation: "float 9s ease-in-out infinite",
        }}
      />
      {/* Particles */}
      {PARTICLES.map((p) => (
        <span
          key={p.id}
          className="absolute rounded-full"
          style={{
            left: `${p.x}%`, top: `${p.y}%`,
            width: p.s, height: p.s,
            background: p.c, opacity: 0.28,
            animation: `float ${p.dur}s ${p.d}s ease-in-out infinite`,
          }}
        />
      ))}
    </div>
  );
}

// ─── Navbar ───────────────────────────────────────────────────────────────────
const NAV_LINKS = [
  { label: "Learn",        to: "/login" },
  { label: "Roadmaps",     to: "/login" },
  { label: "Practice",     to: "/login" },
  { label: "Projects",     to: "/login" },
  { label: "For Teachers", to: "/teacher" },
];
const LANGS = ["EN", "తెలుగు", "हिंदी"];

function Navbar({ scrolled, mounted, activeLang, setActiveLang }) {
  return (
    <header
      className="sticky top-0 z-50 transition-all duration-350"
      style={{
        background: scrolled ? "rgba(8,11,20,0.88)" : "rgba(8,11,20,0.30)",
        backdropFilter: scrolled ? "blur(22px) saturate(180%)" : "blur(10px)",
        borderBottom: scrolled
          ? "1px solid rgba(29,37,64,0.75)"
          : "1px solid transparent",
        boxShadow: scrolled ? "0 1px 0 rgba(139,107,255,0.04)" : "none",
      }}
    >
      <div className="max-w-7xl mx-auto flex items-center justify-between px-5 lg:px-8 h-[60px]">
        {/* Logo */}
        <div
          className={`flex items-center gap-2.5 transition-all duration-600 ${mounted ? "opacity-100" : "opacity-0 -translate-y-2"}`}
        >
          <div
            className="h-8 w-8 rounded-xl flex items-center justify-center relative flex-shrink-0"
            style={{ background: "linear-gradient(135deg,#8B6BFF,#2DD4E8)", boxShadow: "0 0 16px rgba(139,107,255,0.35)" }}
          >
            <svg viewBox="0 0 24 24" style={{ width: 14, height: 14 }} fill="white">
              <path d="M12 2.5 14 9l6.5 2-6.5 2-2 6.5-2-6.5L3.5 11 10 9l2-6.5Z" />
            </svg>
            <span className="absolute inset-0 rounded-xl animate-pulseGlow" style={{ boxShadow: "0 0 14px rgba(139,107,255,0.5)" }} />
          </div>
          <span className="font-display font-bold text-[15px] tracking-tight">
            EduBridge <span className="shimmer-text">AI</span>
          </span>
        </div>

        {/* Centre nav */}
        <nav className="hidden lg:flex items-center gap-0.5">
          {NAV_LINKS.map((l) => (
            <Link
              key={l.label}
              to={l.to}
              className="px-3.5 py-1.5 rounded-lg text-sm text-ink-muted hover:text-ink hover:bg-white/[0.05] transition-all duration-150 font-medium"
            >
              {l.label}
            </Link>
          ))}
        </nav>

        {/* Right */}
        <div
          className={`flex items-center gap-2.5 transition-all duration-600 delay-100 ${mounted ? "opacity-100" : "opacity-0 -translate-y-2"}`}
        >
          {/* Language pills */}
          <div className="hidden sm:flex items-center gap-0.5 rounded-xl px-1.5 py-1 border border-border/40" style={{ background: "rgba(15,21,38,0.6)" }}>
            {LANGS.map((l) => (
              <button
                key={l}
                onClick={() => setActiveLang(l)}
                className="px-2.5 py-1 rounded-lg text-[11px] font-medium transition-all duration-150"
                style={
                  activeLang === l
                    ? { background: "rgba(139,107,255,0.2)", color: "#A78BFA" }
                    : { color: "rgba(138,147,174,0.65)" }
                }
              >
                {l}
              </button>
            ))}
          </div>
          <Link
            to="/login"
            className="text-sm text-ink-muted hover:text-ink px-3 py-1.5 transition-colors font-medium"
          >
            Login
          </Link>
          <Link
            to="/signup"
            className="text-sm font-bold px-4 py-2 rounded-xl btn-ripple transition-all duration-200 hover:scale-[1.04] active:scale-95"
            style={{
              background: "linear-gradient(135deg,#8B6BFF,#2DD4E8)",
              color: "#080B14",
              boxShadow: "0 0 0 1px rgba(139,107,255,0.35), 0 6px 20px rgba(139,107,255,0.25)",
            }}
          >
            Get Started →
          </Link>
        </div>
      </div>
    </header>
  );
}

// ─── 1. Hero Section ──────────────────────────────────────────────────────────
const TRUST_ITEMS = [
  "Grounded AI",
  "Learning Gap Detection",
  "Adaptive Practice",
  "3 Indian Languages",
];
const LANG_DISPLAY = ["English", "తెలుగు", "हिंदी"];

function HeroSection({ mounted }) {
  return (
    <section className="relative z-10 max-w-7xl mx-auto px-5 lg:px-8 pt-16 pb-20 lg:pt-24 lg:pb-32">
      <div className="flex flex-col lg:flex-row items-center gap-14 lg:gap-10 xl:gap-16">

        {/* ── Left: headline + CTAs ── */}
        <div className="flex-1 max-w-2xl w-full">

          {/* Badge */}
          <div
            className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border mb-7"
            style={{
              borderColor: "rgba(139,107,255,0.32)",
              background: "rgba(139,107,255,0.07)",
              opacity: mounted ? 1 : 0,
              transform: mounted ? "translateY(0)" : "translateY(10px)",
              transition: "opacity 0.6s ease 80ms, transform 0.6s ease 80ms",
            }}
          >
            <span className="text-violet animate-pulseGlow">✦</span>
            <span
              className="text-[11px] font-bold tracking-widest uppercase"
              style={{ color: "#A78BFA" }}
            >
              AI that finds what you don&apos;t understand
            </span>
          </div>

          {/* Headline */}
          <h1
            className="font-display text-[2.6rem] sm:text-5xl lg:text-[3.4rem] xl:text-[3.8rem] font-bold leading-[1.04] tracking-tight mb-6"
            style={{
              opacity: mounted ? 1 : 0,
              transform: mounted ? "translateY(0)" : "translateY(18px)",
              transition: "opacity 0.7s ease 180ms, transform 0.7s ease 180ms",
            }}
          >
            Don&apos;t just learn.<br />
            Know{" "}
            <span
              style={{
                background: "linear-gradient(95deg,#2DD4E8 10%,#8B6BFF 90%)",
                WebkitBackgroundClip: "text",
                WebkitTextFillColor: "transparent",
                backgroundClip: "text",
              }}
            >
              what you don&apos;t
            </span>
            <br />understand.
          </h1>

          {/* Description */}
          <p
            className="text-base sm:text-lg text-ink-muted max-w-xl leading-relaxed mb-9"
            style={{
              opacity: mounted ? 1 : 0,
              transform: mounted ? "translateY(0)" : "translateY(14px)",
              transition: "opacity 0.7s ease 280ms, transform 0.7s ease 280ms",
            }}
          >
            EduBridge AI detects learning gaps from real student performance,
            retrieves trusted educational knowledge, explains concepts at the
            right level and language, and adapts practice until the student
            achieves mastery.
          </p>

          {/* CTAs */}
          <div
            className="flex flex-col sm:flex-row items-start sm:items-center gap-3 mb-8"
            style={{
              opacity: mounted ? 1 : 0,
              transform: mounted ? "translateY(0)" : "translateY(12px)",
              transition: "opacity 0.7s ease 380ms, transform 0.7s ease 380ms",
            }}
          >
            <Link
              to="/signup"
              className="w-full sm:w-auto px-8 py-3.5 rounded-xl text-sm font-bold btn-ripple transition-all duration-200 hover:scale-[1.04] active:scale-95 text-center"
              style={{
                background: "linear-gradient(135deg,#8B6BFF,#2DD4E8)",
                color: "#080B14",
                boxShadow:
                  "0 0 0 1px rgba(139,107,255,0.4), 0 10px 28px rgba(139,107,255,0.32)",
              }}
            >
              Start Learning →
            </Link>
            <button
              onClick={() =>
                document.getElementById("how-it-thinks")?.scrollIntoView({ behavior: "smooth" })
              }
              className="w-full sm:w-auto px-8 py-3.5 rounded-xl text-sm font-semibold border border-border text-ink transition-all duration-200 hover:bg-white/[0.04] hover:border-violet/40 text-center"
            >
              See How It Works
            </button>
          </div>

          {/* Trust indicators */}
          <div
            className="flex flex-wrap items-center gap-x-5 gap-y-2 mb-5"
            style={{
              opacity: mounted ? 1 : 0,
              transition: "opacity 0.7s ease 480ms",
            }}
          >
            {TRUST_ITEMS.map((t) => (
              <span key={t} className="flex items-center gap-1.5 text-xs text-ink-muted">
                <span className="text-mint font-bold">✓</span>
                {t}
              </span>
            ))}
          </div>

          {/* Languages */}
          <div
            className="flex items-center gap-2"
            style={{
              opacity: mounted ? 1 : 0,
              transition: "opacity 0.7s ease 560ms",
            }}
          >
            <span className="text-xs text-ink-faint">Languages:</span>
            {LANG_DISPLAY.map((l, i) => (
              <span key={l} className="flex items-center">
                <span className="text-xs text-ink-muted font-medium">{l}</span>
                {i < LANG_DISPLAY.length - 1 && (
                  <span className="text-ink-faint mx-2 text-xs">|</span>
                )}
              </span>
            ))}
          </div>
        </div>

        {/* ── Right: animated panel with video + simulation ── */}
        <div
          className="flex-1 w-full max-w-sm sm:max-w-md lg:max-w-[440px] xl:max-w-[480px]"
          style={{
            opacity: mounted ? 1 : 0,
            transform: mounted ? "translateX(0) scale(1)" : "translateX(28px) scale(0.96)",
            transition: "opacity 0.9s ease 320ms, transform 0.9s ease 320ms",
          }}
        >
          <HeroVisual />
        </div>
      </div>
    </section>
  );
}

// ─── 2. How EduBridge Thinks ──────────────────────────────────────────────────
const HOW_STEPS = [
  { num: "01", icon: "📺", label: "LEARN",    desc: "Videos + Study Material",                       color: "#8B6BFF" },
  { num: "02", icon: "💻", label: "PRACTICE", desc: "Coding + Questions",                             color: "#2DD4E8" },
  { num: "03", icon: "🧠", label: "DETECT",   desc: "AI identifies learning gaps",                    color: "#F5A623" },
  { num: "04", icon: "🎯", label: "ADAPT",    desc: "Personalized explanation + targeted practice",   color: "#A78BFA" },
  { num: "05", icon: "🏆", label: "MASTER",   desc: "Progress + roadmap update",                      color: "#3DDC97" },
];

function HowItThinks() {
  const [ref, inView] = useInView(0.08);
  return (
    <section id="how-it-thinks" className="relative z-10 max-w-7xl mx-auto px-5 lg:px-8 py-20 lg:py-28">
      <Reveal className="text-center mb-16">
        <p className="text-[10px] font-mono text-ink-faint uppercase tracking-widest mb-3">
          The Learning Loop
        </p>
        <h2 className="font-display text-3xl sm:text-4xl font-bold text-ink mb-3">
          From confusion <span style={{ color: "#8B6BFF" }}>→</span> mastery
        </h2>
        <p className="text-ink-muted max-w-lg mx-auto text-base">
          One intelligent learning loop that adapts to the student.
        </p>
      </Reveal>

      {/* Steps */}
      <div
        ref={ref}
        className="flex flex-col lg:flex-row items-center justify-center gap-0"
      >
        {HOW_STEPS.map((step, i) => (
          <div key={step.num} className="flex flex-col lg:flex-row items-center">
            {/* Card */}
            <div
              className="flex flex-col items-center text-center px-2"
              style={{
                opacity: inView ? 1 : 0,
                transform: inView ? "translateY(0)" : "translateY(26px)",
                transition: `opacity 0.5s ease ${i * 110}ms, transform 0.5s ease ${i * 110}ms`,
              }}
            >
              <div className="relative mb-3">
                <span
                  className="absolute -top-2 -left-2 text-[9px] font-mono font-bold px-1.5 py-0.5 rounded-md z-10"
                  style={{ background: `${step.color}22`, color: step.color }}
                >
                  {step.num}
                </span>
                <div
                  className="h-16 w-16 rounded-2xl flex items-center justify-center text-[1.6rem] border border-white/8"
                  style={{
                    background: `linear-gradient(135deg, ${step.color}14, ${step.color}06)`,
                    boxShadow: inView
                      ? `0 0 0 1px ${step.color}28, 0 8px 20px rgba(0,0,0,0.28)`
                      : "none",
                    transition: `box-shadow 0.6s ease ${i * 110 + 300}ms`,
                  }}
                >
                  {step.icon}
                </div>
              </div>
              <p
                className="text-[10px] font-bold tracking-widest uppercase mb-1"
                style={{ color: step.color }}
              >
                {step.label}
              </p>
              <p className="text-[11px] text-ink-muted leading-snug max-w-[95px]">
                {step.desc}
              </p>
            </div>

            {/* Connector */}
            {i < HOW_STEPS.length - 1 && (
              <div
                style={{
                  opacity: inView ? 1 : 0,
                  transition: `opacity 0.4s ease ${i * 110 + 200}ms`,
                }}
              >
                <div className="hidden lg:flex items-center px-3 gap-1">
                  <div
                    className="h-px"
                    style={{
                      width: 28,
                      background:
                        "linear-gradient(90deg, rgba(255,255,255,0.05), rgba(255,255,255,0.18))",
                    }}
                  />
                  <span className="text-ink-faint text-base">›</span>
                  <div
                    className="h-px"
                    style={{
                      width: 28,
                      background:
                        "linear-gradient(90deg, rgba(255,255,255,0.18), rgba(255,255,255,0.05))",
                    }}
                  />
                </div>
                <div className="lg:hidden flex flex-col items-center py-2 gap-1">
                  <div
                    className="w-px"
                    style={{
                      height: 18,
                      background:
                        "linear-gradient(180deg, rgba(255,255,255,0.06), rgba(255,255,255,0.2))",
                    }}
                  />
                  <span className="text-ink-faint text-sm">↓</span>
                  <div
                    className="w-px"
                    style={{
                      height: 18,
                      background:
                        "linear-gradient(180deg, rgba(255,255,255,0.2), rgba(255,255,255,0.06))",
                    }}
                  />
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}

// ─── 3. Core Innovation ───────────────────────────────────────────────────────
const TUTOR_ACTIONS = [
  { label: "Explain Simply",      color: "#8B6BFF" },
  { label: "తెలుగులో చెప్పు",    color: "#2DD4E8" },
  { label: "Show Example",        color: "#3DDC97" },
  { label: "Practice This Gap",   color: "#F5A623" },
];

function CoreInnovation() {
  const [ref, inView] = useInView(0.08);
  return (
    <section className="relative z-10 max-w-7xl mx-auto px-5 lg:px-8 py-20">
      <Reveal className="text-center mb-14">
        <p className="text-[10px] font-mono text-ink-faint uppercase tracking-widest mb-3">
          The Real Difference
        </p>
        <h2 className="font-display text-3xl sm:text-4xl font-bold text-ink mb-3">
          Content completed{" "}
          <span style={{ color: "#F14668" }}>≠</span>{" "}
          Concept mastered.
        </h2>
        <p className="text-ink-muted max-w-xl mx-auto">
          EduBridge AI bridges the gap between what students finish and what they actually understand.
        </p>
      </Reveal>

      <div ref={ref} className="grid lg:grid-cols-2 gap-5">
        {/* Left: Student state */}
        <div
          style={{
            opacity: inView ? 1 : 0,
            transform: inView ? "translateX(0)" : "translateX(-22px)",
            transition: "opacity 0.55s ease, transform 0.55s ease",
          }}
        >
          <div
            className="rounded-2xl border border-border/60 overflow-hidden h-full"
            style={{ background: "linear-gradient(160deg,#0F1526,#080B14)" }}
          >
            <div
              className="px-5 py-4 border-b border-border/50"
              style={{ background: "rgba(255,255,255,0.025)" }}
            >
              <p className="text-[9px] font-mono text-ink-faint uppercase tracking-widest mb-0.5">
                Student Learning State
              </p>
              <p className="text-sm font-bold text-ink">Python Functions</p>
            </div>
            <div className="p-5 space-y-2.5">
              {[
                { label: "Video watched",           status: "✓", ok: true  },
                { label: "Notes completed",         status: "✓", ok: true  },
                { label: "Quiz: 3/10",              status: "✗", ok: false },
                { label: "Coding attempts: 2 errors", status: "✗", ok: false },
              ].map((item) => (
                <div
                  key={item.label}
                  className="flex items-center justify-between py-2.5 px-4 rounded-xl border"
                  style={{
                    borderColor: item.ok
                      ? "rgba(61,220,151,0.20)"
                      : "rgba(241,70,104,0.20)",
                    background: item.ok
                      ? "rgba(61,220,151,0.04)"
                      : "rgba(241,70,104,0.04)",
                  }}
                >
                  <span className="text-sm text-ink-muted">{item.label}</span>
                  <span
                    className="text-sm font-bold"
                    style={{ color: item.ok ? "#3DDC97" : "#F14668" }}
                  >
                    {item.status}
                  </span>
                </div>
              ))}

              <div
                className="mt-2 p-4 rounded-xl border animate-gapPulse"
                style={{
                  borderColor: "rgba(245,166,35,0.28)",
                  background: "rgba(245,166,35,0.05)",
                }}
              >
                <div className="flex items-center gap-1.5 mb-2">
                  <span className="text-amber text-sm">⚠</span>
                  <span className="text-[10px] font-bold uppercase tracking-wide text-amber">
                    Needs Reinforcement
                  </span>
                </div>
                <p className="text-sm font-semibold text-ink mb-1">Return values</p>
                <p className="text-xs text-ink-muted leading-relaxed">
                  Repeated confusion between <code className="text-cyan/80 font-mono text-[11px] bg-cyan/8 px-1 rounded">print()</code> and{" "}
                  <code className="text-cyan/80 font-mono text-[11px] bg-cyan/8 px-1 rounded">return</code>.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Right: AI Tutor */}
        <div
          style={{
            opacity: inView ? 1 : 0,
            transform: inView ? "translateX(0)" : "translateX(22px)",
            transition: "opacity 0.55s ease 140ms, transform 0.55s ease 140ms",
          }}
        >
          <div
            className="rounded-2xl border border-border/60 overflow-hidden h-full"
            style={{ background: "linear-gradient(160deg,#0F1526,#080B14)" }}
          >
            <div
              className="px-5 py-4 border-b border-border/50 flex items-center gap-3"
              style={{ background: "rgba(255,255,255,0.025)" }}
            >
              <div
                className="h-9 w-9 rounded-xl flex items-center justify-center flex-shrink-0"
                style={{ background: "linear-gradient(135deg,#8B6BFF,#2DD4E8)" }}
              >
                <svg viewBox="0 0 24 24" style={{ width: 15, height: 15 }} fill="white">
                  <path d="M12 2.5 14 9l6.5 2-6.5 2-2 6.5-2-6.5L3.5 11 10 9l2-6.5Z" />
                </svg>
              </div>
              <div>
                <p className="text-[9px] font-mono text-ink-faint uppercase tracking-widest">
                  EduBridge AI Tutor
                </p>
                <div className="flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-mint animate-pulseGlow" />
                  <span className="text-[11px] text-mint font-semibold">
                    Gap detected — responding
                  </span>
                </div>
              </div>
            </div>

            <div className="p-5">
              <div
                className="p-4 rounded-xl border border-violet/15 mb-4"
                style={{ background: "rgba(139,107,255,0.05)" }}
              >
                <p className="text-sm text-ink-muted leading-relaxed">
                  &ldquo;I noticed you understand function syntax, but{" "}
                  <span className="text-ink font-semibold">return values</span> may
                  need more practice. Let me help you with a focused explanation.&rdquo;
                </p>
              </div>

              <p className="text-[10px] text-ink-faint uppercase tracking-widest mb-3 font-mono">
                Actions
              </p>
              <div className="grid grid-cols-2 gap-2">
                {TUTOR_ACTIONS.map((a) => (
                  <Link
                    to="/login"
                    key={a.label}
                    className="flex items-center justify-center py-3 px-3 rounded-xl text-xs font-semibold border transition-all duration-200 hover:scale-[1.02] active:scale-95"
                    style={{
                      borderColor: `${a.color}28`,
                      background: `${a.color}08`,
                      color: a.color,
                    }}
                  >
                    {a.label}
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

// ─── 4. Grounded AI ───────────────────────────────────────────────────────────
function GroundedAI() {
  return (
    <section className="relative z-10 max-w-7xl mx-auto px-5 lg:px-8 py-20">
      <Reveal className="text-center mb-14">
        <p className="text-[10px] font-mono text-ink-faint uppercase tracking-widest mb-3">
          Trusted Knowledge
        </p>
        <h2 className="font-display text-3xl sm:text-4xl font-bold text-ink mb-3">
          AI explanations you can verify.
        </h2>
        <p className="text-ink-muted max-w-lg mx-auto">
          Every response is grounded in real educational sources — not hallucinated, always cited.
        </p>
      </Reveal>

      <Reveal className="max-w-2xl mx-auto" delay={60}>
        <div
          className="rounded-2xl border border-border/60 overflow-hidden"
          style={{ background: "linear-gradient(160deg,#0F1526,#080B14)" }}
        >
          <div className="p-6">
            <div className="flex items-center gap-3 mb-5">
              <div
                className="h-10 w-10 rounded-xl flex items-center justify-center flex-shrink-0"
                style={{ background: "linear-gradient(135deg,#8B6BFF,#2DD4E8)" }}
              >
                <svg viewBox="0 0 24 24" style={{ width: 16, height: 16 }} fill="white">
                  <path d="M12 2.5 14 9l6.5 2-6.5 2-2 6.5-2-6.5L3.5 11 10 9l2-6.5Z" />
                </svg>
              </div>
              <div>
                <p className="text-[10px] font-mono text-ink-faint">EduBridge AI</p>
                <div className="flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-mint" />
                  <span className="text-[11px] text-mint font-semibold">
                    Grounded in educational sources
                  </span>
                </div>
              </div>
            </div>

            <div
              className="p-4 rounded-xl border border-violet/15 mb-6"
              style={{ background: "rgba(139,107,255,0.05)" }}
            >
              <p className="text-sm text-ink leading-relaxed">
                &ldquo;
                <code className="text-cyan font-mono text-xs bg-cyan/8 px-1.5 py-0.5 rounded">
                  return
                </code>{" "}
                sends a value back from a function so it can be used elsewhere in your
                program. Unlike{" "}
                <code className="text-rose/80 font-mono text-xs bg-rose/8 px-1.5 py-0.5 rounded">
                  print()
                </code>{" "}
                which only displays output,{" "}
                <code className="text-cyan font-mono text-xs bg-cyan/8 px-1.5 py-0.5 rounded">
                  return
                </code>{" "}
                makes the value available for further computation.&rdquo;
              </p>
            </div>

            <div className="flex items-center gap-3 mb-4">
              <div className="flex-1 h-px bg-border/50" />
              <span className="text-[10px] text-ink-faint uppercase tracking-widest font-mono whitespace-nowrap">
                📚 Sources Used
              </span>
              <div className="flex-1 h-px bg-border/50" />
            </div>

            <div className="flex items-start gap-3 p-3.5 rounded-xl border border-border/40 hover:border-cyan/30 transition-colors duration-200 group cursor-pointer">
              <div
                className="h-9 w-9 rounded-lg flex items-center justify-center flex-shrink-0 text-base"
                style={{
                  background: "rgba(45,212,232,0.08)",
                  border: "1px solid rgba(45,212,232,0.18)",
                }}
              >
                📚
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-[9px] text-ink-faint uppercase tracking-widest font-mono mb-0.5">
                  Open Educational Resource
                </p>
                <p className="text-sm font-semibold text-ink truncate">
                  Python Functions — Return Values
                </p>
                <p className="text-[10px] text-ink-faint mt-0.5">
                  Licensed for educational use · Verified
                </p>
              </div>
              <span className="text-xs text-cyan group-hover:translate-x-0.5 transition-transform duration-150 mt-1">
                View →
              </span>
            </div>

            <p className="text-center text-[10px] text-ink-faint mt-4 font-mono">
              Never fabricated. Always cited.
            </p>
          </div>
        </div>
      </Reveal>
    </section>
  );
}

// ─── 5. Adaptive Learning ─────────────────────────────────────────────────────
const ADAPTIVE_STAGES = [
  { pct: 35, label: "Initial Performance", tag: "Beginner level", color: "#F14668" },
  { pct: 65, label: "After Gap Detection",  tag: "Targeted practice", color: "#F5A623" },
  { pct: 82, label: "After AI Adaptation",  tag: "✓ Mastery improving", color: "#3DDC97" },
];

function CircleProgress({ pct, color, inView, delay }) {
  const r = 30;
  const circ = 2 * Math.PI * r;
  return (
    <div className="relative h-[76px] w-[76px] mx-auto mb-3">
      <svg viewBox="0 0 70 70" className="w-full h-full -rotate-90">
        <circle cx="35" cy="35" r={r} fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth="5.5" />
        <circle
          cx="35" cy="35" r={r} fill="none"
          strokeWidth="5.5" stroke={color} strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={inView ? circ * (1 - pct / 100) : circ}
          style={{ transition: `stroke-dashoffset 1s ease ${delay}ms` }}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">
        <span className="text-base font-bold" style={{ color }}>{pct}%</span>
      </div>
    </div>
  );
}

function AdaptiveLearning() {
  const [ref, inView] = useInView(0.12);
  const FLOW = [
    "AI detects gap", "→", "Beginner practice", "→", "Intermediate challenge", "→", "✓ Mastery",
  ];
  return (
    <section className="relative z-10 max-w-7xl mx-auto px-5 lg:px-8 py-20">
      <Reveal className="text-center mb-14">
        <p className="text-[10px] font-mono text-ink-faint uppercase tracking-widest mb-3">
          Adaptive Practice
        </p>
        <h2 className="font-display text-3xl sm:text-4xl font-bold text-ink mb-3">
          Practice that changes with you.
        </h2>
        <p className="text-ink-muted max-w-lg mx-auto">
          As the AI detects gaps, the difficulty and focus of practice automatically adjusts.
        </p>
      </Reveal>

      <div ref={ref} className="max-w-3xl mx-auto">
        <div className="grid sm:grid-cols-3 gap-4 mb-8">
          {ADAPTIVE_STAGES.map((s, i) => (
            <div
              key={s.label}
              className="rounded-2xl border border-border/55 p-5 text-center"
              style={{
                background: "linear-gradient(160deg,#0F1526,#080B14)",
                opacity: inView ? 1 : 0,
                transform: inView ? "translateY(0)" : "translateY(22px)",
                transition: `opacity 0.5s ease ${i * 120}ms, transform 0.5s ease ${i * 120}ms`,
              }}
            >
              <CircleProgress pct={s.pct} color={s.color} inView={inView} delay={i * 180 + 350} />
              <p className="text-xs font-bold text-ink mb-1">{s.label}</p>
              <p className="text-[11px]" style={{ color: s.color }}>{s.tag}</p>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 mb-10">
          {FLOW.map((item, i) => (
            <span
              key={i}
              className="text-xs font-medium"
              style={{
                color: item === "→" ? "#2D3559"
                  : item.startsWith("✓") ? "#3DDC97"
                  : "#5B6482",
                opacity: inView ? 1 : 0,
                transition: `opacity 0.4s ease ${i * 70 + 600}ms`,
              }}
            >
              {item}
            </span>
          ))}
        </div>

        <Reveal className="text-center" delay={100}>
          <Link
            to="/signup"
            className="inline-block px-8 py-3.5 rounded-xl text-sm font-bold btn-ripple transition-all duration-200 hover:scale-[1.04] active:scale-95"
            style={{
              background: "linear-gradient(135deg,#2DD4E8,#3DDC97)",
              color: "#080B14",
              boxShadow: "0 0 0 1px rgba(45,212,232,0.35), 0 10px 28px rgba(45,212,232,0.22)",
            }}
          >
            Try Adaptive Practice →
          </Link>
        </Reveal>
      </div>
    </section>
  );
}

// ─── 6. Teacher Impact ────────────────────────────────────────────────────────
const STUDENT_GROUPS = [
  { count: 28, label: "On Track",        icon: "🟢", color: "#3DDC97", pct: 67 },
  { count: 9,  label: "Need Revision",   icon: "🟡", color: "#F5A623", pct: 21 },
  { count: 5,  label: "Need Attention",  icon: "🔴", color: "#F14668", pct: 12 },
];

function TeacherImpact() {
  const [ref, inView] = useInView(0.1);
  return (
    <section className="relative z-10 max-w-7xl mx-auto px-5 lg:px-8 py-20">
      <Reveal className="text-center mb-14">
        <p className="text-[10px] font-mono text-ink-faint uppercase tracking-widest mb-3">
          For Educators
        </p>
        <h2 className="font-display text-3xl sm:text-4xl font-bold text-ink mb-3">
          Help students before they fall behind.
        </h2>
        <p className="text-ink-muted max-w-lg mx-auto">
          AI-powered class insights with visible evidence — not unexplained predictions.
        </p>
      </Reveal>

      <div
        ref={ref}
        className="max-w-2xl mx-auto rounded-2xl border border-border/60 overflow-hidden"
        style={{
          background: "linear-gradient(160deg,#0F1526,#080B14)",
          opacity: inView ? 1 : 0,
          transform: inView ? "scale(1) translateY(0)" : "scale(0.97) translateY(18px)",
          transition: "opacity 0.55s ease, transform 0.55s ease",
        }}
      >
        <div
          className="px-5 py-4 border-b border-border/50 flex items-center justify-between"
          style={{ background: "rgba(255,255,255,0.025)" }}
        >
          <div>
            <p className="text-[9px] font-mono text-ink-faint uppercase tracking-widest">
              Class Insights
            </p>
            <p className="text-sm font-bold text-ink">42 Students</p>
          </div>
          <span
            className="text-[11px] px-2.5 py-1 rounded-lg border font-semibold"
            style={{
              borderColor: "rgba(61,220,151,0.28)",
              background: "rgba(61,220,151,0.07)",
              color: "#3DDC97",
            }}
          >
            Live
          </span>
        </div>

        <div className="p-5 space-y-4">
          <div className="grid grid-cols-3 gap-3">
            {STUDENT_GROUPS.map((g, i) => (
              <div
                key={g.label}
                className="rounded-xl p-3.5 border text-center"
                style={{
                  borderColor: `${g.color}22`,
                  background: `${g.color}07`,
                  opacity: inView ? 1 : 0,
                  transition: `opacity 0.4s ease ${i * 90 + 220}ms`,
                }}
              >
                <div className="text-xl mb-1">{g.icon}</div>
                <p className="text-xl font-bold" style={{ color: g.color }}>{g.count}</p>
                <p className="text-[10px] text-ink-muted leading-snug">{g.label}</p>
              </div>
            ))}
          </div>

          <div
            className="p-4 rounded-xl border border-amber/20"
            style={{ background: "rgba(245,166,35,0.05)" }}
          >
            <div className="flex items-center gap-1.5 mb-3">
              <span className="text-amber text-sm">⚠</span>
              <span className="text-[10px] font-bold uppercase tracking-wide text-amber">
                Top Learning Gap
              </span>
            </div>
            <div className="flex items-center justify-between mb-3">
              <p className="text-sm font-semibold text-ink">Python Functions</p>
              <span
                className="text-[11px] px-2.5 py-0.5 rounded-full font-semibold"
                style={{ background: "rgba(241,70,104,0.12)", color: "#F14668" }}
              >
                12 students struggling
              </span>
            </div>

            <div
              className="p-3.5 rounded-xl border border-violet/15 mb-3"
              style={{ background: "rgba(139,107,255,0.05)" }}
            >
              <div className="flex items-center gap-1.5 mb-1.5">
                <span className="text-violet text-xs">✦</span>
                <span className="text-[11px] font-semibold text-violet-glow">
                  AI Recommendation
                </span>
              </div>
              <p className="text-xs text-ink-muted mb-1">
                &ldquo;Assign targeted revision on return values.&rdquo;
              </p>
              <p className="text-[10px] text-ink-faint">
                Evidence: 12 students with repeated incorrect answers on return value questions.
              </p>
            </div>

            <div className="flex gap-2">
              <Link
                to="/teacher"
                className="flex-1 py-2.5 rounded-xl text-xs font-semibold text-center border border-border text-ink hover:bg-white/[0.04] transition-all duration-150"
              >
                View Students
              </Link>
              <Link
                to="/teacher"
                className="flex-1 py-2.5 rounded-xl text-xs font-semibold text-center transition-all duration-150 hover:scale-[1.02] active:scale-95"
                style={{
                  background: "linear-gradient(135deg,#8B6BFF,#2DD4E8)",
                  color: "#080B14",
                }}
              >
                Assign Revision
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

// ─── 7. Roadmap Preview ───────────────────────────────────────────────────────
const ROADMAP_NODES = [
  { label: "Python Basics", state: "done" },
  { label: "Functions",     state: "done" },
  { label: "OOP",           state: "active", progress: 78 },
  { label: "APIs",          state: "locked" },
  { label: "Projects",      state: "locked" },
];

function RoadmapPreview() {
  const [ref, inView] = useInView(0.1);
  return (
    <section className="relative z-10 max-w-7xl mx-auto px-5 lg:px-8 py-20">
      <Reveal className="text-center mb-14">
        <p className="text-[10px] font-mono text-ink-faint uppercase tracking-widest mb-3">
          Your Learning Path
        </p>
        <h2 className="font-display text-3xl sm:text-4xl font-bold text-ink mb-3">
          See exactly where you&apos;re headed.
        </h2>
        <p className="text-ink-muted max-w-lg mx-auto">
          A structured roadmap that updates in real time as you master each concept.
        </p>
      </Reveal>

      <div
        ref={ref}
        className="max-w-sm mx-auto rounded-2xl border border-border/60 overflow-hidden"
        style={{
          background: "linear-gradient(160deg,#0F1526,#080B14)",
          opacity: inView ? 1 : 0,
          transform: inView ? "translateY(0)" : "translateY(22px)",
          transition: "opacity 0.55s ease, transform 0.55s ease",
        }}
      >
        <div
          className="px-5 py-4 border-b border-border/50"
          style={{ background: "rgba(255,255,255,0.025)" }}
        >
          <p className="text-[9px] font-mono text-ink-faint uppercase tracking-widest mb-0.5">
            Python Learning Path
          </p>
          <p className="text-sm font-bold text-ink">Your Roadmap</p>
        </div>

        <div className="px-5 py-4">
          {ROADMAP_NODES.map((node, i) => (
            <div key={node.label}>
              <div
                className="flex items-center gap-4 py-2.5"
                style={{
                  opacity: inView ? 1 : 0,
                  transition: `opacity 0.4s ease ${i * 100 + 200}ms`,
                }}
              >
                <div className="flex flex-col items-center flex-shrink-0" style={{ width: 34 }}>
                  {i > 0 && (
                    <div
                      className="w-0.5 rounded-full mb-0.5"
                      style={{
                        height: 12,
                        background:
                          i <= 2
                            ? "linear-gradient(180deg,rgba(45,212,232,0.7),rgba(139,107,255,0.5))"
                            : "rgba(255,255,255,0.07)",
                      }}
                    />
                  )}
                  {node.state === "done" ? (
                    <div
                      className="h-8 w-8 rounded-full flex items-center justify-center text-sm font-bold text-bg flex-shrink-0"
                      style={{
                        background: "linear-gradient(135deg,#2DD4E8,#3DDC97)",
                        boxShadow: "0 0 0 2px rgba(45,212,232,0.22), 0 0 12px rgba(45,212,232,0.18)",
                      }}
                    >
                      ✓
                    </div>
                  ) : node.state === "active" ? (
                    <div className="relative flex-shrink-0">
                      <div
                        className="h-8 w-8 rounded-full flex items-center justify-center"
                        style={{
                          background: "linear-gradient(135deg,#8B6BFF,#A78BFA)",
                          animation: "nodePulse 2s ease-in-out infinite",
                        }}
                      >
                        <span className="h-2.5 w-2.5 rounded-full bg-white/90" />
                      </div>
                      <span
                        className="absolute -top-1 -right-2 text-[8px] font-bold px-1 rounded leading-tight"
                        style={{ background: "#8B6BFF", color: "white" }}
                      >
                        NOW
                      </span>
                    </div>
                  ) : (
                    <div
                      className="h-8 w-8 rounded-full flex items-center justify-center border border-white/10 flex-shrink-0"
                      style={{ background: "rgba(255,255,255,0.03)" }}
                    >
                      <span className="text-sm text-ink-faint">🔒</span>
                    </div>
                  )}
                  {i < ROADMAP_NODES.length - 1 && (
                    <div
                      className="w-0.5 rounded-full mt-0.5"
                      style={{
                        height: 12,
                        background:
                          i < 2
                            ? "linear-gradient(180deg,rgba(139,107,255,0.5),rgba(45,212,232,0.3))"
                            : "rgba(255,255,255,0.07)",
                      }}
                    />
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <p
                      className={`text-sm font-semibold ${node.state === "locked" ? "text-ink-faint" : "text-ink"}`}
                    >
                      {node.label}
                    </p>
                    <span
                      className="text-[11px] font-semibold flex-shrink-0"
                      style={{
                        color:
                          node.state === "done"
                            ? "#3DDC97"
                            : node.state === "active"
                            ? "#A78BFA"
                            : "#3A4167",
                      }}
                    >
                      {node.state === "done"
                        ? "Mastered ✓"
                        : node.state === "active"
                        ? `${node.progress}%`
                        : "Locked"}
                    </span>
                  </div>
                  {node.state === "active" && (
                    <div
                      className="mt-1 h-1 rounded-full overflow-hidden"
                      style={{ background: "rgba(255,255,255,0.07)" }}
                    >
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: inView ? `${node.progress}%` : "0%",
                          background: "linear-gradient(90deg,#8B6BFF,#A78BFA)",
                          transition: "width 1s ease 700ms",
                        }}
                      />
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="px-5 pb-5">
          <Link
            to="/login"
            className="flex items-center justify-center gap-2 w-full py-3 rounded-xl text-sm font-semibold btn-ripple transition-all duration-200 hover:scale-[1.02] active:scale-95 border"
            style={{
              background: "linear-gradient(135deg,rgba(139,107,255,0.12),rgba(45,212,232,0.08))",
              borderColor: "rgba(139,107,255,0.25)",
              color: "#A78BFA",
            }}
          >
            Explore My Roadmap →
          </Link>
        </div>
      </div>
    </section>
  );
}

// ─── 8. Final CTA ─────────────────────────────────────────────────────────────
function FinalCTA() {
  return (
    <section className="relative z-10 max-w-7xl mx-auto px-5 lg:px-8 py-24 text-center">
      <Reveal>
        <div
          className="relative max-w-3xl mx-auto rounded-3xl border border-border/55 p-12 sm:p-16 overflow-hidden"
          style={{ background: "linear-gradient(160deg,#0F1526,#080B14)" }}
        >
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                "radial-gradient(ellipse 80% 55% at 50% 100%, rgba(139,107,255,0.14), transparent)",
            }}
          />
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                "radial-gradient(ellipse 60% 40% at 80% 0%, rgba(45,212,232,0.07), transparent)",
            }}
          />

          <p className="text-[10px] font-mono text-ink-faint uppercase tracking-widest mb-5 relative z-10">
            Ready to start?
          </p>
          <h2
            className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold text-ink mb-5 leading-[1.07] relative z-10"
          >
            Stop guessing<br />
            <span
              style={{
                background: "linear-gradient(95deg,#2DD4E8 15%,#8B6BFF 85%)",
                WebkitBackgroundClip: "text",
                WebkitTextFillColor: "transparent",
                backgroundClip: "text",
              }}
            >
              what to learn next.
            </span>
          </h2>

          <p className="text-ink-muted max-w-xl mx-auto mb-10 text-base leading-relaxed relative z-10">
            Let AI understand where you are, what you struggle with, and what will help you improve.
          </p>

          <Link
            to="/signup"
            className="inline-block px-10 py-4 rounded-2xl text-base font-bold mb-10 btn-ripple transition-all duration-200 hover:scale-[1.04] active:scale-95 relative z-10"
            style={{
              background: "linear-gradient(135deg,#8B6BFF,#2DD4E8)",
              color: "#080B14",
              boxShadow:
                "0 0 0 2px rgba(139,107,255,0.45), 0 16px 48px rgba(139,107,255,0.38)",
            }}
          >
            Start Learning Free →
          </Link>

          <div className="flex flex-wrap items-center justify-center gap-5 relative z-10">
            {["Learn.", "Practice.", "Understand.", "Master."].map((w) => (
              <span key={w} className="text-xs font-semibold text-ink-faint">
                {w}
              </span>
            ))}
          </div>
        </div>
      </Reveal>
    </section>
  );
}

// ─── Demo Accounts ────────────────────────────────────────────────────────────
function DemoAccounts() {
  return (
    <Reveal className="max-w-7xl mx-auto px-5 lg:px-8 pb-10">
      <div
        className="rounded-2xl border border-border/45 p-5"
        style={{ background: "rgba(15,21,38,0.7)" }}
      >
        <div className="flex items-center gap-2 mb-4">
          <span className="h-1.5 w-1.5 rounded-full bg-mint animate-pulseGlow" />
          <p className="text-[10px] text-ink-faint font-mono uppercase tracking-widest">
            Demo Accounts (pre-seeded)
          </p>
        </div>
        <div className="grid sm:grid-cols-2 gap-3">
          {[
            { role: "Student", email: "student@edubridge.ai", color: "#8B6BFF" },
            { role: "Teacher", email: "teacher@edubridge.ai", color: "#2DD4E8" },
          ].map((a) => (
            <Link
              to="/login"
              key={a.role}
              className="rounded-xl border p-4 transition-all duration-200 hover:scale-[1.01] block"
              style={{
                borderColor: `${a.color}22`,
                background: `${a.color}06`,
              }}
            >
              <p className="text-sm font-semibold mb-1" style={{ color: a.color }}>
                {a.role}
              </p>
              <p className="text-xs text-ink-muted font-mono">{a.email}</p>
              <p className="text-xs text-ink-faint font-mono">password123</p>
            </Link>
          ))}
        </div>
      </div>
    </Reveal>
  );
}

// ─── Footer ───────────────────────────────────────────────────────────────────
function Footer() {
  return (
    <footer className="relative z-10 border-t border-border/35 py-10">
      <div className="max-w-7xl mx-auto px-5 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-5">
        <div className="flex items-center gap-2.5">
          <div
            className="h-6 w-6 rounded-lg flex items-center justify-center flex-shrink-0"
            style={{ background: "linear-gradient(135deg,#8B6BFF,#2DD4E8)" }}
          >
            <svg viewBox="0 0 24 24" style={{ width: 10, height: 10 }} fill="white">
              <path d="M12 2.5 14 9l6.5 2-6.5 2-2 6.5-2-6.5L3.5 11 10 9l2-6.5Z" />
            </svg>
          </div>
          <span className="text-sm font-semibold text-ink-muted">EduBridge AI</span>
          <span className="text-[11px] text-ink-faint hidden sm:inline">
            · Grounded AI for Real Learning
          </span>
        </div>
        <div className="flex items-center gap-6">
          <Link to="/login"   className="text-xs text-ink-faint hover:text-ink-muted transition-colors">Student Login</Link>
          <Link to="/teacher" className="text-xs text-ink-faint hover:text-ink-muted transition-colors">Teacher Portal</Link>
          <Link to="/signup"  className="text-xs text-ink-faint hover:text-ink-muted transition-colors">Get Started</Link>
        </div>
      </div>
    </footer>
  );
}

// ─── Root ─────────────────────────────────────────────────────────────────────
export default function Landing() {
  const [scrolled,    setScrolled]    = useState(false);
  const [mounted,     setMounted]     = useState(false);
  const [activeLang,  setActiveLang]  = useState("EN");

  useEffect(() => {
    const t = setTimeout(() => setMounted(true), 50);
    const onScroll = () => setScrolled(window.scrollY > 44);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => { clearTimeout(t); window.removeEventListener("scroll", onScroll); };
  }, []);

  return (
    <div className="min-h-screen bg-bg text-ink overflow-x-hidden">
      <BackgroundFX />
      <Navbar
        scrolled={scrolled}
        mounted={mounted}
        activeLang={activeLang}
        setActiveLang={setActiveLang}
      />
      <main>
        <HeroSection   mounted={mounted} />
        <HowItThinks   />
        <CoreInnovation />
        <GroundedAI    />
        <AdaptiveLearning />
        <TeacherImpact />
        <RoadmapPreview />
        <FinalCTA      />
        <DemoAccounts  />
      </main>
      <Footer />
    </div>
  );
}
