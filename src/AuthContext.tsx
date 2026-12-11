import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  browserLocalPersistence,
  GoogleAuthProvider,
  getRedirectResult,
  onAuthStateChanged,
  setPersistence,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from "firebase/auth";
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
} from "firebase/firestore";
import { auth, db, firebaseConfigured } from "./firebase";

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  signInPending: boolean;
  error: string;
  clearError: () => void;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  watchlist: string[];
  toggleWatchlist: (coinId: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const redirectResultPromise = auth ? getRedirectResult(auth) : Promise.resolve(null);

function authErrorMessage(reason: unknown) {
  const code = (reason as { code?: string }).code ?? "auth/unknown";
  const messages: Record<string, string> = {
    "auth/operation-not-allowed": "Google sign-in is disabled for this Firebase project. Enable Google under Authentication > Sign-in method.",
    "auth/unauthorized-domain": "This site is not authorized for Firebase sign-in. Add localhost under Authentication > Settings > Authorized domains.",
    "auth/invalid-api-key": "Firebase rejected the configured API key. Check the VITE_FIREBASE_API_KEY setting.",
    "auth/network-request-failed": "Firebase sign-in could not finish in this browser. Check the network and allow cookies for the Firebase and Google sign-in domains.",
    "auth/web-storage-unsupported": "Google sign-in requires browser storage. Enable cookies and site storage, then retry.",
  };
  return messages[code] ?? `Google sign-in failed (${code}). Check the Firebase Authentication setup.`;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [signInPending, setSignInPending] = useState(false);
  const [watchlist, setWatchlist] = useState<string[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!auth) {
      setLoading(false);
      return;
    }
    let active = true;
    let authStateReady = false;
    let redirectResultReady = false;
    const finishInitialization = () => {
      if (active && authStateReady && redirectResultReady) setLoading(false);
    };

    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      if (!active) return;
      setUser(nextUser);
      authStateReady = true;
      if (!nextUser) setWatchlist([]);
      finishInitialization();
    });

    void redirectResultPromise
      .then((result) => {
        if (active && result?.user) setUser(result.user);
      })
      .catch((reason) => {
        if (active) setError(authErrorMessage(reason));
      })
      .finally(() => {
        redirectResultReady = true;
        finishInitialization();
      });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!user || !db) {
      setWatchlist([]);
      return;
    }
    setWatchlist([]);
    const watchlistRef = collection(db, "users", user.uid, "watchlist");
    return onSnapshot(
      watchlistRef,
      (snapshot) => setWatchlist(snapshot.docs.map((entry) => entry.id)),
      (reason) => {
        const code = (reason as { code?: string }).code ?? "unknown";
        setError(`Could not load your watchlist (${code}). Check that Firestore exists and its owner-only rules are published.`);
      },
    );
  }, [user]);

  const signInWithGoogle = async () => {
    setError("");
    if (!auth || !firebaseConfigured) {
      const message = "Firebase is not configured yet. Create a new Firebase project, then add its web app values to .env.local.";
      setError(message);
      throw new Error(message);
    }
    setSignInPending(true);
    try {
      await setPersistence(auth, browserLocalPersistence);
      const provider = new GoogleAuthProvider();
      try {
        const result = await signInWithPopup(auth, provider);
        setUser(result.user);
      } catch (reason) {
        const code = (reason as { code?: string }).code;
        if (code === "auth/popup-blocked" || code === "auth/network-request-failed") {
          await signInWithRedirect(auth, provider);
          return;
        }
        throw reason;
      }
    } catch (reason) {
      const code = (reason as { code?: string }).code ?? "auth/unknown";
      if (code !== "auth/popup-closed-by-user") {
        setError(authErrorMessage(reason));
      }
      throw reason;
    } finally {
      setSignInPending(false);
    }
  };

  const signOutUser = async () => {
    setError("");
    if (!auth) return;
    await signOut(auth);
  };

  const toggleWatchlist = async (coinId: string) => {
    if (!user || !db) {
      const message = !user
        ? "Sign in with Google to save coins to your watchlist."
        : "Firebase is not configured yet. Add the new project values to .env.local.";
      setError(message);
      throw new Error(message);
    }
    setError("");
    const entryRef = doc(db, "users", user.uid, "watchlist", coinId);
    try {
      if (watchlist.includes(coinId)) {
        await deleteDoc(entryRef);
      } else {
        await setDoc(entryRef, { coinId, addedAt: serverTimestamp() });
      }
    } catch (reason) {
      const firestoreError = reason as { code?: string; message?: string };
      const code = firestoreError.code ?? "unknown";
      const message = code === "permission-denied"
        ? "Firestore denied this write. Publish firestore.rules and confirm you are signed in to the same Firebase project."
        : code === "failed-precondition" || code === "not-found"
          ? "The Firestore database is not ready. Create the default Firestore database in Firebase Console, then retry."
          : `Could not update your watchlist (${code}). ${firestoreError.message ?? "Check your Firestore setup and try again."}`;
      setError(message);
      throw new Error(message);
    }
  };

  const value = useMemo(() => ({
    user,
    loading,
    signInPending,
    error,
    clearError: () => setError(""),
    signInWithGoogle,
    signOutUser,
    watchlist,
    toggleWatchlist,
  }), [user, loading, signInPending, error, watchlist]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AuthProvider");
  return value;
}
