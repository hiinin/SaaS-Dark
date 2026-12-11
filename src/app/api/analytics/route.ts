import { NextResponse } from 'next/server';
import { requireApiUser } from '@/lib/api-auth';
import {
  createLLMProvider,
  DEFAULT_GEMINI_MODEL,
  DEFAULT_GROQ_MODEL,
} from '@/lib/agents/providers/llm';
import { decryptSecret } from '@/lib/crypto';
import { safeJsonParse } from '@/lib/utils';

export async function GET() {
  const ctx = await requireApiUser();
  if (!ctx.ok) return ctx.response;

  const [analyticsRes, channelsRes, productionsRes] = await Promise.all([
    ctx.supabase
      .from('channel_analytics')
      .select('*, channels(id, name, platform), productions(id, title)')
      .eq('user_id', ctx.user.id)
      .order('metric_date', { ascending: true }),
    ctx.supabase
      .from('channels')
      .select('id, name, platform, niche')
      .eq('user_id', ctx.user.id),
    ctx.supabase
      .from('productions')
      .select('id, title, channel_id, status, published_at')
      .eq('user_id', ctx.user.id)
      .eq('status', 'published'),
  ]);

  if (analyticsRes.error) {
    return NextResponse.json({ error: analyticsRes.error.message }, { status: 500 });
  }

  const rows = analyticsRes.data ?? [];
  const totals = rows.reduce(
    (acc, r) => {
      acc.views += Number(r.views ?? 0);
      acc.likes += Number(r.likes ?? 0);
      acc.comments += Number(r.comments ?? 0);
      acc.shares += Number(r.shares ?? 0);
      acc.watchTimeMinutes += Number(r.watch_time_minutes ?? 0);
      return acc;
    },
    { views: 0, likes: 0, comments: 0, shares: 0, watchTimeMinutes: 0 }
  );

  const avgRetention =
    rows.length > 0
      ? Number(
          (
            rows.reduce((sum, r) => sum + Number(r.retention_rate ?? 0), 0) / rows.length
          ).toFixed(2)
        )
      : 0;

  const avgEngagement =
    rows.length > 0
      ? Number(
          (
            rows.reduce((sum, r) => sum + Number(r.engagement_rate ?? 0), 0) / rows.length
          ).toFixed(2)
        )
      : 0;

  return NextResponse.json({
    totals: {
      ...totals,
      avgRetention,
      avgEngagement,
      publishedCount: (productionsRes.data ?? []).length,
    },
    records: rows,
    channels: channelsRes.data ?? [],
  });
}

// Run Agent 08 (Analista) over existing analytics data
export async function POST() {
  const ctx = await requireApiUser();
  if (!ctx.ok) return ctx.response;

  const { data: records } = await ctx.supabase
    .from('channel_analytics')
    .select('*, channels(name, platform, niche)')
    .eq('user_id', ctx.user.id)
    .order('metric_date', { ascending: false })
    .limit(30);

  if (!records || records.length === 0) {
    return NextResponse.json(
      {
        error:
          'Ainda não há métricas coletadas para analisar. Publique vídeos em canais conectados para gerar recomendações reais.',
      },
      { status: 422 }
    );
  }

  const [{ data: intRows }, { data: agentCfg }] = await Promise.all([
    ctx.supabase
      .from('user_integrations')
      .select('provider, status, encrypted_api_key')
      .eq('user_id', ctx.user.id)
      .in('provider', ['groq', 'gemini', 'openai']),
    ctx.supabase
      .from('agent_configs')
      .select('provider, model')
      .eq('user_id', ctx.user.id)
      .eq('agent_key', 'analyst')
      .maybeSingle(),
  ]);

  const readKey = (prov: 'groq' | 'gemini' | 'openai') => {
    const row = (intRows ?? []).find((r) => r.provider === prov && r.status !== 'disconnected');
    if (row?.encrypted_api_key) {
      try {
        return decryptSecret(row.encrypted_api_key);
      } catch {
        // Fallback to env
      }
    }
    if (prov === 'groq') return process.env.GROQ_API_KEY || null;
    if (prov === 'gemini') return process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || null;
    return process.env.OPENAI_API_KEY || null;
  };

  const keys: Record<'groq' | 'gemini' | 'openai', string | null> = {
    groq: readKey('groq'),
    gemini: readKey('gemini'),
    openai: readKey('openai'),
  };

  const preferred =
    agentCfg?.provider === 'groq' ||
    agentCfg?.provider === 'gemini' ||
    agentCfg?.provider === 'openai'
      ? agentCfg.provider
      : 'groq';

  const order: Array<'groq' | 'gemini' | 'openai'> = [
    preferred,
    ...(['groq', 'gemini', 'openai'] as const).filter((p) => p !== preferred),
  ];

  const chosenProvider = order.find((p) => Boolean(keys[p])) ?? null;
  const apiKey = chosenProvider ? keys[chosenProvider] : null;

  if (!chosenProvider || !apiKey) {
    return NextResponse.json(
      {
        error:
          'Configure Groq, Google Gemini ou OpenAI API em Integrações para gerar insights com o Agente 08 (Analista).',
      },
      { status: 422 }
    );
  }

  const llm = createLLMProvider(chosenProvider, apiKey);
  const chosenModel =
    chosenProvider === 'groq'
      ? agentCfg?.model &&
        !agentCfg.model.startsWith('gpt-') &&
        !agentCfg.model.startsWith('gemini-')
        ? agentCfg.model
        : DEFAULT_GROQ_MODEL
      : chosenProvider === 'gemini'
      ? agentCfg?.model?.startsWith('gemini-')
        ? agentCfg.model
        : DEFAULT_GEMINI_MODEL
      : agentCfg?.model?.startsWith('gpt-')
      ? agentCfg.model
      : 'gpt-4o-mini';

  const completion = await llm.complete({
    model: chosenModel,
    temperature: 0.4,
    jsonMode: true,
    messages: [
      {
        role: 'system',
        content:
          'Você é o Agente 08 — Analista. Analise métricas reais de canais Dark e proponha melhorias acionáveis.',
      },
      {
        role: 'user',
        content: JSON.stringify({
          metrics: records,
          output_schema: {
            summary: 'string',
            top_performing_patterns: ['string'],
            retention_recommendations: ['string'],
            next_topics_suggestions: ['string'],
          },
        }),
      },
    ],
  });

  const insights = safeJsonParse<Record<string, unknown>>(completion.content, {
    summary: completion.content,
  });

  await ctx.supabase.from('api_usage_logs').insert({
    user_id: ctx.user.id,
    agent_key: 'analyst',
    provider: llm.name,
    model: completion.model,
    operation: 'analytics_insights',
    input_units: completion.inputTokens,
    output_units: completion.outputTokens,
    unit_type: 'tokens',
    estimated_cost_usd: completion.estimatedCostUsd,
  });

  return NextResponse.json({ insights });
}
