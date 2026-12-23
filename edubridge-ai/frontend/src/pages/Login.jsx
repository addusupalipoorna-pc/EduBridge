import { useEffect, useState } from "react";
import { Link, useNavigate, useLocation, useSearchParams } from "react-router-dom";
import { GoogleLogin } from "@react-oauth/google";
import { useAuth } from "../auth/AuthContext.jsx";
import { api } from "../api/client";

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || "";
const isConfiguredClientId =
  Boolean(GOOGLE_CLIENT_ID) &&
  !GOOGLE_CLIENT_ID.includes("example") &&
  GOOGLE_CLIENT_ID.endsWith(".apps.googleusercontent.com");

export default function AuthPage({ initialMode = "login" }) {
  const { user, login, signup, googleTokenLogin, googleFirebaseLogin, githubFirebaseLogin, resetPassword, firebaseEnabled } = useAuth();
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
  const [role, setRole] = useState("student");
  const [showPassword, setShowPassword] = useState(false);

  const [error, setError] = useState(() => searchParams.get("error") || "");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [githubLoading, setGithubLoading] = useState(false);

  useEffect(() => {
    if (user) {
      navigate(user.role === "teacher" ? "/teacher" : "/dashboard", { replace: true });
    }
  }, [user, navigate]);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      if (mode === "signup") {
        const loggedUser = await signup(name, email, password, role);
        navigate(loggedUser.role === "teacher" ? "/teacher" : "/dashboard");
      } else {
        const loggedUser = await login(email, password);
        navigate(loggedUser.role === "teacher" ? "/teacher" : "/dashboard");
      }
    } catch (err) {
      setError(err.message || "Authentication failed. Please check your credentials.");
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogleCredentialSuccess(credentialResponse) {
    if (!credentialResponse?.credential) {
      setError("Google did not return a valid credential token.");
      return;
    }
    setError("");
    setGoogleLoading(true);
    try {
      const loggedUser = await googleTokenLogin(credentialResponse.credential, role);
      navigate(loggedUser.role === "teacher" ? "/teacher" : "/dashboard");
    } catch (err) {
      setError(err.message || "Google Sign-In verification failed.");
    } finally {
      setGoogleLoading(false);
    }
  }

  async function handleGoogleOAuthRedirect() {
    setError("");
    setNotice("");
    setGoogleLoading(true);
    if (firebaseEnabled) {
      try {
        const loggedUser = await googleFirebaseLogin();
        navigate(loggedUser.role === "teacher" ? "/teacher" : "/dashboard");
        return;
      } catch (err) {
        const code = err?.code || "";
        if (code !== "auth/operation-not-allowed" && code !== "auth/configuration-not-found") {
          setError(err.message || "Firebase Google Sign-In failed.");
          setGoogleLoading(false);
          return;
        }
      }
    }
    window.location.href = api.googleOAuthUrl(role);
  }

  async function handleGithubLogin() {
    setError("");
    setNotice("");
    if (!firebaseEnabled) {
      setError("GitHub Sign-In requires Firebase Authentication configuration.");
      return;
    }
    setGithubLoading(true);
    try {
      const loggedUser = await githubFirebaseLogin();
      navigate(loggedUser?.role === "teacher" ? "/teacher" : "/dashboard", { replace: true });
    } catch (err) {
      setError(err?.message || "GitHub Sign-In failed. Please try again.");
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

        <Link
          to="/"
          className="text-xs font-semibold text-slate-500 hover:text-slate-900 px-3.5 py-2 rounded-xl hover:bg-slate-100 transition-colors"
        >
          ← Back to Home
        </Link>
      </header>

      {/* Main Auth Card */}
      <main className="flex-1 flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-md">
          <div className="bg-white rounded-3xl border border-slate-200/80 shadow-[0_20px_50px_rgba(0,0,0,0.06)] p-6 sm:p-8 backdrop-blur-xl relative">
            <div className="text-center mb-6">
              <h2 className="font-display font-black text-2xl sm:text-3xl text-slate-900 tracking-tight">
                {mode === "signup" ? "Create your account" : "Welcome back"}
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 mt-1.5">
                {mode === "signup"
                  ? "Start your AI-powered personalized learning path"
                  : "Sign in with Google or your EduBridge AI credentials"}
              </p>
            </div>

            {error && (
              <div className="mb-5 p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2.5">
                <span className="text-rose-500 font-bold shrink-0">⚠️</span>
                <span>{error}</span>
              </div>
            )}

            {notice && (
              <div className="mb-5 p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs flex items-center gap-2.5">
                <span className="text-emerald-600 font-bold shrink-0">✓</span>
                <span>{notice}</span>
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
                  mode === "signup" ? "text-violet-700" : "text-slate-400 hover:text-slate-600"
                }`}
              >
                Create Account
                {mode === "signup" && <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-violet-600 rounded-full" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setError("");
                }}
                className={`flex-1 pb-3 text-xs sm:text-sm font-semibold text-center transition-colors relative ${
                  mode === "login" ? "text-violet-700" : "text-slate-400 hover:text-slate-600"
                }`}
              >
                Sign In
                {mode === "login" && <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-violet-600 rounded-full" />}
              </button>
            </div>

            {/* Role Selector */}
            <div className="mb-4">
              <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                Account Role {mode === "login" ? "(for new Google sign-ins)" : ""}
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setRole("student")}
                  className={`p-2.5 rounded-2xl border text-left transition-all cursor-pointer ${
                    role === "student"
                      ? "bg-violet-50/80 border-violet-400 text-violet-900 shadow-xs"
                      : "bg-slate-50/50 border-slate-200 text-slate-600 hover:bg-slate-100/60"
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm">🎓</span>
                    <strong className="text-xs font-bold">Student</strong>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setRole("teacher")}
                  className={`p-2.5 rounded-2xl border text-left transition-all cursor-pointer ${
                    role === "teacher"
                      ? "bg-cyan-50/80 border-cyan-400 text-cyan-900 shadow-xs"
                      : "bg-slate-50/50 border-slate-200 text-slate-600 hover:bg-slate-100/60"
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm">👨‍🏫</span>
                    <strong className="text-xs font-bold">Teacher</strong>
                  </div>
                </button>
              </div>
            </div>

            {/* ─── REAL GOOGLE OAUTH 2.0 SIGN IN ─── */}
            <div className="mb-5 space-y-2.5">
              {isConfiguredClientId && (
                <div className="flex justify-center w-full">
                  <GoogleLogin
                    onSuccess={handleGoogleCredentialSuccess}
                    onError={() =>
                      setError(
                        "Google popup sign-in could not complete. Try the Google OAuth Redirect button below or check Authorized JavaScript origins."
                      )
                    }
                    useOneTap={false}
                    theme="outline"
                    size="large"
                    text={mode === "signup" ? "signup_with" : "signin_with"}
                    shape="pill"
                    width="360"
                  />
                </div>
              )}

              <button
                type="button"
                onClick={handleGoogleOAuthRedirect}
                disabled={googleLoading || githubLoading}
                className="w-full flex items-center justify-center gap-3 py-2.5 px-4 rounded-2xl border border-slate-200 hover:border-slate-300 hover:bg-slate-50/90 text-slate-800 text-xs sm:text-sm font-bold shadow-xs hover:shadow-md transition-all disabled:opacity-50 cursor-pointer"
              >
                {googleLoading ? (
                  <span className="h-4 w-4 rounded-full border-2 border-slate-700 border-t-transparent animate-spin" />
                ) : (
                  <svg className="w-4 h-4" viewBox="0 0 24 24">
                    <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z" />
                    <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.33 24 12 24z" />
                    <path fill="#FBBC05" d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.18 0 10.04 0 12s.45 3.82 1.25 5.42l4.03-3.15z" />
                    <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.33 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z" />
                  </svg>
                )}
                <span>Continue with Google OAuth</span>
              </button>

              <button
                type="button"
                onClick={handleGithubLogin}
                disabled={githubLoading || googleLoading}
                className="w-full flex items-center justify-center gap-3 py-2.5 px-4 rounded-2xl border border-slate-900 bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-bold shadow-xs hover:shadow-md transition-all disabled:opacity-50 cursor-pointer"
              >
                {githubLoading ? (
                  <span className="h-4 w-4 rounded-full border-2 border-white border-t-transparent animate-spin" />
                ) : (
                  <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fillRule="evenodd"
                      clipRule="evenodd"
                      d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"
                    />
                  </svg>
                )}
                <span>Continue with GitHub</span>
              </button>
            </div>

            {/* Divider */}
            <div className="flex items-center gap-3 mb-5">
              <div className="flex-1 h-px bg-slate-200" />
              <span className="text-[10px] font-mono text-slate-400 font-bold uppercase tracking-wider">
                OR USE EMAIL & PASSWORD
              </span>
              <div className="flex-1 h-px bg-slate-200" />
            </div>

            {/* Standard Email & Password Form */}
            <form onSubmit={handleSubmit} className="space-y-3.5">
              {mode === "signup" && (
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Enter your full name"
                    className="w-full bg-slate-50/70 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-800 focus:outline-none focus:border-violet-500 focus:bg-white transition-all"
                  />
                </div>
              )}

              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full bg-slate-50/70 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-800 focus:outline-none focus:border-violet-500 focus:bg-white transition-all"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    Password
                  </label>
                  {mode === "login" && firebaseEnabled && (
                    <button
                      type="button"
                      onClick={handleForgotPassword}
                      className="text-[11px] font-semibold text-violet-700 hover:underline cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full bg-slate-50/70 border border-slate-200 rounded-xl px-3.5 py-2.5 pr-12 text-xs sm:text-sm text-slate-800 focus:outline-none focus:border-violet-500 focus:bg-white transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer text-xs font-semibold"
                  >
                    {showPassword ? "Hide" : "Show"}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full mt-2 py-3 px-4 rounded-2xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white text-sm font-bold shadow-md hover:scale-[1.01] active:scale-[0.99] transition-all disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
              >
                {loading ? (
                  <span className="h-5 w-5 rounded-full border-2 border-white border-t-transparent animate-spin" />
                ) : (
                  <span>{mode === "signup" ? "Create Account →" : "Sign In →"}</span>
                )}
              </button>
            </form>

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
            </div>
          </div>
        </div>
      </main>

      <footer className="py-4 px-6 text-center text-xs text-slate-400">
        EduBridge AI © {new Date().getFullYear()} · Adaptive Learning Platform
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
