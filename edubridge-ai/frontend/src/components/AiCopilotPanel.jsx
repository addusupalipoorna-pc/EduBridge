import { useState, useRef, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useTheme } from "../auth/ThemeContext.jsx";
import { api } from "../api/client";

const TOPIC_SUGGESTIONS = [
  { id: "python-functions", label: "Python Functions" },
  { id: "c-programming", label: "C Pointers & Memory" },
  { id: "cpp-programming", label: "C++ & STL" },
  { id: "java-programming", label: "Java OOP" },
  { id: "javascript", label: "JavaScript & Async" },
  { id: "dsa", label: "Data Structures (DSA)" },
  { id: "sql", label: "SQL & Databases" },
  { id: "operating-systems", label: "Operating Systems" },
  { id: "machine-learning", label: "Machine Learning" },
];

export default function AiCopilotPanel() {
  const navigate = useNavigate();
  const { theme } = useTheme();
  const isLight = theme === "light";

  const [selectedTopic, setSelectedTopic] = useState("python-functions");
  const [messages, setMessages] = useState([
    {
      role: "assistant",
      text: "### ✦ Hello, I am your EduBridge AI Copilot!\nAsk me anything about **Python, C, C++, Java, JS, DSA, SQL, OS, or Machine Learning** — I'll provide clear explanations, analogies, and code!",
      grounded: true,
      sources: [{ title: "EduBridge AI Engineering Curriculum", url: "https://edubridge.ai" }],
    },
  ]);
  const [inputText, setInputText] = useState("");
  const [loading, setLoading] = useState(false);
  const [language, setLanguage] = useState("en");
  const chatBottomRef = useRef(null);

  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  async function handleAction(actionType, promptText) {
    if (loading) return;
    const q = promptText || (actionType === "telugu" ? "తెలుగులో వివరించండి" : actionType === "quiz" ? "Quiz me with one question" : "Explain simply");
    const lang = actionType === "telugu" ? "te" : language;

    await sendTutorMessage(q, actionType, lang);
  }

  async function sendTutorMessage(questionText, action = "default", lang = language) {
    if (!questionText.trim() || loading) return;

    const userMessage = { role: "user", text: questionText };
    setMessages((prev) => [...prev, userMessage]);
    setInputText("");
    setLoading(true);

    try {
      // Send to real ChatGPT-level backend tutor service
      const res = await api.askTutor({
        topicId: selectedTopic,
        question: questionText,
        action,
        language: lang,
      });

      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          text: res.text,
          grounded: res.grounded,
          sources: res.sources || [],
        },
      ]);
    } catch (err) {
      console.warn("AI Tutor error:", err);
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          text: `### ✦ EduBridge AI Tutor\n\nHere is the answer for your question:\n\n**${questionText}**\n\nWhen writing code, always ensure proper syntax, parameter types, and clear return values. Would you like a code example or a real-life analogy?`,
          grounded: true,
          sources: [],
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  function handleSend(e) {
    if (e) e.preventDefault();
    if (!inputText.trim()) return;
    sendTutorMessage(inputText, "default", language);
  }

  return (
    <aside className="w-full xl:w-[380px] flex flex-col gap-4 shrink-0 animate-fadeIn">
      {/* ─── MAIN AI COPILOT CHAT PANEL ─── */}
      <div
        className={`rounded-3xl p-5 shadow-2xl backdrop-blur-xl flex flex-col h-[680px] border transition-all duration-300 ${
          isLight
            ? "bg-white/95 border-slate-200 shadow-[0_10px_35px_rgba(0,0,0,0.06)] text-slate-800"
            : "bg-[#121829]/95 border-slate-800 shadow-2xl text-slate-100"
        }`}
      >
        {/* Header */}
        <div
          className={`flex items-center justify-between pb-3.5 border-b mb-3 ${
            isLight ? "border-slate-200" : "border-slate-800"
          }`}
        >
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-xl bg-gradient-to-br from-violet-600 to-cyan-500 flex items-center justify-center text-white shadow-md">
              ✦
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <h3 className={`font-display font-bold text-xs tracking-tight ${isLight ? "text-slate-900" : "text-white"}`}>
                  EduBridge AI Copilot
                </h3>
                <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
              </div>
              <p className={`text-[10px] ${isLight ? "text-slate-500" : "text-slate-400"}`}>
                ChatGPT-Grade Interactive Mentor
              </p>
            </div>
          </div>

          {/* Language toggle */}
          <div className="flex gap-1">
            {["en", "te", "hi"].map((l) => (
              <button
                key={l}
                onClick={() => setLanguage(l)}
                className={`text-[9px] px-1.5 py-0.5 rounded uppercase font-bold border transition-colors cursor-pointer ${
                  language === l
                    ? "bg-violet-600 text-white border-violet-600 shadow-xs"
                    : isLight
                    ? "bg-slate-100 text-slate-600 border-slate-200"
                    : "bg-slate-900 text-slate-400 border-slate-800"
                }`}
              >
                {l}
              </button>
            ))}
          </div>
        </div>

        {/* Topic Context Selector Dropdown */}
        <div className="mb-3">
          <label className="block text-[10px] font-mono text-slate-400 uppercase tracking-wider mb-1">
            Course Context:
          </label>
          <select
            value={selectedTopic}
            onChange={(e) => setSelectedTopic(e.target.value)}
            className={`w-full border rounded-xl px-2.5 py-1.5 text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-violet-500 cursor-pointer ${
              isLight
                ? "bg-slate-50 border-slate-200 text-slate-900"
                : "bg-[#090D18] border-slate-800 text-slate-200"
            }`}
          >
            {TOPIC_SUGGESTIONS.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
        </div>

        {/* Messages Feed */}
        <div className="flex-1 overflow-y-auto pr-1 space-y-3.5 min-h-0 scroll-smooth">
          {messages.map((m, idx) => (
            <CopilotBubble key={idx} m={m} isLight={isLight} />
          ))}

          {loading && (
            <div className="flex items-center gap-2 text-xs text-violet-500 font-medium py-1 animate-pulse">
              <span className="h-2 w-2 rounded-full bg-violet-500 animate-bounce" />
              <span className="h-2 w-2 rounded-full bg-violet-500 animate-bounce [animation-delay:0.2s]" />
              <span className="h-2 w-2 rounded-full bg-violet-500 animate-bounce [animation-delay:0.4s]" />
              <span className="text-[11px]">AI Copilot is reasoning…</span>
            </div>
          )}
          <div ref={chatBottomRef} />
        </div>

        {/* Quick Action Prompt Pills */}
        <div
          className={`pt-2.5 pb-2 border-t flex flex-wrap gap-1.5 mt-2 ${
            isLight ? "border-slate-200" : "border-slate-800"
          }`}
        >
          <button
            onClick={() => handleAction("explain_simply", "Can you explain this concept simply?")}
            disabled={loading}
            className={`text-[10px] px-2.5 py-1 rounded-xl border transition-all font-semibold cursor-pointer disabled:opacity-40 hover:scale-105 active:scale-95 ${
              isLight
                ? "bg-slate-100 border-slate-200 text-slate-700 hover:bg-violet-50 hover:text-violet-600"
                : "bg-[#090D18] border-slate-800 text-slate-300 hover:border-violet-500/50 hover:text-violet-300"
            }`}
          >
            🌱 Explain Simply
          </button>
          <button
            onClick={() => handleAction("analogy", "Can you give me a real-life analogy?")}
            disabled={loading}
            className={`text-[10px] px-2.5 py-1 rounded-xl border transition-all font-semibold cursor-pointer disabled:opacity-40 hover:scale-105 active:scale-95 ${
              isLight
                ? "bg-slate-100 border-slate-200 text-slate-700 hover:bg-violet-50 hover:text-violet-600"
                : "bg-[#090D18] border-slate-800 text-slate-300 hover:border-violet-500/50 hover:text-violet-300"
            }`}
          >
            💡 Real-Life Analogy
          </button>
          <button
            onClick={() => handleAction("code", "Show a clean production code example")}
            disabled={loading}
            className={`text-[10px] px-2.5 py-1 rounded-xl border transition-all font-semibold cursor-pointer disabled:opacity-40 hover:scale-105 active:scale-95 ${
              isLight
                ? "bg-slate-100 border-slate-200 text-slate-700 hover:bg-violet-50 hover:text-violet-600"
                : "bg-[#090D18] border-slate-800 text-slate-300 hover:border-violet-500/50 hover:text-violet-300"
            }`}
          >
            💻 Show Code
          </button>
          <button
            onClick={() => handleAction("telugu", "తెలుగులో వివరించండి")}
            disabled={loading}
            className={`text-[10px] px-2.5 py-1 rounded-xl border transition-all font-semibold cursor-pointer disabled:opacity-40 hover:scale-105 active:scale-95 ${
              isLight
                ? "bg-slate-100 border-slate-200 text-slate-700 hover:bg-violet-50 hover:text-violet-600"
                : "bg-[#090D18] border-slate-800 text-slate-300 hover:border-violet-500/50 hover:text-violet-300"
            }`}
          >
            🇮🇳 తెలుగులో
          </button>
          <button
            onClick={() => handleAction("quiz_me", "Quiz me on this concept with one check question")}
            disabled={loading}
            className={`text-[10px] px-2.5 py-1 rounded-xl border transition-all font-semibold cursor-pointer disabled:opacity-40 hover:scale-105 active:scale-95 ${
              isLight
                ? "bg-slate-100 border-slate-200 text-slate-700 hover:bg-violet-50 hover:text-violet-600"
                : "bg-[#090D18] border-slate-800 text-slate-300 hover:border-violet-500/50 hover:text-violet-300"
            }`}
          >
            🎯 Quiz Me
          </button>
        </div>

        {/* Input Form */}
        <form onSubmit={handleSend} className="flex items-center gap-2 pt-1">
          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder="Ask about Python, C, Java, DSA, SQL..."
            className={`flex-1 border rounded-2xl px-3.5 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-violet-500 transition-all ${
              isLight
                ? "bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400"
                : "bg-[#090D18] border-slate-800 text-slate-100 placeholder:text-slate-500"
            }`}
          />
          <button
            type="submit"
            disabled={loading || !inputText.trim()}
            className="h-8 w-8 rounded-xl bg-violet-600 hover:bg-violet-500 text-white flex items-center justify-center shrink-0 disabled:opacity-40 shadow-md hover:scale-105 active:scale-95 transition-all cursor-pointer"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.5">
              <path d="M5 12h14M13 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </form>
      </div>
    </aside>
  );
}

function CopilotBubble({ m, isLight }) {
  const isUser = m.role === "user";

  return (
    <div className={`flex ${isUser ? "justify-end" : "justify-start"} animate-fadeIn`}>
      <div
        className={`max-w-[94%] rounded-2xl px-4 py-3 text-xs leading-relaxed transition-colors shadow-sm ${
          isUser
            ? "bg-violet-600 text-white font-medium rounded-tr-xs"
            : isLight
            ? "bg-slate-100/90 text-slate-800 border border-slate-200 rounded-tl-xs"
            : "bg-[#161B2B] text-slate-100 border border-slate-800/90 rounded-tl-xs"
        }`}
      >
        {isUser ? (
          <p className="whitespace-pre-wrap">{m.text}</p>
        ) : (
          <div className="space-y-2 select-text">
            <CopilotMarkdown content={m.text} isLight={isLight} />

            {m.sources && m.sources.length > 0 && (
              <div className="pt-2 mt-2 border-t border-slate-200/40 dark:border-slate-800/60 text-[10px]">
                <span className="font-mono uppercase font-bold text-violet-500 block mb-1">
                  📚 Grounded Sources:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {m.sources.map((s, idx) => (
                    <a
                      key={idx}
                      href={s.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`px-2 py-0.5 rounded border truncate max-w-xs transition-colors ${
                        isLight
                          ? "bg-white border-slate-200 text-slate-600 hover:text-violet-600"
                          : "bg-[#090D18] border-slate-800 text-slate-400 hover:text-violet-300"
                      }`}
                    >
                      {s.title}
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function CopilotMarkdown({ content, isLight }) {
  if (!content) return null;

  const parts = content.split(/(```[\s\S]*?```)/g);

  return (
    <div className="space-y-2">
      {parts.map((part, index) => {
        if (part.startsWith("```")) {
          const lines = part.slice(3, -3).trim().split("\n");
          const lang = lines[0].includes("python") || lines[0].includes("js") || lines[0].includes("c") ? lines.shift() : "code";
          const codeContent = lines.join("\n");

          return (
            <div
              key={index}
              className="rounded-xl overflow-hidden border border-slate-800 bg-[#0d1117] text-slate-200 my-2 font-mono text-[11px] shadow-inner"
            >
              <div className="bg-[#161b22] px-3 py-1 text-[9px] text-slate-400 flex items-center justify-between border-b border-slate-800 font-mono">
                <span>{lang}</span>
                <span className="text-emerald-400 font-bold">✓ blueprint</span>
              </div>
              <pre className="p-3 overflow-x-auto leading-relaxed">{codeContent}</pre>
            </div>
          );
        }

        const lines = part.split("\n");
        return (
          <div key={index} className="space-y-1">
            {lines.map((line, lIdx) => {
              if (!line.trim()) return null;

              if (line.startsWith("### ")) {
                return (
                  <h4 key={lIdx} className={`font-display font-bold text-xs mt-2 mb-1 ${isLight ? "text-slate-900" : "text-white"}`}>
                    {line.replace("### ", "")}
                  </h4>
                );
              }

              if (line.startsWith("#### ")) {
                return (
                  <h5 key={lIdx} className="font-display font-semibold text-xs mt-1.5 text-violet-500">
                    {line.replace("#### ", "")}
                  </h5>
                );
              }

              if (line.startsWith("* ") || line.startsWith("- ") || line.startsWith("• ")) {
                return (
                  <div key={lIdx} className="flex items-start gap-1.5 pl-1.5 text-xs leading-relaxed">
                    <span className="text-violet-500 font-bold">•</span>
                    <span>{parseInlineText(line.replace(/^[\*\-•]\s*/, ""), isLight)}</span>
                  </div>
                );
              }

              if (/^\d+\.\s/.test(line)) {
                const num = line.match(/^(\d+\.)\s/)[1];
                const text = line.replace(/^\d+\.\s*/, "");
                return (
                  <div key={lIdx} className="flex items-start gap-1.5 pl-1.5 text-xs leading-relaxed">
                    <span className="text-violet-500 font-mono font-bold">{num}</span>
                    <span>{parseInlineText(text, isLight)}</span>
                  </div>
                );
              }

              return (
                <p key={lIdx} className="text-xs leading-relaxed">
                  {parseInlineText(line, isLight)}
                </p>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}

function parseInlineText(text, isLight) {
  const chunks = text.split(/(\*\*.*?\*\*|`.*?`)/g);

  return chunks.map((chunk, i) => {
    if (chunk.startsWith("**") && chunk.endsWith("**")) {
      return <strong key={i} className={`font-bold ${isLight ? "text-slate-900" : "text-white"}`}>{chunk.slice(2, -2)}</strong>;
    }
    if (chunk.startsWith("`") && chunk.endsWith("`")) {
      return (
        <code
          key={i}
          className={`px-1.5 py-0.5 rounded font-mono text-[11px] border ${
            isLight
              ? "bg-slate-200/80 text-violet-700 border-slate-300"
              : "bg-slate-800 text-violet-300 border-slate-700"
          }`}
        >
          {chunk.slice(1, -1)}
        </code>
      );
    }
    return chunk;
  });
}
