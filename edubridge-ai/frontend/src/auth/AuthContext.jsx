import { createContext, useContext, useEffect, useState } from "react";
import { api } from "../api/client";
import {
  ensureFirestoreUserDoc,
  firebaseAuth,
  firebaseGithubPopupSignIn,
  firebaseGooglePopupSignIn,
  firebaseLogout,
  firebaseSendResetEmail,
  firebaseSignIn,
  firebaseSignUp,
  formatFirebaseAuthError,
  isFirebaseConfigured,
  onAuthStateChanged,
} from "../firebase";

const AuthContext = createContext(null);

function isFirebaseProviderDisabledErr(err) {
  const code = err?.code || "";
  return (
    code === "auth/operation-not-allowed" ||
    code === "auth/configuration-not-found" ||
    code === "auth/admin-restricted-operation"
  );
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(
    () => Boolean(localStorage.getItem("edubridge_token")) || Boolean(isFirebaseConfigured && firebaseAuth)
  );

  useEffect(() => {
    let active = true;

    async function hydrateFromBackendToken() {
      const token = localStorage.getItem("edubridge_token");
      if (!token) {
        if (active) setLoading(false);
        return;
      }
      try {
        const data = await api.me();
        if (active && data?.user) {
          setUser(data.user);
        } else if (active) {
          localStorage.removeItem("edubridge_token");
          setUser(null);
        }
      } catch {
        if (active) {
          localStorage.removeItem("edubridge_token");
          setUser(null);
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    if (isFirebaseConfigured && firebaseAuth) {
      const unsub = onAuthStateChanged(firebaseAuth, async (fbUser) => {
        if (!active) return;
        if (fbUser) {
          try {
            const idToken = await fbUser.getIdToken();
            const data = await api.firebaseSession(idToken, { name: fbUser.displayName });
            if (data?.token) localStorage.setItem("edubridge_token", data.token);
            if (active) setUser(data.user);
            ensureFirestoreUserDoc(fbUser, { name: fbUser.displayName });
          } catch {
            await hydrateFromBackendToken();
          } finally {
            if (active) setLoading(false);
          }
        } else {
          await hydrateFromBackendToken();
        }
      });
      return () => {
        active = false;
        unsub();
      };
    }

    hydrateFromBackendToken();
    return () => {
      active = false;
    };
  }, []);

  async function login(email, password) {
    if (isFirebaseConfigured && firebaseAuth) {
      try {
        const { user: fbUser, idToken } = await firebaseSignIn(email, password);
        const data = await api.firebaseSession(idToken, { name: fbUser.displayName });
        localStorage.setItem("edubridge_token", data.token);
        setUser(data.user);
        return data.user;
      } catch (err) {
        // Legacy SQLite account migration path: allow verified legacy login without duplicate creation
        const code = err?.code || "";
        if (
          code === "auth/user-not-found" ||
          code === "auth/invalid-credential" ||
          isFirebaseProviderDisabledErr(err)
        ) {
          const legacyData = await api.login({ email, password });
          localStorage.setItem("edubridge_token", legacyData.token);
          setUser(legacyData.user);
          return legacyData.user;
        }
        throw err;
      }
    }
    const data = await api.login({ email, password });
    localStorage.setItem("edubridge_token", data.token);
    setUser(data.user);
    return data.user;
  }

  async function signup(name, email, password, role) {
    const isTestAddress = String(email || "").toLowerCase().endsWith("@test.local");
    if (isFirebaseConfigured && firebaseAuth && !isTestAddress) {
      try {
        const { idToken } = await firebaseSignUp(name, email, password);
        const data = await api.firebaseSession(idToken, { name });
        localStorage.setItem("edubridge_token", data.token);
        setUser(data.user);
        return data.user;
      } catch (err) {
        if (!isFirebaseProviderDisabledErr(err)) {
          throw err;
        }
      }
    }
    const data = await api.signup({ name, email, password, role });
    localStorage.setItem("edubridge_token", data.token);
    setUser(data.user);
    return data.user;
  }

  async function googleFirebaseLogin() {
    try {
      const { user: fbUser, idToken } = await firebaseGooglePopupSignIn();
      const data = await api.firebaseSession(idToken, {
        name: fbUser.displayName,
        avatarUrl: fbUser.photoURL,
      });
      localStorage.setItem("edubridge_token", data.token);
      setUser(data.user);
      return data.user;
    } catch (err) {
      const wrapped = new Error(formatFirebaseAuthError(err));
      wrapped.code = err?.code;
      throw wrapped;
    }
  }

  async function githubFirebaseLogin() {
    try {
      const { user: fbUser, idToken } = await firebaseGithubPopupSignIn();
      const data = await api.firebaseSession(idToken, {
        name: fbUser.displayName,
        avatarUrl: fbUser.photoURL,
      });
      localStorage.setItem("edubridge_token", data.token);
      setUser(data.user);
      return data.user;
    } catch (err) {
      const wrapped = new Error(formatFirebaseAuthError(err));
      wrapped.code = err?.code;
      throw wrapped;
    }
  }

  async function googleTokenLogin(credential, role = "student") {
    const data = await api.googleTokenLogin(credential, role);
    localStorage.setItem("edubridge_token", data.token);
    setUser(data.user);
    return data.user;
  }

  async function resetPassword(email) {
    return firebaseSendResetEmail(email);
  }

  async function logout() {
    localStorage.removeItem("edubridge_token");
    await firebaseLogout();
    setUser(null);
  }

  function updateUser(patch) {
    setUser((u) => (u ? { ...u, ...patch } : patch));
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        signup,
        googleFirebaseLogin,
        githubFirebaseLogin,
        googleTokenLogin,
        resetPassword,
        logout,
        updateUser,
        firebaseEnabled: isFirebaseConfigured,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  return (
    context || {
      user: null,
      loading: false,
      login: async () => null,
      signup: async () => null,
      googleFirebaseLogin: async () => null,
      githubFirebaseLogin: async () => null,
      googleTokenLogin: async () => null,
      resetPassword: async () => false,
      logout: () => {},
      updateUser: () => {},
      firebaseEnabled: false,
    }
  );
}
