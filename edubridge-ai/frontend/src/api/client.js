const BASE = "/api";

function getToken() {
  return localStorage.getItem("edubridge_token");
}

async function request(path, options = {}) {
  const token = getToken();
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

export const api = {
  signup: (body) => request("/auth/signup", { method: "POST", body }),
  login: (body) => request("/auth/login", { method: "POST", body }),
  socialLogin: (payload) =>
    request("/auth/social", {
      method: "POST",
      body: typeof payload === "string" ? { provider: payload } : payload,
    }),
  sendOtp: (body) => request("/auth/send-otp", { method: "POST", body }),
  verifyOtp: (body) => request("/auth/verify-otp", { method: "POST", body }),
  me: () => request("/auth/me"),
  onboarding: (body) => request("/auth/onboarding", { method: "POST", body }),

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

  askTutor: (body) => request("/tutor/ask", { method: "POST", body }),
  tutorHistory: (topicId) => request(`/tutor/history?topicId=${topicId}`),
  executeCode: (code) => request("/execute", { method: "POST", body: { code } }),
};

export { getToken };
