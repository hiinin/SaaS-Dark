import type { SupabaseClient } from '@supabase/supabase-js';
import { AGENT_MAP, type AgentKey, type PlatformType, type ProductionStatus } from '@/lib/constants';
import { decryptSecret } from '@/lib/crypto';
import { safeJsonParse } from '@/lib/utils';
import { createLLMProvider, DEFAULT_GEMINI_MODEL, DEFAULT_GROQ_MODEL } from './providers/llm';
import { createTTSProvider } from './providers/tts';
import { OpenAIImageProvider, PexelsProvider } from './providers/visual';
import { createPublisherAdapter, refreshYouTubeAccessToken } from './providers/publisher';
import type { LLMCompletionResult, LLMMessage, ProductionRecord, StageResult } from './types';

interface ChannelRow {
  id: string;
  user_id: string;
  name: string;
  platform: PlatformType;
  niche: string;
  description: string;
  language: string;
  target_audience: string;
  external_id: string | null;
  default_aspect_ratio: '9:16' | '16:9';
}

interface AgentConfigRow {
  agent_key: AgentKey;
  provider: string;
  model: string;
  system_prompt: string;
  settings: Record<string, unknown>;
  is_enabled: boolean;
}

const NEXT_STAGE_BY_STATUS: Partial<Record<ProductionStatus, AgentKey>> = {
  queued: 'researcher',
  researching: 'scriptwriter',
  scripting: 'reviewer',
  reviewing: 'narrator',
  narrating: 'visual',
  visuals: 'editor',
  editing: 'publisher',
};

async function logActivity(
  supabase: SupabaseClient,
  params: {
    userId: string;
    productionId: string;
    agentKey: AgentKey | null;
    level: 'info' | 'success' | 'warning' | 'error';
    message: string;
    metadata?: Record<string, unknown>;
  }
) {
  await supabase.from('production_logs').insert({
    user_id: params.userId,
    production_id: params.productionId,
    agent_key: params.agentKey,
    level: params.level,
    message: params.message,
    metadata: params.metadata ?? {},
  });
}

async function recordUsage(
  supabase: SupabaseClient,
  params: {
    userId: string;
    productionId: string;
    agentKey: AgentKey;
    provider: string;
    model: string;
    operation: string;
    inputUnits: number;
    outputUnits: number;
    unitType: 'tokens' | 'characters' | 'images' | 'requests' | 'seconds';
    estimatedCostUsd: number;
  }
) {
  await supabase.from('api_usage_logs').insert({
    user_id: params.userId,
    production_id: params.productionId,
    agent_key: params.agentKey,
    provider: params.provider,
    model: params.model,
    operation: params.operation,
    input_units: params.inputUnits,
    output_units: params.outputUnits,
    unit_type: params.unitType,
    estimated_cost_usd: params.estimatedCostUsd,
  });

  const { data: prod } = await supabase
    .from('productions')
    .select('estimated_cost_usd')
    .eq('id', params.productionId)
    .single();

  const currentCost = Number(prod?.estimated_cost_usd ?? 0);
  await supabase
    .from('productions')
    .update({
      estimated_cost_usd: Number((currentCost + params.estimatedCostUsd).toFixed(6)),
    })
    .eq('id', params.productionId);
}

async function resolveProviderApiKey(
  supabase: SupabaseClient,
  userId: string,
  provider: string
): Promise<string | null> {
  const { data } = await supabase
    .from('user_integrations')
    .select('encrypted_api_key, status')
    .eq('user_id', userId)
    .eq('provider', provider)
    .maybeSingle();

  if (data?.encrypted_api_key && data.status !== 'disconnected') {
    try {
      return decryptSecret(data.encrypted_api_key);
    } catch {
      // Fall through to env fallback
    }
  }

  switch (provider) {
    case 'groq':
      return process.env.GROQ_API_KEY || null;
    case 'gemini':
      return process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || null;
    case 'openai':
    case 'openai_images':
      return process.env.OPENAI_API_KEY || null;
    case 'elevenlabs':
      return process.env.ELEVENLABS_API_KEY || null;
    case 'pexels':
      return process.env.PEXELS_API_KEY || null;
    default:
      return null;
  }
}

type SupportedLLMProvider = 'groq' | 'gemini' | 'openai';

function resolveModelForProvider(provider: SupportedLLMProvider, configuredModel: string): string {
  const model = configuredModel?.trim() || '';
  if (provider === 'groq') {
    return model && !model.startsWith('gpt-') && !model.startsWith('gemini-')
      ? model
      : DEFAULT_GROQ_MODEL;
  }
  if (provider === 'gemini') {
    return model.startsWith('gemini-') ? model : DEFAULT_GEMINI_MODEL;
  }
  return model.startsWith('gpt-') ? model : 'gpt-4o-mini';
}

