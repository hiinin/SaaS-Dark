-- ============================================================
-- SaaS Dark — 001_initial_schema.sql
-- Idempotent database schema for multi-tenant AI Dark Channels
-- ============================================================

create extension if not exists "pgcrypto";

-- Helper trigger for updated_at timestamps
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

-- 1. Organizations (Multi-user & future plan tiers readiness)
create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text unique,
  owner_id uuid not null references auth.users(id) on delete cascade,
  plan_tier text not null default 'free' check (plan_tier in ('free', 'pro', 'agency')),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

-- 2. Organization Members
create table if not exists public.organization_members (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'owner' check (role in ('owner', 'admin', 'editor', 'viewer')),
  created_at timestamptz not null default timezone('utc', now()),
  unique (organization_id, user_id)
);

-- 3. Profiles
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text,
  avatar_url text,
  plan_tier text not null default 'free' check (plan_tier in ('free', 'pro', 'agency')),
  subscription_status text not null default 'active' check (subscription_status in ('active', 'trialing', 'past_due', 'canceled')),
  monthly_video_limit integer not null default 30,
  default_organization_id uuid references public.organizations(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

-- 4. Channels
create table if not exists public.channels (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  organization_id uuid references public.organizations(id) on delete set null,
  name text not null,
  platform text not null check (platform in ('youtube', 'youtube_shorts', 'tiktok', 'instagram_reels')),
  niche text not null,
  description text default '',
  language text not null default 'pt-BR',
  target_audience text default '',
  external_id text,
  connected_account_name text,
  integration_status text not null default 'disconnected' check (integration_status in ('disconnected', 'connected', 'pending_review', 'error')),
  publishing_frequency text not null default 'daily',
  videos_per_day integer not null default 1 check (videos_per_day >= 0 and videos_per_day <= 50),
  default_aspect_ratio text not null default '9:16' check (default_aspect_ratio in ('9:16', '16:9')),
  production_config jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

-- 5. Channel OAuth Tokens (encrypted server-side only)
create table if not exists public.channel_oauth_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  channel_id uuid not null references public.channels(id) on delete cascade,
  platform text not null check (platform in ('youtube', 'youtube_shorts', 'tiktok', 'instagram_reels')),
  encrypted_access_token text not null,
  encrypted_refresh_token text,
  token_expires_at timestamptz,
  scopes text[] not null default '{}',
  external_account_id text,
  external_account_name text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (channel_id, platform)
);

-- 6. User Integrations (API Vault — encrypted server-side only)
create table if not exists public.user_integrations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  organization_id uuid references public.organizations(id) on delete set null,
  provider text not null check (provider in ('groq', 'gemini', 'openai', 'elevenlabs', 'pexels', 'openai_images', 'youtube_oauth', 'instagram_api', 'tiktok_api')),
  status text not null default 'disconnected' check (status in ('connected', 'disconnected', 'pending_approval', 'error')),
  encrypted_api_key text,
  key_hint text,
  config jsonb not null default '{}'::jsonb,
  last_tested_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (user_id, provider)
);

-- 7. Agent Configurations (8 autonomous agents per user)
create table if not exists public.agent_configs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  organization_id uuid references public.organizations(id) on delete set null,
  agent_key text not null check (agent_key in ('researcher', 'scriptwriter', 'reviewer', 'narrator', 'visual', 'editor', 'publisher', 'analyst')),
  display_name text not null,
  is_enabled boolean not null default true,
  provider text not null default 'openai',
  model text not null default 'gpt-4o-mini',
  system_prompt text not null default '',
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (user_id, agent_key)
);

