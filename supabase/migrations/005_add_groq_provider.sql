-- ============================================================
-- SaaS Dark — 005_add_groq_provider.sql
-- Enables Groq (free tier, Llama 3.3 70B) as a supported AI
-- integration provider and updates default LLM agent configs.
-- ============================================================

-- 1. Update provider CHECK constraint on user_integrations
alter table public.user_integrations
  drop constraint if exists user_integrations_provider_check;

alter table public.user_integrations
  add constraint user_integrations_provider_check
  check (
    provider in (
      'groq',
      'gemini',
      'openai',
      'elevenlabs',
      'pexels',
      'openai_images',
      'youtube_oauth',
      'instagram_api',
      'tiktok_api'
    )
  );

-- 2. Switch existing default LLM agents to Groq (Llama 3.3 70B)
update public.agent_configs
set
  provider = 'groq',
  model = 'llama-3.3-70b-versatile'
where
  agent_key in ('researcher', 'scriptwriter', 'reviewer', 'publisher', 'analyst')
  and provider in ('openai', 'gemini');
