-- ============================================================
-- SaaS Dark — 002_rls_policies.sql
-- Strict Row Level Security isolation per user / organization
-- ============================================================

-- Enable RLS on every table
alter table public.organizations enable row level security;
alter table public.organization_members enable row level security;
alter table public.profiles enable row level security;
alter table public.channels enable row level security;
alter table public.channel_oauth_tokens enable row level security;
alter table public.user_integrations enable row level security;
alter table public.agent_configs enable row level security;
alter table public.pipelines enable row level security;
alter table public.productions enable row level security;
alter table public.production_logs enable row level security;
alter table public.production_assets enable row level security;
alter table public.api_usage_logs enable row level security;
alter table public.channel_analytics enable row level security;

-- Profiles
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select using (auth.uid() = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update using (auth.uid() = id) with check (auth.uid() = id);

-- Organizations
drop policy if exists "organizations_select_member" on public.organizations;
create policy "organizations_select_member" on public.organizations
  for select using (
    auth.uid() = owner_id or exists (
      select 1 from public.organization_members m
      where m.organization_id = organizations.id and m.user_id = auth.uid()
    )
  );

drop policy if exists "organizations_insert_owner" on public.organizations;
create policy "organizations_insert_owner" on public.organizations
  for insert with check (auth.uid() = owner_id);

drop policy if exists "organizations_update_owner" on public.organizations;
create policy "organizations_update_owner" on public.organizations
  for update using (auth.uid() = owner_id) with check (auth.uid() = owner_id);

-- Organization Members
drop policy if exists "org_members_select_own" on public.organization_members;
create policy "org_members_select_own" on public.organization_members
  for select using (auth.uid() = user_id);

-- Channels
drop policy if exists "channels_all_own" on public.channels;
create policy "channels_all_own" on public.channels
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Channel OAuth Tokens (strictly owner-scoped)
drop policy if exists "channel_oauth_tokens_all_own" on public.channel_oauth_tokens;
create policy "channel_oauth_tokens_all_own" on public.channel_oauth_tokens
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- User Integrations (API Keys vault)
drop policy if exists "user_integrations_all_own" on public.user_integrations;
create policy "user_integrations_all_own" on public.user_integrations
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Agent Configs
drop policy if exists "agent_configs_all_own" on public.agent_configs;
create policy "agent_configs_all_own" on public.agent_configs
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Pipelines
drop policy if exists "pipelines_all_own" on public.pipelines;
create policy "pipelines_all_own" on public.pipelines
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Productions
drop policy if exists "productions_all_own" on public.productions;
create policy "productions_all_own" on public.productions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Production Logs
drop policy if exists "production_logs_all_own" on public.production_logs;
create policy "production_logs_all_own" on public.production_logs
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Production Assets
drop policy if exists "production_assets_all_own" on public.production_assets;
create policy "production_assets_all_own" on public.production_assets
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- API Usage Logs
drop policy if exists "api_usage_logs_all_own" on public.api_usage_logs;
create policy "api_usage_logs_all_own" on public.api_usage_logs
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Channel Analytics
drop policy if exists "channel_analytics_all_own" on public.channel_analytics;
create policy "channel_analytics_all_own" on public.channel_analytics
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
