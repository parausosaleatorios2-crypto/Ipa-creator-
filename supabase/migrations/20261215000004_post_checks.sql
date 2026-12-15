-- =====================================================================
-- ORYON Studio — Marcações "já postei" e exclusão de cobranças (15/12/2026)
-- =====================================================================
create table if not exists public.post_checks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  reminder_id uuid not null references public.reminders(id) on delete cascade,
  check_date date not null,
  done_at timestamptz not null default now(),
  unique (reminder_id, check_date)
);
create index if not exists idx_post_checks_user_date on public.post_checks(user_id, check_date);
alter table public.post_checks enable row level security;
drop policy if exists own_rows on public.post_checks;
create policy own_rows on public.post_checks for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

alter table public.invoices add column if not exists canceled_at timestamptz;

create or replace function public.delete_invoice(p_invoice uuid)
returns text language plpgsql security definer set search_path = public as $$
declare inv invoices%rowtype; v_capture uuid;
begin
  select * into inv from invoices where id = p_invoice and user_id = auth.uid();
  if not found then raise exception 'Cobrança não encontrada'; end if;
  if exists (select 1 from payments p join installments i on i.id = p.installment_id where i.invoice_id = p_invoice) then
    raise exception 'Esta cobrança já tem pagamento registrado. Estorne o pagamento antes de excluir.';
  end if;
  select id into v_capture from captures where invoice_id = p_invoice;
  if v_capture is not null then
    delete from captures where id = v_capture;
    return 'captacao';
  elsif inv.kind = 'mensal' and inv.contract_id is not null then
    delete from installments where invoice_id = p_invoice;
    update invoices set canceled_at = now() where id = p_invoice;
    return 'cancelada';
  else
    delete from invoices where id = p_invoice;
    return 'excluida';
  end if;
end $$;
revoke execute on function public.delete_invoice(uuid) from public, anon;
grant execute on function public.delete_invoice(uuid) to authenticated;

-- Alterar valor negociado não mexe em cobrança cancelada
create or replace function public.update_negotiated_price(p_contract uuid, p_price numeric, p_reason text default null, p_apply_current boolean default true)
returns void language plpgsql security definer set search_path = public as $$
declare c contracts%rowtype; v_inv invoices%rowtype;
begin
  select * into c from contracts where id = p_contract and user_id = auth.uid();
  if not found then raise exception 'Contrato não encontrado'; end if;
  if p_price < 0 then raise exception 'Valor inválido'; end if;
  perform set_config('oryon.price_reason', coalesce(nullif(trim(p_reason),''), 'Alteração de valor'), true);
  update contracts set negotiated_price = p_price where id = p_contract;
  if p_apply_current then
    for v_inv in select * from invoices
      where contract_id = p_contract and kind = 'mensal' and canceled_at is null
        and competence >= date_trunc('month', (now() at time zone 'America/Sao_Paulo'))::date
        and not exists (select 1 from payments p join installments i on i.id = p.installment_id where i.invoice_id = invoices.id)
    loop
      update invoices set base_amount = p_price where id = v_inv.id;
      perform build_installments(v_inv.id, c.billing_frequency, c.due_day, c.due_weekday);
    end loop;
  end if;
end $$;
