/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        // Dark theme
        bg: {
          DEFAULT: "#080B14",
          soft: "#0D1220",
        },
        surface: {
          DEFAULT: "#0F1526",
          raised: "#131B32",
          hover: "#171F3A",
        },
        border: {
          DEFAULT: "#1D2540",
          soft: "#161D33",
        },
        ink: {
          DEFAULT: "#E9ECF6",
          muted: "#8A93AE",
          faint: "#5B6482",
        },
        violet: {
          DEFAULT: "#8B6BFF",
          soft: "#6D53D6",
          glow: "#A78BFA",
        },
        cyan: {
          DEFAULT: "#2DD4E8",
          soft: "#22B8CC",
          glow: "#67E8F9",
        },
        amber: {
          DEFAULT: "#F5A623",
        },
        rose: {
          DEFAULT: "#F14668",
        },
        mint: {
          DEFAULT: "#3DDC97",
        },
      },
      fontFamily: {
        display: ["'Space Grotesk'", "sans-serif"],
        body: ["'Inter'", "sans-serif"],
        mono: ["'JetBrains Mono'", "monospace"],
      },
      boxShadow: {
        glowViolet: "0 0 0 1px rgba(139,107,255,0.25), 0 0 24px rgba(139,107,255,0.25)",
        glowCyan: "0 0 0 1px rgba(45,212,232,0.25), 0 0 24px rgba(45,212,232,0.22)",
        glowVioletLg: "0 0 0 2px rgba(139,107,255,0.4), 0 0 48px rgba(139,107,255,0.35), 0 0 80px rgba(139,107,255,0.15)",
        glowCyanLg: "0 0 0 2px rgba(45,212,232,0.4), 0 0 48px rgba(45,212,232,0.35), 0 0 80px rgba(45,212,232,0.15)",
        card: "0 1px 0 rgba(255,255,255,0.03) inset, 0 8px 24px rgba(0,0,0,0.35)",
        cardLight: "0 1px 3px rgba(0,0,0,0.08), 0 8px 24px rgba(0,0,0,0.06)",
        nodeGlow: "0 0 0 3px rgba(139,107,255,0.3), 0 0 32px rgba(139,107,255,0.4), 0 0 64px rgba(139,107,255,0.2)",
        nodeCyanGlow: "0 0 0 3px rgba(45,212,232,0.3), 0 0 32px rgba(45,212,232,0.4), 0 0 64px rgba(45,212,232,0.2)",
        nodeAmberGlow: "0 0 0 3px rgba(245,166,35,0.3), 0 0 32px rgba(245,166,35,0.4), 0 0 64px rgba(245,166,35,0.2)",
      },
      backgroundImage: {
        "grid-fade":
          "radial-gradient(circle at 20% 0%, rgba(139,107,255,0.10), transparent 45%), radial-gradient(circle at 85% 15%, rgba(45,212,232,0.08), transparent 40%)",
        "hero-glow":
          "radial-gradient(ellipse 80% 50% at 50% -10%, rgba(139,107,255,0.25), transparent), radial-gradient(ellipse 60% 40% at 80% 60%, rgba(45,212,232,0.15), transparent)",
        "card-shine":
          "linear-gradient(135deg, rgba(255,255,255,0.06) 0%, transparent 60%)",
        "node-completed": "conic-gradient(from 0deg, #2DD4E8, #8B6BFF, #2DD4E8)",
        "node-current": "conic-gradient(from 0deg, #8B6BFF, #A78BFA, #8B6BFF)",
      },
      keyframes: {
        pulseGlow: {
          "0%, 100%": { opacity: 1 },
          "50%": { opacity: 0.55 },
        },
        dash: {
          to: { strokeDashoffset: 0 },
        },
        floatUp: {
          "0%": { opacity: 0, transform: "translateY(6px)" },
          "100%": { opacity: 1, transform: "translateY(0)" },
        },
        fadeIn: {
          "0%": { opacity: 0 },
          "100%": { opacity: 1 },
        },
        slideInLeft: {
          "0%": { opacity: 0, transform: "translateX(-20px)" },
          "100%": { opacity: 1, transform: "translateX(0)" },
        },
        slideInRight: {
          "0%": { opacity: 0, transform: "translateX(20px)" },
          "100%": { opacity: 1, transform: "translateX(0)" },
        },
        scaleIn: {
          "0%": { opacity: 0, transform: "scale(0.9)" },
          "100%": { opacity: 1, transform: "scale(1)" },
        },
        shimmer: {
          "0%": { backgroundPosition: "-200% center" },
          "100%": { backgroundPosition: "200% center" },
        },
        orbit: {
          "0%": { transform: "rotate(0deg) translateX(28px) rotate(0deg)" },
          "100%": { transform: "rotate(360deg) translateX(28px) rotate(-360deg)" },
        },
        nodePulse: {
          "0%, 100%": { transform: "scale(1)", boxShadow: "0 0 0 0 rgba(139,107,255,0.6)" },
          "50%": { transform: "scale(1.04)", boxShadow: "0 0 0 12px rgba(139,107,255,0)" },
        },
        flowDash: {
          "0%": { strokeDashoffset: 200 },
          "100%": { strokeDashoffset: 0 },
        },
        particle: {
          "0%": { transform: "translateY(0) scale(1)", opacity: 0.8 },
          "100%": { transform: "translateY(-80px) scale(0)", opacity: 0 },
        },
        ripple: {
          "0%": { transform: "scale(1)", opacity: 0.8 },
          "100%": { transform: "scale(2.5)", opacity: 0 },
        },
        typewriter: {
          "0%": { width: "0%" },
          "100%": { width: "100%" },
        },
        blink: {
          "0%, 100%": { borderColor: "transparent" },
          "50%": { borderColor: "currentColor" },
        },
        float: {
          "0%, 100%": { transform: "translateY(0px)" },
          "50%": { transform: "translateY(-8px)" },
        },
        spin3d: {
          "0%": { transform: "rotate(0deg)" },
          "100%": { transform: "rotate(360deg)" },
        },
      },
      animation: {
        pulseGlow: "pulseGlow 2.2s ease-in-out infinite",
        dash: "dash 1.2s ease-out forwards",
        floatUp: "floatUp 0.35s ease-out both",
        fadeIn: "fadeIn 0.5s ease-out both",
        slideInLeft: "slideInLeft 0.5s ease-out both",
        slideInRight: "slideInRight 0.5s ease-out both",
        scaleIn: "scaleIn 0.4s ease-out both",
        shimmer: "shimmer 2.5s linear infinite",
        orbit: "orbit 3s linear infinite",
        nodePulse: "nodePulse 2s ease-in-out infinite",
        flowDash: "flowDash 1.5s ease-out forwards",
        particle: "particle 2s ease-out forwards",
        ripple: "ripple 1s ease-out forwards",
        float: "float 3s ease-in-out infinite",
        spin3d: "spin3d 8s linear infinite",
      },
    },
  },
  plugins: [],
};
