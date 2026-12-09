'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bot,
  CalendarClock,
  Check,
  Clock,
  ExternalLink,
  FileText,
  Film,
  Mic,
  Play,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  XCircle,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  Drawer,
  EmptyState,
  Input,
  Modal,
  Select,
  Skeleton,
  StatusBadge,
  Textarea,
} from '@/components/ui/primitives';
import { useToast } from '@/components/ui/ToastProvider';
import {
  AGENT_MAP,
  PLATFORM_CONFIGS,
  PRODUCTION_STAGES,
  type AgentKey,
  type PlatformType,
  type ProductionStatus,
} from '@/lib/constants';
import { createClient } from '@/lib/supabase/client';
import { formatCurrencyUSD, formatDateTime, formatDurationSeconds } from '@/lib/utils';

interface ChannelOption {
  id: string;
  name: string;
  platform: PlatformType;
  niche: string;
  default_aspect_ratio?: '9:16' | '16:9';
}

interface ProductionItem {
  id: string;
  channel_id: string;
  title: string;
  topic: string;
  status: ProductionStatus;
  current_agent: AgentKey | null;
  progress: number;
  aspect_ratio: '9:16' | '16:9';
  target_duration_seconds: number;
  approval_status: string;
  approval_notes: string | null;
  scheduled_for: string | null;
  published_at: string | null;
  external_video_url: string | null;
  execution_time_seconds: number;
  error_message: string | null;
  estimated_cost_usd: number;
  created_at: string;
  research_data: Record<string, unknown> | null;
  script_data: Record<string, unknown> | null;
  review_data: Record<string, unknown> | null;
  narration_data: Record<string, unknown> | null;
  visual_data: Record<string, unknown> | null;
  editor_data: Record<string, unknown> | null;
  publish_data: Record<string, unknown> | null;
  channels?: ChannelOption | null;
}

interface LogRow {
  id: string;
  agent_key: string | null;
  level: 'info' | 'success' | 'warning' | 'error';
  message: string;
  created_at: string;
}

interface AssetRow {
  id: string;
  asset_type: string;
  external_url: string | null;
  storage_path: string | null;
  source_provider: string | null;
  license_info: string | null;
  attribution: string | null;
}

