import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Ban,
  CheckCircle2,
  Clock,
  Edit2,
  History,
  Layers,
  MailCheck,
  MailWarning,
  RefreshCw,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  UserCheck,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import {
  SYSTEM_USERS_UPDATED_EVENT,
  useFirebaseAuth,
} from '../contexts/FirebaseContext';
import type { WorkspaceView } from '../types/merchant';
import {
  WORKSPACE_DEPARTMENTS,
  WORKSPACE_PERMISSIONS,
  WORKSPACE_ROLES,
  type ModuleConfig,
  type ModuleOverrideDecision,
  type RbacAuditLog,
  type UserAccessProfile,
  type WorkspaceDepartment,
  type WorkspacePermission,
  type WorkspaceRole,
} from '../types/accessControl';
import { ROLE_DEFAULT_PERMISSIONS } from '../utils/rbacLogic';
import { NeumorphicSwitch } from './NeumorphicSwitch';

type AdminTab = 'users' | 'modules' | 'audit';
type StatusFilter = 'ALL' | 'pending' | 'active' | 'disabled' | 'rejected';

interface UserManagementViewProps {
  onNotify: (msg: string) => void;
  onModulesChanged?: () => Promise<void> | void;
}

export function UserManagementView({
  onNotify,
  onModulesChanged,
}: UserManagementViewProps) {
  const { accessProfile, authFetch } = useFirebaseAuth();
  const [activeTab, setActiveTab] = useState<AdminTab>('users');
  const [users, setUsers] = useState<UserAccessProfile[]>([]);
  const [modules, setModules] = useState<ModuleConfig[]>([]);
  const [auditLogs, setAuditLogs] = useState<RbacAuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [roleFilter, setRoleFilter] = useState<'ALL' | WorkspaceRole>('ALL');

  // Edit RBAC modal
  const [editingUser, setEditingUser] = useState<UserAccessProfile | null>(null);
  const [editName, setEditName] = useState('');
  const [editDept, setEditDept] = useState<WorkspaceDepartment>(
    'Merchant Support 24/7',
  );
  const [editRole, setEditRole] = useState<WorkspaceRole>(
    'Merchant Support Officer',
  );
  const [editPerms, setEditPerms] = useState<WorkspacePermission[]>([]);
  const [editOverrides, setEditOverrides] = useState<
    Partial<Record<WorkspaceView, 'allow' | 'deny'>>
  >({});

  // Reject reason modal
  const [rejectingUser, setRejectingUser] = useState<UserAccessProfile | null>(
    null,
  );
  const [rejectReason, setRejectReason] = useState('');

  const isSuperAdmin = accessProfile?.role === 'Super Admin';

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await authFetch('/api/admin/overview');
      const data = (await res.json()) as {
        users?: UserAccessProfile[];
        modules?: ModuleConfig[];
        auditLogs?: RbacAuditLog[];
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || 'Unable to load admin access controls.');
      }
      setUsers(Array.isArray(data.users) ? data.users : []);
      setModules(Array.isArray(data.modules) ? data.modules : []);
      setAuditLogs(Array.isArray(data.auditLogs) ? data.auditLogs : []);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Unable to load admin overview.',
      );
    } finally {
      setLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    const handleRefresh = () => void loadOverview();
    window.addEventListener(SYSTEM_USERS_UPDATED_EVENT, handleRefresh);
    return () =>
      window.removeEventListener(SYSTEM_USERS_UPDATED_EVENT, handleRefresh);
  }, [loadOverview]);

  const counts = useMemo(() => {
    const pending = users.filter((u) => u.approvalStatus === 'pending').length;
    const active = users.filter(
      (u) => u.approvalStatus === 'approved' && u.isActive,
    ).length;
    const disabled = users.filter(
      (u) => u.approvalStatus === 'approved' && !u.isActive,
    ).length;
    const rejected = users.filter((u) => u.approvalStatus === 'rejected').length;
    return { total: users.length, pending, active, disabled, rejected };
  }, [users]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users.filter((u) => {
      if (statusFilter === 'pending' && u.approvalStatus !== 'pending') {
        return false;
      }
      if (
        statusFilter === 'active' &&
        !(u.approvalStatus === 'approved' && u.isActive)
      ) {
        return false;
      }
      if (
        statusFilter === 'disabled' &&
        !(u.approvalStatus === 'approved' && !u.isActive)
      ) {
        return false;
      }
      if (statusFilter === 'rejected' && u.approvalStatus !== 'rejected') {
        return false;
      }
      if (roleFilter !== 'ALL' && u.role !== roleFilter) return false;
      if (q) {
        const hay = `${u.fullName} ${u.email} ${u.role} ${u.department}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [users, searchQuery, statusFilter, roleFilter]);

  const handleApprove = async (target: UserAccessProfile) => {
    setBusyId(target.id);
    try {
      const res = await authFetch(`/api/admin/users/${target.id}/approve`, {
        method: 'POST',
        body: JSON.stringify({
          role: target.role,
          department: target.department,
        }),
      });
      const data = (await res.json()) as {
        user?: UserAccessProfile;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || 'Approval failed.');
      onNotify(`Approved ${target.fullName || target.email}`);
      await loadOverview();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to approve user');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmReject = async (e: FormEvent) => {
    e.preventDefault();
    if (!rejectingUser) return;
    setBusyId(rejectingUser.id);
    try {
      const res = await authFetch(
        `/api/admin/users/${rejectingUser.id}/reject`,
        {
          method: 'POST',
          body: JSON.stringify({ reason: rejectReason.trim() }),
        },
      );
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || 'Rejection failed.');
      onNotify(`Rejected access for ${rejectingUser.fullName || rejectingUser.email}`);
      setRejectingUser(null);
      setRejectReason('');
      await loadOverview();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to reject user');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleActive = async (target: UserAccessProfile) => {
    const nextActive = !target.isActive;
    setBusyId(target.id);
    try {
      const res = await authFetch(`/api/admin/users/${target.id}/status`, {
        method: 'POST',
        body: JSON.stringify({ isActive: nextActive }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || 'Status update failed.');
      onNotify(
        nextActive
          ? `Activated ${target.fullName || target.email}`
          : `Disabled ${target.fullName || target.email} and revoked active sessions`,
      );
      await loadOverview();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to update status');
    } finally {
      setBusyId(null);
    }
  };

  const openEditModal = (u: UserAccessProfile) => {
    setEditingUser(u);
    setEditName(u.fullName);
    setEditDept(u.department);
    setEditRole(u.role);
    setEditPerms([...u.individualPermissions]);
    setEditOverrides({ ...u.moduleOverrides });
  };

  const toggleEditPerm = (perm: WorkspacePermission) => {
    setEditPerms((prev) =>
      prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm],
    );
  };

  const setModuleOverride = (
    moduleKey: WorkspaceView,
    decision: ModuleOverrideDecision,
  ) => {
    setEditOverrides((prev) => {
      const next = { ...prev };
      if (decision === 'inherit') {
        delete next[moduleKey];
      } else {
        next[moduleKey] = decision;
      }
      return next;
    });
  };

  const handleSaveUserRbac = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setBusyId(editingUser.id);
    try {
      const res = await authFetch(`/api/admin/users/${editingUser.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          fullName: editName.trim(),
          department: editDept,
          role: editRole,
          individualPermissions: editPerms,
          moduleOverrides: editOverrides,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || 'Failed to update user RBAC.');
      onNotify(`Saved role, permissions & module access for ${editName.trim() || editingUser.email}`);
      setEditingUser(null);
      await loadOverview();
      await onModulesChanged?.();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save RBAC');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleModuleEnabled = async (mod: ModuleConfig, enabled: boolean) => {
    setBusyId(`mod-${mod.moduleKey}`);
    try {
      const res = await authFetch(`/api/admin/modules/${mod.moduleKey}`, {
        method: 'PATCH',
        body: JSON.stringify({ enabled }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || 'Module update failed.');
      onNotify(`${mod.label} ${enabled ? 'enabled' : 'disabled'} globally`);
      await loadOverview();
      await onModulesChanged?.();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to toggle module');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleModuleRole = async (
    mod: ModuleConfig,
    role: WorkspaceRole,
  ) => {
    const hasRole = mod.allowedRoles.includes(role);
    const nextRoles = hasRole
      ? mod.allowedRoles.filter((r) => r !== role)
      : [...mod.allowedRoles, role];
    setBusyId(`mod-${mod.moduleKey}`);
    try {
      const res = await authFetch(`/api/admin/modules/${mod.moduleKey}`, {
        method: 'PATCH',
        body: JSON.stringify({ allowedRoles: nextRoles }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || 'Role matrix update failed.');
      onNotify(`Updated ${mod.label} access for ${role}`);
      await loadOverview();
      await onModulesChanged?.();
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Unable to update module role access',
      );
    } finally {
      setBusyId(null);
    }
  };

  const inheritedRolePerms = useMemo(
    () => new Set(ROLE_DEFAULT_PERMISSIONS[editRole] ?? []),
    [editRole],
  );

  return (
    <div className="space-y-4">
      {/* Top Admin Summary KPI Row */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => {
            setActiveTab('users');
            setStatusFilter('ALL');
          }}
          className="glass-card p-4 text-left hover:border-[var(--border-strong)] transition-colors"
        >
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>Total Accounts</span>
            <Users className="w-4 h-4 text-[var(--accent-cyan-ink)]" />
          </div>
          <p className="text-2xl font-extrabold text-[var(--text-primary)] tabular-nums mt-2">
            {counts.total}
          </p>
          <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
            Registered staff &amp; applicants
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab('users');
            setStatusFilter('pending');
          }}
          className="glass-card p-4 text-left hover:border-amber-500/40 transition-colors"
        >
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>Pending Approval</span>
            <Clock className="w-4 h-4 text-[var(--accent-amber-ink)]" />
          </div>
          <p className="text-2xl font-extrabold text-[var(--accent-amber-ink)] tabular-nums mt-2">
            {counts.pending}
          </p>
          <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
            Awaiting admin review
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab('users');
            setStatusFilter('active');
          }}
          className="glass-card p-4 text-left hover:border-[#9be92b]/40 transition-colors"
        >
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>Active Staff</span>
            <UserCheck className="w-4 h-4 text-[var(--accent-lime-ink)]" />
          </div>
          <p className="text-2xl font-extrabold text-[var(--accent-lime-ink)] tabular-nums mt-2">
            {counts.active}
          </p>
          <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
            Verified &amp; approved
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab('users');
            setStatusFilter('disabled');
          }}
          className="glass-card p-4 text-left hover:border-rose-500/40 transition-colors"
        >
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>Disabled / Rejected</span>
            <ShieldAlert className="w-4 h-4 text-[var(--status-red-ink)]" />
          </div>
          <p className="text-2xl font-extrabold text-[var(--status-red-ink)] tabular-nums mt-2">
            {counts.disabled + counts.rejected}
          </p>
          <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
            Sessions revoked automatically
          </p>
        </button>
      </section>

      {/* Admin Control Navigation Tabs & Refresh */}
      <section className="glass-card p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Admin access control sections"
          className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[var(--bg-control)] border border-[var(--border-default)]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'users'}
            onClick={() => setActiveTab('users')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
              activeTab === 'users'
                ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Users &amp; Approvals</span>
            {counts.pending > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-amber-500/20 text-[var(--accent-amber-ink)] text-[10px] font-bold">
                {counts.pending}
              </span>
            )}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'modules'}
            onClick={() => setActiveTab('modules')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
              activeTab === 'modules'
                ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Website Modules &amp; Roles</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'audit'}
            onClick={() => setActiveTab('audit')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
              activeTab === 'audit'
                ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>Access Audit Log</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => void loadOverview()}
          disabled={loading}
          className="glass-capsule-btn px-3.5 py-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </section>

      {loadError && (
        <div
          role="alert"
          className="glass-card border-rose-500/40 bg-rose-500/10 p-4 text-xs text-[var(--status-red-ink)]"
        >
          {loadError}
        </div>
      )}

      {/* TAB 1: USERS, APPROVALS & RBAC */}
      {activeTab === 'users' && (
        <section className="glass-card overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 border-b border-[var(--glass-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by name, email, role, or department..."
                className="glass-input-pill w-full pl-9 pr-3 py-1.5 text-xs"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter by account status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
                className="glass-input-pill px-3 py-1.5 text-xs font-medium cursor-pointer"
              >
                <option value="ALL">All Statuses</option>
                <option value="pending">Pending Approval</option>
                <option value="active">Active</option>
                <option value="disabled">Disabled</option>
                <option value="rejected">Rejected</option>
              </select>

              <select
                aria-label="Filter by role"
                value={roleFilter}
                onChange={(e) =>
                  setRoleFilter(e.target.value as 'ALL' | WorkspaceRole)
                }
                className="glass-input-pill px-3 py-1.5 text-xs font-medium cursor-pointer"
              >
                <option value="ALL">All Roles</option>
                {WORKSPACE_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[var(--bg-thead)] text-[var(--text-muted)] border-b border-[var(--border-default)]">
                  <th className="py-3 px-4 font-semibold">User &amp; Email</th>
                  <th className="py-3 px-4 font-semibold">Department &amp; Role</th>
                  <th className="py-3 px-4 font-semibold">Verification &amp; Status</th>
                  <th className="py-3 px-4 font-semibold">Custom Access</th>
                  <th className="py-3 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-default)] text-[var(--text-secondary)]">
                {filteredUsers.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="py-10 px-4 text-center text-xs text-[var(--text-muted)]"
                    >
                      {loading
                        ? 'Loading user access directory...'
                        : 'No user accounts match the current filter.'}
                    </td>
                  </tr>
                ) : (
                  filteredUsers.map((u) => {
                    const isSelf = u.id === accessProfile?.id;
                    const rowBusy = busyId === u.id;
                    const overrideCount = Object.keys(u.moduleOverrides || {}).length;
                    const lockedBySuperAdmin =
                      u.role === 'Super Admin' && !isSuperAdmin;

                    return (
                      <tr
                        key={u.id}
                        className="hover:bg-[var(--hover-row)] transition-colors"
                      >
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-full bg-sky-500/15 text-[var(--accent-cyan-ink)] border border-sky-500/30 flex items-center justify-center text-xs font-extrabold shrink-0">
                              {(u.fullName || u.email || '?')
                                .slice(0, 1)
                                .toUpperCase()}
                            </div>
                            <div className="min-w-0">
                              <div className="font-bold text-[var(--text-primary)] flex items-center gap-1.5">
                                <span className="truncate">
                                  {u.fullName || 'Unnamed Staff'}
                                </span>
                                {isSelf && (
                                  <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[#9be92b]/15 text-[var(--accent-lime-ink)] font-bold">
                                    You
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-[var(--text-muted)] font-mono truncate">
                                {u.email}
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="py-3.5 px-4">
                          <div className="font-semibold text-[var(--text-primary)]">
                            {u.role}
                          </div>
                          <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                            {u.department}
                          </div>
                        </td>

                        <td className="py-3.5 px-4">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                                u.emailVerified
                                  ? 'bg-sky-500/12 text-[var(--accent-cyan-ink)] border-sky-500/30'
                                  : 'bg-amber-500/12 text-[var(--accent-amber-ink)] border-amber-500/30'
                              }`}
                            >
                              {u.emailVerified ? (
                                <MailCheck className="w-3 h-3" />
                              ) : (
                                <MailWarning className="w-3 h-3" />
                              )}
                              <span>
                                {u.emailVerified ? 'Verified' : 'Unverified'}
                              </span>
                            </span>

                            {u.approvalStatus === 'pending' ? (
                              <span className="glass-badge bg-amber-500/12 text-[var(--accent-amber-ink)] border-amber-500/30">
                                Pending Approval
                              </span>
                            ) : u.approvalStatus === 'rejected' ? (
                              <span className="glass-badge bg-rose-500/12 text-[var(--status-red-ink)] border-rose-500/30">
                                Rejected
                              </span>
                            ) : u.isActive ? (
                              <span className="glass-badge bg-emerald-500/12 text-[var(--status-green-ink)] border-emerald-500/30">
                                Active
                              </span>
                            ) : (
                              <span className="glass-badge bg-rose-500/12 text-[var(--status-red-ink)] border-rose-500/30">
                                Disabled
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="py-3.5 px-4 text-[11px] text-[var(--text-muted)]">
                          <div>
                            +{u.individualPermissions.length} extra permission(s)
                          </div>
                          {overrideCount > 0 && (
                            <div className="text-[var(--accent-cyan-ink)]">
                              {overrideCount} module override(s)
                            </div>
                          )}
                        </td>

                        <td className="py-3.5 px-4 text-right">
                          <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                            {u.approvalStatus === 'pending' && (
                              <>
                                <button
                                  type="button"
                                  disabled={rowBusy || !u.emailVerified}
                                  onClick={() => void handleApprove(u)}
                                  title={
                                    u.emailVerified
                                      ? 'Approve and activate account'
                                      : 'User must verify email before approval'
                                  }
                                  className="glass-capsule-btn glass-capsule-btn-lime px-2.5 py-1 text-[11px] font-bold disabled:opacity-45"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>Approve</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={rowBusy || isSelf}
                                  onClick={() => {
                                    setRejectingUser(u);
                                    setRejectReason('');
                                  }}
                                  className="glass-capsule-btn px-2.5 py-1 text-[11px] font-semibold text-[var(--status-red-ink)]"
                                >
                                  <XCircle className="w-3.5 h-3.5" />
                                  <span>Reject</span>
                                </button>
                              </>
                            )}

                            {u.approvalStatus === 'approved' && !isSelf && !lockedBySuperAdmin && (
                              <button
                                type="button"
                                disabled={rowBusy}
                                onClick={() => void handleToggleActive(u)}
                                title={
                                  u.isActive
                                    ? 'Disable account & revoke active sessions'
                                    : 'Reactivate account'
                                }
                                className={`glass-capsule-btn px-2.5 py-1 text-[11px] font-semibold ${
                                  u.isActive
                                    ? 'text-[var(--status-red-ink)]'
                                    : 'text-[var(--status-green-ink)]'
                                }`}
                              >
                                {u.isActive ? (
                                  <>
                                    <Ban className="w-3.5 h-3.5" />
                                    <span>Disable</span>
                                  </>
                                ) : (
                                  <>
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    <span>Activate</span>
                                  </>
                                )}
                              </button>
                            )}

                            {u.approvalStatus === 'rejected' && !lockedBySuperAdmin && (
                              <button
                                type="button"
                                disabled={rowBusy || !u.emailVerified}
                                onClick={() => void handleApprove(u)}
                                className="glass-capsule-btn px-2.5 py-1 text-[11px] font-semibold text-[var(--accent-lime-ink)] disabled:opacity-45"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Re-Approve</span>
                              </button>
                            )}

                            <button
                              type="button"
                              disabled={rowBusy || lockedBySuperAdmin}
                              onClick={() => openEditModal(u)}
                              className="glass-capsule-btn px-2.5 py-1 text-[11px] font-semibold text-[var(--text-primary)] disabled:opacity-45"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                              <span>RBAC</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 2: WEBSITE MODULES & ROLE ACCESS MATRIX */}
      {activeTab === 'modules' && (
        <section className="space-y-3">
          <div className="glass-card p-4 flex items-start gap-3 text-xs">
            <Sliders className="w-4 h-4 text-[var(--accent-cyan-ink)] shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-[var(--text-primary)]">
                Global Website Module Switches &amp; Role Access Control
              </p>
              <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                Disable a module globally to hide and lock it for everyone, or
                toggle which roles can access each module. Individual per-user
                allow/deny overrides can be assigned inside each user&apos;s RBAC
                panel.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
            {modules.map((mod) => {
              const isAdminModule = mod.moduleKey === 'users';
              const modBusy = busyId === `mod-${mod.moduleKey}`;

              return (
                <div
                  key={mod.moduleKey}
                  className="glass-card p-4 space-y-3 flex flex-col justify-between"
                >
                  <div className="flex items-start justify-between gap-3 border-b border-[var(--border-default)] pb-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="text-xs font-extrabold text-[var(--text-primary)]">
                          {mod.label}
                        </h3>
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[var(--bg-control)] text-[var(--text-muted)]">
                          {mod.moduleKey}
                        </span>
                      </div>
                      <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                        {mod.description}
                      </p>
                    </div>

                    <NeumorphicSwitch
                      id={`module-toggle-${mod.moduleKey}`}
                      checked={mod.enabled}
                      disabled={modBusy || isAdminModule}
                      ariaLabel={`Enable ${mod.label} module`}
                      labelText={mod.enabled ? 'Enabled' : 'Disabled'}
                      labelTextClassName={`text-[11px] font-bold ${
                        mod.enabled
                          ? 'text-[var(--accent-lime-ink)]'
                          : 'text-[var(--status-red-ink)]'
                      }`}
                      onChange={(checked) =>
                        void handleToggleModuleEnabled(mod, checked)
                      }
                    />
                  </div>

                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)] mb-2">
                      Allowed Roles ({mod.allowedRoles.length}/
                      {WORKSPACE_ROLES.length})
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {WORKSPACE_ROLES.map((role) => {
                        const active = mod.allowedRoles.includes(role);
                        const locked =
                          role === 'Super Admin' && isAdminModule;
                        return (
                          <button
                            key={role}
                            type="button"
                            disabled={modBusy || locked || !mod.enabled}
                            onClick={() => void handleToggleModuleRole(mod, role)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors disabled:opacity-50 ${
                              active
                                ? 'bg-[#9be92b]/15 text-[var(--accent-lime-ink)] border-[#9be92b]/40'
                                : 'bg-[var(--bg-control)] text-[var(--text-muted)] border-[var(--border-default)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            {role}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* TAB 3: SECURITY & RBAC AUDIT LOGS */}
      {activeTab === 'audit' && (
        <section className="glass-card overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[var(--glass-border)] flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-primary)] flex items-center gap-2">
              <Shield className="w-4 h-4 text-[var(--accent-lime-ink)]" />
              <span>Security &amp; Access Control Audit Trail ({auditLogs.length})</span>
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[var(--bg-thead)] text-[var(--text-muted)] border-b border-[var(--border-default)]">
                  <th className="py-2.5 px-4 font-semibold">Timestamp</th>
                  <th className="py-2.5 px-4 font-semibold">Actor</th>
                  <th className="py-2.5 px-4 font-semibold">Action</th>
                  <th className="py-2.5 px-4 font-semibold">Target</th>
                  <th className="py-2.5 px-4 font-semibold">Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-default)] text-[var(--text-secondary)]">
                {auditLogs.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="py-8 px-4 text-center text-[var(--text-muted)]"
                    >
                      No security audit events recorded yet.
                    </td>
                  </tr>
                ) : (
                  auditLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-[var(--hover-row)]">
                      <td className="py-2.5 px-4 font-mono text-[11px] whitespace-nowrap">
                        {log.timestamp}
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="font-semibold text-[var(--text-primary)]">
                          {log.actorEmail}
                        </div>
                        <div className="text-[10px] text-[var(--text-muted)]">
                          {log.actorRole}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 font-semibold text-[var(--accent-cyan-ink)] whitespace-nowrap">
                        {log.action}
                      </td>
                      <td className="py-2.5 px-4 font-medium text-[var(--text-primary)]">
                        {log.targetLabel}
                      </td>
                      <td className="py-2.5 px-4 text-[11px] text-[var(--text-muted)]">
                        {log.detail}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* EDIT USER RBAC, PERMISSIONS & PER-USER MODULE OVERRIDES MODAL */}
      {editingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-sm"
            onClick={() => setEditingUser(null)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-modal="true"
            className="relative z-10 w-full max-w-2xl max-h-[90vh] overflow-y-auto glass-modal rounded-3xl p-5 sm:p-6 space-y-5"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[var(--glass-border)] pb-3">
              <div>
                <h3 className="text-base font-extrabold text-[var(--text-primary)] flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[var(--accent-lime-ink)]" />
                  <span>Manage Role, Permissions &amp; Module Access</span>
                </h3>
                <p className="text-xs text-[var(--text-muted)] mt-0.5 font-mono">
                  {editingUser.email}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                aria-label="Close RBAC dialog"
                className="glass-capsule-btn p-2 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => void handleSaveUserRbac(e)}
              className="space-y-4 text-xs"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="glass-input-pill w-full px-3 py-2 text-xs"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                    Department
                  </label>
                  <select
                    value={editDept}
                    onChange={(e) =>
                      setEditDept(e.target.value as WorkspaceDepartment)
                    }
                    className="glass-input-pill w-full px-3 py-2 text-xs cursor-pointer"
                  >
                    {WORKSPACE_DEPARTMENTS.map((dept) => (
                      <option key={dept} value={dept}>
                        {dept}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                    Assigned Role
                  </label>
                  <select
                    value={editRole}
                    onChange={(e) =>
                      setEditRole(e.target.value as WorkspaceRole)
                    }
                    className="glass-input-pill w-full px-3 py-2 text-xs cursor-pointer"
                  >
                    {WORKSPACE_ROLES.map((role) => (
                      <option
                        key={role}
                        value={role}
                        disabled={role === 'Super Admin' && !isSuperAdmin}
                      >
                        {role}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Individual Permissions */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="font-semibold text-[var(--text-secondary)]">
                    Individual Permissions (Layered on top of Role Defaults)
                  </label>
                  <span className="text-[10px] text-[var(--text-muted)]">
                    Role default permissions are marked
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 glass-subcard p-3 max-h-48 overflow-y-auto">
                  {WORKSPACE_PERMISSIONS.map((perm) => {
                    const inherited = inheritedRolePerms.has(perm.id);
                    const explicit = editPerms.includes(perm.id);
                    return (
                      <label
                        key={perm.id}
                        className="flex items-center justify-between gap-2 cursor-pointer px-2 py-1 rounded-lg hover:bg-[var(--hover-row)]"
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <input
                            type="checkbox"
                            checked={explicit || inherited}
                            disabled={inherited}
                            onChange={() => toggleEditPerm(perm.id)}
                            className="rounded border-[var(--border-strong)]"
                          />
                          <span className="truncate text-[var(--text-secondary)]">
                            {perm.label}
                          </span>
                        </span>
                        {inherited && (
                          <span className="text-[9px] font-bold uppercase text-[var(--accent-cyan-ink)] shrink-0">
                            Role
                          </span>
                        )}
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Per-User Module Overrides */}
              <div>
                <label className="block font-semibold text-[var(--text-secondary)] mb-1.5">
                  Individual Website Module Overrides
                </label>
                <div className="glass-subcard p-3 space-y-2 max-h-52 overflow-y-auto">
                  {modules.map((mod) => {
                    const current: ModuleOverrideDecision =
                      editOverrides[mod.moduleKey] ?? 'inherit';
                    const roleHas = mod.allowedRoles.includes(editRole);
                    return (
                      <div
                        key={mod.moduleKey}
                        className="flex flex-wrap items-center justify-between gap-2 py-1 border-b border-[var(--border-default)] last:border-b-0"
                      >
                        <div className="min-w-0">
                          <span className="font-semibold text-[var(--text-primary)]">
                            {mod.label}
                          </span>
                          <span className="ml-2 text-[10px] text-[var(--text-muted)]">
                            (Role default: {roleHas ? 'Allow' : 'Deny'})
                          </span>
                        </div>
                        <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-[var(--bg-control)] border border-[var(--border-default)]">
                          {(['inherit', 'allow', 'deny'] as const).map(
                            (opt) => (
                              <button
                                key={opt}
                                type="button"
                                onClick={() =>
                                  setModuleOverride(mod.moduleKey, opt)
                                }
                                className={`px-2 py-0.5 rounded-md text-[10px] font-bold capitalize transition-colors ${
                                  current === opt
                                    ? opt === 'allow'
                                      ? 'bg-[#9be92b]/25 text-[var(--accent-lime-ink)]'
                                      : opt === 'deny'
                                        ? 'bg-rose-500/20 text-[var(--status-red-ink)]'
                                        : 'bg-[var(--bg-surface)] text-[var(--text-primary)]'
                                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                                }`}
                              >
                                {opt}
                              </button>
                            ),
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="glass-capsule-btn px-4 py-2 text-xs font-semibold text-[var(--text-muted)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyId === editingUser.id}
                  className="glass-capsule-btn glass-capsule-btn-lime px-4 py-2 text-xs font-bold disabled:opacity-60"
                >
                  {busyId === editingUser.id ? 'Saving...' : 'Save Access Controls'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* REJECT USER REASON MODAL */}
      {rejectingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-sm"
            onClick={() => setRejectingUser(null)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-modal="true"
            className="relative z-10 w-full max-w-md glass-modal rounded-3xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-[var(--text-primary)]">
                Reject Access Request
              </h3>
              <button
                type="button"
                onClick={() => setRejectingUser(null)}
                className="glass-capsule-btn p-1.5 text-[var(--text-muted)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[var(--text-muted)]">
              Decline workspace access for{' '}
              <strong className="text-[var(--text-primary)]">
                {rejectingUser.fullName || rejectingUser.email}
              </strong>
              ? Any active sessions will be revoked immediately.
            </p>
            <form
              onSubmit={(e) => void handleConfirmReject(e)}
              className="space-y-3 text-xs"
            >
              <div>
                <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                  Rejection Reason (optional)
                </label>
                <input
                  type="text"
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="e.g. Unrecognized department email"
                  className="glass-input-pill w-full px-3 py-2 text-xs"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRejectingUser(null)}
                  className="glass-capsule-btn px-4 py-2 text-xs font-semibold text-[var(--text-muted)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyId === rejectingUser.id}
                  className="glass-capsule-btn px-4 py-2 text-xs font-bold text-[var(--status-red-ink)] border-rose-500/40"
                >
                  Confirm Rejection
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
