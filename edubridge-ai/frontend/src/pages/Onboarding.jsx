import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api/client";
import { useAuth } from "../auth/AuthContext.jsx";
import { AuthShell } from "./Login.jsx";

const LANGUAGES = [
  { code: "en", label: "English" },
  { code: "te", label: "తెలుగు (Telugu)" },
  { code: "hi", label: "हिन्दी (Hindi)" },
  { code: "ta", label: "தமிழ் (Tamil)" },
];

export default function Onboarding() {
  const { updateUser } = useAuth();
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [skill, setSkill] = useState("beginner");
  const [lang, setLang] = useState("en");
  const [goal, setGoal] = useState("Python Developer");

  async function finish() {
    const { user } = await api.onboarding({ skill_level: skill, preferred_language: lang, career_goal: goal, daily_time_minutes: 30 });
    updateUser(user);
    navigate("/dashboard");
  }

  return (
    <AuthShell title="Let's personalize your path" subtitle={`Step ${step + 1} of 3`}>
      {step === 0 && (
        <Step
          title="What's your current skill level?"
          options={["beginner", "intermediate", "advanced"]}
          value={skill}
          onChange={setSkill}
          onNext={() => setStep(1)}
        />
      )}
      {step === 1 && (
        <Step
          title="Preferred explanation language?"
          options={LANGUAGES.map((l) => l.label)}
          value={LANGUAGES.find((l) => l.code === lang)?.label}
          onChange={(label) => setLang(LANGUAGES.find((l) => l.label === label).code)}
          onNext={() => setStep(2)}
        />
      )}
      {step === 2 && (
        <Step
          title="What's your goal?"
          options={["Python Developer", "Data Analyst", "Web Developer", "ML Engineer"]}
          value={goal}
          onChange={setGoal}
          onNext={finish}
          finishLabel="Build my roadmap"
        />
      )}
    </AuthShell>
  );
}

function Step({ title, options, value, onChange, onNext, finishLabel = "Continue" }) {
  return (
    <div>
      <p className="text-sm text-ink mb-4 font-medium">{title}</p>
      <div className="space-y-2 mb-6">
        {options.map((o) => (
          <button
            key={o}
            onClick={() => onChange(o)}
            className={`w-full text-left px-4 py-2.5 rounded-xl border text-sm capitalize transition-colors ${
              value === o ? "border-violet/50 bg-violet/15 text-ink" : "border-border text-ink-muted hover:border-violet/30"
            }`}
          >
            {o}
          </button>
        ))}
      </div>
      <button onClick={onNext} className="btn-primary w-full">{finishLabel}</button>
    </div>
  );
}
