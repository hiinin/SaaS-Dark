import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireApiUser } from '@/lib/api-auth';
import { publishApprovedProduction } from '@/lib/agents/orchestrator';

const approveSchema = z.object({
  action: z.enum(['approve_publish', 'approve_schedule', 'reject']),
  scheduled_for: z.string().optional().nullable(),
  notes: z.string().max(1000).optional().nullable(),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const ctx = await requireApiUser();
  if (!ctx.ok) return ctx.response;
  const { id } = await params;

  const body = await request.json().catch(() => null);
  const parsed = approveSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Ação de aprovação inválida', details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { action, scheduled_for, notes } = parsed.data;

  if (action === 'reject') {
    const { error } = await ctx.supabase
      .from('productions')
      .update({
        status: 'scripting',
        current_agent: 'scriptwriter',
        progress: 28,
        approval_status: 'rejected',
        approval_notes: notes || 'Ajustes solicitados manualmente.',
      })
      .eq('id', id)
      .eq('user_id', ctx.user.id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    await ctx.supabase.from('production_logs').insert({
      user_id: ctx.user.id,
      production_id: id,
      agent_key: 'publisher',
      level: 'warning',
      message: `Aprovação recusada manualmente: ${notes || 'Retornado para ajustes no roteiro.'}`,
    });

    return NextResponse.json({ status: 'scripting', approval_status: 'rejected' });
  }

  if (action === 'approve_schedule') {
    if (!scheduled_for) {
      return NextResponse.json(
        { error: 'Informe data e horário para agendar.' },
        { status: 400 }
      );
    }

    const { error } = await ctx.supabase
      .from('productions')
      .update({
        status: 'scheduled',
        approval_status: 'approved',
        approval_notes: notes ?? null,
        scheduled_for,
        progress: 96,
      })
      .eq('id', id)
      .eq('user_id', ctx.user.id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    await ctx.supabase.from('production_logs').insert({
      user_id: ctx.user.id,
      production_id: id,
      agent_key: 'publisher',
      level: 'success',
      message: `Aprovado manualmente e agendado para ${scheduled_for}.`,
    });

    return NextResponse.json({ status: 'scheduled', scheduled_for });
  }

  // approve_publish
  try {
    const result = await publishApprovedProduction(ctx.supabase, id, ctx.user.id, null);
    return NextResponse.json({ published: true, result });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erro ao publicar vídeo.';
    return NextResponse.json({ error: message }, { status: 422 });
  }
}
