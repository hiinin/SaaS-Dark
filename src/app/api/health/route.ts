import { NextResponse } from 'next/server';
import { isSupabaseConfigured } from '@/lib/supabase/config';

export async function GET() {
  const supabaseConfigured = isSupabaseConfigured();
  const fastapiUrl = process.env.FASTAPI_BACKEND_URL?.replace(/\/$/, '') || null;
  let fastapiStatus: 'unconfigured' | 'online' | 'unreachable' = 'unconfigured';

  if (fastapiUrl) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3000);
      const res = await fetch(`${fastapiUrl}/health`, { signal: controller.signal });
      clearTimeout(timeout);
      fastapiStatus = res.ok ? 'online' : 'unreachable';
    } catch {
      fastapiStatus = 'unreachable';
    }
  }

  return NextResponse.json({
    service: 'saas-dark-web',
    status: 'ok',
    supabaseConfigured,
    fastapiStatus,
    timestamp: new Date().toISOString(),
  });
}
