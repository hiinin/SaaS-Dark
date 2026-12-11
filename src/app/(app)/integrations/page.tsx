'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, KeyRound, Lock, ShieldCheck, Unplug } from 'lucide-react';
import { Badge, Button, Card, Input, Skeleton } from '@/components/ui/primitives';
import { useToast } from '@/components/ui/ToastProvider';

interface IntegrationRow {
  id: string;
  provider: string;
  status: string;
  key_hint: string | null;
  last_tested_at: string | null;
}

interface ServerFallbacks {
  groq: boolean;
  gemini: boolean;
  openai: boolean;
  elevenlabs: boolean;
  pexels: boolean;
  youtubeOAuthApp: boolean;
  fastapiWorker: boolean;
}

const PROVIDERS = [
  {
    key: 'groq',
    name: 'Groq API (Gratuito — Recomendado)',
    description:
      'Ultra rápido com Llama 3.3 70B para pesquisa, roteiro, revisão, SEO e análise. Gere sua chave gratuita em console.groq.com/keys (sem Google Cloud).',
    placeholder: 'gsk_...',
  },
  {
    key: 'gemini',
    name: 'Google Gemini API (Gratuito)',
    description:
      'Pesquisa, roteiro, revisão, SEO e análise com Gemini 2.5 Flash. Gere sua chave gratuita no Google AI Studio (aistudio.google.com/apikey).',
    placeholder: 'AIza...',
  },
  {
    key: 'openai',
    name: 'OpenAI API',
    description: 'Alternativa paga para pesquisa, roteirização, revisão editorial, SEO e análise.',
    placeholder: 'sk-proj-...',
  },
  {
    key: 'elevenlabs',
    name: 'ElevenLabs API',
    description: 'Narração neural multilíngue em alta qualidade para canais Dark.',
    placeholder: 'xi-...',
  },
  {
    key: 'pexels',
    name: 'Pexels API',
    description: 'Vídeos e fotos de apoio licenciados conforme termos oficiais Pexels.',
    placeholder: 'Chave da API Pexels',
  },
  {
    key: 'openai_images',
    name: 'OpenAI Images (DALL-E 3)',
    description: 'Geração de cenas inéditas e thumbnails sob demanda.',
    placeholder: 'sk-proj-...',
  },
  {
    key: 'instagram_api',
    name: 'Meta Instagram Graph API',
    description: 'Token oficial de conta Business/Creator com escopo instagram_content_publish.',
    placeholder: 'EAAG...',
  },
  {
    key: 'tiktok_api',
    name: 'TikTok Content Posting API',
    description: 'Token oficial de app aprovado com escopo video.publish.',
    placeholder: 'act....',
  },
];

