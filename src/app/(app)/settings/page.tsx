'use client';

import React, { useEffect, useState } from 'react';
import { Building2, CheckCircle2, Save, Shield, User } from 'lucide-react';
import { Badge, Button, Card, Input, Skeleton } from '@/components/ui/primitives';
import { useToast } from '@/components/ui/ToastProvider';

interface SettingsData {
  user: { id: string; email: string | null };
  profile: {
    full_name: string | null;
    plan_tier: string;
    monthly_video_limit: number;
    organizations?: { name: string; plan_tier: string } | null;
  } | null;
  diagnostics: {
    supabaseConfigured: boolean;
    fastapiWorkerConfigured: boolean;
    youtubeOAuthConfigured: boolean;
  };
}

export default function SettingsPage() {
  const { toast } = useToast();
  const [data, setData] = useState<SettingsData | null>(null);
  const [fullName, setFullName] = useState('');
  const [orgName, setOrgName] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch('/api/settings');
        if (res.ok) {
          const json = (await res.json()) as SettingsData;
          setData(json);
          setFullName(json.profile?.full_name || '');
          setOrgName(json.profile?.organizations?.name || '');
        }
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          full_name: fullName,
          organization_name: orgName,
        }),
      });
      if (res.ok) {
        toast({ title: 'Configurações salvas!', variant: 'success' });
      } else {
        toast({ title: 'Erro ao salvar configurações', variant: 'error' });
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-white">Configurações</h1>
        <p className="mt-1 text-sm text-zinc-400">
          Perfil do usuário, organização multi-tenant, plano de assinatura e diagnóstico do ambiente
        </p>
      </div>

      {loading ? (
        <div className="space-y-4">
          <Skeleton className="h-52" />
          <Skeleton className="h-44" />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <Card className="space-y-5 p-6 lg:col-span-2">
            <div className="flex items-center gap-2.5 border-b border-white/[0.06] pb-3">
              <User className="h-4 w-4 text-indigo-400" />
              <h2 className="text-sm font-semibold text-white">Perfil e Organização</h2>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-300">E-mail</label>
                <Input disabled value={data?.user.email ?? 'Não autenticado'} />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                  Nome completo
                </label>
                <Input
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Seu nome"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                  Nome da Organização / Estúdio
                </label>
                <div className="relative">
                  <Building2 className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-zinc-500" />
                  <Input
                    value={orgName}
                    onChange={(e) => setOrgName(e.target.value)}
                    placeholder="Meu Estúdio Dark"
                    className="pl-9"
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <Button type="submit" loading={saving}>
                  <Save className="h-4 w-4" />
                  Salvar alterações
                </Button>
              </div>
            </form>
          </Card>

          <div className="space-y-6">
            <Card className="space-y-3 p-5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-white">Plano atual</h2>
                <Badge className="border-indigo-500/30 bg-indigo-500/15 uppercase text-indigo-300">
                  {data?.profile?.plan_tier || 'free'}
                </Badge>
              </div>
              <p className="text-xs text-zinc-400">
                Arquitetura preparada para planos Free, Pro e Agency com isolamento via RLS no PostgreSQL.
              </p>
              <div className="rounded-lg border border-white/[0.06] bg-[#0B0B0E] p-3 text-xs">
                <span className="text-zinc-500">Limite mensal de vídeos</span>
                <p className="mt-0.5 font-mono text-sm font-semibold text-zinc-100">
                  {data?.profile?.monthly_video_limit ?? 30} vídeos / mês
                </p>
              </div>
            </Card>

            <Card className="space-y-3 p-5">
              <div className="flex items-center gap-2">
                <Shield className="h-4 w-4 text-emerald-400" />
                <h2 className="text-sm font-semibold text-white">Diagnóstico da Infra</h2>
              </div>
              <div className="space-y-2 text-xs">
                <DiagItem label="Supabase Auth + RLS" ok={Boolean(data?.diagnostics.supabaseConfigured)} />
                <DiagItem
                  label="Worker FastAPI + FFmpeg"
                  ok={Boolean(data?.diagnostics.fastapiWorkerConfigured)}
                />
                <DiagItem
                  label="YouTube OAuth App"
                  ok={Boolean(data?.diagnostics.youtubeOAuthConfigured)}
                />
              </div>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}

function DiagItem({ label, ok }: { label: string; ok: boolean }) {
  return (
    <div className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-[#0B0B0E] px-3 py-2">
      <span className="text-zinc-300">{label}</span>
      <span className={`inline-flex items-center gap-1 ${ok ? 'text-emerald-400' : 'text-amber-400'}`}>
        <CheckCircle2 className="h-3.5 w-3.5" />
        {ok ? 'Ativo' : 'Pendente'}
      </span>
    </div>
  );
}
