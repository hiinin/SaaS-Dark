import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireApiUser } from '@/lib/api-auth';
import { AGENT_DEFINITIONS } from '@/lib/constants';

const updateAgentSchema = z.object({
  agent_key: z.enum([
    'researcher',
    'scriptwriter',
    'reviewer',
    'narrator',
    'visual',
    'editor',
    'publisher',
    'analyst',
  ]),
  is_enabled: z.boolean().optional(),
  provider: z.string().min(1).max(60).optional(),
  model: z.string().min(1).max(120).optional(),
  system_prompt: z.string().max(4000).optional(),
  settings: z.record(z.unknown()).optional(),
});

export async function GET() {
  const ctx = await requireApiUser();
  if (!ctx.ok) return ctx.response;

  const { data, error } = await ctx.supabase
    .from('agent_configs')
    .select('*')
    .eq('user_id', ctx.user.id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  if (!data || data.length === 0) {
    const seedRows = AGENT_DEFINITIONS.map((def) => ({
      user_id: ctx.user.id,
      agent_key: def.key,
      display_name: `${def.code} — ${def.name}`,
      is_enabled: true,
      provider: def.defaultProvider,
      model: def.defaultModel,
      system_prompt: def.defaultPrompt,
      settings: def.defaultSettings,
    }));

    const { data: inserted } = await ctx.supabase
      .from('agent_configs')
      .upsert(seedRows, { onConflict: 'user_id,agent_key' })
      .select('*');

    return NextResponse.json({ agents: inserted ?? seedRows });
  }

  return NextResponse.json({ agents: data });
}

export async function PATCH(request: Request) {
  const ctx = await requireApiUser();
  if (!ctx.ok) return ctx.response;

  const body = await request.json().catch(() => null);
  const parsed = updateAgentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Configuração inválida', details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { agent_key, ...updates } = parsed.data;
  const def = AGENT_DEFINITIONS.find((a) => a.key === agent_key)!;

  const { data, error } = await ctx.supabase
    .from('agent_configs')
    .upsert(
      {
        user_id: ctx.user.id,
        agent_key,
        display_name: `${def.code} — ${def.name}`,
        ...updates,
      },
      { onConflict: 'user_id,agent_key' }
    )
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ agent: data });
}
