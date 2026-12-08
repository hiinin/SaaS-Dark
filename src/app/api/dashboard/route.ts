import { NextResponse } from 'next/server';
import { requireApiUser } from '@/lib/api-auth';

export async function GET() {
  const ctx = await requireApiUser();
  if (!ctx.ok) return ctx.response;

  const { supabase, user } = ctx;

  const [channelsRes, productionsRes, usageRes, analyticsRes] = await Promise.all([
    supabase
      .from('channels')
      .select('id, name, platform, niche, integration_status, videos_per_day')
      .eq('user_id', user.id),
    supabase
      .from('productions')
      .select('id, channel_id, status, estimated_cost_usd, created_at, published_at, scheduled_for')
      .eq('user_id', user.id)
      .order('created_at', { ascending: true }),
    supabase
      .from('api_usage_logs')
      .select('id, provider, estimated_cost_usd, created_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: true }),
    supabase
      .from('channel_analytics')
      .select('channel_id, metric_date, views, likes, comments, engagement_rate')
      .eq('user_id', user.id)
      .order('metric_date', { ascending: true }),
  ]);

  const channels = channelsRes.data ?? [];
  const productions = productionsRes.data ?? [];
  const usageLogs = usageRes.data ?? [];
  const analytics = analyticsRes.data ?? [];

  const inProgressStatuses = new Set([
    'queued',
    'researching',
    'scripting',
    'reviewing',
    'narrating',
    'visuals',
    'editing',
  ]);

  const totalChannels = channels.length;
  const totalProduced = productions.filter((p) =>
    ['awaiting_approval', 'scheduled', 'published'].includes(p.status)
  ).length;
  const inProcessing = productions.filter((p) => inProgressStatuses.has(p.status)).length;
  const awaitingApproval = productions.filter((p) => p.status === 'awaiting_approval').length;
  const published = productions.filter((p) => p.status === 'published').length;
  const scheduled = productions.filter((p) => p.status === 'scheduled').length;
  const failed = productions.filter((p) => p.status === 'failed').length;

  const totalCostUsd = usageLogs.reduce((acc, row) => acc + Number(row.estimated_cost_usd ?? 0), 0);
  const apiConsumptionCount = usageLogs.length;

  // Build real daily series (only from real dates present, or empty array when none)
  const dailyMap = new Map<
    string,
    { date: string; producoes: number; publicacoes: number; visualizacoes: number; custo: number }
  >();

  const ensureDay = (day: string) => {
    if (!dailyMap.has(day)) {
      dailyMap.set(day, { date: day, producoes: 0, publicacoes: 0, visualizacoes: 0, custo: 0 });
    }
    return dailyMap.get(day)!;
  };

  for (const p of productions) {
    const day = String(p.created_at).slice(0, 10);
    ensureDay(day).producoes += 1;
    if (p.published_at) {
      const pubDay = String(p.published_at).slice(0, 10);
      ensureDay(pubDay).publicacoes += 1;
    }
  }

  for (const u of usageLogs) {
    const day = String(u.created_at).slice(0, 10);
    const entry = ensureDay(day);
    entry.custo = Number((entry.custo + Number(u.estimated_cost_usd ?? 0)).toFixed(4));
  }

  for (const a of analytics) {
    const day = String(a.metric_date).slice(0, 10);
    ensureDay(day).visualizacoes += Number(a.views ?? 0);
  }

  const timeSeries = Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date));

  const channelPerformance = channels.map((ch) => {
    const chProds = productions.filter((p) => p.channel_id === ch.id);
    const chViews = analytics
      .filter((a) => a.channel_id === ch.id)
      .reduce((sum, a) => sum + Number(a.views ?? 0), 0);
    return {
      id: ch.id,
      name: ch.name,
      platform: ch.platform,
      niche: ch.niche,
      integration_status: ch.integration_status,
      total_productions: chProds.length,
      published_count: chProds.filter((p) => p.status === 'published').length,
      views: chViews,
    };
  });

  return NextResponse.json({
    kpis: {
      totalChannels,
      totalProduced,
      inProcessing,
      awaitingApproval,
      published,
      scheduled,
      failed,
      estimatedCostUsd: Number(totalCostUsd.toFixed(4)),
      apiConsumptionCount,
    },
    timeSeries,
    channelPerformance,
  });
}
