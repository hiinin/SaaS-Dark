'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight } from 'lucide-react';
import { Button, Card, EmptyState, Skeleton, StatusBadge } from '@/components/ui/primitives';
import { PLATFORM_CONFIGS, type PlatformType, type ProductionStatus } from '@/lib/constants';
import { formatDateTime } from '@/lib/utils';

interface ScheduledItem {
  id: string;
  title: string;
  topic: string;
  status: ProductionStatus;
  scheduled_for: string | null;
  published_at: string | null;
  channels?: { name: string; platform: PlatformType } | null;
}

export default function CalendarPage() {
  const [items, setItems] = useState<ScheduledItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentMonth, setCurrentMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const res = await fetch('/api/productions');
        if (res.ok) {
          const json = (await res.json()) as { productions: ScheduledItem[] };
          setItems(
            json.productions.filter(
              (p) => p.scheduled_for || p.published_at || p.status === 'awaiting_approval'
            )
          );
        }
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  const daysInMonth = useMemo(() => {
    const year = currentMonth.getFullYear();
    const month = currentMonth.getMonth();
    const totalDays = new Date(year, month + 1, 0).getDate();
    return Array.from({ length: totalDays }, (_, i) => new Date(year, month, i + 1));
  }, [currentMonth]);

  const monthTitle = new Intl.DateTimeFormat('pt-BR', {
    month: 'long',
    year: 'numeric',
  }).format(currentMonth);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            Calendário editorial
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Visualize vídeos agendados, publicados e pendentes de aprovação por data
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              setCurrentMonth(
                new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1, 1)
              )
            }
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="min-w-36 text-center text-sm font-medium capitalize text-zinc-200">
            {monthTitle}
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              setCurrentMonth(
                new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 1)
              )
            }
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {loading ? (
        <Skeleton className="h-96" />
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 md:grid-cols-7">
          {daysInMonth.map((day) => {
            const dayKey = day.toISOString().slice(0, 10);
            const dayItems = items.filter((item) => {
              const targetDate = item.scheduled_for || item.published_at;
              return targetDate && targetDate.slice(0, 10) === dayKey;
            });

            return (
              <Card key={dayKey} className="min-h-28 p-2.5">
                <div className="mb-2 flex items-center justify-between text-xs">
                  <span className="font-mono font-medium text-zinc-400">{day.getDate()}</span>
                  {dayItems.length > 0 && (
                    <span className="rounded bg-indigo-500/20 px-1.5 py-0.5 text-[10px] text-indigo-300">
                      {dayItems.length}
                    </span>
                  )}
                </div>
                <div className="space-y-1.5">
                  {dayItems.map((it) => (
                    <div
                      key={it.id}
                      className="rounded-md border border-white/[0.06] bg-[#0B0B0E] p-1.5 text-[11px]"
                    >
                      <p className="truncate font-medium text-zinc-200">{it.title || it.topic}</p>
                      <p className="truncate text-[10px] text-zinc-500">
                        {it.channels?.name} ·{' '}
                        {it.channels ? PLATFORM_CONFIGS[it.channels.platform]?.label : ''}
                      </p>
                    </div>
                  ))}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {!loading && items.length === 0 && (
        <EmptyState
          icon={<CalendarIcon className="h-5 w-5" />}
          title="Nenhuma publicação agendada neste mês"
          description="Aprove produções na Central de Produção e defina uma data de agendamento para vê-las no calendário."
        />
      )}

      {items.length > 0 && (
        <Card className="p-5">
          <h2 className="mb-3 text-sm font-semibold text-white">Agenda cronológica</h2>
          <div className="space-y-2">
            {items.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/[0.06] bg-[#0B0B0E] p-3 text-xs"
              >
                <div>
                  <p className="font-medium text-zinc-100">{item.title || item.topic}</p>
                  <p className="text-zinc-500">
                    {item.channels?.name} ·{' '}
                    {formatDateTime(item.scheduled_for || item.published_at)}
                  </p>
                </div>
                <StatusBadge status={item.status} />
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
