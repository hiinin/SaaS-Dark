export type PlatformType = 'youtube' | 'youtube_shorts' | 'tiktok' | 'instagram_reels';

export type ProductionStatus =
  | 'queued'
  | 'researching'
  | 'scripting'
  | 'reviewing'
  | 'narrating'
  | 'visuals'
  | 'editing'
  | 'awaiting_approval'
  | 'scheduled'
  | 'published'
  | 'failed';

export type AgentKey =
  | 'researcher'
  | 'scriptwriter'
  | 'reviewer'
  | 'narrator'
  | 'visual'
  | 'editor'
  | 'publisher'
  | 'analyst';

export interface NavItem {
  label: string;
  href: string;
  icon: string;
}

export const NAV_ITEMS: NavItem[] = [
  { label: 'Dashboard', href: '/dashboard', icon: 'LayoutDashboard' },
  { label: 'Meus canais', href: '/channels', icon: 'Tv' },
  { label: 'Central de produção', href: '/production', icon: 'Kanban' },
  { label: 'Esteiras de automação', href: '/pipelines', icon: 'Workflow' },
  { label: 'Biblioteca de conteúdos', href: '/library', icon: 'FolderOpen' },
  { label: 'Calendário editorial', href: '/calendar', icon: 'Calendar' },
  { label: 'Agentes de IA', href: '/agents', icon: 'Bot' },
  { label: 'Integrações', href: '/integrations', icon: 'Plug' },
  { label: 'Analytics', href: '/analytics', icon: 'BarChart3' },
  { label: 'Custos e consumo', href: '/costs', icon: 'Coins' },
  { label: 'Configurações', href: '/settings', icon: 'Settings' },
];

export interface ProductionStageMeta {
  key: ProductionStatus;
  label: string;
  agentKey: AgentKey | null;
  progress: number;
  badgeClass: string;
  dotClass: string;
}

export const PRODUCTION_STAGES: ProductionStageMeta[] = [
  {
    key: 'queued',
    label: 'Na fila',
    agentKey: null,
    progress: 5,
    badgeClass: 'bg-zinc-800/80 text-zinc-300 border-zinc-700/60',
    dotClass: 'bg-zinc-400',
  },
  {
    key: 'researching',
    label: 'Pesquisando',
    agentKey: 'researcher',
    progress: 18,
    badgeClass: 'bg-sky-500/10 text-sky-300 border-sky-500/25',
    dotClass: 'bg-sky-400',
  },
  {
    key: 'scripting',
    label: 'Criando roteiro',
    agentKey: 'scriptwriter',
    progress: 32,
    badgeClass: 'bg-indigo-500/10 text-indigo-300 border-indigo-500/25',
    dotClass: 'bg-indigo-400',
  },
  {
    key: 'reviewing',
    label: 'Revisando',
    agentKey: 'reviewer',
    progress: 45,
    badgeClass: 'bg-violet-500/10 text-violet-300 border-violet-500/25',
    dotClass: 'bg-violet-400',
  },
  {
    key: 'narrating',
    label: 'Gerando narração',
    agentKey: 'narrator',
    progress: 60,
    badgeClass: 'bg-purple-500/10 text-purple-300 border-purple-500/25',
    dotClass: 'bg-purple-400',
  },
  {
    key: 'visuals',
    label: 'Criando elementos visuais',
    agentKey: 'visual',
    progress: 74,
    badgeClass: 'bg-fuchsia-500/10 text-fuchsia-300 border-fuchsia-500/25',
    dotClass: 'bg-fuchsia-400',
  },
  {
    key: 'editing',
    label: 'Editando vídeo',
    agentKey: 'editor',
    progress: 86,
    badgeClass: 'bg-blue-500/10 text-blue-300 border-blue-500/25',
    dotClass: 'bg-blue-400',
  },
  {
    key: 'awaiting_approval',
    label: 'Aguardando aprovação',
    agentKey: 'publisher',
    progress: 92,
    badgeClass: 'bg-amber-500/10 text-amber-300 border-amber-500/25',
    dotClass: 'bg-amber-400',
  },
  {
    key: 'scheduled',
    label: 'Agendado',
    agentKey: 'publisher',
    progress: 96,
    badgeClass: 'bg-cyan-500/10 text-cyan-300 border-cyan-500/25',
    dotClass: 'bg-cyan-400',
  },
  {
    key: 'published',
    label: 'Publicado',
    agentKey: 'publisher',
    progress: 100,
    badgeClass: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/25',
    dotClass: 'bg-emerald-400',
  },
  {
    key: 'failed',
    label: 'Falhou',
    agentKey: null,
    progress: 0,
    badgeClass: 'bg-rose-500/10 text-rose-300 border-rose-500/25',
    dotClass: 'bg-rose-400',
  },
];

