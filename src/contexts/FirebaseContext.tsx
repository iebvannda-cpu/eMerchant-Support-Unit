import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import type { User as SupabaseUser } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

export interface WorkspaceUser {
  uid: string;
  displayName: string | null;
  email: string | null;
  photoURL: string | null;
  emailVerified: boolean;
  isAnonymous: boolean;
}

export interface EmailSignUpResult {
  needsEmailConfirmation: boolean;
}

interface FirebaseContextValue {
  user: WorkspaceUser | null;
  authReady: boolean;
  authBusy: boolean;
  signIn: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (
    email: string,
    password: string,
    fullName?: string,
  ) => Promise<EmailSignUpResult>;
  signOut: () => Promise<void>;
}

const FirebaseContext = createContext<FirebaseContextValue | undefined>(
  undefined,
);

const STORAGE_KEY = 'emerchant_local_operator_v1';

function mapSupabaseUser(sbUser: SupabaseUser): WorkspaceUser {
  const meta = (sbUser.user_metadata ?? {}) as Record<string, unknown>;
  const fullName =
    typeof meta.full_name === 'string'
      ? meta.full_name
      : typeof meta.name === 'string'
        ? meta.name
        : null;
  const avatar =
    typeof meta.avatar_url === 'string'
      ? meta.avatar_url
      : typeof meta.picture === 'string'
        ? meta.picture
        : null;
  return {
    uid: sbUser.id,
    displayName: fullName,
    email: sbUser.email ?? null,
    photoURL: avatar,
    emailVerified: Boolean(sbUser.email_confirmed_at),
    isAnonymous: Boolean(sbUser.is_anonymous),
  };
}

export function FirebaseProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<WorkspaceUser | null>(() => {
    if (isSupabaseConfigured) return null;
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<WorkspaceUser>;
        if (parsed && typeof parsed.uid === 'string') {
          return {
            uid: parsed.uid,
            displayName: typeof parsed.displayName === 'string' ? parsed.displayName : null,
            email: typeof parsed.email === 'string' ? parsed.email : null,
            photoURL: typeof parsed.photoURL === 'string' ? parsed.photoURL : null,
            emailVerified: Boolean(parsed.emailVerified),
            isAnonymous: Boolean(parsed.isAnonymous),
          };
        }
      }
    } catch {
      // Ignore malformed storage entries
    }
    return null;
  });
  const [authReady, setAuthReady] = useState(!isSupabaseConfigured);
  const [authBusy, setAuthBusy] = useState(false);

  useEffect(() => {
    if (!supabase) return;
    let active = true;

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return;
        setUser(data.session?.user ? mapSupabaseUser(data.session.user) : null);
        setAuthReady(true);
      })
      .catch(() => {
        if (active) setAuthReady(true);
      });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      setUser(session?.user ? mapSupabaseUser(session.user) : null);
      setAuthReady(true);
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const signInWithEmail = async (email: string, password: string) => {
    if (!supabase) {
      throw new Error('Supabase is not configured in this environment.');
    }
    setAuthBusy(true);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) throw error;
      if (data.user) {
        setUser(mapSupabaseUser(data.user));
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const signUpWithEmail = async (
    email: string,
    password: string,
    fullName?: string,
  ): Promise<EmailSignUpResult> => {
    if (!supabase) {
      throw new Error('Supabase is not configured in this environment.');
    }
    setAuthBusy(true);
    try {
      const trimmedName = fullName?.trim();
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: trimmedName
          ? { data: { full_name: trimmedName } }
          : undefined,
      });
      if (error) throw error;
      if (data.session?.user) {
        setUser(mapSupabaseUser(data.session.user));
        return { needsEmailConfirmation: false };
      }
      return { needsEmailConfirmation: true };
    } finally {
      setAuthBusy(false);
    }
  };

  const signIn = async () => {
    setAuthBusy(true);
    try {
      if (supabase) {
        throw new Error('Please sign in with your email and password.');
      }

      await new Promise((r) => setTimeout(r, 250));
      const localOperator: WorkspaceUser = {
        uid: 'user_local_demo',
        displayName: 'IEB Vannda',
        email: 'ieb.vannda@gmail.com',
        photoURL: null,
        emailVerified: true,
        isAnonymous: false,
      };
      setUser(localOperator);
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(localOperator));
      } catch {
        // Ignore storage quota errors
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const signOut = async () => {
    setAuthBusy(true);
    try {
      if (supabase) {
        await supabase.auth.signOut();
        setUser(null);
        return;
      }

      await new Promise((r) => setTimeout(r, 200));
      setUser(null);
      try {
        window.localStorage.removeItem(STORAGE_KEY);
      } catch {
        // Ignore storage errors
      }
    } finally {
      setAuthBusy(false);
    }
  };

  return (
    <FirebaseContext.Provider
      value={{
        user,
        authReady,
        authBusy,
        signIn,
        signInWithEmail,
        signUpWithEmail,
        signOut,
      }}
    >
      {children}
    </FirebaseContext.Provider>
  );
}

export function useFirebaseAuth() {
  const ctx = useContext(FirebaseContext);
  if (!ctx) {
    throw new Error('useFirebaseAuth must be used inside FirebaseProvider');
  }
  return ctx;
}
