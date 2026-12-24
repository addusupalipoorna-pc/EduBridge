import { getApp, getApps, initializeApp } from "firebase/app";
import {
  GithubAuthProvider,
  GoogleAuthProvider,
  connectAuthEmulator,
  createUserWithEmailAndPassword,
  getAuth,
  getRedirectResult,
  linkWithCredential,
  onAuthStateChanged,
  onIdTokenChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updateProfile,
} from "firebase/auth";
import {
  connectFirestoreEmulator,
  doc,
  getDoc,
  getFirestore,
  serverTimestamp,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import { getToken, isSupported as isMessagingSupported, onMessage } from "firebase/messaging";

export const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || "",
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || "",
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || "",
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || "",
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "",
  appId: import.meta.env.VITE_FIREBASE_APP_ID || "",
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || "",
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey &&
    firebaseConfig.authDomain &&
    firebaseConfig.projectId &&
    firebaseConfig.appId &&
    !firebaseConfig.apiKey.includes("your_")
);

let firebaseApp = null;
let firebaseAuth = null;
let firestoreDb = null;
let googleProvider = null;
let githubProvider = null;
let emulatorsBound = false;
let pendingGithubAuth = null;
let githubLinkInProgress = false;

if (isFirebaseConfigured) {
  firebaseApp = getApps().length ? getApp() : initializeApp(firebaseConfig);
  firebaseAuth = getAuth(firebaseApp);
  firestoreDb = getFirestore(firebaseApp);
  googleProvider = new GoogleAuthProvider();
  googleProvider.setCustomParameters({ prompt: "select_account" });
  githubProvider = new GithubAuthProvider();
  // Request only read-only email/profile identity; never request repository scopes for login
  githubProvider.addScope("user:email");
  githubProvider.setCustomParameters({ allow_signup: "true" });

  if (import.meta.env.VITE_FIREBASE_USE_EMULATOR === "true" && !emulatorsBound) {
    try {
      connectAuthEmulator(firebaseAuth, "http://127.0.0.1:9099", { disableWarnings: true });
      connectFirestoreEmulator(firestoreDb, "127.0.0.1", 8080);
      emulatorsBound = true;
    } catch {
      // Already connected in hot reload
    }
  }
}

export {
  firebaseApp,
  firebaseAuth,
  firestoreDb,
  githubProvider,
  googleProvider,
  onAuthStateChanged,
  onIdTokenChanged,
};

export function formatFirebaseAuthError(err) {
  const code = err?.code || "";
  const map = {
    "auth/popup-closed-by-user": "Sign-in popup was closed before completing login. Please try again.",
    "auth/cancelled-popup-request": "Sign-in popup was canceled because another popup was opened.",
    "auth/popup-blocked": "Sign-in popup was blocked by your browser. Redirecting to sign in...",
    "auth/account-exists-with-different-credential":
      "An account already exists with this email using a different sign-in provider (Google or Email/Password). Sign in with that method first.",
    "auth/credential-already-in-use": "This credential is already linked to another EduBridge AI account.",
    "auth/operation-not-allowed": "This sign-in provider is not enabled in Firebase Authentication Console.",
    "auth/unauthorized-domain":
      "This domain is not authorized in Firebase Console -> Authentication -> Settings -> Authorized domains.",
    "auth/network-request-failed": "Network error while contacting Firebase Authentication.",
  };
  return map[code] || err?.message || "Authentication failed.";
}

export async function ensureFirestoreUserDoc(fbUser, profilePatch = {}) {
  if (!firestoreDb || !fbUser?.uid) return null;
  try {
    const ref = doc(firestoreDb, "users", fbUser.uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const safeName = String(profilePatch.name || fbUser.displayName || "EduBridge Learner").trim().slice(0, 120);
      await setDoc(ref, {
        uid: fbUser.uid,
        email: (fbUser.email || "").toLowerCase(),
        name: safeName || "EduBridge Learner",
        role: "student", // Client doc creation is strictly non-privileged 'student' per firestore.rules
        preferred_language: profilePatch.preferred_language || "en",
        skill_level: profilePatch.skill_level || "beginner",
        career_goal: profilePatch.career_goal || "Python Developer",
        daily_time_minutes: Number(profilePatch.daily_time_minutes || 30),
        avatar_url: fbUser.photoURL || null,
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
      });
    } else {
      const existing = snap.data() || {};
      const allowed = {};
      for (const k of [
        "preferred_language",
        "skill_level",
        "career_goal",
        "daily_time_minutes",
        "preferred_study_time",
        "weekly_goal_minutes",
        "avatar_url",
      ]) {
        if (profilePatch[k] !== undefined && profilePatch[k] !== null && profilePatch[k] !== "") {
          allowed[k] = profilePatch[k];
        }
      }
      if ((!existing.name || profilePatch.forceUpdateName) && profilePatch.name) {
        allowed.name = String(profilePatch.name).trim().slice(0, 120);
      }
      if (!existing.avatar_url && fbUser.photoURL) {
        allowed.avatar_url = fbUser.photoURL;
      }
      if (Object.keys(allowed).length > 0) {
        allowed.updated_at = serverTimestamp();
        await updateDoc(ref, allowed);
      }
    }
    return ref;
  } catch (err) {
    console.warn("Firestore profile sync notice:", err?.message || err);
    return null;
  }
}

