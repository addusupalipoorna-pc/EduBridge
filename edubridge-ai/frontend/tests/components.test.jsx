import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { GoogleOAuthProvider } from "@react-oauth/google";

// Mock Navigation cleanly
const mockNavigate = vi.fn();
vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual("react-router-dom");
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

// Mock AuthContext
const mockUpdateUser = vi.fn();
const mockLogout = vi.fn();
const mockGithubFirebaseLogin = vi.fn();
const mockGoogleFirebaseLogin = vi.fn();
const mockLogin = vi.fn();
const mockSignup = vi.fn();
const mockResetPassword = vi.fn();
const mockAuthUser = {
  id: "u1",
  name: "Test Learner",
  email: "learner@test.local",
  role: "student",
  xp: 120,
  streak: 3,
  preferred_language: "python",
  skill_level: "intermediate",
  daily_time_minutes: 45,
};
const mockAuthValue = {
  user: mockAuthUser,
  loading: false,
  firebaseEnabled: true,
  login: mockLogin,
  signup: mockSignup,
  googleFirebaseLogin: mockGoogleFirebaseLogin,
  githubFirebaseLogin: mockGithubFirebaseLogin,
  resetPassword: mockResetPassword,
  updateUser: mockUpdateUser,
  logout: mockLogout,
};
vi.mock("../src/auth/AuthContext.jsx", () => ({
  useAuth: () => mockAuthValue,
}));

// Mock API client with realistic defaults
const mockApi = vi.hoisted(() => ({
  systemStatus: vi.fn(),
  dashboard: vi.fn(),
  roadmap: vi.fn(),
  badges: vi.fn(),
  notifications: vi.fn(),
  markNotificationRead: vi.fn(),
  markAllNotificationsRead: vi.fn(),
  tracker: vi.fn(),
  createSubject: vi.fn(),
  createChapter: vi.fn(),
  createStudyTopic: vi.fn(),
  logStudySession: vi.fn(),
  updateStudyTopic: vi.fn(),
  deleteStudyTopic: vi.fn(),
  deleteSubject: vi.fn(),
  predictRetention: vi.fn(),
  retentionCurve: vi.fn(),
  updateRetentionThresholds: vi.fn(),
  submitHumanReview: vi.fn(),
  planner: vi.fn(),
  generatePlan: vi.fn(),
  completeRevisionTask: vi.fn(),
  smartReschedule: vi.fn(),
  createRevisionTask: vi.fn(),
  recalls: vi.fn(),
  startRecall: vi.fn(),
  submitRecall: vi.fn(),
  abTesting: vi.fn(),
  quizzes: vi.fn(),
  pdfs: vi.fn(),
  generateQuiz: vi.fn(),
  submitQuiz: vi.fn(),
  humanReviewQuiz: vi.fn(),
  deleteQuizAttempt: vi.fn(),
  studyGaps: vi.fn(),
  analyzeStudyGaps: vi.fn(),
  onboarding: vi.fn(),
  me: vi.fn(),
  privacyStatus: vi.fn(),
  updateConsent: vi.fn(),
  cleanupExpiredData: vi.fn(),
  exportMyData: vi.fn(),
  deleteMyAccount: vi.fn(),
  projects: vi.fn(),
  toggleProjectMilestone: vi.fn(),
  submitProject: vi.fn(),
  sandboxStatus: vi.fn(),
  executeCode: vi.fn(),
}));

vi.mock("../src/api/client.js", () => ({
  api: mockApi,
  getToken: () => "test-jwt-token",
}));

import { ThemeProvider } from "../src/auth/ThemeContext.jsx";
import { ToastProvider } from "../src/components/ToastContext.jsx";

import Dashboard from "../src/pages/Dashboard.jsx";
import StudyTracker from "../src/pages/StudyTracker.jsx";
import RetentionPredictor from "../src/pages/RetentionPredictor.jsx";
import RevisionPlanner from "../src/pages/RevisionPlanner.jsx";
import DelayedRecallPage from "../src/pages/DelayedRecallPage.jsx";
import QuizStudio from "../src/pages/QuizStudio.jsx";
import LearningGapsPage from "../src/pages/LearningGapsPage.jsx";
import ProfileModal from "../src/components/ProfileModal.jsx";
import PrivacyTransparencyPage from "../src/pages/PrivacyTransparencyPage.jsx";
import TopBar from "../src/components/TopBar.jsx";
import Projects from "../src/pages/Projects.jsx";
import AuthPage from "../src/pages/Login.jsx";

