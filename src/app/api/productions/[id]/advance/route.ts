import { NextResponse } from 'next/server';
import { requireApiUser } from '@/lib/api-auth';
import { executeNextStage } from '@/lib/agents/orchestrator';

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const ctx = await requireApiUser();
  if (!ctx.ok) return ctx.response;
  const { id } = await params;

  const body = (await request.json().catch(() => ({}))) as { mode?: 'next' | 'full' };
  const backendUrl = process.env.FASTAPI_BACKEND_URL?.replace(/\/$/, '');

  if (body.mode === 'full' && backendUrl) {
    try {
      const dispatchRes = await fetch(`${backendUrl}/api/v1/productions/${id}/run`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(process.env.FASTAPI_INTERNAL_SECRET
            ? { Authorization: `Bearer ${process.env.FASTAPI_INTERNAL_SECRET}` }
            : {}),
        },
        body: JSON.stringify({ user_id: ctx.user.id }),
      });

      if (dispatchRes.ok) {
        const data = await dispatchRes.json();
        return NextResponse.json({ dispatched: true, mode: 'fastapi_async', data });
      }
    } catch {
      // Fallback to direct stage execution below
    }
  }

  try {
    const result = await executeNextStage(ctx.supabase, id, ctx.user.id);
    return NextResponse.json({ result });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erro ao avançar produção.';
    return NextResponse.json({ error: message }, { status: 422 });
  }
}
