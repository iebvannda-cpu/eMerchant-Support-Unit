/*
 * From Uiverse.io by alexruix - https://uiverse.io/alexruix/tender-badger-50
 * MIT License, Copyright (c) alexruix (Alex Ruiz)
 */

import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import type { EmailSignUpResult } from '../contexts/FirebaseContext';

export type AuthModalMode = 'signup' | 'signin';

interface SupabaseAuthModalProps {
  open: boolean;
  initialMode?: AuthModalMode;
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

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function extractErrorMessage(err: unknown): string {
  if (err instanceof Error && err.message) return err.message;
  if (
    err &&
    typeof err === 'object' &&
    'message' in err &&
    typeof (err as { message?: unknown }).message === 'string' &&
    (err as { message: string }).message.trim()
  ) {
    return (err as { message: string }).message;
  }
  return 'Unable to complete authentication.';
}

export function SupabaseAuthModal({
  open,
  initialMode = 'signup',
  busy,
  onClose,
  onSignIn,
  onSignUp,
  onNotify,
}: SupabaseAuthModalProps) {
  const [mode, setMode] = useState<AuthModalMode>(initialMode);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setMode(initialMode);
    setPassword('');
    setErrorMsg(null);
    setInfoMsg(null);
  }, [open, initialMode]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open, busy, onClose]);

  if (!open) return null;

  const isSignUp = mode === 'signup';

  const switchMode = (nextMode: AuthModalMode) => {
    setMode(nextMode);
    setPassword('');
    setErrorMsg(null);
    setInfoMsg(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim();

    if (isSignUp && !trimmedName) {
      setErrorMsg('Please enter your full name.');
      return;
    }

    if (!EMAIL_REGEX.test(trimmedEmail)) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }

    if (password.length < 6) {
      setErrorMsg('Password must be at least 6 characters.');
      return;
    }

    try {
      if (isSignUp) {
        const res = await onSignUp(trimmedEmail, password, trimmedName);
        if (res.needsEmailConfirmation) {
          setInfoMsg(
            'Account created. Check your inbox to confirm your email, then log in.',
          );
          setMode('signin');
          setPassword('');
        } else {
          onNotify(`Welcome, ${trimmedName} — account created and signed in`);
          setFullName('');
          setEmail('');
          setPassword('');
          onClose();
        }
      } else {
        await onSignIn(trimmedEmail, password);
        onNotify('Signed in to workspace');
        setPassword('');
        onClose();
      }
    } catch (err) {
      setErrorMsg(extractErrorMessage(err));
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="badger-auth-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) {
          onClose();
        }
      }}
    >
      <div className="badger-form-box">
        <button
          type="button"
          onClick={onClose}
          disabled={busy}
          aria-label="Close authentication dialog"
          className="badger-close-btn"
        >
          <X className="w-4 h-4" />
        </button>

        <form
          className="badger-form"
          onSubmit={(e) => void handleSubmit(e)}
          noValidate
        >
          <span id="badger-auth-title" className="badger-title">
            {isSignUp ? 'Sign up' : 'Log in'}
          </span>
          <span className="badger-subtitle">
            {isSignUp
              ? 'Create a free account with your email.'
              : 'Sign in with your account email.'}
          </span>

          <div className="badger-form-container">
            {isSignUp && (
              <input
                type="text"
                className="badger-input"
                placeholder="Full Name"
                aria-label="Full Name"
                autoComplete="name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
              />
            )}
            <input
              type="email"
              className="badger-input"
              placeholder="Email"
              aria-label="Email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
            <input
              type="password"
              className="badger-input"
              placeholder="Password"
              aria-label="Password"
              autoComplete={isSignUp ? 'new-password' : 'current-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={6}
              required
            />
          </div>

          {errorMsg && (
            <p className="badger-feedback badger-feedback-error" role="alert">
              {errorMsg}
            </p>
          )}

          {infoMsg && (
            <p className="badger-feedback badger-feedback-info" role="status">
              {infoMsg}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="badger-submit-btn"
          >
            {busy ? 'Please wait...' : isSignUp ? 'Sign up' : 'Log in'}
          </button>
        </form>

        <div className="badger-form-section">
          {isSignUp ? (
            <p>
              Have an account?{' '}
              <button
                type="button"
                className="badger-form-link"
                onClick={() => switchMode('signin')}
              >
                Log in
              </button>
            </p>
          ) : (
            <p>
              Don&apos;t have an account?{' '}
              <button
                type="button"
                className="badger-form-link"
                onClick={() => switchMode('signup')}
              >
                Sign up
              </button>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
