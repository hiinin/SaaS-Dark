import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireApiUser } from '@/lib/api-auth';

const createProductionSchema = z.object({
  channel_id: z.string().uuid('Canal inválido'),
  pipeline_id: z.string().uuid().optional().nullable(),
  topic: z.string().min(3, 'Informe um tema ou pauta').max(500),
  title: z.string().max(180).optional(),
  aspect_ratio: z.enum(['9:16', '16:9']).optional(),
  target_duration_seconds: z.number().int().min(15).max(3600).optional().default(60),
});

export async function GET(request: Request) {
  const ctx = await requireApiUser();
  if (!ctx.ok) return ctx.response;

  const { searchParams } = new URL(request.url);
  const channelId = searchParams.get('channel_id');
  const status = searchParams.get('status');

  let query = ctx.supabase
    .from('productions')
    .select(
      `
      *,
      channels (
        id,
        name,
        platform,
        niche,
        integration_status
      )
    `
    )
    .eq('user_id', ctx.user.id)
    .order('created_at', { ascending: false });

  if (channelId) query = query.eq('channel_id', channelId);
  if (status) query = query.eq('status', status);

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ productions: data ?? [] });
}

export async function POST(request: Request) {
  const ctx = await requireApiUser();
  if (!ctx.ok) return ctx.response;

  const body = await request.json().catch(() => null);
  const parsed = createProductionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Dados inválidos', details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { data: channel } = await ctx.supabase
    .from('channels')
    .select('id, default_aspect_ratio')
    .eq('id', parsed.data.channel_id)
    .eq('user_id', ctx.user.id)
    .single();

  if (!channel) {
    return NextResponse.json({ error: 'Canal não encontrado.' }, { status: 404 });
  }

  const aspectRatio = parsed.data.aspect_ratio ?? channel.default_aspect_ratio ?? '9:16';

  const { data: production, error } = await ctx.supabase
    .from('productions')
    .insert({
      user_id: ctx.user.id,
      channel_id: channel.id,
      pipeline_id: parsed.data.pipeline_id ?? null,
      title: parsed.data.title || parsed.data.topic,
      topic: parsed.data.topic,
      status: 'queued',
      progress: 5,
      aspect_ratio: aspectRatio,
      target_duration_seconds: parsed.data.target_duration_seconds,
      approval_status: 'pending',
    })
    .select('*, channels(id, name, platform, niche, integration_status)')
    .single();

  if (error || !production) {
    return NextResponse.json({ error: error?.message || 'Erro ao criar produção.' }, { status: 500 });
  }

  await ctx.supabase.from('production_logs').insert({
    user_id: ctx.user.id,
    production_id: production.id,
    agent_key: null,
    level: 'info',
    message: 'Produção criada e adicionada na fila da esteira.',
  });

  return NextResponse.json({ production }, { status: 201 });
}
