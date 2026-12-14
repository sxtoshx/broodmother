-- Requires supabase/music.sql. No table data is copied or removed.
-- Enable Supabase Auth anonymous sign-ins (with anti-abuse limits) if guests
-- should sync without an account. Existing authenticated admins work unchanged.
begin;

-- Catalog identifiers: nine first-party files and UUIDs in public.music_tracks.
create or replace function public.broodtify_known_track(p_key text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select coalesce(p_key ~ '^builtin:0[1-9]$', false)
      or exists (select 1 from public.music_tracks t
                where 'upload:' || t.id::text = p_key);
$$;
revoke all on function public.broodtify_known_track(text) from public, anon, authenticated;
grant execute on function public.broodtify_known_track(text) to authenticated;

create table if not exists public.broodtify_ratings (
  track_key text not null,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  primary key (track_key, user_id)
);
create index if not exists broodtify_ratings_by_user on public.broodtify_ratings(user_id);
alter table public.broodtify_ratings enable row level security;
revoke all on public.broodtify_ratings from public, anon, authenticated;
grant select on public.broodtify_ratings to authenticated;
grant insert (track_key,user_id,rating), update (rating,track_key,user_id) on public.broodtify_ratings to authenticated;
drop policy if exists broodtify_ratings_read_own on public.broodtify_ratings;
create policy broodtify_ratings_read_own on public.broodtify_ratings
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists broodtify_ratings_add_own on public.broodtify_ratings;
create policy broodtify_ratings_add_own on public.broodtify_ratings for insert to authenticated
  with check (user_id = (select auth.uid()) and public.broodtify_known_track(track_key));
drop policy if exists broodtify_ratings_change_own on public.broodtify_ratings;
create policy broodtify_ratings_change_own on public.broodtify_ratings for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and public.broodtify_known_track(track_key));

-- Only aggregates are public. The frontend never receives another user's vote.
create or replace function public.broodtify_rating_summary(track_keys text[])
returns table(track_key text, average numeric, votes bigint)
language sql stable security definer set search_path = ''
as $$
  select t.track_key, round(avg(t.rating), 2), count(*)
  from public.broodtify_ratings t
  where t.track_key in (select k from unnest(track_keys) as k limit 1010)
  group by t.track_key;
$$;
revoke all on function public.broodtify_rating_summary(text[]) from public, anon, authenticated;
grant execute on function public.broodtify_rating_summary(text[]) to anon, authenticated;

create table if not exists public.broodtify_playlists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  description text not null default '' check (char_length(description) <= 400),
  cover text check (cover is null or (octet_length(cover) <= 160000 and cover ~ '^data:image/(jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$')),
  track_keys text[] not null default '{}' check (cardinality(track_keys) <= 1000 and array_position(track_keys,null) is null),
  updated_at timestamptz not null default now()
);
create index if not exists broodtify_playlists_by_user on public.broodtify_playlists(user_id,updated_at desc);
alter table public.broodtify_playlists enable row level security;
revoke all on public.broodtify_playlists from public, anon, authenticated;
grant select, delete on public.broodtify_playlists to authenticated;
grant insert (id,user_id,name,description,cover,track_keys,updated_at),
  update (id,user_id,name,description,cover,track_keys,updated_at)
  on public.broodtify_playlists to authenticated;
drop policy if exists broodtify_playlists_own on public.broodtify_playlists;
create policy broodtify_playlists_own on public.broodtify_playlists for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

commit;
