import {
  createContext,
  useContext,
  useState,
  type ReactNode,
} from 'react';

export interface WorkspaceUser {
  uid: string;
  displayName: string | null;
  email: string | null;
  photoURL: string | null;
  emailVerified: boolean;
  isAnonymous: boolean;
}

interface FirebaseContextValue {
  user: WorkspaceUser | null;
  authReady: boolean;
  authBusy: boolean;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
}

const FirebaseContext = createContext<FirebaseContextValue | undefined>(
  undefined,
);

const STORAGE_KEY = 'emerchant_local_operator_v1';

export function FirebaseProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<WorkspaceUser | null>(() => {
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
  const [authReady] = useState(true);
  const [authBusy, setAuthBusy] = useState(false);

  const signIn = async () => {
    setAuthBusy(true);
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
    setAuthBusy(false);
  };

  const signOut = async () => {
    setAuthBusy(true);
    await new Promise((r) => setTimeout(r, 200));
    setUser(null);
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    setAuthBusy(false);
  };

  return (
    <FirebaseContext.Provider
      value={{
        user,
        authReady,
        authBusy,
        signIn,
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
