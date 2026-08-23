import { useEffect, useState } from "react";
import { api } from "../api/client";
import { useTheme } from "../auth/ThemeContext.jsx";

// Fallback question bank by topic domain
const FALLBACK_QUESTIONS = {
  default: [
    {
      id: "gen-1",
      prompt: "What is the primary difference between a return statement and a print() call?",
      choices: [
        "return sends a value back to the caller to use; print() only outputs text to the terminal console",
        "print() terminates the function immediately; return keeps running",
        "return is only valid in loops; print() is for functions",
        "They are completely identical and interchangeable",
      ],
      correctAnswer: "return sends a value back to the caller to use; print() only outputs text to the terminal console",
      difficulty: "Easy",
      explanation: "return outputs data from the function back to the calling code so it can be stored in a variable, while print() is a side-effect that only displays text on screen.",
    },
    {
      id: "gen-2",
      prompt: "What happens if a function executes without encountering an explicit return statement in Python?",
      choices: [
        "It returns None by default",
        "It throws a SyntaxError",
        "It returns 0",
        "It keeps running indefinitely",
      ],
      correctAnswer: "It returns None by default",
      difficulty: "Easy",
      explanation: "In Python, if a function reaches the end of its body without returning a value, it automatically returns None.",
    },
    {
      id: "gen-3",
      prompt: "What is the time complexity of looking up a key in a standard Hash Map / Python Dictionary?",
      choices: [
        "O(1) average time complexity",
        "O(n) linear time complexity",
        "O(log n) logarithmic time complexity",
        "O(n^2) quadratic time complexity",
      ],
      correctAnswer: "O(1) average time complexity",
      difficulty: "Medium",
      explanation: "Hash tables compute a hash function on the key for direct memory bucket lookup in O(1) average time.",
    },
  ],
};

