import React from 'react';
import { AppShell } from '@/components/layout/AppShell';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { createServerSupabaseClient } from '@/lib/supabase/server';

export default async function ProtectedAppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const configured = isSupabaseConfigured();
  let userEmail: string | null = null;
  let userName: string | null = null;

  if (configured) {
    const supabase = await createServerSupabaseClient();
    if (supabase) {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        userEmail = user.email ?? null;
        userName =
          (user.user_metadata?.full_name as string | undefined) ??
          user.email?.split('@')[0] ??
          null;
      }
    }
  }

  return (
    <AppShell
      userEmail={userEmail}
      userName={userName}
      supabaseConfigured={configured}
    >
      {children}
    </AppShell>
  );
}
