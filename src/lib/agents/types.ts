import type { AgentKey, PlatformType, ProductionStatus } from '@/lib/constants';

export interface LLMMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface LLMCompletionResult {
  content: string;
  inputTokens: number;
  outputTokens: number;
  model: string;
  estimatedCostUsd: number;
}

export interface LLMProvider {
  name: string;
  complete(params: {
    model: string;
    messages: LLMMessage[];
    temperature?: number;
    jsonMode?: boolean;
  }): Promise<LLMCompletionResult>;
}

export interface TTSResult {
  audioBuffer: Buffer;
  mimeType: string;
  characterCount: number;
  estimatedDurationSeconds: number;
  estimatedCostUsd: number;
}

export interface TTSProvider {
  name: string;
  synthesize(params: {
    text: string;
    voiceId?: string;
    modelId?: string;
    stability?: number;
    similarityBoost?: number;
    speed?: number;
  }): Promise<TTSResult>;
}

export interface VisualAssetCandidate {
  type: 'image' | 'stock_video';
  url: string;
  previewUrl?: string;
  width?: number;
  height?: number;
  durationSeconds?: number;
  sourceProvider: string;
  licenseInfo: string;
  attribution: string;
  query: string;
}

export interface VisualProvider {
  name: string;
  searchMedia(params: {
    query: string;
    orientation: 'portrait' | 'landscape';
    perPage?: number;
  }): Promise<VisualAssetCandidate[]>;
}

export interface ImageGenerationProvider {
  name: string;
  generateImage(params: {
    prompt: string;
    size: '1024x1792' | '1792x1024' | '1024x1024';
  }): Promise<{
    imageBuffer: Buffer;
    mimeType: string;
    estimatedCostUsd: number;
  }>;
}

export interface PublishPayload {
  channelId: string;
  platform: PlatformType;
  title: string;
  description: string;
  hashtags: string[];
  videoUrl: string;
  thumbnailUrl?: string;
  scheduledFor?: string | null;
}

export interface PublishResult {
  externalVideoId: string;
  externalVideoUrl: string;
  status: 'scheduled' | 'published';
  platformResponse: Record<string, unknown>;
}

export interface PublisherAdapter {
  platform: PlatformType;
  publish(params: {
    payload: PublishPayload;
    accessToken: string;
  }): Promise<PublishResult>;
}

export interface ProductionRecord {
  id: string;
  user_id: string;
  channel_id: string;
  pipeline_id: string | null;
  title: string;
  topic: string;
  status: ProductionStatus;
  current_agent: AgentKey | null;
  progress: number;
  aspect_ratio: '9:16' | '16:9';
  target_duration_seconds: number;
  approval_status: 'pending' | 'approved' | 'rejected';
  approval_notes: string | null;
  scheduled_for: string | null;
  published_at: string | null;
  external_video_id: string | null;
  external_video_url: string | null;
  started_at: string | null;
  completed_at: string | null;
  execution_time_seconds: number;
  error_message: string | null;
  research_data: Record<string, unknown> | null;
  script_data: Record<string, unknown> | null;
  review_data: Record<string, unknown> | null;
  narration_data: Record<string, unknown> | null;
  visual_data: Record<string, unknown> | null;
  editor_data: Record<string, unknown> | null;
  publish_data: Record<string, unknown> | null;
  estimated_cost_usd: number;
}

export interface StageResult {
  nextStatus: ProductionStatus;
  nextAgent: AgentKey | null;
  progress: number;
  message: string;
  updates: Partial<ProductionRecord>;
}
