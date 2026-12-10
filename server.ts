import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { WorkspaceView } from './src/types/merchant';
import {
  WORKSPACE_ROLES,
  type ApprovalStatus,
  type ModuleConfig,
  type RbacAuditLog,
  type UserAccessProfile,
  type WorkspaceDepartment,
  type WorkspacePermission,
  type WorkspaceRole,
} from './src/types/accessControl';
import {
  DEFAULT_MODULE_CONFIGS,
  isProfileAccessGranted,
  isValidWorkspaceDepartment,
  isValidWorkspaceRole,
  isWorkspaceAdminProfile,
  sanitizePermissionsList,
} from './src/utils/rbacLogic';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Privileged Supabase service-role client (SERVER ONLY — never exposed to browser)
function isUsableSupabaseUrl(url: string): boolean {
  if (!url.startsWith('https://')) return false;
  const lower = url.toLowerCase();
  if (lower.includes('your-project') || lower.includes('example.com')) return false;
  try {
    const parsed = new URL(url);
    return parsed.hostname.includes('.');
  } catch {
    return false;
  }
}

const PUBLIC_SUPABASE_URL = (
  process.env.VITE_SUPABASE_URL ||
  process.env.NEXT_PUBLIC_SUPABASE_URL ||
  ''
).trim();
const SERVER_SUPABASE_URL = (process.env.SUPABASE_URL || '').trim();
const SUPABASE_URL = isUsableSupabaseUrl(PUBLIC_SUPABASE_URL)
  ? PUBLIC_SUPABASE_URL
  : isUsableSupabaseUrl(SERVER_SUPABASE_URL)
    ? SERVER_SUPABASE_URL
    : '';
const SUPABASE_SERVICE_ROLE_KEY = (
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_SECRET_KEY ||
  ''
).trim();
const SUPABASE_ANON_KEY = (
  process.env.VITE_SUPABASE_ANON_KEY ||
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  process.env.SUPABASE_PUBLISHABLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  ''
).trim();

const USE_SUPABASE_ADMIN =
  SUPABASE_URL.startsWith('https://') && SUPABASE_SERVICE_ROLE_KEY.length > 0;
const USE_SUPABASE_AUTH =
  SUPABASE_URL.startsWith('https://') &&
  (SUPABASE_SERVICE_ROLE_KEY.length > 0 || SUPABASE_ANON_KEY.length > 0);

const supabaseAdmin: SupabaseClient | null = USE_SUPABASE_ADMIN
  ? createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    })
  : null;

// Public-key Supabase client used strictly on the server to verify user JWTs via /auth/v1/user
const supabaseAuthVerifier: SupabaseClient | null =
  SUPABASE_URL.startsWith('https://') && SUPABASE_ANON_KEY.length > 0
    ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      })
    : null;

const SUPER_ADMIN_EMAILS = new Set(
  (process.env.SUPER_ADMIN_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean),
);

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const VALID_MODULE_KEYS = new Set<WorkspaceView>(
  DEFAULT_MODULE_CONFIGS.map((m) => m.moduleKey),
);

// ---------------------------------------------------------------------------
// Password Hashing (Server-side scrypt with random salt & timingSafeEqual)
// ---------------------------------------------------------------------------
function hashPassword(password: string, existingSalt?: string): {
  salt: string;
  hash: string;
} {
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash: derived };
}

function verifyPassword(password: string, salt: string, storedHash: string): boolean {
  try {
    const candidate = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(storedHash, 'hex');
    if (candidate.length !== expected.length) return false;
    return crypto.timingSafeEqual(candidate, expected);
  } catch {
    return false;
  }
}