export async function getFirestoreUserProfile(fbUser, extra = {}) {
  if (!fbUser?.uid) return null;
  let fsData = {};
  if (firestoreDb) {
    try {
      const ref = await ensureFirestoreUserDoc(fbUser, {
        name: extra.name || fbUser.displayName || undefined,
        avatar_url: extra.avatarUrl || fbUser.photoURL || undefined,
      });
      if (ref) {
        const snap = await getDoc(ref);
        if (snap.exists()) fsData = snap.data() || {};
      }
    } catch {
      // Fall back to Firebase Auth profile fields
    }
  }
  return {
    id: fbUser.uid,
    uid: fbUser.uid,
    email: (fbUser.email || fsData.email || "").toLowerCase(),
    name: fsData.name || extra.name || fbUser.displayName || "EduBridge Learner",
    role: fsData.role || "student",
    avatar_url: fsData.avatar_url || extra.avatarUrl || fbUser.photoURL || null,
    preferred_language: fsData.preferred_language || "en",
    skill_level: fsData.skill_level || "beginner",
    career_goal: fsData.career_goal || "Python Developer",
    daily_time_minutes: Number(fsData.daily_time_minutes || 30),
    xp: Number(fsData.xp || 0),
    streak_days: Number(fsData.streak_days || 0),
  };
}

export async function syncFirestoreNotificationPrefs(uid, prefs) {
  if (!firestoreDb || !uid) return false;
  try {
    const ref = doc(firestoreDb, "notification_preferences", uid);
    await setDoc(
      ref,
      {
        user_id: uid,
        daily_reminders: Boolean(prefs.daily_reminders ?? true),
        upcoming_revisions: Boolean(prefs.upcoming_revisions ?? true),
        quiz_reminders: Boolean(prefs.quiz_reminders ?? true),
        progress_alerts: Boolean(prefs.progress_alerts ?? true),
        preferred_hour: Number(prefs.preferred_hour ?? 19),
        updated_at: serverTimestamp(),
      },
      { merge: true }
    );
    return true;
  } catch {
    return false;
  }
}

export async function firebaseSignUp(name, email, password) {
  if (!firebaseAuth) throw new Error("Firebase Authentication is not configured.");
  const cred = await createUserWithEmailAndPassword(firebaseAuth, email.trim(), password);
  if (name?.trim()) {
    await updateProfile(cred.user, { displayName: name.trim() });
  }
  await ensureFirestoreUserDoc(cred.user, { name: name?.trim() });
  const idToken = await cred.user.getIdToken(true);
  return { user: cred.user, idToken };
}

export async function firebaseSignIn(email, password) {
  if (!firebaseAuth) throw new Error("Firebase Authentication is not configured.");
  const cred = await signInWithEmailAndPassword(firebaseAuth, email.trim(), password);
  const idToken = await cred.user.getIdToken();
  return { user: cred.user, idToken };
}

function shouldFallbackToRedirect(err) {
  const code = err?.code || "";
  return (
    code === "auth/popup-blocked" ||
    code === "auth/operation-not-supported-in-this-environment"
  );
}

export async function firebaseGooglePopupSignIn() {
  if (!firebaseAuth || !googleProvider) {
    throw new Error("Firebase Google Sign-In is not configured.");
  }
  try {
    const cred = await signInWithPopup(firebaseAuth, googleProvider);
    await ensureFirestoreUserDoc(cred.user, {
      name: cred.user.displayName || undefined,
      avatar_url: cred.user.photoURL || undefined,
    });
    const idToken = await cred.user.getIdToken();
    return { user: cred.user, idToken, redirected: false };
  } catch (err) {
    if (shouldFallbackToRedirect(err)) {
      await signInWithRedirect(firebaseAuth, googleProvider);
      return { user: null, idToken: null, redirected: true };
    }
    throw err;
  }
}

export function getPendingGithubLink() {
  return {
    hasCredential: Boolean(pendingGithubAuth?.credential),
    email: pendingGithubAuth?.email || "",
  };
}

export function clearPendingGithubLink() {
  pendingGithubAuth = null;
}

