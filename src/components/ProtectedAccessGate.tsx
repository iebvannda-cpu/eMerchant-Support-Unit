import { useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  KeyRound,
  LogOut,
  MailCheck,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { useFirebaseAuth } from '../contexts/FirebaseContext';
import { SupabaseAuthModal } from './SupabaseAuthModal';

interface ProtectedAccessGateProps {
  onNotify: (msg: string) => void;
}

export function ProtectedAccessGate({ onNotify }: ProtectedAccessGateProps) {
  const {
    accessProfile,
    bootstrapStatus,
    accessGateReason,
    isPasswordRecovery,
    revocationNotice,
    pendingVerificationEmail,
    previewVerificationToken,
    authBusy,
    bootstrapSuperAdmin,
    signInWithEmail,
    signUpWithEmail,
    verifyEmailToken,
    resendVerificationEmail,
    requestPasswordReset,
    completePasswordReset,
    refreshAccessProfile,
    clearRevocationNotice,
    clearPasswordRecovery,
    signOut,
  } = useFirebaseAuth();

  // First-run Super Admin setup form state (only shown when local preview server has zero users)
  const [setupName, setSetupName] = useState('IEB Vannda');
  const [setupEmail, setSetupEmail] = useState('ieb.vannda@gmail.com');
  const [setupPassword, setSetupPassword] = useState('');
  const [setupConfirm, setSetupConfirm] = useState('');
  const [setupPasscode, setSetupPasscode] = useState('');
  const [setupError, setSetupError] = useState<string | null>(null);

  // Verification code input for local preview email verification
  const [verifyCode, setVerifyCode] = useState(previewVerificationToken || '');
  const [verifyStatusMsg, setVerifyStatusMsg] = useState<string | null>(null);

  const handleBootstrapSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSetupError(null);
    if (!setupName.trim() || !setupEmail.trim()) {
      setSetupError('Please enter your full name and work email.');
      return;
    }
    if (setupPassword.length < 8) {
      setSetupError('Password must be at least 8 characters.');
      return;
    }
    if (setupPassword !== setupConfirm) {
      setSetupError('Passwords do not match.');
      return;
    }
    try {
      await bootstrapSuperAdmin({
        fullName: setupName.trim(),
        email: setupEmail.trim(),
        password: setupPassword,
        passcode: setupPasscode.trim() || undefined,
      });
      onNotify('Super Admin workspace initialized and signed in');
    } catch (err) {
      setSetupError(
        err instanceof Error ? err.message : 'Unable to initialize Super Admin.',
      );
    }
  };

  const handleVerifySubmit = async (e: FormEvent) => {
    e.preventDefault();
    setVerifyStatusMsg(null);
    try {
      await verifyEmailToken(verifyCode || previewVerificationToken || '');
      setVerifyStatusMsg(
        'Email verified. Your account is now pending Administrator approval.',
      );
      onNotify('Email verified — awaiting Admin approval');
    } catch (err) {
      setVerifyStatusMsg(
        err instanceof Error ? err.message : 'Invalid verification token.',
      );
    }
  };

  const handleResend = async () => {
    const targetEmail =
      accessProfile?.email || pendingVerificationEmail || '';
    if (!targetEmail) return;
    try {
      const res = await resendVerificationEmail(targetEmail);
      if (res.previewVerificationToken) {
        setVerifyCode(res.previewVerificationToken);
      }
      setVerifyStatusMsg('A fresh verification link/code has been issued.');
      onNotify('Verification email re-sent');
    } catch (err) {
      setVerifyStatusMsg(
        err instanceof Error ? err.message : 'Unable to resend verification.',
      );
    }
  };

  return (
    <div className="min-h-screen w-full bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-4xl grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
        {/* Left Branding & Access Governance Summary (zero confidential merchant data exposed) */}
        <div className="md:col-span-6 space-y-5 text-left">
          <div className="inline-flex items-center gap-3">
            <span className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#173b67] to-[#0f2544] dark:from-[#9be92b] dark:to-[#65a30d] text-white dark:text-[#0b0c0e] shadow-md flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </span>
            <div>
              <h1 className="text-lg sm:text-xl font-extrabold tracking-tight text-[var(--text-primary)] leading-tight">
                E-Merchant Support Management
              </h1>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                Protected Operations &amp; Access Control Portal
              </p>
            </div>
          </div>

          <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
            Access to merchant profiles, underwriting records, suspicious
            monitoring, and operational reports requires an authenticated,
            email-verified, and administrator-approved account.
          </p>

          <div className="glass-card p-4 space-y-2.5 text-xs">
            <div className="flex items-start gap-2.5">
              <MailCheck className="w-4 h-4 text-[var(--accent-cyan-ink)] shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-[var(--text-primary)]">
                  Step 1 · Email Verification
                </p>
                <p className="text-[11px] text-[var(--text-muted)]">
                  New staff accounts must verify their work email address first.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-[var(--accent-lime-ink)] shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-[var(--text-primary)]">
                  Step 2 · Administrator Approval &amp; RBAC Assignment
                </p>
                <p className="text-[11px] text-[var(--text-muted)]">
                  A Super Admin or Deputy Head reviews requests and assigns
                  department, role, permissions, and module access.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <KeyRound className="w-4 h-4 text-[var(--accent-amber-ink)] shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-[var(--text-primary)]">
                  Automatic Session Revocation
                </p>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Disabled accounts are immediately revoked across active
                  sessions with full audit logging.
                </p>
              </div>
            </div>
          </div>

          {revocationNotice && (
            <div
              role="alert"
              className="glass-card border-rose-500/40 bg-rose-500/10 p-3.5 flex items-start justify-between gap-3 text-xs"
            >
              <div className="flex items-start gap-2.5">
                <ShieldAlert className="w-4 h-4 text-[var(--status-red-ink)] shrink-0 mt-0.5" />
                <span className="text-[var(--text-primary)] font-medium">
                  {revocationNotice}
                </span>
              </div>
              <button
                type="button"
                onClick={clearRevocationNotice}
                className="text-[11px] font-bold text-[var(--text-muted)] hover:text-[var(--text-primary)] shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}
        </div>

        {/* Right Interactive Access Card */}
        <div className="md:col-span-6 flex flex-col items-center justify-center">
          {isPasswordRecovery ? (
            <SupabaseAuthModal
              open
              inline
              initialMode="reset"
              busy={authBusy}
              onSignIn={signInWithEmail}
              onSignUp={signUpWithEmail}
              onCompletePasswordReset={async (newPw, token) => {
                await completePasswordReset(newPw, token);
                clearPasswordRecovery();
              }}
              onNotify={onNotify}
            />
          ) : bootstrapStatus?.requiresBootstrap ? (
            <div className="glass-modal w-full max-w-sm rounded-3xl p-6 space-y-4">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-xl bg-[#9be92b]/15 text-[var(--accent-lime-ink)] flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-5 h-5" />
                </span>
                <div>
                  <h2 className="text-sm font-extrabold text-[var(--text-primary)]">
                    Initial Super Admin Setup
                  </h2>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    One-time setup to claim the first Super Admin account.
                  </p>
                </div>
              </div>

              <form onSubmit={(e) => void handleBootstrapSubmit(e)} className="space-y-3 text-xs">
                <div>
                  <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={setupName}
                    onChange={(e) => setSetupName(e.target.value)}
                    className="glass-input-pill w-full px-3.5 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                    Admin Email
                  </label>
                  <input
                    type="email"
                    required
                    value={setupEmail}
                    onChange={(e) => setSetupEmail(e.target.value)}
                    className="glass-input-pill w-full px-3.5 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                    Password (8+ characters)
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={setupPassword}
                    onChange={(e) => setSetupPassword(e.target.value)}
                    placeholder="Choose a strong password"
                    className="glass-input-pill w-full px-3.5 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                    Confirm Password
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={setupConfirm}
                    onChange={(e) => setSetupConfirm(e.target.value)}
                    placeholder="Repeat password"
                    className="glass-input-pill w-full px-3.5 py-2 text-xs"
                  />
                </div>
                {bootstrapStatus.hasPasscodeEnv && (
                  <div>
                    <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                      Setup Passcode
                    </label>
                    <input
                      type="password"
                      required
                      value={setupPasscode}
                      onChange={(e) => setSetupPasscode(e.target.value)}
                      placeholder="Configured admin setup passcode"
                      className="glass-input-pill w-full px-3.5 py-2 text-xs"
                    />
                  </div>
                )}

                {setupError && (
                  <p className="text-xs text-[var(--status-red-ink)] bg-rose-500/10 border border-rose-500/30 rounded-xl px-3 py-2">
                    {setupError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={authBusy}
                  className="w-full glass-capsule-btn glass-capsule-btn-lime py-2.5 text-xs font-bold justify-center disabled:opacity-60"
                >
                  {authBusy ? 'Initializing...' : 'Claim Super Admin Account'}
                </button>
              </form>
            </div>
          ) : accessGateReason === 'email_unverified' ? (
            <div className="glass-modal w-full max-w-sm rounded-3xl p-6 space-y-4 text-center">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-sky-500/15 text-[var(--accent-cyan-ink)] flex items-center justify-center">
                <MailCheck className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-base font-extrabold text-[var(--text-primary)]">
                  Verify Your Email Address
                </h2>
                <p className="text-xs text-[var(--text-muted)] mt-1 leading-relaxed">
                  We sent a verification request to{' '}
                  <strong className="text-[var(--text-primary)]">
                    {accessProfile?.email || pendingVerificationEmail}
                  </strong>
                  . Confirm your email before an administrator can approve your
                  access.
                </p>
              </div>

              {previewVerificationToken && (
                <form onSubmit={(e) => void handleVerifySubmit(e)} className="space-y-2.5 text-left">
                  <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                    Preview Verification Code
                  </label>
                  <input
                    type="text"
                    value={verifyCode || previewVerificationToken}
                    onChange={(e) => setVerifyCode(e.target.value)}
                    className="glass-input-pill w-full px-3 py-2 text-xs font-mono"
                  />
                  <button
                    type="submit"
                    disabled={authBusy}
                    className="w-full glass-capsule-btn glass-capsule-btn-lime py-2 text-xs font-bold justify-center"
                  >
                    {authBusy ? 'Verifying...' : 'Confirm Email Verification'}
                  </button>
                </form>
              )}

              {verifyStatusMsg && (
                <p className="text-xs text-[var(--accent-cyan-ink)] bg-sky-500/10 border border-sky-500/25 rounded-xl px-3 py-2">
                  {verifyStatusMsg}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => void handleResend()}
                  disabled={authBusy}
                  className="glass-capsule-btn px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)]"
                >
                  Resend Verification
                </button>
                <button
                  type="button"
                  onClick={() => void refreshAccessProfile()}
                  disabled={authBusy}
                  className="glass-capsule-btn px-3.5 py-2 text-xs font-semibold text-[var(--accent-cyan-ink)]"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Check Status</span>
                </button>
                <button
                  type="button"
                  onClick={() => void signOut()}
                  className="glass-capsule-btn px-3.5 py-2 text-xs font-semibold text-[var(--text-muted)]"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Back to Login</span>
                </button>
              </div>
            </div>
          ) : accessGateReason === 'pending_approval' ? (
            <div className="glass-modal w-full max-w-sm rounded-3xl p-6 space-y-4 text-center">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-amber-500/15 text-[var(--accent-amber-ink)] flex items-center justify-center">
                <Clock className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-base font-extrabold text-[var(--text-primary)]">
                  Pending Administrator Approval
                </h2>
                <p className="text-xs text-[var(--text-muted)] mt-1 leading-relaxed">
                  Your email{' '}
                  <strong className="text-[var(--text-primary)]">
                    {accessProfile?.email}
                  </strong>{' '}
                  is verified. A Super Admin or Deputy Head must approve your
                  account and assign your role before confidential workspace
                  modules are unlocked.
                </p>
              </div>
              <div className="glass-subcard p-3 flex items-center justify-center gap-2 text-xs text-[var(--status-green-ink)]">
                <CheckCircle2 className="w-4 h-4" />
                <span>Email Verified · Queued for Admin Review</span>
              </div>
              <div className="flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => void refreshAccessProfile()}
                  disabled={authBusy}
                  className="glass-capsule-btn px-4 py-2 text-xs font-semibold text-[var(--text-primary)]"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Refresh Status</span>
                </button>
                <button
                  type="button"
                  onClick={() => void signOut()}
                  className="glass-capsule-btn px-4 py-2 text-xs font-semibold text-[var(--text-muted)]"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          ) : accessGateReason === 'rejected' || accessGateReason === 'disabled' ? (
            <div className="glass-modal w-full max-w-sm rounded-3xl p-6 space-y-4 text-center">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-rose-500/15 text-[var(--status-red-ink)] flex items-center justify-center">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-base font-extrabold text-[var(--text-primary)]">
                  {accessGateReason === 'rejected'
                    ? 'Access Request Rejected'
                    : 'Account Disabled'}
                </h2>
                <p className="text-xs text-[var(--text-muted)] mt-1 leading-relaxed">
                  {accessGateReason === 'rejected'
                    ? accessProfile?.rejectionReason ||
                      'Your workspace access request was declined by an administrator.'
                    : 'Your account has been disabled and active sessions were revoked. Contact a Super Admin to reactivate access.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void signOut()}
                className="w-full glass-capsule-btn py-2.5 text-xs font-bold justify-center text-[var(--text-primary)]"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Return to Sign In</span>
              </button>
            </div>
          ) : (
            <SupabaseAuthModal
              open
              inline
              initialMode="signin"
              busy={authBusy}
              onSignIn={signInWithEmail}
              onSignUp={signUpWithEmail}
              onVerifyEmail={verifyEmailToken}
              onRequestPasswordReset={requestPasswordReset}
              onCompletePasswordReset={completePasswordReset}
              onNotify={onNotify}
            />
          )}
        </div>
      </div>
    </div>
  );
}
