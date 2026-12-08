import { NextResponse } from 'next/server';
import { requireApiUser } from '@/lib/api-auth';

export async function GET() {
  const ctx = await requireApiUser();
  if (!ctx.ok) return ctx.response;

  const { data, error } = await ctx.supabase
    .from('api_usage_logs')
    .select('*, productions(id, title)')
    .eq('user_id', ctx.user.id)
    .order('created_at', { ascending: false })
    .limit(200);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const logs = data ?? [];
  const totalCostUsd = logs.reduce((acc, row) => acc + Number(row.estimated_cost_usd ?? 0), 0);

  const byProviderMap = new Map<string, { provider: string; costUsd: number; requests: number }>();
  const byAgentMap = new Map<string, { agent: string; costUsd: number; requests: number }>();

  for (const row of logs) {
    const prov = row.provider || 'unknown';
    const pEntry = byProviderMap.get(prov) ?? { provider: prov, costUsd: 0, requests: 0 };
    pEntry.costUsd = Number((pEntry.costUsd + Number(row.estimated_cost_usd ?? 0)).toFixed(6));
    pEntry.requests += 1;
    byProviderMap.set(prov, pEntry);

    const ag = row.agent_key || 'system';
    const aEntry = byAgentMap.get(ag) ?? { agent: ag, costUsd: 0, requests: 0 };
    aEntry.costUsd = Number((aEntry.costUsd + Number(row.estimated_cost_usd ?? 0)).toFixed(6));
    aEntry.requests += 1;
    byAgentMap.set(ag, aEntry);
  }

  return NextResponse.json({
    totalCostUsd: Number(totalCostUsd.toFixed(6)),
    totalRequests: logs.length,
    byProvider: Array.from(byProviderMap.values()),
    byAgent: Array.from(byAgentMap.values()),
    logs,
  });
}
