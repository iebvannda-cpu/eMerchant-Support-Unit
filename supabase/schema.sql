-- =============================================================================
-- eMerchant Support Management System — Supabase Auth, RBAC & PostgreSQL RLS
-- Paste this entire script into Supabase -> SQL Editor -> New query, then Run.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. User Profiles & Role-Based Access Control Tables
-- -----------------------------------------------------------------------------
create table if not exists public.user_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text unique not null,
  full_name text not null default '',
  department text not null default 'Merchant Support 24/7',
  role text not null default 'Merchant Support Officer',
  approval_status text not null default 'pending'
    check (approval_status in ('pending', 'approved', 'rejected')),
  is_active boolean not null default false,
  email_verified boolean not null default false,
  individual_permissions jsonb not null default '[]'::jsonb,
  module_overrides jsonb not null default '{}'::jsonb,
  session_version integer not null default 1,
  approved_by uuid references auth.users(id) on delete set null,
  approved_at timestamptz,
  disabled_at timestamptz,
  rejection_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_user_profiles_status
  on public.user_profiles (approval_status, is_active);
create index if not exists idx_user_profiles_role
  on public.user_profiles (role);
create index if not exists idx_user_profiles_department
  on public.user_profiles (department);

create table if not exists public.module_configs (
  module_key text primary key,
  label text not null,
  description text not null default '',
  enabled boolean not null default true,
  allowed_roles jsonb not null default '[]'::jsonb,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

create table if not exists public.rbac_audit_logs (
  id text primary key,
  timestamp text not null,
  actor_id uuid references auth.users(id) on delete set null,
  actor_email text not null,
  actor_role text not null,
  action text not null,
  target_user_id text,
  target_label text not null,
  detail text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_rbac_audit_logs_created_at
  on public.rbac_audit_logs (created_at desc);

-- Seed default website modules & role access matrix (idempotent)
insert into public.module_configs (module_key, label, description, enabled, allowed_roles)
values
  ('portfolio', 'Executive Dashboard', 'High-level portfolio KPIs and operational overview', true, '["Super Admin","Deputy Head","Team Leader","Underwriting Officer","Inspection Officer","Monitoring Officer","Report Officer","Merchant Support Officer","Project Manager"]'::jsonb),
  ('users', 'Admin & User Access', 'User approvals, RBAC roles, permissions, and module control', true, '["Super Admin","Deputy Head"]'::jsonb),
  ('merchants', 'Merchant Management', 'Confidential acquiring merchant directory and profile controls', true, '["Super Admin","Deputy Head","Team Leader","Underwriting Officer","Inspection Officer","Monitoring Officer","Merchant Support Officer"]'::jsonb),
  ('onboarding', 'Merchant Underwriting', 'KYC underwriting pipeline, 6-section inspections, and Maker-Checker', true, '["Super Admin","Deputy Head","Team Leader","Underwriting Officer","Inspection Officer"]'::jsonb),
  ('settlements', 'Report & Creation', 'Merchant creation reports and operational records', true, '["Super Admin","Deputy Head","Team Leader","Report Officer","Underwriting Officer"]'::jsonb),
  ('monitoring', 'Suspicious Monitoring', 'Payment rail velocity alerts, fraud trends, and gateway freezes', true, '["Super Admin","Deputy Head","Team Leader","Monitoring Officer"]'::jsonb),
  ('support', 'Merchant Support 24/7', '24/7 merchant ticket queue and live SLA tracking', true, '["Super Admin","Deputy Head","Team Leader","Merchant Support Officer"]'::jsonb),
  ('projects', 'Project Management', 'Acquiring delivery initiatives, milestones, and risks', true, '["Super Admin","Deputy Head","Team Leader","Project Manager"]'::jsonb),
  ('kpi', 'KPI & Performance', 'Unit scorecards, Target vs Actual KPIs, and staff trends', true, '["Super Admin","Deputy Head","Team Leader","Report Officer","Project Manager"]'::jsonb),
  ('reports', 'Management Reports', 'Department summaries, SLA compliance matrices, and exports', true, '["Super Admin","Deputy Head","Team Leader","Report Officer"]'::jsonb),
  ('audit', 'Audit Logs', 'Immutable chronological audit logs for security and operations', true, '["Super Admin","Deputy Head","Team Leader","Monitoring Officer"]'::jsonb),
  ('settings', 'System Settings', 'Workspace governance settings, SLA rules, and exports', true, '["Super Admin","Deputy Head"]'::jsonb)
on conflict (module_key) do nothing;

-- -----------------------------------------------------------------------------
-- 2. Existing Operational Workspace Tables (preserved intact)
-- -----------------------------------------------------------------------------
create table if not exists public.merchants (
  id bigint primary key,
  cif text not null,
  merchant_name_en text not null,
  status text not null default 'Active',
  gateway_status text not null default 'Active',
  data jsonb not null,
  updated_at timestamptz not null default now()
);
create index if not exists idx_merchants_cif on public.merchants (cif);

create table if not exists public.maker_checker_requests (
  id text primary key,
  merchant_id bigint not null,
  status text not null default 'Pending',
  requested_at text not null,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.audit_logs (
  id text primary key,
  timestamp text not null,
  actor text not null,
  action text not null,
  target text not null,
  detail text not null,
  created_at timestamptz not null default now()
);
create index if not exists idx_audit_logs_created_at on public.audit_logs (created_at desc);

create table if not exists public.onboarding_pipeline (
  id text primary key,
  merchant_id bigint not null,
  stage text not null,
  risk_rating text not null,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.velocity_alerts (
  id text primary key,
  severity text not null,
  acknowledged boolean not null default false,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.support_tickets (
  id text primary key,
  status text not null,
  sla_remaining_sec integer not null default 0,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.support_key_tickets (
  id text primary key,
  status text not null,
  priority text not null,
  created_at text not null,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.project_initiatives (
  id text primary key,
  status text not null,
  progress integer not null default 0,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.team_kpi_units (
  id text primary key,
  achieved_points numeric not null default 0,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.system_users (
  id text primary key,
  username text unique not null,
  name text not null,
  role text not null,
  status text not null default 'Active',
  email text not null,
  permissions jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.workspace_preferences (
  id text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- 3. Security Helper Functions & Anti-Privilege-Escalation Triggers
-- -----------------------------------------------------------------------------
create or replace function public.is_approved_active_user()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.user_profiles p
    where p.id = auth.uid()
      and p.approval_status = 'approved'
      and p.is_active = true
      and p.email_verified = true
  );
$$;

create or replace function public.is_workspace_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.user_profiles p
    where p.id = auth.uid()
      and p.approval_status = 'approved'
      and p.is_active = true
      and p.email_verified = true
      and (
        p.role in ('Super Admin', 'Deputy Head')
        or p.individual_permissions ? 'manage_users'
      )
  );
$$;

create or replace function public.has_module_access(target_module text)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  prof public.user_profiles%rowtype;
  mod_cfg public.module_configs%rowtype;
  user_override text;
begin
  select * into prof
  from public.user_profiles
  where id = auth.uid();

  if not found then
    return false;
  end if;

  if prof.approval_status <> 'approved' or prof.is_active <> true or prof.email_verified <> true then
    return false;
  end if;

  if prof.role = 'Super Admin' then
    return true;
  end if;

  select * into mod_cfg
  from public.module_configs
  where module_key = target_module;

  if not found or mod_cfg.enabled <> true then
    return false;
  end if;

  user_override := prof.module_overrides ->> target_module;
  if user_override = 'deny' then
    return false;
  end if;
  if user_override = 'allow' then
    return true;
  end if;

  return coalesce(mod_cfg.allowed_roles ? prof.role, false);
end;
$$;

-- Automatically create a locked pending user_profiles record on Supabase signup.
-- Public signups ALWAYS start as pending & inactive; never trust client metadata for roles.
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  safe_name text;
begin
  safe_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    split_part(coalesce(new.email, 'operator'), '@', 1)
  );

  insert into public.user_profiles (
    id,
    email,
    full_name,
    department,
    role,
    approval_status,
    is_active,
    email_verified,
    individual_permissions,
    module_overrides
  )
  values (
    new.id,
    lower(trim(coalesce(new.email, ''))),
    safe_name,
    'Merchant Support 24/7',
    'Merchant Support Officer',
    'pending',
    false,
    (new.email_confirmed_at is not null),
    '[]'::jsonb,
    '{}'::jsonb
  )
  on conflict (id) do update
    set email = excluded.email,
        email_verified = (new.email_confirmed_at is not null),
        updated_at = now();

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

-- Sync email verification status whenever auth.users.email_confirmed_at updates
create or replace function public.sync_auth_user_verification()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.email_confirmed_at is distinct from new.email_confirmed_at then
    update public.user_profiles
    set email_verified = (new.email_confirmed_at is not null),
        updated_at = now()
    where id = new.id;
  end if;
  return new;
end;
$$;

drop trigger if exists on_auth_user_verified on auth.users;
create trigger on_auth_user_verified
  after update of email_confirmed_at on auth.users
  for each row execute function public.sync_auth_user_verification();

-- Block any non-admin from modifying their own role, department, permissions, or status
create or replace function public.prevent_self_privilege_escalation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Allow service_role / postgres migrations directly
  if auth.role() = 'service_role' or current_user in ('postgres', 'supabase_admin') then
    new.updated_at := now();
    return new;
  end if;

  if not public.is_workspace_admin() then
    if new.role is distinct from old.role
      or new.department is distinct from old.department
      or new.approval_status is distinct from old.approval_status
      or new.is_active is distinct from old.is_active
      or new.email_verified is distinct from old.email_verified
      or new.individual_permissions is distinct from old.individual_permissions
      or new.module_overrides is distinct from old.module_overrides
      or new.session_version is distinct from old.session_version
      or new.approved_by is distinct from old.approved_by
      or new.approved_at is distinct from old.approved_at
      or new.disabled_at is distinct from old.disabled_at
    then
      raise exception 'Forbidden: only workspace admins may modify roles, permissions, or approval status';
    end if;
  end if;

  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_prevent_self_privilege_escalation on public.user_profiles;
create trigger trg_prevent_self_privilege_escalation
  before update on public.user_profiles
  for each row execute function public.prevent_self_privilege_escalation();

-- -----------------------------------------------------------------------------
-- 4. Strict Row Level Security (RLS) Policies on Every Table
-- -----------------------------------------------------------------------------
alter table public.user_profiles enable row level security;
alter table public.module_configs enable row level security;
alter table public.rbac_audit_logs enable row level security;
alter table public.merchants enable row level security;
alter table public.maker_checker_requests enable row level security;
alter table public.audit_logs enable row level security;
alter table public.onboarding_pipeline enable row level security;
alter table public.velocity_alerts enable row level security;
alter table public.support_tickets enable row level security;
alter table public.support_key_tickets enable row level security;
alter table public.project_initiatives enable row level security;
alter table public.team_kpi_units enable row level security;
alter table public.system_users enable row level security;
alter table public.workspace_preferences enable row level security;

-- user_profiles: users can read own profile; admins can read & manage all profiles
drop policy if exists "Users read own profile or admins read all" on public.user_profiles;
create policy "Users read own profile or admins read all"
  on public.user_profiles for select to authenticated
  using (id = auth.uid() or public.is_workspace_admin());

drop policy if exists "Users update own display name only" on public.user_profiles;
create policy "Users update own display name only"
  on public.user_profiles for update to authenticated
  using (id = auth.uid() or public.is_workspace_admin())
  with check (id = auth.uid() or public.is_workspace_admin());

-- module_configs: approved active users read enabled flags; only admins write
drop policy if exists "Approved users read module configs" on public.module_configs;
create policy "Approved users read module configs"
  on public.module_configs for select to authenticated
  using (public.is_approved_active_user());

drop policy if exists "Admins manage module configs" on public.module_configs;
create policy "Admins manage module configs"
  on public.module_configs for all to authenticated
  using (public.is_workspace_admin())
  with check (public.is_workspace_admin());

-- rbac_audit_logs: only admins & audit module users can read; approved users/admins insert
drop policy if exists "Authorized users read rbac audit logs" on public.rbac_audit_logs;
create policy "Authorized users read rbac audit logs"
  on public.rbac_audit_logs for select to authenticated
  using (public.is_workspace_admin() or public.has_module_access('audit'));

drop policy if exists "Admins write rbac audit logs" on public.rbac_audit_logs;
create policy "Admins write rbac audit logs"
  on public.rbac_audit_logs for insert to authenticated
  with check (public.is_workspace_admin());

-- Confidential Merchant & Workspace Tables: strictly gated by approved active status & module access
drop policy if exists "Authenticated access merchants" on public.merchants;
create policy "Authenticated access merchants"
  on public.merchants for all to authenticated
  using (public.has_module_access('merchants') or public.has_module_access('portfolio'))
  with check (public.has_module_access('merchants') or public.has_module_access('onboarding'));

drop policy if exists "Authenticated access maker_checker_requests" on public.maker_checker_requests;
create policy "Authenticated access maker_checker_requests"
  on public.maker_checker_requests for all to authenticated
  using (public.has_module_access('onboarding') or public.has_module_access('merchants'))
  with check (public.has_module_access('onboarding') or public.has_module_access('merchants'));

drop policy if exists "Authenticated access audit_logs" on public.audit_logs;
create policy "Authenticated access audit_logs"
  on public.audit_logs for select to authenticated
  using (public.has_module_access('audit') or public.is_workspace_admin());

drop policy if exists "Approved users append audit_logs" on public.audit_logs;
create policy "Approved users append audit_logs"
  on public.audit_logs for insert to authenticated
  with check (public.is_approved_active_user());

drop policy if exists "Authenticated access onboarding_pipeline" on public.onboarding_pipeline;
create policy "Authenticated access onboarding_pipeline"
  on public.onboarding_pipeline for all to authenticated
  using (public.has_module_access('onboarding') or public.has_module_access('portfolio'))
  with check (public.has_module_access('onboarding'));

drop policy if exists "Authenticated access velocity_alerts" on public.velocity_alerts;
create policy "Authenticated access velocity_alerts"
  on public.velocity_alerts for all to authenticated
  using (public.has_module_access('monitoring') or public.has_module_access('portfolio'))
  with check (public.has_module_access('monitoring'));

drop policy if exists "Authenticated access support_tickets" on public.support_tickets;
create policy "Authenticated access support_tickets"
  on public.support_tickets for all to authenticated
  using (public.has_module_access('support') or public.has_module_access('portfolio'))
  with check (public.has_module_access('support'));

drop policy if exists "Authenticated access support_key_tickets" on public.support_key_tickets;
create policy "Authenticated access support_key_tickets"
  on public.support_key_tickets for all to authenticated
  using (public.has_module_access('support') or public.has_module_access('kpi') or public.has_module_access('portfolio'))
  with check (public.has_module_access('support'));

drop policy if exists "Authenticated access project_initiatives" on public.project_initiatives;
create policy "Authenticated access project_initiatives"
  on public.project_initiatives for all to authenticated
  using (public.has_module_access('projects') or public.has_module_access('portfolio'))
  with check (public.has_module_access('projects'));

drop policy if exists "Authenticated access team_kpi_units" on public.team_kpi_units;
create policy "Authenticated access team_kpi_units"
  on public.team_kpi_units for all to authenticated
  using (public.has_module_access('kpi') or public.has_module_access('reports') or public.has_module_access('portfolio'))
  with check (public.has_module_access('kpi'));

drop policy if exists "Authenticated access system_users" on public.system_users;
create policy "Authenticated access system_users"
  on public.system_users for select to authenticated
  using (public.is_workspace_admin() or public.has_module_access('users'));

drop policy if exists "Admins manage system_users" on public.system_users;
create policy "Admins manage system_users"
  on public.system_users for all to authenticated
  using (public.is_workspace_admin())
  with check (public.is_workspace_admin());

drop policy if exists "Authenticated access workspace_preferences" on public.workspace_preferences;
create policy "Authenticated access workspace_preferences"
  on public.workspace_preferences for select to authenticated
  using (public.is_approved_active_user());

drop policy if exists "Admins write workspace_preferences" on public.workspace_preferences;
create policy "Admins write workspace_preferences"
  on public.workspace_preferences for all to authenticated
  using (public.is_workspace_admin() or public.has_module_access('settings'))
  with check (public.is_workspace_admin() or public.has_module_access('settings'));

-- Refresh PostgREST schema cache immediately
notify pgrst, 'reload schema';
