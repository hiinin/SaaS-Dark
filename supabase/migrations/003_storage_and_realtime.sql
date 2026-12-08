-- ============================================================
-- SaaS Dark — 003_storage_and_realtime.sql
-- Private Storage bucket + RLS + Realtime publication
-- ============================================================

-- 1. Create private bucket for audio, images, subtitles, thumbnails & rendered videos
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'saas-dark-media',
  'saas-dark-media',
  false,
  524288000, -- 500 MB
  array[
    'audio/mpeg',
    'audio/mp3',
    'audio/wav',
    'image/png',
    'image/jpeg',
    'image/webp',
    'video/mp4',
    'video/webm',
    'text/plain',
    'application/x-subrip',
    'application/json'
  ]
)
on conflict (id) do nothing;

-- 2. Storage RLS policies: users can only access objects inside "{user_id}/..."
drop policy if exists "saas_dark_media_select_own" on storage.objects;
create policy "saas_dark_media_select_own" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'saas-dark-media'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "saas_dark_media_insert_own" on storage.objects;
create policy "saas_dark_media_insert_own" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'saas-dark-media'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "saas_dark_media_update_own" on storage.objects;
create policy "saas_dark_media_update_own" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'saas-dark-media'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "saas_dark_media_delete_own" on storage.objects;
create policy "saas_dark_media_delete_own" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'saas-dark-media'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- 3. Enable Realtime on productions & production_logs
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'productions'
    ) then
      alter publication supabase_realtime add table public.productions;
    end if;

    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'production_logs'
    ) then
      alter publication supabase_realtime add table public.production_logs;
    end if;
  end if;
end;
$$;
