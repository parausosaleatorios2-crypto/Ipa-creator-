-- =====================================================================
-- ORYON Studio — Funções de negócio
-- =====================================================================

-- Divide um valor em N partes iguais (em centavos); a diferença do
-- arredondamento vai para a última parcela, preservando o total exato.
create or replace function public.split_amount(p_total numeric, p_parts int)
returns numeric[] language plpgsql immutable as $$
declare v_cents bigint := round(p_total * 100); v_base bigint; v_out numeric[] := '{}'; i int;
begin
  if p_parts < 1 then raise exception 'Número de parcelas inválido'; end if;
  v_base := v_cents / p_parts;   -- divisão inteira
  for i in 1..p_parts loop
    if i < p_parts then v_out := v_out || (v_base / 100.0)::numeric(12,2);
    else v_out := v_out || ((v_cents - v_base * (p_parts - 1)) / 100.0)::numeric(12,2); end if;
  end loop;
  return v_out;
end $$;

-- Datas de vencimento semanais de um mês (todas as ocorrências do dia da semana)
create or replace function public.weekly_due_dates(p_month date, p_weekday int)
returns date[] language sql immutable as $$
  select coalesce(array_agg(d::date order by d), '{}')
  from generate_series(date_trunc('month', p_month), date_trunc('month', p_month) + interval '1 month - 1 day', interval '1 day') d
  where extract(dow from d) = p_weekday
$$;

-- Cria as parcelas de uma cobrança conforme a frequência do contrato
create or replace function public.build_installments(p_invoice uuid, p_frequency billing_frequency,
                                                     p_due_day int, p_due_weekday int)
returns int language plpgsql security definer set search_path = public as $$
declare
  inv invoices%rowtype; v_dates date[]; v_amounts numeric[]; v_last int; n int; i int;
begin
  select * into inv from invoices where id = p_invoice;
  if not found then raise exception 'Cobrança não encontrada'; end if;
  if exists (select 1 from payments p join installments i2 on i2.id = p.installment_id where i2.invoice_id = p_invoice) then
    raise exception 'Esta cobrança já possui pagamentos; edite as parcelas manualmente.';
  end if;
  delete from installments where invoice_id = p_invoice;

  if p_frequency = 'semanal' then
    v_dates := weekly_due_dates(inv.competence, p_due_weekday);
  else
    v_last := extract(day from (inv.competence + interval '1 month - 1 day'))::int;
    v_dates := array[make_date(extract(year from inv.competence)::int, extract(month from inv.competence)::int, least(p_due_day, v_last))];
  end if;
  n := array_length(v_dates, 1);
  v_amounts := split_amount(inv.total, n);
  for i in 1..n loop
    insert into installments(user_id, invoice_id, client_id, number, label, due_date, amount)
    values (inv.user_id, inv.id, inv.client_id, i,
            case when p_frequency = 'semanal' then 'Semana ' || i || ' de ' || n else 'Mensalidade' end,
            v_dates[i], v_amounts[i]);
  end loop;
  return n;
end $$;

-- Gera as cobranças recorrentes de um mês para todos os contratos ativos.
-- Idempotente: pode rodar várias vezes sem duplicar (índice único contrato+mês).
create or replace function public.generate_invoices(p_month date default null, p_user uuid default null)
returns int language plpgsql security definer set search_path = public as $$
declare
  v_month date := date_trunc('month', coalesce(p_month, (now() at time zone 'America/Sao_Paulo')::date))::date;
  v_end date := (date_trunc('month', coalesce(p_month, (now() at time zone 'America/Sao_Paulo')::date)) + interval '1 month - 1 day')::date;
  c record; v_inv uuid; v_count int := 0;
