import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { User as SupabaseUser } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type {
  BootstrapStatusResponse,
  ModuleConfig,
  UserAccessProfile,
} from '../types/accessControl';
import {
  DEFAULT_MODULE_CONFIGS,
  getAccessGateReason,
  isProfileAccessGranted,
  isWorkspaceAdminProfile,
} from '../utils/rbacLogic';

export const SYSTEM_USERS_UPDATED_EVENT = 'emerchant-users-updated';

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
  needsAdminApproval: boolean;
  previewVerificationToken?: string;
}

export interface ForgotPasswordResult {
  message: string;
  previewResetToken?: string;
}

export type AccessGateReason =
  | 'unauthenticated'
  | 'email_unverified'
  | 'pending_approval'
  | 'rejected'
  | 'disabled'
  | 'granted';

interface FirebaseContextValue {
  user: WorkspaceUser | null;
  accessProfile: UserAccessProfile | null;
  modules: ModuleConfig[];
  bootstrapStatus: BootstrapStatusResponse | null;
  accessGateReason: AccessGateReason;
  isAccessGranted: boolean;
  isAdmin: boolean;
  isPasswordRecovery: boolean;
  revocationNotice: string | null;
  pendingVerificationEmail: string | null;
  previewVerificationToken: string | null;
  authReady: boolean;
  authBusy: boolean;
  authFetch: (input: string, init?: RequestInit) => Promise<Response>;
  refreshAccessProfile: () => Promise<void>;
  bootstrapSuperAdmin: (payload: {
    fullName: string;
    email: string;
    password: string;
    passcode?: string;
  }) => Promise<void>;
  signIn: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (
    email: string,
    password: string,
    fullName?: string,
  ) => Promise<EmailSignUpResult>;
  verifyEmailToken: (token: string) => Promise<void>;
  resendVerificationEmail: (email: string) => Promise<{ previewVerificationToken?: string }>;
  requestPasswordReset: (email: string) => Promise<ForgotPasswordResult>;
  completePasswordReset: (newPassword: string, resetToken?: string) => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  clearRevocationNotice: () => void;
  clearPasswordRecovery: () => void;
  signOut: () => Promise<void>;
}

const FirebaseContext = createContext<FirebaseContextValue | undefined>(
  undefined,
);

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

function profileToWorkspaceUser(profile: UserAccessProfile): WorkspaceUser {
  return {
    uid: profile.id,
    displayName: profile.fullName || profile.email.split('@')[0] || 'Operator',
    email: profile.email,
    photoURL: null,
    emailVerified: profile.emailVerified,
    isAnonymous: false,
  };
}

async function parseJsonSafe(res: Response): Promise<Record<string, unknown>> {
  try {
    return (await res.json()) as Record<string, unknown>;
  } catch {
    return {};
  }
}

