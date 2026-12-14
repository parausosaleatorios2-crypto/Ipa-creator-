-- =====================================================================
-- ORYON Studio — Correções (14/12/2026)
-- 1) Primeiro mês do contrato: nenhuma parcela vence antes do início.
-- 2) Conta confirmada automaticamente (o link do e-mail não abre no iPhone).
-- 3) Segredos da Edge Function no Vault (função oryon_secret, só service_role).
-- 4) Funções de trigger não ficam expostas na API.
-- =====================================================================
create or replace function public.build_installments(p_invoice uuid, p_frequency billing_frequency, p_due_day int, p_due_weekday int)
returns int language plpgsql security definer set search_path = public as $$
declare inv invoices%rowtype; v_dates date[]; v_amounts numeric[]; v_last int; n int; i int; v_start date;
begin
  select * into inv from invoices where id = p_invoice;
  if not found then raise exception 'Cobrança não encontrada'; end if;
  if exists (select 1 from payments p join installments i2 on i2.id = p.installment_id where i2.invoice_id = p_invoice) then
    raise exception 'Esta cobrança já possui pagamentos; edite as parcelas manualmente.';
  end if;
  delete from installments where invoice_id = p_invoice;
  select start_date into v_start from contracts where id = inv.contract_id;
  if p_frequency = 'semanal' then
    v_dates := weekly_due_dates(inv.competence, p_due_weekday);
    if v_start is not null and v_start > inv.competence then
      select coalesce(array_agg(d order by d), '{}') into v_dates from unnest(v_dates) d where d >= v_start;
      if coalesce(array_length(v_dates, 1), 0) = 0 then v_dates := array[v_start]; end if;
    end if;
  else
    v_last := extract(day from (inv.competence + interval '1 month - 1 day'))::int;
    v_dates := array[make_date(extract(year from inv.competence)::int, extract(month from inv.competence)::int, least(p_due_day, v_last))];
    if v_start is not null and v_dates[1] < v_start then v_dates := array[v_start]; end if;
  end if;
  n := array_length(v_dates, 1);
  v_amounts := split_amount(inv.total, n);
  for i in 1..n loop
    insert into installments(user_id, invoice_id, client_id, number, label, due_date, amount)
    values (inv.user_id, inv.id, inv.client_id, i,
            case when p_frequency = 'semanal' then 'Semana ' || i || ' de ' || n else 'Mensalidade' end, v_dates[i], v_amounts[i]);
  end loop;
  return n;
end $$;
revoke execute on function public.build_installments(uuid, billing_frequency, int, int) from public, anon, authenticated;

create or replace function public.oryon_autoconfirm() returns trigger
language plpgsql security definer set search_path = public, auth as $$
begin
  if new.email_confirmed_at is null then new.email_confirmed_at := now(); end if;
  return new;
end $$;
revoke execute on function public.oryon_autoconfirm() from public, anon, authenticated;
drop trigger if exists oryon_autoconfirm on auth.users;
create trigger oryon_autoconfirm before insert on auth.users for each row execute function public.oryon_autoconfirm();

do $$ begin
  if exists (select 1 from pg_namespace where nspname = 'vault') then
    execute $f$
      create or replace function public.oryon_secret(p_name text) returns text
      language sql security definer set search_path = public, vault as $q$
        select decrypted_secret from vault.decrypted_secrets where name = p_name limit 1
      $q$;
      revoke execute on function public.oryon_secret(text) from public, anon, authenticated;
      grant execute on function public.oryon_secret(text) to service_role;
    $f$;
  end if;
end $$;

revoke execute on function public.capture_create_invoice() from public, anon, authenticated;
revoke execute on function public.capture_update_invoice() from public, anon, authenticated;
revoke execute on function public.capture_delete_invoice() from public, anon, authenticated;
revoke execute on function public.log_activity() from public, anon, authenticated;
revoke execute on function public.log_price_change() from public, anon, authenticated;
