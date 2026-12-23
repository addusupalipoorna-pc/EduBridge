import { useEffect, useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  LayoutGrid,
  BookOpen,
  GitBranch,
  Code2,
  Sparkles,
  Target,
  Layers,
  BarChart3,
  Brain,
  CalendarClock,
  FileText,
  NotebookPen,
  ListChecks,
  Users,
  LogOut,
  X,
  Clock,
  AlertTriangle,
  ShieldCheck,
} from "lucide-react";
import { useAuth } from "../auth/AuthContext.jsx";
import { useTheme } from "../auth/ThemeContext.jsx";

const CORE_ITEMS = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutGrid },
  { to: "/tracker", label: "Study Tracker", icon: NotebookPen },
  { to: "/retention", label: "Retention AI", icon: Brain },
  { to: "/planner", label: "Revision Planner", icon: CalendarClock },
  { to: "/recall", label: "Delayed Recall", icon: Clock },
  { to: "/gaps", label: "Learning Gaps", icon: AlertTriangle },
  { to: "/quizzes", label: "AI Quiz Studio", icon: ListChecks },
  { to: "/pdf-lab", label: "PDF Lab & RAG", icon: FileText },
  { to: "/analytics", label: "Analytics & Graph", icon: BarChart3 },
  { to: "/privacy", label: "Privacy & AI Ethics", icon: ShieldCheck },
];

const CURRICULUM_ITEMS = [
  { to: "/courses", label: "Courses", icon: BookOpen },
  { to: "/roadmaps", label: "Roadmaps", icon: GitBranch },
  { to: "/codelab", label: "Code Lab", icon: Code2 },
  { to: "/tutor", label: "AI Tutor", icon: Sparkles },
  { to: "/practice", label: "Practice", icon: Target },
  { to: "/projects", label: "Projects", icon: Layers },
];

