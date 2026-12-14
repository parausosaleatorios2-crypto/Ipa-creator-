-- =====================================================================
-- ORYON Studio — Esquema do banco (Supabase / PostgreSQL)
-- Executar no SQL Editor do Supabase (ou `supabase db push`).
-- Todas as tabelas têm user_id + Row Level Security: cada usuário só vê
-- os próprios dados. As FKs compostas (id, user_id) garantem que um
-- registro nunca aponte para dados de outro usuário (pronto p/ multiusuário).
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Tipos
-- ---------------------------------------------------------------------
do $$ begin
  create type client_status      as enum ('ativo','inativo');
  create type package_kind       as enum ('mensal','avulso');
  create type billing_frequency  as enum ('mensal','semanal');
  create type contract_status    as enum ('ativo','pausado','encerrado');
  create type invoice_kind       as enum ('mensal','avulsa','extra');
  create type payment_method     as enum ('pix','dinheiro','transferencia','outro');
  create type recording_status   as enum ('agendada','confirmada','realizada','cancelada');
  create type content_type       as enum ('post','reels','stories','outros');
  create type content_status     as enum ('pendente','em_producao','em_edicao','aguardando_aprovacao','concluido','entregue','publicado');
  create type delivery_status    as enum ('pendente','entregue');
  create type reminder_type      as enum ('publicar_stories','publicar_reels','publicar_posts','realizar_gravacao','editar_videos','entregar_materiais','cobrar_pagamentos','conferir_pagamentos','conferir_publicacoes','personalizada');
  create type reminder_frequency as enum ('unica','diaria','semanal','mensal');
  create type notification_source as enum ('lembrete','gravacao','pagamento','sistema');
  create type notification_status as enum ('pendente','enviada','concluida','adiada','cancelada');
  create type capture_type       as enum ('video','video_foto');
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------------
-- Função utilitária: updated_at
-- ---------------------------------------------------------------------
create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$ begin new.updated_at = now(); return new; end $$;

-- ---------------------------------------------------------------------
-- Usuários (perfil + configurações)
-- ---------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  business_name text not null default 'ORYON Studio',
  business_instagram text,
  business_phone text,
  pix_key text,
  timezone text not null default 'America/Sao_Paulo',
  default_reminder_time time not null default '08:00',
  recording_notify_minutes int not null default 60 check (recording_notify_minutes between 0 and 1440),
  payment_notify_days int not null default 2 check (payment_notify_days between 0 and 30),
  payment_notify_time time not null default '09:00',
  notify_recordings boolean not null default true,
  notify_payments boolean not null default true,
  default_due_day int not null default 10 check (default_due_day between 1 and 28),
  default_due_weekday int not null default 5 check (default_due_weekday between 0 and 6),
  week_starts_on int not null default 1 check (week_starts_on in (0,1)),
  compact_mode boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger trg_profiles_updated before update on public.profiles
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------
-- Pacotes e serviços
-- ---------------------------------------------------------------------
create table if not exists public.packages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  kind package_kind not null default 'mensal',
  base_price numeric(12,2) not null default 0 check (base_price >= 0),   -- mensal
  hourly_rate numeric(12,2) check (hourly_rate >= 0),                    -- avulso
  capture_type capture_type,                                             -- avulso
  posts_per_week int not null default 0 check (posts_per_week >= 0),
  reels_per_week int not null default 0 check (reels_per_week >= 0),
  stories_per_day int not null default 0 check (stories_per_day >= 0),
  stories_weekdays int[] not null default '{1,2,3,4,5}',
  description text,
  active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);
