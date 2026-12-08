-- Run once in the existing Broodmother project, after supabase/setup.sql.
-- Adds only music objects; existing photos, users and roles are left intact.
begin;

create table public.music_tracks (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 120 and title = btrim(title)),
  path text not null unique check (path ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[.]mp3$'),
  created_at timestamptz not null default now()
);
create index music_tracks_recent on public.music_tracks (created_at desc, id desc);
alter table public.music_tracks enable row level security;
revoke all on public.music_tracks from public, anon, authenticated;
grant select on public.music_tracks to anon, authenticated;
grant insert (title, path), delete on public.music_tracks to authenticated;

create policy "brood music catalog readable" on public.music_tracks
  for select to anon, authenticated using (true);
create policy "brood music admins add catalog rows" on public.music_tracks
  for insert to authenticated with check (
    exists (select 1 from public.admins a where a.user_id = (select auth.uid()) and a.role in ('admin','bepis'))
    and exists (select 1 from storage.objects o where o.bucket_id = 'brood-music' and o.name = music_tracks.path)
  );
create policy "brood music admins delete catalog rows" on public.music_tracks
  for delete to authenticated using (
    exists (select 1 from public.admins a where a.user_id = (select auth.uid()) and a.role in ('admin','bepis'))
  );

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('brood-music', 'brood-music', true, 20971520, array['audio/mpeg']);

create policy "brood music admins upload MP3" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'brood-music'
    and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[.]mp3$'
    and exists (select 1 from public.admins a where a.user_id = (select auth.uid()) and a.role in ('admin','bepis'))
  );
create policy "brood music admins inspect storage objects" on storage.objects
  for select to authenticated using (
    bucket_id = 'brood-music'
    and exists (select 1 from public.admins a where a.user_id = (select auth.uid()) and a.role in ('admin','bepis'))
  );
create policy "brood music admins remove unlisted files" on storage.objects
  for delete to authenticated using (
    bucket_id = 'brood-music'
    and exists (select 1 from public.admins a where a.user_id = (select auth.uid()) and a.role in ('admin','bepis'))
    and not exists (select 1 from public.music_tracks t where t.path = storage.objects.name)
  );

commit;

select to_regclass('public.music_tracks') as catalog,
       (select public from storage.buckets where id = 'brood-music') as public_audio,
       (select file_size_limit from storage.buckets where id = 'brood-music') as max_file_bytes;
