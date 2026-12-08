'use client';

import React, { useEffect, useState } from 'react';
import { Coins, Cpu } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Badge, Card, EmptyState, Skeleton } from '@/components/ui/primitives';
import { formatCurrencyUSD, formatDateTime, formatNumber } from '@/lib/utils';

interface CostsData {
  totalCostUsd: number;
  totalRequests: number;
  byProvider: Array<{ provider: string; costUsd: number; requests: number }>;
  byAgent: Array<{ agent: string; costUsd: number; requests: number }>;
  logs: Array<{
    id: string;
    agent_key: string | null;
    provider: string;
    model: string | null;
    operation: string;
    input_units: number;
    output_units: number;
    unit_type: string;
    estimated_cost_usd: number;
    created_at: string;
    productions?: { title: string } | null;
  }>;
}

export default function CostsPage() {
  const [data, setData] = useState<CostsData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch('/api/costs');
        if (res.ok) {
          setData((await res.json()) as CostsData);
        }
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-white">Custos e consumo</h1>
        <p className="mt-1 text-sm text-zinc-400">
          Contabilização real de tokens, caracteres de voz, geração de imagens e chamadas de API
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs text-zinc-400">Custo acumulado estimado</span>
            <Coins className="h-4 w-4 text-indigo-400" />
          </div>
          {loading ? (
            <Skeleton className="mt-2 h-8 w-28" />
          ) : (
            <p className="mt-2 text-2xl font-semibold text-white">
              {formatCurrencyUSD(data?.totalCostUsd ?? 0)}
            </p>
          )}
        </Card>
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs text-zinc-400">Chamadas registradas</span>
            <Cpu className="h-4 w-4 text-violet-400" />
          </div>
          {loading ? (
            <Skeleton className="mt-2 h-8 w-28" />
          ) : (
            <p className="mt-2 text-2xl font-semibold text-white">
              {formatNumber(data?.totalRequests ?? 0)}
            </p>
          )}
        </Card>
      </div>

      {!loading && (!data || data.logs.length === 0) ? (
        <EmptyState
          icon={<Coins className="h-5 w-5" />}
          title="Nenhum consumo registrado"
          description="Ao executar os agentes nas produções, cada chamada de OpenAI, ElevenLabs e geração de imagens aparecerá detalhada aqui."
        />
      ) : (
        data && (
          <>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <Card className="p-5">
                <h2 className="mb-4 text-sm font-semibold text-white">Custo por provedor (USD)</h2>
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart data={data.byProvider}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                    <XAxis dataKey="provider" stroke="#71717A" fontSize={11} />
                    <YAxis stroke="#71717A" fontSize={11} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#111114',
                        borderColor: 'rgba(255,255,255,0.1)',
                        borderRadius: 8,
                        fontSize: 12,
                      }}
                    />
                    <Bar dataKey="costUsd" name="Custo USD" fill="#6366F1" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </Card>

              <Card className="p-5">
                <h2 className="mb-4 text-sm font-semibold text-white">Custo por agente (USD)</h2>
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart data={data.byAgent}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                    <XAxis dataKey="agent" stroke="#71717A" fontSize={11} />
                    <YAxis stroke="#71717A" fontSize={11} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#111114',
                        borderColor: 'rgba(255,255,255,0.1)',
                        borderRadius: 8,
                        fontSize: 12,
                      }}
                    />
                    <Bar dataKey="costUsd" name="Custo USD" fill="#8B5CF6" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </Card>
            </div>

            <Card className="overflow-hidden">
              <div className="border-b border-white/[0.06] px-5 py-4">
                <h2 className="text-sm font-semibold text-white">Extrato detalhado de APIs</h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-white/[0.06] bg-zinc-900/40 text-zinc-400">
                    <tr>
                      <th className="px-4 py-3 font-medium">Data</th>
                      <th className="px-4 py-3 font-medium">Agente</th>
                      <th className="px-4 py-3 font-medium">Provedor / Modelo</th>
                      <th className="px-4 py-3 font-medium">Operação</th>
                      <th className="px-4 py-3 font-medium">Consumo</th>
                      <th className="px-4 py-3 font-medium">Custo</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05]">
                    {data.logs.map((row) => (
                      <tr key={row.id} className="hover:bg-white/[0.02]">
                        <td className="px-4 py-3 text-zinc-400">{formatDateTime(row.created_at)}</td>
                        <td className="px-4 py-3">
                          <Badge>{row.agent_key || 'sistema'}</Badge>
                        </td>
                        <td className="px-4 py-3 text-zinc-200">
                          {row.provider} · <span className="text-zinc-500">{row.model}</span>
                        </td>
                        <td className="px-4 py-3 text-zinc-400">{row.operation}</td>
                        <td className="px-4 py-3 font-mono text-zinc-300">
                          {row.input_units + row.output_units} {row.unit_type}
                        </td>
                        <td className="px-4 py-3 font-mono text-indigo-300">
                          {formatCurrencyUSD(row.estimated_cost_usd)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </>
        )
      )}
    </div>
  );
}