begin
  -- Chamado pelo app: só gera para o próprio usuário
  if auth.uid() is not null then p_user := auth.uid(); end if;

  for c in
    select * from contracts
     where status = 'ativo'
       and start_date <= v_end
       and (end_date is null or end_date >= v_month)
       and (p_user is null or user_id = p_user)
  loop
    insert into invoices(user_id, client_id, contract_id, kind, competence, description, base_amount)
    values (c.user_id, c.client_id, c.id, 'mensal', v_month,
            'Pacote ' || c.package_name || ' — ' || to_char(v_month, 'MM/YYYY'), c.negotiated_price)
    on conflict (contract_id, competence) where contract_id is not null and kind = 'mensal' do nothing
    returning id into v_inv;

    if v_inv is not null then
      perform build_installments(v_inv, c.billing_frequency, c.due_day, c.due_weekday);
      v_count := v_count + 1;
    end if;
    v_inv := null;
  end loop;
  return v_count;
end $$;

-- Refaz as parcelas de uma cobrança (ex.: mudou de mensal p/ semanal)
create or replace function public.resplit_invoice(p_invoice uuid, p_frequency billing_frequency,
                                                  p_due_day int default 10, p_due_weekday int default 5)
returns int language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from invoices where id = p_invoice and user_id = auth.uid()) then
    raise exception 'Cobrança não encontrada';
  end if;
  return build_installments(p_invoice, p_frequency, p_due_day, p_due_weekday);
end $$;

-- Atualiza o valor negociado registrando o motivo no histórico e
-- (opcionalmente) aplica às cobranças em aberto do mês atual sem pagamentos.
create or replace function public.update_negotiated_price(p_contract uuid, p_price numeric, p_reason text default null,
                                                          p_apply_current boolean default true)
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
      where contract_id = p_contract and kind = 'mensal'
        and competence >= date_trunc('month', (now() at time zone 'America/Sao_Paulo'))::date
        and not exists (select 1 from payments p join installments i on i.id = p.installment_id where i.invoice_id = invoices.id)
    loop
      update invoices set base_amount = p_price where id = v_inv.id;
      perform build_installments(v_inv.id, c.billing_frequency, c.due_day, c.due_weekday);
    end loop;
  end if;
end $$;

-- Marca uma parcela como paga (registra o saldo restante)
create or replace function public.pay_installment_full(p_installment uuid, p_method payment_method default 'pix',
                                                       p_date date default null, p_notes text default null)
returns numeric language plpgsql security definer set search_path = public as $$
declare v_bal numeric; v_inst installments%rowtype;
begin
  select * into v_inst from installments where id = p_installment and user_id = auth.uid();
  if not found then raise exception 'Parcela não encontrada'; end if;
  select v_inst.amount - coalesce(sum(amount),0) into v_bal from payments where installment_id = p_installment;
  if v_bal <= 0 then return 0; end if;
  insert into payments(user_id, installment_id, client_id, paid_at, amount, method, notes)
  values (v_inst.user_id, v_inst.id, v_inst.client_id,
          coalesce(p_date, (now() at time zone 'America/Sao_Paulo')::date), v_bal, p_method, p_notes);
  return v_bal;
end $$;

grant execute on function public.generate_invoices(date, uuid) to authenticated;
grant execute on function public.resplit_invoice(uuid, billing_frequency, int, int) to authenticated;
grant execute on function public.update_negotiated_price(uuid, numeric, text, boolean) to authenticated;
grant execute on function public.pay_installment_full(uuid, payment_method, date, text) to authenticated;
revoke execute on function public.build_installments(uuid, billing_frequency, int, int) from authenticated, anon, public;
revoke execute on function public.seed_user(uuid) from authenticated, anon, public;

-- Funções nunca executáveis por visitantes anônimos
revoke execute on function public.generate_invoices(date, uuid) from public, anon;
revoke execute on function public.resplit_invoice(uuid, billing_frequency, int, int) from public, anon;
revoke execute on function public.update_negotiated_price(uuid, numeric, text, boolean) from public, anon;
revoke execute on function public.pay_installment_full(uuid, payment_method, date, text) from public, anon;
