-- AI 호출 기록: 사용자별 하루 호출 수 제한에 사용 (본인 행만 조회·추가, 수정·삭제 불가)
create table public.ai_calls (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null check (kind in ('breakdown','chat')),
  created_at timestamptz not null default now()
);
create index ai_calls_user_created_idx on public.ai_calls (user_id, created_at desc);
alter table public.ai_calls enable row level security;
create policy "ai_calls_select_own" on public.ai_calls for select to authenticated using ((select auth.uid()) = user_id);
create policy "ai_calls_insert_own" on public.ai_calls for insert to authenticated with check ((select auth.uid()) = user_id);
