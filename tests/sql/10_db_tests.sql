-- =====================================================================
-- Testes do banco ORYON Studio (rodam com tests/sql/run.sh)
-- Cada bloco falha com exceção se a regra de negócio não for cumprida.
-- =====================================================================
\set ON_ERROR_STOP 1
\echo '== Preparando usuários de teste'
insert into auth.users(id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'filipi@oryon.studio', '{"full_name":"Filipi"}'),
  ('22222222-2222-2222-2222-222222222222', 'outro@exemplo.com', '{}');

create or replace function pg_temp.assert(cond boolean, msg text) returns void language plpgsql as $$
begin if cond is not true then raise exception 'FALHOU: %', msg; end if; raise notice 'ok  %', msg; end $$;

set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);

\echo '== 1/3/4/5. Cadastro de clientes, validação e pacotes'
do $$
declare v uuid;
begin
  perform pg_temp.assert((select count(*) from packages) = 5, 'pacotes padrão criados (3 mensais + 2 avulsos)');
  perform pg_temp.assert((select base_price from packages where name='Essencial') = 450, 'Essencial = R$ 450');
  perform pg_temp.assert((select hourly_rate from packages where capture_type='video_foto') = 200, 'Avulsa vídeo+imagem = R$ 200/h');

  insert into clients(name, contact_name, instagram) values ('Restaurante Sabor', 'Ana', '@restaurantesabor') returning id into v;
  perform pg_temp.assert(v is not null, 'cliente salvo só com os 3 campos obrigatórios (opcionais vazios)');

  begin
    insert into clients(name, contact_name, instagram) values ('Sem Instagram', 'Fulano', '  ');
    raise exception 'FALHOU: aceitou Instagram vazio';
  exception when check_violation then perform pg_temp.assert(true, 'Instagram obrigatório validado');
  end;
  begin
    insert into clients(name, contact_name, instagram) values ('', 'Fulano', '@x');
    raise exception 'FALHOU: aceitou nome vazio';
  exception when check_violation then perform pg_temp.assert(true, 'nome do estabelecimento obrigatório validado');
  end;

  update clients set phone = '(11) 99999-0000', notes = 'Prefere gravar à tarde' where id = v;
  perform pg_temp.assert((select phone from clients where id = v) = '(11) 99999-0000', 'edição de cliente');
  insert into clients(name, contact_name, instagram) values ('Clínica Bem-Estar', 'Dra. Ana', '@clinicabemestar');
end $$;

\echo '== 6. Captação avulsa'
do $$
declare v_client uuid := (select id from clients where name='Restaurante Sabor'); v_cap captures%rowtype;
begin
  insert into captures(client_id, capture_type, hours, capture_date, hourly_rate)
  values (v_client, 'video', 3, '2026-12-20', 150) returning * into v_cap;
  perform pg_temp.assert(v_cap.total = 450, 'captação 3h × R$150 = R$ 450');
  perform pg_temp.assert((select invoice_id from captures where id = v_cap.id) is not null, 'captação gerou cobrança');
  perform pg_temp.assert((select amount from installments i join captures c on c.invoice_id = i.invoice_id where c.id = v_cap.id) = 450,
                         'parcela da captação = R$ 450');
  update captures set hours = 2.5, hourly_rate = 200 where id = v_cap.id;
  perform pg_temp.assert((select amount from installments i join captures c on c.invoice_id = i.invoice_id where c.id = v_cap.id) = 500,
                         'editar captação recalcula a cobrança (2,5h × R$200 = R$ 500)');
end $$;