export default function ProductionCenterPage() {
  const { toast } = useToast();
  const [productions, setProductions] = useState<ProductionItem[]>([]);
  const [channels, setChannels] = useState<ChannelOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [channelFilter, setChannelFilter] = useState('');

  // New production modal
  const [newOpen, setNewOpen] = useState(false);
  const [newForm, setNewForm] = useState({
    channel_id: '',
    topic: '',
    aspect_ratio: '9:16' as '9:16' | '16:9',
    target_duration_seconds: 60,
  });
  const [creating, setCreating] = useState(false);

  // Slide-over inspection drawer
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<ProductionItem | null>(null);
  const [logs, setLogs] = useState<LogRow[]>([]);
  const [assets, setAssets] = useState<AssetRow[]>([]);
  const [advancing, setAdvancing] = useState(false);
  const [activeTab, setActiveTab] = useState<'overview' | 'artifacts' | 'logs'>('overview');
  const [scheduleInput, setScheduleInput] = useState('');
  const [rejectNotes, setRejectNotes] = useState('');

  const loadData = useCallback(async () => {
    try {
      const [prodRes, chRes] = await Promise.all([
        fetch('/api/productions'),
        fetch('/api/channels'),
      ]);
      if (prodRes.ok) {
        const json = (await prodRes.json()) as { productions: ProductionItem[] };
        setProductions(json.productions);
      }
      if (chRes.ok) {
        const json = (await chRes.json()) as { channels: ChannelOption[] };
        setChannels(json.channels);
        setNewForm((prev) => ({
          ...prev,
          channel_id: prev.channel_id || json.channels[0]?.id || '',
        }));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  const loadDetail = useCallback(async (id: string) => {
    const res = await fetch(`/api/productions/${id}`);
    if (res.ok) {
      const json = (await res.json()) as {
        production: ProductionItem;
        logs: LogRow[];
        assets: AssetRow[];
      };
      setDetail(json.production);
      setLogs(json.logs);
      setAssets(json.assets);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Real-time subscription via Supabase Realtime
  useEffect(() => {
    const supabase = createClient();
    if (!supabase) return;

    const channel = supabase
      .channel('saas-dark-production-board')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'productions' },
        () => {
          loadData();
          if (selectedId) loadDetail(selectedId);
        }
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'production_logs' },
        (payload) => {
          if (selectedId && payload.new?.production_id === selectedId) {
            loadDetail(selectedId);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [loadData, loadDetail, selectedId]);

  function openProduction(item: ProductionItem) {
    setSelectedId(item.id);
    setDetail(item);
    setActiveTab('overview');
    loadDetail(item.id);
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!newForm.channel_id) {
      toast({ title: 'Selecione um canal primeiro', variant: 'error' });
      return;
    }
    setCreating(true);
    try {
      const res = await fetch('/api/productions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newForm),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: 'Erro ao criar produção', description: json.error, variant: 'error' });
        return;
      }
      toast({ title: 'Produção adicionada na fila!', variant: 'success' });
      setNewOpen(false);
      setNewForm((prev) => ({ ...prev, topic: '' }));
      await loadData();
    } finally {
      setCreating(false);
    }
  }

  async function handleAdvance(mode: 'next' | 'full' = 'next') {
    if (!detail) return;
    setAdvancing(true);
    try {
      const res = await fetch(`/api/productions/${detail.id}/advance`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: 'Etapa interrompida', description: json.error, variant: 'error' });
      } else {
        toast({
          title: json.dispatched
            ? 'Esteira completa disparada no worker!'
            : json.result?.message || 'Etapa executada!',
          variant: 'success',
        });
      }
      await loadData();
      await loadDetail(detail.id);
    } finally {
      setAdvancing(false);
    }
  }

  async function handleApproval(action: 'approve_publish' | 'approve_schedule' | 'reject') {
    if (!detail) return;
    setAdvancing(true);
    try {
      const res = await fetch(`/api/productions/${detail.id}/approve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          scheduled_for: scheduleInput ? new Date(scheduleInput).toISOString() : null,
          notes: rejectNotes || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: 'Erro na aprovação', description: json.error, variant: 'error' });
        return;
      }
      toast({
        title:
          action === 'reject'
            ? 'Produção devolvida para ajustes'
            : action === 'approve_schedule'
            ? 'Publicação agendada!'
            : 'Publicado com sucesso!',
        variant: 'success',
      });
      await loadData();
      await loadDetail(detail.id);
    } finally {
      setAdvancing(false);
    }
  }

  async function handleDelete(id: string) {
    if (!confirm('Excluir esta produção e seus logs?')) return;
    const res = await fetch(`/api/productions/${id}`, { method: 'DELETE' });
    if (res.ok) {
      toast({ title: 'Produção removida', variant: 'info' });
      setSelectedId(null);
      setDetail(null);
      await loadData();
    }
  }

  const filteredProductions = useMemo(() => {
    return productions.filter((p) => {
      if (channelFilter && p.channel_id !== channelFilter) return false;
      if (searchTerm) {
        const q = searchTerm.toLowerCase();
        return (
          p.title.toLowerCase().includes(q) ||
          p.topic.toLowerCase().includes(q) ||
          p.id.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [productions, channelFilter, searchTerm]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">Central de produção</h1>
          <p className="mt-1 text-sm text-zinc-400">
            Acompanhe os agentes autônomos em tempo real na esteira Kanban de 11 estágios
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={loadData}>
            <RefreshCw className="h-4 w-4" />
            Atualizar
          </Button>
          <Button onClick={() => setNewOpen(true)}>
            <Plus className="h-4 w-4" />
            Nova produção
          </Button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-zinc-500" />
          <Input
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Filtrar por tema, título ou ID..."
            className="pl-9"
          />
        </div>
        <Select
          value={channelFilter}
          onChange={(e) => setChannelFilter(e.target.value)}
          className="sm:w-64"
        >
          <option value="">Todos os canais</option>
          {channels.map((ch) => (
            <option key={ch.id} value={ch.id}>
              {ch.name}
            </option>
          ))}
        </Select>
      </div>

      {/* 11-column Kanban Pipeline */}
      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3 lg:grid-cols-4">
          <Skeleton className="h-80" />
          <Skeleton className="h-80" />
          <Skeleton className="h-80" />
          <Skeleton className="h-80" />
        </div>
      ) : channels.length === 0 ? (
        <EmptyState
          icon={<Film className="h-5 w-5" />}
          title="Cadastre um canal para iniciar a esteira"
          description="As produções ficam vinculadas a um canal Dark com nicho, idioma e formato definidos."
        />
      ) : (
        <div className="flex gap-3.5 overflow-x-auto pb-4">
          {PRODUCTION_STAGES.map((stage) => {
            const colItems = filteredProductions.filter((p) => p.status === stage.key);
            return (
              <div
                key={stage.key}
                className="flex w-72 shrink-0 flex-col rounded-xl border border-white/[0.07] bg-[#0D0D10]"
              >
                <div className="flex items-center justify-between border-b border-white/[0.06] px-3.5 py-3">
                  <div className="flex items-center gap-2">
                    <span className={`h-2 w-2 rounded-full ${stage.dotClass}`} />
                    <span className="text-xs font-semibold text-zinc-200">{stage.label}</span>
                  </div>
                  <span className="rounded-full bg-zinc-800 px-2 py-0.5 font-mono text-[11px] text-zinc-400">
                    {colItems.length}
                  </span>
                </div>

                <div className="flex flex-1 flex-col gap-2.5 p-2.5">
                  {colItems.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-white/[0.05] py-8 text-center text-[11px] text-zinc-600">
                      Vazio
                    </div>
                  ) : (
                    colItems.map((item) => {
                      const agentInfo = item.current_agent ? AGENT_MAP[item.current_agent] : null;
                      return (
                        <button
                          key={item.id}
                          onClick={() => openProduction(item)}
                          className="group rounded-xl border border-white/[0.08] bg-[#141418] p-3 text-left transition-all hover:border-indigo-500/40 hover:bg-[#18181D]"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-[10px] text-zinc-500">
                              #{item.id.slice(0, 8)}
                            </span>
                            <Badge className="px-2 py-0 text-[10px]">
                              {item.aspect_ratio}
                            </Badge>
                          </div>

                          <p className="mt-1.5 line-clamp-2 text-xs font-semibold text-zinc-100 group-hover:text-white">
                            {item.title || item.topic}
                          </p>

                          {item.channels && (
                            <p className="mt-1 truncate text-[11px] text-zinc-400">
                              {item.channels.name} ·{' '}
                              {PLATFORM_CONFIGS[item.channels.platform]?.label}
                            </p>
                          )}

                          <div className="mt-2.5 space-y-1.5">
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                              <div
                                className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-500 transition-all"
                                style={{ width: `${item.progress}%` }}
                              />
                            </div>
                            <div className="flex items-center justify-between text-[10px] text-zinc-500">
                              <span className="flex items-center gap-1">
                                <Bot className="h-3 w-3 text-indigo-400" />
                                {agentInfo ? agentInfo.name : 'Aguardando'}
                              </span>
                              <span className="font-mono">{item.progress}%</span>
                            </div>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* New Production Modal */}
      <Modal
        open={newOpen}
        onClose={() => setNewOpen(false)}
        title="Nova produção na esteira"
        description="Inicie uma produção que passará pelos agentes Pesquisador, Roteirista, Revisor, Narrador, Visual, Editor e Publicador."
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">Canal</label>
            <Select
              required
              value={newForm.channel_id}
              onChange={(e) => {
                const ch = channels.find((c) => c.id === e.target.value);
                setNewForm({
                  ...newForm,
                  channel_id: e.target.value,
                  aspect_ratio: ch?.default_aspect_ratio ?? '9:16',
                });
              }}
            >
              {channels.map((ch) => (
                <option key={ch.id} value={ch.id}>
                  {ch.name} ({PLATFORM_CONFIGS[ch.platform].label})
                </option>
              ))}
            </Select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              Tema / Pauta inicial
            </label>
            <Textarea
              required
              minLength={3}
              maxLength={2000}
              rows={3}
              value={newForm.topic}
              onChange={(e) => setNewForm({ ...newForm, topic: e.target.value })}
              placeholder="Ex: Os 3 segredos pouco conhecidos da Biblioteca de Alexandria"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">Proporção</label>
              <Select
                value={newForm.aspect_ratio}
                onChange={(e) =>
                  setNewForm({
                    ...newForm,
                    aspect_ratio: e.target.value as '9:16' | '16:9',
                  })
                }
              >
                <option value="9:16">9:16 (Shorts / Reels / TikTok)</option>
                <option value="16:9">16:9 (YouTube horizontal)</option>
              </Select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Duração alvo (segundos)
              </label>
              <Input
                type="number"
                min={15}
                max={3600}
                value={newForm.target_duration_seconds}
                onChange={(e) =>
                  setNewForm({
                    ...newForm,
                    target_duration_seconds: Number(e.target.value) || 60,
                  })
                }
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setNewOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" loading={creating}>
              <Sparkles className="h-4 w-4" />
              Enviar para fila
            </Button>
          </div>
        </form>
      </Modal>

      {/* Slide-over Inspection Drawer */}
      <Drawer
        open={Boolean(selectedId && detail)}
        onClose={() => {
          setSelectedId(null);
          setDetail(null);
        }}
        title={detail?.title || detail?.topic || 'Detalhes da produção'}
        subtitle={
          detail
            ? `ID ${detail.id} · ${detail.channels?.name ?? ''} · Criado em ${formatDateTime(detail.created_at)}`
            : undefined
        }
      >
        {detail && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#141418] p-4">
              <div className="space-y-1">
                <StatusBadge status={detail.status} />
                <p className="text-xs text-zinc-400">
                  Agente responsável:{' '}
                  <strong className="text-zinc-200">
                    {detail.current_agent
                      ? `${AGENT_MAP[detail.current_agent].code} — ${AGENT_MAP[detail.current_agent].name}`
                      : 'Nenhum'}
                  </strong>
                </p>
              </div>
              <div className="text-right text-xs">
                <p className="font-mono text-zinc-200">
                  Custo: {formatCurrencyUSD(detail.estimated_cost_usd)}
                </p>
                <p className="text-zinc-500">
                  Tempo: {formatDurationSeconds(detail.execution_time_seconds)}
                </p>
              </div>
            </div>

            {detail.error_message && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-xs text-rose-200">
                <strong>Erro registrado:</strong> {detail.error_message}
              </div>
            )}

            {/* Action Controls */}
            <div className="flex flex-wrap items-center gap-2">
              {!['awaiting_approval', 'scheduled', 'published'].includes(detail.status) && (
                <>
                  <Button loading={advancing} onClick={() => handleAdvance('next')}>
                    <Play className="h-3.5 w-3.5" />
                    {detail.status === 'failed'
                      ? 'Tentar etapa novamente'
                      : 'Executar próxima etapa'}
                  </Button>
                  <Button
                    variant="secondary"
                    loading={advancing}
                    onClick={() => handleAdvance('full')}
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Rodar esteira automática
                  </Button>
                </>
              )}
              <Button variant="danger" size="sm" onClick={() => handleDelete(detail.id)}>
                <Trash2 className="h-3.5 w-3.5" />
                Excluir
              </Button>
            </div>

            {/* Manual Approval Gate */}
            {detail.status === 'awaiting_approval' && (
              <Card className="space-y-3 border-amber-500/30 bg-amber-500/5 p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
                  <Clock className="h-4 w-4" />
                  Aprovação manual obrigatória antes da publicação
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11px] text-zinc-400">
                      Agendar data/hora (opcional)
                    </label>
                    <Input
                      type="datetime-local"
                      value={scheduleInput}
                      onChange={(e) => setScheduleInput(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-zinc-400">
                      Observações de revisão (caso rejeite)
                    </label>
                    <Input
                      value={rejectNotes}
                      onChange={(e) => setRejectNotes(e.target.value)}
                      placeholder="Ex: Trocar gancho inicial..."
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    loading={advancing}
                    onClick={() => handleApproval('approve_publish')}
                  >
                    <Check className="h-3.5 w-3.5" />
                    Aprovar & Publicar agora
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    loading={advancing}
                    onClick={() => handleApproval('approve_schedule')}
                  >
                    <CalendarClock className="h-3.5 w-3.5" />
                    Aprovar & Agendar
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    loading={advancing}
                    onClick={() => handleApproval('reject')}
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    Solicitar ajustes
                  </Button>
                </div>
              </Card>
            )}

            {detail.external_video_url && (
              <a
                href={detail.external_video_url}
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-200 hover:bg-emerald-500/15"
              >
                <span>Publicado em: {detail.external_video_url}</span>
                <ExternalLink className="h-4 w-4" />
              </a>
            )}

            {/* Tabs */}
            <div className="flex gap-1 border-b border-white/[0.08]">
              {[
                { key: 'overview', label: 'Resultados dos agentes' },
                { key: 'artifacts', label: `Arquivos (${assets.length})` },
                { key: 'logs', label: `Logs (${logs.length})` },
              ].map((t) => (
                <button
                  key={t.key}
                  onClick={() => setActiveTab(t.key as typeof activeTab)}
                  className={`border-b-2 px-3 py-2 text-xs font-medium transition-colors ${
                    activeTab === t.key
                      ? 'border-indigo-500 text-white'
                      : 'border-transparent text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {activeTab === 'overview' && (
              <div className="space-y-3 text-xs">
                <JsonPreviewCard title="01. Pesquisa" data={detail.research_data} />
                <JsonPreviewCard title="02. Roteiro" data={detail.script_data} />
                <JsonPreviewCard title="03. Revisão" data={detail.review_data} />
                <JsonPreviewCard title="04. Narração" data={detail.narration_data} />
                <JsonPreviewCard title="05. Elementos Visuais" data={detail.visual_data} />
                <JsonPreviewCard title="06. Edição FFmpeg" data={detail.editor_data} />
                <JsonPreviewCard title="07. Metadados SEO / Publicação" data={detail.publish_data} />
              </div>
            )}

            {activeTab === 'artifacts' && (
              <div className="space-y-2.5">
                {assets.length === 0 ? (
                  <p className="py-6 text-center text-xs text-zinc-500">
                    Nenhum arquivo gerado ainda.
                  </p>
                ) : (
                  assets.map((asset) => (
                    <div
                      key={asset.id}
                      className="rounded-xl border border-white/[0.07] bg-[#141418] p-3 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 font-medium text-zinc-200">
                          {asset.asset_type === 'audio' ? (
                            <Mic className="h-3.5 w-3.5 text-purple-400" />
                          ) : (
                            <FileText className="h-3.5 w-3.5 text-indigo-400" />
                          )}
                          <span>{asset.asset_type}</span>
                        </div>
                        {asset.source_provider && <Badge>{asset.source_provider}</Badge>}
                      </div>
                      {asset.license_info && (
                        <p className="mt-1 text-[11px] text-zinc-400">{asset.license_info}</p>
                      )}
                      {asset.external_url && asset.asset_type === 'audio' && (
                        <audio controls className="mt-2 w-full" src={asset.external_url} />
                      )}
                      {asset.external_url && asset.asset_type === 'rendered_video' && (
                        <video
                          controls
                          className="mt-2 max-h-64 w-full rounded-lg bg-black"
                          src={asset.external_url}
                        />
                      )}
                      {asset.external_url && (
                        <a
                          href={asset.external_url}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-2 inline-flex items-center gap-1 text-[11px] text-indigo-400 hover:underline"
                        >
                          Abrir arquivo <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  ))
                )}
              </div>
            )}

            {activeTab === 'logs' && (
              <div className="space-y-2">
                {logs.length === 0 ? (
                  <p className="py-6 text-center text-xs text-zinc-500">Sem logs registrados.</p>
                ) : (
                  logs.map((log) => (
                    <div
                      key={log.id}
                      className="rounded-lg border border-white/[0.06] bg-[#141418] p-3 text-xs"
                    >
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-mono text-indigo-400">
                          {log.agent_key || 'sistema'}
                        </span>
                        <span className="text-zinc-500">{formatDateTime(log.created_at)}</span>
                      </div>
                      <p
                        className={`mt-1 ${
                          log.level === 'error'
                            ? 'text-rose-300'
                            : log.level === 'success'
                            ? 'text-emerald-300'
                            : 'text-zinc-300'
                        }`}
                      >
                        {log.message}
                      </p>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        )}
      </Drawer>
    </div>
  );
}

function JsonPreviewCard({
  title,
  data,
}: {
  title: string;
  data: Record<string, unknown> | null;
}) {
  if (!data) return null;
  return (
    <Card className="p-3.5">
      <p className="mb-2 font-semibold text-zinc-200">{title}</p>
      <pre className="max-h-48 overflow-auto rounded-lg bg-[#09090B] p-2.5 font-mono text-[11px] text-zinc-400">
        {JSON.stringify(data, null, 2)}
      </pre>
    </Card>
  );
}
