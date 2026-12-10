import type { WorkspaceView } from './merchant';

export const WORKSPACE_ROLES = [
  'Super Admin',
  'Deputy Head',
  'Team Leader',
  'Underwriting Officer',
  'Inspection Officer',
  'Monitoring Officer',
  'Report Officer',
  'Merchant Support Officer',
  'Project Manager',
] as const;

export type WorkspaceRole = (typeof WORKSPACE_ROLES)[number];

export const WORKSPACE_DEPARTMENTS = [
  'Executive Office',
  'Merchant Underwriting',
  'Field Inspection',
  'Suspicious Monitoring',
  'Merchant Support 24/7',
  'Reporting & Creation',
  'Project Management',
  'IT & Access Governance',
] as const;

export type WorkspaceDepartment = (typeof WORKSPACE_DEPARTMENTS)[number];

export const WORKSPACE_PERMISSIONS = [
  { id: 'manage_users', label: 'Approve & Manage Users', category: 'Governance' },
  { id: 'manage_roles', label: 'Assign Roles & Permissions', category: 'Governance' },
  { id: 'manage_modules', label: 'Toggle Website Modules', category: 'Governance' },
  { id: 'view_audit_logs', label: 'Inspect Security Audit Logs', category: 'Governance' },
  { id: 'view_confidential_merchants', label: 'View Confidential Merchant Data', category: 'Merchants' },
  { id: 'create_merchant', label: 'Onboard / Create Merchants', category: 'Merchants' },
  { id: 'edit_merchant_profile', label: 'Submit Profile Amendments', category: 'Merchants' },
  { id: 'approve_maker_checker', label: 'Approve 4-Eyes Maker-Checker', category: 'Underwriting' },
  { id: 'conduct_inspection', label: 'Submit Field Inspections', category: 'Underwriting' },
  { id: 'manage_gateway_freeze', label: 'Freeze / Unfreeze Payment Gateways', category: 'Risk' },
  { id: 'acknowledge_alerts', label: 'Acknowledge Velocity Alerts', category: 'Risk' },
  { id: 'manage_support_tickets', label: 'Create & Resolve 24/7 Support Tickets', category: 'Support' },
  { id: 'manage_projects', label: 'Update Project Milestones', category: 'Projects' },
  { id: 'adjust_team_kpi', label: 'Adjust KPI Scores & Targets', category: 'Performance' },
  { id: 'export_reports', label: 'Export CSV / Excel Reports', category: 'Reporting' },
] as const;

export type WorkspacePermission = (typeof WORKSPACE_PERMISSIONS)[number]['id'];

export type ApprovalStatus = 'pending' | 'approved' | 'rejected';

export type ModuleOverrideDecision = 'inherit' | 'allow' | 'deny';

export interface UserAccessProfile {
  id: string;
  email: string;
  fullName: string;
  department: WorkspaceDepartment;
  role: WorkspaceRole;
  approvalStatus: ApprovalStatus;
  isActive: boolean;
  emailVerified: boolean;
  individualPermissions: WorkspacePermission[];
  moduleOverrides: Partial<Record<WorkspaceView, Exclude<ModuleOverrideDecision, 'inherit'>>>;
  sessionVersion: number;
  approvedBy?: string | null;
  approvedAt?: string | null;
  disabledAt?: string | null;
  rejectionReason?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ModuleConfig {
  moduleKey: WorkspaceView;
  label: string;
  description: string;
  enabled: boolean;
  allowedRoles: WorkspaceRole[];
  updatedBy?: string | null;
  updatedAt?: string;
}

export interface RbacAuditLog {
  id: string;
  timestamp: string;
  actorId?: string | null;
  actorEmail: string;
  actorRole: string;
  action: string;
  targetUserId?: string | null;
  targetLabel: string;
  detail: string;
}

export interface BootstrapStatusResponse {
  mode: 'supabase' | 'local-server';
  requiresBootstrap: boolean;
  hasPasscodeEnv: boolean;
  schemaReady?: boolean;
  schemaNotice?: string | null;
}