async function runLLMWithFallback(
  supabase: SupabaseClient,
  userId: string,
  config: AgentConfigRow,
  params: {
    messages: LLMMessage[];
    temperature?: number;
    jsonMode?: boolean;
  }
): Promise<{ providerName: string; completion: LLMCompletionResult }> {
  const [groqKey, geminiKey, openaiKey] = await Promise.all([
    resolveProviderApiKey(supabase, userId, 'groq'),
    resolveProviderApiKey(supabase, userId, 'gemini'),
    resolveProviderApiKey(supabase, userId, 'openai'),
  ]);

  const keysByProvider: Record<SupportedLLMProvider, string | null> = {
    groq: groqKey,
    gemini: geminiKey,
    openai: openaiKey,
  };

  const preferredRaw = config.provider.toLowerCase();
  const preferred: SupportedLLMProvider =
    preferredRaw === 'groq' || preferredRaw === 'gemini' || preferredRaw === 'openai'
      ? preferredRaw
      : 'groq';

  const order: SupportedLLMProvider[] = [
    preferred,
    ...(['groq', 'gemini', 'openai'] as SupportedLLMProvider[]).filter((p) => p !== preferred),
  ];

  const available = order.filter((p) => Boolean(keysByProvider[p]));

  if (available.length === 0) {
    throw new Error(
      'Nenhuma chave de IA (Groq, Google Gemini ou OpenAI) configurada. Adicione em Integrações ou defina GROQ_API_KEY / GEMINI_API_KEY / OPENAI_API_KEY.'
    );
  }

  let lastError: unknown = null;

  for (let i = 0; i < available.length; i += 1) {
    const provider = available[i];
    const apiKey = keysByProvider[provider]!;
    const llm = createLLMProvider(provider, apiKey);
    const model = resolveModelForProvider(provider, config.model);

    try {
      const completion = await llm.complete({ model, ...params });
      return { providerName: llm.name, completion };
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : '';
      const canFallback =
        i < available.length - 1 &&
        (msg.includes('(401)') ||
          msg.includes('(403)') ||
          msg.includes('(429)') ||
          msg.includes('insufficient_quota') ||
          msg.includes('credit_balance_exhausted') ||
          msg.includes('PERMISSION_DENIED') ||
          msg.includes('has not been used in project'));

      if (!canFallback) {
        throw err;
      }
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error('Falha ao executar chamada no provedor de IA.');
}

async function getAgentConfig(
  supabase: SupabaseClient,
  userId: string,
  agentKey: AgentKey
): Promise<AgentConfigRow> {
  const { data } = await supabase
    .from('agent_configs')
    .select('agent_key, provider, model, system_prompt, settings, is_enabled')
    .eq('user_id', userId)
    .eq('agent_key', agentKey)
    .maybeSingle();

  if (data) {
    return data as AgentConfigRow;
  }

  const fallback = AGENT_MAP[agentKey];
  return {
    agent_key: agentKey,
    provider: fallback.defaultProvider,
    model: fallback.defaultModel,
    system_prompt: fallback.defaultPrompt,
    settings: fallback.defaultSettings,
    is_enabled: true,
  };
}

export async function executeNextStage(
  supabase: SupabaseClient,
  productionId: string,
  userId: string
): Promise<StageResult> {
  const { data: prod, error: prodErr } = await supabase
    .from('productions')
    .select('*')
    .eq('id', productionId)
    .eq('user_id', userId)
    .single();

  if (prodErr || !prod) {
    throw new Error('Produção não encontrada.');
  }

  const production = prod as ProductionRecord;
  const { data: channelData, error: chErr } = await supabase
    .from('channels')
    .select('*')
    .eq('id', production.channel_id)
    .eq('user_id', userId)
    .single();

  if (chErr || !channelData) {
    throw new Error('Canal vinculado à produção não encontrado.');
  }
  const channel = channelData as ChannelRow;

  // Determine which agent runs next
  let targetAgent: AgentKey | undefined = NEXT_STAGE_BY_STATUS[production.status];
  if (production.status === 'failed') {
    targetAgent = production.current_agent ?? 'researcher';
  }

  if (!targetAgent) {
    throw new Error(
      `A produção está em "${production.status}". Utilize os controles de aprovação ou publicação.`
    );
  }

  const startedAt = production.started_at || new Date().toISOString();
  const stageStartedMs = Date.now();

  try {
    let result: StageResult;

    switch (targetAgent) {
      case 'researcher':
        result = await runResearcherAgent(supabase, production, channel, userId);
        break;
      case 'scriptwriter':
        result = await runScriptwriterAgent(supabase, production, channel, userId);
        break;
      case 'reviewer':
        result = await runReviewerAgent(supabase, production, channel, userId);
        break;
      case 'narrator':
        result = await runNarratorAgent(supabase, production, userId);
        break;
      case 'visual':
        result = await runVisualAgent(supabase, production, channel, userId);
        break;
      case 'editor':
        result = await runEditorAgent(supabase, production, userId);
        break;
      case 'publisher':
        result = await runPublisherPrepAgent(supabase, production, channel, userId);
        break;
      default:
        throw new Error(`Agente ${targetAgent} não faz parte da esteira sequencial.`);
    }

    const elapsedSec = Math.max(1, Math.round((Date.now() - stageStartedMs) / 1000));
    await supabase
      .from('productions')
      .update({
        ...result.updates,
        status: result.nextStatus,
        current_agent: result.nextAgent,
        progress: result.progress,
        started_at: startedAt,
        error_message: null,
        execution_time_seconds: (production.execution_time_seconds || 0) + elapsedSec,
      })
      .eq('id', production.id)
      .eq('user_id', userId);

    return result;
  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : 'Erro inesperado durante processamento.';
    await supabase
      .from('productions')
      .update({
        status: 'failed',
        current_agent: targetAgent,
        error_message: errorMsg,
      })
      .eq('id', production.id)
      .eq('user_id', userId);

    await logActivity(supabase, {
      userId,
      productionId: production.id,
      agentKey: targetAgent,
      level: 'error',
      message: `Falha no ${AGENT_MAP[targetAgent].code} (${AGENT_MAP[targetAgent].name}): ${errorMsg}`,
    });

    throw err;
  }
}

async function runResearcherAgent(
  supabase: SupabaseClient,
  production: ProductionRecord,
  channel: ChannelRow,
  userId: string
): Promise<StageResult> {
  await supabase
    .from('productions')
    .update({ status: 'researching', current_agent: 'researcher', progress: 14 })
    .eq('id', production.id);

  await logActivity(supabase, {
    userId,
    productionId: production.id,
    agentKey: 'researcher',
    level: 'info',
    message: 'Agente 01 (Pesquisador) iniciou levantamento de pauta, tendências e referências.',
  });

  const config = await getAgentConfig(supabase, userId, 'researcher');

  // Fetch recent production topics on the same channel to avoid repetition
  const { data: recent } = await supabase
    .from('productions')
    .select('topic, title')
    .eq('channel_id', channel.id)
    .neq('id', production.id)
    .order('created_at', { ascending: false })
    .limit(10);

  const recentList = (recent ?? []).map((r) => r.title || r.topic).filter(Boolean);

  const { providerName, completion } = await runLLMWithFallback(supabase, userId, config, {
    temperature: Number(config.settings?.temperature ?? 0.7),
    jsonMode: true,
    messages: [
      { role: 'system', content: config.system_prompt },
      {
        role: 'user',
        content: JSON.stringify({
          task: 'Pesquisa completa para vídeo Dark',
          channel: {
            name: channel.name,
            platform: channel.platform,
            niche: channel.niche,
            language: channel.language,
            target_audience: channel.target_audience,
          },
          requested_topic: production.topic,
          avoid_repeated_topics: recentList,
          output_schema: {
            suggested_title: 'string',
            angle: 'string',
            hook_idea: 'string',
            key_facts: ['string'],
            trends: ['string'],
            references: ['string'],
            target_keywords: ['string'],
          },
        }),
      },
    ],
  });

  const parsed = safeJsonParse<Record<string, unknown>>(completion.content, {
    suggested_title: production.topic,
    raw: completion.content,
  });

  await recordUsage(supabase, {
    userId,
    productionId: production.id,
    agentKey: 'researcher',
    provider: providerName,
    model: completion.model,
    operation: 'topic_research',
    inputUnits: completion.inputTokens,
    outputUnits: completion.outputTokens,
    unitType: 'tokens',
    estimatedCostUsd: completion.estimatedCostUsd,
  });

  await logActivity(supabase, {
    userId,
    productionId: production.id,
    agentKey: 'researcher',
    level: 'success',
    message: `Pesquisa concluída (${completion.inputTokens + completion.outputTokens} tokens). Avançando para roteiro.`,
  });

  return {
    nextStatus: 'scripting',
    nextAgent: 'scriptwriter',
    progress: 26,
    message: 'Pesquisa concluída com sucesso.',
    updates: {
      title: String(parsed.suggested_title || production.title || production.topic),
      research_data: parsed,
    },
  };
}

async function runScriptwriterAgent(
  supabase: SupabaseClient,
  production: ProductionRecord,
  channel: ChannelRow,
  userId: string
): Promise<StageResult> {
  await supabase
    .from('productions')
    .update({ status: 'scripting', current_agent: 'scriptwriter', progress: 30 })
    .eq('id', production.id);

  await logActivity(supabase, {
    userId,
    productionId: production.id,
    agentKey: 'scriptwriter',
    level: 'info',
    message: 'Agente 02 (Roteirista) estruturando gancho, narrativa, cenas e CTA.',
  });

  const config = await getAgentConfig(supabase, userId, 'scriptwriter');

  const { providerName, completion } = await runLLMWithFallback(supabase, userId, config, {
    temperature: Number(config.settings?.temperature ?? 0.75),
    jsonMode: true,
    messages: [
      { role: 'system', content: config.system_prompt },
      {
        role: 'user',
        content: JSON.stringify({
          task: 'Escrever roteiro completo pronto para narração e edição',
          aspect_ratio: production.aspect_ratio,
          target_duration_seconds: production.target_duration_seconds,
          language: channel.language,
          platform: channel.platform,
          research_data: production.research_data,
          revision_notes: production.approval_notes,
          output_schema: {
            hook: 'string',
            introduction: 'string',
            development: 'string',
            climax_or_twist: 'string',
            cta: 'string',
            full_narration_text: 'string (texto limpo, sem marcações de cena, pronto para TTS)',
            scenes: [
              {
                scene_index: 1,
                narration_segment: 'string',
                visual_query_en: 'string (termo em inglês para buscar stock video na Pexels)',
                ai_image_prompt: 'string (prompt detalhado caso gere imagem por IA)',
                duration_seconds: 8,
              },
            ],
          },
        }),
      },
    ],
  });

  const scriptData = safeJsonParse<Record<string, unknown>>(completion.content, {
    full_narration_text: completion.content,
  });

  // Save script file in Supabase Storage
  const scriptPath = `${userId}/${production.id}/script.json`;
  await supabase.storage
    .from('saas-dark-media')
    .upload(scriptPath, JSON.stringify(scriptData, null, 2), {
      contentType: 'application/json',
      upsert: true,
    });

  await supabase.from('production_assets').insert({
    user_id: userId,
    production_id: production.id,
    channel_id: channel.id,
    asset_type: 'script',
    storage_path: scriptPath,
    mime_type: 'application/json',
    source_provider: providerName,
    license_info: 'Conteúdo original gerado para o canal',
    metadata: { model: completion.model },
  });

  await recordUsage(supabase, {
    userId,
    productionId: production.id,
    agentKey: 'scriptwriter',
    provider: providerName,
    model: completion.model,
    operation: 'script_generation',
    inputUnits: completion.inputTokens,
    outputUnits: completion.outputTokens,
    unitType: 'tokens',
    estimatedCostUsd: completion.estimatedCostUsd,
  });

  await logActivity(supabase, {
    userId,
    productionId: production.id,
    agentKey: 'scriptwriter',
    level: 'success',
    message: 'Roteiro estruturado e salvo na Biblioteca de Conteúdos.',
  });

  return {
    nextStatus: 'reviewing',
    nextAgent: 'reviewer',
    progress: 42,
    message: 'Roteiro criado com sucesso.',
    updates: {
      script_data: scriptData,
    },
  };
}

async function runReviewerAgent(
  supabase: SupabaseClient,
  production: ProductionRecord,
  channel: ChannelRow,
  userId: string
): Promise<StageResult> {
  await supabase
    .from('productions')
    .update({ status: 'reviewing', current_agent: 'reviewer', progress: 45 })
    .eq('id', production.id);

  await logActivity(supabase, {
    userId,
    productionId: production.id,
    agentKey: 'reviewer',
    level: 'info',
    message: 'Agente 03 (Revisor) analisando gramática, coerência, originalidade e direitos autorais.',
  });

  const config = await getAgentConfig(supabase, userId, 'reviewer');

  const { providerName, completion } = await runLLMWithFallback(supabase, userId, config, {
    temperature: Number(config.settings?.temperature ?? 0.2),
    jsonMode: true,
    messages: [
      { role: 'system', content: config.system_prompt },
      {
        role: 'user',
        content: JSON.stringify({
          task: 'Revisão editorial e conformidade',
          language: channel.language,
          script_data: production.script_data,
          research_data: production.research_data,
          output_schema: {
            approved: true,
            score: '0-100',
            grammar_notes: ['string'],
            fact_check_notes: ['string'],
            copyright_risk: 'low | medium | high',
            improvements_applied: ['string'],
            revised_narration_text: 'string (texto revisado final pronto para narração)',
          },
        }),
      },
    ],
  });

  const reviewData = safeJsonParse<Record<string, unknown>>(completion.content, {
    approved: true,
    score: 90,
  });

  await recordUsage(supabase, {
    userId,
    productionId: production.id,
    agentKey: 'reviewer',
    provider: providerName,
    model: completion.model,
    operation: 'script_review',
    inputUnits: completion.inputTokens,
    outputUnits: completion.outputTokens,
    unitType: 'tokens',
    estimatedCostUsd: completion.estimatedCostUsd,
  });

  const approved = reviewData.approved !== false;

  await logActivity(supabase, {
    userId,
    productionId: production.id,
    agentKey: 'reviewer',
    level: approved ? 'success' : 'warning',
    message: approved
      ? `Roteiro aprovado pelo Revisor (nota ${String(reviewData.score ?? 90)}/100).`
      : 'Revisor solicitou ajustes no roteiro. Retornando para etapa de roteiro.',
  });

  return {
    nextStatus: approved ? 'narrating' : 'scripting',
    nextAgent: approved ? 'narrator' : 'scriptwriter',
    progress: approved ? 55 : 28,
    message: approved ? 'Roteiro aprovado.' : 'Ajustes solicitados pelo Revisor.',
    updates: {
      review_data: reviewData,
    },
  };
}

async function runNarratorAgent(
  supabase: SupabaseClient,
  production: ProductionRecord,
  userId: string
): Promise<StageResult> {
  await supabase
    .from('productions')
    .update({ status: 'narrating', current_agent: 'narrator', progress: 58 })
    .eq('id', production.id);

  await logActivity(supabase, {
    userId,
    productionId: production.id,
    agentKey: 'narrator',
    level: 'info',
    message: 'Agente 04 (Narrador) sintetizando narração em áudio via ElevenLabs.',
  });

  const apiKey = await resolveProviderApiKey(supabase, userId, 'elevenlabs');
  if (!apiKey) {
    throw new Error(
      'Chave da ElevenLabs não configurada. Adicione em Integrações ou defina ELEVENLABS_API_KEY.'
    );
  }

  const config = await getAgentConfig(supabase, userId, 'narrator');
  const tts = createTTSProvider(config.provider, apiKey);

  const narrationText = String(
    production.review_data?.revised_narration_text ||
      production.script_data?.full_narration_text ||
      production.topic
  );

  const result = await tts.synthesize({
    text: narrationText,
    voiceId: String(config.settings?.voice_id ?? '21m00Tcm4TlvDq8ikWAM'),
    modelId: config.model || 'eleven_multilingual_v2',
    stability: Number(config.settings?.stability ?? 0.5),
    similarityBoost: Number(config.settings?.similarity_boost ?? 0.75),
    speed: Number(config.settings?.speed ?? 1.0),
  });

  const audioPath = `${userId}/${production.id}/narration.mp3`;
  const { error: uploadErr } = await supabase.storage
    .from('saas-dark-media')
    .upload(audioPath, result.audioBuffer, {
      contentType: result.mimeType,
      upsert: true,
    });

  if (uploadErr) {
    throw new Error(`Falha ao salvar áudio no Storage: ${uploadErr.message}`);
  }

  const { data: signed } = await supabase.storage
    .from('saas-dark-media')
    .createSignedUrl(audioPath, 60 * 60 * 24 * 7);

  await supabase.from('production_assets').insert({
    user_id: userId,
    production_id: production.id,
    channel_id: production.channel_id,
    asset_type: 'audio',
    storage_path: audioPath,
    external_url: signed?.signedUrl ?? null,
    mime_type: result.mimeType,
    file_size_bytes: result.audioBuffer.byteLength,
    duration_seconds: result.estimatedDurationSeconds,
    source_provider: tts.name,
    license_info: 'Áudio neural gerado via ElevenLabs API',
    metadata: { voice_id: config.settings?.voice_id, characters: result.characterCount },
  });

  await recordUsage(supabase, {
    userId,
    productionId: production.id,
    agentKey: 'narrator',
    provider: tts.name,
    model: config.model,
    operation: 'text_to_speech',
    inputUnits: result.characterCount,
    outputUnits: result.estimatedDurationSeconds,
    unitType: 'characters',
    estimatedCostUsd: result.estimatedCostUsd,
  });

  await logActivity(supabase, {
    userId,
    productionId: production.id,
    agentKey: 'narrator',
    level: 'success',
    message: `Narração MP3 gerada (${result.characterCount} caracteres, ~${result.estimatedDurationSeconds}s).`,
  });

  return {
    nextStatus: 'visuals',
    nextAgent: 'visual',
    progress: 70,
    message: 'Narração gerada e salva.',
    updates: {
      narration_data: {
        storage_path: audioPath,
        signed_url: signed?.signedUrl ?? null,
        character_count: result.characterCount,
        duration_seconds: result.estimatedDurationSeconds,
        voice_id: config.settings?.voice_id ?? '21m00Tcm4TlvDq8ikWAM',
      },
    },
  };
}

async function runVisualAgent(
  supabase: SupabaseClient,
  production: ProductionRecord,
  channel: ChannelRow,
  userId: string
): Promise<StageResult> {
  await supabase
    .from('productions')
    .update({ status: 'visuals', current_agent: 'visual', progress: 73 })
    .eq('id', production.id);

  await logActivity(supabase, {
    userId,
    productionId: production.id,
    agentKey: 'visual',
    level: 'info',
    message: 'Agente 05 (Visual) selecionando mídias licenciadas na Pexels e gerando artes de apoio.',
  });

  const pexelsKey = await resolveProviderApiKey(supabase, userId, 'pexels');
  const openaiKey = await resolveProviderApiKey(supabase, userId, 'openai_images');

  if (!pexelsKey && !openaiKey) {
    throw new Error(
      'Configure ao menos Pexels API ou OpenAI Images em Integrações para o Agente Visual.'
    );
  }

  const orientation = production.aspect_ratio === '9:16' ? 'portrait' : 'landscape';
  const scenes = Array.isArray(production.script_data?.scenes)
    ? (production.script_data.scenes as Array<{
        scene_index?: number;
        visual_query_en?: string;
        ai_image_prompt?: string;
        duration_seconds?: number;
      }>)
    : [{ scene_index: 1, visual_query_en: production.topic, ai_image_prompt: production.topic }];

  const collectedAssets: Array<Record<string, unknown>> = [];

  if (pexelsKey) {
    const pexels = new PexelsProvider(pexelsKey);
    for (const scene of scenes.slice(0, 5)) {
      const query = scene.visual_query_en || channel.niche || production.topic;
      const candidates = await pexels.searchMedia({ query, orientation, perPage: 2 });
      const chosen = candidates[0];
      if (chosen) {
        collectedAssets.push({
          scene_index: scene.scene_index ?? collectedAssets.length + 1,
          ...chosen,
        });

        await supabase.from('production_assets').insert({
          user_id: userId,
          production_id: production.id,
          channel_id: production.channel_id,
          asset_type: 'stock_video',
          external_url: chosen.url,
          mime_type: 'video/mp4',
          duration_seconds: chosen.durationSeconds ?? scene.duration_seconds ?? 8,
          source_provider: 'Pexels',
          license_info: chosen.licenseInfo,
          attribution: chosen.attribution,
          metadata: { query, preview_url: chosen.previewUrl },
        });
      }
    }

    await recordUsage(supabase, {
      userId,
      productionId: production.id,
      agentKey: 'visual',
      provider: 'pexels',
      model: 'pexels-videos-v1',
      operation: 'stock_media_search',
      inputUnits: Math.min(5, scenes.length),
      outputUnits: collectedAssets.length,
      unitType: 'requests',
      estimatedCostUsd: 0,
    });
  }

  // Generate 1 hero image / cover artwork via OpenAI Images if available and few stock clips were found
  if (openaiKey && collectedAssets.length < 2) {
    const imgGen = new OpenAIImageProvider(openaiKey);
    const size = production.aspect_ratio === '9:16' ? '1024x1792' : '1792x1024';
    const prompt =
      scenes[0]?.ai_image_prompt ||
      `Cinematic dark atmospheric scene representing: ${production.topic}. High contrast, photorealistic.`;
    const generated = await imgGen.generateImage({ prompt, size });

    const imgPath = `${userId}/${production.id}/scene-hero.png`;
    await supabase.storage
      .from('saas-dark-media')
      .upload(imgPath, generated.imageBuffer, { contentType: generated.mimeType, upsert: true });

    const { data: signed } = await supabase.storage
      .from('saas-dark-media')
      .createSignedUrl(imgPath, 60 * 60 * 24 * 7);

    collectedAssets.push({
      scene_index: 1,
      type: 'image',
      url: signed?.signedUrl ?? imgPath,
      storage_path: imgPath,
      sourceProvider: 'OpenAI Images',
      licenseInfo: 'Imagem original gerada via OpenAI API',
      attribution: 'Gerado por IA (DALL-E 3)',
    });

    await supabase.from('production_assets').insert({
      user_id: userId,
      production_id: production.id,
      channel_id: production.channel_id,
      asset_type: 'image',
      storage_path: imgPath,
      external_url: signed?.signedUrl ?? null,
      mime_type: generated.mimeType,
      file_size_bytes: generated.imageBuffer.byteLength,
      source_provider: 'OpenAI Images',
      license_info: 'Imagem original gerada via OpenAI API',
    });

    await recordUsage(supabase, {
      userId,
      productionId: production.id,
      agentKey: 'visual',
      provider: 'openai_images',
      model: 'dall-e-3',
      operation: 'image_generation',
      inputUnits: 1,
      outputUnits: 1,
      unitType: 'images',
      estimatedCostUsd: generated.estimatedCostUsd,
    });
  }

  if (collectedAssets.length === 0) {
    throw new Error('Nenhum elemento visual foi encontrado ou gerado para as cenas.');
  }

  await logActivity(supabase, {
    userId,
    productionId: production.id,
    agentKey: 'visual',
    level: 'success',
    message: `${collectedAssets.length} elementos visuais organizados com registro de origem e licença.`,
  });

  return {
    nextStatus: 'editing',
    nextAgent: 'editor',
    progress: 82,
    message: 'Elementos visuais organizados.',
    updates: {
      visual_data: {
        assets: collectedAssets,
      },
    },
  };
}

async function runEditorAgent(
  supabase: SupabaseClient,
  production: ProductionRecord,
  userId: string
): Promise<StageResult> {
  await supabase
    .from('productions')
    .update({ status: 'editing', current_agent: 'editor', progress: 85 })
    .eq('id', production.id);

  await logActivity(supabase, {
    userId,
    productionId: production.id,
    agentKey: 'editor',
    level: 'info',
    message: 'Agente 06 (Editor) iniciando sincronização de narração, cenas, legendas e renderização FFmpeg.',
  });

  const backendUrl = process.env.FASTAPI_BACKEND_URL?.replace(/\/$/, '');
  if (!backendUrl) {
    throw new Error(
      'Worker Python/FFmpeg (FASTAPI_BACKEND_URL) não configurado. Implante o serviço em /backend para renderizar vídeos MP4 reais em 9:16 e 16:9.'
    );
  }

  const res = await fetch(`${backendUrl}/api/v1/productions/${production.id}/render`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(process.env.FASTAPI_INTERNAL_SECRET
        ? { Authorization: `Bearer ${process.env.FASTAPI_INTERNAL_SECRET}` }
        : {}),
    },
    body: JSON.stringify({
      user_id: userId,
      aspect_ratio: production.aspect_ratio,
      narration_data: production.narration_data,
      visual_data: production.visual_data,
      script_data: production.script_data,
      review_data: production.review_data,
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Erro no worker FFmpeg (${res.status}): ${errText.slice(0, 300)}`);
  }

  const renderResult = (await res.json()) as {
    video_storage_path: string;
    video_url: string;
    subtitle_storage_path?: string;
    duration_seconds?: number;
    resolution?: string;
  };

  await supabase.from('production_assets').insert({
    user_id: userId,
    production_id: production.id,
    channel_id: production.channel_id,
    asset_type: 'rendered_video',
    storage_path: renderResult.video_storage_path,
    external_url: renderResult.video_url,
    mime_type: 'video/mp4',
    duration_seconds: renderResult.duration_seconds ?? production.target_duration_seconds,
    source_provider: 'FFmpeg Worker',
    license_info: 'Renderização final automatizada',
    metadata: { resolution: renderResult.resolution, aspect_ratio: production.aspect_ratio },
  });

  await logActivity(supabase, {
    userId,
    productionId: production.id,
    agentKey: 'editor',
    level: 'success',
    message: `Vídeo renderizado via FFmpeg (${renderResult.resolution || production.aspect_ratio}).`,
  });

  return {
    nextStatus: 'editing',
    nextAgent: 'publisher',
    progress: 89,
    message: 'Renderização concluída. Preparando metadados de publicação.',
    updates: {
      editor_data: renderResult as unknown as Record<string, unknown>,
    },
  };
}

async function runPublisherPrepAgent(
  supabase: SupabaseClient,
  production: ProductionRecord,
  channel: ChannelRow,
  userId: string
): Promise<StageResult> {
  await logActivity(supabase, {
    userId,
    productionId: production.id,
    agentKey: 'publisher',
    level: 'info',
    message: 'Agente 07 (Publicador) gerando título SEO, descrição, hashtags e thumbnail.',
  });

  const config = await getAgentConfig(supabase, userId, 'publisher');

  const { providerName, completion } = await runLLMWithFallback(supabase, userId, config, {
    temperature: 0.65,
    jsonMode: true,
    messages: [
      { role: 'system', content: config.system_prompt },
      {
        role: 'user',
        content: JSON.stringify({
          task: 'Gerar pacote completo de publicação SEO',
          platform: channel.platform,
          language: channel.language,
          topic: production.topic,
          research_data: production.research_data,
          script_data: production.script_data,
          output_schema: {
            title: 'string (máx 90 caracteres)',
            description: 'string',
            hashtags: ['#tag1', '#tag2'],
            thumbnail_prompt: 'string',
          },
        }),
      },
    ],
  });

  const publishMeta = safeJsonParse<Record<string, unknown>>(completion.content, {
    title: production.title || production.topic,
    description: production.topic,
    hashtags: ['#shorts'],
  });

  await recordUsage(supabase, {
    userId,
    productionId: production.id,
    agentKey: 'publisher',
    provider: providerName,
    model: completion.model,
    operation: 'publish_metadata_seo',
    inputUnits: completion.inputTokens,
    outputUnits: completion.outputTokens,
    unitType: 'tokens',
    estimatedCostUsd: completion.estimatedCostUsd,
  });

  await logActivity(supabase, {
    userId,
    productionId: production.id,
    agentKey: 'publisher',
    level: 'success',
    message: 'Pacote de publicação pronto. Produção movida para Aguardando Aprovação Manual.',
  });

  return {
    nextStatus: 'awaiting_approval',
    nextAgent: 'publisher',
    progress: 92,
    message: 'Pronto para aprovação manual.',
    updates: {
      title: String(publishMeta.title || production.title || production.topic),
      publish_data: publishMeta,
    },
  };
}

export async function publishApprovedProduction(
  supabase: SupabaseClient,
  productionId: string,
  userId: string,
  scheduledFor?: string | null
) {
  const { data: prod, error: prodErr } = await supabase
    .from('productions')
    .select('*')
    .eq('id', productionId)
    .eq('user_id', userId)
    .single();

  if (prodErr || !prod) {
    throw new Error('Produção não encontrada.');
  }
  const production = prod as ProductionRecord;

  const { data: channelData } = await supabase
    .from('channels')
    .select('*')
    .eq('id', production.channel_id)
    .eq('user_id', userId)
    .single();

  if (!channelData) {
    throw new Error('Canal não encontrado.');
  }
  const channel = channelData as ChannelRow;

  const { data: oauthRow } = await supabase
    .from('channel_oauth_tokens')
    .select('*')
    .eq('channel_id', channel.id)
    .eq('user_id', userId)
    .maybeSingle();

  if (!oauthRow) {
    throw new Error(
      `Canal "${channel.name}" não possui conta OAuth conectada. Conecte em Meus Canais antes de publicar.`
    );
  }

  let accessToken = decryptSecret(oauthRow.encrypted_access_token);
  if (
    (channel.platform === 'youtube' || channel.platform === 'youtube_shorts') &&
    oauthRow.encrypted_refresh_token &&
    oauthRow.token_expires_at &&
    new Date(oauthRow.token_expires_at).getTime() <= Date.now() + 60_000
  ) {
    const clientId = process.env.YOUTUBE_CLIENT_ID;
    const clientSecret = process.env.YOUTUBE_CLIENT_SECRET;
    if (clientId && clientSecret) {
      const refreshed = await refreshYouTubeAccessToken({
        refreshToken: decryptSecret(oauthRow.encrypted_refresh_token),
        clientId,
        clientSecret,
      });
      accessToken = refreshed.accessToken;
    }
  }

  const videoPath = String(production.editor_data?.video_storage_path || '');
  let videoUrl = String(production.editor_data?.video_url || '');
  if (videoPath && !videoUrl) {
    const { data: signed } = await supabase.storage
      .from('saas-dark-media')
      .createSignedUrl(videoPath, 3600);
    videoUrl = signed?.signedUrl ?? '';
  }

  const adapter = createPublisherAdapter(channel.platform);
  const result = await adapter.publish({
    accessToken,
    payload: {
      channelId: channel.external_id || channel.id,
      platform: channel.platform,
      title: String(production.publish_data?.title || production.title || production.topic),
      description: String(production.publish_data?.description || ''),
      hashtags: Array.isArray(production.publish_data?.hashtags)
        ? (production.publish_data?.hashtags as string[])
        : [],
      videoUrl,
      scheduledFor: scheduledFor ?? null,
    },
  });

  const nowIso = new Date().toISOString();
  await supabase
    .from('productions')
    .update({
      status: result.status,
      approval_status: 'approved',
      progress: result.status === 'published' ? 100 : 96,
      scheduled_for: scheduledFor ?? null,
      published_at: result.status === 'published' ? nowIso : null,
      completed_at: result.status === 'published' ? nowIso : null,
      external_video_id: result.externalVideoId,
      external_video_url: result.externalVideoUrl,
    })
    .eq('id', production.id)
    .eq('user_id', userId);

  await logActivity(supabase, {
    userId,
    productionId: production.id,
    agentKey: 'publisher',
    level: 'success',
    message:
      result.status === 'published'
        ? `Vídeo publicado com sucesso (${result.externalVideoUrl}).`
        : `Vídeo agendado oficialmente para ${scheduledFor}.`,
  });

  return result;
}
