\set ON_ERROR_STOP 1
\set QUIET 1
\o /dev/null
insert into auth.users(id,email) values ('11111111-1111-1111-1111-111111111111','a@t.local'),('22222222-2222-2222-2222-222222222222','b@t.local');
create function public.t_ok(cond boolean, label text) returns void language plpgsql as $$
begin if cond is not true then raise exception 'FALHOU: %', label; end if; raise notice 'ok  %', label; end $$;
grant execute on function public.t_ok(boolean,text) to authenticated;
create function public.t_fails(q text, label text) returns void language plpgsql as $$
begin
  begin execute q; exception when others then raise notice 'ok  % (bloqueado: %)', label, sqlerrm; return; end;
  raise exception 'FALHOU (deveria ser bloqueado): %', label;
end $$;
grant execute on function public.t_fails(text,text) to authenticated;

set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111',false);
select bootstrap('America/Sao_Paulo');
select bootstrap('America/Sao_Paulo');
select t_ok((select count(*) from packages)=5, 'pacotes semeados uma única vez');

insert into clients(id,name,contract_start) values ('aaaaaaaa-0000-0000-0000-000000000001','Paula Lanches','2026-01-01'),
 ('aaaaaaaa-0000-0000-0000-000000000002','Clínica Signorelli','2026-01-01');
insert into contracts(client_id,package_id,negotiated_price,due_day,post_days,reel_days)
 select 'aaaaaaaa-0000-0000-0000-000000000001', id, 420, 31, '{2,4}', '{3}' from packages where code='essencial';
select t_ok((select original_price=450 and negotiated_price=420 and package_name='Essencial' from contracts), 'valor negociado separado do original');
select t_ok((select count(*)=1 and sum(amount)=420 from installment_status), 'cobrança mensal gerada com o negociado');
select t_ok((select due_date = (date_trunc('month',current_date)+interval '1 month - 1 day')::date from installment_status), 'vencimento dia 31 ajustado ao fim do mês');
select bootstrap(); select bootstrap();
select t_ok((select count(*)=1 from charges), 'sem cobranças duplicadas');

-- semanal
insert into contracts(client_id,package_id,negotiated_price,billing_mode,weekly_weekday,post_days,reel_days)
 select 'aaaaaaaa-0000-0000-0000-000000000002', id, 650, 'semanal', 5, '{1,3,5}', '{2,4}' from packages where code='profissional';
reset role;
-- meses de 4 e 5 sextas-feiras
select app.generate_charges('11111111-1111-1111-1111-111111111111','2027-01-15 12:00-03');
set role authenticated;
select t_ok((select count(*)=4 and sum(amount)=650 from installment_status where client_id='aaaaaaaa-0000-0000-0000-000000000002' and competence='2026-12-01'), 'dez/2026: 4 sextas');
select t_ok((select count(*)=5 and sum(amount)=650 from installment_status where client_id='aaaaaaaa-0000-0000-0000-000000000002' and competence='2027-01-01'), 'jan/2027: 5 sextas, soma exata');
update contracts set weekly_plan='quatro' where client_id='aaaaaaaa-0000-0000-0000-000000000002';
select refresh_charge(id) from charges where competence='2027-01-01' and client_id='aaaaaaaa-0000-0000-0000-000000000002';
select t_ok((select count(*)=4 and sum(amount)=650 from installment_status where client_id='aaaaaaaa-0000-0000-0000-000000000002' and competence='2027-01-01'), 'plano de 4 parcelas em mês de 5');
select t_fails($q$update contracts set weekly_plan='manual', weekly_values='{100,100,100,100}' where client_id='aaaaaaaa-0000-0000-0000-000000000002'$q$, 'parcelas manuais com soma errada');
update contracts set weekly_plan='manual', weekly_values='{200,150,150,100,50}' where client_id='aaaaaaaa-0000-0000-0000-000000000002';
select refresh_charge(id) from charges where competence='2026-12-01' and client_id='aaaaaaaa-0000-0000-0000-000000000002';
select t_ok((select array_agg(amount order by number)='{200,150,150,150}'::numeric[] from installment_status where client_id='aaaaaaaa-0000-0000-0000-000000000002' and competence='2026-12-01'), '5º valor manual somado à 4ª em mês curto');