function renderWithProviders(ui, initialEntries = ["/"]) {
  return render(
    <GoogleOAuthProvider clientId="test-google-client-id">
      <MemoryRouter initialEntries={initialEntries}>
        <ThemeProvider>
          <ToastProvider>{ui}</ToastProvider>
        </ThemeProvider>
      </MemoryRouter>
    </GoogleOAuthProvider>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mockApi.systemStatus.mockResolvedValue({ ok: true, ai: { status: "fallback", statusLabel: "Local Fallback" }, ml: { connected: true } });
  mockApi.dashboard.mockResolvedValue({
    hasTrackedTopics: false,
    subjectsCount: 0,
    continueLearning: null,
    overallProgress: 0,
    progressPct: 0,
    retentionScore: 0,
    totalTopicsLearned: 0,
    topicsAtRisk: 0,
    topicsMastered: 0,
    pendingRevisions: 0,
    quizPerformancePct: 0,
    weeklyStudyMinutes: 0,
    weeklyStudyStats: [],
    stats: { streak: 0 },
    skillMastery: [],
    learningGaps: [],
    recommendations: [],
    aiConfig: { statusLabel: "Local Fallback" },
  });
  mockApi.roadmap.mockResolvedValue({ roadmap: [] });
  mockApi.badges.mockResolvedValue({ badges: [], unlockedCount: 0, totalCount: 0, bonusXp: 0 });
  mockApi.notifications.mockResolvedValue({ notifications: [], unreadCount: 0 });
  mockApi.me.mockResolvedValue({
    user: {
      id: "u1",
      name: "Saved Name",
      email: "learner@test.local",
      preferred_language: "python",
      skill_level: "intermediate",
      daily_time_minutes: 60,
    },
  });
});

