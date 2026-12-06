import { supabase } from '../lib/supabase';
import type { WorkspacePreferences } from '../components/SettingsView';
import type {
  AuditLogEntry,
  MakerCheckerRequest,
  Merchant,
  OnboardingPipelineItem,
  ProjectInitiative,
  ProjectStatus,
  SupportKeyTicket,
  SupportTicket,
  TeamKpiUnit,
  TicketStatus,
  VelocityAlert,
} from '../types/merchant';
import type { SystemUser } from '../types/userManagement';

export interface SupabaseWorkspaceSnapshot {
  merchants: Merchant[] | null;
  requests: MakerCheckerRequest[] | null;
  auditLogs: AuditLogEntry[] | null;
  onboardingPipeline: OnboardingPipelineItem[] | null;
  alerts: VelocityAlert[] | null;
  tickets: SupportTicket[] | null;
  keyTickets: SupportKeyTicket[] | null;
  projects: ProjectInitiative[] | null;
  kpiUnits: TeamKpiUnit[] | null;
  preferences: WorkspacePreferences | null;
}

function toSafeError(context: string, err: unknown): Error {
  const message =
    err && typeof err === 'object' && 'message' in err
      ? String((err as { message?: unknown }).message)
      : 'Unable to sync with Supabase';
  return new Error(`${context}: ${message}`);
}

export async function loadWorkspaceFromSupabase(): Promise<SupabaseWorkspaceSnapshot | null> {
  if (!supabase) return null;

  const [
    merchantsRes,
    requestsRes,
    auditRes,
    onboardingRes,
    alertsRes,
    ticketsRes,
    keyTicketsRes,
    projectsRes,
    kpiRes,
    prefsRes,
  ] = await Promise.all([
    supabase.from('merchants').select('data').order('id', { ascending: true }),
    supabase
      .from('maker_checker_requests')
      .select('data')
      .order('requested_at', { ascending: false }),
    supabase
      .from('audit_logs')
      .select('id, timestamp, actor, action, target, detail')
      .order('created_at', { ascending: false })
      .limit(500),
    supabase.from('onboarding_pipeline').select('data'),
    supabase.from('velocity_alerts').select('data'),
    supabase.from('support_tickets').select('data'),
    supabase
      .from('support_key_tickets')
      .select('data')
      .order('created_at', { ascending: false }),
    supabase.from('project_initiatives').select('data'),
    supabase.from('team_kpi_units').select('data'),
    supabase
      .from('workspace_preferences')
      .select('data')
      .eq('id', 'default')
      .maybeSingle(),
  ]);

  const firstError =
    merchantsRes.error ||
    requestsRes.error ||
    auditRes.error ||
    onboardingRes.error ||
    alertsRes.error ||
    ticketsRes.error ||
    keyTicketsRes.error ||
    projectsRes.error ||
    kpiRes.error ||
    prefsRes.error;

  if (firstError) {
    console.warn('Supabase workspace fetch skipped:', firstError.message);
    return null;
  }

  const unwrap = <T,>(rows: Array<{ data: T }> | null): T[] | null =>
    rows && rows.length > 0 ? rows.map((r) => r.data) : null;

  return {
    merchants: unwrap<Merchant>(merchantsRes.data as Array<{ data: Merchant }> | null),
    requests: unwrap<MakerCheckerRequest>(
      requestsRes.data as Array<{ data: MakerCheckerRequest }> | null,
    ),
    auditLogs:
      auditRes.data && auditRes.data.length > 0
        ? (auditRes.data as AuditLogEntry[])
        : null,
    onboardingPipeline: unwrap<OnboardingPipelineItem>(
      onboardingRes.data as Array<{ data: OnboardingPipelineItem }> | null,
    ),
    alerts: unwrap<VelocityAlert>(
      alertsRes.data as Array<{ data: VelocityAlert }> | null,
    ),
    tickets: unwrap<SupportTicket>(
      ticketsRes.data as Array<{ data: SupportTicket }> | null,
    ),
    keyTickets: unwrap<SupportKeyTicket>(
      keyTicketsRes.data as Array<{ data: SupportKeyTicket }> | null,
    ),
    projects: unwrap<ProjectInitiative>(
      projectsRes.data as Array<{ data: ProjectInitiative }> | null,
    ),
    kpiUnits: unwrap<TeamKpiUnit>(
      kpiRes.data as Array<{ data: TeamKpiUnit }> | null,
    ),
    preferences:
      prefsRes.data && prefsRes.data.data
        ? (prefsRes.data.data as WorkspacePreferences)
        : null,
  };
}