export default function IntegrationsPage() {
  const { toast } = useToast();
  const [rows, setRows] = useState<IntegrationRow[]>([]);
  const [fallbacks, setFallbacks] = useState<ServerFallbacks | null>(null);
  const [inputs, setInputs] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [savingKey, setSavingKey] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/integrations');
      if (res.ok) {
        const json = (await res.json()) as {
          integrations: IntegrationRow[];
          serverFallbacks: ServerFallbacks;
        };
        setRows(json.integrations);
        setFallbacks(json.serverFallbacks);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function saveKey(provider: string) {
    const apiKey = inputs[provider]?.trim();
    if (!apiKey) {
      toast({ title: 'Informe a chave antes de salvar', variant: 'error' });
      return;
    }
    setSavingKey(provider);
    try {
      const res = await fetch('/api/integrations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider, api_key: apiKey, action: 'save' }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: 'Erro ao salvar chave', description: json.error, variant: 'error' });
        return;
      }
      toast({
        title: 'Chave criptografada e salva com segurança!',
        variant: 'success',
      });
      setInputs((prev) => ({ ...prev, [provider]: '' }));
      await load();
    } finally {
      setSavingKey(null);
    }
  }

  async function disconnectKey(provider: string) {
    setSavingKey(provider);
    try {
      const res = await fetch('/api/integrations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider, action: 'disconnect' }),
      });
      if (res.ok) {
        toast({ title: 'Integração desconectada', variant: 'info' });
        await load();
      }
    } finally {
      setSavingKey(null);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-white">Integrações</h1>
        <p className="mt-1 text-sm text-zinc-400">
          Cofre criptografado AES-256-GCM para chaves de IA e adaptadores oficiais das plataformas. Chaves privadas nunca são expostas ao frontend.
        </p>
      </div>

      <Card className="flex flex-wrap items-center justify-between gap-4 border-indigo-500/25 bg-indigo-500/5 p-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-400">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-semibold text-white">
              YouTube Data API v3 (OAuth 2.0 Oficial) & FFmpeg Worker
            </p>
            <p className="text-xs text-zinc-400">
              Conecte canais individuais do YouTube diretamente na aba{' '}
              <strong className="text-zinc-200">Meus canais</strong>.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Badge
            className={
              fallbacks?.youtubeOAuthApp
                ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300'
                : 'border-zinc-700 text-zinc-400'
            }
          >
            YouTube OAuth App: {fallbacks?.youtubeOAuthApp ? 'Configurado' : 'Pendente no env'}
          </Badge>
          <Badge
            className={
              fallbacks?.fastapiWorker
                ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300'
                : 'border-amber-500/25 bg-amber-500/10 text-amber-300'
            }
          >
            Worker FFmpeg: {fallbacks?.fastapiWorker ? 'Configurado' : 'Pendente no env'}
          </Badge>
        </div>
      </Card>

      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Skeleton className="h-44" />
          <Skeleton className="h-44" />
          <Skeleton className="h-44" />
          <Skeleton className="h-44" />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {PROVIDERS.map((prov) => {
            const current = rows.find((r) => r.provider === prov.key);
            const hasEnvFallback = Boolean(
              fallbacks &&
                prov.key in fallbacks &&
                fallbacks[prov.key as keyof ServerFallbacks]
            );
            const isConnected = current?.status === 'connected' || hasEnvFallback;
            return (
              <Card key={prov.key} className="space-y-4 p-5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <KeyRound className="h-4 w-4 text-indigo-400" />
                      <h3 className="text-sm font-semibold text-white">{prov.name}</h3>
                    </div>
                    <p className="mt-1 text-xs text-zinc-400">{prov.description}</p>
                  </div>
                  <Badge
                    className={
                      isConnected
                        ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300'
                        : 'border-zinc-700 text-zinc-400'
                    }
                  >
                    {current?.status === 'connected' ? (
                      <>
                        <CheckCircle2 className="h-3 w-3" /> Conectado
                      </>
                    ) : hasEnvFallback ? (
                      <>
                        <CheckCircle2 className="h-3 w-3" /> Ativo via .env
                      </>
                    ) : (
                      'Não configurado'
                    )}
                  </Badge>
                </div>

                {current?.key_hint && (
                  <div className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-[#0B0B0E] px-3 py-2 text-xs">
                    <span className="flex items-center gap-1.5 text-zinc-400">
                      <Lock className="h-3.5 w-3.5 text-emerald-400" />
                      Chave armazenada: <code className="font-mono text-zinc-200">{current.key_hint}</code>
                    </span>
                    <button
                      onClick={() => disconnectKey(prov.key)}
                      className="inline-flex items-center gap-1 text-rose-400 hover:text-rose-300"
                    >
                      <Unplug className="h-3 w-3" />
                      Remover
                    </button>
                  </div>
                )}

                <div className="flex gap-2">
                  <Input
                    type="password"
                    value={inputs[prov.key] ?? ''}
                    onChange={(e) =>
                      setInputs((prev) => ({ ...prev, [prov.key]: e.target.value }))
                    }
                    placeholder={prov.placeholder}
                  />
                  <Button
                    loading={savingKey === prov.key}
                    onClick={() => saveKey(prov.key)}
                  >
                    Salvar
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