export interface AgentDefinition {
  key: AgentKey;
  code: string;
  name: string;
  role: string;
  defaultProvider: string;
  defaultModel: string;
  responsibilities: string[];
  defaultPrompt: string;
  defaultSettings: Record<string, unknown>;
}

export const AGENT_DEFINITIONS: AgentDefinition[] = [
  {
    key: 'researcher',
    code: 'Agente 01',
    name: 'Pesquisador',
    role: 'Descoberta de pautas e tendências',
    defaultProvider: 'groq',
    defaultModel: 'llama-3.3-70b-versatile',
    responsibilities: [
      'Identificar temas relevantes para o nicho',
      'Pesquisar assuntos e ângulos de alto interesse',
      'Identificar tendências e registrar referências',
      'Evitar temas repetitivos no canal',
    ],
    defaultPrompt:
      'Você é um pesquisador especialista em canais Dark. Identifique ângulos virais, fatos verificáveis, tendências e referências sem repetir pautas anteriores.',
    defaultSettings: { temperature: 0.7 },
  },
  {
    key: 'scriptwriter',
    code: 'Agente 02',
    name: 'Roteirista',
    role: 'Criação de roteiros de alta retenção',
    defaultProvider: 'groq',
    defaultModel: 'llama-3.3-70b-versatile',
    responsibilities: [
      'Criar roteiros originais com ganchos iniciais fortes',
      'Estruturar introdução, desenvolvimento e encerramento',
      'Adaptar duração ao formato (Shorts/Reels/Longo)',
      'Preparar chamadas para ação naturais',
    ],
    defaultPrompt:
      'Você é um roteirista de alta retenção. Crie ganchos nos primeiros 3 segundos, narrativa envolvente, ritmo dinâmico e CTA clara.',
    defaultSettings: { temperature: 0.75 },
  },
  {
    key: 'reviewer',
    code: 'Agente 03',
    name: 'Revisor',
    role: 'Qualidade editorial e conformidade',
    defaultProvider: 'groq',
    defaultModel: 'llama-3.3-70b-versatile',
    responsibilities: [
      'Revisar gramática e fluidez da narração',
      'Verificar coerência e afirmações sem fontes',
      'Avaliar originalidade e riscos de direitos autorais',
      'Aprovar ou solicitar ajustes antes da produção',
    ],
    defaultPrompt:
      'Você é um editor-chefe rigoroso. Revise gramática, coerência, originalidade, riscos de direitos autorais e aprove ou peça ajustes.',
    defaultSettings: { temperature: 0.2 },
  },
  {
    key: 'narrator',
    code: 'Agente 04',
    name: 'Narrador',
    role: 'Síntese de voz neural',
    defaultProvider: 'elevenlabs',
    defaultModel: 'eleven_multilingual_v2',
    responsibilities: [
      'Transformar roteiro aprovado em áudio MP3',
      'Integrar com ElevenLabs e vozes configuradas',
      'Controlar velocidade, estabilidade e entonação',
      'Persistir arquivos de áudio no Storage privado',
    ],
    defaultPrompt:
      'Converta o roteiro aprovado em narração natural com pausas dramáticas e entonação adequada ao nicho.',
    defaultSettings: {
      voice_id: '21m00Tcm4TlvDq8ikWAM',
      stability: 0.5,
      similarity_boost: 0.75,
      speed: 1.0,
    },
  },
  {
    key: 'visual',
    code: 'Agente 05',
    name: 'Visual',
    role: 'Direção de arte e mídia licenciada',
    defaultProvider: 'pexels',
    defaultModel: 'pexels-stock-v1',
    responsibilities: [
      'Pesquisar vídeos e fotos licenciados na Pexels API',
      'Gerar imagens inéditas por IA quando necessário',
      'Organizar recursos cena a cena com o roteiro',
      'Registrar origem, autor e termos de uso',
    ],
    defaultPrompt:
      'Selecione e gere mídias visuais de alta qualidade por cena, registrando sempre a fonte e licença de uso.',
    defaultSettings: { prefer_stock: true, generate_ai_images: true, scenes_count: 5 },
  },
  {
    key: 'editor',
    code: 'Agente 06',
    name: 'Editor',
    role: 'Montagem e renderização FFmpeg',
    defaultProvider: 'ffmpeg',
    defaultModel: 'ffmpeg-worker-v1',
    responsibilities: [
      'Sincronizar narração, imagens e clipes de apoio',
      'Gerar e queimar legendas (SRT)',
      'Aplicar transições e trilha sonora autorizada',
      'Renderizar em 9:16 ou 16:9 via FFmpeg',
    ],
    defaultPrompt:
      'Sincronize narração, cenas visuais, transições, legendas queimadas e trilha autorizada via FFmpeg na proporção alvo.',
    defaultSettings: { burn_subtitles: true, fps: 30, music_volume: 0.12 },
  },
  {
    key: 'publisher',
    code: 'Agente 07',
    name: 'Publicador',
    role: 'SEO, thumbnail e publicação oficial',
    defaultProvider: 'groq',
    defaultModel: 'llama-3.3-70b-versatile',
    responsibilities: [
      'Gerar título magnético, descrição SEO e hashtags',
      'Criar conceito e imagem de thumbnail',
      'Respeitar aprovação manual antes da publicação',
      'Agendar e publicar usando APIs oficiais (OAuth)',
    ],
    defaultPrompt:
      'Gere títulos magnéticos, descrições SEO, hashtags e conceito de thumbnail, respeitando aprovação manual antes da publicação.',
    defaultSettings: { require_manual_approval: true },
  },
  {
    key: 'analyst',
    code: 'Agente 08',
    name: 'Analista',
    role: 'Métricas, retenção e otimização',
    defaultProvider: 'groq',
    defaultModel: 'llama-3.3-70b-versatile',
    responsibilities: [
      'Coletar métricas reais das plataformas conectadas',
      'Avaliar visualizações, retenção e engajamento',
      'Identificar formatos e temas vencedores',
      'Sugerir melhorias acionáveis para futuras produções',
    ],
    defaultPrompt:
      'Analise visualizações, retenção e engajamento das publicações e proponha melhorias práticas para os próximos vídeos.',
    defaultSettings: { temperature: 0.4 },
  },
];

