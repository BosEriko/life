"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  linkWithPopup,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  unlink,
  type User,
  type UserInfo,
} from "firebase/auth";
import { FirebaseError } from "firebase/app";
import { getFirebaseAuth } from "@/lib/firebase";
import { isGoogleSignInBlocked } from "@/models/users/profile";

export const GOOGLE_SIGN_IN_DISABLED = "auth/google-sign-in-disabled";

type AuthContextValue = {
  user: User | null;
  providers: UserInfo[];
  loading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  linkGoogle: () => Promise<void>;
  unlinkGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const googleSignInPending = useRef(false);
  const [providers, setProviders] = useState<UserInfo[]>([]);

  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(getFirebaseAuth(), async (nextUser) => {
      if (googleSignInPending.current) return;
      const provider = nextUser ? await nextUser.getIdTokenResult().then((result) => result.signInProvider, () => null) : null;
      if (nextUser && provider === "google.com" && (await isGoogleSignInBlocked(nextUser.uid))) {
        await firebaseSignOut(getFirebaseAuth());
        return;
      }
      if (!active) return;
      setUser(nextUser);
      setProviders(nextUser ? [...nextUser.providerData] : []);
      setLoading(false);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      providers,
      loading,
      signIn: async (email, password) => {
        await signInWithEmailAndPassword(getFirebaseAuth(), email, password);
      },
      register: async (email, password) => {
        await createUserWithEmailAndPassword(getFirebaseAuth(), email, password);
      },
      signInWithGoogle: async () => {
        googleSignInPending.current = true;
        try {
          const result = await signInWithPopup(getFirebaseAuth(), new GoogleAuthProvider());
          if (await isGoogleSignInBlocked(result.user.uid)) {
            await firebaseSignOut(getFirebaseAuth());
            setUser(null);
            setProviders([]);
            throw new FirebaseError(GOOGLE_SIGN_IN_DISABLED, "Google sign-in is turned off for this account.");
          }
          setUser(result.user);
          setProviders([...result.user.providerData]);
          setLoading(false);
        } finally {
          googleSignInPending.current = false;
        }
      },
      linkGoogle: async () => {
        const current = getFirebaseAuth().currentUser;
        if (!current) return;
        await linkWithPopup(current, new GoogleAuthProvider());
        await current.reload();
        setProviders([...current.providerData]);
      },
      unlinkGoogle: async () => {
        const current = getFirebaseAuth().currentUser;
        if (!current) return;
        await unlink(current, "google.com");
        await current.reload();
        setProviders([...current.providerData]);
      },
      signOut: async () => {
        await firebaseSignOut(getFirebaseAuth());
      },
    }),
    [user, providers, loading],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