\echo '== 7/8. Valores negociados e histórico de preços'
do $$
declare v_client uuid := (select id from clients where name='Restaurante Sabor'); v_pkg packages%rowtype; v_ct uuid;
begin
  select * into v_pkg from packages where name='Essencial';
  insert into contracts(client_id, package_id, package_name, original_price, negotiated_price,
                        posts_per_week, reels_per_week, stories_per_day, billing_frequency, due_day, start_date)
  values (v_client, v_pkg.id, v_pkg.name, v_pkg.base_price, 420, 2, 1, 3, 'mensal', 10, '2026-12-01') returning id into v_ct;

  perform pg_temp.assert((select base_price from packages where id = v_pkg.id) = 450, 'valor negociado não altera o pacote original');
  perform pg_temp.assert((select count(*) from price_history where contract_id = v_ct) = 1, 'histórico registra valor inicial');

  perform update_negotiated_price(v_ct, 400, 'Desconto de fidelidade', false);
  perform pg_temp.assert((select count(*) from price_history where contract_id = v_ct) = 2, 'histórico registra alteração');
  perform pg_temp.assert((select reason from price_history where contract_id = v_ct order by changed_at desc, new_price limit 1) = 'Desconto de fidelidade',
                         'motivo da alteração salvo');
  perform update_negotiated_price(v_ct, 420, 'Volta ao valor combinado', false);
  perform pg_temp.assert((select old_price from price_history where contract_id = v_ct and new_price = 420 and old_price is not null) = 400,
                         'histórico guarda valor anterior');
end $$;

\echo '== 9/13/14. Pagamento mensal e cobranças recorrentes'
do $$
declare n int; v_inst installments%rowtype;
begin
  n := generate_invoices('2026-12-01');
  perform pg_temp.assert(n = 1, 'gerou 1 cobrança mensal de dezembro');
  n := generate_invoices('2026-12-01');
  perform pg_temp.assert(n = 0, 'rodar de novo não duplica cobranças');
  select i.* into v_inst from installments i join invoices v on v.id = i.invoice_id
   where v.kind='mensal' and v.competence='2026-12-01';
  perform pg_temp.assert(v_inst.amount = 420, 'cobrança usa o valor negociado (R$ 420), não o original');
  perform pg_temp.assert(v_inst.due_date = '2026-12-10', 'vencimento no dia configurado (10/12)');
  perform pay_installment_full(v_inst.id, 'pix', '2026-12-09');
  perform pg_temp.assert((select status from installments_status where id = v_inst.id) = 'pago', 'botão "marcar como pago" quita a mensalidade');
  perform pg_temp.assert((select balance from installments_status where id = v_inst.id) = 0, 'saldo zerado');
end $$;

\echo '== 10/11/12. Pagamento semanal, mês com 5 semanas e pagamentos parciais'
do $$
declare v_client uuid := (select id from clients where name='Clínica Bem-Estar'); v_ct uuid; v_inv uuid; v_sum numeric; n int; v_first uuid;
begin
  insert into contracts(client_id, package_name, original_price, negotiated_price, billing_frequency, due_weekday, start_date)
  values (v_client, 'Profissional', 650, 420, 'semanal', 5, '2026-12-01') returning id into v_ct;

  perform generate_invoices('2026-12-01');
  select id into v_inv from invoices where contract_id = v_ct and competence = '2026-12-01';
  perform pg_temp.assert((select count(*) from installments where invoice_id = v_inv) = 4, 'dezembro/2026: 4 sextas → 4 parcelas');
  perform pg_temp.assert((select min(amount) from installments where invoice_id = v_inv) = 105, 'R$ 420 ÷ 4 = R$ 105 por semana');

  perform generate_invoices('2027-01-01');
  select id into v_inv from invoices where contract_id = v_ct and competence = '2027-01-01';
  select count(*), sum(amount) into n, v_sum from installments where invoice_id = v_inv;
  perform pg_temp.assert(n = 5, 'janeiro/2027: 5 sextas → 5 parcelas');
  perform pg_temp.assert(v_sum = 420, 'mês de 5 semanas respeita o total contratado (R$ 420)');

  -- Divisão com centavos: R$ 650 em 3 → 216,66 + 216,66 + 216,68
  perform pg_temp.assert(split_amount(650, 3) = array[216.66, 216.66, 216.68]::numeric[], 'arredondamento vai para a última parcela');

  -- Pagamento parcial
  select id into v_first from installments where invoice_id = v_inv order by number limit 1;
  insert into payments(installment_id, client_id, paid_at, amount, method) values (v_first, v_client, '2026-12-30', 50, 'dinheiro');
  perform pg_temp.assert((select status from installments_status where id = v_first) = 'parcial', 'status parcialmente pago');
  perform pg_temp.assert((select balance from installments_status where id = v_first) = 34, 'saldo restante R$ 84 − R$ 50 = R$ 34');
  begin
    insert into payments(installment_id, client_id, amount, method) values (v_first, v_client, 100, 'pix');
    raise exception 'FALHOU: aceitou pagamento maior que o saldo';
  exception when check_violation then perform pg_temp.assert(true, 'bloqueia pagamento acima do saldo');
  end;
  -- Parcelas futuras nunca ficam "atrasado" antes do vencimento
  perform pg_temp.assert(not exists (select 1 from installments_status where due_date >= current_date and status = 'atrasado'),
                         'nada fica atrasado antes do vencimento');