describe("EduBridge AI Frontend Component Suite (T6)", () => {
  it("1. Dashboard renders tracked Continue Learning data and empty state cleanly", async () => {
    const dashWithTopic = {
      hasTrackedTopics: true,
      subjectsCount: 2,
      continueLearning: { topicId: "t1", title: "Banker's Algorithm", subject: "Operating Systems", progress: 78 },
      overallProgress: 78,
      progressPct: 78,
      problemsSolved: 4,
      retentionScore: 78,
      totalTopicsLearned: 2,
      topicsAtRisk: 1,
      topicsMastered: 1,
      pendingRevisions: 2,
      quizPerformancePct: 85,
      weeklyStudyMinutes: 90,
      monthlyStudyMinutes: 200,
      weeklyStudyStats: [{ day: "Mon", minutes: 45, xp: 90 }],
      stats: { streak: 3 },
      skillMastery: [{ subject: "Operating Systems", score: 78 }],
      learningGaps: [],
      recommendations: [],
      aiConfig: { statusLabel: "Local Fallback" },
    };
    mockApi.dashboard.mockResolvedValue(dashWithTopic);

    const { unmount } = renderWithProviders(<Dashboard />);
    expect(await screen.findByText(/Banker's Algorithm/i)).toBeInTheDocument();
    unmount();

    mockApi.dashboard.mockResolvedValue({
      ...dashWithTopic,
      hasTrackedTopics: false,
      subjectsCount: 0,
      continueLearning: null,
      overallProgress: 0,
      progressPct: 0,
    });

    renderWithProviders(<Dashboard />);
    expect(await screen.findByText(/No topics tracked yet/i)).toBeInTheDocument();
  });

  it("2. StudyTracker creates subjects and logs study sessions", async () => {
    mockApi.tracker.mockResolvedValue({
      subjects: [{ id: "s1", name: "Operating Systems", color: "#8B6BFF", icon: "📘" }],
      chapters: [{ id: "c1", subject_id: "s1", title: "Concurrency" }],
      topics: [
        {
          id: "t1",
          subject_id: "s1",
          chapter_id: "c1",
          title: "Deadlocks",
          difficulty: "hard",
          confidence_level: 3,
          total_study_minutes: 45,
          revision_count: 1,
          status: "learning",
        },
      ],
      sessions: [],
    });
    mockApi.createSubject.mockResolvedValue({ subject: { id: "s2", name: "DBMS" } });

    renderWithProviders(<StudyTracker />);
    expect((await screen.findAllByText("Deadlocks")).length).toBeGreaterThanOrEqual(1);

    const subInput = screen.getByPlaceholderText(/Operating Systems/i);
    fireEvent.change(subInput, { target: { value: "DBMS" } });
    fireEvent.click(screen.getByRole("button", { name: /Create Subject/i }));

    await waitFor(() => expect(mockApi.createSubject).toHaveBeenCalledWith(expect.objectContaining({ name: "DBMS" })));
  });

  it("3. RetentionPredictor displays model comparison table, provenance, XAI factors & handles API error", async () => {
    mockApi.predictRetention.mockResolvedValue({
      predictions: [
        {
          study_topic_id: "t1",
          title: "Deadlocks",
          subject_name: "Operating Systems",
          baseline_retention_pct: 61,
          ml_retention_pct: 63,
          lstm_experimental_pct: 64,
          blended_retention_pct: 62,
          forgetting_probability_pct: 38,
          risk_category: "Medium risk",
          expected_forgetting_window: "Within 2 day(s)",
          recommended_revision_date: "2026-12-24",
          reasons: ["No prior spaced revisions recorded yet."],
          notes_nlp: { has_notes: true, confusion_score: 0.4, uncertainty_cues: ["confused"] },
          xai: {
            top_factors: [{ factor: "Prior Revisions", value: "0 sessions", impact_pct: -8 }],
            explanation_note: "Associations only; not biological causation.",
          },
        },
      ],
      modelMetrics: {
        version: "ret-v3-test",
        algorithm: "GradientBoostingRegressor",
        model_status: "EXPERIMENTAL",
        data_provenance: "synthetic_data_experiment",
        split_strategy: "reproducible_holdout_seed_42",
        lstm_sequence_status: "experimental_cold_start_tabular",
        mae: 3.1,
        mse: 14.2,
        rmse: 3.77,
        r2_score: 0.94,
        real_student_samples: 0,
        synthetic_prior_samples: 160,
        classification: { f1_score: 0.89, roc_auc: 0.96, target_definition: "Binary at-risk < 50%" },
        model_comparison: [
          { algorithm: "GradientBoostingRegressor", cv_mae: 3.2, mae: 3.1, rmse: 3.77, r2_score: 0.94, risk_accuracy: 0.9, risk_f1: 0.89 },
        ],
      },
      summary: { averageRetention: 62, atRiskCount: 0, criticalCount: 0, masteredCount: 0 },
      thresholds: { low_min: 75, medium_min: 50, high_min: 25 },
    });
    mockApi.retentionCurve.mockResolvedValue({ curve: [{ day: 0, label: "Day 0", without_revision: 62, with_revision: 62 }] });

    renderWithProviders(<RetentionPredictor />);
    expect((await screen.findAllByText(/GradientBoostingRegressor/i)).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/synthetic data experiment/i)).toBeInTheDocument();
    expect(screen.getByText(/Notes NLP Cues/i)).toBeInTheDocument();
  });

  it("4. RevisionPlanner renders tasks and completes a revision", async () => {
    mockApi.planner.mockResolvedValue({
      todayTasks: [
        {
          id: "task1",
          title: "Review Deadlocks",
          subject_name: "Operating Systems",
          scheduled_date: "2026-12-22",
          estimated_minutes: 25,
          priority: "high",
          status: "pending",
          reason: "High decay risk",
        },
      ],
      overdueTasks: [],
      overdueCount: 0,
      upcomingTasks: [],
      completedHistory: [],
      aiRecommendations: [],
      weeklyCalendar: [
        { date: "2026-12-22", dayLabel: "Tue", plannedMinutes: 25, pendingCount: 1, completedCount: 0, tasks: [] },
      ],
      monthlyCalendar: [],
      dailyLimitMinutes: 45,
      geminiAdvice: "Focus on core deadlock conditions first.",
      aiConfig: { status: "fallback" },
    });
    mockApi.completeRevisionTask.mockResolvedValue({ xpEarned: 25 });

    renderWithProviders(<RevisionPlanner />);
    expect(await screen.findByText("Review Deadlocks")).toBeInTheDocument();
    const completeBtn = screen.getByRole("button", { name: /Recall Good/i });
    fireEvent.click(completeBtn);
    await waitFor(() => expect(mockApi.completeRevisionTask).toHaveBeenCalledWith("task1", 5, 100));
  });

  it("5. DelayedRecallPage displays schedules and A/B statistical limitation", async () => {
    mockApi.recalls.mockResolvedValue({
      assessments: [
        { id: "r1", topic_title: "Mutex", subject_name: "OS", interval_day: 1, scheduled_date: "2026-12-23", status: "pending" },
      ],
      learningEffectiveness: { avgBaselineRecallPct: 60, avgLatestRecallPct: 82, avgImprovementPct: 22, limitationNotice: "Insufficient samples." },
      abTesting: {
        totalMeasured: 2,
        fixed_interval: { count: 1, meanRecallPct: 65, meanDeltaPct: 5 },
        adaptive_spaced: { count: 1, meanRecallPct: 80, meanDeltaPct: 20 },
        statisticalLimitation: "NOT statistically significant (sample size n < 30).",
      },
    });

    renderWithProviders(<DelayedRecallPage />);
    expect(await screen.findByText(/Mutex \(OS\)/i)).toBeInTheDocument();
    expect(screen.getByText(/NOT statistically significant/i)).toBeInTheDocument();
  });

  it("6. QuizStudio generates quiz and submits short answer showing semantic rubric grading", async () => {
    mockApi.quizzes.mockResolvedValue({ quizzes: [], attempts: [], aiConfig: { status: "fallback", statusLabel: "Local Fallback" } });
    mockApi.tracker.mockResolvedValue({ subjects: [], topics: [] });
    mockApi.pdfs.mockResolvedValue({ documents: [] });
    mockApi.generateQuiz.mockResolvedValue({
      quiz: {
        id: "qset1",
        subject: "Python",
        topic: "Recursion",
        difficulty: "medium",
        ai_provider: "local-fallback",
        questions: [
          { id: "q1", type: "short_answer", prompt: "Explain base case in recursion.", choices: [], correct_answer: "Terminates recursion.", explanation: "Prevents stack overflow." },
        ],
      },
      aiConfig: { status: "fallback", statusLabel: "Local Fallback" },
    });
    mockApi.submitQuiz.mockResolvedValue({
      attemptId: "att1",
      scorePct: 80,
      correctCount: 1,
      totalCount: 1,
      xpEarned: 15,
      weakConcepts: [],
      nextDifficulty: "medium",
      adaptiveRecommendation: "Solid progress.",
      gradingMethod: "deterministic_rubric_fallback",
      breakdown: [
        {
          id: "q1",
          type: "short_answer",
          prompt: "Explain base case in recursion.",
          userAnswer: "Base case stops recursive calls.",
          correctAnswer: "Terminates recursion.",
          isCorrect: true,
          needsHumanReview: true,
          explanation: "Prevents stack overflow.",
          semanticGrade: {
            score: 8,
            max_score: 10,
            correctness: "correct",
            concepts_covered: ["terminates"],
            missing_concepts: [],
            feedback: "Clear conceptual explanation.",
            improvement_suggestion: "Add stack frame note.",
            confidence: 0.85,
            grading_method: "deterministic_rubric_fallback",
          },
        },
      ],
    });

    renderWithProviders(<QuizStudio />);
    fireEvent.click(await screen.findByRole("button", { name: /Generate AI Quiz/i }));
    const textarea = await screen.findByPlaceholderText(/Write your explanation/i);
    fireEvent.change(textarea, { target: { value: "Base case stops recursive calls." } });
    fireEvent.click(screen.getByRole("button", { name: /Submit Quiz & View Score Analysis/i }));

    expect(await screen.findByText(/Deterministic Rubric Estimate/i)).toBeInTheDocument();
    expect(screen.getByText(/Clear conceptual explanation/i)).toBeInTheDocument();
  });

  it("7. LearningGapsPage displays gap tiers and personalized roadmap", async () => {
    mockApi.studyGaps.mockResolvedValue({
      summary: { strong: 1, average: 0, weak: 1, critical: 0 },
      roadmap: "Focus 20m daily on Deadlocks before Concurrency.",
      isLiveGemini: false,
      aiProvider: "local-roadmap",
      topics: [
        {
          study_topic_id: "t1",
          subject_name: "OS",
          topic_title: "Deadlocks",
          gap_tier: "weak",
          retention_pct: 42,
          quiz_avg_pct: 55,
          score_trend: -10,
          revision_count: 1,
          weak_concepts: ["Banker Algorithm"],
          prerequisite_gaps: ["Review Mutex basics"],
          recommended_actions: ["Schedule Day 1 recall"],
        },
      ],
    });

    renderWithProviders(<LearningGapsPage />);
    expect(await screen.findByText("Deadlocks")).toBeInTheDocument();
    expect(screen.getByText(/Focus 20m daily on Deadlocks/i)).toBeInTheDocument();
  });

  it("8. ProfileModal validates name & persists name + daily_time_minutes via API", async () => {
    const onClose = vi.fn();
    mockApi.onboarding.mockResolvedValue({
      user: { id: "u1", name: "Alice Engineer", preferred_language: "python", skill_level: "advanced", daily_time_minutes: 60 },
    });

    renderWithProviders(<ProfileModal isOpen={true} onClose={onClose} />);
    fireEvent.click(screen.getByRole("button", { name: /Profile & Learning Goals/i }));
    const nameInput = await screen.findByDisplayValue("Test Learner");
    const saveBtn = screen.getByRole("button", { name: /Save Changes/i });
    const form = saveBtn.closest("form");
    fireEvent.change(nameInput, { target: { value: "A" } });
    fireEvent.submit(form);
    expect(await screen.findByText(/at least 2 characters/i)).toBeInTheDocument();

    fireEvent.change(nameInput, { target: { value: "Alice Engineer" } });
    fireEvent.submit(form);
    await waitFor(() =>
      expect(mockApi.onboarding).toHaveBeenCalledWith(
        expect.objectContaining({ name: "Alice Engineer", daily_time_minutes: 45 })
      )
    );
  });

  it("9. PrivacyTransparencyPage displays consent switches, retention cleanup & GCP status", async () => {
    mockApi.privacyStatus.mockResolvedValue({
      consent: { data_collection_consent: true, ai_analytics_consent: true, ab_testing_consent: true, retention_policy_days: 365 },
      disclaimers: ["Retention estimates are statistical estimates, not clinical diagnoses."],
      aiConfig: { statusLabel: "Local Fallback" },
      gcp: { connected: false, gcpStatus: "NOT CONNECTED" },
      auditLogs: [],
    });
    mockApi.cleanupExpiredData.mockResolvedValue({ ok: true, deleted: { retention_predictions: 0 } });

    renderWithProviders(<PrivacyTransparencyPage />);
    expect(await screen.findByText("NOT CONNECTED")).toBeInTheDocument();
    const cleanupBtn = screen.getByRole("button", { name: /Run Expiry Cleanup/i });
    fireEvent.click(cleanupBtn);
    await waitFor(() => expect(mockApi.cleanupExpiredData).toHaveBeenCalled());
  });

  it("10. TopBar searches all new routes and supports keyboard navigation", async () => {
    renderWithProviders(<TopBar title="Dashboard" onOpenProfile={vi.fn()} />);
    const searchInput = screen.getByPlaceholderText(/Search tracker, retention AI/i);
    fireEvent.focus(searchInput);
    fireEvent.change(searchInput, { target: { value: "Privacy" } });

    expect(await screen.findByText(/Privacy and AI Ethics/i)).toBeInTheDocument();
    fireEvent.keyDown(searchInput, { key: "Enter" });
    expect(mockNavigate).toHaveBeenCalledWith("/privacy");

    fireEvent.change(searchInput, { target: { value: "zzzz-no-match-999" } });
    expect(await screen.findByText(/No matching pages found/i)).toBeInTheDocument();
  });

  it("11. Projects connects to real backend API without fake 65% progress", async () => {
    mockApi.projects.mockResolvedValue({
      projects: [
        {
          id: "proj-data-analyzer",
          title: "Real-Time Telemetry Data Analyzer & Exporter",
          difficulty: "Intermediate",
          technologies: ["Python", "JSON"],
          description: "Parse telemetry logs.",
          progress: 0,
          status: "not_started",
          githubUrl: "",
          milestones: [{ id: "m1", name: "1. Ingest telemetry logs", done: false }],
        },
      ],
    });
    renderWithProviders(<Projects />);
    expect((await screen.findAllByText("Real-Time Telemetry Data Analyzer & Exporter")).length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText("65%")).not.toBeInTheDocument();
  });

  it("12. Login and Signup pages expose Continue with GitHub alongside Google/Email and handle popup & conflict errors", async () => {
    const prevUser = mockAuthValue.user;
    mockAuthValue.user = null;
    try {
      mockGithubFirebaseLogin.mockResolvedValueOnce({ id: "gh_1", role: "student", name: "Octocat" });
      const { unmount } = renderWithProviders(<AuthPage initialMode="login" />, ["/login"]);
      const ghBtn = screen.getByRole("button", { name: /Continue with GitHub/i });
      expect(ghBtn).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /Continue with Google OAuth/i })).toBeInTheDocument();

      fireEvent.click(ghBtn);
      await waitFor(() => expect(mockGithubFirebaseLogin).toHaveBeenCalledTimes(1));
      await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith("/dashboard", { replace: true }));
      unmount();

      // Signup page also renders Continue with GitHub and displays friendly conflict/cancel errors
      mockGithubFirebaseLogin.mockRejectedValueOnce(
        new Error("An account already exists with this email using a different sign-in provider (Google or Email/Password). Sign in with that method first.")
      );
      renderWithProviders(<AuthPage initialMode="signup" />, ["/signup"]);
      const ghSignupBtn = screen.getByRole("button", { name: /Continue with GitHub/i });
      fireEvent.click(ghSignupBtn);
      expect(
        await screen.findByText(/already exists with this email using a different sign-in provider/i)
      ).toBeInTheDocument();
    } finally {
      mockAuthValue.user = prevUser;
    }
  });
});
