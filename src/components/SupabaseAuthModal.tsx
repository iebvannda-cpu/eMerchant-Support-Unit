/*
 * From Uiverse.io by Praashoo7 - https://uiverse.io/Praashoo7/brave-moose-56
 * MIT License, Copyright (c) Praashoo7 (Prashant)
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
  let raw = '';
  if (err instanceof Error && err.message) {
    raw = err.message;
  } else if (
    err &&
    typeof err === 'object' &&
    'message' in err &&
    typeof (err as { message?: unknown }).message === 'string' &&
    (err as { message: string }).message.trim()
  ) {
    raw = (err as { message: string }).message.trim();
  }
  if (!raw) return 'Unable to complete authentication.';

  const lower = raw.toLowerCase();
  if (lower.includes('email not confirmed')) {
    return 'Your email is not verified yet. Open the verification link in your inbox or use Resend Verification below.';
  }
  if (lower.includes('invalid login credentials')) {
    return 'Invalid email or password. Double-check your credentials or click Sign Up to register a new account.';
  }
  return raw;
}

export function SupabaseAuthModal({
  open,
  initialMode = 'signin',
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
            'Account created. Confirm your verification code below, then await Admin approval.',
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
        if (!password) {
          setErrorMsg('Please enter your password.');
          return;
        }
        await onSignIn(trimmedEmail, password);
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

  const headingText =
    mode === 'signin'
      ? 'Login'
      : mode === 'signup'
        ? 'Sign Up'
        : mode === 'forgot'
          ? 'Forgot Password'
          : mode === 'reset'
            ? 'Reset Password'
            : 'Verify Email';

  const subtitleText =
    mode === 'signup'
      ? 'Email verification & Admin approval required.'
      : mode === 'forgot'
        ? 'Enter your email to receive reset instructions.'
        : mode === 'reset'
          ? 'Choose a new password (8+ characters).'
          : mode === 'verify'
            ? 'Enter your email verification code.'
            : null;

  const primaryLabel = busy
    ? 'Please wait...'
    : mode === 'signin'
      ? 'Login'
      : mode === 'signup'
        ? 'Sign Up'
        : mode === 'forgot'
          ? 'Send Link'
          : mode === 'reset'
            ? 'Update'
            : 'Verify';

  const formCard = (
    <div className="moose-form-wrap">
      {!inline && onClose && (
        <button
          type="button"
          onClick={onClose}
          disabled={busy}
          aria-label="Close authentication dialog"
          className="moose-close-btn"
        >
          <X className="w-4 h-4" />
        </button>
      )}

      <form
        className="moose-form"
        onSubmit={(e) => void handleSubmit(e)}
        noValidate
      >
        <p id="moose-auth-heading" className="moose-heading">
          {headingText}
        </p>

        {subtitleText && <p className="moose-subtitle">{subtitleText}</p>}

        {mode === 'signup' && (
          <div className="moose-field">
            <svg
              className="moose-input-icon"
              xmlns="http://www.w3.org/2000/svg"
              width="16"
              height="16"
              fill="currentColor"
              viewBox="0 0 16 16"
              aria-hidden="true"
            >
              <path d="M8 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm2-3a2 2 0 1 1-4 0 2 2 0 0 1 4 0zm4 8c0 1-1 1-1 1H3s-1 0-1-1 1-4 6-4 6 3 6 4z" />
            </svg>
            <input
              autoComplete="name"
              placeholder="Full Name"
              aria-label="Full Name"
              className="moose-input-field"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
            />
          </div>
        )}

        {(mode === 'signin' || mode === 'signup' || mode === 'forgot') && (
          <div className="moose-field">
            <svg
              className="moose-input-icon"
              xmlns="http://www.w3.org/2000/svg"
              width="16"
              height="16"
              fill="currentColor"
              viewBox="0 0 16 16"
              aria-hidden="true"
            >
              <path d="M13.106 7.222c0-2.967-2.249-5.032-5.482-5.032-3.35 0-5.646 2.318-5.646 5.702 0 3.493 2.235 5.708 5.762 5.708.862 0 1.689-.123 2.304-.335v-.862c-.43.199-1.354.328-2.29.328-2.926 0-4.813-1.88-4.813-4.798 0-2.844 1.921-4.881 4.594-4.881 2.735 0 4.608 1.688 4.608 4.156 0 1.682-.554 2.769-1.416 2.769-.492 0-.772-.28-.772-.76V5.206H8.923v.834h-.11c-.266-.595-.881-.964-1.6-.964-1.4 0-2.378 1.162-2.378 2.823 0 1.737.957 2.906 2.379 2.906.8 0 1.415-.39 1.709-1.087h.11c.081.67.703 1.148 1.503 1.148 1.572 0 2.57-1.415 2.57-3.643zm-7.177.704c0-1.197.54-1.907 1.456-1.907.93 0 1.524.738 1.524 1.907S8.308 9.84 7.371 9.84c-.895 0-1.442-.725-1.442-1.914z" />
            </svg>
            <input
              autoComplete="email"
              placeholder="Email"
              aria-label="Email"
              className="moose-input-field"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
        )}

        {(mode === 'verify' || (mode === 'reset' && previewTokenHint)) && (
          <div className="moose-field">
            <svg
              className="moose-input-icon"
              xmlns="http://www.w3.org/2000/svg"
              width="16"
              height="16"
              fill="currentColor"
              viewBox="0 0 16 16"
              aria-hidden="true"
            >
              <path d="M0 8a4 4 0 0 1 7.465-2H14a.5.5 0 0 1 .354.146l1.5 1.5a.5.5 0 0 1 0 .708l-1.5 1.5a.5.5 0 0 1-.708 0L13 9.207l-.646.647a.5.5 0 0 1-.708 0L11 9.207l-.646.647a.5.5 0 0 1-.708 0L9 9.207l-.646.647A.5.5 0 0 1 8 10h-.535A4 4 0 0 1 0 8zm4-3a3 3 0 1 0 2.712 4.285A.5.5 0 0 1 7.163 9h.63l.853-.854a.5.5 0 0 1 .708 0l.646.647.646-.647a.5.5 0 0 1 .708 0l.646.647.646-.647a.5.5 0 0 1 .708 0l.646.647.793-.793-1-1h-6.63a.5.5 0 0 1-.451-.285A3 3 0 0 0 4 5z" />
              <path d="M4 8a1 1 0 1 1-2 0 1 1 0 0 1 2 0z" />
            </svg>
            <input
              autoComplete="off"
              placeholder={mode === 'verify' ? 'Verification Code' : 'Reset Code'}
              aria-label={mode === 'verify' ? 'Verification Code' : 'Reset Code'}
              className="moose-input-field"
              type="text"
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value)}
              required
            />
          </div>
        )}

        {(mode === 'signin' || mode === 'signup' || mode === 'reset') && (
          <div className="moose-field">
            <svg
              className="moose-input-icon"
              xmlns="http://www.w3.org/2000/svg"
              width="16"
              height="16"
              fill="currentColor"
              viewBox="0 0 16 16"
              aria-hidden="true"
            >
              <path d="M8 1a2 2 0 0 1 2 2v4H6V3a2 2 0 0 1 2-2zm3 6V3a3 3 0 0 0-6 0v4a2 2 0 0 0-2 2v5a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2z" />
            </svg>
            <input
              autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
              placeholder={mode === 'reset' ? 'New Password (8+ chars)' : 'Password'}
              aria-label="Password"
              className="moose-input-field"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
        )}

        {mode === 'reset' && (
          <div className="moose-field">
            <svg
              className="moose-input-icon"
              xmlns="http://www.w3.org/2000/svg"
              width="16"
              height="16"
              fill="currentColor"
              viewBox="0 0 16 16"
              aria-hidden="true"
            >
              <path d="M8 1a2 2 0 0 1 2 2v4H6V3a2 2 0 0 1 2-2zm3 6V3a3 3 0 0 0-6 0v4a2 2 0 0 0-2 2v5a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2z" />
            </svg>
            <input
              autoComplete="new-password"
              placeholder="Confirm Password"
              aria-label="Confirm Password"
              className="moose-input-field"
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
            />
          </div>
        )}

        {errorMsg && (
          <p className="moose-feedback moose-feedback-error" role="alert">
            {errorMsg}
          </p>
        )}

        {infoMsg && (
          <p className="moose-feedback moose-feedback-info" role="status">
            {infoMsg}
          </p>
        )}

        <div className="moose-btn">
          <button type="submit" disabled={busy} className="moose-button1">
            {primaryLabel}
          </button>
          <button
            type="button"
            disabled={busy}
            className="moose-button2"
            onClick={() => switchMode(mode === 'signin' ? 'signup' : 'signin')}
          >
            {mode === 'signin' ? 'Sign Up' : 'Login'}
          </button>
        </div>

        <button
          type="button"
          disabled={busy}
          className="moose-button3"
          onClick={() =>
            switchMode(mode === 'forgot' || mode === 'reset' ? 'signin' : 'forgot')
          }
        >
          {mode === 'forgot' || mode === 'reset'
            ? 'Back to Login'
            : 'Forgot Password'}
        </button>
      </form>
    </div>
  );

  if (inline) {
    return formCard;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="moose-auth-heading"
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