end $$;

\echo '== 14. Status atrasado'
do $$
declare v_client uuid := (select id from clients where name='Restaurante Sabor'); v_inv uuid; v_inst uuid;
begin
  insert into invoices(client_id, kind, competence, description, base_amount)
  values (v_client, 'extra', '2026-01-01', 'Teste vencido', 100) returning id into v_inv;
  insert into installments(invoice_id, client_id, number, due_date, amount) values (v_inv, v_client, 1, '2026-01-15', 100) returning id into v_inst;
  perform pg_temp.assert((select status from installments_status where id = v_inst) = 'atrasado', 'parcela vencida sem pagamento = atrasado');
  delete from invoices where id = v_inv;
end $$;

\echo '== 15/16. Agenda: agendamento e reagendamento'
do $$
declare v_rec uuid;
begin
  insert into recordings(client_id, recording_date, start_time, end_time, recording_type)
  values ((select id from clients where name='Restaurante Sabor'), '2026-12-15', '14:00', '16:00', 'Reels do cardápio') returning id into v_rec;
  update recordings set recording_date = '2026-12-17', rescheduled_from = '2026-12-15' where id = v_rec;
  perform pg_temp.assert(exists (select 1 from activity_log where entity_id = v_rec and action = 'reagendado'), 'reagendamento registrado no histórico');
  begin
    update recordings set end_time = '13:00' where id = v_rec;
    raise exception 'FALHOU: aceitou término antes do início';
  exception when check_violation then perform pg_temp.assert(true, 'valida horário de término');
  end;
end $$;

\echo '== 17/18. Produção e entregas'
do $$
declare v_c uuid; v_d uuid; v_client uuid := (select id from clients where name='Restaurante Sabor');
begin
  insert into deliveries(client_id, title, due_date) values (v_client, 'Pacote de Reels — semana 51', '2026-12-18') returning id into v_d;
  insert into contents(client_id, delivery_id, content_type, title, due_date) values (v_client, v_d, 'reels', 'Reels lanche do dia', '2026-12-16') returning id into v_c;
  update contents set status = 'publicado' where id = v_c;
  perform pg_temp.assert((select completed_at from contents where id = v_c) is not null, 'conclusão preenche a data automaticamente');
  update deliveries set status = 'entregue', delivered_at = '2026-12-18' where id = v_d;
  perform pg_temp.assert((select status from deliveries where id = v_d) = 'entregue', 'entrega concluída');
end $$;

\echo '== 19. Lembretes'
do $$
begin
  insert into reminders(client_id, reminder_type, title, remind_time, weekdays, frequency)
  values ((select id from clients where name='Restaurante Sabor'), 'publicar_stories', 'Publicar stories de hoje', '08:00', '{1,2,3,4,5}', 'semanal');
  perform pg_temp.assert((select count(*) from reminders where active) = 1, 'lembrete recorrente salvo');
end $$;

\echo '== 23. Segurança (RLS): outro usuário não vê nada'
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
do $$
begin
  perform pg_temp.assert((select count(*) from clients) = 0, 'RLS: clientes isolados por usuário');
  perform pg_temp.assert((select count(*) from installments_status) = 0, 'RLS: financeiro isolado por usuário');
  perform pg_temp.assert((select count(*) from packages) = 5, 'segundo usuário tem os próprios pacotes');
  begin
    insert into contracts(client_id, package_name, original_price, negotiated_price)
    values ((select id from clients limit 1), 'x', 1, 1);
  exception when others then null;
  end;
  perform pg_temp.assert(generate_invoices('2026-12-01') = 0, 'gerar cobranças afeta só o próprio usuário');
