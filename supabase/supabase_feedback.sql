begin;

create table if not exists public.feedback (
  id uuid primary key default gen_random_uuid(),
  category text not null check (category in ('improvement', 'complaint', 'shit')),
  message text not null check (char_length(btrim(message)) between 1 and 2000),
  user_id uuid references auth.users(id) on delete set null,
  page_url text check (char_length(page_url) <= 2048),
  created_at timestamptz not null default now()
);

alter table public.feedback enable row level security;
revoke all on public.feedback from public, anon, authenticated;
grant insert (category, message, user_id, page_url)
  on public.feedback to anon, authenticated;

drop policy if exists feedback_insert_own on public.feedback;
create policy feedback_insert_own on public.feedback
  for insert to anon, authenticated
  with check (user_id is null or user_id = (select auth.uid()));

commit;
