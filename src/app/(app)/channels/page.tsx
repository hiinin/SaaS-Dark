'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  History,
  Link2,
  Plus,
  ShieldCheck,
  Trash2,
  Tv,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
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
  PLATFORM_CONFIGS,
  type PlatformType,
  type ProductionStatus,
} from '@/lib/constants';
import { formatDateTime } from '@/lib/utils';

interface Channel {
  id: string;
  name: string;
  platform: PlatformType;
  niche: string;
  description: string;
  language: string;
  target_audience: string;
  external_id: string | null;
  connected_account_name: string | null;
  integration_status: string;
  publishing_frequency: string;
  videos_per_day: number;
  default_aspect_ratio: '9:16' | '16:9';
  created_at: string;
}

interface ChannelHistoryItem {
  id: string;
  title: string;
  topic: string;
  status: ProductionStatus;
  progress: number;
  created_at: string;
}

const INITIAL_FORM = {
  name: '',
  platform: 'youtube_shorts' as PlatformType,
  niche: '',
  description: '',
  language: 'pt-BR',
  target_audience: '',
  external_id: '',
  publishing_frequency: 'daily',
  videos_per_day: 1,
  default_aspect_ratio: '9:16' as '9:16' | '16:9',
};

export default function ChannelsPage() {
  const { toast } = useToast();
  const [channels, setChannels] = useState<Channel[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingChannel, setEditingChannel] = useState<Channel | null>(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [saving, setSaving] = useState(false);

  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyChannel, setHistoryChannel] = useState<Channel | null>(null);
  const [historyItems, setHistoryItems] = useState<ChannelHistoryItem[]>([]);

  const loadChannels = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/channels');
      if (res.ok) {
        const json = (await res.json()) as { channels: Channel[] };
        setChannels(json.channels);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadChannels();
  }, [loadChannels]);

  function openCreate() {
    setEditingChannel(null);
    setForm(INITIAL_FORM);
    setModalOpen(true);
  }

  function openEdit(ch: Channel) {
    setEditingChannel(ch);
    setForm({
      name: ch.name,
      platform: ch.platform,
      niche: ch.niche,
      description: ch.description || '',
      language: ch.language || 'pt-BR',
      target_audience: ch.target_audience || '',
      external_id: ch.external_id || '',
      publishing_frequency: ch.publishing_frequency || 'daily',
      videos_per_day: ch.videos_per_day ?? 1,
      default_aspect_ratio: ch.default_aspect_ratio || '9:16',
    });
    setModalOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const url = editingChannel ? `/api/channels/${editingChannel.id}` : '/api/channels';
      const method = editingChannel ? 'PATCH' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          videos_per_day: Number(form.videos_per_day),
          external_id: form.external_id || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ title: 'Erro ao salvar canal', description: data.error, variant: 'error' });
        return;
      }
      toast({
        title: editingChannel ? 'Canal atualizado' : 'Canal criado com sucesso',
        variant: 'success',
      });
      setModalOpen(false);
      await loadChannels();
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(ch: Channel) {
    if (!confirm(`Remover o canal "${ch.name}" e suas produções vinculadas?`)) return;
    const res = await fetch(`/api/channels/${ch.id}`, { method: 'DELETE' });
    if (res.ok) {
      toast({ title: 'Canal removido', variant: 'info' });
      await loadChannels();
    }
  }

  async function openHistory(ch: Channel) {
    setHistoryChannel(ch);
    setHistoryItems([]);
    setHistoryOpen(true);
    const res = await fetch(`/api/channels/${ch.id}`);
    if (res.ok) {
      const json = (await res.json()) as { history: ChannelHistoryItem[] };
      setHistoryItems(json.history ?? []);
    }
  }

  function handleOAuthConnect(ch: Channel) {
    if (ch.platform === 'youtube' || ch.platform === 'youtube_shorts') {
      window.location.href = `/api/integrations/youtube/connect?channel_id=${ch.id}`;
      return;
    }
    toast({
      title: `Adaptador oficial ${PLATFORM_CONFIGS[ch.platform].label}`,
      description:
        'Configure o token oficial de aplicativo aprovado na aba Integrações para respeitar os termos da plataforma.',
      variant: 'info',
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">Meus canais</h1>
          <p className="mt-1 text-sm text-zinc-400">
            Cadastre canais Dark, conecte contas via OAuth oficial e defina metas diárias
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="h-4 w-4" />
          Adicionar canal
        </Button>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          <Skeleton className="h-56" />
          <Skeleton className="h-56" />
          <Skeleton className="h-56" />
        </div>
      ) : channels.length === 0 ? (
        <EmptyState
          icon={<Tv className="h-5 w-5" />}
          title="Nenhum canal cadastrado"
          description="Adicione seu primeiro canal de YouTube, Shorts, TikTok ou Instagram Reels para configurar os agentes autônomos."
          action={
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Cadastrar canal
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {channels.map((ch) => {
            const plat = PLATFORM_CONFIGS[ch.platform];
            const isConnected = ch.integration_status === 'connected';
            return (
              <Card key={ch.id} className="flex flex-col justify-between p-5">
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <Badge className={plat.badgeClass}>{plat.label}</Badge>
                      <h3 className="mt-2 text-base font-semibold text-white">{ch.name}</h3>
                      <p className="text-xs text-zinc-400">{ch.niche}</p>
                    </div>
                    <Badge
                      className={
                        isConnected
                          ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300'
                          : 'border-zinc-700 bg-zinc-800/70 text-zinc-400'
                      }
                    >
                      {isConnected ? (
                        <>
                          <CheckCircle2 className="h-3 w-3" /> Conectado
                        </>
                      ) : (
                        'Desconectado'
                      )}
                    </Badge>
                  </div>

                  {ch.description && (
                    <p className="line-clamp-2 text-xs text-zinc-400">{ch.description}</p>
                  )}

                  <div className="grid grid-cols-2 gap-2 rounded-lg border border-white/[0.06] bg-[#0B0B0E] p-3 text-xs">
                    <div>
                      <span className="text-zinc-500">Idioma</span>
                      <p className="font-medium text-zinc-200">{ch.language}</p>
                    </div>
                    <div>
                      <span className="text-zinc-500">Proporção</span>
                      <p className="font-mono font-medium text-zinc-200">
                        {ch.default_aspect_ratio}
                      </p>
                    </div>
                    <div>
                      <span className="text-zinc-500">Meta diária</span>
                      <p className="font-medium text-zinc-200">{ch.videos_per_day} vídeo(s)/dia</p>
                    </div>
                    <div>
                      <span className="text-zinc-500">Frequência</span>
                      <p className="font-medium text-zinc-200">{ch.publishing_frequency}</p>
                    </div>
                  </div>

                  {ch.connected_account_name && (
                    <div className="flex items-center gap-1.5 text-xs text-emerald-300">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      <span className="truncate">Conta: {ch.connected_account_name}</span>
                    </div>
                  )}
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/[0.06] pt-4">
                  <Button
                    size="sm"
                    variant={isConnected ? 'secondary' : 'primary'}
                    onClick={() => handleOAuthConnect(ch)}
                    className="flex-1"
                  >
                    <Link2 className="h-3.5 w-3.5" />
                    {plat.oauthSupported ? 'Conectar OAuth' : 'API Oficial'}
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => openHistory(ch)} title="Histórico">
                    <History className="h-3.5 w-3.5" />
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => openEdit(ch)} title="Editar">
                    <Edit3 className="h-3.5 w-3.5" />
                  </Button>
                  <Button size="sm" variant="danger" onClick={() => handleDelete(ch)} title="Remover">
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Create / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingChannel ? 'Editar canal' : 'Novo canal Dark'}
        description="Configure identidade editorial, idioma, público-alvo e formato padrão."
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">Nome do canal</label>
              <Input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Ex: Mistérios Ocultos"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">Plataforma</label>
              <Select
                value={form.platform}
                onChange={(e) => {
                  const p = e.target.value as PlatformType;
                  setForm({
                    ...form,
                    platform: p,
                    default_aspect_ratio: PLATFORM_CONFIGS[p].aspectRatio,
                  });
                }}
              >
                <option value="youtube_shorts">YouTube Shorts (9:16)</option>
                <option value="youtube">YouTube (16:9)</option>
                <option value="tiktok">TikTok (9:16)</option>
                <option value="instagram_reels">Instagram Reels (9:16)</option>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">Nicho</label>
              <Input
                required
                value={form.niche}
                onChange={(e) => setForm({ ...form, niche: e.target.value })}
                placeholder="Ex: Curiosidades históricas"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">Idioma</label>
              <Input
                value={form.language}
                onChange={(e) => setForm({ ...form, language: e.target.value })}
                placeholder="pt-BR"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">Público-alvo</label>
            <Input
              value={form.target_audience}
              onChange={(e) => setForm({ ...form, target_audience: e.target.value })}
              placeholder="Ex: Jovens adultos interessados em ciência e mistérios"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">Descrição</label>
            <Textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Diretrizes editoriais, tom de voz e restrições..."
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Vídeos / dia
              </label>
              <Input
                type="number"
                min={0}
                max={50}
                value={form.videos_per_day}
                onChange={(e) =>
                  setForm({ ...form, videos_per_day: Number(e.target.value) || 0 })
                }
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">Frequência</label>
              <Select
                value={form.publishing_frequency}
                onChange={(e) => setForm({ ...form, publishing_frequency: e.target.value })}
              >
                <option value="daily">Diária</option>
                <option value="twice_daily">2x ao dia</option>
                <option value="weekly">Semanal</option>
                <option value="custom">Personalizada</option>
              </Select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Identificador externo
              </label>
              <Input
                value={form.external_id}
                onChange={(e) => setForm({ ...form, external_id: e.target.value })}
                placeholder="UC... (opcional)"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setModalOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" loading={saving}>
              {editingChannel ? 'Salvar alterações' : 'Criar canal'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Channel History Modal */}
      <Modal
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        title={`Histórico — ${historyChannel?.name ?? ''}`}
        description="Produções recentes associadas a este canal"
      >
        {historyItems.length === 0 ? (
          <p className="py-6 text-center text-xs text-zinc-400">
            Nenhuma produção registrada para este canal ainda.
          </p>
        ) : (
          <div className="space-y-2.5">
            {historyItems.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-[#0B0B0E] p-3"
              >
                <div className="min-w-0 pr-3">
                  <p className="truncate text-sm font-medium text-zinc-100">
                    {item.title || item.topic}
                  </p>
                  <p className="text-xs text-zinc-500">{formatDateTime(item.created_at)}</p>
                </div>
                <StatusBadge status={item.status} />
              </div>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
}
