import { useEffect, useRef, useState } from "react";
import { api } from "../api/client";
import { useAuth } from "../auth/AuthContext.jsx";
import { useTheme } from "../auth/ThemeContext.jsx";

const LANGUAGES = [
  { code: "en", label: "English" },
  { code: "te", label: "తెలుగు" },
  { code: "hi", label: "हिन्दी" },
  { code: "ta", label: "தமிழ்" },
];

const QUICK_ACTIONS = [
  { action: "explain_simply", label: "Explain Simply" },
  { action: "step_by_step", label: "Step-by-Step" },
  { action: "analogy", label: "Real-Life Analogy" },
  { action: "example", label: "Another Example" },
  { action: "code", label: "Show Code" },
  { action: "quiz_me", label: "Quiz Me" },
  { action: "why_struggling", label: "Why Am I Struggling?" },
];

const ACTION_QUESTION = {
  explain_simply: "Can you explain this concept simply?",
  step_by_step: "Can you walk me through this step-by-step?",
  analogy: "Can you give me a real-life analogy for this?",
  example: "Can you give me another example?",
  code: "Can you show me a code example?",
  quiz_me: "Quiz me on this concept with one question.",
  why_struggling: "Why am I struggling with this?",
};

export default function AITutorPanel({ topicId, conceptId, conceptTitle }) {
  const { user } = useAuth();
  const { theme } = useTheme();
  const isLight = theme === "light";

  const [language, setLanguage] = useState(user?.preferred_language || "en");
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const scrollRef = useRef(null);

  useEffect(() => {
    if (!topicId) return;
    api
      .tutorHistory(topicId)
      .then((data) => {
        if (data && data.messages) {
          setMessages(data.messages);
        }
      })
      .catch(() => {});
  }, [topicId]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, loading]);

  async function send(question, action = "default") {
    if (!question?.trim() || loading) return;
    setInput("");
    const userMsg = { role: "user", message: question, created_at: new Date().toISOString() };
    setMessages((m) => [...m, userMsg]);
    setLoading(true);

    try {
      const res = await api.askTutor({ topicId, conceptId, question, action, language });
      setMessages((m) => [
        ...m,
        {
          role: "assistant",
          message: res.text,
          sources: res.sources,
          grounded: res.grounded,
          aiProvider: res.aiProvider,
          isLiveGemini: Boolean(res.isLiveGemini),
          fallbackReason: res.fallbackReason || null,
          created_at: new Date().toISOString(),
        },
      ]);
    } catch (err) {
      setMessages((m) => [
        ...m,
        {
          role: "assistant",
          message: `### ✦ EduBridge AI Tutor\n\n${question}\n\nLet's break down this concept together! Would you like a real-life analogy or a code example?`,
          sources: [],
          grounded: false,
          created_at: new Date().toISOString(),
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className={`flex flex-col h-full rounded-3xl border shadow-2xl overflow-hidden transition-colors ${
        isLight ? "bg-white border-slate-200" : "bg-[#0c101d] border-slate-800"
      }`}
    >
      {/* Header */}
      <div
        className={`px-4 py-3 border-b flex items-center justify-between shrink-0 ${
          isLight ? "bg-slate-50/90 border-slate-200" : "bg-[#121829] border-slate-800"
        }`}
      >
        <div className="flex items-center gap-2">
          <div className="h-7 w-7 rounded-xl bg-gradient-to-br from-violet-600 to-indigo-600 flex items-center justify-center shadow-md">
            <svg viewBox="0 0 24 24" className="h-4 w-4 text-white" fill="currentColor">
              <path d="M12 2.5 14 9l6.5 2-6.5 2-2 6.5-2-6.5L3.5 11 10 9l2-6.5Z" />
            </svg>
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className={`font-display font-bold text-xs ${isLight ? "text-slate-900" : "text-white"}`}>
                EduBridge AI Tutor
              </span>
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            </div>
            <p className={`text-[10px] ${isLight ? "text-slate-500" : "text-slate-400"}`}>
              {conceptTitle || "Interactive Copilot"}
            </p>
          </div>
        </div>

        <button
          onClick={() => setMessages([])}
          title="Clear chat view"
          className="text-[10px] text-slate-400 hover:text-violet-500 transition-colors cursor-pointer"
        >
          Clear
        </button>
      </div>

      {/* Language Selector */}
      <div
        className={`px-3 py-1.5 border-b flex items-center gap-1.5 overflow-x-auto shrink-0 ${
          isLight ? "bg-white border-slate-100" : "bg-[#090D18] border-slate-800/80"
        }`}
      >
        <span className="text-[10px] text-slate-400 mr-1 shrink-0 font-medium">Language:</span>
        {LANGUAGES.map((l) => (
          <button
            key={l.code}
            onClick={() => setLanguage(l.code)}
            className={`text-[10px] px-2.5 py-0.5 rounded-full border shrink-0 transition-all font-semibold cursor-pointer ${
              language === l.code
                ? "bg-violet-600 text-white border-violet-600 shadow-xs"
                : isLight
                ? "border-slate-200 text-slate-600 hover:bg-slate-100"
                : "border-slate-800 text-slate-400 hover:text-slate-200 hover:bg-slate-800"
            }`}
          >
            {l.label}
          </button>
        ))}
      </div>

      {/* Messages Scroll Area */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-3.5 min-h-0 scroll-smooth">
        {messages.length === 0 && (
          <div className="text-center py-8 px-4 space-y-2">
            <div className="w-10 h-10 rounded-2xl bg-violet-600/10 border border-violet-500/20 text-violet-500 flex items-center justify-center mx-auto text-lg">
              💬
            </div>
            <p className={`text-xs font-semibold ${isLight ? "text-slate-800" : "text-slate-200"}`}>
              Ask me anything about this concept!
            </p>
            <p className={`text-[11px] leading-relaxed max-w-xs mx-auto ${isLight ? "text-slate-500" : "text-slate-400"}`}>
              I can explain simply, provide real-world analogies, show step-by-step code, or quiz your understanding.
            </p>
          </div>
        )}

        {messages.map((m, i) => (
          <MessageBubble key={i} m={m} isLight={isLight} />
        ))}

        {loading && (
          <div className="flex items-center gap-2 text-xs text-violet-500 font-medium py-1 animate-pulse">
            <span className="h-2 w-2 rounded-full bg-violet-500 animate-bounce" />
            <span className="h-2 w-2 rounded-full bg-violet-500 animate-bounce [animation-delay:0.2s]" />
            <span className="h-2 w-2 rounded-full bg-violet-500 animate-bounce [animation-delay:0.4s]" />
            <span className="text-[11px]">AI Tutor is reasoning…</span>
          </div>
        )}
      </div>

      {/* Quick Action Pills */}
      <div
        className={`px-3 py-2 border-t flex flex-wrap gap-1.5 shrink-0 ${
          isLight ? "bg-slate-50/80 border-slate-200" : "bg-[#090D18] border-slate-800/80"
        }`}
      >
        {QUICK_ACTIONS.map((qa) => (
          <button
            key={qa.action}
            onClick={() => send(ACTION_QUESTION[qa.action], qa.action)}
            disabled={loading}
            className={`text-[10px] px-2.5 py-1 rounded-xl border transition-all font-semibold cursor-pointer disabled:opacity-40 hover:scale-105 active:scale-95 ${
              isLight
                ? "bg-white border-slate-200 text-slate-700 hover:border-violet-400 hover:text-violet-600 shadow-2xs"
                : "bg-[#121829] border-slate-800 text-slate-300 hover:border-violet-500/50 hover:text-violet-300"
            }`}
          >
            {qa.label}
          </button>
        ))}
      </div>

      {/* Input Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
        className={`p-3 border-t flex items-center gap-2 shrink-0 ${
          isLight ? "bg-white border-slate-200" : "bg-[#0c101d] border-slate-800"
        }`}
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask a question or type code..."
          className={`flex-1 border rounded-xl px-3.5 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-violet-500 transition-all ${
            isLight
              ? "bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400"
              : "bg-[#121829] border-slate-800 text-slate-100 placeholder:text-slate-500"
          }`}
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          className="h-8 w-8 rounded-xl bg-violet-600 hover:bg-violet-500 text-white flex items-center justify-center shrink-0 disabled:opacity-40 shadow-md hover:scale-105 active:scale-95 transition-all cursor-pointer"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.5">
            <path d="M5 12h14M13 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </form>
    </div>
  );
}

function MessageBubble({ m, isLight }) {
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
          <p className="whitespace-pre-wrap">{m.message}</p>
        ) : (
          <div className="space-y-2 select-text">
            <FormattedMarkdown content={m.message} isLight={isLight} />

            {m.aiProvider && (
              <div className="text-[9px] font-mono text-slate-400">
                {m.isLiveGemini ? `✦ Gemini (${m.aiProvider})` : `Local Grounded Fallback (${m.fallbackReason || "local"})`}
              </div>
            )}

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

// Lightweight Markdown Formatter for ChatGPT-level Richness
function FormattedMarkdown({ content, isLight }) {
  if (!content) return null;

  // Split into paragraphs / code blocks
  const parts = content.split(/(```[\s\S]*?```)/g);

  return (
    <div className="space-y-2">
      {parts.map((part, index) => {
        if (part.startsWith("```")) {
          // Code block
          const lines = part.slice(3, -3).trim().split("\n");
          const lang = lines[0].includes("python") || lines[0].includes("js") ? lines.shift() : "python";
          const codeContent = lines.join("\n");

          return (
            <div
              key={index}
              className="rounded-xl overflow-hidden border border-slate-800 bg-[#0d1117] text-slate-200 my-2 font-mono text-[11px] shadow-inner"
            >
              <div className="bg-[#161b22] px-3 py-1 text-[9px] text-slate-400 flex items-center justify-between border-b border-slate-800 font-mono">
                <span>{lang}</span>
                <span className="text-emerald-400 font-bold">✓ example</span>
              </div>
              <pre className="p-3 overflow-x-auto leading-relaxed">{codeContent}</pre>
            </div>
          );
        }

        // Regular text with bold, inline code, and headers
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
                  <h5 key={lIdx} className={`font-display font-semibold text-xs mt-1.5 text-violet-500`}>
                    {line.replace("#### ", "")}
                  </h5>
                );
              }

              if (line.startsWith("* ") || line.startsWith("- ") || line.startsWith("• ")) {
                return (
                  <div key={lIdx} className="flex items-start gap-1.5 pl-1.5 text-xs leading-relaxed">
                    <span className="text-violet-500 font-bold">•</span>
                    <span>{parseInline(line.replace(/^[\*\-•]\s*/, ""), isLight)}</span>
                  </div>
                );
              }

              if (/^\d+\.\s/.test(line)) {
                const num = line.match(/^(\d+\.)\s/)[1];
                const text = line.replace(/^\d+\.\s*/, "");
                return (
                  <div key={lIdx} className="flex items-start gap-1.5 pl-1.5 text-xs leading-relaxed">
                    <span className="text-violet-500 font-mono font-bold">{num}</span>
                    <span>{parseInline(text, isLight)}</span>
                  </div>
                );
              }

              return (
                <p key={lIdx} className="text-xs leading-relaxed">
                  {parseInline(line, isLight)}
                </p>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}

function parseInline(text, isLight) {
  // Simple regex parser for bold **text** and inline `code`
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
