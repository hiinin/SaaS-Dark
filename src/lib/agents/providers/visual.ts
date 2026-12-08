import type {
  ImageGenerationProvider,
  VisualAssetCandidate,
  VisualProvider,
} from '../types';

export class PexelsProvider implements VisualProvider {
  public readonly name = 'pexels';
  private readonly apiKey: string;

  constructor(apiKey: string) {
    this.apiKey = apiKey;
  }

  async searchMedia(params: {
    query: string;
    orientation: 'portrait' | 'landscape';
    perPage?: number;
  }): Promise<VisualAssetCandidate[]> {
    const perPage = params.perPage ?? 4;
    const url = new URL('https://api.pexels.com/videos/search');
    url.searchParams.set('query', params.query);
    url.searchParams.set('orientation', params.orientation);
    url.searchParams.set('per_page', String(perPage));

    const response = await fetch(url.toString(), {
      headers: {
        Authorization: this.apiKey,
      },
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Pexels API error (${response.status}): ${errText.slice(0, 300)}`);
    }

    const data = (await response.json()) as {
      videos?: Array<{
        id: number;
        url: string;
        image: string;
        duration: number;
        width: number;
        height: number;
        user?: { name?: string; url?: string };
        video_files?: Array<{
          link: string;
          quality: string;
          width: number;
          height: number;
          file_type: string;
        }>;
      }>;
    };

    const results: VisualAssetCandidate[] = [];
    for (const video of data.videos ?? []) {
      const hdFile =
        video.video_files?.find((f) => f.quality === 'hd' && f.file_type === 'video/mp4') ||
        video.video_files?.[0];
      if (!hdFile) continue;

      results.push({
        type: 'stock_video',
        url: hdFile.link,
        previewUrl: video.image,
        width: hdFile.width || video.width,
        height: hdFile.height || video.height,
        durationSeconds: video.duration,
        sourceProvider: 'Pexels',
        licenseInfo: 'Pexels License (uso comercial gratuito permitido conforme termos Pexels)',
        attribution: video.user?.name
          ? `Vídeo por ${video.user.name} no Pexels (${video.url})`
          : `Pexels (${video.url})`,
        query: params.query,
      });
    }

    return results;
  }
}

export class OpenAIImageProvider implements ImageGenerationProvider {
  public readonly name = 'openai_images';
  private readonly apiKey: string;

  constructor(apiKey: string) {
    this.apiKey = apiKey;
  }

  async generateImage(params: {
    prompt: string;
    size: '1024x1792' | '1792x1024' | '1024x1024';
  }): Promise<{ imageBuffer: Buffer; mimeType: string; estimatedCostUsd: number }> {
    const response = await fetch('https://api.openai.com/v1/images/generations', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: 'dall-e-3',
        prompt: params.prompt,
        n: 1,
        size: params.size,
        response_format: 'b64_json',
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`OpenAI Image API error (${response.status}): ${errText.slice(0, 300)}`);
    }

    const data = (await response.json()) as {
      data?: Array<{ b64_json?: string }>;
    };
    const b64 = data.data?.[0]?.b64_json;
    if (!b64) {
      throw new Error('OpenAI Image API não retornou imagem base64.');
    }

    const cost = params.size === '1024x1024' ? 0.04 : 0.08;
    return {
      imageBuffer: Buffer.from(b64, 'base64'),
      mimeType: 'image/png',
      estimatedCostUsd: cost,
    };
  }
}
