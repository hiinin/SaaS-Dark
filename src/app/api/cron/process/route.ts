import { NextResponse } from 'next/server';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { publishApprovedProduction } from '@/lib/agents/orchestrator';

export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get('authorization');

  if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: 'Unauthorized cron call' }, { status: 401 });
  }

  const admin = createAdminSupabaseClient();
  if (!admin) {
    return NextResponse.json({
      skipped: true,
      reason: 'Supabase service role não configurado.',
    });
  }

  const nowIso = new Date().toISOString();

  // Process approved productions whose scheduled_for timestamp has arrived
  const { data: dueScheduled } = await admin
    .from('productions')
    .select('id, user_id')
    .eq('status', 'scheduled')
    .eq('approval_status', 'approved')
    .lte('scheduled_for', nowIso)
    .limit(10);

  let publishedCount = 0;
  const errors: string[] = [];

  for (const item of dueScheduled ?? []) {
    try {
      await publishApprovedProduction(admin, item.id, item.user_id, null);
      publishedCount += 1;
    } catch (err) {
      errors.push(err instanceof Error ? err.message : String(err));
    }
  }

  return NextResponse.json({
    ok: true,
    processedScheduled: publishedCount,
    errors,
    timestamp: nowIso,
  });
}
