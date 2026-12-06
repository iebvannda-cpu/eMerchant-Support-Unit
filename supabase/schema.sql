-- eMerchant Profile & Portfolio Workspace — Supabase PostgreSQL Schema
-- Run this script once in your Supabase project's SQL Editor.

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

-- Enable Row Level Security (RLS) across all workspace tables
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

-- Authenticated operator access policies (customize by role/email claim as needed)
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'merchants',
    'maker_checker_requests',
    'audit_logs',
    'onboarding_pipeline',
    'velocity_alerts',
    'support_tickets',
    'support_key_tickets',
    'project_initiatives',
    'team_kpi_units',
    'system_users',
    'workspace_preferences'
  ]
  loop
    execute format('drop policy if exists "Authenticated read %I" on public.%I', tbl, tbl);
    execute format('drop policy if exists "Authenticated write %I" on public.%I', tbl, tbl);
    execute format(
      'create policy "Authenticated read %I" on public.%I for select to authenticated using (true)',
      tbl, tbl
    );
    execute format(
      'create policy "Authenticated write %I" on public.%I for all to authenticated using (true) with check (true)',
      tbl, tbl
    );
  end loop;
end $$;
