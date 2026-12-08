'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  AlertOctagon,
  CalendarClock,
  CheckCircle2,
  Clapperboard,
  Clock,
  Coins,
  Cpu,
  Plus,
  Tv,
  Video,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Badge, Button, Card, EmptyState, Skeleton } from '@/components/ui/primitives';
import { PLATFORM_CONFIGS, type PlatformType } from '@/lib/constants';
import { formatCurrencyUSD, formatNumber } from '@/lib/utils';

interface DashboardData {
  kpis: {
    totalChannels: number;
    totalProduced: number;
    inProcessing: number;
    awaitingApproval: number;
    published: number;
    scheduled: number;
    failed: number;
    estimatedCostUsd: number;
    apiConsumptionCount: number;
  };
  timeSeries: Array<{
    date: string;
    producoes: number;
    publicacoes: number;
    visualizacoes: number;
    custo: number;
  }>;
  channelPerformance: Array<{
    id: string;
    name: string;
    platform: PlatformType;
    niche: string;
    integration_status: string;
    total_productions: number;
    published_count: number;
    views: number;
  }>;
}

const EMPTY_DASHBOARD: DashboardData = {
  kpis: {
    totalChannels: 0,
    totalProduced: 0,
    inProcessing: 0,
    awaitingApproval: 0,
    published: 0,
    scheduled: 0,
    failed: 0,
    estimatedCostUsd: 0,
    apiConsumptionCount: 0,
  },
  timeSeries: [],
  channelPerformance: [],
};

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData>(EMPTY_DASHBOARD);
  const [loading, setLoading] = useState(true);
  const [unconfigured, setUnconfigured] = useState(false);

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch('/api/dashboard');
        if (res.status === 503) {
          setUnconfigured(true);
          return;
        }
        if (res.ok) {
          const json = (await res.json()) as DashboardData;
          setData(json);
        }
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  const kpiCards = [
    {
      label: 'Canais cadastrados',
      value: formatNumber(data.kpis.totalChannels),
      icon: Tv,
      tone: 'text-indigo-400',
    },
    {
      label: 'Vídeos produzidos',
      value: formatNumber(data.kpis.totalProduced),
      icon: Video,
      tone: 'text-violet-400',
    },
    {
      label: 'Em processamento',
      value: formatNumber(data.kpis.inProcessing),
      icon: Activity,
      tone: 'text-sky-400',
    },
    {
      label: 'Aguardando aprovação',
      value: formatNumber(data.kpis.awaitingApproval),
      icon: Clock,
      tone: 'text-amber-400',
    },
    {
      label: 'Vídeos publicados',
      value: formatNumber(data.kpis.published),
      icon: CheckCircle2,
      tone: 'text-emerald-400',
    },
    {
      label: 'Publicações agendadas',
      value: formatNumber(data.kpis.scheduled),
      icon: CalendarClock,
      tone: 'text-cyan-400',
    },
    {
      label: 'Falhas de processamento',
      value: formatNumber(data.kpis.failed),
      icon: AlertOctagon,
      tone: 'text-rose-400',
    },
    {
      label: 'Custos estimados',
      value: formatCurrencyUSD(data.kpis.estimatedCostUsd),
      icon: Coins,
      tone: 'text-indigo-300',
    },
    {
      label: 'Consumo de APIs',
      value: `${formatNumber(data.kpis.apiConsumptionCount)} reqs`,
      icon: Cpu,
      tone: 'text-purple-400',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">Dashboard</h1>
          <p className="mt-1 text-sm text-zinc-400">
            Visão em tempo real da sua fábrica autônoma de conteúdo Dark
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <Link href="/channels">
            <Button variant="secondary" size="md">
              <Tv className="h-4 w-4" />
              Gerenciar canais
            </Button>
          </Link>
          <Link href="/production">
            <Button size="md">
              <Plus className="h-4 w-4" />
              Nova produção
            </Button>
          </Link>
        </div>
      </div>

      {/* KPIs Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {kpiCards.map((item) => {
          const Icon = item.icon;
          return (
            <Card key={item.label} className="p-4 transition-colors hover:border-white/[0.14]">
              {loading ? (
                <div className="space-y-2">
                  <Skeleton className="h-4 w-28" />
                  <Skeleton className="h-7 w-20" />
                </div>
              ) : (
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-xs font-medium text-zinc-400">{item.label}</p>
                    <p className="mt-2 text-2xl font-semibold tracking-tight text-white">
                      {item.value}
                    </p>
                  </div>
                  <div className="rounded-lg border border-white/[0.06] bg-zinc-900/80 p-2">
                    <Icon className={`h-4 w-4 ${item.tone}`} />
                  </div>
                </div>
              )}
            </Card>
          );
        })}
      </div>

      {/* 4 Charts */}
      {loading ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Skeleton className="h-72" />
          <Skeleton className="h-72" />
          <Skeleton className="h-72" />
          <Skeleton className="h-72" />
        </div>
      ) : data.timeSeries.length === 0 ? (
        <EmptyState
          icon={<Clapperboard className="h-5 w-5" />}
          title={
            unconfigured
              ? 'Conecte seu Supabase para exibir métricas reais'
              : 'Nenhuma produção registrada ainda'
          }
          description="Todos os gráficos e indicadores são alimentados exclusivamente por dados reais do banco. Cadastre um canal e inicie sua primeira produção na esteira."
          action={
            <Link href="/channels">
              <Button>Cadastrar primeiro canal</Button>
            </Link>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <ChartCard title="Produção ao longo do tempo">
            <ResponsiveContainer width="100%" height={220}>
              <AreaChart data={data.timeSeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                <XAxis dataKey="date" stroke="#71717A" fontSize={11} />
                <YAxis stroke="#71717A" fontSize={11} allowDecimals={false} />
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
                  dataKey="producoes"
                  name="Produções"
                  stroke="#6366F1"
                  fill="#6366F1"
                  fillOpacity={0.2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </ChartCard>

          <ChartCard title="Publicações realizadas">
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={data.timeSeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                <XAxis dataKey="date" stroke="#71717A" fontSize={11} />
                <YAxis stroke="#71717A" fontSize={11} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#111114',
                    borderColor: 'rgba(255,255,255,0.1)',
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="publicacoes" name="Publicações" fill="#10B981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>

          <ChartCard title="Visualizações">
            <ResponsiveContainer width="100%" height={220}>
              <AreaChart data={data.timeSeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                <XAxis dataKey="date" stroke="#71717A" fontSize={11} />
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
                  dataKey="visualizacoes"
                  name="Visualizações"
                  stroke="#8B5CF6"
                  fill="#8B5CF6"
                  fillOpacity={0.2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </ChartCard>

          <ChartCard title="Custos de produção (USD)">
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={data.timeSeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                <XAxis dataKey="date" stroke="#71717A" fontSize={11} />
                <YAxis stroke="#71717A" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#111114',
                    borderColor: 'rgba(255,255,255,0.1)',
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="custo" name="Custo (USD)" fill="#38BDF8" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>
        </div>
      )}

      {/* Channel Performance Table */}
      <Card className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-4">
          <h2 className="text-sm font-semibold text-white">Desempenho dos canais</h2>
          <Link href="/analytics" className="text-xs text-indigo-400 hover:text-indigo-300">
            Ver Analytics completo →
          </Link>
        </div>
        {data.channelPerformance.length === 0 ? (
          <div className="p-8 text-center text-xs text-zinc-500">
            Nenhum canal cadastrado ainda.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/[0.06] bg-zinc-900/40 text-zinc-400">
                <tr>
                  <th className="px-5 py-3 font-medium">Canal</th>
                  <th className="px-5 py-3 font-medium">Plataforma</th>
                  <th className="px-5 py-3 font-medium">Nicho</th>
                  <th className="px-5 py-3 font-medium">Integração</th>
                  <th className="px-5 py-3 font-medium">Produções</th>
                  <th className="px-5 py-3 font-medium">Publicados</th>
                  <th className="px-5 py-3 font-medium">Visualizações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {data.channelPerformance.map((ch) => {
                  const plat = PLATFORM_CONFIGS[ch.platform];
                  return (
                    <tr key={ch.id} className="hover:bg-white/[0.02]">
                      <td className="px-5 py-3.5 font-medium text-zinc-100">{ch.name}</td>
                      <td className="px-5 py-3.5">
                        <Badge className={plat?.badgeClass}>{plat?.label ?? ch.platform}</Badge>
                      </td>
                      <td className="px-5 py-3.5 text-zinc-400">{ch.niche}</td>
                      <td className="px-5 py-3.5">
                        <Badge
                          className={
                            ch.integration_status === 'connected'
                              ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300'
                              : 'border-zinc-700 bg-zinc-800/70 text-zinc-400'
                          }
                        >
                          {ch.integration_status === 'connected' ? 'Conectado' : 'Desconectado'}
                        </Badge>
                      </td>
                      <td className="px-5 py-3.5 text-zinc-300">{ch.total_productions}</td>
                      <td className="px-5 py-3.5 text-zinc-300">{ch.published_count}</td>
                      <td className="px-5 py-3.5 font-mono text-zinc-200">
                        {formatNumber(ch.views)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

function ChartCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card className="p-5">
      <h3 className="mb-4 text-sm font-semibold text-zinc-100">{title}</h3>
      {children}
    </Card>
  );
}
