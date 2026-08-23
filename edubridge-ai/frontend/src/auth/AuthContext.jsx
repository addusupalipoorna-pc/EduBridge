import { createContext, useContext, useEffect, useState } from "react";
import { api } from "../api/client";

const AuthContext = createContext(null);

const DEFAULT_USER = {
  id: "u_student_default",
  name: "Addusupalipoorna",
  email: "addusupalipoorna@gmail.com",
  role: "student",
  skill_level: "beginner",
  career_goal: "Python Developer",
  preferred_language: "en",
  daily_time_minutes: 30,
  streak: 5,
  xp: 1425,
};

export function AuthProvider({ children }) {
  const [user, setUser] = useState(DEFAULT_USER);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const token = localStorage.getItem("edubridge_token");
    if (!token) {
      // Auto-authenticate with backend demo session
      api
        .login({ email: "student@edubridge.ai", password: "password123" })
        .then((data) => {
          localStorage.setItem("edubridge_token", data.token);
          setUser(data.user || DEFAULT_USER);
        })
        .catch(() => {
          setUser(DEFAULT_USER);
        });
      return;
    }

    api
      .me()
      .then((data) => {
        if (data && data.user) {
          setUser(data.user);
        } else {
          setUser(DEFAULT_USER);
        }
      })
      .catch(() => {
        // Fallback login
        api
          .login({ email: "student@edubridge.ai", password: "password123" })
          .then((data) => {
            localStorage.setItem("edubridge_token", data.token);
            setUser(data.user || DEFAULT_USER);
          })
          .catch(() => {
            setUser(DEFAULT_USER);
          });
      });
  }, []);

  async function login(email, password) {
    try {
      const data = await api.login({ email, password });
      localStorage.setItem("edubridge_token", data.token);
      setUser(data.user);
      return data.user;
    } catch (err) {
      setUser(DEFAULT_USER);
      throw err;
    }
  }

  async function signup(name, email, password, role) {
    const data = await api.signup({ name, email, password, role });
    localStorage.setItem("edubridge_token", data.token);
    setUser(data.user);
    return data.user;
  }

  async function socialLogin(provider) {
    const data = await api.socialLogin(provider);
    localStorage.setItem("edubridge_token", data.token);
    setUser(data.user);
    return data.user;
  }

  async function verifyOtp(payload) {
    const data = await api.verifyOtp(payload);
    localStorage.setItem("edubridge_token", data.token);
    setUser(data.user);
    return data.user;
  }

  function logout() {
    localStorage.removeItem("edubridge_token");
    setUser(DEFAULT_USER);
  }

  function updateUser(patch) {
    setUser((u) => ({ ...u, ...patch }));
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, signup, socialLogin, verifyOtp, logout, updateUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  return (
    context || {
      user: DEFAULT_USER,
      loading: false,
      login: async () => DEFAULT_USER,
      logout: () => {},
      updateUser: () => {},
    }
  );
}
