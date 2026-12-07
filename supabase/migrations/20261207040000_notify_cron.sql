-- 1분마다 notify 함수 호출. 토큰은 DB 안에서 만들고 app_secrets(서버 전용)에 보관
insert into public.app_secrets (name, value)
values ('cron_token', encode(extensions.gen_random_bytes(32), 'hex'))
on conflict (name) do nothing;

select cron.schedule(
  'slipstream-notify',
  '* * * * *',
  $$
  select net.http_post(
    url := 'https://gutkvtvptbkkhhhahxzw.supabase.co/functions/v1/notify',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-token', (select value from public.app_secrets where name = 'cron_token')),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
  $$
);
