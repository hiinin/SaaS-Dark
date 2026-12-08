'use client';

import React, { useEffect, useState } from 'react';
import { ExternalLink, FileText, Film, FolderOpen, Image as ImageIcon, Mic } from 'lucide-react';
import { Badge, Card, EmptyState, Select, Skeleton } from '@/components/ui/primitives';
import { formatDateTime } from '@/lib/utils';

interface AssetItem {
  id: string;
  asset_type: string;
  external_url: string | null;
  storage_path: string | null;
  source_provider: string | null;
  license_info: string | null;
  attribution: string | null;
  created_at: string;
  channels?: { name: string } | null;
  productions?: { title: string; topic: string } | null;
}

const ASSET_LABELS: Record<string, string> = {
  script: 'Roteiro',
  audio: 'Narração MP3',
  image: 'Imagem IA',
  stock_video: 'Stock Video',
  subtitle: 'Legenda SRT',
  rendered_video: 'Vídeo Renderizado',
  thumbnail: 'Thumbnail',
};

export default function LibraryPage() {
  const [assets, setAssets] = useState<AssetItem[]>([]);
  const [filterType, setFilterType] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        if (filterType) params.set('asset_type', filterType);
        const res = await fetch(`/api/library?${params.toString()}`);
        if (res.ok) {
          const json = (await res.json()) as { assets: AssetItem[] };
          setAssets(json.assets);
        }
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [filterType]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            Biblioteca de conteúdos
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Roteiros, narrações, mídias licenciadas e vídeos renderizados com rastreabilidade de origem
          </p>
        </div>
        <Select
          value={filterType}
          onChange={(e) => setFilterType(e.target.value)}
          className="sm:w-56"
        >
          <option value="">Todos os tipos</option>
          <option value="rendered_video">Vídeos renderizados</option>
          <option value="audio">Narrações MP3</option>
          <option value="stock_video">Vídeos de apoio (Pexels)</option>
          <option value="image">Imagens IA</option>
          <option value="script">Roteiros</option>
          <option value="thumbnail">Thumbnails</option>
        </Select>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          <Skeleton className="h-44" />
          <Skeleton className="h-44" />
          <Skeleton className="h-44" />
        </div>
      ) : assets.length === 0 ? (
        <EmptyState
          icon={<FolderOpen className="h-5 w-5" />}
          title="Biblioteca vazia"
          description="Os arquivos gerados pelos agentes (roteiros, áudios, imagens, clipes e vídeos renderizados) aparecerão automaticamente aqui."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {assets.map((asset) => (
            <Card key={asset.id} className="flex flex-col justify-between p-4">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <Badge className="border-indigo-500/25 bg-indigo-500/10 text-indigo-300">
                    {ASSET_LABELS[asset.asset_type] ?? asset.asset_type}
                  </Badge>
                  {asset.source_provider && <Badge>{asset.source_provider}</Badge>}
                </div>

                <p className="line-clamp-1 text-sm font-medium text-white">
                  {asset.productions?.title || asset.productions?.topic || 'Ativo de produção'}
                </p>

                {asset.channels?.name && (
                  <p className="text-xs text-zinc-400">Canal: {asset.channels.name}</p>
                )}

                {asset.license_info && (
                  <p className="rounded-lg border border-white/[0.06] bg-[#0B0B0E] p-2 text-[11px] text-zinc-400">
                    {asset.license_info}
                    {asset.attribution ? ` · ${asset.attribution}` : ''}
                  </p>
                )}

                {asset.external_url && asset.asset_type === 'audio' && (
                  <audio controls className="w-full" src={asset.external_url} />
                )}
              </div>

              <div className="mt-3 flex items-center justify-between border-t border-white/[0.06] pt-3 text-[11px] text-zinc-500">
                <span>{formatDateTime(asset.created_at)}</span>
                <div className="flex items-center gap-2">
                  {asset.asset_type === 'image' && <ImageIcon className="h-3.5 w-3.5" />}
                  {asset.asset_type === 'audio' && <Mic className="h-3.5 w-3.5" />}
                  {asset.asset_type === 'rendered_video' && <Film className="h-3.5 w-3.5" />}
                  {asset.asset_type === 'script' && <FileText className="h-3.5 w-3.5" />}
                  {asset.external_url && (
                    <a
                      href={asset.external_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-indigo-400 hover:underline"
                    >
                      Abrir <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