create trigger trg_packages_updated before update on public.packages
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------
-- Clientes / estabelecimentos (só 3 campos obrigatórios)
-- ---------------------------------------------------------------------
create table if not exists public.clients (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  contact_name text not null check (length(trim(contact_name)) > 0),
  instagram text not null check (length(trim(instagram)) > 0),
  phone text,
  address text,
  contract_start date,
  notes text,
  status client_status not null default 'ativo',
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);
create index if not exists idx_clients_user on public.clients(user_id, status);
create index if not exists idx_clients_name on public.clients(user_id, lower(name));
create trigger trg_clients_updated before update on public.clients
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------
-- Contratos (pacote + valor negociado por cliente)
-- ---------------------------------------------------------------------
create table if not exists public.contracts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid not null,
  package_id uuid,
  package_name text not null,                       -- cópia para histórico
  original_price numeric(12,2) not null check (original_price >= 0),
  negotiated_price numeric(12,2) not null check (negotiated_price >= 0),
  posts_per_week int not null default 0,
  reels_per_week int not null default 0,
  stories_per_day int not null default 0,
  stories_weekdays int[] not null default '{1,2,3,4,5}',
  billing_frequency billing_frequency not null default 'mensal',
  due_day int not null default 10 check (due_day between 1 and 31),
  due_weekday int not null default 5 check (due_weekday between 0 and 6),
  start_date date not null default current_date,
  end_date date,
  status contract_status not null default 'ativo',
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (client_id, user_id) references public.clients(id, user_id) on delete cascade,
  foreign key (package_id, user_id) references public.packages(id, user_id) on delete set null (package_id),
  check (end_date is null or end_date >= start_date)
);
create index if not exists idx_contracts_client on public.contracts(client_id, status);
create trigger trg_contracts_updated before update on public.contracts
  for each row execute function public.touch_updated_at();

-- Um contrato ativo por cliente
create unique index if not exists uq_contract_active_client
  on public.contracts(client_id) where status = 'ativo';

-- ---------------------------------------------------------------------
-- Histórico de preços (valores negociados)
-- ---------------------------------------------------------------------
create table if not exists public.price_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  contract_id uuid not null,
  client_id uuid not null,
  old_price numeric(12,2),
  new_price numeric(12,2) not null,
  reason text,
  changed_at timestamptz not null default now(),
  foreign key (contract_id, user_id) references public.contracts(id, user_id) on delete cascade
);
create index if not exists idx_price_history_contract on public.price_history(contract_id, changed_at desc);

create or replace function public.log_price_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    insert into price_history(user_id, contract_id, client_id, old_price, new_price, reason)
    values (new.user_id, new.id, new.client_id, null, new.negotiated_price, 'Valor inicial do contrato');
  elsif new.negotiated_price is distinct from old.negotiated_price then
    insert into price_history(user_id, contract_id, client_id, old_price, new_price, reason)
    values (new.user_id, new.id, new.client_id, old.negotiated_price, new.negotiated_price,
            coalesce(current_setting('oryon.price_reason', true), 'Alteração de valor'));
  end if;
  return new;
end $$;
create trigger trg_contract_price after insert or update of negotiated_price on public.contracts
  for each row execute function public.log_price_change();

-- ---------------------------------------------------------------------
-- Financeiro: cobranças (invoices) → parcelas (installments) → pagamentos
-- ---------------------------------------------------------------------
create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid not null,
  contract_id uuid,
  kind invoice_kind not null default 'mensal',
  competence date not null,                       -- 1º dia do mês de competência
  description text,
  base_amount numeric(12,2) not null check (base_amount >= 0),
  adjustment numeric(12,2) not null default 0,    -- + extra / − desconto
  adjustment_note text,
  total numeric(12,2) generated always as (base_amount + adjustment) stored,
  created_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (client_id, user_id) references public.clients(id, user_id) on delete cascade,
  foreign key (contract_id, user_id) references public.contracts(id, user_id) on delete set null (contract_id),
  check (base_amount + adjustment >= 0),
  check (competence = date_trunc('month', competence)::date)
);
-- Impede cobrança duplicada do mesmo contrato no mesmo mês
create unique index if not exists uq_invoice_contract_month
  on public.invoices(contract_id, competence) where contract_id is not null and kind = 'mensal';
create index if not exists idx_invoices_user_comp on public.invoices(user_id, competence);