export default function Sidebar({ onOpenProfile }) {
  const { user, logout } = useAuth();
  const { theme } = useTheme();
  const isLight = theme === "light";
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const handler = () => setMobileOpen((prev) => !prev);
    window.addEventListener("edubridge:toggle-mobile-nav", handler);
    return () => window.removeEventListener("edubridge:toggle-mobile-nav", handler);
  }, []);

  const initials = (user?.name || "?")
    .split(" ")
    .map((s) => s[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  const NavContent = ({ isMobile = false }) => (
    <div className="flex flex-col h-full relative">
      {/* Subtle gradient orb inside sidebar */}
      <div
        className="absolute bottom-0 left-0 w-40 h-40 rounded-full pointer-events-none opacity-20"
        style={{
          background: "radial-gradient(circle, rgba(139,107,255,0.6) 0%, transparent 70%)",
          filter: "blur(30px)",
        }}
      />

      {/* Logo */}
      <div
        className={`h-16 flex items-center justify-between gap-3 px-4 border-b shrink-0 ${
          isLight ? "border-slate-200" : "border-slate-800"
        }`}
      >
        <div
          onClick={() => {
            navigate("/dashboard");
            setMobileOpen(false);
          }}
          className="flex items-center gap-3 cursor-pointer"
        >
          <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-violet-600 to-indigo-500 flex items-center justify-center text-white shadow-glowViolet shrink-0">
            <Sparkles className="h-[18px] w-[18px]" />
          </div>
          <div className={`${isMobile ? "flex" : "hidden lg:flex"} flex-col`}>
            <span
              className={`font-display font-bold text-sm tracking-tight leading-tight ${
                isLight ? "text-slate-900" : "text-white"
              }`}
            >
              EduBridge
            </span>
            <span className="text-[10px] text-violet-400 font-medium tracking-widest uppercase">
              AI Platform
            </span>
          </div>
        </div>
        {isMobile && (
          <button
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation menu"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/50"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Nav */}
      <nav aria-label="Primary Navigation" className="flex-1 py-3 overflow-y-auto flex flex-col gap-1 px-2 relative z-10">
        <p className={`px-3 pt-1 pb-1 text-[10px] font-mono uppercase tracking-wider text-slate-500 ${isMobile ? "block" : "hidden lg:block"}`}>
          Adaptive AI Suite
        </p>
        {CORE_ITEMS.map((it) => (
          <NavLink
            key={it.to}
            to={it.to}
            onClick={() => setMobileOpen(false)}
            className={({ isActive }) =>
              `group relative flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-medium transition-all duration-200 ${
                isActive
                  ? "bg-violet-600/15 text-violet-400 border border-violet-500/30 shadow-xs"
                  : isLight
                  ? "text-slate-600 hover:text-slate-900 hover:bg-slate-100 border border-transparent"
                  : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/40 border border-transparent"
              }`
            }
          >
            <it.icon className="h-4 w-4 shrink-0" />
            <span className={isMobile ? "block" : "hidden lg:block"}>{it.label}</span>
          </NavLink>
        ))}

        <div className={`mx-3 my-2 h-px ${isLight ? "bg-slate-200" : "bg-slate-800"}`} />
        <p className={`px-3 pb-1 text-[10px] font-mono uppercase tracking-wider text-slate-500 ${isMobile ? "block" : "hidden lg:block"}`}>
          Courses & Labs
        </p>
        {CURRICULUM_ITEMS.map((it) => (
          <NavLink
            key={it.to}
            to={it.to}
            onClick={() => setMobileOpen(false)}
            className={({ isActive }) =>
              `group relative flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-medium transition-all duration-200 ${
                isActive
                  ? "bg-violet-600/15 text-violet-400 border border-violet-500/30"
                  : isLight
                  ? "text-slate-600 hover:text-slate-900 hover:bg-slate-100 border border-transparent"
                  : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/40 border border-transparent"
              }`
            }
          >
            <it.icon className="h-4 w-4 shrink-0" />
            <span className={isMobile ? "block" : "hidden lg:block"}>{it.label}</span>
          </NavLink>
        ))}

        <div className={`mx-3 my-2 h-px ${isLight ? "bg-slate-200" : "bg-slate-800"}`} />

        <NavLink
          to="/teacher"
          onClick={() => setMobileOpen(false)}
          className={({ isActive }) =>
            `group relative flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-medium transition-all duration-200 ${
              isActive
                ? "bg-cyan-500/15 text-cyan-400 border border-cyan-500/30"
                : isLight
                ? "text-slate-600 hover:text-slate-900 hover:bg-slate-100 border border-transparent"
                : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/40 border border-transparent"
            }`
          }
        >
          <Users className="h-4 w-4 shrink-0" />
          <span className={isMobile ? "block" : "hidden lg:block"}>Teacher View</span>
        </NavLink>
      </nav>

      {/* User info + logout */}
      <div className={`p-2 border-t relative z-10 shrink-0 ${isLight ? "border-slate-200" : "border-slate-800"}`}>
        {user && (
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              onOpenProfile?.();
            }}
            title="Edit Profile Settings"
            className={`w-full ${isMobile ? "flex" : "hidden lg:flex"} items-center gap-2.5 px-2.5 py-2 mb-1.5 rounded-xl border transition-all text-left group ${
              isLight
                ? "bg-slate-50 border-slate-200 hover:border-violet-400"
                : "bg-[#121829] border-slate-800 hover:border-violet-500/40 hover:bg-violet-950/20"
            }`}
          >
            {user.avatar_url ? (
              <img
                src={user.avatar_url}
                alt={user.name}
                className="h-8 w-8 rounded-full object-cover border border-violet-500/40 shrink-0"
              />
            ) : (
              <div className="h-8 w-8 rounded-full bg-gradient-to-br from-violet-600 to-indigo-500 flex items-center justify-center text-[10px] font-bold text-white shrink-0">
                {initials}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className={`text-xs font-semibold truncate ${isLight ? "text-slate-900" : "text-slate-200"}`}>
                {user.name || "Student"}
              </p>
              <p className="text-[10px] text-slate-400 truncate">{user.email || ""}</p>
            </div>
            <span className="text-xs text-slate-500 group-hover:text-violet-400">⚙</span>
          </button>
        )}
        <button
          onClick={() => {
            logout();
            navigate("/login");
          }}
          className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-medium text-slate-400 hover:text-rose-400 hover:bg-rose-950/20 transition-all duration-200"
        >
          <LogOut className="h-4 w-4 shrink-0" />
          <span className={isMobile ? "block" : "hidden lg:block"}>Log out</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside
        className={`hidden md:flex md:w-[72px] lg:w-[232px] flex-col shrink-0 border-r transition-colors duration-300 relative z-20 ${
          isLight ? "border-slate-200 bg-white" : "border-slate-800 bg-[#080B14]"
        }`}
      >
        <NavContent />
      </aside>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-50 md:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileOpen(false)}
              className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            />
            <motion.aside
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ type: "spring", damping: 28, stiffness: 280 }}
              className={`relative w-64 max-w-[80vw] h-full border-r shadow-2xl z-10 ${
                isLight ? "bg-white border-slate-200" : "bg-[#080B14] border-slate-800"
              }`}
            >
              <NavContent isMobile />
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
