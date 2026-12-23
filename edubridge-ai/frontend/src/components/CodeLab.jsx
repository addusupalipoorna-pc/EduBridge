import { useState, useEffect } from "react";
import { api } from "../api/client";
import { useTheme } from "../auth/ThemeContext.jsx";
import { CODING_QUESTIONS } from "../data/codingQuestions.js";

export default function CodeLab({ initialQuestionId, onComplete }) {
  const { theme } = useTheme();
  const isLight = theme === "light";

  const [selectedQuestionId, setSelectedQuestionId] = useState(
    initialQuestionId || CODING_QUESTIONS[0].id
  );
  const activeQuestion =
    CODING_QUESTIONS.find((q) => q.id === selectedQuestionId) || CODING_QUESTIONS[0];

  const [code, setCode] = useState(activeQuestion.starter_code);
  const [activeTab, setActiveTab] = useState("tests"); // "tests" | "terminal" | "hints"
  const [running, setRunning] = useState(false);
  const [evaluating, setEvaluating] = useState(false);
  const [sandboxState, setSandboxState] = useState(null);

  const [terminalOutput, setTerminalOutput] = useState(null);
  const [terminalError, setTerminalError] = useState(null);
  const [executionTime, setExecutionTime] = useState(null);

  const [testResults, setTestResults] = useState(null);
  const [revealedClues, setRevealedClues] = useState({});
  const [aiCustomHint, setAiCustomHint] = useState(null);
  const [aiHintLoading, setAiHintLoading] = useState(false);

  useEffect(() => {
    api
      .sandboxStatus()
      .then((s) => setSandboxState(s))
      .catch(() => setSandboxState({ enabled: false, mode: "disabled", reason: "Sandbox status unavailable." }));
  }, []);

  // When question changes, reset state
  useEffect(() => {
    setCode(activeQuestion.starter_code);
    setTerminalOutput(null);
    setTerminalError(null);
    setTestResults(null);
    setRevealedClues({});
    setAiCustomHint(null);
  }, [activeQuestion.id]);

  function toggleClue(index) {
    setRevealedClues((prev) => ({
      ...prev,
      [index]: !prev[index],
    }));
  }

  function handleAskAiHint() {
    setAiHintLoading(true);
    setTimeout(() => {
      setAiCustomHint(
        `AI Tutor Tip for ${activeQuestion.title}: Check your return types carefully. Ensure you are returning the computed value directly instead of storing it without returning or writing it solely to stdout.`
      );
      setAiHintLoading(false);
    }, 600);
  }

  async function handleRunCode() {
    setRunning(true);
    setTerminalOutput(null);
    setTerminalError(null);
    setActiveTab("terminal");

    try {
      const token = localStorage.getItem("edubridge_token");
      const res = await fetch("/api/execute", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: token ? `Bearer ${token}` : "",
        },
        body: JSON.stringify({
          code,
          language: activeQuestion.language || "python",
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setTerminalOutput("");
        setTerminalError(data.error || `Sandbox execution unavailable (${res.status}).`);
        setExecutionTime(null);
        return;
      }
      setTerminalOutput(data.stdout || "");
      setTerminalError(data.stderr || "");
      setExecutionTime(data.time_ms ?? 0);
    } catch (err) {
      setTerminalOutput("");
      setTerminalError(err.message || "Code execution service unreachable.");
      setExecutionTime(null);
    } finally {
      setRunning(false);
    }
  }

  async function handleSubmitEvaluation() {
    setEvaluating(true);
    setActiveTab("tests");
    setTestResults(null);

    try {
      const token = localStorage.getItem("edubridge_token");
      const res = await fetch("/api/execute", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: token ? `Bearer ${token}` : "",
        },
        body: JSON.stringify({
          code,
          language: activeQuestion.language || "python",
          test_cases: activeQuestion.test_cases,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setTestResults({
          sandboxDisabled: true,
          error: data.error || `Execution sandbox unavailable (${res.status}).`,
          all_passed: false,
          passed_count: 0,
          total_count: activeQuestion.test_cases.length,
          total_time_ms: 0,
          test_cases_results: [],
        });
        return;
      }
      setTestResults(data);
      if (data.all_passed && onComplete) {
        onComplete(activeQuestion.id);
      }
    } catch (err) {
      setTestResults({
        sandboxDisabled: true,
        error: err.message || "Code execution service unreachable.",
        all_passed: false,
        passed_count: 0,
        total_count: activeQuestion.test_cases.length,
        total_time_ms: 0,
        test_cases_results: [],
      });
    } finally {
      setEvaluating(false);
    }
  }

  return (
    <div
      className={`rounded-3xl border shadow-2xl overflow-hidden transition-all duration-300 flex flex-col ${
        isLight
          ? "bg-white/95 border-slate-200 shadow-[0_10px_35px_rgba(0,0,0,0.06)]"
          : "bg-[#0F1424] border-slate-800/90 shadow-2xl"
      }`}
    >
      {/* ─── Top Code Lab Bar ─── */}
      <div
        className={`px-5 py-3.5 border-b flex flex-wrap items-center justify-between gap-4 transition-colors ${
          isLight ? "bg-slate-50 border-slate-200" : "bg-[#121829] border-slate-800"
        }`}
      >
        <div className="flex items-center gap-3">
          <span className="text-xl">⚡</span>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono font-bold uppercase tracking-wider text-violet-500">
                Interactive Code Lab
              </span>
              <span
                className={`text-[10px] font-mono px-2 py-0.5 rounded-full border font-bold ${
                  sandboxState?.enabled
                    ? "bg-emerald-500/10 text-emerald-500 border-emerald-500/20"
                    : "bg-amber-500/10 text-amber-400 border-amber-500/30"
                }`}
              >
                {sandboxState?.enabled ? "Docker Sandbox Ready" : "Sandbox Disabled (Host Mode)"}
              </span>
            </div>
            <h2 className={`font-display font-bold text-sm sm:text-base ${isLight ? "text-slate-900" : "text-white"}`}>
              {activeQuestion.title}
            </h2>
          </div>
        </div>

        {/* Question Selector & Reset */}
        <div className="flex items-center gap-2">
          <select
            value={selectedQuestionId}
            onChange={(e) => setSelectedQuestionId(e.target.value)}
            className={`text-xs font-semibold px-3 py-1.5 rounded-xl border focus:outline-none focus:ring-1 focus:ring-violet-500 cursor-pointer ${
              isLight
                ? "bg-white border-slate-300 text-slate-800"
                : "bg-[#080B14] border-slate-700 text-slate-200"
            }`}
          >
            {CODING_QUESTIONS.map((q) => (
              <option key={q.id} value={q.id}>
                {q.title} ({q.difficulty})
              </option>
            ))}
          </select>

          <button
            onClick={() => setCode(activeQuestion.starter_code)}
            title="Reset Starter Code"
            className={`p-1.5 px-2.5 rounded-xl border text-xs font-mono transition-colors ${
              isLight
                ? "bg-white border-slate-300 text-slate-600 hover:bg-slate-100"
                : "bg-[#080B14] border-slate-700 text-slate-400 hover:text-white hover:bg-slate-800"
            }`}
          >
            ↺ Reset
          </button>
        </div>
      </div>

      {/* ─── Main Two-Column Split Layout ─── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[580px]">
        {/* ═════════════════════════════════════════════════════════════════ */}
        {/* LEFT COLUMN: Problem Statement, Examples, Constraints, & Clues   */}
        {/* ═════════════════════════════════════════════════════════════════ */}
        <div
          className={`lg:col-span-5 p-5 border-b lg:border-b-0 lg:border-r overflow-y-auto max-h-[640px] space-y-5 ${
            isLight ? "border-slate-200 bg-slate-50/40" : "border-slate-800/80 bg-[#080B14]/40"
          }`}
        >
          {/* Difficulty & Tags */}
          <div className="flex items-center gap-2 flex-wrap">
            <span
              className={`text-[10px] font-mono font-bold px-2.5 py-0.5 rounded-full border uppercase ${
                activeQuestion.difficulty === "Easy"
                  ? "bg-emerald-500/10 text-emerald-500 border-emerald-500/20"
                  : activeQuestion.difficulty === "Medium"
                  ? "bg-amber-500/10 text-amber-500 border-amber-500/20"
                  : "bg-rose-500/10 text-rose-500 border-rose-500/20"
              }`}
            >
              {activeQuestion.difficulty}
            </span>
            <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full border ${
              isLight ? "bg-white border-slate-200 text-slate-600" : "bg-[#121829] border-slate-800 text-slate-400"
            }`}>
              {activeQuestion.category}
            </span>
            {activeQuestion.tags.map((t) => (
              <span key={t} className="text-[10px] text-slate-500 font-mono">
                #{t}
              </span>
            ))}
          </div>

          {/* Description */}
          <div>
            <h3 className={`font-bold text-xs uppercase tracking-wider mb-1.5 ${isLight ? "text-slate-500" : "text-slate-400"}`}>
              Problem Statement
            </h3>
            <div className={`text-xs sm:text-sm leading-relaxed whitespace-pre-line ${isLight ? "text-slate-800" : "text-slate-300"}`}>
              {activeQuestion.description}
            </div>
          </div>

          {/* Examples Cards */}
          <div className="space-y-3">
            <h3 className={`font-bold text-xs uppercase tracking-wider ${isLight ? "text-slate-500" : "text-slate-400"}`}>
              Example Cases
            </h3>
            {activeQuestion.examples.map((ex, idx) => (
              <div
                key={idx}
                className={`p-3.5 rounded-2xl border text-xs space-y-1.5 ${
                  isLight ? "bg-white border-slate-200 shadow-xs" : "bg-[#121829]/90 border-slate-800"
                }`}
              >
                <div className="flex items-center gap-1.5 font-mono">
                  <span className="text-slate-500 font-bold">Input:</span>
                  <code className={isLight ? "text-violet-700 bg-slate-100 px-1 rounded" : "text-cyan-300 bg-slate-900 px-1 rounded"}>
                    {ex.input}
                  </code>
                </div>
                <div className="flex items-center gap-1.5 font-mono">
                  <span className="text-slate-500 font-bold">Expected:</span>
                  <code className="text-emerald-500 font-bold bg-emerald-500/10 px-1 rounded">
                    {ex.output}
                  </code>
                </div>
                {ex.explanation && (
                  <p className={`text-[11px] pt-1 leading-relaxed ${isLight ? "text-slate-600" : "text-slate-400"}`}>
                    💡 {ex.explanation}
                  </p>
                )}
              </div>
            ))}
          </div>

          {/* Constraints */}
          {activeQuestion.constraints && (
            <div>
              <h3 className={`font-bold text-xs uppercase tracking-wider mb-1.5 ${isLight ? "text-slate-500" : "text-slate-400"}`}>
                Constraints
              </h3>
              <ul className="space-y-1 text-xs list-disc list-inside font-mono text-slate-500">
                {activeQuestion.constraints.map((c, i) => (
                  <li key={i}>{c}</li>
                ))}
              </ul>
            </div>
          )}

          {/* ─── PROGRESSIVE HINTS & CLUES SECTION ─── */}
          <div className="pt-2 border-t border-slate-200/50 dark:border-slate-800/60 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-xs uppercase tracking-wider text-amber-500 flex items-center gap-1.5">
                <span>💡</span> Progressive Hints & Clues
              </h3>
              <button
                onClick={handleAskAiHint}
                disabled={aiHintLoading}
                className="text-[11px] text-violet-500 hover:text-violet-600 font-bold cursor-pointer transition-colors"
              >
                {aiHintLoading ? "Thinking..." : "+ Ask AI for Hint"}
              </button>
            </div>

            {/* AI Custom Hint if generated */}
            {aiCustomHint && (
              <div className="p-3 rounded-2xl bg-violet-500/10 border border-violet-500/25 text-xs text-violet-600 dark:text-violet-300 animate-fadeIn">
                <span className="font-bold block mb-1">🤖 Contextual AI Guidance:</span>
                {aiCustomHint}
              </div>
            )}

            {/* Clue Accordions */}
            <div className="space-y-2">
              {activeQuestion.clues.map((clue, idx) => {
                const isOpen = !!revealedClues[idx];
                return (
                  <div
                    key={idx}
                    className={`rounded-2xl border transition-all ${
                      isLight ? "bg-white border-slate-200" : "bg-[#121829]/70 border-slate-800"
                    }`}
                  >
                    <button
                      onClick={() => toggleClue(idx)}
                      className="w-full p-3 flex items-center justify-between text-xs font-semibold text-left cursor-pointer"
                    >
                      <span className="flex items-center gap-2">
                        <span>{idx === 0 ? "🌱" : idx === 1 ? "🔍" : "⚡"}</span>
                        <span className={isLight ? "text-slate-800" : "text-slate-200"}>{clue.level}</span>
                      </span>
                      <span className="text-[11px] font-mono text-violet-500">
                        {isOpen ? "Hide ▲" : "Reveal Clue ▼"}
                      </span>
                    </button>
                    {isOpen && (
                      <div className={`px-3.5 pb-3 text-xs leading-relaxed border-t pt-2 animate-fadeIn ${
                        isLight ? "border-slate-100 text-slate-600" : "border-slate-800 text-slate-300"
                      }`}>
                        {clue.text}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* ═════════════════════════════════════════════════════════════════ */}
        {/* RIGHT COLUMN: Code Editor, Action Bar, & Live Grader Console       */}
        {/* ═════════════════════════════════════════════════════════════════ */}
        <div className="lg:col-span-7 flex flex-col justify-between">
          {/* Editor Header Bar */}
          <div
            className={`px-4 py-2.5 border-b flex items-center justify-between transition-colors ${
              isLight ? "bg-slate-100/70 border-slate-200" : "bg-[#0d1117] border-slate-800"
            }`}
          >
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
              <span className="text-xs font-mono font-semibold text-slate-500">solution.py (Python 3.14)</span>
            </div>
            <div className="flex items-center gap-2">
              {/* Free Run Button */}
              <button
                onClick={handleRunCode}
                disabled={running || evaluating}
                className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition-all disabled:opacity-50 cursor-pointer shadow-xs"
              >
                <span>▶</span>
                <span>{running ? "Running..." : "Run Code"}</span>
              </button>

              {/* Submit & Check Test Cases Button */}
              <button
                onClick={handleSubmitEvaluation}
                disabled={running || evaluating}
                className="px-4 py-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-bold shadow-md hover:scale-105 active:scale-95 transition-all disabled:opacity-50 cursor-pointer"
              >
                {evaluating ? "Evaluating Test Cases..." : "Submit & Check ✓"}
              </button>
            </div>
          </div>

          {/* Textarea Code Editor */}
          <div className="relative flex-1 min-h-[280px]">
            <textarea
              value={code}
              onChange={(e) => setCode(e.target.value)}
              spellCheck="false"
              className={`w-full h-full min-h-[280px] p-4 font-mono text-xs sm:text-sm leading-relaxed focus:outline-none resize-none transition-colors ${
                isLight
                  ? "bg-slate-50 text-slate-900 selection:bg-violet-200"
                  : "bg-[#0A0E1A] text-emerald-400 selection:bg-emerald-900/40"
              }`}
            />
          </div>

          {/* ─── BOTTOM RESULTS / TERMINAL TABS ─── */}
          <div
            className={`border-t flex flex-col transition-colors ${
              isLight ? "bg-white border-slate-200" : "bg-[#080B14] border-slate-800"
            }`}
          >
            {/* Tab Headers */}
            <div className={`px-4 py-2 border-b flex items-center gap-4 ${
              isLight ? "bg-slate-100/50 border-slate-200" : "bg-[#121829]/80 border-slate-800"
            }`}>
              <button
                onClick={() => setActiveTab("tests")}
                className={`text-xs font-semibold font-mono pb-1 border-b-2 transition-all cursor-pointer ${
                  activeTab === "tests"
                    ? "border-violet-500 text-violet-500"
                    : "border-transparent text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
                }`}
              >
                Test Cases & Grader {testResults && `(${testResults.passed_count}/${testResults.total_count})`}
              </button>
              <button
                onClick={() => setActiveTab("terminal")}
                className={`text-xs font-semibold font-mono pb-1 border-b-2 transition-all cursor-pointer ${
                  activeTab === "terminal"
                    ? "border-violet-500 text-violet-500"
                    : "border-transparent text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
                }`}
              >
                Terminal Output {executionTime !== null && `• ${executionTime}ms`}
              </button>
            </div>

            {/* Tab Body */}
            <div className="p-4 min-h-[160px] max-h-[220px] overflow-y-auto font-mono text-xs space-y-3">
              {/* TAB 1: TEST CASES & GRADER */}
              {activeTab === "tests" && (
                <div>
                  {!testResults && !evaluating && (
                    <div className="text-slate-500 italic py-4 text-center">
                      Click <strong>"Submit & Check ✓"</strong> to execute and auto-grade against all test cases.
                    </div>
                  )}

                  {evaluating && (
                    <div className="text-cyan-500 animate-pulse font-bold py-4 text-center">
                      Running test cases through execution sandbox...
                    </div>
                  )}

                  {testResults && (
                    <div className="space-y-3">
                      {testResults.sandboxDisabled ? (
                        <div className="p-3 rounded-2xl border bg-amber-500/10 border-amber-500/30 text-amber-400">
                          <p className="font-bold">SANDBOX UNAVAILABLE</p>
                          <p className="text-[11px] mt-1">{testResults.error}</p>
                        </div>
                      ) : (
                        <>
                          {/* Overall Verdict Banner */}
                          <div
                            className={`p-3 rounded-2xl border flex items-center justify-between ${
                              testResults.all_passed
                                ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-500"
                                : "bg-rose-500/10 border-rose-500/30 text-rose-500"
                            }`}
                          >
                            <div className="flex items-center gap-2">
                              <span className="text-base">{testResults.all_passed ? "🎉" : "❌"}</span>
                              <span className="font-bold">
                                {testResults.all_passed
                                  ? `ACCEPTED (CORRECT) — All ${testResults.total_count}/${testResults.total_count} Test Cases Passed!`
                                  : `INCORRECT — ${testResults.passed_count}/${testResults.total_count} Test Cases Passed`}
                              </span>
                            </div>
                            <span className="text-[11px] font-mono opacity-80">
                              Total Runtime: {testResults.total_time_ms}ms
                            </span>
                          </div>
                        </>
                      )}

                      {/* Individual Test Case Breakdown */}
                      <div className="space-y-2">
                        {(testResults.test_cases_results || []).map((tc, idx) => (
                          <div
                            key={idx}
                            className={`p-3 rounded-xl border text-[11px] flex flex-col gap-1.5 ${
                              tc.passed
                                ? "bg-emerald-500/5 border-emerald-500/20"
                                : "bg-rose-500/5 border-rose-500/20"
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-bold flex items-center gap-1.5">
                                <span>{tc.passed ? "✓" : "✗"}</span>
                                <span>{tc.name}</span>
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded font-bold uppercase text-[9px] ${
                                  tc.passed
                                    ? "bg-emerald-500/15 text-emerald-500"
                                    : "bg-rose-500/15 text-rose-500"
                                }`}
                              >
                                {tc.passed ? "PASSED" : "FAILED"}
                              </span>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-1">
                              <div>
                                <span className="text-slate-500 block">Input / Call:</span>
                                <code className="text-slate-300 font-bold">{tc.input}</code>
                              </div>
                              <div>
                                <span className="text-slate-500 block">Expected:</span>
                                <code className="text-emerald-500 font-bold">{tc.expected}</code>
                              </div>
                            </div>

                            {!tc.passed && (
                              <div className="mt-1 pt-1 border-t border-rose-500/20">
                                <span className="text-rose-400 block font-bold">Your Code Output:</span>
                                <code className="text-rose-300 font-mono">
                                  {tc.error ? `Error: ${tc.error}` : tc.actual || "(No output returned)"}
                                </code>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 2: RAW TERMINAL OUTPUT */}
              {activeTab === "terminal" && (
                <div>
                  {running && (
                    <div className="text-cyan-500 animate-pulse font-bold">
                      Executing script in interpreter...
                    </div>
                  )}

                  {!running && !terminalOutput && !terminalError && (
                    <div className="text-slate-500 italic">
                      Click "Run Code ▶" to run your script and view STDOUT.
                    </div>
                  )}

                  {terminalOutput && (
                    <div className="space-y-1">
                      <div className="text-slate-500 text-[10px]">&gt;&gt;&gt; STDOUT:</div>
                      <pre className="text-emerald-500 whitespace-pre-wrap leading-relaxed p-2.5 rounded-lg bg-slate-900/50 border border-slate-800">
                        {terminalOutput}
                      </pre>
                    </div>
                  )}

                  {terminalError && (
                    <div className="space-y-1">
                      <div className="text-slate-500 text-[10px]">&gt;&gt;&gt; STDERR / EXCEPTION:</div>
                      <pre className="text-rose-400 whitespace-pre-wrap leading-relaxed p-2.5 rounded-lg bg-rose-950/20 border border-rose-900/40">
                        {terminalError}
                      </pre>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
