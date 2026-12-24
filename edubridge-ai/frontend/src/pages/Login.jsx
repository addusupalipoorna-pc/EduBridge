import { useEffect, useState } from "react";
import { Link, useNavigate, useLocation, useSearchParams } from "react-router-dom";
import { Sun, Moon, Brain, Layers, TrendingUp, ArrowLeft } from "lucide-react";
import { useAuth } from "../auth/AuthContext.jsx";
import { useTheme } from "../auth/ThemeContext.jsx";
import { api } from "../api/client";

export default function AuthPage({ initialMode = "login" }) {
  const {
    user,
    login,
    signup,
    googleFirebaseLogin,
    githubFirebaseLogin,
    linkPendingGithubWithGoogle,
    resetPassword,
    firebaseEnabled,
  } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const isLight = theme === "light";
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  const [mode, setMode] = useState(
    initialMode || (location.pathname.includes("signup") ? "signup" : "login")
  );

  // Clean, unpopulated inputs — no hardcoded/raw credentials
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const role = "student";
  const [showPassword, setShowPassword] = useState(false);

  const [error, setError] = useState(() => searchParams.get("error") || "");
  const [notice, setNotice] = useState("");
  const [githubConflict, setGithubConflict] = useState(false);
  const [githubConflictEmail, setGithubConflictEmail] = useState("");
  const [showGithubDirectFallback, setShowGithubDirectFallback] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [githubLoading, setGithubLoading] = useState(false);

  useEffect(() => {
    if (user) {
      navigate("/dashboard", { replace: true });
    }
  }, [user, navigate]);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      if (mode === "signup") {
        await signup(name, email, password, role);
        navigate("/dashboard");
      } else {
        await login(email, password);
        navigate("/dashboard");
      }
    } catch (err) {
      setError(err.message || "Authentication failed. Please check your credentials.");
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogleOAuthRedirect() {
    setError("");
    setNotice("");
    setGoogleLoading(true);
    if (firebaseEnabled) {
      try {
        const signedInUser = await googleFirebaseLogin();
        if (signedInUser) navigate("/dashboard", { replace: true });
        return;
      } catch (err) {
        const code = err?.code || "";
        if (code !== "auth/operation-not-allowed" && code !== "auth/configuration-not-found") {
          setError(err.message || "Firebase Google Sign-In failed.");
          return;
        }
      } finally {
        setGoogleLoading(false);
      }
    }
    window.location.href = api.googleOAuthUrl(role);
  }

  async function handleGithubLogin() {
    setError("");
    setNotice("");
    setGithubConflict(false);
    setGithubConflictEmail("");
    setShowGithubDirectFallback(false);
    if (!firebaseEnabled) {
      if (typeof api.githubOAuthUrl === "function") {
        window.location.href = api.githubOAuthUrl(role);
        return;
      }
      setError("GitHub Sign-In requires Firebase Authentication or backend OAuth configuration.");
      return;
    }
    setGithubLoading(true);
    try {
      const signedInUser = await githubFirebaseLogin();
      if (signedInUser) navigate("/dashboard", { replace: true });
    } catch (err) {
      const code = err?.code || "";
      if (
        (code === "auth/operation-not-allowed" ||
          code === "auth/configuration-not-found" ||
          code === "auth/unauthorized-domain") &&
        typeof api.githubOAuthUrl === "function"
      ) {
        window.location.href = api.githubOAuthUrl(role);
        return;
      }
      if (code === "auth/account-exists-with-different-credential") {
        setGithubConflict(true);
        setGithubConflictEmail(err?.conflictEmail || "");
      } else if (typeof api.githubOAuthUrl === "function") {
        setShowGithubDirectFallback(true);
      }
      setError(err?.message || "GitHub Sign-In failed. Please try again.");
    } finally {
      setGithubLoading(false);
    }
  }

  async function handleLinkPendingGithubWithGoogle() {
    setError("");
    setNotice("");
    setGithubLoading(true);
    try {
      await linkPendingGithubWithGoogle();
      setGithubConflict(false);
      setGithubConflictEmail("");
      setShowGithubDirectFallback(false);
      navigate("/dashboard", { replace: true });
    } catch (err) {
      setError(err?.message || "Could not link GitHub account via Google.");
    } finally {
      setGithubLoading(false);
    }
  }

  async function handleForgotPassword() {
    setError("");
    setNotice("");
    if (!email.trim()) {
      setError("Enter your email address above first to receive a password reset link.");
      return;
    }
    try {
      await resetPassword(email);
      setNotice(`Password reset email sent to ${email.trim()}. Check your inbox.`);
    } catch (err) {
      setError(err.message || "Could not send password reset email.");
    }
  }

  return (
    <div
      className={`min-h-screen w-full flex flex-col lg:flex-row relative overflow-x-hidden transition-colors duration-300 selection:bg-indigo-500/30 ${
        isLight ? "bg-slate-50 text-slate-900" : "bg-slate-950 text-slate-100"
      }`}
    >
      {/* ==================== LEFT BRAND PANEL ==================== */}
      <aside className="auth-brand-panel relative w-full lg:w-[46%] xl:w-[48%] bg-gradient-to-br from-indigo-950 via-blue-950 to-slate-950 text-white overflow-hidden flex flex-col justify-between p-6 sm:p-10 lg:p-12 xl:p-14 shrink-0">
        <div className="absolute inset-0 bg-grid-pattern opacity-60 pointer-events-none" />
        <div className="absolute -top-24 -left-24 w-80 h-80 rounded-full bg-indigo-500/30 blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 right-0 w-96 h-96 rounded-full bg-blue-500/25 blur-3xl pointer-events-none" />
        <div className="absolute top-1/2 left-1/3 w-64 h-64 rounded-full bg-violet-500/20 blur-3xl pointer-events-none" />

        {/* Brand Header */}
        <div className="relative z-10 flex items-center justify-between gap-3">
          <Link to="/" className="flex items-center gap-3 group focus:outline-none">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-indigo-500 to-cyan-400 p-[1px] shadow-lg shadow-indigo-500/30 group-hover:scale-105 transition-transform duration-300">
              <div className="w-full h-full rounded-[15px] bg-slate-950/90 flex items-center justify-center">
                <svg
                  className="w-6 h-6 text-indigo-300"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M22 10L12 5 2 10l10 5 10-5z" />
                  <path d="M6 12v5c3 3 9 3 12 0v-5" />
                  <circle cx="19" cy="14" r="1.5" fill="currentColor" className="text-cyan-400" />
                  <path d="M19 10v2.5" className="text-cyan-400" />
                </svg>
              </div>
            </div>
            <div>
              <span className="font-display font-bold text-xl tracking-tight flex items-center gap-1.5 text-white preserve-white">
                EduBridge
                <span className="text-[11px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded-md bg-indigo-500/25 text-indigo-200 border border-indigo-400/30 preserve-white">
                  AI
                </span>
              </span>
              <p className="text-[11px] text-indigo-200/80 font-medium tracking-wide hidden sm:block">
                Next-Gen Learning Platform
              </p>
            </div>
          </Link>

          <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-medium text-indigo-100 bg-white/10 backdrop-blur-md border border-white/15 px-3 py-1.5 rounded-full preserve-white">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            Adaptive Retention AI
          </span>
        </div>

        {/* Headline & Pillars */}
        <div className="relative z-10 my-6 lg:my-auto py-2 lg:py-8">
          <h1 className="font-display font-extrabold text-2xl sm:text-3xl lg:text-4xl xl:text-[2.65rem] leading-[1.15] tracking-tight text-white preserve-white">
            Bridging Intelligence <br className="hidden sm:block" />
            <span className="bg-gradient-to-r from-cyan-300 via-indigo-200 to-violet-300 bg-clip-text text-transparent">
              with Education
            </span>
          </h1>
          <p className="mt-3 sm:mt-4 text-sm sm:text-base text-indigo-100/80 max-w-md leading-relaxed">
            Your unified AI-powered academic workspace for personalized tutoring, forgetting-risk prediction, and real-time mastery tracking.
          </p>

          <div className="hidden sm:flex flex-col gap-3.5 mt-8 max-w-md">
            <div className="flex items-start gap-3.5 p-3 rounded-2xl hover:bg-white/5 transition-colors duration-200">
              <div className="w-9 h-9 rounded-xl bg-indigo-500/20 border border-indigo-400/25 flex items-center justify-center shrink-0 text-cyan-300">
                <Brain className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-white preserve-white">AI Retention & Gap Predictor</h3>
                <p className="text-xs text-indigo-200/75 mt-0.5 leading-relaxed">
                  Ebbinghaus stability modeling and ML risk scoring highlight topics before memory fades.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3.5 p-3 rounded-2xl hover:bg-white/5 transition-colors duration-200">
              <div className="w-9 h-9 rounded-xl bg-blue-500/20 border border-blue-400/25 flex items-center justify-center shrink-0 text-blue-300">
                <Layers className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-white preserve-white">AI Quiz & PDF/RAG Studio</h3>
                <p className="text-xs text-indigo-200/75 mt-0.5 leading-relaxed">
                  Generate topic assessments, flashcards, and document-grounded answers in seconds.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3.5 p-3 rounded-2xl hover:bg-white/5 transition-colors duration-200">
              <div className="w-9 h-9 rounded-xl bg-violet-500/20 border border-violet-400/25 flex items-center justify-center shrink-0 text-violet-300">
                <TrendingUp className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-white preserve-white">Smart Revision Scheduling</h3>
                <p className="text-xs text-indigo-200/75 mt-0.5 leading-relaxed">
                  Spaced-repetition queues prioritized by lowest retention so every study minute counts.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Architecture Summary Card (Desktop) */}
        <div className="relative z-10 hidden lg:block">
          <div className="rounded-2xl p-5 bg-white/[0.08] backdrop-blur-xl border border-white/15 shadow-2xl shadow-slate-950/40">
            <p className="text-xs font-mono uppercase tracking-wider text-cyan-300 mb-1.5">
              Personal Mastery Workflow
            </p>
            <p className="text-sm text-indigo-50/95 leading-relaxed">
              Track study sessions, detect knowledge decay early, close learning gaps with adaptive quizzes, and keep long-term recall strong.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-2 text-[11px] font-medium text-indigo-100">
              <span className="px-2.5 py-1 rounded-full bg-white/10 border border-white/15">Ebbinghaus + ML</span>
              <span className="px-2.5 py-1 rounded-full bg-white/10 border border-white/15">Spaced Planner</span>
              <span className="px-2.5 py-1 rounded-full bg-white/10 border border-white/15">AI Tutor</span>
            </div>
          </div>
        </div>
      </aside>

      {/* ==================== RIGHT AUTH PANEL ==================== */}
      <main
        className={`flex-1 flex flex-col justify-between p-5 sm:p-8 lg:p-10 relative transition-colors duration-300 ${
          isLight ? "bg-slate-50" : "bg-slate-950"
        }`}
      >
        {/* Top Controls: Back to Home + Theme Toggle */}
        <div className="w-full flex items-center justify-between gap-3">
          <Link
            to="/"
            className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-full border transition-colors ${
              isLight
                ? "bg-white border-slate-200 text-slate-600 hover:text-slate-900 hover:border-slate-300"
                : "bg-slate-900 border-slate-800 text-slate-300 hover:text-white hover:border-slate-700"
            }`}
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Home</span>
          </Link>

          <button
            id="theme-toggle"
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle Dark/Light Theme"
            className={`inline-flex items-center gap-2 px-3 py-2 rounded-full border text-xs font-medium shadow-sm transition-all cursor-pointer ${
              isLight
                ? "bg-white border-slate-200 text-slate-700 hover:border-indigo-400"
                : "bg-slate-900 border-slate-800 text-slate-200 hover:border-indigo-500"
            }`}
          >
            {isLight ? (
              <Moon className="w-4 h-4 text-indigo-600" />
            ) : (
              <Sun className="w-4 h-4 text-amber-400" />
            )}
            <span className="hidden sm:inline">{isLight ? "Dark" : "Light"}</span>
          </button>
        </div>

        {/* Center Elevated Auth Card */}
        <div className="flex-1 flex items-center justify-center py-6">
          <div className="w-full max-w-[440px]">
            <div
              className={`rounded-3xl border p-6 sm:p-8 backdrop-blur-xl transition-colors duration-300 ${
                isLight
                  ? "bg-white border-slate-200/90 shadow-xl shadow-slate-200/60"
                  : "bg-slate-900/90 border-slate-800/90 shadow-2xl shadow-black/50"
              }`}
            >
              {/* Dynamic Title */}
              <div className="text-center mb-6">
                <h2
                  className={`font-display font-bold text-2xl tracking-tight ${
                    isLight ? "text-slate-900" : "text-white"
                  }`}
                >
                  {mode === "signup" ? "Create your account" : "Welcome back"}
                </h2>
                <p className={`text-xs sm:text-sm mt-1.5 ${isLight ? "text-slate-500" : "text-slate-400"}`}>
                  {mode === "signup"
                    ? "Start your AI-powered personalized learning path"
                    : "Sign in to continue to your EduBridge AI workspace"}
                </p>
              </div>

              {error && (
                <div
                  className={`mb-5 p-3.5 rounded-2xl border text-xs space-y-2 ${
                    isLight
                      ? "bg-rose-50 border-rose-200 text-rose-700"
                      : "bg-rose-500/10 border-rose-500/30 text-rose-300"
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <span className="font-bold shrink-0">⚠️</span>
                    <span>{error}</span>
                  </div>
                  {(githubConflict || showGithubDirectFallback) && (
                    <div className="flex flex-wrap gap-2 pl-6 pt-0.5">
                      {githubConflict && typeof linkPendingGithubWithGoogle === "function" && (
                        <button
                          type="button"
                          onClick={handleLinkPendingGithubWithGoogle}
                          disabled={githubLoading}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white preserve-white text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-50"
                        >
                          Link GitHub with Google{githubConflictEmail ? ` (${githubConflictEmail})` : ""}
                        </button>
                      )}
                      {!githubConflict && showGithubDirectFallback && typeof api.githubOAuthUrl === "function" && (
                        <button
                          type="button"
                          onClick={() => {
                            window.location.href = api.githubOAuthUrl(role);
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-white border border-rose-300 hover:bg-rose-100 text-rose-800 text-[11px] font-bold transition-colors cursor-pointer"
                        >
                          Use Direct GitHub OAuth →
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}

              {notice && (
                <div
                  className={`mb-5 p-3.5 rounded-2xl border text-xs flex items-center gap-2.5 ${
                    isLight
                      ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                      : "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                  }`}
                >
                  <span className="font-bold shrink-0">✓</span>
                  <span>{notice}</span>
                </div>
              )}

              {/* Segmented Tab Toggle (Sign In / Create Account) */}
              <div
                className={`relative grid grid-cols-2 p-1 rounded-2xl mb-5 border ${
                  isLight ? "bg-slate-100 border-slate-200/70" : "bg-slate-800/80 border-slate-700/60"
                }`}
              >
                <div
                  className={`absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded-xl shadow-sm transition-transform duration-300 border ${
                    isLight ? "bg-white border-slate-200/60" : "bg-slate-900 border-slate-700/70"
                  } ${mode === "signup" ? "translate-x-full" : "translate-x-0"}`}
                />
                <button
                  type="button"
                  onClick={() => {
                    setMode("login");
                    setError("");
                  }}
                  className={`relative z-10 py-2 text-xs sm:text-sm font-semibold rounded-xl transition-colors cursor-pointer ${
                    mode === "login"
                      ? isLight
                        ? "text-slate-900"
                        : "text-white"
                      : isLight
                      ? "text-slate-500 hover:text-slate-800"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode("signup");
                    setError("");
                  }}
                  className={`relative z-10 py-2 text-xs sm:text-sm font-semibold rounded-xl transition-colors cursor-pointer ${
                    mode === "signup"
                      ? isLight
                        ? "text-slate-900"
                        : "text-white"
                      : isLight
                      ? "text-slate-500 hover:text-slate-800"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  Create Account
                </button>
              </div>

              {/* Email & Password Form (Top) */}
              <form onSubmit={handleSubmit} className="space-y-4">
                {mode === "signup" && (
                  <div>
                    <label
                      htmlFor="full-name"
                      className={`block text-xs font-semibold mb-1.5 ${isLight ? "text-slate-700" : "text-slate-300"}`}
                    >
                      Full name
                    </label>
                    <input
                      id="full-name"
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Enter your full name"
                      className={`w-full rounded-xl px-3.5 py-2.5 text-sm border focus:outline-none focus:ring-2 focus:ring-indigo-500/35 transition-all ${
                        isLight
                          ? "bg-slate-50/80 border-slate-200 text-slate-900 focus:border-indigo-500 focus:bg-white"
                          : "bg-slate-950/60 border-slate-800 text-slate-100 focus:border-indigo-400 focus:bg-slate-950"
                      }`}
                    />
                  </div>
                )}

                <div>
                  <label
                    htmlFor="auth-email"
                    className={`block text-xs font-semibold mb-1.5 ${isLight ? "text-slate-700" : "text-slate-300"}`}
                  >
                    Email address
                  </label>
                  <input
                    id="auth-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className={`w-full rounded-xl px-3.5 py-2.5 text-sm border focus:outline-none focus:ring-2 focus:ring-indigo-500/35 transition-all ${
                      isLight
                        ? "bg-slate-50/80 border-slate-200 text-slate-900 focus:border-indigo-500 focus:bg-white"
                        : "bg-slate-950/60 border-slate-800 text-slate-100 focus:border-indigo-400 focus:bg-slate-950"
                    }`}
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      htmlFor="auth-password"
                      className={`block text-xs font-semibold ${isLight ? "text-slate-700" : "text-slate-300"}`}
                    >
                      Password
                    </label>
                    {mode === "login" && firebaseEnabled && (
                      <button
                        type="button"
                        onClick={handleForgotPassword}
                        className="text-xs font-semibold text-indigo-500 hover:text-indigo-400 hover:underline cursor-pointer"
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <input
                      id="auth-password"
                      type={showPassword ? "text" : "password"}
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className={`w-full rounded-xl px-3.5 py-2.5 pr-14 text-sm border focus:outline-none focus:ring-2 focus:ring-indigo-500/35 transition-all ${
                        isLight
                          ? "bg-slate-50/80 border-slate-200 text-slate-900 focus:border-indigo-500 focus:bg-white"
                          : "bg-slate-950/60 border-slate-800 text-slate-100 focus:border-indigo-400 focus:bg-slate-950"
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-indigo-400 cursor-pointer text-xs font-semibold"
                    >
                      {showPassword ? "Hide" : "Show"}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full mt-1 py-3 px-4 rounded-xl bg-gradient-to-r from-indigo-600 via-violet-600 to-indigo-600 hover:from-indigo-500 hover:to-violet-500 text-white preserve-white text-sm font-bold shadow-lg shadow-indigo-500/25 hover:scale-[1.01] active:scale-[0.99] transition-all disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
                >
                  {loading ? (
                    <span className="h-5 w-5 rounded-full border-2 border-white border-t-transparent animate-spin" />
                  ) : (
                    <span>{mode === "signup" ? "Create Account →" : "Sign In →"}</span>
                  )}
                </button>
              </form>

              {/* Divider */}
              <div className="relative flex items-center justify-center my-5">
                <div className={`w-full border-t ${isLight ? "border-slate-200" : "border-slate-800"}`} />
                <span
                  className={`absolute px-3 text-[10px] font-semibold uppercase tracking-wider ${
                    isLight ? "bg-white text-slate-400" : "bg-slate-900 text-slate-500"
                  }`}
                >
                  or continue with
                </span>
              </div>

              {/* OAuth Providers Section (Single Google + High-Contrast GitHub) */}
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={handleGoogleOAuthRedirect}
                  disabled={googleLoading || githubLoading}
                  className={`w-full flex items-center justify-center gap-3 px-4 py-2.5 rounded-xl border text-sm font-semibold shadow-sm hover:shadow transition-all cursor-pointer disabled:opacity-50 ${
                    isLight
                      ? "bg-white hover:bg-slate-50 border-slate-200 hover:border-slate-300 text-slate-700"
                      : "bg-slate-800/90 hover:bg-slate-800 border-slate-700 hover:border-slate-600 text-slate-100"
                  }`}
                >
                  {googleLoading ? (
                    <span className="h-4 w-4 rounded-full border-2 border-indigo-400 border-t-transparent animate-spin" />
                  ) : (
                    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                      <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z" />
                      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.33 24 12 24z" />
                      <path fill="#FBBC05" d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.18 0 10.04 0 12s.45 3.82 1.25 5.42l4.03-3.15z" />
                      <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.33 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.85 3.6-4.98 6.72-4.98z" />
                    </svg>
                  )}
                  <span>Continue with Google</span>
                </button>

                <button
                  type="button"
                  onClick={handleGithubLogin}
                  disabled={githubLoading || googleLoading}
                  style={{
                    backgroundColor: isLight ? "#0F172A" : "#020617",
                    color: "#FFFFFF",
                    borderColor: isLight ? "#0F172A" : "#334155",
                  }}
                  className="preserve-dark preserve-white w-full flex items-center justify-center gap-3 px-4 py-2.5 rounded-xl border text-white text-sm font-semibold shadow-sm hover:opacity-95 transition-all cursor-pointer disabled:opacity-50"
                >
                  {githubLoading ? (
                    <span className="h-4 w-4 rounded-full border-2 border-white border-t-transparent animate-spin" />
                  ) : (
                    <svg className="w-4 h-4 fill-current shrink-0 text-white preserve-white" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fillRule="evenodd"
                        clipRule="evenodd"
                        d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"
                      />
                    </svg>
                  )}
                  <span className="preserve-white">Continue with GitHub</span>
                </button>
              </div>

              <div
                className={`pt-4 border-t mt-5 text-center ${
                  isLight ? "border-slate-100" : "border-slate-800"
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setMode(mode === "signup" ? "login" : "signup");
                    setError("");
                  }}
                  className={`text-xs font-medium cursor-pointer ${
                    isLight ? "text-slate-600 hover:text-slate-900" : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {mode === "signup" ? (
                    <>
                      Already have an account?{" "}
                      <span className="text-indigo-500 font-bold underline">Sign In</span>
                    </>
                  ) : (
                    <>
                      Don&apos;t have an account?{" "}
                      <span className="text-indigo-500 font-bold underline">Sign Up</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>

        <footer className="py-2 text-center text-xs text-slate-400">
          EduBridge AI © {new Date().getFullYear()} · Adaptive Learning Platform
        </footer>
      </main>
    </div>
  );
}

export function AuthShell({ title, subtitle, children }) {
  return (
    <div className="min-h-screen bg-[#080B14] flex items-center justify-center px-4 text-slate-100 font-sans">
      <div className="w-full max-w-md">
        <div className="flex items-center gap-2 justify-center mb-6">
          <div className="h-9 w-9 rounded-xl bg-gradient-to-tr from-violet-600 to-indigo-500 flex items-center justify-center text-white shadow-md">
            <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill="currentColor">
              <path d="M12 2.5 14 9l6.5 2-6.5 2-2 6.5-2-6.5L3.5 11 10 9l2-6.5Z" />
            </svg>
          </div>
          <span className="font-display font-bold text-lg text-white">EduBridge AI</span>
        </div>
        <div className="bg-[#121829] border border-slate-800 rounded-3xl p-7 shadow-2xl">
          <h2 className="font-display font-bold text-xl text-white mb-1">{title}</h2>
          <p className="text-xs text-slate-400 mb-6">{subtitle}</p>
          {children}
        </div>
      </div>
    </div>
  );
}

export function Field({ label, children }) {
  return (
    <label className="block mb-3">
      <span className="text-xs font-bold text-slate-400 mb-1.5 block uppercase tracking-wider">{label}</span>
      {children}
    </label>
  );
}