create table if not exists public.installments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  invoice_id uuid not null,
  client_id uuid not null,
  number int not null check (number >= 1),
  label text,
  due_date date not null,
  amount numeric(12,2) not null check (amount >= 0),
  notes text,
  created_at timestamptz not null default now(),
  unique (id, user_id),
  unique (invoice_id, number),
  foreign key (invoice_id, user_id) references public.invoices(id, user_id) on delete cascade,
  foreign key (client_id, user_id) references public.clients(id, user_id) on delete cascade
);
create index if not exists idx_installments_due on public.installments(user_id, due_date);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  installment_id uuid not null,
  client_id uuid not null,
  paid_at date not null default current_date,
  amount numeric(12,2) not null check (amount > 0),
  method payment_method not null default 'pix',
  notes text,
  created_at timestamptz not null default now(),
  foreign key (installment_id, user_id) references public.installments(id, user_id) on delete cascade,
  foreign key (client_id, user_id) references public.clients(id, user_id) on delete cascade
);
create index if not exists idx_payments_inst on public.payments(installment_id);
create index if not exists idx_payments_user_date on public.payments(user_id, paid_at);

-- Não permitir receber mais do que o valor da parcela
create or replace function public.check_payment_not_exceeding() returns trigger
language plpgsql as $$
declare v_amount numeric; v_paid numeric;
begin
  select amount into v_amount from installments where id = new.installment_id;
  select coalesce(sum(amount),0) into v_paid from payments
   where installment_id = new.installment_id and id <> new.id;
  if v_paid + new.amount > v_amount + 0.009 then
    raise exception 'Pagamento (R$ %) excede o saldo da parcela (R$ %)', new.amount, v_amount - v_paid
      using errcode = 'check_violation';
  end if;
  return new;
end $$;
create trigger trg_payment_check before insert or update on public.payments
  for each row execute function public.check_payment_not_exceeding();

-- Situação calculada de cada parcela (nunca "atrasado" antes do vencimento)
create or replace view public.installments_status with (security_invoker = true) as
select
  i.*,
  inv.competence,
  inv.kind as invoice_kind,
  inv.contract_id,
  inv.description as invoice_description,
  c.name as client_name,
  coalesce(p.received, 0)::numeric(12,2) as received,
  (i.amount - coalesce(p.received, 0))::numeric(12,2) as balance,
  p.last_paid_at,
  case
    when coalesce(p.received,0) >= i.amount and i.amount > 0 then 'pago'
    when i.amount = 0 then 'pago'
    when i.due_date < (now() at time zone coalesce(pr.timezone,'America/Sao_Paulo'))::date
      then 'atrasado'
    when coalesce(p.received,0) > 0 then 'parcial'
    else 'pendente'
  end as status
from public.installments i
join public.invoices inv on inv.id = i.invoice_id
join public.clients c on c.id = i.client_id
left join public.profiles pr on pr.id = i.user_id
left join lateral (
  select sum(amount) as received, max(paid_at) as last_paid_at
  from public.payments where installment_id = i.id
) p on true;

-- ---------------------------------------------------------------------
-- Captação avulsa (gera cobrança automaticamente)
-- ---------------------------------------------------------------------
create table if not exists public.captures (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid not null,
  package_id uuid,
  capture_type capture_type not null default 'video',
  hours numeric(6,2) not null check (hours > 0),
  capture_date date not null default current_date,
  hourly_rate numeric(12,2) not null check (hourly_rate >= 0),
  total numeric(12,2) generated always as (round(hours * hourly_rate, 2)) stored,
  notes text,
  invoice_id uuid,
  created_at timestamptz not null default now(),
  foreign key (client_id, user_id) references public.clients(id, user_id) on delete cascade
);

create or replace function public.capture_create_invoice() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_inv uuid;
begin
  insert into invoices(user_id, client_id, kind, competence, description, base_amount)
  values (new.user_id, new.client_id, 'avulsa', date_trunc('month', new.capture_date)::date,
          'Captação avulsa — ' || case new.capture_type when 'video' then 'vídeos' else 'vídeos e imagens' end
            || ' (' || new.hours || 'h × R$ ' || new.hourly_rate || ')',
          new.total)
  returning id into v_inv;
  insert into installments(user_id, invoice_id, client_id, number, label, due_date, amount)
  values (new.user_id, v_inv, new.client_id, 1, 'Pagamento único', new.capture_date, new.total);
  update captures set invoice_id = v_inv where id = new.id;
  return new;
