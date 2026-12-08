import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireApiUser } from '@/lib/api-auth';

const createChannelSchema = z.object({
  name: z.string().min(2, 'Nome obrigatório').max(120),
  platform: z.enum(['youtube', 'youtube_shorts', 'tiktok', 'instagram_reels']),
  niche: z.string().min(2, 'Nicho obrigatório').max(120),
  description: z.string().max(1000).optional().default(''),
  language: z.string().min(2).max(20).optional().default('pt-BR'),
  target_audience: z.string().max(300).optional().default(''),
  external_id: z.string().max(160).optional().nullable(),
  publishing_frequency: z.string().max(60).optional().default('daily'),
  videos_per_day: z.number().int().min(0).max(50).optional().default(1),
  default_aspect_ratio: z.enum(['9:16', '16:9']).optional(),
  production_config: z.record(z.unknown()).optional().default({}),
});

export async function GET() {
  const ctx = await requireApiUser();
  if (!ctx.ok) return ctx.response;

  const { data, error } = await ctx.supabase
    .from('channels')
    .select('*')
    .eq('user_id', ctx.user.id)
    .order('created_at', { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ channels: data ?? [] });
}

export async function POST(request: Request) {
  const ctx = await requireApiUser();
  if (!ctx.ok) return ctx.response;

  const body = await request.json().catch(() => null);
  const parsed = createChannelSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Dados inválidos', details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const aspectRatio =
    parsed.data.default_aspect_ratio ??
    (parsed.data.platform === 'youtube' ? '16:9' : '9:16');

  const { data, error } = await ctx.supabase
    .from('channels')
    .insert({
      user_id: ctx.user.id,
      ...parsed.data,
      default_aspect_ratio: aspectRatio,
    })
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ channel: data }, { status: 201 });
}
