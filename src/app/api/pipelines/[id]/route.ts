import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireApiUser } from '@/lib/api-auth';

const updatePipelineSchema = z.object({
  name: z.string().min(2).max(120).optional(),
  description: z.string().max(500).optional(),
  is_active: z.boolean().optional(),
  schedule_cron: z.string().max(60).optional(),
  videos_per_day: z.number().int().min(1).max(20).optional(),
  require_manual_approval: z.boolean().optional(),
  aspect_ratio: z.enum(['9:16', '16:9']).optional(),
  target_duration_seconds: z.number().int().min(15).max(3600).optional(),
  agent_sequence: z.array(z.string()).optional(),
  config: z.record(z.unknown()).optional(),
});

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const ctx = await requireApiUser();
  if (!ctx.ok) return ctx.response;
  const { id } = await params;

  const body = await request.json().catch(() => null);
  const parsed = updatePipelineSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Dados inválidos', details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { data, error } = await ctx.supabase
    .from('pipelines')
    .update(parsed.data)
    .eq('id', id)
    .eq('user_id', ctx.user.id)
    .select('*, channels(id, name, platform, niche)')
    .single();

  if (error || !data) {
    return NextResponse.json({ error: error?.message || 'Esteira não encontrada.' }, { status: 404 });
  }

  return NextResponse.json({ pipeline: data });
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const ctx = await requireApiUser();
  if (!ctx.ok) return ctx.response;
  const { id } = await params;

  const { error } = await ctx.supabase
    .from('pipelines')
    .delete()
    .eq('id', id)
    .eq('user_id', ctx.user.id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ deleted: true });
}