end $$;
create trigger trg_capture_invoice after insert on public.captures
  for each row execute function public.capture_create_invoice();

-- Se o valor/horas de uma captação mudar, atualiza a cobrança (se ainda não houver pagamento)
create or replace function public.capture_update_invoice() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.total is distinct from old.total and new.invoice_id is not null then
    if exists (select 1 from payments p join installments i on i.id = p.installment_id where i.invoice_id = new.invoice_id) then
      raise exception 'Esta captação já possui pagamento registrado; ajuste a cobrança pelo Financeiro.';
    end if;
    update invoices set base_amount = new.total where id = new.invoice_id;
    update installments set amount = new.total, due_date = new.capture_date where invoice_id = new.invoice_id;
  end if;
  return new;
end $$;
create trigger trg_capture_invoice_upd after update on public.captures
  for each row when (old.invoice_id is not null) execute function public.capture_update_invoice();

create or replace function public.capture_delete_invoice() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.invoice_id is not null then delete from invoices where id = old.invoice_id; end if;
  return old;
end $$;
create trigger trg_capture_invoice_del after delete on public.captures
  for each row execute function public.capture_delete_invoice();

-- ---------------------------------------------------------------------
-- Agenda de gravações
-- ---------------------------------------------------------------------
create table if not exists public.recordings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid not null,
  contract_id uuid,
  recording_date date not null,
  start_time time not null,
  end_time time,
  recording_type text not null default 'Captação de vídeo',
  address text,
  notes text,
  status recording_status not null default 'agendada',
  remind_minutes_before int check (remind_minutes_before between 0 and 2880),
  rescheduled_from date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (client_id, user_id) references public.clients(id, user_id) on delete cascade,
  foreign key (contract_id, user_id) references public.contracts(id, user_id) on delete set null (contract_id),
  check (end_time is null or end_time > start_time)
);
create index if not exists idx_recordings_date on public.recordings(user_id, recording_date);
create trigger trg_recordings_updated before update on public.recordings
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------
-- Produção de conteúdo e entregas
-- ---------------------------------------------------------------------
create table if not exists public.deliveries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid not null,
  title text not null check (length(trim(title)) > 0),
  due_date date,
  delivered_at date,
  status delivery_status not null default 'pendente',
  link text,
  notes text,
  created_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (client_id, user_id) references public.clients(id, user_id) on delete cascade
);

create table if not exists public.contents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid not null,
  delivery_id uuid,
  content_type content_type not null default 'post',
  title text,
  due_date date,
  completed_at date,
  status content_status not null default 'pendente',
  is_extra boolean not null default false,    -- fora do pacote
  quantity int not null default 1 check (quantity >= 1),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (client_id, user_id) references public.clients(id, user_id) on delete cascade,
  foreign key (delivery_id, user_id) references public.deliveries(id, user_id) on delete set null (delivery_id)
);
create index if not exists idx_contents_due on public.contents(user_id, due_date);
create trigger trg_contents_updated before update on public.contents
  for each row execute function public.touch_updated_at();

-- Data de conclusão automática
create or replace function public.content_set_completed() returns trigger
language plpgsql as $$
begin
  if new.status in ('concluido','entregue','publicado') and new.completed_at is null then
    new.completed_at := current_date;
  elsif new.status in ('pendente','em_producao','em_edicao','aguardando_aprovacao') then
    new.completed_at := null;
  end if;
  return new;
end $$;
create trigger trg_contents_completed before insert or update of status on public.contents
  for each row execute function public.content_set_completed();

