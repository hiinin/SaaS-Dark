'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Play, Plus, Trash2, Workflow } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Modal,
  Select,
  Skeleton,
  Switch,
} from '@/components/ui/primitives';
import { useToast } from '@/components/ui/ToastProvider';
import { PLATFORM_CONFIGS, type PlatformType } from '@/lib/constants';

interface ChannelOption {
  id: string;
  name: string;
  platform: PlatformType;
}

interface Pipeline {
  id: string;
  channel_id: string;
  name: string;
  description: string;
  is_active: boolean;
  schedule_cron: string;
  videos_per_day: number;
  require_manual_approval: boolean;
  aspect_ratio: '9:16' | '16:9';
  target_duration_seconds: number;
  channels?: ChannelOption | null;
}

export default function PipelinesPage() {
  const { toast } = useToast();
  const [pipelines, setPipelines] = useState<Pipeline[]>([]);
  const [channels, setChannels] = useState<ChannelOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    channel_id: '',
    name: '',
    description: '',
    schedule_cron: '0 9 * * *',
    videos_per_day: 1,
    require_manual_approval: true,
    aspect_ratio: '9:16' as '9:16' | '16:9',
    target_duration_seconds: 60,
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [pipRes, chRes] = await Promise.all([
        fetch('/api/pipelines'),
        fetch('/api/channels'),
      ]);
      if (pipRes.ok) {
        const json = (await pipRes.json()) as { pipelines: Pipeline[] };
        setPipelines(json.pipelines);
      }
      if (chRes.ok) {
        const json = (await chRes.json()) as { channels: ChannelOption[] };
        setChannels(json.channels);
        setForm((prev) => ({
          ...prev,
          channel_id: prev.channel_id || json.channels[0]?.id || '',
        }));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/pipelines', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: 'Erro ao criar esteira', description: json.error, variant: 'error' });
        return;
      }
      toast({ title: 'Esteira configurada!', variant: 'success' });
      setModalOpen(false);
      setForm((prev) => ({ ...prev, name: '', description: '' }));
      await loadAll();
    } finally {
      setSaving(false);
    }
  }

  async function togglePipeline(p: Pipeline, field: 'is_active' | 'require_manual_approval') {
    const nextVal = !p[field];
    const res = await fetch(`/api/pipelines/${p.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ [field]: nextVal }),
    });
    if (res.ok) {
      setPipelines((prev) =>
        prev.map((item) => (item.id === p.id ? { ...item, [field]: nextVal } : item))
      );
      toast({ title: 'Configuração atualizada', variant: 'success' });
    }
  }

  async function triggerNow(p: Pipeline) {
    const topic = prompt(`Tema inicial para rodar na esteira "${p.name}":`);
    if (!topic) return;
    const res = await fetch('/api/productions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        channel_id: p.channel_id,
        pipeline_id: p.id,
        topic,
        aspect_ratio: p.aspect_ratio,
        target_duration_seconds: p.target_duration_seconds,
      }),
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok) {
      toast({
        title: 'Produção criada!',
        description: 'Acompanhe o progresso na Central de Produção.',
        variant: 'success',
      });
    } else {
      toast({
        title: 'Erro ao criar produção',
        description: json.error || 'Verifique os dados informados.',
        variant: 'error',
      });
    }
  }

  async function deletePipeline(id: string) {
    if (!confirm('Remover esta esteira de automação?')) return;
    const res = await fetch(`/api/pipelines/${id}`, { method: 'DELETE' });
    if (res.ok) {
      toast({ title: 'Esteira removida', variant: 'info' });
      await loadAll();
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            Esteiras de automação
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Configure fluxos por canal, volume diário, proporção e aprovação manual obrigatória
          </p>
        </div>
        <Button onClick={() => setModalOpen(true)} disabled={channels.length === 0}>
          <Plus className="h-4 w-4" />
          Nova esteira
        </Button>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Skeleton className="h-48" />
          <Skeleton className="h-48" />
        </div>
      ) : pipelines.length === 0 ? (
        <EmptyState
          icon={<Workflow className="h-5 w-5" />}
          title="Nenhuma esteira criada"
          description="Crie esteiras automatizadas para definir a cadência de produção e regras de aprovação para cada canal."
          action={
            channels.length > 0 ? (
              <Button onClick={() => setModalOpen(true)}>Criar primeira esteira</Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {pipelines.map((p) => (
            <Card key={p.id} className="space-y-4 p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-semibold text-white">{p.name}</h3>
                    <Badge>{p.aspect_ratio}</Badge>
                  </div>
                  {p.channels && (
                    <p className="mt-0.5 text-xs text-zinc-400">
                      Canal: {p.channels.name} (
                      {PLATFORM_CONFIGS[p.channels.platform]?.label})
                    </p>
                  )}
                </div>
                <Switch
                  checked={p.is_active}
                  onChange={() => togglePipeline(p, 'is_active')}
                />
              </div>

              {p.description && <p className="text-xs text-zinc-400">{p.description}</p>}

              <div className="grid grid-cols-3 gap-2 rounded-lg border border-white/[0.06] bg-[#0B0B0E] p-3 text-xs">
                <div>
                  <span className="text-zinc-500">Cadência</span>
                  <p className="font-medium text-zinc-200">{p.videos_per_day}/dia</p>
                </div>
                <div>
                  <span className="text-zinc-500">Duração</span>
                  <p className="font-medium text-zinc-200">{p.target_duration_seconds}s</p>
                </div>
                <div>
                  <span className="text-zinc-500">Cron</span>
                  <p className="font-mono text-zinc-200">{p.schedule_cron}</p>
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-white/[0.06] pt-3">
                <label className="flex items-center gap-2 text-xs text-zinc-300">
                  <Switch
                    checked={p.require_manual_approval}
                    onChange={() => togglePipeline(p, 'require_manual_approval')}
                  />
                  Aprovação manual obrigatória
                </label>

                <div className="flex items-center gap-2">
                  <Button size="sm" variant="secondary" onClick={() => triggerNow(p)}>
                    <Play className="h-3.5 w-3.5" />
                    Disparar
                  </Button>
                  <Button size="sm" variant="danger" onClick={() => deletePipeline(p.id)}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Nova esteira de automação"
        description="Defina parâmetros padrão de produção para um canal."
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">Canal</label>
            <Select
              required
              value={form.channel_id}
              onChange={(e) => setForm({ ...form, channel_id: e.target.value })}
            >
              {channels.map((ch) => (
                <option key={ch.id} value={ch.id}>
                  {ch.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">Nome da esteira</label>
            <Input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Ex: Shorts Diários 9:16"
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">Vídeos/dia</label>
              <Input
                type="number"
                min={1}
                max={20}
                value={form.videos_per_day}
                onChange={(e) =>
                  setForm({ ...form, videos_per_day: Number(e.target.value) || 1 })
                }
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">Proporção</label>
              <Select
                value={form.aspect_ratio}
                onChange={(e) =>
                  setForm({ ...form, aspect_ratio: e.target.value as '9:16' | '16:9' })
                }
              >
                <option value="9:16">9:16 Vertical</option>
                <option value="16:9">16:9 Horizontal</option>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Duração alvo (s)
              </label>
              <Input
                type="number"
                min={15}
                max={3600}
                value={form.target_duration_seconds}
                onChange={(e) =>
                  setForm({ ...form, target_duration_seconds: Number(e.target.value) || 60 })
                }
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">Cron</label>
              <Input
                value={form.schedule_cron}
                onChange={(e) => setForm({ ...form, schedule_cron: e.target.value })}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setModalOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" loading={saving}>
              Salvar esteira
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