export default function PracticeQuiz({ topicId, conceptId, onGapUpdate, onGoToCodeLab }) {
  const { theme } = useTheme();
  const isLight = theme === "light";

  const [question, setQuestion] = useState(null);
  const [adaptiveReason, setAdaptiveReason] = useState(null);
  const [selected, setSelected] = useState(null);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [startedAt, setStartedAt] = useState(Date.now());
  const [questionIndex, setQuestionIndex] = useState(0);
  const [streak, setStreak] = useState(0);

  async function loadNext() {
    setLoading(true);
    setSelected(null);
    setResult(null);

    try {
      const data = await api.nextPractice(topicId, conceptId);
      if (data && data.question) {
        setQuestion(data.question);
        setAdaptiveReason(data.adaptiveReason);
      } else {
        // Use rich fallback questions
        const fallbackList = FALLBACK_QUESTIONS[topicId] || FALLBACK_QUESTIONS.default;
        const q = fallbackList[questionIndex % fallbackList.length];
        setQuestion({
          id: q.id + "_" + questionIndex,
          prompt: q.prompt,
          choices: q.choices,
          difficulty: q.difficulty,
          _correctAnswer: q.correctAnswer,
          _explanation: q.explanation,
        });
        setAdaptiveReason(null);
      }
      setStartedAt(Date.now());
    } catch {
      // Offline fallback
      const fallbackList = FALLBACK_QUESTIONS[topicId] || FALLBACK_QUESTIONS.default;
      const q = fallbackList[questionIndex % fallbackList.length];
      setQuestion({
        id: q.id + "_" + questionIndex,
        prompt: q.prompt,
        choices: q.choices,
        difficulty: q.difficulty,
        _correctAnswer: q.correctAnswer,
        _explanation: q.explanation,
      });
      setAdaptiveReason(null);
      setStartedAt(Date.now());
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (topicId && conceptId) {
      setQuestionIndex(0);
      loadNext();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [topicId, conceptId]);

  async function submit() {
    if (!selected || !question) return;
    const timeTakenSeconds = Math.max(1, Math.round((Date.now() - startedAt) / 1000));

    try {
      const res = await api.submitPractice({
        questionId: question.id,
        selectedAnswer: selected,
        timeTakenSeconds,
      });
      setResult(res);
      if (res.isCorrect) setStreak((s) => s + 1);
      else setStreak(0);
      onGapUpdate?.(res);
    } catch {
      // Local fallback evaluation
      const isCorrect = selected === (question._correctAnswer || question.choices[0]);
      const res = {
        isCorrect,
        correctAnswer: question._correctAnswer || question.choices[0],
        explanation: question._explanation || (isCorrect ? "Correct answer!" : "Review the concept definition above."),
      };
      setResult(res);
      if (isCorrect) setStreak((s) => s + 1);
      else setStreak(0);
    }
  }

  function handleNextQuestion() {
    setQuestionIndex((i) => i + 1);
    loadNext();
  }

  if (loading) {
    return (
      <div
        className={`p-6 rounded-3xl border animate-pulse space-y-4 ${
          isLight ? "bg-white border-slate-200" : "bg-[#121829]/90 border-slate-800"
        }`}
      >
        <div className="h-4 w-1/4 bg-slate-300 dark:bg-slate-700 rounded" />
        <div className="h-12 w-full bg-slate-200 dark:bg-slate-800 rounded-xl" />
        <div className="h-24 w-full bg-slate-200 dark:bg-slate-800 rounded-xl" />
      </div>
    );
  }

  if (!question) {
    return (
      <div
        className={`p-8 text-center rounded-3xl border ${
          isLight ? "bg-white border-slate-200 text-slate-600" : "bg-[#121829]/90 border-slate-800 text-slate-400"
        }`}
      >
        <span className="text-3xl block mb-2">🎉</span>
        <p className="font-bold text-sm">You have completed all practice questions for this concept!</p>
        <button
          onClick={() => {
            setQuestionIndex(0);
            loadNext();
          }}
          className="mt-3 text-xs text-violet-500 hover:underline font-bold cursor-pointer"
        >
          Practice Again ↺
        </button>
      </div>
    );
  }

  return (
    <div
      className={`rounded-3xl p-5 md:p-6 border shadow-2xl transition-all duration-300 ${
        isLight ? "bg-white border-slate-200 shadow-[0_10px_35px_rgba(0,0,0,0.06)]" : "bg-[#121829]/95 border-slate-800"
      }`}
    >
      {/* Header Bar */}
      <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-200/60 dark:border-slate-800/80">
        <div className="flex items-center gap-2">
          <span
            className={`text-[10px] font-mono uppercase tracking-wider font-bold px-2.5 py-0.5 rounded-full border ${
              question.difficulty === "Easy"
                ? "bg-emerald-500/10 text-emerald-500 border-emerald-500/20"
                : question.difficulty === "Medium"
                ? "bg-amber-500/10 text-amber-500 border-amber-500/20"
                : "bg-rose-500/10 text-rose-500 border-rose-500/20"
            }`}
          >
            {question.difficulty || "Practice"}
          </span>
          {adaptiveReason && (
            <span className="text-[10px] text-amber-500 font-mono font-semibold flex items-center gap-1" title={adaptiveReason}>
              ⚡ Adaptive Remediation
            </span>
          )}
        </div>

        {streak > 0 && (
          <span className="text-xs font-mono font-bold text-amber-500 flex items-center gap-1">
            🔥 {streak} Streak
          </span>
        )}
      </div>

      {/* Question Prompt */}
      <pre
        className={`whitespace-pre-wrap font-sans text-sm md:text-base font-semibold mb-5 leading-relaxed ${
          isLight ? "text-slate-900" : "text-white"
        }`}
      >
        {question.prompt}
      </pre>

      {/* Multiple Choice Options */}
      <div className="space-y-2.5 mb-5">
        {question.choices.map((c, i) => {
          const isSelected = selected === c;
          const isCorrect = result && c === (result.correctAnswer || question._correctAnswer);
          const isWrong = result && isSelected && !result.isCorrect;

          let btnStyle = isLight
            ? "border-slate-200 text-slate-700 hover:border-violet-400 hover:bg-slate-50"
            : "border-slate-800 text-slate-300 hover:border-slate-700 hover:bg-slate-800/40";

          if (isSelected && !result) {
            btnStyle = "border-violet-500 bg-violet-500/10 text-violet-600 dark:text-violet-300 font-semibold ring-1 ring-violet-500/40";
          } else if (isCorrect) {
            btnStyle = "border-emerald-500 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 font-bold";
          } else if (isWrong) {
            btnStyle = "border-rose-500 bg-rose-500/15 text-rose-600 dark:text-rose-300 font-bold";
          }

          return (
            <button
              key={i}
              disabled={!!result}
              onClick={() => setSelected(c)}
              className={`w-full text-left px-4 py-3 rounded-2xl border text-xs sm:text-sm transition-all cursor-pointer flex items-center justify-between gap-3 ${btnStyle}`}
            >
              <span>{c}</span>
              {isCorrect && <span className="text-emerald-500 font-bold">✓</span>}
              {isWrong && <span className="text-rose-500 font-bold">✗</span>}
            </button>
          );
        })}
      </div>

      {/* Action Bar */}
      {!result ? (
        <button
          onClick={submit}
          disabled={!selected}
          className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white text-xs font-bold shadow-md hover:scale-105 active:scale-95 transition-all disabled:opacity-40 cursor-pointer"
        >
          Submit Answer ✓
        </button>
      ) : (
        <div className="space-y-4 animate-fadeIn">
          <div
            className={`p-4 rounded-2xl border ${
              result.isCorrect
                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300"
                : "border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-300"
            }`}
          >
            <p className="font-bold text-sm flex items-center gap-2">
              <span>{result.isCorrect ? "✅ Excellent! Correct Answer." : "❌ Incorrect."}</span>
            </p>
            {result.explanation && (
              <p className={`text-xs mt-1.5 leading-relaxed ${isLight ? "text-slate-700" : "text-slate-300"}`}>
                {result.explanation}
              </p>
            )}
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            <button
              onClick={handleNextQuestion}
              className="px-5 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-bold shadow-md hover:scale-105 active:scale-95 transition-all cursor-pointer"
            >
              Next Question →
            </button>

            {onGoToCodeLab && (
              <button
                onClick={onGoToCodeLab}
                className={`px-4 py-2.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                  isLight
                    ? "bg-white border-slate-300 text-slate-800 hover:bg-slate-100"
                    : "bg-[#080B14] border-slate-700 text-slate-200 hover:bg-slate-800"
                }`}
              >
                💻 Practice in Code Lab →
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
