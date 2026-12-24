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
const mockLinkPendingGithubWithGoogle = vi.fn();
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
  linkPendingGithubWithGoogle: mockLinkPendingGithubWithGoogle,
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
import QuizStudio from "../src/pages/QuizStudio.jsx";
import AnalyticsPage from "../src/pages/AnalyticsPage.jsx";
import ProfileModal from "../src/components/ProfileModal.jsx";
import TopBar from "../src/components/TopBar.jsx";
import Projects from "../src/pages/Projects.jsx";
import AuthPage from "../src/pages/Login.jsx";
import Landing from "../src/pages/Landing.jsx";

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
      user: { id: "u1", name: "Test Learner", xp: 435, streak: 4 },
      aiConfig: { statusLabel: "Local Fallback" },
    };
    mockApi.dashboard.mockResolvedValue(dashWithTopic);

    const { unmount } = renderWithProviders(<Dashboard />);
    expect(await screen.findByText(/Banker's Algorithm/i)).toBeInTheDocument();
    expect(mockUpdateUser).toHaveBeenCalledWith(expect.objectContaining({ xp: 435, streak: 4 }));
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

  it("4. RevisionPlanner shows Today/This Week/Overdue tabs sorted by lowest retention, Start/Mark Done/Reschedule, and empty-state diagnostic CTA", async () => {
    const todayStr = new Date().toISOString().slice(0, 10);
    const plannerPayload = {
      dueTodayTasks: [
        {
          id: "task2",
          topicTitle: "Page Replacement",
          title: "Revise: Page Replacement",
          subject_name: "Operating Systems",
          scheduled_date: todayStr,
          estimated_minutes: 20,
          priority: "medium",
          retentionPct: 68,
          status: "pending",
        },
        {
          id: "task1",
          topicTitle: "Deadlocks",
          title: "Revise: Deadlocks",
          subject_name: "Operating Systems",
          scheduled_date: todayStr,
          estimated_minutes: 25,
          priority: "critical",
          retentionPct: 32,
          status: "pending",
          reason: "High decay risk",
        },
      ],
      thisWeekTasks: [],
      overdueTasks: [],
      todayTasks: [],
      overdueCount: 0,
      upcomingTasks: [],
      completedHistory: [],
      dailyLimitMinutes: 45,
    };
    mockApi.planner.mockResolvedValueOnce(plannerPayload).mockResolvedValueOnce(plannerPayload);
    mockApi.completeRevisionTask.mockResolvedValue({
      xpEarned: 20,
      updatedRetentionPct: 78,
      nextScheduledDate: "2026-12-28",
    });

    const { unmount } = renderWithProviders(<RevisionPlanner />);
    expect(await screen.findByText("Deadlocks")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Today/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /This Week/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Overdue/i })).toBeInTheDocument();

    const headings = screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
    expect(headings.indexOf("Deadlocks")).toBeLessThan(headings.indexOf("Page Replacement"));

    expect(screen.getAllByRole("button", { name: /Start Revision/i }).length).toBe(2);
    expect(screen.getAllByRole("button", { name: /Reschedule/i }).length).toBe(2);

    const markDoneButtons = screen.getAllByRole("button", { name: /Mark Done/i });
    fireEvent.click(markDoneButtons[0]);
    await waitFor(() => expect(mockApi.completeRevisionTask).toHaveBeenCalledWith("task1", 4, 80));
    unmount();

    mockApi.planner.mockResolvedValueOnce({
      dueTodayTasks: [],
      thisWeekTasks: [],
      overdueTasks: [],
      todayTasks: [],
      overdueCount: 0,
      upcomingTasks: [],
      completedHistory: [],
      dailyLimitMinutes: 45,
    });
    renderWithProviders(<RevisionPlanner />);
    const diagBtn = await screen.findByRole("button", { name: /Take a Diagnostic Quiz/i });
    fireEvent.click(diagBtn);
    expect(mockNavigate).toHaveBeenCalledWith("/quizzes?purpose=diagnostic");
  });

  it("5. QuizStudio generates quiz and submits short answer showing semantic rubric grading", async () => {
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

  it("7. Merged AnalyticsPage renders Learning Gaps tab tiers and personalized roadmap", async () => {
    mockApi.analytics = vi.fn().mockResolvedValue({ subjects: [], subjectPerformance: [], monthlyProgress: [], knowledgeGraph: { nodes: [], edges: [] }, weakTopics: [] });
    mockApi.abTesting.mockResolvedValue({ abTesting: { strategies: {} }, learningEffectiveness: {} });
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
          suggested_actions: ["Schedule spaced revision"],
        },
      ],
    });

    renderWithProviders(<AnalyticsPage />, ["/analytics?tab=gaps"]);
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

  it("8. TopBar searches active routes including Code Lab and supports keyboard navigation", async () => {
    renderWithProviders(<TopBar title="Dashboard" onOpenProfile={vi.fn()} />);
    const searchInput = screen.getByPlaceholderText(/Search tracker, retention AI/i);
    fireEvent.focus(searchInput);
    fireEvent.change(searchInput, { target: { value: "Code Lab" } });

    expect(await screen.findByText(/Interactive code editor, test cases/i)).toBeInTheDocument();
    fireEvent.keyDown(searchInput, { key: "Enter" });
    expect(mockNavigate).toHaveBeenCalledWith("/codelab");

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
      expect(screen.getByRole("button", { name: /^Continue with Google$/i })).toBeInTheDocument();
      expect(screen.queryByText(/Teacher/i)).not.toBeInTheDocument();

      fireEvent.click(ghBtn);
      await waitFor(() => expect(mockGithubFirebaseLogin).toHaveBeenCalledTimes(1));
      await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith("/dashboard", { replace: true }));
      unmount();

      // Signup page also renders Continue with GitHub and offers conflict-linking recovery
      const conflictErr = new Error(
        "An account already exists with this email using a different sign-in provider (Google or Email/Password). Sign in with that method first."
      );
      conflictErr.code = "auth/account-exists-with-different-credential";
      conflictErr.conflictEmail = "learner@test.local";
      mockGithubFirebaseLogin.mockRejectedValueOnce(conflictErr);
      mockLinkPendingGithubWithGoogle.mockResolvedValueOnce({ id: "gh_linked", role: "student", name: "Linked Octocat" });
      renderWithProviders(<AuthPage initialMode="signup" />, ["/signup"]);
      const ghSignupBtn = screen.getByRole("button", { name: /Continue with GitHub/i });
      fireEvent.click(ghSignupBtn);
      expect(
        await screen.findByText(/already exists with this email using a different sign-in provider/i)
      ).toBeInTheDocument();
      const linkBtn = await screen.findByRole("button", { name: /Link GitHub with Google/i });
      fireEvent.click(linkBtn);
      await waitFor(() => expect(mockLinkPendingGithubWithGoogle).toHaveBeenCalledTimes(1));
    } finally {
      mockAuthValue.user = prevUser;
    }
  });

  it("11. Landing renders the concise real-world problem and solution copy", () => {
    renderWithProviders(<Landing />, ["/"]);
    expect(screen.getByText(/Students learn it once,/i)).toBeInTheDocument();
    expect(screen.getByText(/Most learning platforms track what students complete, not what they remember\./i)).toBeInTheDocument();
    expect(screen.getByText(/EduBridge AI estimates what each student is likely to forget, finds weak topics, and tells them what to revise next\./i)).toBeInTheDocument();
  });
});
