import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireApiUser } from '@/lib/api-auth';

const updateSettingsSchema = z.object({
  full_name: z.string().min(2).max(120).optional(),
  organization_name: z.string().min(2).max(120).optional(),
});

export async function GET() {
  const ctx = await requireApiUser();
  if (!ctx.ok) return ctx.response;

  const { data: profile } = await ctx.supabase
    .from('profiles')
    .select('*, organizations:default_organization_id(id, name, plan_tier)')
    .eq('id', ctx.user.id)
    .maybeSingle();

  return NextResponse.json({
    user: {
      id: ctx.user.id,
      email: ctx.user.email,
    },
    profile,
    diagnostics: {
      supabaseConfigured: true,
      fastapiWorkerConfigured: Boolean(process.env.FASTAPI_BACKEND_URL),
      youtubeOAuthConfigured: Boolean(
        process.env.YOUTUBE_CLIENT_ID && process.env.YOUTUBE_CLIENT_SECRET
      ),
    },
  });
}

export async function PATCH(request: Request) {
  const ctx = await requireApiUser();
  if (!ctx.ok) return ctx.response;

  const body = await request.json().catch(() => null);
  const parsed = updateSettingsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Dados inválidos' }, { status: 400 });
  }

  if (parsed.data.full_name) {
    await ctx.supabase
      .from('profiles')
      .update({ full_name: parsed.data.full_name })
      .eq('id', ctx.user.id);
  }

  if (parsed.data.organization_name) {
    await ctx.supabase
      .from('organizations')
      .update({ name: parsed.data.organization_name })
      .eq('owner_id', ctx.user.id);
  }

  return NextResponse.json({ updated: true });
}