-- ---------------------------------------------------------------------
-- Rotina da semana (tarefas)
-- ---------------------------------------------------------------------
create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid,
  title text not null check (length(trim(title)) > 0),
  week_start date not null,                 -- segunda-feira da semana
  weekday int not null check (weekday between 1 and 7),   -- 1=seg … 7=dom
  position int not null default 0,
  priority boolean not null default false,
  done boolean not null default false,
  done_at timestamptz,
  suggested boolean not null default false,
  created_at timestamptz not null default now(),
  foreign key (client_id, user_id) references public.clients(id, user_id) on delete cascade
);
create index if not exists idx_tasks_week on public.tasks(user_id, week_start, weekday, position);
create unique index if not exists uq_tasks_suggested
  on public.tasks(user_id, client_id, week_start, weekday, title) where suggested;

create or replace function public.task_done_at() returns trigger
language plpgsql as $$
begin
  if new.done and (tg_op = 'INSERT' or not old.done) then new.done_at := now();
  elsif not new.done then new.done_at := null; end if;
  return new;
end $$;
create trigger trg_tasks_done before insert or update of done on public.tasks
  for each row execute function public.task_done_at();

-- ---------------------------------------------------------------------
-- Lembretes, notificações e assinaturas push
-- ---------------------------------------------------------------------
create table if not exists public.reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid,
  reminder_type reminder_type not null default 'personalizada',
  title text not null check (length(trim(title)) > 0),
  body text,
  remind_time time not null default '08:00',
  weekdays int[] not null default '{1,2,3,4,5}',   -- 0=dom … 6=sáb
  frequency reminder_frequency not null default 'semanal',
  start_date date not null default current_date,
  end_date date,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (client_id, user_id) references public.clients(id, user_id) on delete cascade,
  check (end_date is null or end_date >= start_date)
);
create index if not exists idx_reminders_active on public.reminders(user_id) where active;
create trigger trg_reminders_updated before update on public.reminders
  for each row execute function public.touch_updated_at();

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  source notification_source not null,
  ref_id uuid,                       -- lembrete / gravação / parcela
  client_id uuid,
  title text not null,
  body text,
  url text,
  scheduled_for timestamptz not null,
  sent_at timestamptz,
  status notification_status not null default 'pendente',
  snoozed_until timestamptz,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
-- Evita notificação duplicada da mesma ocorrência
create unique index if not exists uq_notification_occurrence
  on public.notifications(source, ref_id, scheduled_for);
create index if not exists idx_notifications_user on public.notifications(user_id, scheduled_for desc);
create index if not exists idx_notifications_snoozed on public.notifications(snoozed_until) where status = 'adiada';

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  platform text not null default 'web' check (platform in ('web','ios')),
  endpoint text,          -- web push
  p256dh text,
  auth text,
  device_token text,      -- APNs (app nativo)
  user_agent text,
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  check ((platform = 'web' and endpoint is not null and p256dh is not null and auth is not null)
      or (platform = 'ios' and device_token is not null))
);
create unique index if not exists uq_push_endpoint on public.push_subscriptions(endpoint) where endpoint is not null;
create unique index if not exists uq_push_token on public.push_subscriptions(device_token) where device_token is not null;

-- ---------------------------------------------------------------------
-- Histórico de atividades
-- ---------------------------------------------------------------------
create table if not exists public.activity_log (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  client_id uuid,
  entity text not null,
  entity_id uuid,
  action text not null,
  summary text,
  details jsonb,
  created_at timestamptz not null default now()
);
create index if not exists idx_activity_user on public.activity_log(user_id, created_at desc);
create index if not exists idx_activity_client on public.activity_log(client_id, created_at desc);

