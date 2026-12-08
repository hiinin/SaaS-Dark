import type { TTSProvider, TTSResult } from '../types';

const ELEVENLABS_COST_PER_1K_CHARS = 0.3;

export class ElevenLabsProvider implements TTSProvider {
  public readonly name = 'elevenlabs';
  private readonly apiKey: string;

  constructor(apiKey: string) {
    this.apiKey = apiKey;
  }

  async synthesize(params: {
    text: string;
    voiceId?: string;
    modelId?: string;
    stability?: number;
    similarityBoost?: number;
    speed?: number;
  }): Promise<TTSResult> {
    const voiceId = params.voiceId || '21m00Tcm4TlvDq8ikWAM';
    const modelId = params.modelId || 'eleven_multilingual_v2';

    const response = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'xi-api-key': this.apiKey,
          Accept: 'audio/mpeg',
        },
        body: JSON.stringify({
          text: params.text,
          model_id: modelId,
          voice_settings: {
            stability: params.stability ?? 0.5,
            similarity_boost: params.similarityBoost ?? 0.75,
            speed: params.speed ?? 1.0,
          },
        }),
      }
    );

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`ElevenLabs API error (${response.status}): ${errorText.slice(0, 300)}`);
    }

    const arrayBuffer = await response.arrayBuffer();
    const audioBuffer = Buffer.from(arrayBuffer);
    const charCount = params.text.length;
    const words = params.text.trim().split(/\s+/).filter(Boolean).length;
    const estimatedDurationSeconds = Math.max(3, Math.round((words / 145) * 60));
    const estimatedCostUsd = Number(((charCount / 1000) * ELEVENLABS_COST_PER_1K_CHARS).toFixed(6));

    return {
      audioBuffer,
      mimeType: 'audio/mpeg',
      characterCount: charCount,
      estimatedDurationSeconds,
      estimatedCostUsd,
    };
  }
}

export function createTTSProvider(provider: string, apiKey: string): TTSProvider {
  switch (provider.toLowerCase()) {
    case 'elevenlabs':
    default:
      return new ElevenLabsProvider(apiKey);
  }
}