export async function firebaseGithubPopupSignIn() {
  if (!firebaseAuth || !githubProvider) {
    throw new Error("Firebase GitHub Sign-In is not configured.");
  }
  pendingGithubAuth = null;
  try {
    const cred = await signInWithPopup(firebaseAuth, githubProvider);
    await ensureFirestoreUserDoc(cred.user, {
      name: cred.user.displayName || undefined,
      avatar_url: cred.user.photoURL || undefined,
    });
    const idToken = await cred.user.getIdToken();
    return { user: cred.user, idToken, redirected: false };
  } catch (err) {
    if (shouldFallbackToRedirect(err)) {
      await signInWithRedirect(firebaseAuth, githubProvider);
      return { user: null, idToken: null, redirected: true };
    }
    if (err?.code === "auth/account-exists-with-different-credential") {
      const pendingCred = GithubAuthProvider.credentialFromError(err);
      if (pendingCred) {
        pendingGithubAuth = {
          credential: pendingCred,
          email: err?.customData?.email || "",
        };
      }
    }
    throw err;
  }
}

export function isGithubLinkInProgress() {
  return githubLinkInProgress;
}

export async function firebaseLinkGithubViaGooglePopup() {
  if (!firebaseAuth || !googleProvider) {
    throw new Error("Firebase Google Sign-In is not configured.");
  }
  if (!pendingGithubAuth?.credential) {
    throw new Error("No pending GitHub credential to link. Click Continue with GitHub first.");
  }
  githubLinkInProgress = true;
  try {
    const cred = await signInWithPopup(firebaseAuth, googleProvider);
    await linkWithCredential(cred.user, pendingGithubAuth.credential);
    pendingGithubAuth = null;
    await ensureFirestoreUserDoc(cred.user, {
      name: cred.user.displayName || undefined,
      avatar_url: cred.user.photoURL || undefined,
    });
    const idToken = await cred.user.getIdToken(true);
    return { user: cred.user, idToken };
  } finally {
    githubLinkInProgress = false;
  }
}

export async function firebaseCheckRedirectResult() {
  if (!firebaseAuth) return null;
  try {
    const cred = await getRedirectResult(firebaseAuth);
    if (!cred?.user) return null;
    await ensureFirestoreUserDoc(cred.user, {
      name: cred.user.displayName || undefined,
      avatar_url: cred.user.photoURL || undefined,
    });
    const idToken = await cred.user.getIdToken();
    return { user: cred.user, idToken };
  } catch (err) {
    if (err?.code === "auth/account-exists-with-different-credential") {
      const pendingCred = GithubAuthProvider.credentialFromError(err);
      if (pendingCred) {
        pendingGithubAuth = {
          credential: pendingCred,
          email: err?.customData?.email || "",
        };
      }
    }
    throw err;
  }
}

export async function firebaseSendResetEmail(email) {
  if (!firebaseAuth) throw new Error("Firebase Authentication is not configured.");
  await sendPasswordResetEmail(firebaseAuth, email.trim());
  return true;
}

export async function firebaseLogout() {
  if (firebaseAuth) {
    try {
      await signOut(firebaseAuth);
    } catch {
      // Ignore signOut errors on offline states
    }
  }
}

export async function getActiveFirebaseIdToken(forceRefresh = false) {
  if (!firebaseAuth?.currentUser) return null;
  try {
    return await firebaseAuth.currentUser.getIdToken(forceRefresh);
  } catch {
    return null;
  }
}

export async function requestFcmDeviceToken() {
  if (typeof window === "undefined" || !("Notification" in window) || !("serviceWorker" in navigator)) {
    return { supported: false, reason: "unsupported_browser", token: null };
  }
  if (!isFirebaseConfigured || !firebaseApp) {
    return { supported: false, reason: "firebase_not_configured", token: null };
  }
  const messagingOk = await isMessagingSupported().catch(() => false);
  if (!messagingOk) {
    return { supported: false, reason: "messaging_unsupported", token: null };
  }

  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    return { supported: true, permission, reason: "permission_denied", token: null };
  }

  const vapidKey = (import.meta.env.VITE_FIREBASE_VAPID_KEY || "").trim();
  try {
    const reg = await navigator.serviceWorker.register("/firebase-messaging-sw.js");
    if (reg.active) {
      reg.active.postMessage({ type: "FIREBASE_CONFIG", config: firebaseConfig });
    }
    if (!vapidKey) {
      return {
        supported: true,
        permission,
        reason: "vapid_key_missing",
        token: null,
        swRegistered: true,
      };
    }
    const { getMessaging } = await import("firebase/messaging");
    const msg = getMessaging(firebaseApp);
    const token = await getToken(msg, { vapidKey, serviceWorkerRegistration: reg });
    return { supported: true, permission, reason: token ? "ok" : "token_unavailable", token: token || null };
  } catch (err) {
    return { supported: true, permission, reason: err?.message || "fcm_error", token: null };
  }
}

export async function subscribeForegroundFcm(handler) {
  if (!isFirebaseConfigured || !firebaseApp) return () => {};
  const ok = await isMessagingSupported().catch(() => false);
  if (!ok) return () => {};
  try {
    const { getMessaging } = await import("firebase/messaging");
    const msg = getMessaging(firebaseApp);
    return onMessage(msg, handler);
  } catch {
    return () => {};
  }
}
