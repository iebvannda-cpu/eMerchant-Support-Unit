import test from 'node:test';
import assert from 'node:assert/strict';
import {
  WORKSPACE_ROLES,
  type ModuleConfig,
  type UserAccessProfile,
} from '../types/accessControl';
import {
  canAccessModule,
  DEFAULT_MODULE_CONFIGS,
  getAccessibleModules,
  getAccessGateReason,
  getEffectivePermissions,
  hasPermission,
  isProfileAccessGranted,
  isWorkspaceAdminProfile,
  ROLE_DEFAULT_PERMISSIONS,
  sanitizePermissionsList,
} from './rbacLogic';

function makeProfile(
  overrides: Partial<UserAccessProfile> = {},
): UserAccessProfile {
  return {
    id: 'user-1',
    email: 'officer@acquiring.bank',
    fullName: 'Sokha Officer',
    department: 'Merchant Support 24/7',
    role: 'Merchant Support Officer',
    approvalStatus: 'approved',
    isActive: true,
    emailVerified: true,
    individualPermissions: [],
    moduleOverrides: {},
    sessionVersion: 1,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

test('supports all 9 required operational and governance roles', () => {
  assert.deepEqual(
    [...WORKSPACE_ROLES],
    [
      'Super Admin',
      'Deputy Head',
      'Team Leader',
      'Underwriting Officer',
      'Inspection Officer',
      'Monitoring Officer',
      'Report Officer',
      'Merchant Support Officer',
      'Project Manager',
    ],
  );
  for (const role of WORKSPACE_ROLES) {
    assert.ok(ROLE_DEFAULT_PERMISSIONS[role].length > 0);
  }
});

test('requires email verification, admin approval, and active account status before granting access', () => {
  assert.equal(getAccessGateReason(null), 'unauthenticated');
  assert.equal(isProfileAccessGranted(null), false);

  const unverified = makeProfile({ emailVerified: false });
  assert.equal(getAccessGateReason(unverified), 'email_unverified');
  assert.equal(isProfileAccessGranted(unverified), false);

  const pending = makeProfile({ approvalStatus: 'pending' });
  assert.equal(getAccessGateReason(pending), 'pending_approval');
  assert.equal(isProfileAccessGranted(pending), false);

  const rejected = makeProfile({ approvalStatus: 'rejected' });
  assert.equal(getAccessGateReason(rejected), 'rejected');
  assert.equal(isProfileAccessGranted(rejected), false);

  const disabled = makeProfile({ isActive: false });
  assert.equal(getAccessGateReason(disabled), 'disabled');
  assert.equal(isProfileAccessGranted(disabled), false);

  const granted = makeProfile();
  assert.equal(getAccessGateReason(granted), 'granted');
  assert.equal(isProfileAccessGranted(granted), true);
});

test('denies all modules and permissions to unapproved or disabled users', () => {
  const disabledAdmin = makeProfile({
    role: 'Super Admin',
    isActive: false,
  });
  assert.equal(isWorkspaceAdminProfile(disabledAdmin), false);
  assert.deepEqual(getEffectivePermissions(disabledAdmin), []);
  assert.equal(hasPermission(disabledAdmin, 'manage_users'), false);
  assert.deepEqual(getAccessibleModules(disabledAdmin, DEFAULT_MODULE_CONFIGS), []);
});

test('enforces role-based module access and individual user overrides', () => {
  const supportOfficer = makeProfile({
    role: 'Merchant Support Officer',
    moduleOverrides: {
      reports: 'allow',
      merchants: 'deny',
    },
  });

  assert.equal(canAccessModule(supportOfficer, 'support', DEFAULT_MODULE_CONFIGS), true);
  assert.equal(canAccessModule(supportOfficer, 'users', DEFAULT_MODULE_CONFIGS), false);
  // Explicit allow override grants Reports module
  assert.equal(canAccessModule(supportOfficer, 'reports', DEFAULT_MODULE_CONFIGS), true);
  // Explicit deny override revokes Merchant Management module
  assert.equal(canAccessModule(supportOfficer, 'merchants', DEFAULT_MODULE_CONFIGS), false);
});

test('blocks access when a website module is disabled globally, while protecting Super Admin governance routes', () => {
  const disabledReports: ModuleConfig[] = DEFAULT_MODULE_CONFIGS.map((m) =>
    m.moduleKey === 'reports' || m.moduleKey === 'users'
      ? { ...m, enabled: false }
      : m,
  );

  const reportOfficer = makeProfile({
    role: 'Report Officer',
    moduleOverrides: { reports: 'allow' },
  });
  assert.equal(canAccessModule(reportOfficer, 'reports', disabledReports), false);

  const superAdmin = makeProfile({ role: 'Super Admin' });
  // Globally disabled operational module is hidden even for Super Admin
  assert.equal(canAccessModule(superAdmin, 'reports', disabledReports), false);
  // Governance safety: Super Admin cannot lock themselves out of Admin/Users
  assert.equal(canAccessModule(superAdmin, 'users', disabledReports), true);
});

test('layers individual permissions on top of role defaults and sanitizes untrusted inputs', () => {
  const inspectionOfficer = makeProfile({
    role: 'Inspection Officer',
    individualPermissions: ['export_reports', 'manage_users'],
  });

  assert.equal(hasPermission(inspectionOfficer, 'conduct_inspection'), true);
  assert.equal(hasPermission(inspectionOfficer, 'export_reports'), true);
  assert.equal(isWorkspaceAdminProfile(inspectionOfficer), true);
  assert.equal(canAccessModule(inspectionOfficer, 'users', DEFAULT_MODULE_CONFIGS), true);

  assert.deepEqual(
    sanitizePermissionsList([
      'export_reports',
      'malicious_root_grant',
      123,
      'export_reports',
    ]),
    ['export_reports'],
  );
});
