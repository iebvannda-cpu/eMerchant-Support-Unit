import { useState, type FormEvent } from 'react';
import {
  Building2,
  CheckCircle2,
  KeyRound,
  Layers,
  LogOut,
  MailCheck,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useFirebaseAuth } from '../contexts/FirebaseContext';
import type { WorkspaceView } from '../types/merchant';
import { WORKSPACE_PERMISSIONS } from '../types/accessControl';
import {
  canAccessModule,
  getEffectivePermissions,
} from '../utils/rbacLogic';

interface UserProfileDashboardProps {
  open: boolean;
  onClose: () => void;
  onSelectView: (view: WorkspaceView) => void;
  onNotify: (msg: string) => void;
}

export function UserProfileDashboard({
  open,
  onClose,
  onSelectView,
  onNotify,
}: UserProfileDashboardProps) {
  const { accessProfile, modules, authBusy, changePassword, signOut } =
    useFirebaseAuth();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwSuccess, setPwSuccess] = useState<string | null>(null);

  if (!open || !accessProfile) return null;

  const effectivePerms = getEffectivePermissions(accessProfile);
  const permLabelMap = new Map<string, string>(
    WORKSPACE_PERMISSIONS.map((p) => [p.id, p.label]),
  );

  const handlePasswordChange = async (e: FormEvent) => {
    e.preventDefault();
    setPwError(null);
    setPwSuccess(null);

    if (!currentPassword) {
      setPwError('Enter your current password.');
      return;
    }
    if (newPassword.length < 8) {
      setPwError('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError('New passwords do not match.');
      return;
    }

    try {
      await changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPwSuccess('Password updated securely and session token rotated.');
      onNotify('Password changed successfully');
    } catch (err) {
      setPwError(
        err instanceof Error ? err.message : 'Unable to update password.',
      );
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="user-account-dashboard-title"
        className="relative z-10 w-full max-w-2xl max-h-[90vh] overflow-y-auto glass-modal rounded-3xl p-5 sm:p-6 space-y-5"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[var(--glass-border)] pb-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-[#9be92b]/15 text-[var(--accent-lime-ink)] border border-[#9be92b]/35 flex items-center justify-center font-extrabold text-sm shrink-0">
              {(accessProfile.fullName || accessProfile.email)
                .slice(0, 2)
                .toUpperCase()}
            </div>
            <div className="min-w-0">
              <h2
                id="user-account-dashboard-title"
                className="text-base font-extrabold text-[var(--text-primary)] truncate"
              >
                {accessProfile.fullName}
              </h2>
              <p className="text-xs font-mono text-[var(--text-muted)] truncate">
                {accessProfile.email}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close user account dashboard"
            className="glass-capsule-btn p-2 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Account Identity & Access Summary */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="glass-subcard p-3">
            <span className="text-[10px] uppercase font-bold tracking-wider text-[var(--text-muted)] flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-[var(--accent-lime-ink)]" />
              Role
            </span>
            <p className="font-bold text-[var(--text-primary)] mt-1">
              {accessProfile.role}
            </p>
          </div>
          <div className="glass-subcard p-3">
            <span className="text-[10px] uppercase font-bold tracking-wider text-[var(--text-muted)] flex items-center gap-1">
              <Building2 className="w-3.5 h-3.5 text-[var(--accent-cyan-ink)]" />
              Department
            </span>
            <p className="font-bold text-[var(--text-primary)] mt-1">
              {accessProfile.department}
            </p>
          </div>
          <div className="glass-subcard p-3">
            <span className="text-[10px] uppercase font-bold tracking-wider text-[var(--text-muted)] flex items-center gap-1">
              <MailCheck className="w-3.5 h-3.5 text-[var(--status-green-ink)]" />
              Verification
            </span>
            <p className="font-bold text-[var(--status-green-ink)] mt-1 flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Verified &amp; Approved</span>
            </p>
          </div>
        </div>

        {/* Authorized Modules */}
        <div className="space-y-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-[var(--accent-cyan-ink)]" />
            <span>Your Authorized Website Modules</span>
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {modules.map((mod) => {
              const allowed = canAccessModule(
                accessProfile,
                mod.moduleKey,
                modules,
              );
              return (
                <button
                  key={mod.moduleKey}
                  type="button"
                  disabled={!allowed}
                  onClick={() => {
                    onSelectView(mod.moduleKey);
                    onClose();
                  }}
                  className={`p-2.5 rounded-xl border text-left text-xs transition-colors ${
                    allowed
                      ? 'bg-[var(--bg-control)] border-[var(--border-default)] hover:border-[#9be92b]/50 text-[var(--text-primary)]'
                      : 'bg-[var(--bg-subtle)] border-[var(--border-default)] opacity-45 cursor-not-allowed text-[var(--text-muted)]'
                  }`}
                >
                  <div className="font-semibold truncate">{mod.label}</div>
                  <div className="text-[10px] mt-0.5 text-[var(--text-muted)]">
                    {allowed ? 'Access Granted' : 'Restricted'}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Effective Permissions */}
        <div className="space-y-1.5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
            Active Permissions ({effectivePerms.length})
          </h3>
          <div className="flex flex-wrap gap-1.5 glass-subcard p-3">
            {effectivePerms.map((p) => (
              <span
                key={p}
                className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-[var(--bg-control)] border border-[var(--border-default)] text-[var(--text-secondary)]"
              >
                {permLabelMap.get(p) ?? p}
              </span>
            ))}
          </div>
        </div>

        {/* Change Password Form */}
        <form
          onSubmit={(e) => void handlePasswordChange(e)}
          className="glass-subcard p-4 space-y-3 text-xs"
        >
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-[var(--accent-amber-ink)]" />
            <h3 className="font-bold text-[var(--text-primary)]">
              Change Account Password
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Current Password"
              autoComplete="current-password"
              className="glass-input-pill px-3 py-2 text-xs"
              required
            />
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="New Password (8+ chars)"
              autoComplete="new-password"
              minLength={8}
              className="glass-input-pill px-3 py-2 text-xs"
              required
            />
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Confirm New Password"
              autoComplete="new-password"
              minLength={8}
              className="glass-input-pill px-3 py-2 text-xs"
              required
            />
          </div>

          {pwError && (
            <p className="text-xs text-[var(--status-red-ink)]">{pwError}</p>
          )}
          {pwSuccess && (
            <p className="text-xs text-[var(--status-green-ink)]">
              {pwSuccess}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="submit"
              disabled={authBusy}
              className="glass-capsule-btn glass-capsule-btn-lime px-4 py-2 text-xs font-bold disabled:opacity-60"
            >
              {authBusy ? 'Updating...' : 'Update Password'}
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                void signOut();
              }}
              className="glass-capsule-btn px-4 py-2 text-xs font-semibold text-[var(--status-red-ink)]"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
