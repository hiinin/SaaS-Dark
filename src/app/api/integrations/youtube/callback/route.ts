import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { requireApiUser } from '@/lib/api-auth';
import { encryptSecret } from '@/lib/crypto';

export async function GET(request: Request) {
  const ctx = await requireApiUser();
  if (!ctx.ok) return ctx.response;

  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  const state = searchParams.get('state');
  const errorParam = searchParams.get('error');

  if (errorParam) {
    return NextResponse.redirect(`${origin}/channels?oauth_error=${encodeURIComponent(errorParam)}`);
  }

  const cookieStore = await cookies();
  const savedState = cookieStore.get('yt_oauth_state')?.value;
  cookieStore.delete('yt_oauth_state');

  if (!code || !state || !savedState || state !== savedState) {
    return NextResponse.redirect(`${origin}/channels?oauth_error=invalid_state`);
  }

  const decoded = JSON.parse(Buffer.from(state, 'base64url').toString('utf8')) as {
    channelId: string;
    userId: string;
  };

  if (decoded.userId !== ctx.user.id) {
    return NextResponse.redirect(`${origin}/channels?oauth_error=user_mismatch`);
  }

  const clientId = process.env.YOUTUBE_CLIENT_ID;
  const clientSecret = process.env.YOUTUBE_CLIENT_SECRET;
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || origin;
  const redirectUri =
    process.env.YOUTUBE_REDIRECT_URI ||
    `${appUrl.replace(/\/$/, '')}/api/integrations/youtube/callback`;

  if (!clientId || !clientSecret) {
    return NextResponse.redirect(`${origin}/channels?oauth_error=missing_server_credentials`);
  }

  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
    }),
  });

  if (!tokenRes.ok) {
    return NextResponse.redirect(`${origin}/channels?oauth_error=token_exchange_failed`);
  }

  const tokens = (await tokenRes.json()) as {
    access_token: string;
    refresh_token?: string;
    expires_in?: number;
    scope?: string;
  };

  // Fetch YouTube channel identity
  let ytChannelId: string | null = null;
  let ytChannelTitle: string | null = null;

  const ytRes = await fetch(
    'https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true',
    {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    }
  );
  if (ytRes.ok) {
    const ytData = (await ytRes.json()) as {
      items?: Array<{ id: string; snippet?: { title?: string } }>;
    };
    ytChannelId = ytData.items?.[0]?.id ?? null;
    ytChannelTitle = ytData.items?.[0]?.snippet?.title ?? null;
  }

  const { data: channelRow } = await ctx.supabase
    .from('channels')
    .select('platform')
    .eq('id', decoded.channelId)
    .eq('user_id', ctx.user.id)
    .single();

  const expiresAt = new Date(Date.now() + (tokens.expires_in ?? 3600) * 1000).toISOString();

  await ctx.supabase.from('channel_oauth_tokens').upsert(
    {
      user_id: ctx.user.id,
      channel_id: decoded.channelId,
      platform: channelRow?.platform || 'youtube',
      encrypted_access_token: encryptSecret(tokens.access_token),
      encrypted_refresh_token: tokens.refresh_token
        ? encryptSecret(tokens.refresh_token)
        : null,
      token_expires_at: expiresAt,
      scopes: tokens.scope ? tokens.scope.split(' ') : [],
      external_account_id: ytChannelId,
      external_account_name: ytChannelTitle,
    },
    { onConflict: 'channel_id,platform' }
  );

  await ctx.supabase
    .from('channels')
    .update({
      external_id: ytChannelId,
      connected_account_name: ytChannelTitle || 'Conta YouTube Conectada',
      integration_status: 'connected',
    })
    .eq('id', decoded.channelId)
    .eq('user_id', ctx.user.id);

  return NextResponse.redirect(`${origin}/channels?oauth_success=youtube`);
}
