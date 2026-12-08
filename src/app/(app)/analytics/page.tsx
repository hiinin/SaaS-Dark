'use client';

import React, { useEffect, useState } from 'react';
import { BarChart3, Eye, Heart, MessageSquare, Sparkles, TrendingUp } from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Button, Card, EmptyState, Skeleton } from '@/components/ui/primitives';
import { useToast } from '@/components/ui/ToastProvider';
import { formatNumber } from '@/lib/utils';

interface AnalyticsResponse {
  totals: {
    views: number;
    likes: number;
    comments: number;
    shares: number;
    watchTimeMinutes: number;
    avgRetention: number;
    avgEngagement: number;
    publishedCount: number;
  };
  records: Array<{
    id: string;
    metric_date: string;
    views: number;
    likes: number;
    comments: number;
    retention_rate: number;
    engagement_rate: number;
    channels?: { name: string } | null;
    productions?: { title: string } | null;
  }>;
}

interface AnalystInsights {
  summary?: string;
  top_performing_patterns?: string[];
  retention_recommendations?: string[];
  next_topics_suggestions?: string[];
}

export default function AnalyticsPage() {
  const { toast } = useToast();
  const [data, setData] = useState<AnalyticsResponse | null>(null);
  const [insights, setInsights] = useState<AnalystInsights | null>(null);
  const [loading, setLoading] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch('/api/analytics');
        if (res.ok) {
          setData((await res.json()) as AnalyticsResponse);
        }
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  async function runAnalyst() {
    setAnalyzing(true);
    try {
      const res = await fetch('/api/analytics', { method: 'POST' });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: 'Analista indisponível', description: json.error, variant: 'error' });
        return;
      }
      setInsights(json.insights as AnalystInsights);
      toast({ title: 'Relatório do Agente 08 gerado!', variant: 'success' });
    } finally {
      setAnalyzing(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">Analytics</h1>
          <p className="mt-1 text-sm text-zinc-400">
            Métricas reais de visualizações, retenção, engajamento e insights do Agente 08 (Analista)
          </p>
        </div>
        <Button onClick={runAnalyst} loading={analyzing}>
          <Sparkles className="h-4 w-4" />
          Gerar insights do Analista
        </Button>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <MetricCard
            label="Visualizações totais"
            value={formatNumber(data?.totals.views)}
            icon={<Eye className="h-4 w-4 text-indigo-400" />}
          />
          <MetricCard
            label="Curtidas"
            value={formatNumber(data?.totals.likes)}
            icon={<Heart className="h-4 w-4 text-rose-400" />}
          />
          <MetricCard
            label="Comentários"
            value={formatNumber(data?.totals.comments)}
            icon={<MessageSquare className="h-4 w-4 text-sky-400" />}
          />
          <MetricCard
            label="Retenção média"
            value={`${data?.totals.avgRetention ?? 0}%`}
            icon={<TrendingUp className="h-4 w-4 text-emerald-400" />}
          />
        </div>
      )}

      {insights && (
        <Card className="space-y-4 border-indigo-500/30 bg-indigo-500/5 p-5">
          <h2 className="text-sm font-semibold text-indigo-200">
            Diagnóstico do Agente 08 — Analista
          </h2>
          {insights.summary && <p className="text-xs text-zinc-300">{insights.summary}</p>}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <InsightList title="Padrões vencedores" items={insights.top_performing_patterns} />
            <InsightList
              title="Melhorias de retenção"
              items={insights.retention_recommendations}
            />
            <InsightList title="Próximas pautas" items={insights.next_topics_suggestions} />
          </div>
        </Card>
      )}

      {!loading && (!data || data.records.length === 0) ? (
        <EmptyState
          icon={<BarChart3 className="h-5 w-5" />}
          title="Nenhuma métrica coletada ainda"
          description="Assim que vídeos forem publicados nos canais conectados, as métricas de alcance, retenção e engajamento serão exibidas aqui."
        />
      ) : (
        data &&
        data.records.length > 0 && (
          <Card className="p-5">
            <h2 className="mb-4 text-sm font-semibold text-white">
              Evolução de visualizações
            </h2>
            <ResponsiveContainer width="100%" height={260}>
              <AreaChart data={data.records}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                <XAxis dataKey="metric_date" stroke="#71717A" fontSize={11} />
                <YAxis stroke="#71717A" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#111114',
                    borderColor: 'rgba(255,255,255,0.1)',
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="views"
                  name="Visualizações"
                  stroke="#6366F1"
                  fill="#6366F1"
                  fillOpacity={0.2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </Card>
        )
      )}
    </div>
  );
}

function MetricCard({
  label,
  value,
  icon,
}: {
  label: string;
  value: string;
  icon: React.ReactNode;
}) {
  return (
    <Card className="p-4">
      <div className="flex items-center justify-between">
        <span className="text-xs text-zinc-400">{label}</span>
        {icon}
      </div>
      <p className="mt-2 text-2xl font-semibold text-white">{value}</p>
    </Card>
  );
}

function InsightList({ title, items }: { title: string; items?: string[] }) {
  if (!items || items.length === 0) return null;
  return (
    <div className="rounded-lg border border-white/[0.08] bg-[#111114] p-3 text-xs">
      <p className="mb-2 font-semibold text-zinc-200">{title}</p>
      <ul className="space-y-1 text-zinc-400">
        {items.map((item, idx) => (
          <li key={idx}>• {item}</li>
        ))}
      </ul>
    </div>
  );
}
