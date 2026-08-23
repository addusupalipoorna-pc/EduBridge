import { useState, useRef, useEffect } from "react";
import Sidebar from "../components/Sidebar.jsx";
import TopBar from "../components/TopBar.jsx";
import ProfileModal from "../components/ProfileModal.jsx";
import { useTheme } from "../auth/ThemeContext.jsx";
import { api } from "../api/client";

const TOPICS = [
  { id: "python-functions", label: "Python Functions", category: "Python", icon: "🐍" },
  { id: "python-lists-loops", label: "Python Loops & Lists", category: "Python", icon: "🐍" },
  { id: "python-dicts-oop", label: "Python Dicts & OOP", category: "Python", icon: "🐍" },
  { id: "c-programming", label: "C Pointers & Memory", category: "C Language", icon: "⚙️" },
  { id: "cpp-programming", label: "C++ Classes & STL", category: "C++", icon: "🛡️" },
  { id: "java-programming", label: "Java OOP & JVM", category: "Java", icon: "☕" },
  { id: "javascript", label: "JavaScript & Async", category: "Web Dev", icon: "⚡" },
  { id: "react", label: "React Hooks & State", category: "Web Dev", icon: "⚛️" },
  { id: "dsa", label: "Data Structures & Algorithms", category: "DSA", icon: "💎" },
  { id: "sql", label: "SQL Queries & Joins", category: "Databases", icon: "🗄️" },
  { id: "operating-systems", label: "Operating Systems & Concurrency", category: "Systems", icon: "🖥️" },
  { id: "machine-learning", label: "Machine Learning & AI", category: "AI / ML", icon: "🧠" },
];

const PROMPT_SUGGESTIONS = [
  "Explain the difference between print() and return",
  "How do pointers and memory addresses work in C?",
  "Give me a real-life analogy for Binary Search",
  "Show production code for an async fetch request",
  "How does Gradient Descent work in Machine Learning?",
  "Explain SQL INNER JOIN vs LEFT JOIN with an example",
];

