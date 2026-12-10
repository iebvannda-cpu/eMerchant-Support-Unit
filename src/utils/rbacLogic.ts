import type { WorkspaceView } from '../types/merchant';
import {
  WORKSPACE_DEPARTMENTS,
  WORKSPACE_PERMISSIONS,
  WORKSPACE_ROLES,
  type ModuleConfig,
  type UserAccessProfile,
  type WorkspaceDepartment,
  type WorkspacePermission,
  type WorkspaceRole,
} from '../types/accessControl';

export const ADMIN_ROLES: ReadonlySet<WorkspaceRole> = new Set([
  'Super Admin',
  'Deputy Head',
]);

export const ROLE_DEFAULT_PERMISSIONS: Record<WorkspaceRole, WorkspacePermission[]> = {
  'Super Admin': WORKSPACE_PERMISSIONS.map((p) => p.id),
  'Deputy Head': [
    'manage_users',
    'manage_roles',
    'manage_modules',
    'view_audit_logs',
    'view_confidential_merchants',
    'create_merchant',
    'edit_merchant_profile',
    'approve_maker_checker',
    'conduct_inspection',
    'manage_gateway_freeze',
    'acknowledge_alerts',
    'manage_support_tickets',
    'manage_projects',
    'adjust_team_kpi',
    'export_reports',
  ],
  'Team Leader': [
    'view_audit_logs',
    'view_confidential_merchants',
    'create_merchant',
    'edit_merchant_profile',
    'approve_maker_checker',
    'acknowledge_alerts',
    'manage_support_tickets',
    'manage_projects',
    'adjust_team_kpi',
    'export_reports',
  ],
  'Underwriting Officer': [
    'view_confidential_merchants',
    'create_merchant',
    'edit_merchant_profile',
    'conduct_inspection',
  ],
  'Inspection Officer': [
    'view_confidential_merchants',
    'conduct_inspection',
  ],
  'Monitoring Officer': [
    'view_audit_logs',
    'view_confidential_merchants',
    'manage_gateway_freeze',
    'acknowledge_alerts',
  ],
  'Report Officer': [
    'export_reports',
  ],
  'Merchant Support Officer': [
    'view_confidential_merchants',
    'manage_support_tickets',
  ],
  'Project Manager': [
    'manage_projects',
    'export_reports',
  ],
};

export const DEFAULT_MODULE_CONFIGS: ModuleConfig[] = [
  {
    moduleKey: 'portfolio',
    label: 'Executive Dashboard',
    description: 'High-level portfolio KPIs and operational overview',
    enabled: true,
    allowedRoles: [...WORKSPACE_ROLES],
  },
  {
    moduleKey: 'users',
    label: 'Admin & User Access',
    description: 'User approvals, RBAC roles, permissions, and module control',
    enabled: true,
    allowedRoles: ['Super Admin', 'Deputy Head'],
  },
  {
    moduleKey: 'merchants',
    label: 'Merchant Management',
    description: 'Confidential acquiring merchant directory and profile controls',
    enabled: true,
    allowedRoles: [
      'Super Admin',
      'Deputy Head',
      'Team Leader',
      'Underwriting Officer',
      'Inspection Officer',
      'Monitoring Officer',
      'Merchant Support Officer',
    ],
  },
  {
    moduleKey: 'onboarding',
    label: 'Merchant Underwriting',
    description: 'KYC underwriting pipeline, 6-section inspections, and Maker-Checker',
    enabled: true,
    allowedRoles: [
      'Super Admin',
      'Deputy Head',
      'Team Leader',
      'Underwriting Officer',
      'Inspection Officer',
    ],
  },
  {
    moduleKey: 'settlements',
    label: 'Report & Creation',
    description: 'Merchant creation reports and operational records',
    enabled: true,
    allowedRoles: [
      'Super Admin',
      'Deputy Head',
      'Team Leader',
      'Report Officer',
      'Underwriting Officer',
    ],
  },
  {
    moduleKey: 'monitoring',
    label: 'Suspicious Monitoring',
    description: 'Payment rail velocity alerts, fraud trends, and gateway freezes',
    enabled: true,
    allowedRoles: [
      'Super Admin',
      'Deputy Head',
      'Team Leader',
      'Monitoring Officer',
    ],
  },
  {
    moduleKey: 'support',
    label: 'Merchant Support 24/7',
    description: '24/7 merchant ticket queue and live SLA tracking',
    enabled: true,
    allowedRoles: [
      'Super Admin',
      'Deputy Head',
      'Team Leader',
      'Merchant Support Officer',
    ],
  },
  {
    moduleKey: 'projects',
    label: 'Project Management',
    description: 'Acquiring delivery initiatives, milestones, and risks',
    enabled: true,
    allowedRoles: [
      'Super Admin',
      'Deputy Head',
      'Team Leader',
      'Project Manager',
    ],
  },
  {
    moduleKey: 'kpi',
    label: 'KPI & Performance',
    description: 'Unit scorecards, Target vs Actual KPIs, and staff trends',
    enabled: true,
    allowedRoles: [
      'Super Admin',
      'Deputy Head',
      'Team Leader',
      'Report Officer',
      'Project Manager',
    ],
  },
  {
    moduleKey: 'reports',
    label: 'Management Reports',
    description: 'Department summaries, SLA compliance matrices, and exports',
    enabled: true,
    allowedRoles: [
      'Super Admin',
      'Deputy Head',
      'Team Leader',
      'Report Officer',
    ],
  },
  {
    moduleKey: 'audit',
    label: 'Audit Logs',
    description: 'Immutable chronological audit logs for security and operations',
    enabled: true,
    allowedRoles: [
      'Super Admin',
      'Deputy Head',
      'Team Leader',
      'Monitoring Officer',
    ],
  },
  {
    moduleKey: 'settings',
    label: 'System Settings',
    description: 'Workspace governance settings, SLA rules, and exports',
    enabled: true,
    allowedRoles: ['Super Admin', 'Deputy Head'],
  },
];