-- pagamento parcial / total
insert into payments(installment_id,amount,paid_at,method) select id,100,current_date,'pix' from installment_status where client_id='aaaaaaaa-0000-0000-0000-000000000001' and competence=date_trunc('month',current_date);
select t_ok((select status='parcial' and remaining=320 from installment_status where client_id='aaaaaaaa-0000-0000-0000-000000000001' and competence=date_trunc('month',current_date)), 'parcial com saldo 320');
select t_fails($q$insert into payments(installment_id,amount,paid_at) select id,999,current_date from installment_status where remaining=320$q$, 'pagamento acima do saldo');
select t_fails($q$select refresh_charge(charge_id) from installment_status where remaining=320$q$, 'recalcular cobrança com pagamento');
insert into payments(installment_id,amount,paid_at,method) select id,320,current_date,'dinheiro' from installment_status where remaining=320;
select t_ok((select status='pago' from installment_status where client_id='aaaaaaaa-0000-0000-0000-000000000001' and competence=date_trunc('month',current_date)), 'status pago');

-- atraso só depois do vencimento
select create_extra_charge('aaaaaaaa-0000-0000-0000-000000000001','Hoje',50,app_d) from (select (now() at time zone 'America/Sao_Paulo')::date app_d) x;
select create_extra_charge('aaaaaaaa-0000-0000-0000-000000000001','Ontem',60,(now() at time zone 'America/Sao_Paulo')::date-1);
select t_ok((select status='pendente' from installment_status where description='Hoje'), 'vence hoje não é atraso');
select t_ok((select status='atrasado' from installment_status where description='Ontem'), 'vencido ontem é atraso');

-- descontos e extras
select add_adjustment(charge_id,'desconto',10,'x') from installment_status where description='Ontem';
select add_adjustment(charge_id,'extra',25,'y') from installment_status where description='Ontem';
select t_ok((select amount=75 from installment_status where description='Ontem'), 'desconto e extra individuais');

-- histórico de preço
update contracts set negotiated_price=430 where client_id='aaaaaaaa-0000-0000-0000-000000000001';
select t_ok((select count(*)=2 from price_history where client_id='aaaaaaaa-0000-0000-0000-000000000001'), 'histórico de preços');
select t_ok((select original_price=450 from packages where code='essencial'), 'preço do pacote intocado');

-- captação avulsa
select create_job('aaaaaaaa-0000-0000-0000-000000000001','videos_imagens',2.5,200,current_date+1,current_date+5,'obs','14:00','16:30');
select t_ok((select total=500 from jobs), 'captação avulsa 2,5h x 200 = 500');
select t_ok((select count(*)=1 from recordings) and (select count(*)=1 from charges where kind='avulso'), 'avulsa gera agenda e cobrança');

-- produção
select generate_week((current_date+7)::date);
select generate_week((current_date+7)::date);
select t_ok((select count(*) from contents where client_id='aaaaaaaa-0000-0000-0000-000000000001' and planned_date>=date_trunc('week',current_date+7) and planned_date<date_trunc('week',current_date+7)+interval '7 days')=8, 'semana do Essencial: 2 posts + 1 reels + 5 dias de stories');
update contents set done_quantity=3 where type='stories' and client_id='aaaaaaaa-0000-0000-0000-000000000001' and planned_date=(date_trunc('week',current_date+7))::date;
select t_ok((select status='publicado' and published_at is not null and completed_date is not null from contents where type='stories' and done_quantity=3), 'stories completos viram publicado');
insert into task_templates(client_id,title,weekdays) values ('aaaaaaaa-0000-0000-0000-000000000001','Conferir materiais','{0,1,2,3,4,5,6}');
select t_ok((select count(*)>0 from tasks), 'tarefas fixas da rotina geradas');

-- lembretes e notificações
insert into reminders(client_id,kind,title,message,time,repeat,weekdays,start_date)
 values ('aaaaaaaa-0000-0000-0000-000000000001','stories','Publicar Stories','Está na hora de publicar os stories de hoje.','08:00','semanal','{1,2,3,4,5}', current_date);
