-- =====================================================================
-- ORYON Studio — Agendamentos no servidor (pg_cron + pg_net)
-- Rode UMA VEZ no SQL Editor do Supabase DEPOIS de publicar a Edge Function.
-- Substitua os 2 valores marcados com <<< >>> antes de executar.
-- =====================================================================
create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Guarda os segredos no Vault (não ficam visíveis no código)
select vault.create_secret('https://<<<SEU-PROJETO>>>.supabase.co/functions/v1', 'oryon_functions_url');
select vault.create_secret('<<<O MESMO CRON_SECRET DEFINIDO NA EDGE FUNCTION>>>', 'oryon_cron_secret');

-- 1) Notificações: a cada minuto verifica lembretes, gravações e vencimentos
select cron.schedule('oryon-notificacoes', '* * * * *', $$
  select net.http_post(
    url     := (select decrypted_secret from vault.decrypted_secrets where name = 'oryon_functions_url') || '/send-notifications',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'oryon_cron_secret')),
    body    := '{}'::jsonb,
    timeout_milliseconds := 25000
  );
$$);

-- 2) Cobranças recorrentes: todo dia às 03:10 (UTC) gera o mês atual
--    e, a partir do dia 20, o mês seguinte. É idempotente: nunca duplica.
select cron.schedule('oryon-cobrancas', '10 3 * * *', $$
  select public.generate_invoices(date_trunc('month', now() at time zone 'America/Sao_Paulo')::date, null);
  select public.generate_invoices((date_trunc('month', now() at time zone 'America/Sao_Paulo') + interval '1 month')::date, null)
   where extract(day from now() at time zone 'America/Sao_Paulo') >= 20;
$$);

-- 3) Limpeza: apaga notificações com mais de 120 dias
select cron.schedule('oryon-limpeza', '30 4 * * 0', $$
  delete from public.notifications where created_at < now() - interval '120 days';
$$);

-- Conferir:  select * from cron.job;
-- Histórico: select * from cron.job_run_details order by start_time desc limit 20;
-- Remover:   select cron.unschedule('oryon-notificacoes');
