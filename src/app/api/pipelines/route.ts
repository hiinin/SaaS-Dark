import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireApiUser } from '@/lib/api-auth';

const pipelineSchema = z.object({
  channel_id: z.string().uuid('Canal inválido'),
  name: z.string().min(2).max(120),
  description: z.string().max(500).optional().default(''),
  is_active: z.boolean().optional().default(true),
  schedule_cron: z.string().max(60).optional().default('0 9 * * *'),
  videos_per_day: z.number().int().min(1).max(20).optional().default(1),
  require_manual_approval: z.boolean().optional().default(true),
  aspect_ratio: z.enum(['9:16', '16:9']).optional().default('9:16'),
  target_duration_seconds: z.number().int().min(15).max(3600).optional().default(60),
  agent_sequence: z.array(z.string()).optional(),
  config: z.record(z.unknown()).optional().default({}),
});

export async function GET() {
  const ctx = await requireApiUser();
  if (!ctx.ok) return ctx.response;

  const { data, error } = await ctx.supabase
    .from('pipelines')
    .select('*, channels(id, name, platform, niche)')
    .eq('user_id', ctx.user.id)
    .order('created_at', { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ pipelines: data ?? [] });
}

export async function POST(request: Request) {
  const ctx = await requireApiUser();
  if (!ctx.ok) return ctx.response;

  const body = await request.json().catch(() => null);
  const parsed = pipelineSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Dados inválidos', details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { data, error } = await ctx.supabase
    .from('pipelines')
    .insert({
      user_id: ctx.user.id,
      ...parsed.data,
    })
    .select('*, channels(id, name, platform, niche)')
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ pipeline: data }, { status: 201 });
}