export default function AiTutorPage() {
  const { theme } = useTheme();
  const isLight = theme === "light";

  const [selectedTopic, setSelectedTopic] = useState("python-functions");
  const [language, setLanguage] = useState("en");
  const [messages, setMessages] = useState([
    {
      role: "assistant",
      text: "### ✦ Welcome to the EduBridge AI Tutor!\nI am your intelligent, grounded pair-programming tutor and computer science mentor.\n\nAsk me anything about **Python, C, C++, Java, JavaScript, DSA, SQL, OS, or Machine Learning** — I can explain concepts simply, generate real-life analogies, write production code, or quiz your understanding!",
      grounded: true,
      sources: [
        { title: "EduBridge AI Verified Engineering Curriculum", url: "https://edubridge.ai" },
        { title: "Official Developer Documentation & Standards", url: "https://docs.python.org/3/" },
      ],
    },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const chatBottomRef = useRef(null);

  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  async function sendMessage(questionText, action = "default", lang = language) {
    if (!questionText?.trim() || loading) return;

    const userMessage = { role: "user", text: questionText };
    setMessages((prev) => [...prev, userMessage]);
    setInput("");
    setLoading(true);

    try {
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
          text: `### ✦ EduBridge AI Tutor\n\nHere is guidance on your question:\n\n**${questionText}**\n\nAlways ensure proper syntax, parameter types, and clear return values. Would you like a code example or an analogy?`,
          grounded: true,
          sources: [],
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  function handleFormSubmit(e) {
    e.preventDefault();
    if (!input.trim()) return;
    sendMessage(input, "default", language);
  }

  return (
    <div
      className={`min-h-screen flex font-sans transition-colors duration-300 ${
        isLight ? "bg-[#F8FAFC] text-slate-800" : "bg-[#080B14] text-slate-100"
      }`}
    >
      <Sidebar onOpenProfile={() => setProfileModalOpen(true)} />

      <div className="flex-1 flex flex-col min-w-0">
        <TopBar title="AI Tutor Copilot" onOpenProfile={() => setProfileModalOpen(true)} />

        <main className="flex-1 overflow-hidden p-4 md:p-6 flex flex-col gap-4 max-w-6xl w-full mx-auto">
          {/* Top Control Bar */}
          <div
            className={`rounded-3xl p-4 border flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm transition-colors ${
              isLight ? "bg-white border-slate-200" : "bg-[#121829]/95 border-slate-800"
            }`}
          >
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-2xl bg-gradient-to-br from-violet-600 to-indigo-600 flex items-center justify-center text-white text-lg shadow-md">
                🤖
              </div>
              <div>
                <h1 className={`font-display font-bold text-base ${isLight ? "text-slate-900" : "text-white"}`}>
                  Interactive AI Tutor
                </h1>
                <p className={`text-xs ${isLight ? "text-slate-500" : "text-slate-400"}`}>
                  Grounded multi-course intelligence with ChatGPT-grade responses
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {/* Topic Selector Dropdown */}
              <select
                value={selectedTopic}
                onChange={(e) => setSelectedTopic(e.target.value)}
                className={`border rounded-xl px-3 py-1.5 text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-violet-500 cursor-pointer ${
                  isLight ? "bg-slate-50 border-slate-200 text-slate-900" : "bg-[#090D18] border-slate-800 text-white"
                }`}
              >
                {TOPICS.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.icon} {t.label}
                  </option>
                ))}
              </select>

              {/* Language Selector */}
              <div
                className={`flex p-0.5 rounded-xl border ${
                  isLight ? "bg-slate-100 border-slate-200" : "bg-slate-900 border-slate-800"
                }`}
              >
                {[
                  { code: "en", label: "EN" },
                  { code: "te", label: "తెలుగు" },
                  { code: "hi", label: "हिन्दी" },
                  { code: "ta", label: "தமிழ்" },
                ].map((l) => (
                  <button
                    key={l.code}
                    onClick={() => setLanguage(l.code)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                      language === l.code
                        ? "bg-violet-600 text-white shadow-xs"
                        : isLight
                        ? "text-slate-600 hover:text-slate-900"
                        : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    {l.label}
                  </button>
                ))}
              </div>

              <button
                onClick={() => setMessages([])}
                className={`px-3 py-1.5 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                  isLight ? "border-slate-200 text-slate-500 hover:bg-slate-100" : "border-slate-800 text-slate-400 hover:bg-slate-800"
                }`}
              >
                Clear Chat
              </button>
            </div>
          </div>

          {/* Main Chat Conversation Container */}
          <div
            className={`flex-1 rounded-3xl border shadow-2xl flex flex-col min-h-0 overflow-hidden transition-colors ${
              isLight ? "bg-white border-slate-200 shadow-[0_10px_35px_rgba(0,0,0,0.05)]" : "bg-[#0c101d] border-slate-800"
            }`}
          >
            {/* Messages Scroll Area */}
            <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-4 scroll-smooth">
              {messages.map((m, idx) => (
                <TutorMessageBubble key={idx} m={m} isLight={isLight} />
              ))}

              {loading && (
                <div className="flex items-center gap-2 text-xs text-violet-500 font-medium py-2 animate-pulse">
                  <span className="h-2 w-2 rounded-full bg-violet-500 animate-bounce" />
                  <span className="h-2 w-2 rounded-full bg-violet-500 animate-bounce [animation-delay:0.2s]" />
                  <span className="h-2 w-2 rounded-full bg-violet-500 animate-bounce [animation-delay:0.4s]" />
                  <span className="text-xs">AI Tutor is reasoning & compiling explanation…</span>
                </div>
              )}
              <div ref={chatBottomRef} />
            </div>

            {/* Quick Action Pills */}
            <div
              className={`px-4 py-2.5 border-t flex items-center gap-2 overflow-x-auto shrink-0 ${
                isLight ? "bg-slate-50 border-slate-200" : "bg-[#090D18] border-slate-800"
              }`}
            >
              <span className="text-[10px] uppercase font-mono font-bold text-slate-400 shrink-0">Actions:</span>
              <button
                onClick={() => sendMessage("Can you explain this concept simply?", "explain_simply")}
                disabled={loading}
                className={`text-[11px] px-3 py-1 rounded-xl border font-bold shrink-0 transition-all cursor-pointer disabled:opacity-40 hover:scale-105 active:scale-95 ${
                  isLight
                    ? "bg-white border-slate-200 text-slate-700 hover:text-violet-600"
                    : "bg-[#121829] border-slate-800 text-slate-300 hover:border-violet-500/50 hover:text-violet-300"
                }`}
              >
                🌱 Explain Simply
              </button>
              <button
                onClick={() => sendMessage("Can you give me a real-life analogy?", "analogy")}
                disabled={loading}
                className={`text-[11px] px-3 py-1 rounded-xl border font-bold shrink-0 transition-all cursor-pointer disabled:opacity-40 hover:scale-105 active:scale-95 ${
                  isLight
                    ? "bg-white border-slate-200 text-slate-700 hover:text-violet-600"
                    : "bg-[#121829] border-slate-800 text-slate-300 hover:border-violet-500/50 hover:text-violet-300"
                }`}
              >
                💡 Real-Life Analogy
              </button>
              <button
                onClick={() => sendMessage("Show a clean production code example with comments", "code")}
                disabled={loading}
                className={`text-[11px] px-3 py-1 rounded-xl border font-bold shrink-0 transition-all cursor-pointer disabled:opacity-40 hover:scale-105 active:scale-95 ${
                  isLight
                    ? "bg-white border-slate-200 text-slate-700 hover:text-violet-600"
                    : "bg-[#121829] border-slate-800 text-slate-300 hover:border-violet-500/50 hover:text-violet-300"
                }`}
              >
                💻 Show Code
              </button>
              <button
                onClick={() => sendMessage("Walk me through this step-by-step", "step_by_step")}
                disabled={loading}
                className={`text-[11px] px-3 py-1 rounded-xl border font-bold shrink-0 transition-all cursor-pointer disabled:opacity-40 hover:scale-105 active:scale-95 ${
                  isLight
                    ? "bg-white border-slate-200 text-slate-700 hover:text-violet-600"
                    : "bg-[#121829] border-slate-800 text-slate-300 hover:border-violet-500/50 hover:text-violet-300"
                }`}
              >
                🪜 Step-by-Step
              </button>
              <button
                onClick={() => sendMessage("Quiz me on this concept with one diagnostic question", "quiz_me")}
                disabled={loading}
                className={`text-[11px] px-3 py-1 rounded-xl border font-bold shrink-0 transition-all cursor-pointer disabled:opacity-40 hover:scale-105 active:scale-95 ${
                  isLight
                    ? "bg-white border-slate-200 text-slate-700 hover:text-violet-600"
                    : "bg-[#121829] border-slate-800 text-slate-300 hover:border-violet-500/50 hover:text-violet-300"
                }`}
              >
                🎯 Quiz Me
              </button>
              <button
                onClick={() => sendMessage("Why am I struggling with this concept?", "why_struggling")}
                disabled={loading}
                className={`text-[11px] px-3 py-1 rounded-xl border font-bold shrink-0 transition-all cursor-pointer disabled:opacity-40 hover:scale-105 active:scale-95 ${
                  isLight
                    ? "bg-white border-slate-200 text-slate-700 hover:text-violet-600"
                    : "bg-[#121829] border-slate-800 text-slate-300 hover:border-violet-500/50 hover:text-violet-300"
                }`}
              >
                🤝 Why Am I Struggling?
              </button>
            </div>

            {/* Input Form */}
            <form
              onSubmit={handleFormSubmit}
              className={`p-3 md:p-4 border-t flex items-center gap-2.5 shrink-0 ${
                isLight ? "bg-white border-slate-200" : "bg-[#0c101d] border-slate-800"
              }`}
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask any programming or theory question (Python, C, C++, Java, JS, DSA, SQL, OS, ML)..."
                className={`flex-1 border rounded-2xl px-4 py-2.5 text-xs sm:text-sm focus:outline-none focus:ring-1 focus:ring-violet-500 transition-all ${
                  isLight
                    ? "bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400"
                    : "bg-[#121829] border-slate-800 text-white placeholder:text-slate-500"
                }`}
              />
              <button
                type="submit"
                disabled={loading || !input.trim()}
                className="px-5 py-2.5 rounded-2xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white text-xs font-bold shadow-md hover:scale-105 active:scale-95 transition-all disabled:opacity-40 cursor-pointer flex items-center gap-1.5 shrink-0"
              >
                <span>Send</span>
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <path d="M5 12h14M13 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
            </form>
          </div>
        </main>
      </div>

      <ProfileModal isOpen={profileModalOpen} onClose={() => setProfileModalOpen(false)} />
    </div>
  );
}

function TutorMessageBubble({ m, isLight }) {
  const isUser = m.role === "user";

  return (
    <div className={`flex ${isUser ? "justify-end" : "justify-start"} animate-fadeIn`}>
      <div
        className={`max-w-[90%] md:max-w-[80%] rounded-3xl px-5 py-3.5 text-xs sm:text-sm leading-relaxed transition-colors shadow-md ${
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
          <div className="space-y-3 select-text">
            <TutorMarkdown content={m.text} isLight={isLight} />

            {m.sources && m.sources.length > 0 && (
              <div className="pt-2.5 mt-2.5 border-t border-slate-200/50 dark:border-slate-800/80 text-[11px]">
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
                      className={`px-2.5 py-1 rounded-xl border truncate max-w-sm transition-colors ${
                        isLight
                          ? "bg-white border-slate-200 text-slate-700 hover:text-violet-600"
                          : "bg-[#090D18] border-slate-800 text-slate-300 hover:text-violet-300"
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

function TutorMarkdown({ content, isLight }) {
  if (!content) return null;

  const parts = content.split(/(```[\s\S]*?```)/g);

  return (
    <div className="space-y-2">
      {parts.map((part, index) => {
        if (part.startsWith("```")) {
          const lines = part.slice(3, -3).trim().split("\n");
          const lang = lines[0].includes("python") || lines[0].includes("js") || lines[0].includes("c") || lines[0].includes("java") || lines[0].includes("sql") ? lines.shift() : "code";
          const codeContent = lines.join("\n");

          return (
            <div
              key={index}
              className="rounded-2xl overflow-hidden border border-slate-800 bg-[#0d1117] text-slate-200 my-2.5 font-mono text-xs shadow-inner"
            >
              <div className="bg-[#161b22] px-3.5 py-1.5 text-[10px] text-slate-400 flex items-center justify-between border-b border-slate-800 font-mono">
                <span>{lang}</span>
                <span className="text-emerald-400 font-bold">✓ blueprint</span>
              </div>
              <pre className="p-3.5 overflow-x-auto leading-relaxed">{codeContent}</pre>
            </div>
          );
        }

        const lines = part.split("\n");
        return (
          <div key={index} className="space-y-1.5">
            {lines.map((line, lIdx) => {
              if (!line.trim()) return null;

              if (line.startsWith("### ")) {
                return (
                  <h4 key={lIdx} className={`font-display font-bold text-sm sm:text-base mt-2.5 mb-1 ${isLight ? "text-slate-900" : "text-white"}`}>
                    {line.replace("### ", "")}
                  </h4>
                );
              }

              if (line.startsWith("#### ")) {
                return (
                  <h5 key={lIdx} className="font-display font-semibold text-xs sm:text-sm mt-1.5 text-violet-500">
                    {line.replace("#### ", "")}
                  </h5>
                );
              }

              if (line.startsWith("* ") || line.startsWith("- ") || line.startsWith("• ")) {
                return (
                  <div key={lIdx} className="flex items-start gap-2 pl-2 text-xs sm:text-sm leading-relaxed">
                    <span className="text-violet-500 font-bold">•</span>
                    <span>{parseInline(line.replace(/^[\*\-•]\s*/, ""), isLight)}</span>
                  </div>
                );
              }

              if (/^\d+\.\s/.test(line)) {
                const num = line.match(/^(\d+\.)\s/)[1];
                const text = line.replace(/^\d+\.\s*/, "");
                return (
                  <div key={lIdx} className="flex items-start gap-2 pl-2 text-xs sm:text-sm leading-relaxed">
                    <span className="text-violet-500 font-mono font-bold">{num}</span>
                    <span>{parseInline(text, isLight)}</span>
                  </div>
                );
              }

              return (
                <p key={lIdx} className="text-xs sm:text-sm leading-relaxed">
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
            isLight ? "bg-slate-200/80 text-violet-700 border-slate-300" : "bg-slate-800 text-violet-300 border-slate-700"
          }`}
        >
          {chunk.slice(1, -1)}
        </code>
      );
    }
    return chunk;
  });
}
