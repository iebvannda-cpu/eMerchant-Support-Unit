import { useState, useEffect } from 'react';
import { Users, UserPlus, Shield, CheckCircle2, Edit2, ToggleLeft, ToggleRight, X } from 'lucide-react';
import { INITIAL_SYSTEM_USERS, type SystemUser } from '../types/userManagement';
import {
  loadSystemUsersFromSupabase,
  upsertSystemUserInSupabase,
} from '../utils/supabaseWorkspace';
import { SYSTEM_USERS_UPDATED_EVENT } from '../contexts/FirebaseContext';
import { TypeableSelect } from './TypeableSelect';

const USER_STORAGE_KEY = 'emerchant_system_users_v1';

function readStoredSystemUsers(): SystemUser[] {
  try {
    const raw = window.localStorage.getItem(USER_STORAGE_KEY);
    if (!raw) return INITIAL_SYSTEM_USERS;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      const hasUser1 = parsed.some(
        (u: Partial<SystemUser>) => u?.username === 'user1' || u?.id === 'user1',
      );
      if (!hasUser1) {
        return [INITIAL_SYSTEM_USERS[0], ...parsed];
      }
      return parsed;
    }
  } catch {
    // Fallback to initial users
  }
  return INITIAL_SYSTEM_USERS;
}

