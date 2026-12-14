begin;

-- Выполнять после supabase/broodtify.sql (проверка ID каталога).
create table if not exists public.track_ratings (
  id uuid primary key default gen_random_uuid(),
  track_id text not null,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  rhymes int2 not null check (rhymes between 1 and 10),
  structure int2 not null check (structure between 1 and 10),
  style int2 not null check (style between 1 and 10),
  charisma int2 not null check (charisma between 1 and 10),
  vibe int2 not null check (vibe between 1 and 10),
  total_score int2 generated always as (
    round((rhymes + structure + style + charisma) * 1.4
          * (1 + (vibe - 1) * 0.06746))::int2
  ) stored check (total_score between 6 and 90),
  comment text check (char_length(comment) <= 500),
  created_at timestamptz not null default now(),
  unique (track_id,user_id)
);
create index if not exists track_ratings_user_idx on public.track_ratings(user_id);

alter table public.track_ratings enable row level security;
revoke all on public.track_ratings from public, anon, authenticated;
grant select (id,track_id,rhymes,structure,style,charisma,vibe,total_score)
  on public.track_ratings to anon, authenticated;
grant insert (track_id,rhymes,structure,style,charisma,vibe,comment),
      update (rhymes,structure,style,charisma,vibe,comment)
  on public.track_ratings to authenticated;

drop policy if exists track_ratings_public on public.track_ratings;
create policy track_ratings_public on public.track_ratings
  for select to anon, authenticated using (true);
drop policy if exists track_ratings_insert_own on public.track_ratings;
create policy track_ratings_insert_own on public.track_ratings
  for insert to authenticated
  with check (user_id = (select auth.uid()) and public.broodtify_known_track(track_id));
drop policy if exists track_ratings_update_own on public.track_ratings;
create policy track_ratings_update_own on public.track_ratings
  for update to authenticated using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and public.broodtify_known_track(track_id));

create or replace function public.broodtify_save_rzt(
  p_track_id text, p_rhymes int2, p_structure int2, p_style int2,
  p_charisma int2, p_vibe int2, p_comment text default null
) returns void language plpgsql security definer set search_path = '' as $$
declare v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'Sign-in required' using errcode = '42501'; end if;
  if not public.broodtify_known_track(p_track_id) then
    raise exception 'Unknown track' using errcode = '23514';
  end if;
  insert into public.track_ratings(track_id,user_id,rhymes,structure,style,charisma,vibe,comment)
  values (p_track_id,v_user,p_rhymes,p_structure,p_style,p_charisma,p_vibe,nullif(btrim(p_comment),''))
  on conflict (track_id,user_id) do update set
    rhymes=excluded.rhymes, structure=excluded.structure, style=excluded.style,
    charisma=excluded.charisma, vibe=excluded.vibe, comment=excluded.comment;
end;
$$;

create or replace function public.broodtify_my_rzt(p_keys text[])
returns table(track_id text,rhymes int2,structure int2,style int2,charisma int2,vibe int2,comment text)
language sql stable security definer set search_path = '' as $$
  select r.track_id,r.rhymes,r.structure,r.style,r.charisma,r.vibe,r.comment
  from public.track_ratings r
  where r.user_id = (select auth.uid())
    and r.track_id in (select k from unnest(p_keys) as k limit 1010);
$$;

create or replace function public.broodtify_rzt_summary(p_keys text[])
returns table(track_id text, average numeric, votes bigint)
language sql stable security invoker set search_path = '' as $$
  select r.track_id,round(avg(r.total_score),2),count(*)
  from public.track_ratings r
  where r.track_id in (select k from unnest(p_keys) as k limit 1010)
  group by r.track_id;
$$;

revoke all on function public.broodtify_save_rzt(text,int2,int2,int2,int2,int2,text),
  public.broodtify_my_rzt(text[]), public.broodtify_rzt_summary(text[])
  from public, anon, authenticated;
grant execute on function public.broodtify_save_rzt(text,int2,int2,int2,int2,int2,text),
  public.broodtify_my_rzt(text[]) to authenticated;
grant execute on function public.broodtify_rzt_summary(text[]) to anon, authenticated;

commit;
