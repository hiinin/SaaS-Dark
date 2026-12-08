import { NextResponse } from 'next/server';
import { requireApiUser } from '@/lib/api-auth';

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const ctx = await requireApiUser();
  if (!ctx.ok) return ctx.response;
  const { id } = await params;

  const [prodRes, logsRes, assetsRes] = await Promise.all([
    ctx.supabase
      .from('productions')
      .select('*, channels(id, name, platform, niche, integration_status)')
      .eq('id', id)
      .eq('user_id', ctx.user.id)
      .single(),
    ctx.supabase
      .from('production_logs')
      .select('*')
      .eq('production_id', id)
      .eq('user_id', ctx.user.id)
      .order('created_at', { ascending: true }),
    ctx.supabase
      .from('production_assets')
      .select('*')
      .eq('production_id', id)
      .eq('user_id', ctx.user.id)
      .order('created_at', { ascending: true }),
  ]);

  if (prodRes.error || !prodRes.data) {
    return NextResponse.json({ error: 'Produção não encontrada.' }, { status: 404 });
  }

  return NextResponse.json({
    production: prodRes.data,
    logs: logsRes.data ?? [],
    assets: assetsRes.data ?? [],
  });
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const ctx = await requireApiUser();
  if (!ctx.ok) return ctx.response;
  const { id } = await params;

  const { error } = await ctx.supabase
    .from('productions')
    .delete()
    .eq('id', id)
    .eq('user_id', ctx.user.id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ deleted: true });
}
