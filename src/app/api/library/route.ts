import { NextResponse } from 'next/server';
import { requireApiUser } from '@/lib/api-auth';

export async function GET(request: Request) {
  const ctx = await requireApiUser();
  if (!ctx.ok) return ctx.response;

  const { searchParams } = new URL(request.url);
  const assetType = searchParams.get('asset_type');
  const channelId = searchParams.get('channel_id');

  let query = ctx.supabase
    .from('production_assets')
    .select('*, channels(id, name, platform), productions(id, title, topic, status)')
    .eq('user_id', ctx.user.id)
    .order('created_at', { ascending: false })
    .limit(100);

  if (assetType) query = query.eq('asset_type', assetType);
  if (channelId) query = query.eq('channel_id', channelId);

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ assets: data ?? [] });
}
