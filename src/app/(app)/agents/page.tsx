'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Bot, Save } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  Input,
  Select,
  Skeleton,
  Switch,
  Textarea,
} from '@/components/ui/primitives';
import { useToast } from '@/components/ui/ToastProvider';
import { AGENT_DEFINITIONS, type AgentKey } from '@/lib/constants';

interface AgentConfigRow {
  agent_key: AgentKey;
  is_enabled: boolean;
  provider: string;
  model: string;
  system_prompt: string;
  settings: Record<string, unknown>;
}

export default function AgentsPage() {
  const { toast } = useToast();
  const [configs, setConfigs] = useState<Record<string, AgentConfigRow>>({});
  const [loading, setLoading] = useState(true);
  const [savingKey, setSavingKey] = useState<string | null>(null);

  const loadAgents = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/agents');
      if (res.ok) {
        const json = (await res.json()) as { agents: AgentConfigRow[] };
        const mapped: Record<string, AgentConfigRow> = {};
        for (const row of json.agents) {
          mapped[row.agent_key] = row;
        }
        setConfigs(mapped);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAgents();
  }, [loadAgents]);

  function getAgentState(key: AgentKey): AgentConfigRow {
    const existing = configs[key];
    if (existing) return existing;
    const def = AGENT_DEFINITIONS.find((a) => a.key === key)!;
    return {
      agent_key: key,
      is_enabled: true,
      provider: def.defaultProvider,
      model: def.defaultModel,
      system_prompt: def.defaultPrompt,
      settings: def.defaultSettings,
    };
  }

  function updateField(key: AgentKey, patch: Partial<AgentConfigRow>) {
    const current = getAgentState(key);
    setConfigs((prev) => ({
      ...prev,
      [key]: { ...current, ...patch },
    }));
  }

  async function saveAgent(key: AgentKey) {
    const row = getAgentState(key);
    setSavingKey(key);
    try {
      const res = await fetch('/api/agents', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(row),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: 'Erro ao salvar agente', description: json.error, variant: 'error' });
        return;
      }
      toast({ title: 'Configuração do agente salva!', variant: 'success' });
    } finally {
      setSavingKey(null);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-white">Agentes de IA</h1>
        <p className="mt-1 text-sm text-zinc-400">
          Arquitetura modular de 8 agentes autônomos encadeados. Troque provedores, modelos e instruções sem reescrever fluxos.
        </p>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Skeleton className="h-72" />
          <Skeleton className="h-72" />
          <Skeleton className="h-72" />
          <Skeleton className="h-72" />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {AGENT_DEFINITIONS.map((def) => {
            const state = getAgentState(def.key);
            return (
              <Card key={def.key} className="space-y-4 p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-indigo-500/25 bg-indigo-500/10 text-indigo-400">
                      <Bot className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <Badge className="border-indigo-500/25 bg-indigo-500/10 text-indigo-300">
                          {def.code}
                        </Badge>
                        <h3 className="text-base font-semibold text-white">{def.name}</h3>
                      </div>
                      <p className="mt-0.5 text-xs text-zinc-400">{def.role}</p>
                    </div>
                  </div>
                  <Switch
                    checked={state.is_enabled}
                    onChange={(val) => updateField(def.key, { is_enabled: val })}
                  />
                </div>

                <ul className="space-y-1 rounded-lg border border-white/[0.06] bg-[#0B0B0E] p-3 text-xs text-zinc-400">
                  {def.responsibilities.map((r) => (
                    <li key={r}>• {r}</li>
                  ))}
                </ul>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-zinc-400">
                      Provedor
                    </label>
                    <Select
                      value={state.provider}
                      onChange={(e) => {
                        const nextProvider = e.target.value;
                        let nextModel = state.model;
                        if (
                          nextProvider === 'groq' &&
                          (state.model.startsWith('gpt-') || state.model.startsWith('gemini-'))
                        ) {
                          nextModel = 'llama-3.3-70b-versatile';
                        } else if (
                          nextProvider === 'gemini' &&
                          !state.model.startsWith('gemini-')
                        ) {
                          nextModel = 'gemini-2.5-flash';
                        } else if (
                          nextProvider === 'openai' &&
                          !state.model.startsWith('gpt-')
                        ) {
                          nextModel = 'gpt-4o-mini';
                        }
                        updateField(def.key, { provider: nextProvider, model: nextModel });
                      }}
                    >
                      <option value="groq">Groq (Gratuito — Llama 3.3 70B)</option>
                      <option value="gemini">Google Gemini (Gratuito)</option>
                      <option value="openai">OpenAI</option>
                      <option value="elevenlabs">ElevenLabs</option>
                      <option value="pexels">Pexels API</option>
                      <option value="openai_images">OpenAI Images</option>
                      <option value="ffmpeg">FFmpeg Worker</option>
                    </Select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-zinc-400">
                      Modelo / Engine
                    </label>
                    <Input
                      value={state.model}
                      onChange={(e) => updateField(def.key, { model: e.target.value })}
                    />
                  </div>
                </div>

                {def.key === 'narrator' && (
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-zinc-400">
                      Voice ID (ElevenLabs)
                    </label>
                    <Input
                      value={String(state.settings?.voice_id ?? '')}
                      onChange={(e) =>
                        updateField(def.key, {
                          settings: { ...state.settings, voice_id: e.target.value },
                        })
                      }
                      placeholder="21m00Tcm4TlvDq8ikWAM"
                    />
                  </div>
                )}

                <div>
                  <label className="mb-1 block text-[11px] font-medium text-zinc-400">
                    Prompt / Diretriz do agente
                  </label>
                  <Textarea
                    rows={3}
                    value={state.system_prompt}
                    onChange={(e) => updateField(def.key, { system_prompt: e.target.value })}
                  />
                </div>

                <div className="flex justify-end">
                  <Button
                    size="sm"
                    loading={savingKey === def.key}
                    onClick={() => saveAgent(def.key)}
                  >
                    <Save className="h-3.5 w-3.5" />
                    Salvar agente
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
