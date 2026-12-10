/*
 * From Uiverse.io by alexruix - https://uiverse.io/alexruix/tender-badger-50
 * MIT License, Copyright (c) alexruix (Alex Ruiz)
 */

import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import type {
  EmailSignUpResult,
  ForgotPasswordResult,
} from '../contexts/FirebaseContext';

export type AuthModalMode = 'signup' | 'signin' | 'forgot' | 'reset' | 'verify';

interface SupabaseAuthModalProps {
  open: boolean;
  initialMode?: AuthModalMode;
  busy: boolean;
  inline?: boolean;
  onClose?: () => void;
  onSignIn: (email: string, password: string) => Promise<void>;
  onSignUp: (
    email: string,
    password: string,
    fullName?: string,
  ) => Promise<EmailSignUpResult>;
  onVerifyEmail?: (token: string) => Promise<void>;
  onRequestPasswordReset?: (email: string) => Promise<ForgotPasswordResult>;
  onCompletePasswordReset?: (
    newPassword: string,
    resetToken?: string,
  ) => Promise<void>;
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
  inline = false,
  onClose,
  onSignIn,
  onSignUp,
  onVerifyEmail,
  onRequestPasswordReset,
  onCompletePasswordReset,
  onNotify,
}: SupabaseAuthModalProps) {
  const [mode, setMode] = useState<AuthModalMode>(initialMode);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [codeInput, setCodeInput] = useState('');
  const [previewTokenHint, setPreviewTokenHint] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setMode(initialMode);
    setPassword('');
    setConfirmPassword('');
    setErrorMsg(null);
    setInfoMsg(null);
  }, [open, initialMode]);

  useEffect(() => {
    if (!open || inline || !onClose) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open, inline, busy, onClose]);

  if (!open) return null;

  const switchMode = (nextMode: AuthModalMode) => {
    setMode(nextMode);
    setPassword('');
    setConfirmPassword('');
    setErrorMsg(null);
    setInfoMsg(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim();

    try {
      if (mode === 'signup') {
        if (!trimmedName) {
          setErrorMsg('Please enter your full name.');
          return;
        }
        if (!EMAIL_REGEX.test(trimmedEmail)) {
          setErrorMsg('Please enter a valid email address.');
          return;
        }
        if (password.length < 8) {
          setErrorMsg('Password must be at least 8 characters.');
          return;
        }

        const res = await onSignUp(trimmedEmail, password, trimmedName);
        if (res.previewVerificationToken) {
          setPreviewTokenHint(res.previewVerificationToken);
          setCodeInput(res.previewVerificationToken);
          setInfoMsg(
            'Account created. Confirm your email verification code below, then await Admin approval.',
          );
          setMode('verify');
          setPassword('');
          onNotify(`Account registered for ${trimmedName} — verification required`);
        } else if (res.needsEmailConfirmation) {
          setInfoMsg(
            'Account created. Check your inbox to verify your email, then await Admin approval.',
          );
          setMode('signin');
          setPassword('');
          onNotify('Verification email sent — Admin approval required after verifying');
        } else {
          onNotify('Account created — awaiting Admin approval');
          setFullName('');
          setEmail('');
          setPassword('');
          onClose?.();
        }
        return;
      }

      if (mode === 'signin') {
        if (!EMAIL_REGEX.test(trimmedEmail)) {
          setErrorMsg('Please enter a valid email address.');
          return;
        }
        if (password.length < 6) {
          setErrorMsg('Please enter your password.');
          return;
        }
        await onSignIn(trimmedEmail, password);
        onNotify('Signed in to workspace');
        setPassword('');
        onClose?.();
        return;
      }

      if (mode === 'forgot') {
        if (!EMAIL_REGEX.test(trimmedEmail)) {
          setErrorMsg('Please enter a valid email address.');
          return;
        }
        if (!onRequestPasswordReset) return;
        const res = await onRequestPasswordReset(trimmedEmail);
        if (res.previewResetToken) {
          setPreviewTokenHint(res.previewResetToken);
          setCodeInput(res.previewResetToken);
          setInfoMsg('Reset code issued. Enter your new password below.');
          setMode('reset');
        } else {
          setInfoMsg(res.message);
        }
        return;
      }

      if (mode === 'reset') {
        if (password.length < 8) {
          setErrorMsg('New password must be at least 8 characters.');
          return;
        }
        if (password !== confirmPassword) {
          setErrorMsg('Passwords do not match.');
          return;
        }
        if (!onCompletePasswordReset) return;
        await onCompletePasswordReset(password, codeInput.trim() || undefined);
        setInfoMsg('Password updated. You can now log in with your new password.');
        setPreviewTokenHint(null);
        setCodeInput('');
        setPassword('');
        setConfirmPassword('');
        setMode('signin');
        onNotify('Password has been reset successfully');
        return;
      }

      if (mode === 'verify') {
        if (!codeInput.trim()) {
          setErrorMsg('Please enter your email verification code.');
          return;
        }
        if (!onVerifyEmail) return;
        await onVerifyEmail(codeInput.trim());
        setInfoMsg(
          'Email verified. Your account is now awaiting Admin approval before access is granted.',
        );
        setPreviewTokenHint(null);
        setCodeInput('');
        setMode('signin');
        onNotify('Email verified — awaiting Admin approval');
      }
    } catch (err) {
      setErrorMsg(extractErrorMessage(err));
    }
  };

  const titleText =
    mode === 'signup'
      ? 'Sign up'
      : mode === 'signin'
        ? 'Log in'
        : mode === 'forgot'
          ? 'Reset password'
          : mode === 'reset'
            ? 'New password'
            : 'Verify email';

  const subtitleText =
    mode === 'signup'
      ? 'Create an account with your work email. Verification and Admin approval required.'
      : mode === 'signin'
        ? 'Sign in with your verified and approved account.'
        : mode === 'forgot'
          ? 'Enter your email to receive a password reset link.'
          : mode === 'reset'
            ? 'Choose a strong password (minimum 8 characters).'
            : 'Confirm your email address to submit for Admin approval.';

  const submitLabel = busy
    ? 'Please wait...'
    : mode === 'signup'
      ? 'Sign up'
      : mode === 'signin'
        ? 'Log in'
        : mode === 'forgot'
          ? 'Send reset link'
          : mode === 'reset'
            ? 'Update password'
            : 'Verify email';

  const formCard = (
    <div className="badger-form-box">
      {!inline && onClose && (
        <button
          type="button"
          onClick={onClose}
          disabled={busy}
          aria-label="Close authentication dialog"
          className="badger-close-btn"
        >
          <X className="w-4 h-4" />
        </button>
      )}

      <form
        className="badger-form"
        onSubmit={(e) => void handleSubmit(e)}
        noValidate
      >
        <span id="badger-auth-title" className="badger-title">
          {titleText}
        </span>
        <span className="badger-subtitle">{subtitleText}</span>

        <div className="badger-form-container">
          {mode === 'signup' && (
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

          {(mode === 'signup' || mode === 'signin' || mode === 'forgot') && (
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
          )}

          {(mode === 'verify' || (mode === 'reset' && previewTokenHint)) && (
            <input
              type="text"
              className="badger-input"
              placeholder={
                mode === 'verify' ? 'Verification Code' : 'Reset Code'
              }
              aria-label={
                mode === 'verify' ? 'Verification Code' : 'Reset Code'
              }
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value)}
              required
            />
          )}

          {(mode === 'signup' || mode === 'signin' || mode === 'reset') && (
            <input
              type="password"
              className="badger-input"
              placeholder={
                mode === 'reset' ? 'New Password (8+ chars)' : 'Password'
              }
              aria-label="Password"
              autoComplete={
                mode === 'signin' ? 'current-password' : 'new-password'
              }
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={mode === 'signin' ? 6 : 8}
              required
            />
          )}

          {mode === 'reset' && (
            <input
              type="password"
              className="badger-input"
              placeholder="Confirm New Password"
              aria-label="Confirm New Password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              minLength={8}
              required
            />
          )}
        </div>

        {mode === 'signin' && onRequestPasswordReset && (
          <div style={{ textAlign: 'right', marginTop: '-8px' }}>
            <button
              type="button"
              className="badger-form-link"
              style={{ fontSize: '0.78rem' }}
              onClick={() => switchMode('forgot')}
            >
              Forgot password?
            </button>
          </div>
        )}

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

        <button type="submit" disabled={busy} className="badger-submit-btn">
          {submitLabel}
        </button>
      </form>

      <div className="badger-form-section">
        {mode === 'signup' ? (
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
  );

  if (inline) {
    return formCard;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="badger-auth-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy && onClose) {
          onClose();
        }
      }}
    >
      {formCard}
    </div>
  );
}
