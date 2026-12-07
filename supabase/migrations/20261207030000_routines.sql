-- 운동 루틴 / 미션 / 푸시 / 보호자 알림
create extension if not exists pg_cron;
create extension if not exists pg_net;

alter table public.settings add column if not exists display_name text not null default '';

create table public.routines (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null,
  start_min int not null check (start_min between 0 and 1439),
  minutes int not null default 30 check (minutes between 5 and 240),
  remind_before int not null default 10 check (remind_before between 0 and 120),
  program jsonb not null default '[]'::jsonb,
  mission_days int not null default 3 check (mission_days in (3, 7, 30)),
  mission_start date not null default current_date,
  tz text not null default 'Asia/Seoul',
  fixed_id uuid references public.fixed_events(id) on delete set null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.routine_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  routine_id uuid not null references public.routines(id) on delete cascade,
  date date not null,
  status text not null check (status in ('started', 'done', 'missed')),
  started_at timestamptz,
  done_at timestamptz,
  created_at timestamptz not null default now(),
  unique (routine_id, date)
);

create table public.missions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  routine_id uuid not null references public.routines(id) on delete cascade,
  days int not null check (days in (3, 7, 30)),
  start_date date not null,
  end_date date not null,
  status text not null check (status in ('success', 'failed')),
  created_at timestamptz not null default now()
);

create table public.guardians (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  phone text not null check (phone ~ '^01[0-9]{8,9}$'),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.push_subs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);

-- 보낸 알림 기록 (중복 방지 + 앱에서 보기). 쓰기는 서버(notify 함수)만
create table public.notify_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  routine_id uuid references public.routines(id) on delete cascade,
  date date not null,
  kind text not null,
  channel text not null check (channel in ('push', 'sms')),
  body text not null default '',
  result text not null default '',
  created_at timestamptz not null default now(),
  unique (routine_id, date, kind, channel)
);

-- 서버 전용 설정값 (VAPID 키, cron 토큰). 정책 없음 → service_role 만 접근
create table public.app_secrets (
  name text primary key,
  value text not null
);

create index routine_logs_user_date_idx on public.routine_logs (user_id, date desc);
create index missions_routine_idx on public.missions (routine_id, created_at desc);
create index notify_log_user_idx on public.notify_log (user_id, created_at desc);
create index routines_user_idx on public.routines (user_id);
create index guardians_user_idx on public.guardians (user_id);
create index push_subs_user_idx on public.push_subs (user_id);
create index routines_fixed_idx on public.routines (fixed_id);
create index missions_user_idx on public.missions (user_id);
create index routine_logs_routine_idx on public.routine_logs (routine_id);

alter table public.routines enable row level security;
alter table public.routine_logs enable row level security;
alter table public.missions enable row level security;
alter table public.guardians enable row level security;
alter table public.push_subs enable row level security;
alter table public.notify_log enable row level security;
alter table public.app_secrets enable row level security;

do $$
declare t text;
begin
  foreach t in array array['routines', 'routine_logs', 'missions', 'guardians', 'push_subs'] loop
    execute format('create policy "%1$s_select_own" on public.%1$s for select to authenticated using ((select auth.uid()) = user_id)', t);
    execute format('create policy "%1$s_insert_own" on public.%1$s for insert to authenticated with check ((select auth.uid()) = user_id)', t);
    execute format('create policy "%1$s_update_own" on public.%1$s for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
    execute format('create policy "%1$s_delete_own" on public.%1$s for delete to authenticated using ((select auth.uid()) = user_id)', t);
  end loop;
end $$;
create policy "notify_log_select_own" on public.notify_log for select to authenticated using ((select auth.uid()) = user_id);
