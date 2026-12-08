import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { requireApiUser } from '@/lib/api-auth';

export async function GET(request: Request) {
  const ctx = await requireApiUser();
  if (!ctx.ok) return ctx.response;

  const { searchParams } = new URL(request.url);
  const channelId = searchParams.get('channel_id');
  if (!channelId) {
    return NextResponse.json({ error: 'channel_id obrigatório.' }, { status: 400 });
  }

  const clientId = process.env.YOUTUBE_CLIENT_ID;
  const appUrl =
    process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin;
  const redirectUri =
    process.env.YOUTUBE_REDIRECT_URI ||
    `${appUrl.replace(/\/$/, '')}/api/integrations/youtube/callback`;

  if (!clientId) {
    return NextResponse.json(
      {
        error:
          'YOUTUBE_CLIENT_ID não configurado no servidor. Configure as credenciais OAuth do Google Cloud Console para habilitar a conexão YouTube.',
      },
      { status: 503 }
    );
  }

  const statePayload = JSON.stringify({
    nonce: crypto.randomBytes(16).toString('hex'),
    channelId,
    userId: ctx.user.id,
  });
  const encodedState = Buffer.from(statePayload).toString('base64url');

  const cookieStore = await cookies();
  cookieStore.set('yt_oauth_state', encodedState, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 600,
    path: '/',
  });

  const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  authUrl.searchParams.set('client_id', clientId);
  authUrl.searchParams.set('redirect_uri', redirectUri);
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set(
    'scope',
    [
      'https://www.googleapis.com/auth/youtube.upload',
      'https://www.googleapis.com/auth/youtube.readonly',
      'https://www.googleapis.com/auth/yt-analytics.readonly',
    ].join(' ')
  );
  authUrl.searchParams.set('access_type', 'offline');
  authUrl.searchParams.set('prompt', 'consent');
  authUrl.searchParams.set('state', encodedState);

  return NextResponse.redirect(authUrl.toString());
}