create or replace function public.log_activity() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  r record; v_client uuid; v_summary text; v_action text;
begin
  if tg_op = 'DELETE' then r := old; else r := new; end if;
  v_action := case tg_op when 'INSERT' then 'criado' when 'UPDATE' then 'atualizado' else 'excluído' end;
  begin v_client := (to_jsonb(r)->>'client_id')::uuid; exception when others then v_client := null; end;
  if tg_table_name = 'clients' then v_client := r.id; end if;
  if tg_table_name = 'clients' and tg_op = 'DELETE' then v_client := null; end if;

  v_summary := case tg_table_name
    when 'clients'    then 'Cliente ' || (to_jsonb(r)->>'name')
    when 'contracts'  then 'Contrato ' || (to_jsonb(r)->>'package_name') || ' — R$ ' || (to_jsonb(r)->>'negotiated_price')
    when 'payments'   then 'Pagamento de R$ ' || (to_jsonb(r)->>'amount') || ' via ' || (to_jsonb(r)->>'method')
    when 'recordings' then 'Gravação em ' || to_char((to_jsonb(r)->>'recording_date')::date, 'DD/MM') || ' (' || (to_jsonb(r)->>'status') || ')'
    when 'contents'   then 'Conteúdo ' || (to_jsonb(r)->>'content_type') || ' — ' || (to_jsonb(r)->>'status')
    when 'deliveries' then 'Entrega ' || (to_jsonb(r)->>'title') || ' — ' || (to_jsonb(r)->>'status')
    when 'captures'   then 'Captação avulsa de ' || (to_jsonb(r)->>'hours') || 'h'
    else tg_table_name end;

  if tg_op = 'UPDATE' and tg_table_name = 'recordings' then
    if (to_jsonb(old)->>'recording_date') is distinct from (to_jsonb(new)->>'recording_date') then
      v_action := 'reagendado';
    end if;
  end if;

  insert into activity_log(user_id, client_id, entity, entity_id, action, summary, details)
  values (r.user_id, v_client, tg_table_name, r.id, v_action, v_summary,
          case when tg_op = 'UPDATE' then jsonb_build_object('antes', to_jsonb(old), 'depois', to_jsonb(new)) else null end);
  return r;
end $$;

do $$ declare t text; begin
  foreach t in array array['clients','contracts','payments','recordings','contents','deliveries','captures'] loop
    execute format('drop trigger if exists trg_%1$s_activity on public.%1$s', t);
    execute format('create trigger trg_%1$s_activity after insert or update or delete on public.%1$s
                    for each row execute function public.log_activity()', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------
do $$ declare t text; begin
  foreach t in array array['packages','clients','contracts','price_history','invoices','installments',
                           'payments','captures','recordings','deliveries','contents','tasks','reminders',
                           'notifications','push_subscriptions','activity_log'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists own_rows on public.%I', t);
    execute format('create policy own_rows on public.%I for all to authenticated
                    using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
  end loop;
end $$;

alter table public.profiles enable row level security;
drop policy if exists own_profile on public.profiles;
create policy own_profile on public.profiles for all to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- O histórico de preços e de atividades é somente leitura para o app
revoke insert, update, delete on public.price_history, public.activity_log from authenticated, anon;

-- ---------------------------------------------------------------------
-- Novo usuário: cria perfil e pacotes padrão da ORYON
-- ---------------------------------------------------------------------
create or replace function public.seed_user(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles(id, full_name) values (p_user, null) on conflict (id) do nothing;
  if not exists (select 1 from packages where user_id = p_user) then
    insert into packages(user_id, name, kind, base_price, posts_per_week, reels_per_week, stories_per_day, sort_order, description) values
      (p_user, 'Essencial',    'mensal', 450, 2, 1, 3, 1, '2 posts/semana · 1 Reels/semana · 3 stories/dia (seg a sex)'),
      (p_user, 'Profissional', 'mensal', 650, 3, 2, 3, 2, '3 posts/semana · 2 Reels/semana · 3 stories/dia (seg a sex)'),
      (p_user, 'Completo',     'mensal', 800, 3, 3, 3, 3, '3 posts/semana · 3 Reels/semana · 3 stories/dia (seg a sex)');
    insert into packages(user_id, name, kind, hourly_rate, capture_type, sort_order, description) values
      (p_user, 'Captação avulsa — Vídeos', 'avulso', 150, 'video', 10, 'Captação somente de vídeos. Material entregue editado conforme referências do cliente.'),
      (p_user, 'Captação avulsa — Vídeos e imagens', 'avulso', 200, 'video_foto', 11, 'Captação de vídeos e imagens. Material entregue editado conforme referências do cliente.');
  end if;
end $$;

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform seed_user(new.id);
  update profiles set full_name = new.raw_user_meta_data->>'full_name' where id = new.id;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Para usuários que já existiam antes desta migração
select public.seed_user(id) from auth.users;