export async function appendAuditLogInSupabase(entry: AuditLogEntry): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('audit_logs').upsert(
    {
      id: entry.id,
      timestamp: entry.timestamp,
      actor: entry.actor,
      action: entry.action,
      target: entry.target,
      detail: entry.detail,
    },
    { onConflict: 'id' },
  );
  if (error) throw toSafeError('Audit log sync failed', error);
}

export async function createMakerCheckerInSupabase(
  request: MakerCheckerRequest,
): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('maker_checker_requests').upsert(
    {
      id: request.id,
      merchant_id: request.merchantId,
      status: request.status,
      requested_at: request.requestedAt,
      data: request,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'id' },
  );
  if (error) throw toSafeError('Maker-checker save failed', error);
}

export async function updateMakerCheckerDecisionInSupabase(
  request: MakerCheckerRequest,
): Promise<void> {
  await createMakerCheckerInSupabase(request);
}

export async function upsertMerchantInSupabase(merchant: Merchant): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('merchants').upsert(
    {
      id: merchant.id,
      cif: merchant.cif,
      merchant_name_en: merchant.merchant_name_en,
      status: merchant.status,
      gateway_status: merchant.gateway_status,
      data: merchant,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'id' },
  );
  if (error) throw toSafeError('Merchant sync failed', error);
}

export async function upsertMerchantsInSupabase(
  merchants: Merchant[],
  replaceAll: boolean,
): Promise<void> {
  if (!supabase) return;
  if (replaceAll) {
    const { error: delErr } = await supabase
      .from('merchants')
      .delete()
      .gte('id', 0);
    if (delErr) throw toSafeError('Merchant replace failed', delErr);
  }
  if (merchants.length === 0) return;
  const now = new Date().toISOString();
  const rows = merchants.map((m) => ({
    id: m.id,
    cif: m.cif,
    merchant_name_en: m.merchant_name_en,
    status: m.status,
    gateway_status: m.gateway_status,
    data: m,
    updated_at: now,
  }));
  const { error } = await supabase
    .from('merchants')
    .upsert(rows, { onConflict: 'id' });
  if (error) throw toSafeError('Merchants batch sync failed', error);
}

export async function upsertOnboardingItemInSupabase(
  item: OnboardingPipelineItem,
): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('onboarding_pipeline').upsert(
    {
      id: item.id,
      merchant_id: item.merchantId,
      stage: item.stage,
      risk_rating: item.riskRating,
      data: item,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'id' },
  );
  if (error) throw toSafeError('Onboarding sync failed', error);
}

export async function upsertVelocityAlertInSupabase(
  alert: VelocityAlert,
): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('velocity_alerts').upsert(
    {
      id: alert.id,
      severity: alert.severity,
      acknowledged: alert.acknowledged,
      data: alert,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'id' },
  );
  if (error) throw toSafeError('Velocity alert sync failed', error);
}

export async function upsertSupportTicketInSupabase(
  ticket: SupportTicket,
  status?: TicketStatus,
  slaRemainingSec?: number,
): Promise<void> {
  if (!supabase) return;
  const next: SupportTicket = {
    ...ticket,
    status: status ?? ticket.status,
    slaRemainingSec: slaRemainingSec ?? ticket.slaRemainingSec,
  };
  const { error } = await supabase.from('support_tickets').upsert(
    {
      id: next.id,
      status: next.status,
      sla_remaining_sec: next.slaRemainingSec,
      data: next,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'id' },
  );
  if (error) throw toSafeError('Support ticket sync failed', error);
}

export async function upsertSupportKeyTicketInSupabase(
  ticket: SupportKeyTicket,
): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('support_key_tickets').upsert(
    {
      id: ticket.id,
      status: ticket.status,
      priority: ticket.priority,
      created_at: ticket.createdAt,
      data: ticket,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'id' },
  );
  if (error) throw toSafeError('Support key ticket sync failed', error);
}

export async function batchUpsertSupportKeyTicketsInSupabase(
  tickets: SupportKeyTicket[],
): Promise<void> {
  if (!supabase || tickets.length === 0) return;
  const now = new Date().toISOString();
  const rows = tickets.map((t) => ({
    id: t.id,
    status: t.status,
    priority: t.priority,
    created_at: t.createdAt,
    data: t,
    updated_at: now,
  }));
  const { error } = await supabase
    .from('support_key_tickets')
    .upsert(rows, { onConflict: 'id' });
  if (error) throw toSafeError('Support tickets batch sync failed', error);
}

export async function deleteSupportKeyTicketInSupabase(
  ticketId: string,
): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase
    .from('support_key_tickets')
    .delete()
    .eq('id', ticketId);
  if (error) throw toSafeError('Support ticket delete failed', error);
}