-- 8. Automation Pipelines
create table if not exists public.pipelines (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  organization_id uuid references public.organizations(id) on delete set null,
  channel_id uuid not null references public.channels(id) on delete cascade,
  name text not null,
  description text default '',
  is_active boolean not null default true,
  schedule_cron text not null default '0 9 * * *',
  videos_per_day integer not null default 1 check (videos_per_day >= 1 and videos_per_day <= 20),
  require_manual_approval boolean not null default true,
  aspect_ratio text not null default '9:16' check (aspect_ratio in ('9:16', '16:9')),
  target_duration_seconds integer not null default 60 check (target_duration_seconds >= 15 and target_duration_seconds <= 3600),
  agent_sequence jsonb not null default '["researcher","scriptwriter","reviewer","narrator","visual","editor","publisher"]'::jsonb,
  config jsonb not null default '{}'::jsonb,
  last_run_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

-- 9. Productions (11 Kanban statuses)
create table if not exists public.productions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  organization_id uuid references public.organizations(id) on delete set null,
  channel_id uuid not null references public.channels(id) on delete cascade,
  pipeline_id uuid references public.pipelines(id) on delete set null,
  title text not null default '',
  topic text not null,
  status text not null default 'queued' check (
    status in (
      'queued',
      'researching',
      'scripting',
      'reviewing',
      'narrating',
      'visuals',
      'editing',
      'awaiting_approval',
      'scheduled',
      'published',
      'failed'
    )
  ),
  current_agent text check (
    current_agent is null or current_agent in (
      'researcher', 'scriptwriter', 'reviewer', 'narrator', 'visual', 'editor', 'publisher', 'analyst'
    )
  ),
  progress integer not null default 0 check (progress >= 0 and progress <= 100),
  aspect_ratio text not null default '9:16' check (aspect_ratio in ('9:16', '16:9')),
  target_duration_seconds integer not null default 60,
  approval_status text not null default 'pending' check (approval_status in ('pending', 'approved', 'rejected')),
  approval_notes text,
  scheduled_for timestamptz,
  published_at timestamptz,
  external_video_id text,
  external_video_url text,
  started_at timestamptz,
  completed_at timestamptz,
  execution_time_seconds integer not null default 0,
  error_message text,
  research_data jsonb,
  script_data jsonb,
  review_data jsonb,
  narration_data jsonb,
  visual_data jsonb,
  editor_data jsonb,
  publish_data jsonb,
  estimated_cost_usd numeric(10, 6) not null default 0,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

-- 10. Production Logs
create table if not exists public.production_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  production_id uuid not null references public.productions(id) on delete cascade,
  agent_key text,
  level text not null default 'info' check (level in ('info', 'success', 'warning', 'error')),
  message text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now())
);

-- 11. Production Assets (Content Library)
create table if not exists public.production_assets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  organization_id uuid references public.organizations(id) on delete set null,
  production_id uuid not null references public.productions(id) on delete cascade,
  channel_id uuid not null references public.channels(id) on delete cascade,
  asset_type text not null check (asset_type in ('script', 'audio', 'image', 'stock_video', 'subtitle', 'rendered_video', 'thumbnail')),
  storage_bucket text default 'saas-dark-media',
  storage_path text,
  external_url text,
  mime_type text,
  file_size_bytes bigint,
  duration_seconds numeric(10, 2),
  source_provider text,
  license_info text,
  attribution text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now())
);

-- 12. API Usage Logs (Real Costs & Consumption)
create table if not exists public.api_usage_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  organization_id uuid references public.organizations(id) on delete set null,
  production_id uuid references public.productions(id) on delete set null,
  agent_key text,
  provider text not null,
  model text,
  operation text not null,
  input_units integer not null default 0,
  output_units integer not null default 0,
  unit_type text not null default 'tokens' check (unit_type in ('tokens', 'characters', 'images', 'requests', 'seconds')),
  estimated_cost_usd numeric(10, 6) not null default 0,
  created_at timestamptz not null default timezone('utc', now())
);

-- 13. Channel Analytics
create table if not exists public.channel_analytics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  organization_id uuid references public.organizations(id) on delete set null,
  channel_id uuid not null references public.channels(id) on delete cascade,
  production_id uuid references public.productions(id) on delete set null,
  metric_date date not null default current_date,
  views bigint not null default 0,
  likes bigint not null default 0,
  comments bigint not null default 0,
  shares bigint not null default 0,
  watch_time_minutes numeric(12, 2) not null default 0,
  avg_view_duration_seconds numeric(10, 2) not null default 0,
  retention_rate numeric(5, 2) not null default 0,
  subscribers_gained integer not null default 0,
  engagement_rate numeric(5, 2) not null default 0,
  ai_insights jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

-- Updated_at triggers
drop trigger if exists trg_organizations_updated_at on public.organizations;
create trigger trg_organizations_updated_at before update on public.organizations for each row execute function public.set_updated_at();

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at before update on public.profiles for each row execute function public.set_updated_at();

drop trigger if exists trg_channels_updated_at on public.channels;
create trigger trg_channels_updated_at before update on public.channels for each row execute function public.set_updated_at();

drop trigger if exists trg_channel_oauth_tokens_updated_at on public.channel_oauth_tokens;
create trigger trg_channel_oauth_tokens_updated_at before update on public.channel_oauth_tokens for each row execute function public.set_updated_at();

drop trigger if exists trg_user_integrations_updated_at on public.user_integrations;
create trigger trg_user_integrations_updated_at before update on public.user_integrations for each row execute function public.set_updated_at();

drop trigger if exists trg_agent_configs_updated_at on public.agent_configs;
create trigger trg_agent_configs_updated_at before update on public.agent_configs for each row execute function public.set_updated_at();

drop trigger if exists trg_pipelines_updated_at on public.pipelines;
create trigger trg_pipelines_updated_at before update on public.pipelines for each row execute function public.set_updated_at();

