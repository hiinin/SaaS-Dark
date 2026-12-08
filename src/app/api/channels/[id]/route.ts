import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireApiUser } from '@/lib/api-auth';

const updateChannelSchema = z.object({
  name: z.string().min(2).max(120).optional(),
  platform: z.enum(['youtube', 'youtube_shorts', 'tiktok', 'instagram_reels']).optional(),
  niche: z.string().min(2).max(120).optional(),
  description: z.string().max(1000).optional(),
  language: z.string().min(2).max(20).optional(),
  target_audience: z.string().max(300).optional(),
  external_id: z.string().max(160).nullable().optional(),
  publishing_frequency: z.string().max(60).optional(),
  videos_per_day: z.number().int().min(0).max(50).optional(),
  default_aspect_ratio: z.enum(['9:16', '16:9']).optional(),
  production_config: z.record(z.unknown()).optional(),
});

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const ctx = await requireApiUser();
  if (!ctx.ok) return ctx.response;
  const { id } = await params;

  const [channelRes, productionsRes] = await Promise.all([
    ctx.supabase
      .from('channels')
      .select('*')
      .eq('id', id)
      .eq('user_id', ctx.user.id)
      .single(),
    ctx.supabase
      .from('productions')
      .select('id, title, topic, status, progress, created_at, published_at, estimated_cost_usd')
      .eq('channel_id', id)
      .eq('user_id', ctx.user.id)
      .order('created_at', { ascending: false })
      .limit(25),
  ]);

  if (channelRes.error || !channelRes.data) {
    return NextResponse.json({ error: 'Canal não encontrado.' }, { status: 404 });
  }

  return NextResponse.json({
    channel: channelRes.data,
    history: productionsRes.data ?? [],
  });
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const ctx = await requireApiUser();
  if (!ctx.ok) return ctx.response;
  const { id } = await params;

  const body = await request.json().catch(() => null);
  const parsed = updateChannelSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Dados inválidos', details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { data, error } = await ctx.supabase
    .from('channels')
    .update(parsed.data)
    .eq('id', id)
    .eq('user_id', ctx.user.id)
    .select()
    .single();

  if (error || !data) {
    return NextResponse.json({ error: error?.message || 'Canal não encontrado.' }, { status: 404 });
  }

  return NextResponse.json({ channel: data });
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const ctx = await requireApiUser();
  if (!ctx.ok) return ctx.response;
  const { id } = await params;

  const { error } = await ctx.supabase
    .from('channels')
    .delete()
    .eq('id', id)
    .eq('user_id', ctx.user.id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ deleted: true });
}
