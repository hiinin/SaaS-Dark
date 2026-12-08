'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  AlertTriangle,
  BarChart3,
  Bot,
  Calendar,
  Coins,
  FolderOpen,
  Kanban,
  LayoutDashboard,
  LogOut,
  Menu,
  Plug,
  Settings,
  Sparkles,
  Tv,
  Workflow,
  X,
} from 'lucide-react';
import { NAV_ITEMS } from '@/lib/constants';
import { createClient } from '@/lib/supabase/client';
import { cn } from '@/lib/utils';

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  LayoutDashboard,
  Tv,
  Kanban,
  Workflow,
  FolderOpen,
  Calendar,
  Bot,
  Plug,
  BarChart3,
  Coins,
  Settings,
};

export function AppShell({
  children,
  userEmail,
  userName,
  supabaseConfigured,
}: {
  children: React.ReactNode;
  userEmail: string | null;
  userName: string | null;
  supabaseConfigured: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);

  async function handleLogout() {
    const supabase = createClient();
    if (supabase) {
      await supabase.auth.signOut();
    }
    router.push('/login');
    router.refresh();
  }

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-[#0B0B0E] px-3 py-5">
      <div>
        <Link href="/dashboard" className="mb-6 flex items-center gap-2.5 px-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 shadow-md shadow-indigo-500/25">
            <Sparkles className="h-4 w-4 text-white" />
          </div>
          <div>
            <p className="text-sm font-semibold tracking-tight text-white">SaaS Dark</p>
            <p className="text-[11px] text-zinc-500">AI Content Factory</p>
          </div>
        </Link>

        <nav className="space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = ICON_MAP[item.icon] ?? LayoutDashboard;
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={cn(
                  'group flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-all',
                  active
                    ? 'bg-gradient-to-r from-indigo-500/15 to-violet-500/10 text-white border border-indigo-500/25'
                    : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-100 border border-transparent'
                )}
              >
                <Icon
                  className={cn(
                    'h-4 w-4 shrink-0 transition-colors',
                    active ? 'text-indigo-400' : 'text-zinc-500 group-hover:text-zinc-300'
                  )}
                />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="space-y-3 border-t border-white/[0.06] pt-4">
        <div className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-[#111114] px-3 py-2">
          <div className="flex items-center gap-2">
            <span
              className={cn(
                'h-2 w-2 rounded-full',
                supabaseConfigured ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
              )}
            />
            <span className="text-[11px] font-medium text-zinc-300">
              {supabaseConfigured ? 'Realtime ativo' : 'Modo setup'}
            </span>
          </div>
          <span className="font-mono text-[10px] text-zinc-500">v1.0</span>
        </div>

        <div className="flex items-center justify-between gap-2 px-1">
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-zinc-200">
              {userName || userEmail || 'Workspace Dark'}
            </p>
            {userEmail && <p className="truncate text-[11px] text-zinc-500">{userEmail}</p>}
          </div>
          {supabaseConfigured && (
            <button
              onClick={handleLogout}
              title="Sair"
              className="rounded-lg p-1.5 text-zinc-400 hover:bg-white/[0.06] hover:text-rose-300"
            >
              <LogOut className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#09090B] text-zinc-100">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-white/[0.06] lg:block">
        <div className="sticky top-0 h-screen overflow-y-auto">{sidebarContent}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/75 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 w-64 border-r border-white/[0.08]">
            <button
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-4 rounded-lg p-1 text-zinc-400 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-white/[0.06] bg-[#09090B]/85 px-4 backdrop-blur-md lg:hidden">
          <button
            onClick={() => setMobileOpen(true)}
            className="rounded-lg p-1.5 text-zinc-300 hover:bg-white/[0.06]"
          >
            <Menu className="h-5 w-5" />
          </button>
          <span className="text-sm font-semibold text-white">SaaS Dark</span>
          <div className="w-8" />
        </header>

        {!supabaseConfigured && (
          <div className="border-b border-amber-500/20 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200 sm:px-6">
            <div className="mx-auto flex max-w-7xl items-center gap-2.5">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
              <p>
                <strong>Configuração pendente do Supabase:</strong> defina{' '}
                <code className="rounded bg-black/30 px-1 py-0.5 font-mono">
                  NEXT_PUBLIC_SUPABASE_URL
                </code>{' '}
                e{' '}
                <code className="rounded bg-black/30 px-1 py-0.5 font-mono">
                  NEXT_PUBLIC_SUPABASE_ANON_KEY
                </code>{' '}
                na Vercel e execute as migrations em{' '}
                <code className="rounded bg-black/30 px-1 py-0.5 font-mono">
                  supabase/migrations/
                </code>{' '}
                para ativar autenticação, banco PostgreSQL, Storage e Realtime.
              </p>
            </div>
          </div>
        )}

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
