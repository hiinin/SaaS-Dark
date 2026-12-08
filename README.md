# SaaS Dark

Fábrica autônoma de conteúdo para canais Dark no **YouTube**, **YouTube Shorts**, **TikTok** e **Instagram Reels**, organizada em uma esteira de produção com 8 agentes de inteligência artificial independentes, Supabase (Auth, PostgreSQL com RLS, Storage e Realtime), Next.js + TypeScript na Vercel e worker Python FastAPI + FFmpeg.

## Arquitetura

- **Frontend & API Gateway (Next.js 15 / Vercel):**
  - Autenticação real via Supabase Auth (`/login`, `/signup`, `/forgot-password`, `/reset-password`).
  - Proteção de rotas via Middleware + isolamento completo por usuário/organização via Row Level Security (RLS).
  - 11 módulos no painel: Dashboard, Meus canais, Central de produção (Kanban 11 colunas com Supabase Realtime), Esteiras de automação, Biblioteca de conteúdos, Calendário editorial, Agentes de IA, Integrações (criptografia AES-256-GCM), Analytics, Custos e consumo, Configurações.
  - Arquitetura modular de provedores de IA (`src/lib/agents/providers/*`) para OpenAI, ElevenLabs, Pexels API, OpenAI Images e adaptadores oficiais de publicação (YouTube OAuth 2.0, Meta Instagram Graph API e TikTok Content Posting API).
- **Banco de dados, Storage e Realtime (`supabase/migrations/`):**
  - `001_initial_schema.sql` — Tabelas multi-tenant, gatilho `handle_new_user()` que cria organização, perfil e os 8 agentes padrão.
  - `002_rls_policies.sql` — Políticas RLS estritas em todas as tabelas privadas.
  - `003_storage_and_realtime.sql` — Bucket privado `saas-dark-media` e publicação Realtime em `productions` e `production_logs`.
- **Worker de Renderização & Filas (`backend/`):**
  - Serviço Python FastAPI com fila Redis (fallback assíncrono em memória) e renderização automatizada em **FFmpeg** (`9:16` 1080×1920 e `16:9` 1920×1080) com sincronização de áudio, legendas `.srt` e mixagem de trilha.

## Setup Rápido

### 1. Banco de Dados (Supabase)
No **SQL Editor** do seu projeto Supabase, execute em ordem:
1. `supabase/migrations/001_initial_schema.sql`
2. `supabase/migrations/002_rls_policies.sql`
3. `supabase/migrations/003_storage_and_realtime.sql`

### 2. Variáveis de Ambiente
Copie `.env.example` para `.env.local` (ou configure na Vercel):
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `APP_ENCRYPTION_KEY` (chave aleatória com 32+ caracteres para criptografia das API keys dos usuários)
- Opcionais: `OPENAI_API_KEY`, `ELEVENLABS_API_KEY`, `PEXELS_API_KEY`, `YOUTUBE_CLIENT_ID`, `YOUTUBE_CLIENT_SECRET`, `FASTAPI_BACKEND_URL`, `FASTAPI_INTERNAL_SECRET`, `CRON_SECRET`.

### 3. Executar Frontend Localmente
```bash
npm install
npm run dev
```

### 4. Executar Worker Python + FFmpeg (Docker)
```bash
cd backend
docker compose up --build
```
