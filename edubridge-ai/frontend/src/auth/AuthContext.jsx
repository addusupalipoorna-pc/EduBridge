import { createContext, useContext, useEffect, useRef, useState } from "react";
import { api } from "../api/client";
import {
  clearPendingGithubLink,
  ensureFirestoreUserDoc,
  firebaseAuth,
  firebaseCheckRedirectResult,
  firebaseGithubPopupSignIn,
  firebaseGooglePopupSignIn,
  firebaseLinkGithubViaGooglePopup,
  firebaseLogout,
  firebaseSendResetEmail,
  firebaseSignIn,
  firebaseSignUp,
  formatFirebaseAuthError,
  getFirestoreUserProfile,
  getPendingGithubLink,
  isFirebaseConfigured,
  isGithubLinkInProgress,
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
  const inFlightSessionRef = useRef(new Map());

  async function exchangeFirebaseSession(fbUser, idToken, extra = {}) {
    const key = fbUser.uid;
    const existing = inFlightSessionRef.current.get(key);
    if (existing) return existing;

    const promise = (async () => {
      try {
        const data = await api.firebaseSession(idToken, {
          name: extra.name || fbUser.displayName,
          avatarUrl: extra.avatarUrl || fbUser.photoURL,
        });
        if (data?.user) {
          if (data?.token) localStorage.setItem("edubridge_token", data.token);
          setUser(data.user);
          return data.user;
        }
      } catch {
        // Hosted static frontend without Flask backend: fall back to Firebase + Firestore profile
      }
      const fallbackUser = await getFirestoreUserProfile(fbUser, extra);
      if (fallbackUser) {
        if (idToken) localStorage.setItem("edubridge_token", idToken);
        setUser(fallbackUser);
        return fallbackUser;
      }
      return null;
    })().finally(() => {
      inFlightSessionRef.current.delete(key);
    });

    inFlightSessionRef.current.set(key, promise);
    return promise;
  }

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
      } catch (err) {
        if (active && (err?.status === 401 || err?.status === 403)) {
          localStorage.removeItem("edubridge_token");
          setUser(null);
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    if (isFirebaseConfigured && firebaseAuth) {
      firebaseCheckRedirectResult()
        .then(async (res) => {
          if (active && res?.user && res?.idToken) {
            await exchangeFirebaseSession(res.user, res.idToken);
          }
        })
        .catch(() => {});

      const unsub = onAuthStateChanged(firebaseAuth, async (fbUser) => {
        if (!active) return;
        if (isGithubLinkInProgress()) return;
        if (fbUser) {
          try {
            const idToken = await fbUser.getIdToken();
            const syncedUser = await exchangeFirebaseSession(fbUser, idToken);
            if (active && syncedUser) setUser(syncedUser);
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

  async function refreshUser() {
    const token = localStorage.getItem("edubridge_token");
    if (!token) return null;
    try {
      const data = await api.me();
      if (data?.user) {
        setUser(data.user);
        return data.user;
      }
    } catch {
      // Preserve current session state if background refresh fails
    }
    return null;
  }

  useEffect(() => {
    const onRefresh = () => {
      refreshUser();
    };
    window.addEventListener("edubridge:refresh-user", onRefresh);
    return () => window.removeEventListener("edubridge:refresh-user", onRefresh);
  }, []);

  async function login(email, password) {
    const isTestAddress = String(email || "").toLowerCase().endsWith("@test.local");
    if (isFirebaseConfigured && firebaseAuth && !isTestAddress) {
      try {
        const { user: fbUser, idToken } = await firebaseSignIn(email, password);
        const synced = await exchangeFirebaseSession(fbUser, idToken, { name: fbUser.displayName });
        if (synced) return synced;
      } catch (fbErr) {
        // Fallback to local SQLite backend login for migrated/local accounts
        try {
          const legacyData = await api.login({ email, password });
          localStorage.setItem("edubridge_token", legacyData.token);
          setUser(legacyData.user);
          return legacyData.user;
        } catch (apiErr) {
          throw new Error(apiErr?.message || formatFirebaseAuthError(fbErr));
        }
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
        const { user: fbUser, idToken } = await firebaseSignUp(name, email, password);
        const synced = await exchangeFirebaseSession(fbUser, idToken, { name });
        if (synced) return synced;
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
      const res = await firebaseGooglePopupSignIn();
      if (res?.redirected || !res?.user || !res?.idToken) return null;
      return await exchangeFirebaseSession(res.user, res.idToken);
    } catch (err) {
      const wrapped = new Error(formatFirebaseAuthError(err));
      wrapped.code = err?.code;
      throw wrapped;
    }
  }

  async function githubFirebaseLogin() {
    try {
      const res = await firebaseGithubPopupSignIn();
      if (res?.redirected || !res?.user || !res?.idToken) return null;
      return await exchangeFirebaseSession(res.user, res.idToken);
    } catch (err) {
      const wrapped = new Error(formatFirebaseAuthError(err));
      wrapped.code = err?.code;
      if (err?.code === "auth/account-exists-with-different-credential") {
        const pending = getPendingGithubLink();
        wrapped.conflictEmail = pending.email || err?.customData?.email || "";
      }
      throw wrapped;
    }
  }

  async function linkPendingGithubWithGoogle() {
    try {
      const { user: fbUser, idToken } = await firebaseLinkGithubViaGooglePopup();
      return await exchangeFirebaseSession(fbUser, idToken);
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
    setUser(null);
    localStorage.removeItem("edubridge_token");
    clearPendingGithubLink();
    await firebaseLogout().catch(() => {});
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
        linkPendingGithubWithGoogle,
        googleTokenLogin,
        resetPassword,
        logout,
        updateUser,
        refreshUser,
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
      linkPendingGithubWithGoogle: async () => null,
      googleTokenLogin: async () => null,
      resetPassword: async () => false,
      logout: () => {},
      updateUser: () => {},
      refreshUser: async () => null,
      firebaseEnabled: false,
    }
  );
}
