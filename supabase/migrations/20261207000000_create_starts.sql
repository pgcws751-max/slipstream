-- 출발 기록: 한 번 타이머를 시작할 때마다 한 행
create table public.starts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  task text not null check (char_length(task) between 1 and 120),
  feel text check (feel in ('막막함','두려움','지루함','완벽주의','피곤함','딴짓 유혹')),
  first_step text not null default '' check (char_length(first_step) <= 120),
  before smallint not null check (before between 1 and 10),
  after smallint check (after between 0 and 10),
  minutes smallint not null check (minutes between 1 and 240),
  started_at timestamptz not null default now()
);
create index starts_user_started_idx on public.starts (user_id, started_at desc);
alter table public.starts enable row level security;
create policy "starts_select_own" on public.starts for select to authenticated using ((select auth.uid()) = user_id);
create policy "starts_insert_own" on public.starts for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "starts_update_own" on public.starts for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "starts_delete_own" on public.starts for delete to authenticated using ((select auth.uid()) = user_id);
