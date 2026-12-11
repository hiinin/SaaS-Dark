-- ============================================================
-- SaaS Dark — 004_add_gemini_provider.sql
-- Enables Google Gemini as a supported AI integration provider
-- and updates default LLM agent configs to gemini-2.5-flash.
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

-- 2. Switch existing default LLM agents from OpenAI to Google Gemini (free tier)
update public.agent_configs
set
  provider = 'gemini',
  model = 'gemini-2.5-flash'
where
  agent_key in ('researcher', 'scriptwriter', 'reviewer', 'publisher', 'analyst')
  and provider = 'openai';