end $$;
reset role;
select set_config('request.jwt.claim.sub', '', false);
do $$ begin
  perform pg_temp.assert((select count(*) from invoices where competence = '2026-12-01' and kind='mensal') = 2, 'cobranças de outro usuário intactas');
end $$;

\echo '== Todos os testes de banco passaram ✔'

\echo '== Exclusão de cobrança e marcações de postagem'
set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
do $$
declare v_client uuid := (select id from clients where name='Restaurante Sabor'); v_cap uuid; v_inv uuid; v_r uuid;
begin
  insert into captures(client_id, hours, hourly_rate, capture_date) values (v_client, 1, 150, '2027-02-10') returning id into v_cap;
  select invoice_id into v_inv from captures where id = v_cap;
  perform pg_temp.assert(delete_invoice(v_inv) = 'captacao', 'excluir cobrança de captação apaga a captação');
  perform pg_temp.assert(not exists (select 1 from invoices where id = v_inv), 'cobrança da captação removida');
  select id into v_inv from invoices where kind='mensal' and competence='2027-01-01' and client_id = (select id from clients where name='Clínica Bem-Estar');
  begin
    perform delete_invoice(v_inv);
    raise exception 'FALHOU: excluiu cobrança com pagamento';
  exception when others then
    if sqlerrm like 'FALHOU%' then raise; end if;
    perform pg_temp.assert(true, 'não exclui cobrança que já tem pagamento');
  end;
  insert into reminders(client_id, reminder_type, title) values (v_client, 'publicar_stories', 'x') returning id into v_r;
  insert into post_checks(reminder_id, check_date) values (v_r, current_date);
  perform pg_temp.assert((select count(*) from post_checks) = 1, 'marcação "já postei" salva na conta');
end $$;
do $$
declare v_i uuid; v_p uuid;
begin
  select id into v_i from installments_status where status <> 'pago' and balance > 0 limit 1;
  insert into payments(installment_id, client_id, amount, method) select id, client_id, balance, 'pix' from installments_status where id = v_i returning id into v_p;
  perform pg_temp.assert((select status from installments_status where id = v_i) = 'pago', 'pagamento marca a parcela como paga');
  delete from payments where id = v_p;
  perform pg_temp.assert((select status from installments_status where id = v_i) <> 'pago', 'excluir pagamento reabre a cobrança');
end $$;
do $$
declare v_inv uuid; v_i uuid; v_amt numeric; v_tot numeric; v_n int; v_fat numeric;
begin
  -- cobrança semanal com várias parcelas, sem pagamento
  select i.invoice_id into v_inv from installments i
   where not exists (select 1 from payments p join installments x on x.id = p.installment_id where x.invoice_id = i.invoice_id)
   group by i.invoice_id having count(*) > 1 limit 1;
  perform pg_temp.assert(v_inv is not null, 'existe cobrança com várias parcelas para testar');
  select total, (select count(*) from installments where invoice_id = v_inv) into v_tot, v_n from invoices where id = v_inv;
  select id, amount into v_i, v_amt from installments where invoice_id = v_inv order by number desc limit 1;
  perform pg_temp.assert(delete_installment(v_i) = 'parcela', 'excluir 1 lançamento de cobrança com várias parcelas');
  perform pg_temp.assert((select count(*) from installments where invoice_id = v_inv) = v_n - 1, 'só aquele lançamento sai');
  perform pg_temp.assert((select total from invoices where id = v_inv) = v_tot - v_amt, 'total da cobrança diminui exatamente o valor excluído');
  perform pg_temp.assert((select total from invoices where id = v_inv) = (select sum(amount) from installments where invoice_id = v_inv), 'total continua igual à soma dos lançamentos');
  -- lançamento com pagamento não pode ser excluído
  select installment_id into v_i from payments limit 1;
  begin
    perform delete_installment(v_i);
    raise exception 'FALHOU: excluiu lançamento pago';
  exception when others then
    if sqlerrm like 'FALHOU%' then raise; end if;
    perform pg_temp.assert(true, 'não exclui lançamento que já tem pagamento');
  end;
end $$;
reset role;
\echo '== Testes extras passaram ✔'
