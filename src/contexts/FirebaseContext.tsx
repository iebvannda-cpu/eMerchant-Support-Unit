import {
  createContext,
  useContext,
  useState,
  type ReactNode,
} from 'react';
import type { User } from 'firebase/auth';

interface MockUser {
  uid: string;
  displayName: string;
  email: string;
  photoURL?: string;
  emailVerified: boolean;
  isAnonymous: boolean;
}

interface FirebaseContextValue {
  user: User | null;
  authReady: boolean;
  authBusy: boolean;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
}

const FirebaseContext = createContext<FirebaseContextValue | undefined>(
  undefined,
);

export function FirebaseProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(() => {
    try {
      const saved = window.localStorage.getItem('emerchant_mock_user_v1');
      if (saved) {
        return JSON.parse(saved) as User;
      }
    } catch {}
    return null;
  });
  const [authReady] = useState(true);
  const [authBusy, setAuthBusy] = useState(false);

  const signIn = async () => {
    setAuthBusy(true);
    await new Promise((r) => setTimeout(r, 400));
    const mockUser = {
      uid: 'user_local_demo',
      displayName: 'IEB Vannda',
      email: 'ieb.vannda@gmail.com',
      photoURL: '',
      emailVerified: true,
      isAnonymous: false,
    } as unknown as User;
    setUser(mockUser);
    try {
      window.localStorage.setItem('emerchant_mock_user_v1', JSON.stringify(mockUser));
    } catch {}
    setAuthBusy(false);
  };

  const signOut = async () => {
    setAuthBusy(true);
    await new Promise((r) => setTimeout(r, 300));
    setUser(null);
    try {
      window.localStorage.removeItem('emerchant_mock_user_v1');
    } catch {}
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
