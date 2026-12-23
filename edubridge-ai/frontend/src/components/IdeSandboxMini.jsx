import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTheme } from "../auth/ThemeContext.jsx";
import { api } from "../api/client";

export default function IdeSandboxMini({ onRun }) {
  const navigate = useNavigate();
  const { theme } = useTheme();
  const isLight = theme === "light";

  const [code, setCode] = useState(`def greet():\n    return "Hi"\nprint(greet())`);
  const [output, setOutput] = useState(null);
  const [running, setRunning] = useState(false);

  async function handleRun() {
    setRunning(true);
    try {
      const res = await api.executeCode(code, "python");
      const out = res.stderr ? `Error:\n${res.stderr}` : res.stdout || "(No output)";
      setOutput(out);
      if (onRun) onRun(res);
    } catch (err) {
      setOutput(`Execution error: ${err.message}`);
    } finally {
      setRunning(false);
    }
  }

  return (
    <div
      className={`w-full rounded-3xl p-4.5 flex flex-col justify-between relative overflow-hidden transition-all duration-300 border ${
        isLight
          ? "bg-white/95 border-slate-200 shadow-[0_10px_35px_rgba(0,0,0,0.06)] hover:border-slate-300"
          : "bg-[#0F1424] border-slate-800/90 shadow-2xl hover:border-slate-700/80"
      }`}
    >
      {/* Header */}
      <div
        className={`flex items-center justify-between pb-3 border-b mb-3 ${
          isLight ? "border-slate-200" : "border-slate-800/80"
        }`}
      >
        <div className="flex items-center gap-2">
          <div className="flex gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
          </div>
          <span
            className={`text-[11px] font-mono font-bold uppercase tracking-wider ml-1 ${
              isLight ? "text-slate-700" : "text-slate-400"
            }`}
          >
            IDE SANDBOX
          </span>
        </div>
        <span className={`text-xs font-mono ${isLight ? "text-slate-500" : "text-slate-500"}`}>
          python3.12
        </span>
      </div>

      {/* Code Editor Area */}
      <div
        className={`rounded-2xl border p-3 font-mono text-xs min-h-[95px] relative transition-colors ${
          isLight
            ? "bg-slate-50/90 border-slate-200 text-slate-800"
            : "bg-[#080B14] border-slate-800 text-slate-200"
        }`}
      >
        <div className="flex gap-3">
          <div
            className={`select-none text-[11px] text-right font-mono ${
              isLight ? "text-slate-400" : "text-slate-600"
            }`}
          >
            1<br />2
          </div>
          <textarea
            value={code}
            onChange={(e) => setCode(e.target.value)}
            spellCheck="false"
            className={`w-full bg-transparent resize-none focus:outline-none font-mono text-xs leading-relaxed ${
              isLight ? "text-emerald-700 font-semibold" : "text-emerald-400"
            }`}
            rows={2}
          />
        </div>

        {/* Live execution output */}
        {output && (
          <div
            className={`mt-2 pt-2 border-t text-[11px] font-mono animate-fadeIn ${
              isLight
                ? "border-slate-200 text-cyan-700 font-semibold"
                : "border-slate-800/80 text-cyan-300"
            }`}
          >
            {output}
          </div>
        )}
      </div>

      {/* Bottom Tool Bar */}
      <div
        className={`flex items-center justify-between pt-3 mt-3 border-t ${
          isLight ? "border-slate-200" : "border-slate-800/60"
        }`}
      >
        <div className="flex items-center gap-1.5 text-slate-500">
          <button
            onClick={() => navigate("/learn/python-functions")}
            title="Expand Full IDE"
            className={`p-1.5 rounded-lg transition-colors ${
              isLight
                ? "hover:bg-slate-100 text-slate-600 hover:text-slate-900"
                : "hover:bg-slate-800 text-slate-400 hover:text-slate-200"
            }`}
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 8V4m0 0h4M4 4l5 5m11-1V4m0 0h-4m4 0l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5l-5-5m5 5v-4m0 4h-4" />
            </svg>
          </button>
          <button
            onClick={() => setOutput(null)}
            title="Clear Console"
            className={`p-1.5 rounded-lg transition-colors text-[11px] font-mono ${
              isLight
                ? "hover:bg-slate-100 text-slate-600 hover:text-slate-900"
                : "hover:bg-slate-800 text-slate-400 hover:text-slate-200"
            }`}
          >
            ↺
          </button>
        </div>

        <button
          onClick={handleRun}
          disabled={running}
          className="px-4 py-1.5 rounded-xl font-bold text-xs text-white shadow-md hover:scale-105 active:scale-95 transition-all duration-200"
          style={{
            background: "linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)",
          }}
        >
          {running ? "Running…" : "Run/Submit"}
        </button>
      </div>
    </div>
  );
}