drop trigger if exists trg_productions_updated_at on public.productions;
create trigger trg_productions_updated_at before update on public.productions for each row execute function public.set_updated_at();

drop trigger if exists trg_channel_analytics_updated_at on public.channel_analytics;
create trigger trg_channel_analytics_updated_at before update on public.channel_analytics for each row execute function public.set_updated_at();

-- Indexes
create index if not exists idx_channels_user_id on public.channels(user_id);
create index if not exists idx_pipelines_user_id on public.pipelines(user_id);
create index if not exists idx_pipelines_channel_id on public.pipelines(channel_id);
create index if not exists idx_productions_user_status on public.productions(user_id, status);
create index if not exists idx_productions_channel_id on public.productions(channel_id);
create index if not exists idx_productions_created_at on public.productions(created_at desc);
create index if not exists idx_production_logs_prod_id on public.production_logs(production_id, created_at asc);
create index if not exists idx_production_assets_prod_id on public.production_assets(production_id);
create index if not exists idx_production_assets_user_type on public.production_assets(user_id, asset_type);
create index if not exists idx_api_usage_user_date on public.api_usage_logs(user_id, created_at desc);
create index if not exists idx_channel_analytics_user_date on public.channel_analytics(user_id, metric_date desc);

-- New User Onboarding Trigger: creates personal org, profile, and 8 default agent configs
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_org_id uuid;
  v_name text;
begin
  v_name := coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1), 'Criador Dark');

  insert into public.organizations (name, owner_id, plan_tier)
  values (v_name || ' Workspace', new.id, 'free')
  returning id into v_org_id;

  insert into public.organization_members (organization_id, user_id, role)
  values (v_org_id, new.id, 'owner')
  on conflict (organization_id, user_id) do nothing;

  insert into public.profiles (id, email, full_name, default_organization_id)
  values (new.id, new.email, v_name, v_org_id)
  on conflict (id) do nothing;

  insert into public.agent_configs (user_id, organization_id, agent_key, display_name, provider, model, system_prompt, settings)
  values
    (new.id, v_org_id, 'researcher', 'Agente 01 — Pesquisador', 'openai', 'gpt-4o-mini',
     'Você é um pesquisador especialista em canais Dark. Identifique ângulos virais, fatos verificáveis, tendências e referências sem repetir pautas.',
     '{"temperature": 0.7}'::jsonb),
    (new.id, v_org_id, 'scriptwriter', 'Agente 02 — Roteirista', 'openai', 'gpt-4o-mini',
     'Você é um roteirista de alta retenção. Crie ganchos nos primeiros 3 segundos, narrativa envolvente, ritmo dinâmico e CTA clara.',
     '{"temperature": 0.75}'::jsonb),
    (new.id, v_org_id, 'reviewer', 'Agente 03 — Revisor', 'openai', 'gpt-4o-mini',
     'Você é um editor-chefe rigoroso. Revise gramática, coerência, originalidade, riscos de direitos autorais e aprove ou peça ajustes.',
     '{"temperature": 0.2}'::jsonb),
    (new.id, v_org_id, 'narrator', 'Agente 04 — Narrador', 'elevenlabs', 'eleven_multilingual_v2',
     'Converta o roteiro aprovado em narração natural com pausas dramáticas e entonação adequada ao nicho.',
     '{"voice_id": "21m00Tcm4TlvDq8ikWAM", "stability": 0.5, "similarity_boost": 0.75, "speed": 1.0}'::jsonb),
    (new.id, v_org_id, 'visual', 'Agente 05 — Visual', 'pexels', 'pexels-stock-v1',
     'Selecione e gere mídias visuais de alta qualidade por cena, registrando sempre a fonte e licença de uso.',
     '{"prefer_stock": true, "generate_ai_images": true, "scenes_count": 5}'::jsonb),
    (new.id, v_org_id, 'editor', 'Agente 06 — Editor', 'ffmpeg', 'ffmpeg-worker-v1',
     'Sincronize narração, cenas visuais, transições, legendas queimadas e trilha autorizada via FFmpeg na proporção alvo.',
     '{"burn_subtitles": true, "fps": 30, "music_volume": 0.12}'::jsonb),
    (new.id, v_org_id, 'publisher', 'Agente 07 — Publicador', 'openai', 'gpt-4o-mini',
     'Gere títulos magnéticos, descrições SEO, hashtags e conceito de thumbnail, respeitando aprovação manual antes da publicação.',
     '{"require_manual_approval": true}'::jsonb),
    (new.id, v_org_id, 'analyst', 'Agente 08 — Analista', 'openai', 'gpt-4o-mini',
     'Analise visualizações, retenção e engajamento das publicações e proponha melhorias práticas para os próximos vídeos.',
     '{"temperature": 0.4}'::jsonb)
  on conflict (user_id, agent_key) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
