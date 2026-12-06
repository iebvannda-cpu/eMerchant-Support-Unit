-- eMerchant Profile & Portfolio Workspace — Supabase PostgreSQL Schema
-- Paste this entire script into Supabase -> SQL Editor -> New query, then click Run.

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

-- Enable Row Level Security (RLS) on every table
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

-- Single authenticated access policy per table (idempotent)
drop policy if exists "Authenticated access merchants" on public.merchants;
create policy "Authenticated access merchants" on public.merchants for all to authenticated using (true) with check (true);

drop policy if exists "Authenticated access maker_checker_requests" on public.maker_checker_requests;
create policy "Authenticated access maker_checker_requests" on public.maker_checker_requests for all to authenticated using (true) with check (true);

drop policy if exists "Authenticated access audit_logs" on public.audit_logs;
create policy "Authenticated access audit_logs" on public.audit_logs for all to authenticated using (true) with check (true);

drop policy if exists "Authenticated access onboarding_pipeline" on public.onboarding_pipeline;
create policy "Authenticated access onboarding_pipeline" on public.onboarding_pipeline for all to authenticated using (true) with check (true);

drop policy if exists "Authenticated access velocity_alerts" on public.velocity_alerts;
create policy "Authenticated access velocity_alerts" on public.velocity_alerts for all to authenticated using (true) with check (true);

drop policy if exists "Authenticated access support_tickets" on public.support_tickets;
create policy "Authenticated access support_tickets" on public.support_tickets for all to authenticated using (true) with check (true);

drop policy if exists "Authenticated access support_key_tickets" on public.support_key_tickets;
create policy "Authenticated access support_key_tickets" on public.support_key_tickets for all to authenticated using (true) with check (true);

drop policy if exists "Authenticated access project_initiatives" on public.project_initiatives;
create policy "Authenticated access project_initiatives" on public.project_initiatives for all to authenticated using (true) with check (true);

drop policy if exists "Authenticated access team_kpi_units" on public.team_kpi_units;
create policy "Authenticated access team_kpi_units" on public.team_kpi_units for all to authenticated using (true) with check (true);

drop policy if exists "Authenticated access system_users" on public.system_users;
create policy "Authenticated access system_users" on public.system_users for all to authenticated using (true) with check (true);

drop policy if exists "Authenticated access workspace_preferences" on public.workspace_preferences;
create policy "Authenticated access workspace_preferences" on public.workspace_preferences for all to authenticated using (true) with check (true);

-- Refresh PostgREST schema cache immediately
notify pgrst, 'reload schema';
