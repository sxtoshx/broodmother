-- Запустите целиком в Supabase: SQL Editor → New query → Run.
-- Повторный запуск безопасен.

create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('bepis','admin'))
);

create table if not exists public.photos (
  id uuid primary key default gen_random_uuid(),
  path text not null unique,
  role text not null,
  uploaded_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.admins enable row level security;
alter table public.photos enable row level security;

drop policy if exists "admin reads own role" on public.admins;
create policy "admin reads own role" on public.admins
  for select to authenticated using (user_id = auth.uid());

drop policy if exists "photos are public" on public.photos;
create policy "photos are public" on public.photos for select using (true);

drop policy if exists "admins add photos" on public.photos;
create policy "admins add photos" on public.photos
  for insert to authenticated
  with check (exists (select 1 from public.admins a where a.user_id = auth.uid()));

drop policy if exists "admins delete photos" on public.photos;
create policy "admins delete photos" on public.photos
  for delete to authenticated
  using (exists (select 1 from public.admins a where a.user_id = auth.uid()));

-- Хранилище файлов: читать может любой, писать и удалять только админы
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', true, 10485760, array['image/webp','image/jpeg','image/png','image/gif'])
on conflict (id) do nothing;

drop policy if exists "admins upload files" on storage.objects;
create policy "admins upload files" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'photos' and exists (select 1 from public.admins a where a.user_id = auth.uid()));

drop policy if exists "admins delete files" on storage.objects;
create policy "admins delete files" on storage.objects
  for delete to authenticated
  using (bucket_id = 'photos' and exists (select 1 from public.admins a where a.user_id = auth.uid()));

-- Обновление галереи у всех посетителей в реальном времени
do $$ begin
  alter publication supabase_realtime add table public.photos;
exception when duplicate_object then null; end $$;

-- Роли. Выполняется после создания двух пользователей (шаг 3 в SETUP.md),
-- поэтому после создания пользователей запустите эти две строки ещё раз.
insert into public.admins (user_id, role)
  select id, 'bepis' from auth.users where email = 'bepis@broodmother.ru'
  on conflict (user_id) do nothing;
insert into public.admins (user_id, role)
  select id, 'admin' from auth.users where email = 'admin@broodmother.ru'
  on conflict (user_id) do nothing;