export function isValidWorkspaceRole(value: unknown): value is WorkspaceRole {
  return (
    typeof value === 'string' &&
    (WORKSPACE_ROLES as readonly string[]).includes(value)
  );
}

export function isValidWorkspaceDepartment(
  value: unknown,
): value is WorkspaceDepartment {
  return (
    typeof value === 'string' &&
    (WORKSPACE_DEPARTMENTS as readonly string[]).includes(value)
  );
}

export function sanitizePermissionsList(input: unknown): WorkspacePermission[] {
  if (!Array.isArray(input)) return [];
  const validIds = new Set<string>(WORKSPACE_PERMISSIONS.map((p) => p.id));
  const out = new Set<WorkspacePermission>();
  for (const item of input) {
    if (typeof item === 'string' && validIds.has(item)) {
      out.add(item as WorkspacePermission);
    }
  }
  return Array.from(out);
}

export function isProfileAccessGranted(
  profile: UserAccessProfile | null | undefined,
): boolean {
  if (!profile) return false;
  return (
    profile.emailVerified === true &&
    profile.approvalStatus === 'approved' &&
    profile.isActive === true
  );
}

export function isWorkspaceAdminProfile(
  profile: UserAccessProfile | null | undefined,
): boolean {
  if (!isProfileAccessGranted(profile) || !profile) return false;
  return (
    ADMIN_ROLES.has(profile.role) ||
    profile.individualPermissions.includes('manage_users')
  );
}

export function getEffectivePermissions(
  profile: UserAccessProfile | null | undefined,
): WorkspacePermission[] {
  if (!isProfileAccessGranted(profile) || !profile) return [];
  const combined = new Set<WorkspacePermission>(
    ROLE_DEFAULT_PERMISSIONS[profile.role] ?? [],
  );
  for (const perm of profile.individualPermissions) {
    combined.add(perm);
  }
  return Array.from(combined);
}

export function hasPermission(
  profile: UserAccessProfile | null | undefined,
  permission: WorkspacePermission,
): boolean {
  if (!isProfileAccessGranted(profile) || !profile) return false;
  if (profile.role === 'Super Admin') return true;
  return getEffectivePermissions(profile).includes(permission);
}

export function canAccessModule(
  profile: UserAccessProfile | null | undefined,
  moduleKey: WorkspaceView,
  modules: ModuleConfig[],
): boolean {
  if (!isProfileAccessGranted(profile) || !profile) return false;

  // Super Admin always retains access to governance & enabled modules, and can never lock themselves out of Admin/Users or Settings
  if (profile.role === 'Super Admin') {
    if (moduleKey === 'users' || moduleKey === 'settings' || moduleKey === 'audit') {
      return true;
    }
    const cfg = modules.find((m) => m.moduleKey === moduleKey);
    return cfg ? cfg.enabled : true;
  }

  const cfg = modules.find((m) => m.moduleKey === moduleKey);
  if (!cfg || !cfg.enabled) {
    return false;
  }

  const override = profile.moduleOverrides?.[moduleKey];
  if (override === 'deny') return false;
  if (override === 'allow') return true;

  if (moduleKey === 'users' && profile.individualPermissions.includes('manage_users')) {
    return true;
  }

  return cfg.allowedRoles.includes(profile.role);
}

export function getAccessibleModules(
  profile: UserAccessProfile | null | undefined,
  modules: ModuleConfig[],
): WorkspaceView[] {
  if (!isProfileAccessGranted(profile) || !profile) return [];
  return modules
    .filter((m) => canAccessModule(profile, m.moduleKey, modules))
    .map((m) => m.moduleKey);
}

export function getAccessGateReason(
  profile: UserAccessProfile | null | undefined,
): 'unauthenticated' | 'email_unverified' | 'pending_approval' | 'rejected' | 'disabled' | 'granted' {
  if (!profile) return 'unauthenticated';
  if (!profile.emailVerified) return 'email_unverified';
  if (profile.approvalStatus === 'rejected') return 'rejected';
  if (profile.approvalStatus === 'pending') return 'pending_approval';
  if (!profile.isActive) return 'disabled';
  return 'granted';
}