export const PLATFORM_CONFIGS: Record<
  PlatformType,
  {
    label: string;
    aspectRatio: '9:16' | '16:9';
    badgeClass: string;
    oauthSupported: boolean;
    integrationNote: string;
  }
> = {
  youtube: {
    label: 'YouTube',
    aspectRatio: '16:9',
    badgeClass: 'bg-red-500/10 text-red-300 border-red-500/25',
    oauthSupported: true,
    integrationNote: 'OAuth 2.0 oficial via YouTube Data API v3',
  },
  youtube_shorts: {
    label: 'YouTube Shorts',
    aspectRatio: '9:16',
    badgeClass: 'bg-rose-500/10 text-rose-300 border-rose-500/25',
    oauthSupported: true,
    integrationNote: 'OAuth 2.0 oficial via YouTube Data API v3 (formato vertical)',
  },
  tiktok: {
    label: 'TikTok',
    aspectRatio: '9:16',
    badgeClass: 'bg-cyan-500/10 text-cyan-300 border-cyan-500/25',
    oauthSupported: false,
    integrationNote: 'Adaptador oficial via TikTok Content Posting API (requer aprovação do app)',
  },
  instagram_reels: {
    label: 'Instagram Reels',
    aspectRatio: '9:16',
    badgeClass: 'bg-pink-500/10 text-pink-300 border-pink-500/25',
    oauthSupported: false,
    integrationNote: 'Adaptador oficial via Meta Instagram Graph API (conta Business/Creator)',
  },
};

export const STAGE_MAP = Object.fromEntries(
  PRODUCTION_STAGES.map((s) => [s.key, s])
) as Record<ProductionStatus, ProductionStageMeta>;

export const AGENT_MAP = Object.fromEntries(
  AGENT_DEFINITIONS.map((a) => [a.key, a])
) as Record<AgentKey, AgentDefinition>;