select t_ok((select count(*) between 9 and 12 from occurrences), 'lembrete recorrente materializado (seg-sex)');
select t_ok((select count(*)=0 from occurrences where extract(dow from scheduled_for at time zone 'America/Sao_Paulo') in (0,6)), 'nada no fim de semana');
insert into recordings(client_id,date,start_time,end_time) values ('aaaaaaaa-0000-0000-0000-000000000001','2026-12-22','14:00','15:00');
reset role;
select app.cron_tick('2026-12-22 08:00:30-03');
select app.cron_tick('2026-12-22 08:01:00-03');
select t_ok((select count(*)=1 from notifications where dedupe_key like 'occ:%'), 'lembrete das 08h enfileirado uma única vez');
select t_ok((select body='Está na hora de publicar os stories de hoje.' and title='Paula Lanches' from notifications where dedupe_key like 'occ:%'), 'texto do lembrete');
select t_ok((select body='Você tem uma gravação em Paula Lanches hoje às 14h.' from notifications where dedupe_key like 'rec-dia:%'), 'aviso de gravação no dia');
select app.cron_tick('2026-12-22 12:00:00-03');
select t_ok((select count(*)=1 from notifications where dedupe_key like 'rec-antes:%'), 'aviso 2h antes');
select t_ok((select count(*)>0 from notifications where dedupe_key like 'pag-%'), 'aviso de pagamento');
set role service_role;
select t_ok((select count(*)>0 from claim_notifications(100)), 'fila entregue ao enviador');
select t_ok((select count(*)=0 from claim_notifications(100)), 'sem envio em dobro');
set role authenticated;
select t_fails('select claim_notifications(1)', 'usuário comum não lê a fila de envio');
select t_fails('select app.cron_tick()', 'funções internas protegidas');
select occurrence_action(id,'adiar',30) from occurrences order by scheduled_for limit 1;
select occurrence_action(id,'concluir') from occurrences order by scheduled_for desc limit 1;
select t_ok((select count(*)=1 from occurrences where status='adiado') and (select count(*)=1 from occurrences where status='concluido'), 'adiar e concluir');
update reminders set time='09:00';
select t_ok((select count(*)=1 from occurrences where status='concluido'), 'editar lembrete preserva histórico');

-- lembrete e conteúdo andam juntos
select occurrence_action(o.id,'concluir') from occurrences o join contents c on c.client_id=o.client_id and c.type='stories'
  and c.planned_date=(o.scheduled_for at time zone 'America/Sao_Paulo')::date where o.status='pendente' order by o.scheduled_for limit 1;
select t_ok(exists(select 1 from occurrences o join contents c on c.client_id=o.client_id and c.type='stories'
  and c.planned_date=(o.scheduled_for at time zone 'America/Sao_Paulo')::date where o.status='concluido' and c.status='publicado'), 'concluir lembrete publica o conteúdo do dia');

-- arquivar
update clients set archived_at=now(), active=false where name='Clínica Signorelli';
reset role;
select app.generate_charges('11111111-1111-1111-1111-111111111111','2027-03-02 12:00-03');
set role authenticated;
select t_ok((select count(*)=0 from charges where client_id='aaaaaaaa-0000-0000-0000-000000000002' and competence='2027-03-01'), 'arquivado não é cobrado');
select t_ok((select count(*)=1 from charges where client_id='aaaaaaaa-0000-0000-0000-000000000001' and competence='2027-03-01' and kind='recorrente'), 'ativo cobrado nos meses seguintes');

-- isolamento entre contas
select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222',false);
select t_ok((select count(*) from clients)=0 and (select count(*) from installment_status)=0 and (select count(*) from payments)=0, 'outra conta não vê nada');
select bootstrap();
select t_fails($q$insert into recordings(client_id,date,start_time,end_time) values ('aaaaaaaa-0000-0000-0000-000000000001',current_date,'10:00','11:00')$q$, 'não grava em cliente de outra conta');
select t_fails($q$select create_extra_charge('aaaaaaaa-0000-0000-0000-000000000001','x',1,current_date)$q$, 'não cobra cliente de outra conta');

-- exclusão definitiva
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111',false);
delete from clients where name='Paula Lanches';
select t_ok((select count(*)=0 from installment_status where client_id='aaaaaaaa-0000-0000-0000-000000000001') and (select count(*)=0 from recordings), 'exclusão em cascata');