export async function upsertProjectInSupabase(
  project: ProjectInitiative,
  status?: ProjectStatus,
  progress?: number,
): Promise<void> {
  if (!supabase) return;
  const next: ProjectInitiative = {
    ...project,
    status: status ?? project.status,
    progress: progress ?? project.progress,
  };
  const { error } = await supabase.from('project_initiatives').upsert(
    {
      id: next.id,
      status: next.status,
      progress: next.progress,
      data: next,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'id' },
  );
  if (error) throw toSafeError('Project sync failed', error);
}

export async function upsertKpiUnitInSupabase(
  unit: TeamKpiUnit,
  achievedPoints?: number,
): Promise<void> {
  if (!supabase) return;
  const next: TeamKpiUnit = {
    ...unit,
    achievedPoints: achievedPoints ?? unit.achievedPoints,
  };
  const { error } = await supabase.from('team_kpi_units').upsert(
    {
      id: next.id,
      achieved_points: next.achievedPoints,
      data: next,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'id' },
  );
  if (error) throw toSafeError('KPI sync failed', error);
}

export async function saveWorkspacePreferencesInSupabase(
  preferences: WorkspacePreferences,
): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('workspace_preferences').upsert(
    {
      id: 'default',
      data: preferences,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'id' },
  );
  if (error) throw toSafeError('Preferences sync failed', error);
}

export async function resetWorkspaceInSupabase(payload: {
  merchants: Merchant[];
  requests: MakerCheckerRequest[];
  onboardingPipeline: OnboardingPipelineItem[];
  alerts: VelocityAlert[];
  tickets: SupportTicket[];
  keyTickets: SupportKeyTicket[];
  projects: ProjectInitiative[];
  kpiUnits: TeamKpiUnit[];
}): Promise<void> {
  if (!supabase) return;
  const now = new Date().toISOString();

  await upsertMerchantsInSupabase(payload.merchants, true);

  const ops = [
    supabase.from('maker_checker_requests').upsert(
      payload.requests.map((r) => ({
        id: r.id,
        merchant_id: r.merchantId,
        status: r.status,
        requested_at: r.requestedAt,
        data: r,
        updated_at: now,
      })),
      { onConflict: 'id' },
    ),
    supabase.from('onboarding_pipeline').upsert(
      payload.onboardingPipeline.map((o) => ({
        id: o.id,
        merchant_id: o.merchantId,
        stage: o.stage,
        risk_rating: o.riskRating,
        data: o,
        updated_at: now,
      })),
      { onConflict: 'id' },
    ),
    supabase.from('velocity_alerts').upsert(
      payload.alerts.map((a) => ({
        id: a.id,
        severity: a.severity,
        acknowledged: a.acknowledged,
        data: a,
        updated_at: now,
      })),
      { onConflict: 'id' },
    ),
    supabase.from('support_tickets').upsert(
      payload.tickets.map((t) => ({
        id: t.id,
        status: t.status,
        sla_remaining_sec: t.slaRemainingSec,
        data: t,
        updated_at: now,
      })),
      { onConflict: 'id' },
    ),
    batchUpsertSupportKeyTicketsInSupabase(payload.keyTickets),
    supabase.from('project_initiatives').upsert(
      payload.projects.map((p) => ({
        id: p.id,
        status: p.status,
        progress: p.progress,
        data: p,
        updated_at: now,
      })),
      { onConflict: 'id' },
    ),
    supabase.from('team_kpi_units').upsert(
      payload.kpiUnits.map((u) => ({
        id: u.id,
        achieved_points: u.achievedPoints,
        data: u,
        updated_at: now,
      })),
      { onConflict: 'id' },
    ),
  ];

  await Promise.all(ops);
}

export async function loadSystemUsersFromSupabase(): Promise<SystemUser[] | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('system_users')
    .select('id, username, name, role, status, email, permissions')
    .order('updated_at', { ascending: false });
  if (error || !data || data.length === 0) return null;
  return data.map((row) => ({
    id: String(row.id),
    username: String(row.username),
    name: String(row.name),
    role: String(row.role),
    status: row.status === 'Inactive' ? 'Inactive' : 'Active',
    email: String(row.email),
    permissions: Array.isArray(row.permissions)
      ? row.permissions.map(String)
      : [],
  }));
}

export async function upsertSystemUserInSupabase(user: SystemUser): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('system_users').upsert(
    {
      id: user.id,
      username: user.username,
      name: user.name,
      role: user.role,
      status: user.status,
      email: user.email,
      permissions: user.permissions,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'id' },
  );
  if (error) {
    console.warn('Supabase system_users sync failed:', error.message);
  }
}
