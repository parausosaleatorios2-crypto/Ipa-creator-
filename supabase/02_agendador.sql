-- =====================================================================
-- AGENDADOR: roda no servidor a cada minuto, mesmo com o app fechado.
-- Antes de executar, troque os dois valores abaixo.
-- =====================================================================
create extension if not exists pg_cron;
create extension if not exists pg_net;

select vault.create_secret('https://SEU-PROJETO.supabase.co', 'pauta_url');
select vault.create_secret('COLE_AQUI_O_CRON_SECRET', 'pauta_cron_secret');

select cron.schedule('pauta-tick', '* * * * *', $$
  select app.cron_tick();
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'pauta_url') || '/functions/v1/push',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'pauta_cron_secret')),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  )
  where exists (select 1 from public.notifications where sent_at is null and attempts < 5
                  and created_at > now() - interval '24 hours');
$$);

-- limpeza mensal dos registros do agendador
select cron.schedule('pauta-limpeza', '0 4 1 * *', $$ delete from cron.job_run_details where end_time < now() - interval '14 days' $$);

-- Para conferir:  select * from cron.job_run_details order by start_time desc limit 10;
