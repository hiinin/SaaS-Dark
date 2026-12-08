import type { PlatformType } from '@/lib/constants';
import type { PublishPayload, PublishResult, PublisherAdapter } from '../types';

export async function refreshYouTubeAccessToken(params: {
  refreshToken: string;
  clientId: string;
  clientSecret: string;
}): Promise<{ accessToken: string; expiresIn: number }> {
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: params.clientId,
      client_secret: params.clientSecret,
      refresh_token: params.refreshToken,
      grant_type: 'refresh_token',
    }),
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`Falha ao renovar token OAuth do YouTube: ${err.slice(0, 250)}`);
  }

  const data = (await response.json()) as { access_token: string; expires_in: number };
  return {
    accessToken: data.access_token,
    expiresIn: data.expires_in ?? 3600,
  };
}

export class YouTubePublisherAdapter implements PublisherAdapter {
  public readonly platform: PlatformType;

  constructor(platform: 'youtube' | 'youtube_shorts' = 'youtube') {
    this.platform = platform;
  }

  async publish(params: {
    payload: PublishPayload;
    accessToken: string;
  }): Promise<PublishResult> {
    const { payload, accessToken } = params;

    if (!payload.videoUrl) {
      throw new Error('Vídeo renderizado obrigatório para publicar no YouTube.');
    }

    // Download rendered video stream from signed Storage URL
    const videoRes = await fetch(payload.videoUrl);
    if (!videoRes.ok) {
      throw new Error(`Não foi possível baixar o vídeo renderizado (${videoRes.status}).`);
    }
    const videoBuffer = await videoRes.arrayBuffer();

    const metadata = {
      snippet: {
        title: payload.title.slice(0, 100),
        description: `${payload.description}\n\n${payload.hashtags.join(' ')}`.trim(),
        tags: payload.hashtags.map((h) => h.replace(/^#/, '')).slice(0, 15),
        categoryId: '22',
      },
      status: {
        privacyStatus: payload.scheduledFor ? 'private' : 'public',
        ...(payload.scheduledFor ? { publishAt: payload.scheduledFor } : {}),
        selfDeclaredMadeForKids: false,
      },
    };

    // Initiate YouTube Resumable Upload
    const initRes = await fetch(
      'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json; charset=UTF-8',
          'X-Upload-Content-Length': String(videoBuffer.byteLength),
          'X-Upload-Content-Type': 'video/mp4',
        },
        body: JSON.stringify(metadata),
      }
    );

    if (!initRes.ok) {
      const errText = await initRes.text();
      throw new Error(`YouTube Upload Init error (${initRes.status}): ${errText.slice(0, 300)}`);
    }

    const uploadUrl = initRes.headers.get('location');
    if (!uploadUrl) {
      throw new Error('YouTube API não retornou URL de upload resumable.');
    }

    const uploadRes = await fetch(uploadUrl, {
      method: 'PUT',
      headers: {
        'Content-Type': 'video/mp4',
        'Content-Length': String(videoBuffer.byteLength),
      },
      body: videoBuffer,
    });

    if (!uploadRes.ok) {
      const errText = await uploadRes.text();
      throw new Error(`YouTube Video Upload error (${uploadRes.status}): ${errText.slice(0, 300)}`);
    }

    const uploaded = (await uploadRes.json()) as { id: string };
    return {
      externalVideoId: uploaded.id,
      externalVideoUrl:
        this.platform === 'youtube_shorts'
          ? `https://www.youtube.com/shorts/${uploaded.id}`
          : `https://www.youtube.com/watch?v=${uploaded.id}`,
      status: payload.scheduledFor ? 'scheduled' : 'published',
      platformResponse: uploaded as unknown as Record<string, unknown>,
    };
  }
}

export class InstagramReelsAdapter implements PublisherAdapter {
  public readonly platform: PlatformType = 'instagram_reels';

  async publish(params: {
    payload: PublishPayload;
    accessToken: string;
  }): Promise<PublishResult> {
    const { payload, accessToken } = params;
    const igUserId = payload.channelId;

    // Step 1: Create Reels container via official Meta Graph API
    const createContainerUrl = new URL(`https://graph.facebook.com/v21.0/${igUserId}/media`);
    createContainerUrl.searchParams.set('media_type', 'REELS');
    createContainerUrl.searchParams.set('video_url', payload.videoUrl);
    createContainerUrl.searchParams.set(
      'caption',
      `${payload.title}\n\n${payload.description}\n${payload.hashtags.join(' ')}`
    );
    createContainerUrl.searchParams.set('access_token', accessToken);

    const containerRes = await fetch(createContainerUrl.toString(), { method: 'POST' });
    if (!containerRes.ok) {
      const err = await containerRes.text();
      throw new Error(
        `Instagram Graph API error (${containerRes.status}). Verifique permissões instagram_content_publish: ${err.slice(0, 250)}`
      );
    }

    const containerData = (await containerRes.json()) as { id: string };

    // Step 2: Publish container
    const publishUrl = new URL(`https://graph.facebook.com/v21.0/${igUserId}/media_publish`);
    publishUrl.searchParams.set('creation_id', containerData.id);
    publishUrl.searchParams.set('access_token', accessToken);

    const publishRes = await fetch(publishUrl.toString(), { method: 'POST' });
    if (!publishRes.ok) {
      const err = await publishRes.text();
      throw new Error(`Instagram media_publish error (${publishRes.status}): ${err.slice(0, 250)}`);
    }

    const published = (await publishRes.json()) as { id: string };
    return {
      externalVideoId: published.id,
      externalVideoUrl: `https://www.instagram.com/reel/${published.id}/`,
      status: 'published',
      platformResponse: published as unknown as Record<string, unknown>,
    };
  }
}

export class TikTokPublisherAdapter implements PublisherAdapter {
  public readonly platform: PlatformType = 'tiktok';

  async publish(params: {
    payload: PublishPayload;
    accessToken: string;
  }): Promise<PublishResult> {
    const { payload, accessToken } = params;

    const response = await fetch('https://open.tiktokapis.com/v2/post/publish/video/init/', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json; charset=UTF-8',
      },
      body: JSON.stringify({
        post_info: {
          title: `${payload.title} ${payload.hashtags.slice(0, 5).join(' ')}`.slice(0, 150),
          privacy_level: 'SELF_ONLY',
          disable_duet: false,
          disable_comment: false,
          disable_stitch: false,
        },
        source_info: {
          source: 'PULL_FROM_URL',
          video_url: payload.videoUrl,
        },
      }),
    });

    if (!response.ok) {
      const err = await response.text();
      throw new Error(
        `TikTok Content Posting API error (${response.status}). Verifique aprovação do escopo video.publish: ${err.slice(0, 250)}`
      );
    }

    const data = (await response.json()) as { data?: { publish_id?: string } };
    const publishId = data.data?.publish_id ?? '';
    return {
      externalVideoId: publishId,
      externalVideoUrl: `https://www.tiktok.com/`,
      status: 'published',
      platformResponse: data as unknown as Record<string, unknown>,
    };
  }
}

export function createPublisherAdapter(platform: PlatformType): PublisherAdapter {
  switch (platform) {
    case 'youtube':
      return new YouTubePublisherAdapter('youtube');
    case 'youtube_shorts':
      return new YouTubePublisherAdapter('youtube_shorts');
    case 'instagram_reels':
      return new InstagramReelsAdapter();
    case 'tiktok':
      return new TikTokPublisherAdapter();
  }
}