export function FirebaseProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<WorkspaceUser | null>(null);
  const [accessProfile, setAccessProfile] = useState<UserAccessProfile | null>(
    null,
  );
  const [modules, setModules] = useState<ModuleConfig[]>(DEFAULT_MODULE_CONFIGS);
  const [bootstrapStatus, setBootstrapStatus] =
    useState<BootstrapStatusResponse | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(false);
  const [revocationNotice, setRevocationNotice] = useState<string | null>(null);
  const [pendingVerificationEmail, setPendingVerificationEmail] = useState<
    string | null
  >(null);
  const [previewVerificationToken, setPreviewVerificationToken] = useState<
    string | null
  >(null);

  // Server-verified Bearer token kept strictly in JS memory (never localStorage/sessionStorage)
  const tokenRef = useRef<string | null>(null);
  const refreshInFlightRef = useRef<{
    token: string;
    promise: Promise<{ ok: boolean; profile: UserAccessProfile | null; error?: string }>;
  } | null>(null);

  const forceRevokeSession = useCallback(async (reason: string) => {
    tokenRef.current = null;
    if (supabase) {
      try {
        await supabase.auth.signOut();
      } catch {
        // Ignore remote signout errors on already-revoked token
      }
    }
    setUser(null);
    setAccessProfile(null);
    setModules(DEFAULT_MODULE_CONFIGS);
    setRevocationNotice(reason);
  }, []);

  const getActiveToken = useCallback(async (): Promise<string | null> => {
    if (supabase) {
      const { data } = await supabase.auth.getSession();
      const sbToken = data.session?.access_token ?? tokenRef.current;
      tokenRef.current = sbToken;
      return sbToken;
    }
    return tokenRef.current;
  }, []);

  const authFetch = useCallback(
    async (input: string, init: RequestInit = {}): Promise<Response> => {
      const token = await getActiveToken();
      const headers = new Headers(init.headers);
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
      if (init.body && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }

      const res = await fetch(input, { ...init, headers });
      if (res.status === 401 || res.status === 403) {
        const cloned = res.clone();
        const body = await parseJsonSafe(cloned);
        if (body.revoked === true || body.code === 'ACCOUNT_DISABLED') {
          await forceRevokeSession(
            typeof body.error === 'string'
              ? body.error
              : 'Your account has been disabled and your session was revoked.',
          );
        }
      }
      return res;
    },
    [forceRevokeSession, getActiveToken],
  );

  const fetchAccessProfileInternal = useCallback(
    async (
      explicitToken?: string,
    ): Promise<{ ok: boolean; profile: UserAccessProfile | null; error?: string }> => {
      const token = explicitToken ?? (await getActiveToken());
      if (!token) {
        setAccessProfile(null);
        setUser(null);
        return { ok: false, profile: null, error: 'Not authenticated.' };
      }

      if (refreshInFlightRef.current?.token === token) {
        return refreshInFlightRef.current.promise;
      }

      const run = (async (): Promise<{
        ok: boolean;
        profile: UserAccessProfile | null;
        error?: string;
      }> => {

        try {
          const res = await fetch('/api/access/me', {
            headers: { Authorization: `Bearer ${token}` },
          });
          const data = await parseJsonSafe(res);

          if (
            res.status === 403 &&
            (data.revoked === true || data.code === 'ACCOUNT_DISABLED')
          ) {
            const reason =
              typeof data.error === 'string'
                ? data.error
                : 'Your account has been disabled and your session was revoked.';
            await forceRevokeSession(reason);
            return { ok: false, profile: null, error: reason };
          }

          if (!res.ok || !data.profile) {
            const errMsg =
              typeof data.error === 'string'
                ? data.error
                : 'Unable to verify your workspace access profile.';
            if (res.status === 401) {
              await forceRevokeSession(errMsg);
            }
            return { ok: false, profile: null, error: errMsg };
          }

          const nextProfile = data.profile as UserAccessProfile;
          setAccessProfile(nextProfile);
          setUser(profileToWorkspaceUser(nextProfile));
          if (Array.isArray(data.modules) && data.modules.length > 0) {
            setModules(data.modules as ModuleConfig[]);
          }
          return { ok: true, profile: nextProfile };
        } catch {
          return {
            ok: false,
            profile: null,
            error: 'Unable to reach workspace authentication server.',
          };
        }
      })();

      refreshInFlightRef.current = { token, promise: run };
      try {
        return await run;
      } finally {
        if (refreshInFlightRef.current?.promise === run) {
          refreshInFlightRef.current = null;
        }
      }
    },
    [forceRevokeSession, getActiveToken],
  );

  const refreshAccessProfile = useCallback(async () => {
    await fetchAccessProfileInternal();
  }, [fetchAccessProfileInternal]);

  const fetchBootstrapStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/status');
      if (res.ok) {
        const data = (await res.json()) as BootstrapStatusResponse;
        setBootstrapStatus(data);
      }
    } catch {
      setBootstrapStatus({
        mode: isSupabaseConfigured ? 'supabase' : 'local-server',
        requiresBootstrap: false,
        hasPasscodeEnv: false,
      });
    }
  }, []);

  // Initial boot: check backend auth mode & Supabase session if configured
  useEffect(() => {
    let active = true;

    const init = async () => {
      await fetchBootstrapStatus();

      if (supabase) {
        try {
          const { data } = await supabase.auth.getSession();
          if (!active) return;
          if (data.session?.user && data.session.access_token) {
            tokenRef.current = data.session.access_token;
            setUser(mapSupabaseUser(data.session.user));
            await fetchAccessProfileInternal(data.session.access_token);
          }
        } catch {
          // Ignore init errors
        }
      }

      if (active) setAuthReady(true);
    };

    void init();

    if (!supabase) {
      return () => {
        active = false;
      };
    }

    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === 'PASSWORD_RECOVERY') {
        setIsPasswordRecovery(true);
      }
      if (session?.user && session.access_token) {
        const nextToken = session.access_token;
        tokenRef.current = nextToken;
        setUser(mapSupabaseUser(session.user));
        window.setTimeout(() => {
          if (active) {
            void fetchAccessProfileInternal(nextToken);
          }
        }, 0);
      } else if (event === 'SIGNED_OUT') {
        tokenRef.current = null;
        setUser(null);
        setAccessProfile(null);
        setModules(DEFAULT_MODULE_CONFIGS);
      }
      setAuthReady(true);
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [fetchBootstrapStatus, fetchAccessProfileInternal]);

  // Automatic session revocation watcher: poll server + window focus + Supabase Realtime
  useEffect(() => {
    if (!accessProfile || !isProfileAccessGranted(accessProfile)) return;

    const intervalId = window.setInterval(() => {
      void refreshAccessProfile();
    }, 15_000);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void refreshAccessProfile();
      }
    };
    window.addEventListener('focus', handleVisibility);
    document.addEventListener('visibilitychange', handleVisibility);

    let channel: ReturnType<NonNullable<typeof supabase>['channel']> | null = null;
    if (supabase) {
      channel = supabase
        .channel(`profile-guard-${accessProfile.id}`)
        .on(
          'postgres_changes',
          {
            event: 'UPDATE',
            schema: 'public',
            table: 'user_profiles',
            filter: `id=eq.${accessProfile.id}`,
          },
          () => {
            void refreshAccessProfile();
          },
        )
        .subscribe();
    }

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', handleVisibility);
      document.removeEventListener('visibilitychange', handleVisibility);
      if (supabase && channel) {
        void supabase.removeChannel(channel);
      }
    };
  }, [accessProfile, refreshAccessProfile]);

  const bootstrapSuperAdmin = useCallback(
    async (payload: {
      fullName: string;
      email: string;
      password: string;
      passcode?: string;
    }) => {
      setAuthBusy(true);
      try {
        const res = await fetch('/api/auth/bootstrap', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = await parseJsonSafe(res);
        if (!res.ok) {
          throw new Error(
            typeof data.error === 'string'
              ? data.error
              : 'Unable to complete Super Admin setup.',
          );
        }
        tokenRef.current = String(data.token || '');
        const nextProfile = data.profile as UserAccessProfile;
        setAccessProfile(nextProfile);
        setUser(profileToWorkspaceUser(nextProfile));
        if (Array.isArray(data.modules)) {
          setModules(data.modules as ModuleConfig[]);
        }
        setRevocationNotice(null);
        await fetchBootstrapStatus();
      } finally {
        setAuthBusy(false);
      }
    },
    [fetchBootstrapStatus],
  );

  const signUpWithEmail = useCallback(
    async (
      email: string,
      password: string,
      fullName?: string,
    ): Promise<EmailSignUpResult> => {
      const normalizedEmail = email.trim().toLowerCase();
      const trimmedName =
        fullName?.trim() || normalizedEmail.split('@')[0] || 'Operator';
      setAuthBusy(true);
      setRevocationNotice(null);
      try {
        if (supabase) {
          const { data, error } = await supabase.auth.signUp({
            email: normalizedEmail,
            password,
            options: {
              emailRedirectTo: window.location.origin,
              data: { full_name: trimmedName },
            },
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

          setPendingVerificationEmail(normalizedEmail);

          if (data.session?.access_token && data.session.user) {
            tokenRef.current = data.session.access_token;
            setUser(mapSupabaseUser(data.session.user));
            await refreshAccessProfile();
            return {
              needsEmailConfirmation: !data.session.user.email_confirmed_at,
              needsAdminApproval: true,
            };
          }

          return {
            needsEmailConfirmation: true,
            needsAdminApproval: true,
          };
        }

        const res = await fetch('/api/auth/signup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fullName: trimmedName,
            email: normalizedEmail,
            password,
          }),
        });
        const data = await parseJsonSafe(res);
        if (!res.ok) {
          throw new Error(
            typeof data.error === 'string'
              ? data.error
              : 'Unable to create account.',
          );
        }

        const previewCode =
          typeof data.previewVerificationToken === 'string'
            ? data.previewVerificationToken
            : undefined;
        setPendingVerificationEmail(normalizedEmail);
        setPreviewVerificationToken(previewCode ?? null);

        // If user is not already signed in as an admin, show pending email verification profile
        if (!tokenRef.current && data.profile) {
          setAccessProfile(data.profile as UserAccessProfile);
        }

        window.dispatchEvent(new Event(SYSTEM_USERS_UPDATED_EVENT));
        return {
          needsEmailConfirmation: true,
          needsAdminApproval: true,
          previewVerificationToken: previewCode,
        };
      } finally {
        setAuthBusy(false);
      }
    },
    [refreshAccessProfile],
  );

  const verifyEmailToken = useCallback(async (token: string) => {
    setAuthBusy(true);
    try {
      const res = await fetch('/api/auth/verify-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: token.trim() }),
      });
      const data = await parseJsonSafe(res);
      if (!res.ok) {
        throw new Error(
          typeof data.error === 'string'
            ? data.error
            : 'Invalid or expired verification code.',
        );
      }
      if (data.profile) {
        setAccessProfile(data.profile as UserAccessProfile);
      }
      setPreviewVerificationToken(null);
      window.dispatchEvent(new Event(SYSTEM_USERS_UPDATED_EVENT));
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const resendVerificationEmail = useCallback(async (email: string) => {
    const normalizedEmail = email.trim().toLowerCase();
    setAuthBusy(true);
    try {
      if (supabase) {
        const { error } = await supabase.auth.resend({
          type: 'signup',
          email: normalizedEmail,
          options: { emailRedirectTo: window.location.origin },
        });
        if (error) throw error;
        return {};
      }

      const res = await fetch('/api/auth/resend-verification', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: normalizedEmail }),
      });
      const data = await parseJsonSafe(res);
      const token =
        typeof data.previewVerificationToken === 'string'
          ? data.previewVerificationToken
          : undefined;
      if (token) setPreviewVerificationToken(token);
      return { previewVerificationToken: token };
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const signInWithEmail = useCallback(
    async (email: string, password: string) => {
      const normalizedEmail = email.trim().toLowerCase();
      setAuthBusy(true);
      setRevocationNotice(null);
      try {
        if (supabase) {
          const { data, error } = await supabase.auth.signInWithPassword({
            email: normalizedEmail,
            password,
          });
          if (error) {
            if (error.message.toLowerCase().includes('email not confirmed')) {
              setPendingVerificationEmail(normalizedEmail);
            }
            throw error;
          }
          if (!data.session?.access_token || !data.user) {
            throw new Error(
              'Sign-in did not return an active session. Please verify your email and try again.',
            );
          }

          tokenRef.current = data.session.access_token;
          setUser(mapSupabaseUser(data.user));
          const result = await fetchAccessProfileInternal(data.session.access_token);
          if (!result.ok) {
            throw new Error(
              result.error || 'Unable to verify your workspace access profile.',
            );
          }
          return;
        }

        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: normalizedEmail, password }),
        });
        const data = await parseJsonSafe(res);

        if (res.status === 403 && data.profile) {
          const gatedProfile = data.profile as UserAccessProfile;
          setAccessProfile(gatedProfile);
          setUser(null);
          if (typeof data.previewVerificationToken === 'string') {
            setPreviewVerificationToken(data.previewVerificationToken);
            setPendingVerificationEmail(gatedProfile.email);
          }
          throw new Error(
            typeof data.error === 'string'
              ? data.error
              : 'Access not yet approved.',
          );
        }

        if (!res.ok) {
          throw new Error(
            typeof data.error === 'string'
              ? data.error
              : 'Invalid email or password.',
          );
        }

        tokenRef.current = String(data.token || '');
        const nextProfile = data.profile as UserAccessProfile;
        setAccessProfile(nextProfile);
        setUser(profileToWorkspaceUser(nextProfile));
        if (Array.isArray(data.modules)) {
          setModules(data.modules as ModuleConfig[]);
        }
        setPendingVerificationEmail(null);
        setPreviewVerificationToken(null);
      } finally {
        setAuthBusy(false);
      }
    },
    [fetchAccessProfileInternal],
  );

  const requestPasswordReset = useCallback(
    async (email: string): Promise<ForgotPasswordResult> => {
      const normalizedEmail = email.trim().toLowerCase();
      setAuthBusy(true);
      try {
        if (supabase) {
          const { error } = await supabase.auth.resetPasswordForEmail(
            normalizedEmail,
            { redirectTo: window.location.origin },
          );
          if (error) throw error;
          return {
            message:
              'Password reset email sent. Follow the link in your inbox to set a new password.',
          };
        }

        const res = await fetch('/api/auth/forgot-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: normalizedEmail }),
        });
        const data = await parseJsonSafe(res);
        if (!res.ok) {
          throw new Error(
            typeof data.error === 'string'
              ? data.error
              : 'Unable to initiate password reset.',
          );
        }
        return {
          message:
            typeof data.message === 'string'
              ? data.message
              : 'Password reset instructions have been issued.',
          previewResetToken:
            typeof data.previewResetToken === 'string'
              ? data.previewResetToken
              : undefined,
        };
      } finally {
        setAuthBusy(false);
      }
    },
    [],
  );

  const completePasswordReset = useCallback(
    async (newPassword: string, resetToken?: string) => {
      setAuthBusy(true);
      try {
        if (supabase) {
          const { error } = await supabase.auth.updateUser({
            password: newPassword,
          });
          if (error) throw error;
          setIsPasswordRecovery(false);
          return;
        }

        const res = await fetch('/api/auth/reset-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: resetToken || '', newPassword }),
        });
        const data = await parseJsonSafe(res);
        if (!res.ok) {
          throw new Error(
            typeof data.error === 'string'
              ? data.error
              : 'Unable to reset password.',
          );
        }
        setIsPasswordRecovery(false);
      } finally {
        setAuthBusy(false);
      }
    },
    [],
  );

  const changePassword = useCallback(
    async (currentPassword: string, newPassword: string) => {
      setAuthBusy(true);
      try {
        if (supabase) {
          const email = accessProfile?.email || user?.email;
          if (!email) {
            throw new Error('No active user email found.');
          }
          // Re-verify current password before rotating
          const { error: verifyErr } = await supabase.auth.signInWithPassword({
            email,
            password: currentPassword,
          });
          if (verifyErr) {
            throw new Error('Current password is incorrect.');
          }
          const { error } = await supabase.auth.updateUser({
            password: newPassword,
          });
          if (error) throw error;
          return;
        }

        const res = await authFetch('/api/auth/change-password', {
          method: 'POST',
          body: JSON.stringify({ currentPassword, newPassword }),
        });
        const data = await parseJsonSafe(res);
        if (!res.ok) {
          throw new Error(
            typeof data.error === 'string'
              ? data.error
              : 'Unable to update password.',
          );
        }
        if (typeof data.token === 'string') {
          tokenRef.current = data.token;
        }
        if (data.profile) {
          setAccessProfile(data.profile as UserAccessProfile);
        }
      } finally {
        setAuthBusy(false);
      }
    },
    [accessProfile?.email, authFetch, user?.email],
  );

  const signIn = useCallback(async () => {
    throw new Error('Please sign in with your verified email and password.');
  }, []);

  const signOut = useCallback(async () => {
    setAuthBusy(true);
    try {
      if (supabase) {
        await supabase.auth.signOut();
      } else if (tokenRef.current) {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${tokenRef.current}` },
        }).catch(() => {});
      }
      tokenRef.current = null;
      setUser(null);
      setAccessProfile(null);
      setModules(DEFAULT_MODULE_CONFIGS);
      setPendingVerificationEmail(null);
      setPreviewVerificationToken(null);
      setIsPasswordRecovery(false);
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const accessGateReason = useMemo(
    () => getAccessGateReason(accessProfile),
    [accessProfile],
  );
  const isAccessGranted = useMemo(
    () => isProfileAccessGranted(accessProfile),
    [accessProfile],
  );
  const isAdmin = useMemo(
    () => isWorkspaceAdminProfile(accessProfile),
    [accessProfile],
  );

  return (
    <FirebaseContext.Provider
      value={{
        user,
        accessProfile,
        modules,
        bootstrapStatus,
        accessGateReason,
        isAccessGranted,
        isAdmin,
        isPasswordRecovery,
        revocationNotice,
        pendingVerificationEmail,
        previewVerificationToken,
        authReady,
        authBusy,
        authFetch,
        refreshAccessProfile,
        bootstrapSuperAdmin,
        signIn,
        signInWithEmail,
        signUpWithEmail,
        verifyEmailToken,
        resendVerificationEmail,
        requestPasswordReset,
        completePasswordReset,
        changePassword,
        clearRevocationNotice: () => setRevocationNotice(null),
        clearPasswordRecovery: () => setIsPasswordRecovery(false),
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
