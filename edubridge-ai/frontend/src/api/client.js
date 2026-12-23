import { getActiveFirebaseIdToken } from "../firebase.js";

const BASE = import.meta.env.VITE_API_BASE_URL || import.meta.env.VITE_API_URL || "/api";

function getToken() {
  return localStorage.getItem("edubridge_token") || "";
}

async function resolveAuthToken() {
  const fbToken = await getActiveFirebaseIdToken();
  return fbToken || getToken();
}

async function request(path, options = {}) {
  const token = await resolveAuthToken();
  const res = await fetch(`${BASE}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

async function requestForm(path, formData) {
  const token = await resolveAuthToken();
  const res = await fetch(`${BASE}${path}`, {
    method: "POST",
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: formData,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Upload failed (${res.status})`);
  }
  return data;
}

export const api = {
  // System & Auth
  systemStatus: () => request("/system/status"),
  signup: (body) => request("/auth/signup", { method: "POST", body }),
  login: (body) => request("/auth/login", { method: "POST", body }),
  firebaseSession: (idToken, body = {}) =>
    request("/auth/firebase/session", { method: "POST", body: { idToken, ...body } }),
  googleTokenLogin: (credential, role = "student") =>
    request("/auth/google/token", { method: "POST", body: { credential, role } }),
  googleOAuthUrl: (role = "student") => `${BASE}/auth/google?role=${encodeURIComponent(role)}`,
  me: () => request("/auth/me"),
  onboarding: (body) => request("/auth/onboarding", { method: "POST", body }),

  // Dashboard & Core Curriculum
  dashboard: () => request("/dashboard/summary"),
  topics: () => request("/topics"),
  topic: (id) => request(`/topics/${id}`),
  roadmap: () => request("/topics/roadmap/mine"),
  completeContent: (id) => request(`/topics/${id}/complete-content`, { method: "POST" }),
  nextPractice: (topicId, conceptId) =>
    request(`/practice/next?topicId=${topicId}&conceptId=${conceptId}`),
  submitPractice: (body) => request("/practice/submit", { method: "POST", body }),
  myGaps: () => request("/gaps/mine"),
  classGaps: () => request("/gaps/class"),
  badges: () => request("/badges/my-badges"),

  // AI Tutor & Chat Sessions
  tutorSessions: () => request("/tutor/sessions"),
  createTutorSession: (body) => request("/tutor/sessions", { method: "POST", body }),
  askTutor: (body) => request("/tutor/ask", { method: "POST", body }),
  tutorHistory: (topicId, sessionId) =>
    request(sessionId ? `/tutor/history?sessionId=${sessionId}` : `/tutor/history?topicId=${topicId}`),
  executeCode: (code, language = "python", testCases) =>
    request("/execute", { method: "POST", body: { code, language, test_cases: testCases } }),

  // Smart Learning Tracker
  tracker: () => request("/tracker"),
  createSubject: (body) => request("/tracker/subjects", { method: "POST", body }),
  deleteSubject: (id) => request(`/tracker/subjects/${id}`, { method: "DELETE" }),
  createChapter: (body) => request("/tracker/chapters", { method: "POST", body }),
  createStudyTopic: (body) => request("/tracker/topics", { method: "POST", body }),
  updateStudyTopic: (id, body) => request(`/tracker/topics/${id}`, { method: "PATCH", body }),
  deleteStudyTopic: (id) => request(`/tracker/topics/${id}`, { method: "DELETE" }),
  logStudySession: (body) => request("/tracker/sessions", { method: "POST", body }),

  // AI Knowledge Retention Predictor
  predictRetention: () => request("/retention/predict"),
  updateRetentionThresholds: (body) => request("/retention/thresholds", { method: "PUT", body }),
  retentionCurve: (topicId, days = 14) => request(`/retention/curve/${topicId}?days=${days}`),

  // Delayed Recall, A/B Testing & Learning Effectiveness
  recalls: () => request("/recall"),
  scheduleRecall: (topicId, intervals) => request(`/recall/schedule/${topicId}`, { method: "POST", body: { intervals } }),
  startRecall: (id) => request(`/recall/${id}/start`, { method: "POST" }),
  submitRecall: (id, body) => request(`/recall/${id}/submit`, { method: "POST", body }),
  abTesting: () => request("/recall/ab-testing"),

  // Personalized Revision Planner
  planner: () => request("/planner"),
  generatePlan: (body = {}) => request("/planner/generate", { method: "POST", body }),
  createRevisionTask: (body) => request("/planner/tasks", { method: "POST", body }),
  completeRevisionTask: (id, confidenceLevel = 4, recallScorePct = null) =>
    request(`/planner/tasks/${id}/complete`, { method: "POST", body: { confidenceLevel, recallScorePct } }),
  rescheduleRevisionTask: (id, scheduledDate) =>
    request(`/planner/tasks/${id}/reschedule`, { method: "POST", body: { scheduledDate } }),
  smartReschedule: () => request("/planner/smart-reschedule", { method: "POST" }),

  // Gemini AI Quiz Generator
  quizzes: () => request("/quizzes"),
  generateQuiz: (body) => request("/quizzes/generate", { method: "POST", body }),
  submitQuiz: (id, body) => request(`/quizzes/${id}/submit`, { method: "POST", body }),
  humanReviewQuiz: (body) => request("/quizzes/human-review", { method: "POST", body }),
  deleteQuizAttempt: (attemptId) => request(`/quizzes/attempts/${attemptId}`, { method: "DELETE" }),

  // Learning Gap Detection
  studyGaps: () => request("/gaps/study"),
  analyzeStudyGaps: () => request("/gaps/study/analyze", { method: "POST" }),

  // Sandbox & Projects
  sandboxStatus: () => request("/execute/status"),
  projects: () => request("/projects"),
  toggleProjectMilestone: (projectId, milestoneId) =>
    request(`/projects/${projectId}/milestone`, { method: "POST", body: { milestoneId } }),
  submitProject: (projectId, githubUrl) =>
    request(`/projects/${projectId}/submit`, { method: "POST", body: { githubUrl } }),

  // Privacy, Consent & Ethical AI Transparency
  privacyStatus: (probe = false) => request(probe ? "/privacy/status?probe=1" : "/privacy/status"),
  updateConsent: (body) => request("/privacy/consent", { method: "PUT", body }),
  cleanupExpiredData: () => request("/privacy/cleanup", { method: "POST" }),
  adminCleanup: () => request("/privacy/admin/cleanup", { method: "POST" }),
  adminReviews: () => request("/privacy/admin/reviews"),
  adminResolveReview: (id, body) => request(`/privacy/admin/reviews/${id}`, { method: "PATCH", body }),
  submitHumanReview: (body) => request("/privacy/review", { method: "POST", body }),
  exportMyData: async () => {
    const token = getToken();
    const res = await fetch(`${BASE}/privacy/export`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) throw new Error("Data export failed");
    return res.text();
  },
  deleteMyAccount: () => request("/privacy/account", { method: "DELETE", body: { confirm: "DELETE" } }),

  // PDF & Multi-Format Document Learning & RAG
  pdfs: () => request("/pdf"),
  uploadPdf: (file) => {
    const fd = new FormData();
    fd.append("file", file);
    return requestForm("/pdf/upload", fd);
  },
  processStudyText: (title, text) => request("/pdf/from-text", { method: "POST", body: { title, text } }),
  pdfDetail: (id) => request(`/pdf/${id}`),
  analyzePdfConcepts: (id) => request(`/pdf/${id}/analyze`, { method: "POST" }),
  askPdf: (id, question) => request(`/pdf/${id}/ask`, { method: "POST", body: { question } }),
  reviewFlashcard: (id, rating) => request(`/pdf/flashcards/${id}/review`, { method: "POST", body: { rating } }),
  deletePdf: (id) => request(`/pdf/${id}`, { method: "DELETE" }),

  // Analytics & Knowledge Graph
  analytics: (subject = "all") => request(`/analytics/overview?subject=${encodeURIComponent(subject)}`),
  exportAnalytics: async (format = "csv") => {
    const token = getToken();
    const res = await fetch(`${BASE}/analytics/export?format=${format}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) throw new Error("Export failed");
    return format === "csv" ? res.text() : res.json();
  },

  // Notifications & FCM Preferences
  notifications: () => request("/notifications"),
  notificationPreferences: () => request("/notifications/preferences"),
  updateNotificationPreferences: (body) => request("/notifications/preferences", { method: "PUT", body }),
  registerFcmToken: (token) => request("/notifications/fcm-token", { method: "POST", body: { token } }),
  checkDueReminders: () => request("/notifications/check-reminders", { method: "POST" }),
  markNotificationRead: (id) => request(`/notifications/${id}/read`, { method: "POST" }),
  markAllNotificationsRead: () => request("/notifications/read-all", { method: "POST" }),
};

export { getToken };