function timingSafeCompareString(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function nowTimestamp(): string {
  return new Date().toISOString().slice(0, 16).replace('T', ' ');
}

function createAuditId(): string {
  return `RBAC-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
}

function sanitizeModuleOverrides(
  input: unknown,
): Partial<Record<WorkspaceView, 'allow' | 'deny'>> {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return {};
  const out: Partial<Record<WorkspaceView, 'allow' | 'deny'>> = {};
  for (const [key, val] of Object.entries(input as Record<string, unknown>)) {
    if (
      VALID_MODULE_KEYS.has(key as WorkspaceView) &&
      (val === 'allow' || val === 'deny')
    ) {
      out[key as WorkspaceView] = val;
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Local Server-Authoritative RBAC Store (active when SUPABASE_SERVICE_ROLE_KEY
// is not configured in environment, preserving full server-side security)
// ---------------------------------------------------------------------------
interface StoredLocalAccount {
  profile: UserAccessProfile;
  salt: string;
  passwordHash: string;
}

interface ActiveSession {
  token: string;
  userId: string;
  sessionVersion: number;
  createdAt: number;
  expiresAt: number;
}

interface OneTimeToken {
  token: string;
  userId: string;
  email: string;
  purpose: 'verify_email' | 'reset_password';
  expiresAt: number;
}

const localAccounts = new Map<string, StoredLocalAccount>();
const localSessions = new Map<string, ActiveSession>();
const oneTimeTokens = new Map<string, OneTimeToken>();
let localModules: ModuleConfig[] = DEFAULT_MODULE_CONFIGS.map((m) => ({
  ...m,
  allowedRoles: [...m.allowedRoles],
}));
const localAuditLogs: RbacAuditLog[] = [];
let bootstrapClaimed = false;

function findLocalAccountByEmail(email: string): StoredLocalAccount | undefined {
  const normalized = email.trim().toLowerCase();
  for (const acc of localAccounts.values()) {
    if (acc.profile.email === normalized) return acc;
  }
  return undefined;
}

function issueLocalSession(profile: UserAccessProfile): string {
  const token = crypto.randomBytes(32).toString('hex');
  const now = Date.now();
  localSessions.set(token, {
    token,
    userId: profile.id,
    sessionVersion: profile.sessionVersion,
    createdAt: now,
    expiresAt: now + 12 * 60 * 60 * 1000,
  });
  return token;
}

function revokeAllLocalSessionsForUser(userId: string): number {
  let revoked = 0;
  for (const [token, sess] of localSessions.entries()) {
    if (sess.userId === userId) {
      localSessions.delete(token);
      revoked += 1;
    }
  }
  return revoked;
}

function createOneTimeToken(
  userId: string,
  email: string,
  purpose: 'verify_email' | 'reset_password',
): string {
  // Invalidate prior tokens for same user + purpose
  for (const [key, item] of oneTimeTokens.entries()) {
    if (item.userId === userId && item.purpose === purpose) {
      oneTimeTokens.delete(key);
    }
  }
  const code = crypto.randomBytes(16).toString('hex');
  oneTimeTokens.set(code, {
    token: code,
    userId,
    email,
    purpose,
    expiresAt: Date.now() + 30 * 60 * 1000,
  });
  return code;
}

function getOrCreateOneTimeToken(
  userId: string,
  email: string,
  purpose: 'verify_email' | 'reset_password',
): string {
  const now = Date.now();
  for (const item of oneTimeTokens.values()) {
    if (
      item.userId === userId &&
      item.purpose === purpose &&
      item.expiresAt > now
    ) {
      return item.token;
    }
  }
  return createOneTimeToken(userId, email, purpose);
}

// ---------------------------------------------------------------------------
// Supabase Row Mappers & Audit Helpers
// ---------------------------------------------------------------------------
function mapDbProfile(row: Record<string, unknown>): UserAccessProfile {
  const rawRole = row.role;
  const role: WorkspaceRole = isValidWorkspaceRole(rawRole)
    ? rawRole
    : 'Merchant Support Officer';
  const rawDept = row.department;
  const department: WorkspaceDepartment = isValidWorkspaceDepartment(rawDept)
    ? rawDept
    : 'Merchant Support 24/7';
  const rawStatus = row.approval_status;
  const approvalStatus: ApprovalStatus =
    rawStatus === 'approved' || rawStatus === 'rejected' ? rawStatus : 'pending';

  return {
    id: String(row.id),
    email: String(row.email || '').toLowerCase(),
    fullName: String(row.full_name || ''),
    department,
    role,
    approvalStatus,
    isActive: Boolean(row.is_active),
    emailVerified: Boolean(row.email_verified),
    individualPermissions: sanitizePermissionsList(row.individual_permissions),
    moduleOverrides: sanitizeModuleOverrides(row.module_overrides),
    sessionVersion: Number(row.session_version) || 1,
    approvedBy: row.approved_by ? String(row.approved_by) : null,
    approvedAt: row.approved_at ? String(row.approved_at) : null,
    disabledAt: row.disabled_at ? String(row.disabled_at) : null,
    rejectionReason: row.rejection_reason ? String(row.rejection_reason) : null,
    createdAt: row.created_at ? String(row.created_at) : new Date().toISOString(),
    updatedAt: row.updated_at ? String(row.updated_at) : new Date().toISOString(),
  };
}

function mapDbModule(row: Record<string, unknown>): ModuleConfig {
  const allowedRoles = Array.isArray(row.allowed_roles)
    ? (row.allowed_roles as unknown[]).filter(isValidWorkspaceRole)
    : [];
  return {
    moduleKey: String(row.module_key) as WorkspaceView,
    label: String(row.label || row.module_key),
    description: String(row.description || ''),
    enabled: Boolean(row.enabled),
    allowedRoles,
    updatedBy: row.updated_by ? String(row.updated_by) : null,
    updatedAt: row.updated_at ? String(row.updated_at) : undefined,
  };
}

function mapDbAudit(row: Record<string, unknown>): RbacAuditLog {
  return {
    id: String(row.id),
    timestamp: String(row.timestamp || nowTimestamp()),
    actorId: row.actor_id ? String(row.actor_id) : null,
    actorEmail: String(row.actor_email || 'system'),
    actorRole: String(row.actor_role || 'System'),
    action: String(row.action || ''),
    targetUserId: row.target_user_id ? String(row.target_user_id) : null,
    targetLabel: String(row.target_label || ''),
    detail: String(row.detail || ''),
  };
}

function isMissingTableError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { code?: unknown; message?: unknown; details?: unknown };
  const code = typeof e.code === 'string' ? e.code : '';
  const msg = typeof e.message === 'string' ? e.message : '';
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    msg.includes('Could not find the table') ||
    msg.includes('does not exist')
  );
}

let cachedSchemaCheck: {
  ready: boolean;
  notice: string | null;
  checkedAt: number;
} | null = null;

async function probeSupabaseRbacSchema(): Promise<{
  ready: boolean;
  notice: string | null;
}> {
  if (!supabaseAdmin) {
    return { ready: false, notice: null };
  }
  const now = Date.now();
  if (cachedSchemaCheck && now - cachedSchemaCheck.checkedAt < 10_000) {
    return {
      ready: cachedSchemaCheck.ready,
      notice: cachedSchemaCheck.notice,
    };
  }

  const { error } = await supabaseAdmin
    .from('user_profiles')
    .select('id')
    .limit(1);

  if (!error) {
    cachedSchemaCheck = { ready: true, notice: null, checkedAt: now };
    return { ready: true, notice: null };
  }

  const safeErrMsg =
    typeof error.message === 'string'
      ? error.message.slice(0, 140)
      : 'Unknown error';
  const notice = isMissingTableError(error)
    ? 'Supabase Auth is connected, but RBAC tables are not initialized yet. Run supabase/schema.sql in Supabase SQL Editor to persist profiles, modules, and audit logs.'
    : `Supabase database check failed (${error.code || 'DB_ERROR'}: ${safeErrMsg}): verify SUPABASE_SERVICE_ROLE_KEY is a valid service_role secret key.`;

  cachedSchemaCheck = { ready: false, notice, checkedAt: now };
  return { ready: false, notice };
}

async function isSupabaseRbacSchemaReady(): Promise<boolean> {
  if (!supabaseAdmin) return false;
  const res = await probeSupabaseRbacSchema();
  return res.ready;
}

function resolveSupabaseFallbackProfile(sbUser: {
  id: string;
  email?: string | null;
  email_confirmed_at?: string | null;
  confirmed_at?: string | null;
  user_metadata?: Record<string, unknown> | null;
}): { profile: UserAccessProfile; revoked?: boolean; error?: string } {
  const email = (sbUser.email || '').trim().toLowerCase();
  const emailVerified = Boolean(sbUser.email_confirmed_at || sbUser.confirmed_at);
  const nowIso = new Date().toISOString();
  const fullName =
    typeof sbUser.user_metadata?.full_name === 'string' &&
    sbUser.user_metadata.full_name.trim()
      ? sbUser.user_metadata.full_name.trim()
      : email.split('@')[0] || 'Operator';

  const hasApprovedSuperAdmin = Array.from(localAccounts.values()).some(
    (a) =>
      a.profile.role === 'Super Admin' &&
      a.profile.approvalStatus === 'approved' &&
      a.profile.isActive,
  );

  let account = localAccounts.get(sbUser.id);
  if (!account) {
    const isBootstrapAdmin =
      emailVerified && (SUPER_ADMIN_EMAILS.has(email) || !hasApprovedSuperAdmin);
    const profile: UserAccessProfile = {
      id: sbUser.id,
      email,
      fullName,
      department: isBootstrapAdmin ? 'Executive Office' : 'Merchant Support 24/7',
      role: isBootstrapAdmin ? 'Super Admin' : 'Merchant Support Officer',
      approvalStatus: isBootstrapAdmin ? 'approved' : 'pending',
      isActive: isBootstrapAdmin,
      emailVerified,
      individualPermissions: [],
      moduleOverrides: {},
      sessionVersion: 1,
      approvedAt: isBootstrapAdmin ? nowIso : null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    account = { profile, salt: '', passwordHash: '' };
    localAccounts.set(sbUser.id, account);
    if (isBootstrapAdmin) {
      localAuditLogs.unshift({
        id: createAuditId(),
        timestamp: nowTimestamp(),
        actorId: sbUser.id,
        actorEmail: email,
        actorRole: 'Super Admin',
        action: 'Super Admin Initialized',
        targetUserId: sbUser.id,
        targetLabel: `${fullName} (${email})`,
        detail: 'First verified Supabase Super Admin profile initialized',
      });
    }
  } else {
    if (emailVerified && !account.profile.emailVerified) {
      account.profile.emailVerified = true;
      account.profile.updatedAt = nowIso;
    }
    if (
      emailVerified &&
      account.profile.approvalStatus === 'pending' &&
      (SUPER_ADMIN_EMAILS.has(email) || !hasApprovedSuperAdmin)
    ) {
      account.profile = {
        ...account.profile,
        role: 'Super Admin',
        department: 'Executive Office',
        approvalStatus: 'approved',
        isActive: true,
        emailVerified: true,
        approvedAt: nowIso,
        updatedAt: nowIso,
      };
    }
  }

  if (account.profile.approvalStatus === 'approved' && !account.profile.isActive) {
    return {
      profile: account.profile,
      revoked: true,
      error: 'Your account has been disabled.',
    };
  }
  return { profile: account.profile };
}

async function recordRbacAudit(entry: Omit<RbacAuditLog, 'id' | 'timestamp'>): Promise<void> {
  const fullEntry: RbacAuditLog = {
    id: createAuditId(),
    timestamp: nowTimestamp(),
    ...entry,
  };

  if (supabaseAdmin && (await isSupabaseRbacSchemaReady())) {
    const { error } = await supabaseAdmin.from('rbac_audit_logs').insert({
      id: fullEntry.id,
      timestamp: fullEntry.timestamp,
      actor_id: fullEntry.actorId || null,
      actor_email: fullEntry.actorEmail,
      actor_role: fullEntry.actorRole,
      action: fullEntry.action,
      target_user_id: fullEntry.targetUserId || null,
      target_label: fullEntry.targetLabel,
      detail: fullEntry.detail,
    });
    if (!error) return;
  }

  localAuditLogs.unshift(fullEntry);
  if (localAuditLogs.length > 500) {
    localAuditLogs.length = 500;
  }
}

async function loadModules(): Promise<ModuleConfig[]> {
  if (supabaseAdmin && (await isSupabaseRbacSchemaReady())) {
    const { data, error } = await supabaseAdmin
      .from('module_configs')
      .select('*')
      .order('module_key', { ascending: true });
    if (!error && data && data.length > 0) {
      return data.map((row) => mapDbModule(row as Record<string, unknown>));
    }
  }
  return localModules.map((m) => ({ ...m, allowedRoles: [...m.allowedRoles] }));
}

// ---------------------------------------------------------------------------
// Express Authentication & Authorization Middleware
// ---------------------------------------------------------------------------
interface AuthedRequest extends Request {
  authProfile?: UserAccessProfile;
  authToken?: string;
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token || null;
}

async function verifySupabaseUserJwt(token: string) {
  // Prefer the project's publishable/anon verifier so a mismatched service_role key never breaks JWT verification
  if (supabaseAuthVerifier) {
    const res = await supabaseAuthVerifier.auth.getUser(token);
    if (!res.error && res.data.user) {
      return res;
    }
    if (supabaseAdmin) {
      const adminRes = await supabaseAdmin.auth.getUser(token);
      if (!adminRes.error && adminRes.data.user) {
        return adminRes;
      }
    }
    return res;
  }
  if (supabaseAdmin) {
    return supabaseAdmin.auth.getUser(token);
  }
  return { data: { user: null }, error: new Error('Supabase Auth not configured.') };
}

async function resolveCallerProfile(
  token: string,
): Promise<{
  profile: UserAccessProfile | null;
  revoked?: boolean;
  error?: string;
  statusCode?: number;
}> {
  if (USE_SUPABASE_AUTH) {
    const { data: userData, error: userErr } = await verifySupabaseUserJwt(token);
    if (userErr || !userData.user) {
      return {
        profile: null,
        statusCode: 401,
        error: 'Invalid or expired session token.',
      };
    }
    const sbUser = userData.user;
    const email = (sbUser.email || '').trim().toLowerCase();
    const emailVerified = Boolean(
      sbUser.email_confirmed_at ||
        (sbUser as { confirmed_at?: string | null }).confirmed_at,
    );

    // If service_role key or RBAC schema tables are not ready yet, keep login & RBAC working safely on the server
    if (!supabaseAdmin || !(await isSupabaseRbacSchemaReady())) {
      return resolveSupabaseFallbackProfile(sbUser);
    }

    const { data: existing, error: profErr } = await supabaseAdmin
      .from('user_profiles')
      .select('*')
      .eq('id', sbUser.id)
      .maybeSingle();

    if (profErr) {
      cachedSchemaCheck = {
        ready: false,
        notice: isMissingTableError(profErr)
          ? 'Supabase Auth is connected, but RBAC tables are not initialized yet. Run supabase/schema.sql in Supabase SQL Editor to persist profiles, modules, and audit logs.'
          : 'Unable to query Supabase RBAC tables with SUPABASE_SERVICE_ROLE_KEY. Using server-side session enforcement until configured.',
        checkedAt: Date.now(),
      };
      return resolveSupabaseFallbackProfile(sbUser);
    }

    if (!existing) {
      // Auto-create locked pending profile (or bootstrap Super Admin if configured / first verified user)
      const { count } = await supabaseAdmin
        .from('user_profiles')
        .select('id', { count: 'exact', head: true })
        .eq('role', 'Super Admin')
        .eq('approval_status', 'approved')
        .eq('is_active', true);

      const isBootstrapAdmin =
        emailVerified && (SUPER_ADMIN_EMAILS.has(email) || (count ?? 0) === 0);

      const fullName =
        typeof sbUser.user_metadata?.full_name === 'string' &&
        sbUser.user_metadata.full_name.trim()
          ? sbUser.user_metadata.full_name.trim()
          : email.split('@')[0] || 'Operator';

      const insertPayload = {
        id: sbUser.id,
        email,
        full_name: fullName,
        department: isBootstrapAdmin ? 'Executive Office' : 'Merchant Support 24/7',
        role: isBootstrapAdmin ? 'Super Admin' : 'Merchant Support Officer',
        approval_status: isBootstrapAdmin ? 'approved' : 'pending',
        is_active: isBootstrapAdmin,
        email_verified: emailVerified,
        individual_permissions: [],
        module_overrides: {},
        approved_at: isBootstrapAdmin ? new Date().toISOString() : null,
      };

      // Conflict-safe upsert prevents 23505 duplicate key race when login & onAuthStateChange fire together
      const { error: upsertErr } = await supabaseAdmin
        .from('user_profiles')
        .upsert(insertPayload, { onConflict: 'id', ignoreDuplicates: true });

      if (upsertErr) {
        return {
          profile: null,
          statusCode: 503,
          error: 'Unable to initialize access profile in database.',
        };
      }

      const { data: created, error: refetchErr } = await supabaseAdmin
        .from('user_profiles')
        .select('*')
        .eq('id', sbUser.id)
        .single();

      if (refetchErr || !created) {
        return {
          profile: null,
          statusCode: 503,
          error: 'Unable to read initialized access profile.',
        };
      }

      if (isBootstrapAdmin && (created as Record<string, unknown>).role === 'Super Admin') {
        await recordRbacAudit({
          actorId: sbUser.id,
          actorEmail: email,
          actorRole: 'Super Admin',
          action: 'Super Admin Initialized',
          targetUserId: sbUser.id,
          targetLabel: `${fullName} (${email})`,
          detail: 'First verified Super Admin profile established automatically',
        });
      }

      return { profile: mapDbProfile(created as Record<string, unknown>) };
    }

    // Sync email verification & handle first-admin bootstrap even if Postgres trigger pre-created a pending row
    let row = existing as Record<string, unknown>;
    let shouldAutoPromote = false;
    if (emailVerified && row.approval_status === 'pending') {
      if (SUPER_ADMIN_EMAILS.has(email)) {
        shouldAutoPromote = true;
      } else {
        const { count } = await supabaseAdmin
          .from('user_profiles')
          .select('id', { count: 'exact', head: true })
          .eq('role', 'Super Admin')
          .eq('approval_status', 'approved')
          .eq('is_active', true);
        if ((count ?? 0) === 0) {
          shouldAutoPromote = true;
        }
      }
    }

    if (shouldAutoPromote) {
      const nowIso = new Date().toISOString();
      const { data: promoted } = await supabaseAdmin
        .from('user_profiles')
        .update({
          email_verified: true,
          role: 'Super Admin',
          department: 'Executive Office',
          approval_status: 'approved',
          is_active: true,
          approved_at: nowIso,
          updated_at: nowIso,
        })
        .eq('id', sbUser.id)
        .select('*')
        .single();
      if (promoted) {
        row = promoted as Record<string, unknown>;
        await recordRbacAudit({
          actorId: sbUser.id,
          actorEmail: email,
          actorRole: 'Super Admin',
          action: 'Super Admin Initialized',
          targetUserId: sbUser.id,
          targetLabel: `${String(row.full_name || email)} (${email})`,
          detail: 'First verified Super Admin profile promoted automatically',
        });
      }
    } else if (emailVerified && !row.email_verified) {
      const { data: synced } = await supabaseAdmin
        .from('user_profiles')
        .update({
          email_verified: true,
          updated_at: new Date().toISOString(),
        })
        .eq('id', sbUser.id)
        .select('*')
        .single();
      if (synced) row = synced as Record<string, unknown>;
    }

    const profile = mapDbProfile(row);
    if (profile.approvalStatus === 'approved' && !profile.isActive) {
      return { profile, revoked: true };
    }
    return { profile };
  }

  // Local server mode: validate in-memory Bearer session & sessionVersion
  const session = localSessions.get(token);
  if (!session) {
    return { profile: null, revoked: true, error: 'Session expired or revoked.' };
  }
  if (Date.now() > session.expiresAt) {
    localSessions.delete(token);
    return { profile: null, revoked: true, error: 'Session expired.' };
  }
  const account = localAccounts.get(session.userId);
  if (!account) {
    localSessions.delete(token);
    return { profile: null, revoked: true, error: 'Account not found.' };
  }
  if (account.profile.sessionVersion !== session.sessionVersion) {
    localSessions.delete(token);
    return {
      profile: account.profile,
      revoked: true,
      error: 'Your session has been revoked by an administrator.',
    };
  }
  if (account.profile.approvalStatus === 'approved' && !account.profile.isActive) {
    localSessions.delete(token);
    return {
      profile: account.profile,
      revoked: true,
      error: 'Your account has been disabled.',
    };
  }
  return { profile: account.profile };
}

async function requireAuthenticated(
  req: AuthedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const resolved = await resolveCallerProfile(token);
  if (!resolved.profile) {
    res.status(resolved.statusCode || 401).json({
      error: resolved.error || 'Invalid or expired session.',
      revoked: Boolean(resolved.revoked),
    });
    return;
  }
  req.authProfile = resolved.profile;
  req.authToken = token;
  next();
}

async function requireApprovedAdmin(
  req: AuthedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  await requireAuthenticated(req, res, () => {
    const profile = req.authProfile;
    if (!profile || !isProfileAccessGranted(profile)) {
      res.status(403).json({
        error: 'Account requires email verification, admin approval, and active status.',
        code: 'ACCESS_DENIED',
      });
      return;
    }
    if (!isWorkspaceAdminProfile(profile)) {
      res.status(403).json({
        error: 'Forbidden: administrator privileges required.',
        code: 'ADMIN_REQUIRED',
      });
      return;
    }
    next();
  });
}

// ---------------------------------------------------------------------------
// Build Express App & Routes
// ---------------------------------------------------------------------------
async function createServerApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  // Baseline safe headers (iframe-compatible: no X-Frame-Options)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // 1. Auth Mode & First-Run Bootstrap Status
  app.get('/api/auth/status', async (_req, res) => {
    const schemaProbe = USE_SUPABASE_AUTH
      ? await probeSupabaseRbacSchema()
      : { ready: true, notice: null };
    res.json({
      mode: USE_SUPABASE_AUTH ? 'supabase' : 'local-server',
      requiresBootstrap: !USE_SUPABASE_AUTH && !bootstrapClaimed && localAccounts.size === 0,
      hasPasscodeEnv: Boolean((process.env.ADMIN_BOOTSTRAP_PASSCODE || '').trim()),
      hasAuthVerifier: Boolean(supabaseAuthVerifier),
      schemaReady: schemaProbe.ready,
      schemaNotice: schemaProbe.notice,
    });
  });

  // 2. First-Run Super Admin Setup (Local Server Mode Only — atomic, locks once claimed)
  app.post('/api/auth/bootstrap', async (req, res) => {
    if (USE_SUPABASE_AUTH) {
      res.status(400).json({
        error: 'Supabase Authentication is active. Sign up and verify your email via Supabase.',
      });
      return;
    }
    if (bootstrapClaimed || localAccounts.size > 0) {
      res.status(409).json({
        error: 'Super Admin setup has already been completed.',
      });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const passcode = typeof body.passcode === 'string' ? body.passcode.trim() : '';

    const envPasscode = (process.env.ADMIN_BOOTSTRAP_PASSCODE || '').trim();
    if (envPasscode && !timingSafeCompareString(passcode, envPasscode)) {
      res.status(403).json({ error: 'Invalid admin setup passcode.' });
      return;
    }

    if (!fullName || !EMAIL_REGEX.test(email) || password.length < 8) {
      res.status(400).json({
        error: 'Provide full name, a valid email, and a password of at least 8 characters.',
      });
      return;
    }

    bootstrapClaimed = true;
    const nowIso = new Date().toISOString();
    const id = `usr_${crypto.randomUUID()}`;
    const { salt, hash } = hashPassword(password);

    const profile: UserAccessProfile = {
      id,
      email,
      fullName,
      department: 'Executive Office',
      role: 'Super Admin',
      approvalStatus: 'approved',
      isActive: true,
      emailVerified: true,
      individualPermissions: [],
      moduleOverrides: {},
      sessionVersion: 1,
      approvedBy: id,
      approvedAt: nowIso,
      disabledAt: null,
      rejectionReason: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    localAccounts.set(id, { profile, salt, passwordHash: hash });
    const token = issueLocalSession(profile);

    await recordRbacAudit({
      actorId: id,
      actorEmail: email,
      actorRole: 'Super Admin',
      action: 'Super Admin Claimed',
      targetUserId: id,
      targetLabel: `${fullName} (${email})`,
      detail: 'Initial workspace Super Admin account configured via secure first-run setup',
    });

    res.status(201).json({
      token,
      profile,
      modules: await loadModules(),
    });
  });

  // 3. Public Email/Password Sign Up (Local Server Mode)
  // NEVER accepts role, department, permissions, or approvalStatus from public callers!
  app.post('/api/auth/signup', async (req, res) => {
    if (USE_SUPABASE_AUTH) {
      res.status(400).json({
        error: 'Use Supabase client authentication for sign up when Supabase is configured.',
      });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (!fullName) {
      res.status(400).json({ error: 'Full name is required.' });
      return;
    }
    if (!EMAIL_REGEX.test(email)) {
      res.status(400).json({ error: 'Enter a valid email address.' });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ error: 'Password must be at least 8 characters.' });
      return;
    }
    if (findLocalAccountByEmail(email)) {
      res.status(409).json({
        error: 'An account with this email already exists. Please log in instead.',
      });
      return;
    }

    const nowIso = new Date().toISOString();
    const id = `usr_${crypto.randomUUID()}`;
    const { salt, hash } = hashPassword(password);

    // Strictly locked pending state — zero self-assigned roles or permissions
    const profile: UserAccessProfile = {
      id,
      email,
      fullName,
      department: 'Merchant Support 24/7',
      role: 'Merchant Support Officer',
      approvalStatus: 'pending',
      isActive: false,
      emailVerified: false,
      individualPermissions: [],
      moduleOverrides: {},
      sessionVersion: 1,
      approvedBy: null,
      approvedAt: null,
      disabledAt: null,
      rejectionReason: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    localAccounts.set(id, { profile, salt, passwordHash: hash });
    const verificationCode = createOneTimeToken(id, email, 'verify_email');

    await recordRbacAudit({
      actorId: id,
      actorEmail: email,
      actorRole: 'Pending Applicant',
      action: 'User Signed Up',
      targetUserId: id,
      targetLabel: `${fullName} (${email})`,
      detail: 'Registered with pending email verification and pending admin approval',
    });

    res.status(201).json({
      profile,
      needsEmailVerification: true,
      needsAdminApproval: true,
      // Returned only in local non-SMTP preview mode so the user can test email verification end-to-end
      previewVerificationToken: verificationCode,
    });
  });

  // 4. Verify Email Token (Local Server Mode)
  app.post('/api/auth/verify-email', async (req, res) => {
    if (USE_SUPABASE_AUTH) {
      res.status(400).json({ error: 'Handled by Supabase email verification link.' });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const token = typeof body.token === 'string' ? body.token.trim() : '';
    const record = oneTimeTokens.get(token);

    if (!record || record.purpose !== 'verify_email' || Date.now() > record.expiresAt) {
      res.status(400).json({ error: 'Invalid or expired email verification token.' });
      return;
    }

    const account = localAccounts.get(record.userId);
    if (!account) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }

    oneTimeTokens.delete(token);
    account.profile.emailVerified = true;
    account.profile.updatedAt = new Date().toISOString();

    await recordRbacAudit({
      actorId: account.profile.id,
      actorEmail: account.profile.email,
      actorRole: account.profile.role,
      action: 'Email Verified',
      targetUserId: account.profile.id,
      targetLabel: `${account.profile.fullName} (${account.profile.email})`,
      detail: 'Email address verified; awaiting Admin approval before workspace access is granted',
    });

    res.json({
      verified: true,
      profile: account.profile,
    });
  });

  // 5. Resend Email Verification Token (Local Server Mode)
  app.post('/api/auth/resend-verification', (req, res) => {
    if (USE_SUPABASE_AUTH) {
      res.status(400).json({ error: 'Use Supabase resend endpoint.' });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const account = findLocalAccountByEmail(email);
    if (!account || account.profile.emailVerified) {
      res.json({ ok: true });
      return;
    }
    const code = createOneTimeToken(account.profile.id, account.profile.email, 'verify_email');
    res.json({ ok: true, previewVerificationToken: code });
  });

  // 6. Log In (Local Server Mode)
  app.post('/api/auth/login', async (req, res) => {
    if (USE_SUPABASE_AUTH) {
      res.status(400).json({ error: 'Use Supabase Auth signInWithPassword.' });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';

    const account = findLocalAccountByEmail(email);
    if (!account || !verifyPassword(password, account.salt, account.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const { profile } = account;
    if (!profile.emailVerified) {
      const code = getOrCreateOneTimeToken(profile.id, profile.email, 'verify_email');
      res.status(403).json({
        error: 'Please verify your email address before signing in.',
        code: 'EMAIL_UNVERIFIED',
        profile,
        previewVerificationToken: code,
      });
      return;
    }

    if (profile.approvalStatus === 'pending') {
      res.status(403).json({
        error: 'Your account is awaiting Administrator approval.',
        code: 'PENDING_APPROVAL',
        profile,
      });
      return;
    }

    if (profile.approvalStatus === 'rejected') {
      res.status(403).json({
        error: profile.rejectionReason
          ? `Access request was rejected: ${profile.rejectionReason}`
          : 'Your access request was rejected by an Administrator.',
        code: 'REJECTED',
        profile,
      });
      return;
    }

    if (!profile.isActive) {
      res.status(403).json({
        error: 'Your account has been disabled by an Administrator.',
        code: 'ACCOUNT_DISABLED',
        profile,
      });
      return;
    }

    const token = issueLocalSession(profile);
    await recordRbacAudit({
      actorId: profile.id,
      actorEmail: profile.email,
      actorRole: profile.role,
      action: 'User Logged In',
      targetUserId: profile.id,
      targetLabel: `${profile.fullName} (${profile.email})`,
      detail: `Authenticated session started (${profile.department})`,
    });

    res.json({
      token,
      profile,
      modules: await loadModules(),
    });
  });

  // 7. Log Out (Local Server Mode)
  app.post('/api/auth/logout', async (req: AuthedRequest, res) => {
    const token = extractBearerToken(req);
    if (token && !USE_SUPABASE_AUTH) {
      const sess = localSessions.get(token);
      if (sess) {
        const account = localAccounts.get(sess.userId);
        localSessions.delete(token);
        if (account) {
          await recordRbacAudit({
            actorId: account.profile.id,
            actorEmail: account.profile.email,
            actorRole: account.profile.role,
            action: 'User Logged Out',
            targetUserId: account.profile.id,
            targetLabel: `${account.profile.fullName} (${account.profile.email})`,
            detail: 'Session ended by user',
          });
        }
      }
    }
    res.json({ ok: true });
  });

  // 8. Forgot Password (Local Server Mode)
  app.post('/api/auth/forgot-password', async (req, res) => {
    if (USE_SUPABASE_AUTH) {
      res.status(400).json({ error: 'Use Supabase resetPasswordForEmail.' });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    if (!EMAIL_REGEX.test(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    const account = findLocalAccountByEmail(email);
    if (!account) {
      // Do not leak account existence
      res.json({
        ok: true,
        message: 'If an account matches this email, password reset instructions have been issued.',
      });
      return;
    }
    const resetCode = createOneTimeToken(account.profile.id, email, 'reset_password');
    await recordRbacAudit({
      actorId: account.profile.id,
      actorEmail: email,
      actorRole: account.profile.role,
      action: 'Password Reset Requested',
      targetUserId: account.profile.id,
      targetLabel: `${account.profile.fullName} (${email})`,
      detail: 'One-time password reset token issued',
    });
    res.json({
      ok: true,
      message: 'Password reset instructions have been issued.',
      previewResetToken: resetCode,
    });
  });

  // 9. Complete Password Reset with One-Time Token (Local Server Mode)
  app.post('/api/auth/reset-password', async (req, res) => {
    if (USE_SUPABASE_AUTH) {
      res.status(400).json({ error: 'Use Supabase updateUser after recovery link.' });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const token = typeof body.token === 'string' ? body.token.trim() : '';
    const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';

    if (newPassword.length < 8) {
      res.status(400).json({ error: 'New password must be at least 8 characters.' });
      return;
    }

    const record = oneTimeTokens.get(token);
    if (!record || record.purpose !== 'reset_password' || Date.now() > record.expiresAt) {
      res.status(400).json({ error: 'Invalid or expired password reset token.' });
      return;
    }

    const account = localAccounts.get(record.userId);
    if (!account) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }

    oneTimeTokens.delete(token);
    const { salt, hash } = hashPassword(newPassword);
    account.salt = salt;
    account.passwordHash = hash;
    account.profile.sessionVersion += 1;
    account.profile.updatedAt = new Date().toISOString();
    revokeAllLocalSessionsForUser(account.profile.id);

    await recordRbacAudit({
      actorId: account.profile.id,
      actorEmail: account.profile.email,
      actorRole: account.profile.role,
      action: 'Password Reset Completed',
      targetUserId: account.profile.id,
      targetLabel: `${account.profile.fullName} (${account.profile.email})`,
      detail: 'Password updated via reset token and previous sessions invalidated',
    });

    res.json({ ok: true });
  });

  // 10. Authenticated Change Password (Local Server Mode)
  app.post('/api/auth/change-password', requireAuthenticated, async (req: AuthedRequest, res) => {
    if (USE_SUPABASE_AUTH) {
      res.status(400).json({ error: 'Use Supabase auth.updateUser for password changes.' });
      return;
    }
    const profile = req.authProfile!;
    const account = localAccounts.get(profile.id);
    if (!account) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const currentPassword =
      typeof body.currentPassword === 'string' ? body.currentPassword : '';
    const newPassword =
      typeof body.newPassword === 'string' ? body.newPassword : '';

    if (!verifyPassword(currentPassword, account.salt, account.passwordHash)) {
      res.status(400).json({ error: 'Current password is incorrect.' });
      return;
    }
    if (newPassword.length < 8) {
      res.status(400).json({ error: 'New password must be at least 8 characters.' });
      return;
    }

    const { salt, hash } = hashPassword(newPassword);
    account.salt = salt;
    account.passwordHash = hash;
    account.profile.sessionVersion += 1;
    account.profile.updatedAt = new Date().toISOString();
    revokeAllLocalSessionsForUser(account.profile.id);
    const nextToken = issueLocalSession(account.profile);

    await recordRbacAudit({
      actorId: profile.id,
      actorEmail: profile.email,
      actorRole: profile.role,
      action: 'Password Changed',
      targetUserId: profile.id,
      targetLabel: `${profile.fullName} (${profile.email})`,
      detail: 'User rotated password and refreshed active session token',
    });

    res.json({ ok: true, token: nextToken, profile: account.profile });
  });

  // 11. Live Session & Access Context Check (Called on boot, focus, and heartbeat)
  app.get('/api/access/me', async (req: AuthedRequest, res) => {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Not authenticated.' });
      return;
    }
    const resolved = await resolveCallerProfile(token);
    if (!resolved.profile) {
      res.status(resolved.statusCode || 401).json({
        error: resolved.error || 'Session expired.',
        revoked: Boolean(resolved.revoked),
      });
      return;
    }
    if (resolved.revoked) {
      res.status(403).json({
        error: resolved.error || 'Your account has been disabled and your session was revoked.',
        code: 'ACCOUNT_DISABLED',
        revoked: true,
        profile: resolved.profile,
      });
      return;
    }
    const modules = isProfileAccessGranted(resolved.profile)
      ? await loadModules()
      : [];
    res.json({
      profile: resolved.profile,
      modules,
    });
  });

  // 12. Admin Dashboard Overview (Users, Module Configs, RBAC Audit Logs)
  app.get('/api/admin/overview', requireApprovedAdmin, async (_req, res) => {
    if (supabaseAdmin && (await isSupabaseRbacSchemaReady())) {
      const [usersRes, modulesRes, logsRes] = await Promise.all([
        supabaseAdmin
          .from('user_profiles')
          .select('*')
          .order('created_at', { ascending: false }),
        supabaseAdmin
          .from('module_configs')
          .select('*')
          .order('module_key', { ascending: true }),
        supabaseAdmin
          .from('rbac_audit_logs')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(200),
      ]);

      if (usersRes.error) {
        res.status(500).json({ error: usersRes.error.message });
        return;
      }

      const users = (usersRes.data || []).map((r) =>
        mapDbProfile(r as Record<string, unknown>),
      );
      const modules =
        modulesRes.data && modulesRes.data.length > 0
          ? modulesRes.data.map((r) => mapDbModule(r as Record<string, unknown>))
          : DEFAULT_MODULE_CONFIGS;
      const auditLogs = (logsRes.data || []).map((r) =>
        mapDbAudit(r as Record<string, unknown>),
      );

      res.json({ users, modules, auditLogs });
      return;
    }

    const users = Array.from(localAccounts.values())
      .map((a) => a.profile)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    res.json({
      users,
      modules: await loadModules(),
      auditLogs: localAuditLogs.slice(0, 200),
    });
  });

  // 13. Admin Approve Pending User
  app.post('/api/admin/users/:id/approve', requireApprovedAdmin, async (req: AuthedRequest, res) => {
    const actor = req.authProfile!;
    const targetId = String(req.params.id || '').trim();
    const body = (req.body ?? {}) as Record<string, unknown>;
    const requestedRole = isValidWorkspaceRole(body.role) ? body.role : undefined;
    const requestedDept = isValidWorkspaceDepartment(body.department)
      ? body.department
      : undefined;

    if (requestedRole === 'Super Admin' && actor.role !== 'Super Admin') {
      res.status(403).json({ error: 'Only a Super Admin can assign the Super Admin role.' });
      return;
    }

    const nowIso = new Date().toISOString();

    if (supabaseAdmin && (await isSupabaseRbacSchemaReady())) {
      const { data: existing, error: fetchErr } = await supabaseAdmin
        .from('user_profiles')
        .select('*')
        .eq('id', targetId)
        .maybeSingle();
      if (fetchErr || !existing) {
        res.status(404).json({ error: 'User profile not found.' });
        return;
      }
      const target = mapDbProfile(existing as Record<string, unknown>);
      if (!target.emailVerified) {
        res.status(400).json({
          error: 'User must verify their email address before admin approval.',
        });
        return;
      }

      const nextRole = requestedRole ?? target.role;
      const nextDept = requestedDept ?? target.department;

      // Ensure auth user is not banned
      await supabaseAdmin.auth.admin.updateUserById(targetId, {
        ban_duration: 'none',
      });

      const { data: updated, error: updateErr } = await supabaseAdmin
        .from('user_profiles')
        .update({
          approval_status: 'approved',
          is_active: true,
          role: nextRole,
          department: nextDept,
          approved_by: actor.id,
          approved_at: nowIso,
          disabled_at: null,
          rejection_reason: null,
          updated_at: nowIso,
        })
        .eq('id', targetId)
        .select('*')
        .single();

      if (updateErr || !updated) {
        res.status(500).json({ error: updateErr?.message || 'Approval failed.' });
        return;
      }

      const mapped = mapDbProfile(updated as Record<string, unknown>);
      await recordRbacAudit({
        actorId: actor.id,
        actorEmail: actor.email,
        actorRole: actor.role,
        action: 'User Approved',
        targetUserId: mapped.id,
        targetLabel: `${mapped.fullName} (${mapped.email})`,
        detail: `Approved and activated as ${mapped.role} in ${mapped.department}`,
      });
      res.json({ user: mapped });
      return;
    }

    const account = localAccounts.get(targetId);
    if (!account) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    if (!account.profile.emailVerified) {
      res.status(400).json({
        error: 'User must verify their email address before admin approval.',
      });
      return;
    }

    account.profile = {
      ...account.profile,
      approvalStatus: 'approved',
      isActive: true,
      role: requestedRole ?? account.profile.role,
      department: requestedDept ?? account.profile.department,
      approvedBy: actor.id,
      approvedAt: nowIso,
      disabledAt: null,
      rejectionReason: null,
      updatedAt: nowIso,
    };

    await recordRbacAudit({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'User Approved',
      targetUserId: account.profile.id,
      targetLabel: `${account.profile.fullName} (${account.profile.email})`,
      detail: `Approved and activated as ${account.profile.role} in ${account.profile.department}`,
    });

    res.json({ user: account.profile });
  });

  // 14. Admin Reject User (and revoke any session)
  app.post('/api/admin/users/:id/reject', requireApprovedAdmin, async (req: AuthedRequest, res) => {
    const actor = req.authProfile!;
    const targetId = String(req.params.id || '').trim();
    const body = (req.body ?? {}) as Record<string, unknown>;
    const reason =
      typeof body.reason === 'string' && body.reason.trim()
        ? body.reason.trim().slice(0, 240)
        : 'Access request declined by administrator.';

    if (targetId === actor.id) {
      res.status(400).json({ error: 'You cannot reject your own account.' });
      return;
    }

    const nowIso = new Date().toISOString();

    if (supabaseAdmin && (await isSupabaseRbacSchemaReady())) {
      const { data: existing } = await supabaseAdmin
        .from('user_profiles')
        .select('*')
        .eq('id', targetId)
        .maybeSingle();
      if (!existing) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }
      const target = mapDbProfile(existing as Record<string, unknown>);
      if (target.role === 'Super Admin' && actor.role !== 'Super Admin') {
        res.status(403).json({ error: 'Only a Super Admin can modify a Super Admin account.' });
        return;
      }

      const { data: updated, error: updateErr } = await supabaseAdmin
        .from('user_profiles')
        .update({
          approval_status: 'rejected',
          is_active: false,
          rejection_reason: reason,
          session_version: target.sessionVersion + 1,
          disabled_at: nowIso,
          updated_at: nowIso,
        })
        .eq('id', targetId)
        .select('*')
        .single();

      if (updateErr || !updated) {
        res.status(500).json({ error: updateErr?.message || 'Rejection failed.' });
        return;
      }

      await supabaseAdmin.auth.admin.updateUserById(targetId, {
        ban_duration: '876000h',
      });
      await supabaseAdmin.auth.admin.signOut(targetId, 'global');

      const mapped = mapDbProfile(updated as Record<string, unknown>);
      await recordRbacAudit({
        actorId: actor.id,
        actorEmail: actor.email,
        actorRole: actor.role,
        action: 'User Rejected',
        targetUserId: mapped.id,
        targetLabel: `${mapped.fullName} (${mapped.email})`,
        detail: reason,
      });
      res.json({ user: mapped });
      return;
    }

    const account = localAccounts.get(targetId);
    if (!account) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    if (account.profile.role === 'Super Admin' && actor.role !== 'Super Admin') {
      res.status(403).json({ error: 'Only a Super Admin can modify a Super Admin account.' });
      return;
    }

    account.profile = {
      ...account.profile,
      approvalStatus: 'rejected',
      isActive: false,
      rejectionReason: reason,
      sessionVersion: account.profile.sessionVersion + 1,
      disabledAt: nowIso,
      updatedAt: nowIso,
    };
    revokeAllLocalSessionsForUser(targetId);

    await recordRbacAudit({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'User Rejected',
      targetUserId: account.profile.id,
      targetLabel: `${account.profile.fullName} (${account.profile.email})`,
      detail: reason,
    });
    res.json({ user: account.profile });
  });

  // 15. Admin Activate / Disable User (Automatically revokes active sessions on disable)
  app.post('/api/admin/users/:id/status', requireApprovedAdmin, async (req: AuthedRequest, res) => {
    const actor = req.authProfile!;
    const targetId = String(req.params.id || '').trim();
    const body = (req.body ?? {}) as Record<string, unknown>;
    const nextActive = Boolean(body.isActive);

    if (targetId === actor.id && !nextActive) {
      res.status(400).json({ error: 'You cannot disable your own active admin account.' });
      return;
    }

    const nowIso = new Date().toISOString();

    if (supabaseAdmin && (await isSupabaseRbacSchemaReady())) {
      const { data: existing } = await supabaseAdmin
        .from('user_profiles')
        .select('*')
        .eq('id', targetId)
        .maybeSingle();
      if (!existing) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }
      const target = mapDbProfile(existing as Record<string, unknown>);
      if (target.role === 'Super Admin' && actor.role !== 'Super Admin') {
        res.status(403).json({ error: 'Only a Super Admin can modify a Super Admin account.' });
        return;
      }

      const { data: updated, error: updateErr } = await supabaseAdmin
        .from('user_profiles')
        .update({
          is_active: nextActive,
          disabled_at: nextActive ? null : nowIso,
          session_version: nextActive
            ? target.sessionVersion
            : target.sessionVersion + 1,
          updated_at: nowIso,
        })
        .eq('id', targetId)
        .select('*')
        .single();

      if (updateErr || !updated) {
        res.status(500).json({ error: updateErr?.message || 'Status update failed.' });
        return;
      }

      if (!nextActive) {
        await supabaseAdmin.auth.admin.updateUserById(targetId, {
          ban_duration: '876000h',
        });
        await supabaseAdmin.auth.admin.signOut(targetId, 'global');
      } else {
        await supabaseAdmin.auth.admin.updateUserById(targetId, {
          ban_duration: 'none',
        });
      }

      const mapped = mapDbProfile(updated as Record<string, unknown>);
      await recordRbacAudit({
        actorId: actor.id,
        actorEmail: actor.email,
        actorRole: actor.role,
        action: nextActive ? 'Account Activated' : 'Account Disabled & Sessions Revoked',
        targetUserId: mapped.id,
        targetLabel: `${mapped.fullName} (${mapped.email})`,
        detail: nextActive
          ? 'Restored account access and lifted session block'
          : 'Account disabled; active sessions globally revoked',
      });
      res.json({ user: mapped });
      return;
    }

    const account = localAccounts.get(targetId);
    if (!account) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    if (account.profile.role === 'Super Admin' && actor.role !== 'Super Admin') {
      res.status(403).json({ error: 'Only a Super Admin can modify a Super Admin account.' });
      return;
    }

    let revokedSessions = 0;
    account.profile = {
      ...account.profile,
      isActive: nextActive,
      disabledAt: nextActive ? null : nowIso,
      sessionVersion: nextActive
        ? account.profile.sessionVersion
        : account.profile.sessionVersion + 1,
      updatedAt: nowIso,
    };
    if (!nextActive) {
      revokedSessions = revokeAllLocalSessionsForUser(targetId);
    }

    await recordRbacAudit({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: nextActive ? 'Account Activated' : 'Account Disabled & Sessions Revoked',
      targetUserId: account.profile.id,
      targetLabel: `${account.profile.fullName} (${account.profile.email})`,
      detail: nextActive
        ? 'Restored account access'
        : `Account disabled and ${revokedSessions} active session(s) automatically revoked`,
    });

    res.json({ user: account.profile, revokedSessions });
  });

  // 16. Admin Assign Department, Role, Individual Permissions & Module Overrides
  app.patch('/api/admin/users/:id', requireApprovedAdmin, async (req: AuthedRequest, res) => {
    const actor = req.authProfile!;
    const targetId = String(req.params.id || '').trim();
    const body = (req.body ?? {}) as Record<string, unknown>;

    const nextRole =
      body.role !== undefined ? (isValidWorkspaceRole(body.role) ? body.role : null) : undefined;
    if (nextRole === null) {
      res.status(400).json({ error: 'Invalid role selected.' });
      return;
    }
    const nextDepartment =
      body.department !== undefined
        ? isValidWorkspaceDepartment(body.department)
          ? body.department
          : null
        : undefined;
    if (nextDepartment === null) {
      res.status(400).json({ error: 'Invalid department selected.' });
      return;
    }

    if (nextRole === 'Super Admin' && actor.role !== 'Super Admin') {
      res.status(403).json({ error: 'Only a Super Admin can assign the Super Admin role.' });
      return;
    }

    const nextPermissions: WorkspacePermission[] | undefined =
      body.individualPermissions !== undefined
        ? sanitizePermissionsList(body.individualPermissions)
        : undefined;

    const nextModuleOverrides =
      body.moduleOverrides !== undefined
        ? sanitizeModuleOverrides(body.moduleOverrides)
        : undefined;

    const nextFullName =
      typeof body.fullName === 'string' && body.fullName.trim()
        ? body.fullName.trim().slice(0, 120)
        : undefined;

    const nowIso = new Date().toISOString();

    if (supabaseAdmin && (await isSupabaseRbacSchemaReady())) {
      const { data: existing } = await supabaseAdmin
        .from('user_profiles')
        .select('*')
        .eq('id', targetId)
        .maybeSingle();
      if (!existing) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }
      const target = mapDbProfile(existing as Record<string, unknown>);
      if (target.role === 'Super Admin' && actor.role !== 'Super Admin') {
        res.status(403).json({ error: 'Only a Super Admin can modify a Super Admin account.' });
        return;
      }

      const patch: Record<string, unknown> = { updated_at: nowIso };
      if (nextFullName !== undefined) patch.full_name = nextFullName;
      if (nextRole !== undefined) patch.role = nextRole;
      if (nextDepartment !== undefined) patch.department = nextDepartment;
      if (nextPermissions !== undefined) patch.individual_permissions = nextPermissions;
      if (nextModuleOverrides !== undefined) patch.module_overrides = nextModuleOverrides;

      const { data: updated, error: updateErr } = await supabaseAdmin
        .from('user_profiles')
        .update(patch)
        .eq('id', targetId)
        .select('*')
        .single();

      if (updateErr || !updated) {
        res.status(500).json({ error: updateErr?.message || 'Update failed.' });
        return;
      }

      const mapped = mapDbProfile(updated as Record<string, unknown>);
      await recordRbacAudit({
        actorId: actor.id,
        actorEmail: actor.email,
        actorRole: actor.role,
        action: 'Updated User RBAC',
        targetUserId: mapped.id,
        targetLabel: `${mapped.fullName} (${mapped.email})`,
        detail: `Role: ${mapped.role} · Dept: ${mapped.department} · Custom perms: ${mapped.individualPermissions.length}`,
      });
      res.json({ user: mapped });
      return;
    }

    const account = localAccounts.get(targetId);
    if (!account) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    if (account.profile.role === 'Super Admin' && actor.role !== 'Super Admin') {
      res.status(403).json({ error: 'Only a Super Admin can modify a Super Admin account.' });
      return;
    }

    account.profile = {
      ...account.profile,
      fullName: nextFullName ?? account.profile.fullName,
      role: nextRole ?? account.profile.role,
      department: nextDepartment ?? account.profile.department,
      individualPermissions:
        nextPermissions ?? account.profile.individualPermissions,
      moduleOverrides: nextModuleOverrides ?? account.profile.moduleOverrides,
      updatedAt: nowIso,
    };

    await recordRbacAudit({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'Updated User RBAC',
      targetUserId: account.profile.id,
      targetLabel: `${account.profile.fullName} (${account.profile.email})`,
      detail: `Role: ${account.profile.role} · Dept: ${account.profile.department} · Custom perms: ${account.profile.individualPermissions.length}`,
    });

    res.json({ user: account.profile });
  });

  // 17. Admin Enable/Disable Website Module & Control Role Access
  app.patch(
    '/api/admin/modules/:moduleKey',
    requireApprovedAdmin,
    async (req: AuthedRequest, res) => {
      const actor = req.authProfile!;
      const moduleKey = String(req.params.moduleKey || '') as WorkspaceView;
      if (!VALID_MODULE_KEYS.has(moduleKey)) {
        res.status(400).json({ error: 'Unknown website module.' });
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const enabled = typeof body.enabled === 'boolean' ? body.enabled : undefined;
      const allowedRoles: WorkspaceRole[] | undefined = Array.isArray(body.allowedRoles)
        ? Array.from(
            new Set(
              body.allowedRoles.filter((r): r is WorkspaceRole =>
                isValidWorkspaceRole(r),
              ),
            ),
          )
        : undefined;

      // Prevent locking Super Admin out of Admin/Users module
      if (moduleKey === 'users' && enabled === false) {
        res.status(400).json({
          error: 'The Admin & User Access module cannot be globally disabled.',
        });
        return;
      }

      const nowIso = new Date().toISOString();

      if (supabaseAdmin && (await isSupabaseRbacSchemaReady())) {
        const { data: existing } = await supabaseAdmin
          .from('module_configs')
          .select('*')
          .eq('module_key', moduleKey)
          .maybeSingle();

        const base = existing
          ? mapDbModule(existing as Record<string, unknown>)
          : DEFAULT_MODULE_CONFIGS.find((m) => m.moduleKey === moduleKey)!;

        const nextEnabled = enabled ?? base.enabled;
        const nextRoles = allowedRoles ?? base.allowedRoles;

        const { data: updated, error: updateErr } = await supabaseAdmin
          .from('module_configs')
          .upsert(
            {
              module_key: moduleKey,
              label: base.label,
              description: base.description,
              enabled: nextEnabled,
              allowed_roles: nextRoles,
              updated_by: actor.id,
              updated_at: nowIso,
            },
            { onConflict: 'module_key' },
          )
          .select('*')
          .single();

        if (updateErr || !updated) {
          res.status(500).json({ error: updateErr?.message || 'Module update failed.' });
          return;
        }

        const mapped = mapDbModule(updated as Record<string, unknown>);
        await recordRbacAudit({
          actorId: actor.id,
          actorEmail: actor.email,
          actorRole: actor.role,
          action: 'Module Access Updated',
          targetLabel: `${mapped.label} (${mapped.moduleKey})`,
          detail: `Status: ${mapped.enabled ? 'Enabled' : 'Disabled'} · Allowed roles (${mapped.allowedRoles.length}/${WORKSPACE_ROLES.length})`,
        });
        res.json({ module: mapped });
        return;
      }

      let updatedMod: ModuleConfig | null = null;
      localModules = localModules.map((m) => {
        if (m.moduleKey !== moduleKey) return m;
        updatedMod = {
          ...m,
          enabled: enabled ?? m.enabled,
          allowedRoles: allowedRoles ?? m.allowedRoles,
          updatedBy: actor.id,
          updatedAt: nowIso,
        };
        return updatedMod;
      });

      if (!updatedMod) {
        res.status(404).json({ error: 'Module not found.' });
        return;
      }

      const modResult = updatedMod as ModuleConfig;
      await recordRbacAudit({
        actorId: actor.id,
        actorEmail: actor.email,
        actorRole: actor.role,
        action: 'Module Access Updated',
        targetLabel: `${modResult.label} (${modResult.moduleKey})`,
        detail: `Status: ${modResult.enabled ? 'Enabled' : 'Disabled'} · Allowed roles (${modResult.allowedRoles.length}/${WORKSPACE_ROLES.length})`,
      });

      res.json({ module: modResult });
    },
  );

  // Unknown API route guard
  app.all('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // ---------------------------------------------------------------------------
  // Frontend Serving (Vite middleware in dev, dist/ static in production)
  // ---------------------------------------------------------------------------
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Production bundle not built.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `[RBAC Server] Running on http://0.0.0.0:${PORT} (mode: ${USE_SUPABASE_AUTH ? 'supabase' : 'local-server'})`,
    );
  });
}

void createServerApp();
