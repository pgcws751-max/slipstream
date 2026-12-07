-- MVP: 목표 → 마일스톤 → 할 일, 고정 일정, 하루 계획 블록, 걸림돌, 설정

create table public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  due_date date,
  archived boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.milestones (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  goal_id uuid not null references public.goals(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  due_date date,
  position int not null default 0,
  created_at timestamptz not null default now()
);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  goal_id uuid references public.goals(id) on delete cascade,
  milestone_id uuid references public.milestones(id) on delete set null,
  title text not null check (char_length(title) between 1 and 120),
  minutes int not null check (minutes between 5 and 480),
  due_date date,
  priority smallint not null default 2 check (priority between 1 and 3),
  status text not null default 'todo' check (status in ('todo','done')),
  first_step text not null default '' check (char_length(first_step) <= 120),
  defer_until date,
  done_at timestamptz,
  created_at timestamptz not null default now()
);

-- date가 null이면 매일 반복
create table public.fixed_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  start_min int not null check (start_min between 0 and 1439),
  end_min int not null check (end_min between 1 and 1440),
  date date,
  created_at timestamptz not null default now(),
  check (end_min > start_min)
);

-- 하루 계획: 적용할 때 그날 행을 통째로 교체
create table public.plan_blocks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  date date not null,
  kind text not null check (kind in ('task','fixed','buffer')),
  task_id uuid references public.tasks(id) on delete cascade,
  fixed_id uuid references public.fixed_events(id) on delete cascade,
  title text not null,
  start_min int not null,
  end_min int not null,
  created_at timestamptz not null default now()
);

create table public.obstacles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  task_id uuid references public.tasks(id) on delete set null,
  reason text not null check (char_length(reason) between 1 and 60),
  note text not null default '' check (char_length(note) <= 300),
  created_at timestamptz not null default now()
);

create table public.settings (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  day_start int not null default 420 check (day_start between 0 and 1439),
  day_end int not null default 1320 check (day_end between 1 and 1440),
  focus_max int not null default 240 check (focus_max between 30 and 900),
  buffer_every int not null default 90 check (buffer_every between 30 and 480),
  buffer_min int not null default 15 check (buffer_min between 0 and 60),
  updated_at timestamptz not null default now()
);

alter table public.starts add column task_id uuid references public.tasks(id) on delete set null;

create index goals_user_idx on public.goals (user_id);
create index milestones_goal_idx on public.milestones (goal_id);
create index milestones_user_idx on public.milestones (user_id);
create index tasks_user_status_idx on public.tasks (user_id, status);
create index tasks_goal_idx on public.tasks (goal_id);
create index tasks_milestone_idx on public.tasks (milestone_id);
create index fixed_user_idx on public.fixed_events (user_id);
create index plan_blocks_user_date_idx on public.plan_blocks (user_id, date);
create index plan_blocks_task_idx on public.plan_blocks (task_id);
create index plan_blocks_fixed_idx on public.plan_blocks (fixed_id);
create index obstacles_user_idx on public.obstacles (user_id, created_at desc);
create index obstacles_task_idx on public.obstacles (task_id);
create index starts_task_idx on public.starts (task_id);

do $$
declare t text;
begin
  foreach t in array array['goals','milestones','tasks','fixed_events','plan_blocks','obstacles','settings'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "%1$s_select_own" on public.%1$I for select to authenticated using ((select auth.uid()) = user_id)', t);
    execute format('create policy "%1$s_insert_own" on public.%1$I for insert to authenticated with check ((select auth.uid()) = user_id)', t);
    execute format('create policy "%1$s_update_own" on public.%1$I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
    execute format('create policy "%1$s_delete_own" on public.%1$I for delete to authenticated using ((select auth.uid()) = user_id)', t);
  end loop;
end $$;
