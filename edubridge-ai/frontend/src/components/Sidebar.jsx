import { NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.jsx";
import { useTheme } from "../auth/ThemeContext.jsx";

const items = [
  { to: "/dashboard", label: "Dashboard", icon: IconGrid },
  { to: "/courses", label: "Courses", icon: IconBook },
  { to: "/roadmaps", label: "Roadmaps", icon: IconRoute },
  { to: "/codelab", label: "Code Lab", icon: IconCode },
  { to: "/tutor", label: "AI Tutor", icon: IconSpark },
  { to: "/practice", label: "Practice", icon: IconTarget },
  { to: "/projects", label: "Projects", icon: IconLayers },
  { to: "/dashboard#progress", label: "Progress", icon: IconChart },
];

export default function Sidebar({ onOpenProfile }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  function handleNavClick(to) {
    if (to.includes("#")) {
      const hash = to.split("#")[1];
      const el = document.getElementById(hash);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }
  }

  const initials = (user?.name || "?")
    .split(" ")
    .map((s) => s[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <aside className="hidden md:flex md:w-[76px] lg:w-[220px] flex-col shrink-0 border-r border-slate-800 bg-[#080B14] transition-colors duration-300 relative z-20">
      {/* Subtle gradient orb inside sidebar */}
      <div
        className="absolute bottom-0 left-0 w-40 h-40 rounded-full pointer-events-none opacity-20"
        style={{
          background: "radial-gradient(circle, rgba(139,107,255,0.6) 0%, transparent 70%)",
          filter: "blur(30px)",
        }}
      />

      {/* Logo */}
      <div className="h-16 flex items-center gap-3 px-4 border-b border-slate-800">
        <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-violet-600 to-indigo-500 flex items-center justify-center text-white shadow-glowViolet shrink-0 relative">
          <IconSpark className="h-4.5 w-4.5" style={{ width: 18, height: 18 }} />
        </div>
        <div className="hidden lg:flex flex-col">
          <span className="font-display font-bold text-sm text-white tracking-tight leading-tight">EduBridge</span>
          <span className="text-[10px] text-violet-400 font-medium tracking-widest uppercase">AI Platform</span>
        </div>
      </div>

      {/* Nav */}
      <nav className="flex-1 py-4 flex flex-col gap-1 px-2 relative z-10">
        {items.map((it) => (
          <NavLink
            key={it.label}
            to={it.to}
            onClick={() => handleNavClick(it.to)}
            className={({ isActive }) =>
              `group relative flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 ${
                isActive && !it.to.includes("#")
                  ? "bg-violet-600/10 text-violet-400 border border-violet-500/20"
                  : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/40 border border-transparent"
              }`
            }
          >
            {({ isActive }) => (
              <>
                <it.icon
                  className={`h-[18px] w-[18px] shrink-0 transition-all duration-200 ${
                    isActive && !it.to.includes("#") ? "text-violet-400" : "group-hover:text-violet-400"
                  }`}
                />
                <span className="hidden lg:block">{it.label}</span>
              </>
            )}
          </NavLink>
        ))}

        {/* Teacher View Switcher */}
        <NavLink
          to="/teacher"
          className={({ isActive }) =>
            `group relative flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 ${
              isActive
                ? "bg-cyan-500/10 text-cyan-400 border border-cyan-500/20"
                : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/40 border border-transparent"
            }`
          }
        >
          <IconUsers className="h-[18px] w-[18px] shrink-0" />
          <span className="hidden lg:block">Teacher View</span>
        </NavLink>

        {/* Separator */}
        <div className="mx-3 my-2 h-px bg-slate-800" />
      </nav>

      {/* User info + logout */}
      <div className="p-2 border-t border-slate-800 relative z-10">
        {user && (
          <button
            type="button"
            onClick={onOpenProfile}
            title="Edit Profile Settings"
            className="w-full hidden lg:flex items-center gap-2.5 px-2.5 py-2 mb-1.5 rounded-xl bg-[#121829] border border-slate-800 hover:border-violet-500/40 hover:bg-violet-950/20 transition-all text-left group"
          >
            {user.avatar_url ? (
              <img
                src={user.avatar_url}
                alt={user.name}
                className="h-8 w-8 rounded-full object-cover border border-violet-500/40 shrink-0 group-hover:scale-105 transition-transform"
              />
            ) : (
              <div className="h-8 w-8 rounded-full bg-gradient-to-br from-violet-600 to-indigo-500 flex items-center justify-center text-[10px] font-bold text-white shrink-0">
                {initials}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-slate-200 truncate group-hover:text-violet-300 transition-colors">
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
          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-slate-400 hover:text-rose-400 hover:bg-rose-950/20 transition-all duration-200"
        >
          <IconLogout className="h-[18px] w-[18px] shrink-0" />
          <span className="hidden lg:block">Log out</span>
        </button>
      </div>
    </aside>
  );
}

function IconGrid(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" {...props}>
      <rect x="3" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="14" width="7" height="7" rx="1.5" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" />
    </svg>
  );
}

function IconBook(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" {...props}>
      <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
      <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
    </svg>
  );
}

function IconRoute(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" {...props}>
      <circle cx="6" cy="19" r="3" />
      <path d="M9 19h8.5a4.5 4.5 0 0 0 0-9H7a4 4 0 0 1 0-8h11" />
      <circle cx="18" cy="5" r="3" />
    </svg>
  );
}

function IconTarget(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" {...props}>
      <circle cx="12" cy="12" r="10" />
      <circle cx="12" cy="12" r="6" />
      <circle cx="12" cy="12" r="2" />
    </svg>
  );
}

function IconLayers(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" {...props}>
      <path d="m12 2 10 5-10 5L2 7l10-5Z" />
      <path d="m2 17 10 5 10-5" />
      <path d="m2 12 10 5 10-5" />
    </svg>
  );
}

function IconChart(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" {...props}>
      <line x1="18" y1="20" x2="18" y2="10" />
      <line x1="12" y1="20" x2="12" y2="4" />
      <line x1="6" y1="20" x2="6" y2="14" />
    </svg>
  );
}

function IconSpark(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" {...props}>
      <path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3L12 3Z" />
    </svg>
  );
}

function IconUsers(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" {...props}>
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  );
}

function IconCode(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" {...props}>
      <polyline points="16 18 22 12 16 6" />
      <polyline points="8 6 2 12 8 18" />
    </svg>
  );
}

function IconLogout(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" {...props}>
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <polyline points="16 17 21 12 16 7" />
      <line x1="21" y1="12" x2="9" y2="12" />
    </svg>
  );
}
