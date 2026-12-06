import { useState, type FormEvent } from 'react';
import { Lock, Mail, User, X } from 'lucide-react';
import type { EmailSignUpResult } from '../contexts/FirebaseContext';

interface SupabaseAuthModalProps {
  open: boolean;
  busy: boolean;
  onClose: () => void;
  onSignIn: (email: string, password: string) => Promise<void>;
  onSignUp: (
    email: string,
    password: string,
    fullName?: string,
  ) => Promise<EmailSignUpResult>;
  onNotify: (msg: string) => void;
}

export function SupabaseAuthModal({
  open,
  busy,
  onClose,
  onSignIn,
  onSignUp,
  onNotify,
}: SupabaseAuthModalProps) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    if (!email.trim() || password.length < 6) {
      setErrorMsg('Enter a valid email and a password of at least 6 characters.');
      return;
    }

    try {
      if (mode === 'signin') {
        await onSignIn(email, password);
        onNotify('Signed in — syncing workspace with Supabase');
        onClose();
      } else {
        const res = await onSignUp(email, password, fullName);
        if (res.needsEmailConfirmation) {
          setInfoMsg(
            'Account created. Check your inbox to confirm your email, then sign in.',
          );
          setMode('signin');
        } else {
          onNotify('Account created and signed in');
          onClose();
        }
      }
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Unable to complete authentication.';
      setErrorMsg(msg);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="supabase-auth-title"
    >
      <div className="glass-modal w-full max-w-md rounded-3xl p-6 space-y-5 relative">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close sign in dialog"
          className="absolute top-4 right-4 glass-capsule-btn p-2 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
        >
          <X className="w-4 h-4" />
        </button>

        <div>
          <h2
            id="supabase-auth-title"
            className="text-base font-bold text-[var(--text-primary)]"
          >
            {mode === 'signin' ? 'Operator Sign In' : 'Create Operator Account'}
          </h2>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            Sign in with your Supabase workspace account to synchronize portfolio data.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-[var(--bg-subtle)] border border-[var(--border-default)]">
          <button
            type="button"
            onClick={() => {
              setMode('signin');
              setErrorMsg(null);
            }}
            className={`py-2 text-xs font-semibold rounded-xl transition-colors ${
              mode === 'signin'
                ? 'bg-[#9be92b] text-[#0b0c0e]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('signup');
              setErrorMsg(null);
            }}
            className={`py-2 text-xs font-semibold rounded-xl transition-colors ${
              mode === 'signup'
                ? 'bg-[#9be92b] text-[#0b0c0e]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            Create Account
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5">
          {mode === 'signup' && (
            <div className="space-y-1">
              <label
                htmlFor="auth-full-name"
                className="text-[11px] font-semibold text-[var(--text-secondary)]"
              >
                Full Name
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="auth-full-name"
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="IEB Vannda"
                  className="w-full pl-9 pr-3 py-2.5 text-xs rounded-xl bg-[var(--bg-control)] border border-[var(--border-strong)] text-[var(--text-primary)] focus:outline-none focus:border-[#9be92b]"
                />
              </div>
            </div>
          )}

          <div className="space-y-1">
            <label
              htmlFor="auth-email"
              className="text-[11px] font-semibold text-[var(--text-secondary)]"
            >
              Email Address
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="auth-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="operator@emerchantsupport.com"
                className="w-full pl-9 pr-3 py-2.5 text-xs rounded-xl bg-[var(--bg-control)] border border-[var(--border-strong)] text-[var(--text-primary)] focus:outline-none focus:border-[#9be92b]"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="auth-password"
              className="text-[11px] font-semibold text-[var(--text-secondary)]"
            >
              Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="auth-password"
                type="password"
                required
                minLength={6}
                autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="w-full pl-9 pr-3 py-2.5 text-xs rounded-xl bg-[var(--bg-control)] border border-[var(--border-strong)] text-[var(--text-primary)] focus:outline-none focus:border-[#9be92b]"
              />
            </div>
          </div>

          {errorMsg && (
            <p className="text-xs text-[var(--accent-pink-ink)] bg-[#e83e91]/10 border border-[#e83e91]/30 rounded-xl px-3 py-2">
              {errorMsg}
            </p>
          )}

          {infoMsg && (
            <p className="text-xs text-[var(--accent-lime-ink)] bg-[#9be92b]/10 border border-[#9be92b]/30 rounded-xl px-3 py-2">
              {infoMsg}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full glass-capsule-btn glass-capsule-btn-lime py-2.5 text-xs font-bold justify-center disabled:opacity-60"
          >
            {busy
              ? 'Please wait...'
              : mode === 'signin'
                ? 'Sign In'
                : 'Create Account'}
          </button>
        </form>
      </div>
    </div>
  );
}
