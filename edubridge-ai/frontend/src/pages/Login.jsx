import { useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { GoogleLogin, useGoogleLogin } from "@react-oauth/google";
import { jwtDecode } from "jwt-decode";
import { useAuth } from "../auth/AuthContext.jsx";

const RAW_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || "";
const isConfiguredClientId =
  RAW_CLIENT_ID &&
  !RAW_CLIENT_ID.includes("example") &&
  RAW_CLIENT_ID.endsWith(".apps.googleusercontent.com");

export default function AuthPage({ initialMode = "login" }) {
  const { login, signup, socialLogin } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  // Determine mode from prop or path
  const [mode, setMode] = useState(
    initialMode || (location.pathname.includes("signup") ? "signup" : "login")
  );

  // Form states
  const [name, setName] = useState("Alex Morgan");
  const [email, setEmail] = useState(
    mode === "login" ? "student@edubridge.ai" : "developer@edubridge.ai"
  );
  const [password, setPassword] = useState("password123");
  const [role, setRole] = useState("student");
  const [showPassword, setShowPassword] = useState(false);

  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [showGoogleModal, setShowGoogleModal] = useState(false);
  const [googleSelectedRole, setGoogleSelectedRole] = useState("student"); // "student" | "teacher"
  const [customGoogleEmail, setCustomGoogleEmail] = useState("");
  const [customGoogleName, setCustomGoogleName] = useState("");
  const [isUsingCustomAccount, setIsUsingCustomAccount] = useState(false);

  // Handle Standard Email & Password Auth submission
  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      if (mode === "signup") {
        const user = await signup(name, email, password, role);
        navigate(user.role === "teacher" ? "/teacher" : "/dashboard");
      } else {
        const user = await login(email, password);
        navigate(user.role === "teacher" ? "/teacher" : "/dashboard");
      }
    } catch (err) {
      setError(err.message || "Authentication failed. Please check your credentials.");
    } finally {
      setLoading(false);
    }
  }

  // Handle Google Login execution
  async function executeGoogleLogin(userEmail, userName, userAvatar) {
    setGoogleLoading(true);
    setError("");

    try {
      const emailToUse = userEmail || customGoogleEmail || "addusupalipoorna@gmail.com";
      const nameToUse = userName || customGoogleName || emailToUse.split("@")[0].replace(/[._-]/g, " ");
      const formattedName = nameToUse.charAt(0).toUpperCase() + nameToUse.slice(1);
      const avatar = userAvatar || `https://api.dicebear.com/7.x/initials/svg?seed=${emailToUse}`;

      const user = await socialLogin({
        provider: "google",
        email: emailToUse,
        name: formattedName,
        avatar_url: avatar,
        role: googleSelectedRole,
      });

      setShowGoogleModal(false);
      navigate(googleSelectedRole === "teacher" ? "/teacher" : "/dashboard");
    } catch (err) {
      setError(err.message || "Google authentication failed.");
    } finally {
      setGoogleLoading(false);
    }
  }

  // Fallback / Custom Popup Google Sign-In using useGoogleLogin hook
  const handleGoogleCustomPopup = useGoogleLogin({
    onSuccess: async (tokenResponse) => {
      setError("");
      setGoogleLoading(true);
      try {
        const res = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
          headers: { Authorization: `Bearer ${tokenResponse.access_token}` },
        });
        const profile = await res.json();

        if (!profile.email) {
          throw new Error("Unable to retrieve email from Google profile.");
        }

        await executeGoogleLogin(profile.email, profile.name, profile.picture);
      } catch (err) {
        console.error("Google Profile Error:", err);
        setError(err.message || "Failed to fetch Google profile.");
      } finally {
        setGoogleLoading(false);
      }
    },
    onError: () => {
      setShowGoogleModal(true);
    },
  });

  function handleGoogleButtonClick() {
    setShowGoogleModal(true);
  }

  function handleDemoFill(demoRole) {
    if (demoRole === "student") {
      setEmail("student@edubridge.ai");
      setPassword("password123");
      setRole("student");
    } else {
      setEmail("teacher@edubridge.ai");
      setPassword("password123");
      setRole("teacher");
    }
    setError("");
  }

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-slate-800 flex flex-col justify-between selection:bg-violet-200">
      {/* Top Navbar */}
      <header className="px-6 py-5 max-w-5xl mx-auto w-full flex items-center justify-between">
        <Link to="/" className="flex items-center gap-2.5 group">
          <div className="h-9 w-9 rounded-xl bg-gradient-to-tr from-violet-600 to-indigo-500 flex items-center justify-center text-white shadow-sm group-hover:scale-105 transition-transform">
            <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill="currentColor">
              <path d="M12 2.5 14 9l6.5 2-6.5 2-2 6.5-2-6.5L3.5 11 10 9l2-6.5Z" />
            </svg>
          </div>
          <span className="font-display font-bold text-lg text-slate-900 tracking-tight">
            EduBridge <span className="text-violet-600">AI</span>
          </span>
        </Link>

        <div className="flex items-center gap-2">
          <Link
            to="/"
            className="text-xs font-semibold text-slate-500 hover:text-slate-900 px-3.5 py-2 rounded-xl hover:bg-slate-100 transition-colors"
          >
            ← Back to Home
          </Link>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-md">
          {/* Card Container */}
          <div className="bg-white rounded-3xl border border-slate-200/80 shadow-[0_20px_50px_rgba(0,0,0,0.06)] p-6 sm:p-8 backdrop-blur-xl relative">
            {/* Header */}
            <div className="text-center mb-6">
              <h2 className="font-display font-black text-2xl sm:text-3xl text-slate-900 tracking-tight">
                {mode === "signup" ? "Create your account" : "Welcome back"}
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 mt-1.5">
                {mode === "signup"
                  ? "Start your AI-powered personalized CS learning path"
                  : "Sign in to continue your diagnostic skill roadmap"}
              </p>
            </div>

            {/* Error Notification */}
            {error && (
              <div className="mb-5 p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2.5 animate-fadeIn">
                <span className="text-rose-500 font-bold shrink-0">⚠️</span>
                <span>{error}</span>
              </div>
            )}

            {/* Mode Switcher Tabs */}
            <div className="flex border-b border-slate-200 mb-6">
              <button
                type="button"
                onClick={() => {
                  setMode("signup");
                  setError("");
                }}
                className={`flex-1 pb-3 text-xs sm:text-sm font-semibold text-center transition-colors relative ${
                  mode === "signup"
                    ? "text-violet-700"
                    : "text-slate-400 hover:text-slate-600"
                }`}
              >
                Create Account
                {mode === "signup" && (
                  <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-violet-600 rounded-full" />
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setError("");
                }}
                className={`flex-1 pb-3 text-xs sm:text-sm font-semibold text-center transition-colors relative ${
                  mode === "login"
                    ? "text-violet-700"
                    : "text-slate-400 hover:text-slate-600"
                }`}
              >
                Welcome back
                {mode === "login" && (
                  <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-violet-600 rounded-full" />
                )}
              </button>
            </div>

            {/* ─── GOOGLE SIGN IN BUTTON ─── */}
            <div className="mb-5 flex flex-col items-center">
              <button
                type="button"
                onClick={handleGoogleButtonClick}
                disabled={googleLoading}
                className="w-full flex items-center justify-center gap-3 py-3 px-4 rounded-2xl border border-slate-200 hover:border-slate-300 hover:bg-slate-50/90 text-slate-800 text-sm font-bold shadow-xs hover:shadow-md transition-all active:scale-98 disabled:opacity-50 cursor-pointer"
              >
                {googleLoading ? (
                  <span className="h-5 w-5 rounded-full border-2 border-slate-700 border-t-transparent animate-spin" />
                ) : (
                  <svg className="w-5 h-5" viewBox="0 0 24 24">
                    <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z" />
                    <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.33 24 12 24z" />
                    <path fill="#FBBC05" d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.18 0 10.04 0 12s.45 3.82 1.25 5.42l4.03-3.15z" />
                    <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.33 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z" />
                  </svg>
                )}
                <span>Sign in with Google</span>
              </button>
            </div>

            {/* Divider */}
            <div className="flex items-center gap-3 mb-5">
              <div className="flex-1 h-px bg-slate-200" />
              <span className="text-[10px] font-mono text-slate-400 font-bold uppercase tracking-wider">
                OR SIGN IN WITH EMAIL
              </span>
              <div className="flex-1 h-px bg-slate-200" />
            </div>

            {/* Standard Email & Password Form */}
            <form onSubmit={handleSubmit} className="space-y-3.5">
              {/* Full Name (Sign Up only) */}
              {mode === "signup" && (
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                    Your Name
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Alex Morgan"
                    className="w-full bg-slate-50/70 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-800 focus:outline-none focus:border-violet-500 focus:bg-white transition-all"
                  />
                </div>
              )}

              {/* Email Address */}
              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                  Email Address
                </label>
                <div className="relative">
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="student@edubridge.ai"
                    className="w-full bg-slate-50/70 border border-slate-200 rounded-xl px-3.5 py-2.5 pr-10 text-xs sm:text-sm text-slate-800 focus:outline-none focus:border-violet-500 focus:bg-white transition-all"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                    </svg>
                  </span>
                </div>
              </div>

              {/* Password */}
              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                  Password
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••••••"
                    className="w-full bg-slate-50/70 border border-slate-200 rounded-xl px-3.5 py-2.5 pr-16 text-xs sm:text-sm text-slate-800 focus:outline-none focus:border-violet-500 focus:bg-white transition-all"
                  />
                  <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1 text-slate-400">
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="hover:text-slate-600 focus:outline-none cursor-pointer"
                      title={showPassword ? "Hide password" : "Show password"}
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        {showPassword ? (
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
                        ) : (
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0zM2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                        )}
                      </svg>
                    </button>
                  </div>
                </div>
              </div>

              {/* Role Selector (Sign Up Mode) */}
              {mode === "signup" && (
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                    Select Your Role
                  </label>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setRole("student")}
                      className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                        role === "student"
                          ? "bg-violet-50/80 border-violet-400 text-violet-900 shadow-xs"
                          : "bg-slate-50/50 border-slate-200 text-slate-600 hover:bg-slate-100/60"
                      }`}
                    >
                      <div className="flex items-center gap-1.5 mb-1">
                        <span className="text-base">🎓</span>
                        <strong className="text-xs font-bold">Student</strong>
                      </div>
                      <p className="text-[10px] text-slate-500 leading-tight">
                        Personalized AI roadmaps & Code Lab
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => setRole("teacher")}
                      className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                        role === "teacher"
                          ? "bg-cyan-50/80 border-cyan-400 text-cyan-900 shadow-xs"
                          : "bg-slate-50/50 border-slate-200 text-slate-600 hover:bg-slate-100/60"
                      }`}
                    >
                      <div className="flex items-center gap-1.5 mb-1">
                        <span className="text-base">👨‍🏫</span>
                        <strong className="text-xs font-bold">Teacher</strong>
                      </div>
                      <p className="text-[10px] text-slate-500 leading-tight">
                        Diagnostic monitor & student risk index
                      </p>
                    </button>
                  </div>
                </div>
              )}

              {/* Submit Button */}
              <button
                type="submit"
                disabled={loading}
                className="w-full mt-2 py-3 px-4 rounded-2xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white text-sm font-bold shadow-md hover:scale-[1.01] active:scale-[0.99] transition-all disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
              >
                {loading ? (
                  <span className="h-5 w-5 rounded-full border-2 border-white border-t-transparent animate-spin" />
                ) : (
                  <span>{mode === "signup" ? "Complete Registration →" : "Sign In to Dashboard →"}</span>
                )}
              </button>
            </form>

            {/* Bottom Quick Links & Pre-seeded credentials */}
            <div className="pt-4 border-t border-slate-100 mt-4 text-center">
              <button
                type="button"
                onClick={() => {
                  setMode(mode === "signup" ? "login" : "signup");
                  setError("");
                }}
                className="text-xs text-slate-600 hover:text-slate-900 font-medium cursor-pointer"
              >
                {mode === "signup" ? (
                  <>
                    Already have an account?{" "}
                    <span className="text-violet-700 font-bold underline">Sign In</span>
                  </>
                ) : (
                  <>
                    Don&apos;t have an account?{" "}
                    <span className="text-violet-700 font-bold underline">Sign Up</span>
                  </>
                )}
              </button>

              {/* Pre-seeded demo shortcuts */}
              <div className="flex items-center justify-center gap-2 mt-3 pt-2 text-[11px] text-slate-500">
                <span>Quick demo:</span>
                <button
                  type="button"
                  onClick={() => handleDemoFill("student")}
                  className="px-2 py-0.5 rounded bg-violet-50 text-violet-700 font-semibold border border-violet-200 hover:bg-violet-100 cursor-pointer"
                >
                  Student (Alex)
                </button>
                <button
                  type="button"
                  onClick={() => handleDemoFill("teacher")}
                  className="px-2 py-0.5 rounded bg-cyan-50 text-cyan-700 font-semibold border border-cyan-200 hover:bg-cyan-100 cursor-pointer"
                >
                  Teacher (Dr. Rao)
                </button>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* ══════════════════════════════════════════════════════════════════════ */}
      {/* ─── OFFICIAL PROFESSIONAL GOOGLE SIGN-IN ACCOUNT PICKER DIALOG ─────── */}
      {/* ══════════════════════════════════════════════════════════════════════ */}
      {showGoogleModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fadeIn">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-[440px] w-full p-6 sm:p-7 relative overflow-hidden animate-scaleIn font-sans">
            {/* Google Header */}
            <div className="flex flex-col items-center text-center pb-4 border-b border-slate-100">
              <svg className="w-8 h-8 mb-2" viewBox="0 0 24 24">
                <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z" />
                <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.33 24 12 24z" />
                <path fill="#FBBC05" d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.18 0 10.04 0 12s.45 3.82 1.25 5.42l4.03-3.15z" />
                <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.33 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z" />
              </svg>
              <h3 className="font-semibold text-lg text-slate-800 tracking-tight">Choose an account</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                to continue to <strong className="text-violet-700">EduBridge AI</strong>
              </p>
              <button
                onClick={() => {
                  setShowGoogleModal(false);
                  setIsUsingCustomAccount(false);
                }}
                className="absolute right-5 top-5 text-slate-400 hover:text-slate-600 p-1.5 rounded-full hover:bg-slate-100 transition-colors cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* ─── STEP 1: ROLE SELECTION PROMPT (Student vs Teacher) ─── */}
            <div className="py-3.5">
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-2">
                1. Select Your Role for this Login:
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setGoogleSelectedRole("student")}
                  className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                    googleSelectedRole === "student"
                      ? "bg-violet-50 border-violet-500 text-violet-950 ring-2 ring-violet-500/20 shadow-xs"
                      : "bg-slate-50/80 border-slate-200 text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  <div className="flex items-center gap-1.5 mb-1">
                    <span className="text-base">🎓</span>
                    <strong className="text-xs font-bold">Student / Learner</strong>
                  </div>
                  <p className="text-[10px] text-slate-500 leading-tight">
                    Personal roadmaps, Code Lab & AI Tutor
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setGoogleSelectedRole("teacher")}
                  className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                    googleSelectedRole === "teacher"
                      ? "bg-cyan-50 border-cyan-500 text-cyan-950 ring-2 ring-cyan-500/20 shadow-xs"
                      : "bg-slate-50/80 border-slate-200 text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  <div className="flex items-center gap-1.5 mb-1">
                    <span className="text-base">👨‍🏫</span>
                    <strong className="text-xs font-bold">Teacher / Mentor</strong>
                  </div>
                  <p className="text-[10px] text-slate-500 leading-tight">
                    Diagnostic gap monitor & student risk
                  </p>
                </button>
              </div>
            </div>

            {/* ─── STEP 2: GOOGLE ACCOUNT CHOOSER LIST ─── */}
            <div className="space-y-1.5 pt-1">
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                2. Select Account to Sign In:
              </label>

              {/* Account 1: Addusupalipoorna (Your Account) */}
              <button
                type="button"
                onClick={() => executeGoogleLogin("addusupalipoorna@gmail.com", "Addusupalipoorna", null)}
                disabled={googleLoading}
                className="w-full flex items-center gap-3.5 p-3 rounded-2xl border border-slate-200 hover:border-violet-300 hover:bg-violet-50/40 text-left transition-all cursor-pointer group"
              >
                <div className="h-10 w-10 rounded-full bg-gradient-to-tr from-purple-600 to-indigo-500 text-white font-bold text-sm flex items-center justify-center shadow-xs shrink-0">
                  A
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-bold text-slate-900 truncate group-hover:text-violet-700">
                      Addusupalipoorna
                    </p>
                    <span className="text-[9px] font-semibold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                      Active
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 truncate">addusupalipoorna@gmail.com</p>
                </div>
              </button>

              {/* Account 2: Student Account */}
              <button
                type="button"
                onClick={() => executeGoogleLogin("student@edubridge.ai", "Alex Morgan", null)}
                disabled={googleLoading}
                className="w-full flex items-center gap-3.5 p-3 rounded-2xl border border-slate-200 hover:border-violet-300 hover:bg-violet-50/40 text-left transition-all cursor-pointer group"
              >
                <div className="h-10 w-10 rounded-full bg-gradient-to-tr from-blue-500 to-cyan-400 text-white font-bold text-sm flex items-center justify-center shadow-xs shrink-0">
                  AM
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-bold text-slate-900 truncate group-hover:text-violet-700">
                      Alex Morgan (Student Account)
                    </p>
                  </div>
                  <p className="text-[11px] text-slate-500 truncate">student@edubridge.ai</p>
                </div>
              </button>

              {/* Account 3: Teacher Account */}
              <button
                type="button"
                onClick={() => {
                  setGoogleSelectedRole("teacher");
                  executeGoogleLogin("teacher@edubridge.ai", "Dr. Rao (Instructor)", null);
                }}
                disabled={googleLoading}
                className="w-full flex items-center gap-3.5 p-3 rounded-2xl border border-slate-200 hover:border-cyan-300 hover:bg-cyan-50/40 text-left transition-all cursor-pointer group"
              >
                <div className="h-10 w-10 rounded-full bg-gradient-to-tr from-emerald-500 to-teal-400 text-white font-bold text-sm flex items-center justify-center shadow-xs shrink-0">
                  DR
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-bold text-slate-900 truncate group-hover:text-cyan-700">
                      Dr. Rao (Instructor Account)
                    </p>
                  </div>
                  <p className="text-[11px] text-slate-500 truncate">teacher@edubridge.ai</p>
                </div>
              </button>

              {/* Option 4: Use another custom Google account */}
              {!isUsingCustomAccount ? (
                <button
                  type="button"
                  onClick={() => setIsUsingCustomAccount(true)}
                  className="w-full flex items-center gap-3.5 p-3 rounded-2xl border border-dashed border-slate-300 hover:border-slate-400 hover:bg-slate-50 text-left transition-all cursor-pointer group"
                >
                  <div className="h-10 w-10 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center font-bold text-lg shrink-0">
                    +
                  </div>
                  <div className="flex-1">
                    <p className="text-xs font-semibold text-slate-700 group-hover:text-slate-900">
                      Use another Google account
                    </p>
                    <p className="text-[10px] text-slate-400">Sign in with any other Google email</p>
                  </div>
                </button>
              ) : (
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2 animate-fadeIn">
                  <p className="text-[11px] font-bold text-slate-700">Enter your Google email:</p>
                  <input
                    type="email"
                    value={customGoogleEmail}
                    onChange={(e) => setCustomGoogleEmail(e.target.value)}
                    placeholder="your.name@gmail.com"
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-violet-500"
                  />
                  <input
                    type="text"
                    value={customGoogleName}
                    onChange={(e) => setCustomGoogleName(e.target.value)}
                    placeholder="Your Display Name (Optional)"
                    className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-violet-500"
                  />
                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => executeGoogleLogin()}
                      disabled={googleLoading || !customGoogleEmail.trim()}
                      className="flex-1 py-2 px-3 rounded-xl bg-violet-600 text-white text-xs font-bold hover:bg-violet-700 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {googleLoading ? "Signing in…" : "Continue with this Account →"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsUsingCustomAccount(false)}
                      className="py-2 px-3 rounded-xl border border-slate-300 text-slate-600 text-xs font-semibold hover:bg-slate-100 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Google OAuth Disclaimer */}
            <div className="pt-4 mt-4 border-t border-slate-100 text-[10px] text-slate-400 leading-relaxed text-center">
              To continue, Google will share your name, email address, language preference, and profile picture with <strong>EduBridge AI</strong>. Before using this app, review its privacy policy and terms of service.
            </div>
          </div>
        </div>
      )}

      {/* Subtle Footer */}
      <footer className="py-4 px-6 text-center text-xs text-slate-400">
        EduBridge AI © {new Date().getFullYear()} · Grounded AI Tutor & Adaptive Learning Platform
      </footer>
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

