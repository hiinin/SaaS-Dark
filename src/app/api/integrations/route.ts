import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireApiUser } from '@/lib/api-auth';
import { encryptSecret, maskSecret } from '@/lib/crypto';

const upsertIntegrationSchema = z.object({
  provider: z.enum([
    'groq',
    'gemini',
    'openai',
    'elevenlabs',
    'pexels',
    'openai_images',
    'youtube_oauth',
    'instagram_api',
    'tiktok_api',
  ]),
  api_key: z.string().min(6, 'Chave muito curta').max(500).optional(),
  config: z.record(z.unknown()).optional().default({}),
  action: z.enum(['save', 'disconnect']).optional().default('save'),
});

export async function GET() {
  const ctx = await requireApiUser();
  if (!ctx.ok) return ctx.response;

  const { data, error } = await ctx.supabase
    .from('user_integrations')
    .select('id, provider, status, key_hint, config, last_tested_at, updated_at')
    .eq('user_id', ctx.user.id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({
    integrations: data ?? [],
    serverFallbacks: {
      groq: Boolean(process.env.GROQ_API_KEY),
      gemini: Boolean(process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY),
      openai: Boolean(process.env.OPENAI_API_KEY),
      elevenlabs: Boolean(process.env.ELEVENLABS_API_KEY),
      pexels: Boolean(process.env.PEXELS_API_KEY),
      youtubeOAuthApp: Boolean(process.env.YOUTUBE_CLIENT_ID && process.env.YOUTUBE_CLIENT_SECRET),
      fastapiWorker: Boolean(process.env.FASTAPI_BACKEND_URL),
    },
  });
}

export async function POST(request: Request) {
  const ctx = await requireApiUser();
  if (!ctx.ok) return ctx.response;

  const body = await request.json().catch(() => null);
  const parsed = upsertIntegrationSchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    const detail = firstIssue
      ? `${firstIssue.path.join('.') || 'campo'}: ${firstIssue.message}`
      : '';
    return NextResponse.json(
      {
        error: detail ? `Dados inválidos (${detail})` : 'Dados inválidos',
        details: parsed.error.flatten(),
      },
      { status: 400 }
    );
  }

  const { provider, api_key, config, action } = parsed.data;

  if (action === 'disconnect') {
    const { error } = await ctx.supabase
      .from('user_integrations')
      .upsert(
        {
          user_id: ctx.user.id,
          provider,
          status: 'disconnected',
          encrypted_api_key: null,
          key_hint: null,
          config: {},
        },
        { onConflict: 'user_id,provider' }
      );

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ disconnected: true });
  }

  if (!api_key && Object.keys(config).length === 0) {
    return NextResponse.json(
      { error: 'Informe a chave da API ou configuração para salvar.' },
      { status: 400 }
    );
  }

  const updatePayload: Record<string, unknown> = {
    user_id: ctx.user.id,
    provider,
    status: provider === 'instagram_api' || provider === 'tiktok_api' ? 'pending_approval' : 'connected',
    config,
    last_tested_at: new Date().toISOString(),
  };

  if (api_key) {
    updatePayload.encrypted_api_key = encryptSecret(api_key.trim());
    updatePayload.key_hint = maskSecret(api_key);
    if (provider === 'instagram_api' || provider === 'tiktok_api') {
      updatePayload.status = 'connected';
    }
  }

  const { data, error } = await ctx.supabase
    .from('user_integrations')
    .upsert(updatePayload, { onConflict: 'user_id,provider' })
    .select('id, provider, status, key_hint, config, last_tested_at, updated_at')
    .single();

  if (error) {
    if (
      (provider === 'groq' || provider === 'gemini') &&
      error.message.includes('user_integrations_provider_check')
    ) {
      return NextResponse.json(
        {
          error:
            provider === 'groq'
              ? 'Execute a migration supabase/migrations/005_add_groq_provider.sql no SQL Editor do Supabase para habilitar o provedor Groq no banco (ou defina GROQ_API_KEY no .env.local).'
              : 'Execute a migration supabase/migrations/004_add_gemini_provider.sql no SQL Editor do Supabase para habilitar o provedor Gemini no banco (ou defina GEMINI_API_KEY no .env.local).',
        },
        { status: 500 }
      );
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ integration: data });
}
