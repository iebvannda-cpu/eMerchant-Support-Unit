import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import type { User as SupabaseUser } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import {
  INITIAL_SYSTEM_USERS,
  type SystemUser,
} from '../types/userManagement';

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

interface LocalAccountRecord {
  uid: string;
  displayName: string;
  email: string;
  salt: string;
  passwordHash: string;
  createdAt: string;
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
const LOCAL_ACCOUNTS_KEY = 'emerchant_local_accounts_v1';
const SYSTEM_USERS_KEY = 'emerchant_system_users_v1';
export const SYSTEM_USERS_UPDATED_EVENT = 'emerchant-users-updated';

let inMemoryLocalAccounts: LocalAccountRecord[] = [];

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

function readLocalAccounts(): LocalAccountRecord[] {
  try {
    const raw = window.localStorage.getItem(LOCAL_ACCOUNTS_KEY);
    if (!raw) return [...inMemoryLocalAccounts];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [...inMemoryLocalAccounts];
    const valid = parsed.filter(
      (item): item is LocalAccountRecord =>
        item !== null &&
        typeof item === 'object' &&
        typeof (item as LocalAccountRecord).email === 'string' &&
        typeof (item as LocalAccountRecord).passwordHash === 'string',
    );
    inMemoryLocalAccounts = valid;
    return valid;
  } catch {
    return [...inMemoryLocalAccounts];
  }
}

function saveLocalAccounts(accounts: LocalAccountRecord[]): void {
  inMemoryLocalAccounts = accounts;
  try {
    window.localStorage.setItem(LOCAL_ACCOUNTS_KEY, JSON.stringify(accounts));
  } catch {
    // Keep in-memory fallback when storage is restricted
  }
}

function registerLocalUserInDirectory(displayName: string, email: string): void {
  try {
    const raw = window.localStorage.getItem(SYSTEM_USERS_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : null;
    const existing: SystemUser[] =
      Array.isArray(parsed) && parsed.length > 0
        ? (parsed as SystemUser[])
        : [...INITIAL_SYSTEM_USERS];
    const normalizedEmail = email.toLowerCase();
    const alreadyExists = existing.some(
      (u) =>
        u &&
        typeof u === 'object' &&
        typeof u.email === 'string' &&
        u.email.toLowerCase() === normalizedEmail,
    );
    if (alreadyExists) return;
    const username =
      normalizedEmail.split('@')[0]?.replace(/[^a-z0-9._-]/g, '') ||
      `user${Date.now()}`;
    const nextEntry: SystemUser = {
      id: `usr_${Date.now()}`,
      name: displayName,
      username,
      role: 'Support / Maker',
      email: normalizedEmail,
      status: 'Active',
      permissions: ['Merchant Creation', 'Ticket Intake'],
    };
    window.localStorage.setItem(
      SYSTEM_USERS_KEY,
      JSON.stringify([nextEntry, ...existing]),
    );
    window.dispatchEvent(new Event(SYSTEM_USERS_UPDATED_EVENT));
  } catch {
    // Ignore optional directory sync errors
  }
}

async function hashLocalPassword(password: string, salt: string): Promise<string> {
  const data = new TextEncoder().encode(`${salt}:${password}`);
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const digest = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Fallback deterministic digest if SubtleCrypto is unavailable
  let acc = 2166136261;
  for (let i = 0; i < data.length; i += 1) {
    acc ^= data[i];
    acc = Math.imul(acc, 16777619);
  }
  return `fnv_${(acc >>> 0).toString(16)}`;
}

function generateSalt(): string {
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const bytes = new Uint8Array(12);
    crypto.getRandomValues(bytes);
    return Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return `${Date.now().toString(16)}_${Math.random().toString(16).slice(2)}`;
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
    const normalizedEmail = email.trim().toLowerCase();
    setAuthBusy(true);
    try {
      if (supabase) {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: normalizedEmail,
          password,
        });
        if (error) throw error;
        if (data.user) {
          setUser(mapSupabaseUser(data.user));
        }
        return;
      }

      const accounts = readLocalAccounts();
      const matched = accounts.find(
        (acc) => acc.email.toLowerCase() === normalizedEmail,
      );
      if (!matched) {
        throw new Error('No account found for this email. Please sign up first.');
      }
      const candidateHash = await hashLocalPassword(password, matched.salt);
      if (candidateHash !== matched.passwordHash) {
        throw new Error('Incorrect email or password.');
      }

      const signedInUser: WorkspaceUser = {
        uid: matched.uid,
        displayName: matched.displayName,
        email: matched.email,
        photoURL: null,
        emailVerified: true,
        isAnonymous: false,
      };
      setUser(signedInUser);
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(signedInUser));
      } catch {
        // Ignore storage quota errors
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
    const normalizedEmail = email.trim().toLowerCase();
    const trimmedName = fullName?.trim() || normalizedEmail.split('@')[0] || 'Operator';
    setAuthBusy(true);
    try {
      if (supabase) {
        const { data, error } = await supabase.auth.signUp({
          email: normalizedEmail,
          password,
          options: trimmedName
            ? { data: { full_name: trimmedName } }
            : undefined,
        });
        if (error) throw error;
        if (
          data.user &&
          Array.isArray(data.user.identities) &&
          data.user.identities.length === 0
        ) {
          throw new Error(
            'An account with this email already exists. Please log in instead.',
          );
        }
        if (data.session?.user) {
          setUser(mapSupabaseUser(data.session.user));
          return { needsEmailConfirmation: false };
        }
        return { needsEmailConfirmation: true };
      }

      const accounts = readLocalAccounts();
      const exists = accounts.some(
        (acc) => acc.email.toLowerCase() === normalizedEmail,
      );
      if (exists) {
        throw new Error(
          'An account with this email already exists. Please log in instead.',
        );
      }

      const salt = generateSalt();
      const passwordHash = await hashLocalPassword(password, salt);
      const newRecord: LocalAccountRecord = {
        uid: `local_${Date.now()}_${Math.floor(1000 + Math.random() * 9000)}`,
        displayName: trimmedName,
        email: normalizedEmail,
        salt,
        passwordHash,
        createdAt: new Date().toISOString(),
      };
      saveLocalAccounts([newRecord, ...accounts]);
      registerLocalUserInDirectory(trimmedName, normalizedEmail);

      const createdUser: WorkspaceUser = {
        uid: newRecord.uid,
        displayName: newRecord.displayName,
        email: newRecord.email,
        photoURL: null,
        emailVerified: true,
        isAnonymous: false,
      };
      setUser(createdUser);
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(createdUser));
      } catch {
        // Ignore storage quota errors
      }
      return { needsEmailConfirmation: false };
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
