import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.jsx";
import { useTheme } from "../auth/ThemeContext.jsx";

const SEARCH_INDEX = [
  { type: "Course", title: "Python Developer Track", path: "/courses", subtitle: "Core syntax, functions, OOP, and APIs" },
  { type: "Course", title: "Data Structures & Algorithms", path: "/courses", subtitle: "Trees, recursion, dynamic programming" },
  { type: "Topic", title: "Python Functions & Return Signatures", path: "/learn/python-functions", subtitle: "Topic · Def keyword, return vs print" },
  { type: "Topic", title: "Lists & Loops Iteration", path: "/learn/python-lists-loops", subtitle: "Topic · Comprehensions and nested loops" },
  { type: "Topic", title: "Dictionaries & OOP Classes", path: "/learn/python-dicts-oop", subtitle: "Topic · Hash lookups, __init__, methods" },
  { type: "Practice", title: "Function Return Signature Validation", path: "/practice", subtitle: "Practice · Easy" },
  { type: "Practice", title: "Even Squares List Comprehension", path: "/practice", subtitle: "Practice · Medium" },
  { type: "Project", title: "Real-Time Telemetry Data Analyzer", path: "/projects", subtitle: "Capstone Project · Python" },
  { type: "Project", title: "Grounded CLI Diagnostic Copilot", path: "/projects", subtitle: "Capstone Project · AI/RAG" },
];

export default function TopBar({ title = "Dashboard", onOpenProfile }) {
  const { user } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const [query, setQuery] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const searchRef = useRef(null);

  const results = query.trim()
    ? SEARCH_INDEX.filter(
        (item) =>
          item.title.toLowerCase().includes(query.toLowerCase()) ||
          item.subtitle.toLowerCase().includes(query.toLowerCase()) ||
          item.type.toLowerCase().includes(query.toLowerCase())
      )
    : [];

  useEffect(() => {
    function handleClickOutside(e) {
      if (searchRef.current && !searchRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const initials = (user?.name || "?")
    .split(" ")
    .map((s) => s[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <header className="h-16 shrink-0 border-b border-slate-800 bg-[#080B14]/80 backdrop-blur-xl flex items-center gap-4 px-4 md:px-6 transition-colors duration-300 relative z-30">
      <h1 className="font-display font-semibold text-lg text-white hidden sm:block animate-fadeIn">
        {title}
      </h1>

      {/* Global Search Bar */}
      <div ref={searchRef} className="flex-1 max-w-md ml-2 relative">
        <div className="relative">
          <svg
            viewBox="0 0 24 24"
            className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="m21 21-4.3-4.3" />
          </svg>
          <input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setIsOpen(true);
            }}
            onFocus={() => setIsOpen(true)}
            placeholder="Search courses, topics, problems, projects…"
            className="w-full bg-[#121829] border border-slate-800 rounded-xl pl-9 pr-3 py-2 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-violet-500 focus:border-violet-500 transition-all"
          />
        </div>

        {/* Live Search Results Dropdown */}
        {isOpen && query.trim() && (
          <div className="absolute top-full left-0 right-0 mt-2 bg-[#121829] border border-slate-800 rounded-2xl shadow-2xl overflow-hidden z-50 animate-scaleIn divide-y divide-slate-800/60">
            {results.length === 0 ? (
              <div className="p-4 text-xs text-slate-400 text-center">
                No matching topics or courses found for &quot;{query}&quot;
              </div>
            ) : (
              results.map((r, i) => (
                <div
                  key={i}
                  onClick={() => {
                    navigate(r.path);
                    setIsOpen(false);
                    setQuery("");
                  }}
                  className="p-3 hover:bg-slate-800/40 cursor-pointer flex items-center justify-between transition-colors group"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-[9px] font-mono font-bold uppercase px-1.5 py-0.5 rounded bg-slate-900 text-violet-400 border border-slate-800">
                        {r.type}
                      </span>
                      <p className="text-xs font-semibold text-slate-200 group-hover:text-violet-300 transition-colors">
                        {r.title}
                      </p>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5">{r.subtitle}</p>
                  </div>
                  <span className="text-xs text-slate-500 group-hover:text-violet-400">→</span>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      <div className="ml-auto flex items-center gap-3">
        {/* Theme Toggle Button */}
        <button
          onClick={toggleTheme}
          title={`Switch to ${theme === "dark" ? "Light" : "Dark"} Mode`}
          className="h-9 w-9 rounded-xl bg-[#121829] border border-slate-800 hover:border-violet-500/40 text-slate-300 hover:text-white flex items-center justify-center transition-all duration-200"
        >
          {theme === "dark" ? (
            <svg viewBox="0 0 24 24" className="h-4 w-4 text-amber-400" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="4" />
              <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" className="h-4 w-4 text-violet-600" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
            </svg>
          )}
        </button>

        {/* Learning Streak */}
        <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/10 border border-amber-500/25 text-amber-400 text-xs font-medium animate-fadeIn">
          <span>🔥</span>
          <span>{user?.streak ?? 4}d streak</span>
        </div>

        {/* XP */}
        <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-violet-500/10 border border-violet-500/25 text-violet-300 text-xs font-medium">
          <span>⚡ {user?.xp ?? 50} XP</span>
        </div>

        {/* Profile Avatar Button */}
        <button
          onClick={onOpenProfile}
          title="Open User Profile Settings"
          className="focus:outline-none"
        >
          {user?.avatar_url ? (
            <img
              src={user.avatar_url}
              alt={user.name}
              className="h-9 w-9 rounded-full object-cover border border-violet-500/40 shadow-glowViolet shrink-0 hover:scale-110 transition-transform duration-200 cursor-pointer"
            />
          ) : (
            <div className="h-9 w-9 rounded-full bg-gradient-to-br from-violet-600 to-cyan-500 flex items-center justify-center text-xs font-semibold text-white shrink-0 shadow-glowViolet cursor-pointer hover:scale-110 transition-transform duration-200">
              {initials}
            </div>
          )}
        </button>
      </div>
    </header>
  );
}