export function UserManagementView({
  onNotify,
}: {
  onNotify: (msg: string) => void;
}) {
  const [users, setUsers] = useState<SystemUser[]>(() =>
    readStoredSystemUsers(),
  );

  const [selectedUser, setSelectedUser] = useState<SystemUser | null>(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);

  // Form state
  const [formName, setFormName] = useState('');
  const [formUsername, setFormUsername] = useState('');
  const [formRole, setFormRole] = useState('Support / Maker');
  const [formEmail, setFormEmail] = useState('');
  const [formStatus, setFormStatus] = useState<'Active' | 'Inactive'>('Active');
  const [formPermissions, setFormPermissions] = useState<string[]>([]);

  useEffect(() => {
    try {
      window.localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(users));
    } catch {}
  }, [users]);

  useEffect(() => {
    const handleDirectorySync = () => {
      setUsers(readStoredSystemUsers());
    };
    window.addEventListener(SYSTEM_USERS_UPDATED_EVENT, handleDirectorySync);
    window.addEventListener('storage', handleDirectorySync);
    return () => {
      window.removeEventListener(SYSTEM_USERS_UPDATED_EVENT, handleDirectorySync);
      window.removeEventListener('storage', handleDirectorySync);
    };
  }, []);

  useEffect(() => {
    let active = true;
    loadSystemUsersFromSupabase()
      .then((remoteUsers) => {
        if (!active || !remoteUsers || remoteUsers.length === 0) return;
        const hasUser1 = remoteUsers.some(
          (u) => u.username === 'user1' || u.id === 'user1',
        );
        setUsers(hasUser1 ? remoteUsers : [INITIAL_SYSTEM_USERS[0], ...remoteUsers]);
      })
      .catch(() => {
        // Keep local users if remote fetch is unavailable
      });
    return () => {
      active = false;
    };
  }, []);

  const handleToggleStatus = (id: string) => {
    let updatedUser: SystemUser | null = null;
    setUsers((prev) =>
      prev.map((u) => {
        if (u.id === id) {
          const nextStatus = u.status === 'Active' ? 'Inactive' : 'Active';
          updatedUser = { ...u, status: nextStatus };
          onNotify(`User "${u.name}" status changed to ${nextStatus}`);
          return updatedUser;
        }
        return u;
      }),
    );
    if (updatedUser) {
      void upsertSystemUserInSupabase(updatedUser);
    }
  };

  const handleOpenEdit = (user: SystemUser) => {
    setSelectedUser(user);
    setFormName(user.name);
    setFormUsername(user.username);
    setFormRole(user.role);
    setFormEmail(user.email);
    setFormStatus(user.status);
    setFormPermissions(user.permissions);
    setIsEditModalOpen(true);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUser) return;

    const updatedUser: SystemUser = {
      ...selectedUser,
      name: formName || selectedUser.name,
      role: formRole || selectedUser.role,
      email: formEmail || selectedUser.email,
      status: formStatus,
      permissions: formPermissions,
    };

    setUsers((prev) =>
      prev.map((u) => (u.id === selectedUser.id ? updatedUser : u)),
    );
    void upsertSystemUserInSupabase(updatedUser);
    setIsEditModalOpen(false);
    onNotify(`Updated profile for ${updatedUser.name}`);
  };

  const handleOpenAdd = () => {
    setFormName('');
    setFormUsername('');
    setFormRole('Support / Maker');
    setFormEmail('');
    setFormStatus('Active');
    setFormPermissions(['Merchant Creation', 'Ticket Intake']);
    setIsAddModalOpen(true);
  };

  const handleCreateUser = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formUsername.trim() || !formName.trim()) {
      onNotify('Name and Username are required');
      return;
    }

    const newUser: SystemUser = {
      id: `usr_${Date.now()}`,
      name: formName.trim(),
      username: formUsername.trim().toLowerCase(),
      role: formRole,
      status: formStatus,
      email: formEmail.trim() || `${formUsername.trim()}@emerchantsupport.com`,
      permissions: formPermissions,
    };

    setUsers((prev) => [newUser, ...prev]);
    void upsertSystemUserInSupabase(newUser);
    setIsAddModalOpen(false);
    onNotify(`Created new user "${newUser.name}" (${newUser.username})`);
  };

  const allPossiblePermissions = [
    'Merchant Creation',
    'Profile Amendment',
    'Ticket Intake',
    'Maker-Checker Approval',
    'Gateway Control',
    'System Audit',
    'User Management',
    'KYC Verification',
  ];

  const togglePermission = (perm: string) => {
    setFormPermissions((prev) =>
      prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm],
    );
  };

  return (
    <div className="space-y-4">
      {/* Header Banner */}
      <section className="glass-card p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-[#9be92b]/15 text-[var(--accent-lime-ink)] flex items-center justify-center shrink-0 border border-[#9be92b]/30">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-[var(--text-primary)]">
              System User Management &amp; Role Access
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Manage operators, role permissions, and active status for eMerchant workspace access.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleOpenAdd}
          className="glass-capsule-btn glass-capsule-btn-lime px-4 py-2 text-xs font-bold inline-flex items-center gap-1.5"
        >
          <UserPlus className="w-3.5 h-3.5" />
          <span>Add New User</span>
        </button>
      </section>

      {/* User Table Card */}
      <section className="glass-card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[var(--glass-border)] flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-primary)] flex items-center gap-2">
            <Shield className="w-4 h-4 text-[var(--accent-cyan-ink)]" />
            <span>Registered Operators ({users.length})</span>
          </h3>
          <span className="text-[11px] text-[var(--text-muted)]">
            Pre-populated with user1 &amp; operations staff
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[var(--bg-thead)] text-[var(--text-muted)] border-b border-[var(--border-default)]">
                <th className="py-3 px-4 font-semibold">User Name &amp; ID</th>
                <th className="py-3 px-4 font-semibold">Role</th>
                <th className="py-3 px-4 font-semibold">Email / Telegram</th>
                <th className="py-3 px-4 font-semibold">Permissions</th>
                <th className="py-3 px-4 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-default)] text-[var(--text-secondary)]">
              {users.map((u) => {
                const isUserOne = u.username === 'user1' || u.id === 'user1';
                return (
                  <tr
                    key={u.id}
                    className={`hover:bg-[var(--hover-row)] transition-colors ${
                      isUserOne ? 'bg-sky-500/5 dark:bg-sky-500/10' : ''
                    }`}
                  >
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2.5">
                        <div
                          className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                            isUserOne
                              ? 'bg-[#9be92b]/20 text-[var(--accent-lime-ink)] border border-[#9be92b]/40'
                              : 'bg-[var(--bg-control)] text-[var(--text-primary)] border border-[var(--border-strong)]'
                          }`}
                        >
                          {(u.name || '?').slice(0, 1).toUpperCase()}
                        </div>
                        <div>
                          <div className="font-bold text-[var(--text-primary)] flex items-center gap-1.5">
                            <span>{u.name}</span>
                            {isUserOne && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-sky-500/20 text-[var(--accent-cyan-ink)] font-extrabold">
                                user1
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-[var(--text-muted)] font-mono">
                            @{u.username}
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="py-3.5 px-4 font-medium">
                      <span className="px-2 py-0.5 rounded-full bg-slate-500/10 dark:bg-white/10 text-[var(--text-primary)]">
                        {u.role}
                      </span>
                    </td>

                    <td className="py-3.5 px-4 font-mono text-[11px] text-[var(--text-muted)]">
                      {u.email}
                    </td>

                    <td className="py-3.5 px-4">
                      <div className="flex flex-wrap gap-1 max-w-xs">
                        {(u.permissions ?? []).map((p, idx) => (
                          <span
                            key={idx}
                            className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--bg-subtle)] border border-[var(--border-default)] text-[var(--text-secondary)]"
                          >
                            {p}
                          </span>
                        ))}
                      </div>
                    </td>

                    <td className="py-3.5 px-4">
                      <span
                        className={`glass-badge ${
                          u.status === 'Active'
                            ? 'bg-emerald-500/12 text-[var(--status-green-ink)] border-emerald-500/30'
                            : 'bg-rose-500/12 text-[var(--status-red-ink)] border-rose-500/30'
                        }`}
                      >
                        <span className="glass-dot" aria-hidden="true" />
                        <span>{u.status}</span>
                      </span>
                    </td>

                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(u.id)}
                          title={`Toggle status for ${u.name}`}
                          className="p-1.5 rounded-lg bg-[var(--bg-control)] hover:bg-[var(--bg-control-hover)] text-[var(--text-secondary)] transition-colors"
                        >
                          {u.status === 'Active' ? (
                            <ToggleRight className="w-4 h-4 text-[var(--status-green-ink)]" />
                          ) : (
                            <ToggleLeft className="w-4 h-4 text-[var(--text-muted)]" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(u)}
                          title={`Edit ${u.name}`}
                          className="glass-capsule-btn px-2.5 py-1 text-xs font-semibold text-[var(--text-primary)]"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">Edit</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Edit Modal */}
      {isEditModalOpen && selectedUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/50 dark:bg-black/75 backdrop-blur-sm"
            onClick={() => setIsEditModalOpen(false)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-modal="true"
            className="relative z-10 w-full max-w-lg glass-modal rounded-3xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-[var(--glass-border)] pb-3">
              <div>
                <h3 className="text-base font-bold text-[var(--text-primary)]">
                  Edit Operator Profile: {selectedUser.name}
                </h3>
                <p className="text-xs text-[var(--text-muted)]">
                  Modify username ID, role, status, and system permissions.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsEditModalOpen(false)}
                className="glass-capsule-btn p-2 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                  Full Name *
                </label>
                <input
                  type="text"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  className="glass-input-pill w-full px-3.5 py-2 text-xs"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                    Username / ID
                  </label>
                  <input
                    type="text"
                    value={formUsername}
                    disabled
                    className="glass-input-pill w-full px-3.5 py-2 text-xs opacity-70 cursor-not-allowed"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                    Status
                  </label>
                  <TypeableSelect
                    ariaLabel="User status"
                    value={formStatus}
                    onChange={(val) => setFormStatus(val as 'Active' | 'Inactive')}
                    options={['Active', 'Inactive']}
                    className="glass-input-pill w-full px-3.5 py-2 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                    Role Title
                  </label>
                  <input
                    type="text"
                    value={formRole}
                    onChange={(e) => setFormRole(e.target.value)}
                    className="glass-input-pill w-full px-3.5 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                    Email / Telegram
                  </label>
                  <input
                    type="email"
                    value={formEmail}
                    onChange={(e) => setFormEmail(e.target.value)}
                    className="glass-input-pill w-full px-3.5 py-2 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-[var(--text-secondary)] mb-1.5">
                  Assigned Permissions
                </label>
                <div className="grid grid-cols-2 gap-2 glass-subcard p-3 max-h-40 overflow-y-auto">
                  {allPossiblePermissions.map((perm) => (
                    <label key={perm} className="flex items-center gap-2 cursor-pointer text-[var(--text-secondary)]">
                      <input
                        type="checkbox"
                        checked={formPermissions.includes(perm)}
                        onChange={() => togglePermission(perm)}
                        className="rounded border-[var(--border-strong)] text-[var(--accent-lime-ink)] focus:ring-[#9be92b]"
                      />
                      <span>{perm}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsEditModalOpen(false)}
                  className="glass-capsule-btn px-4 py-2 text-xs font-semibold text-[var(--text-muted)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="glass-capsule-btn glass-capsule-btn-lime px-4 py-2 text-xs font-bold"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/50 dark:bg-black/75 backdrop-blur-sm"
            onClick={() => setIsAddModalOpen(false)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-modal="true"
            className="relative z-10 w-full max-w-lg glass-modal rounded-3xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-[var(--glass-border)] pb-3">
              <div>
                <h3 className="text-base font-bold text-[var(--text-primary)]">
                  Add New System Operator
                </h3>
                <p className="text-xs text-[var(--text-muted)]">
                  Register a new staff member into the workspace user directory.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="glass-capsule-btn p-2 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateUser} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="e.g. Sothea Chan"
                    className="glass-input-pill w-full px-3.5 py-2 text-xs"
                    required
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                    Username / ID *
                  </label>
                  <input
                    type="text"
                    value={formUsername}
                    onChange={(e) => setFormUsername(e.target.value)}
                    placeholder="e.g. sothea_c"
                    className="glass-input-pill w-full px-3.5 py-2 text-xs"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                    Role Title
                  </label>
                  <input
                    type="text"
                    value={formRole}
                    onChange={(e) => setFormRole(e.target.value)}
                    placeholder="e.g. Support / Maker"
                    className="glass-input-pill w-full px-3.5 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[var(--text-secondary)] mb-1">
                    Email / Telegram
                  </label>
                  <input
                    type="email"
                    value={formEmail}
                    onChange={(e) => setFormEmail(e.target.value)}
                    placeholder="staff@emerchantsupport.com"
                    className="glass-input-pill w-full px-3.5 py-2 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-[var(--text-secondary)] mb-1.5">
                  Initial Permissions
                </label>
                <div className="grid grid-cols-2 gap-2 glass-subcard p-3 max-h-40 overflow-y-auto">
                  {allPossiblePermissions.map((perm) => (
                    <label key={perm} className="flex items-center gap-2 cursor-pointer text-[var(--text-secondary)]">
                      <input
                        type="checkbox"
                        checked={formPermissions.includes(perm)}
                        onChange={() => togglePermission(perm)}
                        className="rounded border-[var(--border-strong)] text-[var(--accent-lime-ink)] focus:ring-[#9be92b]"
                      />
                      <span>{perm}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="glass-capsule-btn px-4 py-2 text-xs font-semibold text-[var(--text-muted)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="glass-capsule-btn glass-capsule-btn-lime px-4 py-2 text-xs font-bold"
                >
                  Create User
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
