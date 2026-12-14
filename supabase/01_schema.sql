-- =====================================================================
-- PAUTA · banco de dados completo
-- Execute uma vez no Supabase: SQL Editor > New query > colar > Run
-- =====================================================================
create extension if not exists pgcrypto;
create schema if not exists app;   -- funções internas (não expostas pela API)

-- ---------- TABELAS --------------------------------------------------
create table public.profiles (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  timezone text not null default 'America/Sao_Paulo',
  recording_lead_minutes int not null default 120 check (recording_lead_minutes between 0 and 2880),
  recording_morning_time time not null default '08:00',
  payment_notice_days int not null default 3 check (payment_notice_days between 0 and 30),
  payment_notify_time time not null default '09:00',
  notify_recordings boolean not null default true,
  notify_payments boolean not null default true
);

create table public.packages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  code text not null,
  name text not null check (length(trim(name)) > 0),
  kind text not null default 'mensal' check (kind in ('mensal','avulso')),
  original_price numeric(10,2) not null check (original_price >= 0),
  posts_per_week int not null default 0 check (posts_per_week between 0 and 7),
  reels_per_week int not null default 0 check (reels_per_week between 0 and 7),
  stories_per_day int not null default 0 check (stories_per_day between 0 and 30),
  unique (user_id, code),
  unique (id, user_id)
);

create table public.clients (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  owner_name text,
  phone text,
  instagram text,
  address text,
  contract_start date,
  notes text,
  active boolean not null default true,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  unique (id, user_id)
);

create table public.contracts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid not null unique,
  package_id uuid not null,
  package_name text,
  original_price numeric(10,2),
  negotiated_price numeric(10,2) not null check (negotiated_price >= 0),
  billing_mode text not null default 'mensal' check (billing_mode in ('mensal','semanal')),
  due_day int not null default 5 check (due_day between 1 and 31),
  weekly_weekday int not null default 5 check (weekly_weekday between 0 and 6),  -- 0 = domingo
  weekly_plan text not null default 'auto' check (weekly_plan in ('auto','quatro','manual')),
  weekly_values numeric(10,2)[],
  billing_from date not null default date_trunc('month', current_date)::date,
  end_date date,
  post_days int[] not null default '{}',
  reel_days int[] not null default '{}',
  story_days int[] not null default '{1,2,3,4,5}',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (client_id, user_id) references public.clients(id, user_id) on delete cascade,
  foreign key (package_id, user_id) references public.packages(id, user_id)
);

create table public.price_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid not null,
  package_name text,
  original_price numeric(10,2),
  old_price numeric(10,2),
  new_price numeric(10,2) not null,
  changed_at timestamptz not null default now(),
  foreign key (client_id, user_id) references public.clients(id, user_id) on delete cascade
);

create table public.charges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid not null,
  kind text not null default 'recorrente' check (kind in ('recorrente','avulso','extra')),
  competence date not null check (extract(day from competence) = 1),
  description text not null,
  package_name text,
  canceled boolean not null default false,
  created_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (client_id, user_id) references public.clients(id, user_id) on delete cascade
);
-- garante que a mesma mensalidade nunca seja gerada duas vezes
create unique index charges_one_per_month on public.charges (client_id, competence) where kind = 'recorrente';

create table public.installments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  charge_id uuid not null,
  number int not null,
  due_date date not null,
  amount numeric(10,2) not null check (amount >= 0),
  unique (charge_id, number),
  unique (id, user_id),
  foreign key (charge_id, user_id) references public.charges(id, user_id) on delete cascade
);

create table public.adjustments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  charge_id uuid not null,
  kind text not null check (kind in ('desconto','extra')),
  amount numeric(10,2) not null check (amount > 0),
  description text,
  created_at timestamptz not null default now(),
  foreign key (charge_id, user_id) references public.charges(id, user_id) on delete cascade
);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  installment_id uuid not null,
  amount numeric(10,2) not null check (amount > 0),
  paid_at date not null,
  method text not null default 'pix' check (method in ('pix','dinheiro','transferencia','outro')),
  notes text,
  created_at timestamptz not null default now(),
  foreign key (installment_id, user_id) references public.installments(id, user_id) on delete cascade
);

create table public.jobs (   -- captação avulsa
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid not null,
  capture_type text not null check (capture_type in ('videos','videos_imagens')),
  hours numeric(6,2) not null check (hours > 0),
  hourly_rate numeric(10,2) not null check (hourly_rate >= 0),
  total numeric(10,2) not null default 0,
  date date not null,
  notes text,
  charge_id uuid references public.charges(id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (client_id, user_id) references public.clients(id, user_id) on delete cascade
);

create table public.recordings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid not null,
  package_id uuid,
  job_id uuid references public.jobs(id) on delete set null,
  date date not null,
  start_time time not null,
  end_time time not null,
  type text not null default 'Captação de vídeos',
  address text,
  notes text,
  status text not null default 'agendada' check (status in ('agendada','confirmada','realizada','cancelada')),
  created_at timestamptz not null default now(),
  check (end_time > start_time),
  foreign key (client_id, user_id) references public.clients(id, user_id) on delete cascade,
  foreign key (package_id, user_id) references public.packages(id, user_id)
);

create table public.contents (   -- produção e entregas
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid not null,
  type text not null check (type in ('post','reels','stories','outros')),
  title text not null,
  planned_date date not null,
  origin_date date,
  slot int not null default 1,
  completed_date date,
  delivered_at timestamptz,
  published_at timestamptz,
  status text not null default 'pendente'
    check (status in ('pendente','producao','edicao','aprovacao','concluido','entregue','publicado')),
  quantity int not null default 1 check (quantity between 1 and 100),
  done_quantity int not null default 0 check (done_quantity >= 0),
  extra boolean not null default false,
  source text not null default 'manual' check (source in ('pacote','manual')),
  notes text,
  removed boolean not null default false,
  sort int not null default 0,
  created_at timestamptz not null default now(),
  foreign key (client_id, user_id) references public.clients(id, user_id) on delete cascade
);
create unique index contents_package_slot on public.contents (client_id, origin_date, type, slot) where source = 'pacote';

create table public.task_templates (   -- tarefas fixas da rotina
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid,
  title text not null check (length(trim(title)) > 0),
  weekdays int[] not null default '{1}',
  active boolean not null default true,
  unique (id, user_id),
  foreign key (client_id, user_id) references public.clients(id, user_id) on delete cascade
);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid,
  template_id uuid,
  title text not null check (length(trim(title)) > 0),
  date date not null,
  origin_date date,
  done_at timestamptz,
  removed boolean not null default false,
  sort int not null default 0,
  created_at timestamptz not null default now(),
  foreign key (client_id, user_id) references public.clients(id, user_id) on delete cascade,
  foreign key (template_id, user_id) references public.task_templates(id, user_id) on delete cascade
);
create unique index tasks_template_day on public.tasks (template_id, origin_date) where template_id is not null;

create table public.reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid,
  kind text not null default 'outro'
    check (kind in ('stories','reels','post','gravacao','editar','entregar','cobrar','conferir','outro')),
  title text not null check (length(trim(title)) > 0),
  message text not null default '',
  time time not null,
  repeat text not null default 'semanal' check (repeat in ('nenhuma','diaria','semanal','mensal')),
  date date,                               -- usado quando repeat = nenhuma
  weekdays int[] not null default '{1,2,3,4,5}',
  interval_weeks int not null default 1 check (interval_weeks between 1 and 8),
  start_date date not null default current_date,
  end_date date,
  enabled boolean not null default true,
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (client_id, user_id) references public.clients(id, user_id) on delete cascade
);

create table public.occurrences (   -- cada disparo de um lembrete vira uma pendência
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  reminder_id uuid not null,
  client_id uuid,
  title text not null,
  message text not null default '',
  scheduled_for timestamptz not null,
  status text not null default 'pendente' check (status in ('pendente','adiado','concluido','cancelado')),
  snoozed_until timestamptz,
  done_at timestamptz,
  unique (reminder_id, scheduled_for),
  foreign key (reminder_id, user_id) references public.reminders(id, user_id) on delete cascade
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  dedupe_key text not null,
  title text not null,
  body text not null,
  url text not null default '/#/',
  occurrence_id uuid references public.occurrences(id) on delete cascade,
  created_at timestamptz not null default now(),
  claimed_at timestamptz,
  sent_at timestamptz,
  attempts int not null default 0,
  error text,
  read_at timestamptz,
  unique (user_id, dedupe_key)
);

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  platform text not null default 'web' check (platform in ('web','apns')),
  endpoint text not null unique,          -- no APNs é o token do aparelho
  p256dh text,
  auth text,
  user_agent text,
  created_at timestamptz not null default now()
);

create table public.activity_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id uuid,
  description text not null,
  created_at timestamptz not null default now(),
  foreign key (client_id, user_id) references public.clients(id, user_id) on delete cascade
);

create index on public.installments (user_id, due_date);
create index on public.payments (installment_id);
create index on public.contents (user_id, planned_date);
create index on public.recordings (user_id, date);
create index on public.occurrences (user_id, status, scheduled_for);
create index on public.notifications (sent_at) where sent_at is null;

-- ---------- UTILITÁRIOS ----------------------------------------------
create function app.restoring() returns boolean language sql stable as
$$ select coalesce(current_setting('app.restoring', true), '') = '1' $$;

create function app.tz(p_user uuid) returns text language sql stable security definer set search_path = public as
$$ select coalesce((select timezone from profiles where user_id = p_user), 'America/Sao_Paulo') $$;

create function app.today(p_user uuid, p_now timestamptz default now()) returns date
language sql stable security definer set search_path = public as
$$ select (p_now at time zone app.tz(p_user))::date $$;

create function app.brl(v numeric) returns text language sql immutable as
$$ select 'R$ ' || translate(to_char(v, 'FM999,999,990.00'), ',.', '.,') $$;

create function app.log(p_user uuid, p_client uuid, p_text text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not app.restoring() then
    insert into activity_log (user_id, client_id, description) values (p_user, p_client, p_text);
  end if;
end $$;

-- ---------- COBRANÇAS ------------------------------------------------
-- Cria as parcelas de uma mensalidade conforme o contrato
create function app.build_installments(p_charge uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  ch charges; c contracts; v_dates date[]; v_vals numeric[]; v_n int; v_last int; i int; v_each numeric;
begin
  select * into ch from charges where id = p_charge;
  select * into c from contracts where client_id = ch.client_id;
  if c.id is null then raise exception 'Cliente sem contrato'; end if;
  v_last := extract(day from (ch.competence + interval '1 month - 1 day'));

  if c.billing_mode = 'mensal' then
    insert into installments (user_id, charge_id, number, due_date, amount)
    values (ch.user_id, ch.id, 1, ch.competence + (least(c.due_day, v_last) - 1), c.negotiated_price);
    return;
  end if;

  -- semanal: todas as ocorrências do dia escolhido no mês (4 ou 5)
  select array_agg(d::date order by d) into v_dates
    from generate_series(ch.competence, ch.competence + (v_last - 1), interval '1 day') d
   where extract(dow from d) = c.weekly_weekday;
  v_n := array_length(v_dates, 1);

  if c.weekly_plan = 'manual' and c.weekly_values is not null
     and array_length(c.weekly_values, 1) between 1 and 5
     and (select sum(x) from unnest(c.weekly_values) x) = c.negotiated_price then
    v_vals := c.weekly_values;
    if array_length(v_vals, 1) > v_n then   -- valor da 5ª semana em mês de 4: soma na 4ª
      v_vals[v_n] := v_vals[v_n] + v_vals[v_n + 1];
      v_vals := v_vals[1:v_n];
    end if;
    v_n := array_length(v_vals, 1);
  else
    if c.weekly_plan = 'quatro' then v_n := 4; end if;
    v_each := trunc(c.negotiated_price / v_n, 2);
    v_vals := array_fill(v_each, array[v_n]);
    v_vals[v_n] := c.negotiated_price - v_each * (v_n - 1);   -- centavos na última
  end if;

  for i in 1..v_n loop
    insert into installments (user_id, charge_id, number, due_date, amount)
    values (ch.user_id, ch.id, i, v_dates[i], v_vals[i]);
  end loop;
end $$;

-- Gera mensalidades em aberto até o mês atual. Pode rodar quantas vezes for: não duplica.
create function app.generate_charges(p_user uuid, p_now timestamptz default now()) returns int
language plpgsql security definer set search_path = public as $$
declare
  r record; m date; v_cur date; v_id uuid; v_count int := 0;
begin
  v_cur := date_trunc('month', app.today(p_user, p_now))::date;
  for r in
    select c.* from contracts c join clients cl on cl.id = c.client_id
     where c.user_id = p_user and c.active and cl.active and cl.archived_at is null
       and c.negotiated_price > 0
  loop
    m := greatest(date_trunc('month', r.billing_from)::date, (v_cur - interval '23 months')::date);
    while m <= v_cur loop
      exit when r.end_date is not null and m > r.end_date;
      v_id := null;
      insert into charges (user_id, client_id, kind, competence, description, package_name)
      values (p_user, r.client_id, 'recorrente', m, 'Mensalidade · ' || r.package_name, r.package_name)
      on conflict (client_id, competence) where kind = 'recorrente' do nothing
      returning id into v_id;
      if v_id is not null then
        perform app.build_installments(v_id);
        v_count := v_count + 1;
      end if;
      m := (m + interval '1 month')::date;
    end loop;
  end loop;
  return v_count;
end $$;

-- ---------- ROTINA E PRODUÇÃO ----------------------------------------
create function app.generate_week(p_user uuid, p_monday date) returns void
language plpgsql security definer set search_path = public as $$
declare
  r record; d date; i int; v_min date;
begin
  p_monday := date_trunc('week', p_monday)::date;
  for r in
    select c.*, p.stories_per_day, cl.contract_start
      from contracts c
      join clients cl on cl.id = c.client_id
      join packages p on p.id = c.package_id
     where c.user_id = p_user and c.active and cl.active and cl.archived_at is null
  loop
    v_min := greatest(coalesce(r.contract_start, '-infinity'::date),
                      (r.created_at at time zone app.tz(p_user))::date);
    for i in 0..6 loop
      d := p_monday + i;
      continue when d < v_min or (r.end_date is not null and d > r.end_date);
      if extract(dow from d)::int = any(r.post_days) then
        insert into contents (user_id, client_id, type, title, planned_date, origin_date, source)
        values (p_user, r.client_id, 'post', 'Publicar post', d, d, 'pacote')
        on conflict (client_id, origin_date, type, slot) where source = 'pacote' do nothing;
      end if;
      if extract(dow from d)::int = any(r.reel_days) then
        insert into contents (user_id, client_id, type, title, planned_date, origin_date, source)
        values (p_user, r.client_id, 'reels', 'Publicar Reels', d, d, 'pacote')
        on conflict (client_id, origin_date, type, slot) where source = 'pacote' do nothing;
      end if;
      if r.stories_per_day > 0 and extract(dow from d)::int = any(r.story_days) then
        insert into contents (user_id, client_id, type, title, planned_date, origin_date, source, quantity)
        values (p_user, r.client_id, 'stories', 'Publicar ' || r.stories_per_day || ' Stories', d, d, 'pacote', r.stories_per_day)
        on conflict (client_id, origin_date, type, slot) where source = 'pacote' do nothing;
      end if;
    end loop;
  end loop;

  insert into tasks (user_id, client_id, template_id, title, date, origin_date)
  select t.user_id, t.client_id, t.id, t.title, p_monday + g, p_monday + g
    from task_templates t
    left join clients cl on cl.id = t.client_id
    cross join generate_series(0, 6) g
   where t.user_id = p_user and t.active
     and (t.client_id is null or (cl.active and cl.archived_at is null))
     and extract(dow from p_monday + g)::int = any(t.weekdays)
     and p_monday + g >= app.today(p_user)
  on conflict (template_id, origin_date) where template_id is not null do nothing;
end $$;

-- ---------- LEMBRETES ------------------------------------------------
create function app.materialize_reminders(p_user uuid, p_now timestamptz default now(), p_days int default 14) returns void
language plpgsql security definer set search_path = public as $$
declare v_tz text := app.tz(p_user); v_today date := app.today(p_user, p_now);
begin
  insert into occurrences (user_id, reminder_id, client_id, title, message, scheduled_for)
  select r.user_id, r.id, r.client_id, r.title, r.message, (d.day + r.time) at time zone v_tz
    from reminders r
    left join clients cl on cl.id = r.client_id
    cross join lateral (select (v_today + g) as day from generate_series(-1, p_days) g) d
   where r.user_id = p_user and r.enabled
     and (r.client_id is null or (cl.active and cl.archived_at is null))
     and (
       (r.repeat = 'nenhuma' and d.day = r.date)
       or (r.repeat <> 'nenhuma'
           and d.day >= r.start_date and (r.end_date is null or d.day <= r.end_date)
           and (
             r.repeat = 'diaria'
             or (r.repeat = 'semanal' and extract(dow from d.day)::int = any(r.weekdays)
                 and ((date_trunc('week', d.day)::date - date_trunc('week', r.start_date)::date) / 7) % r.interval_weeks = 0)
             or (r.repeat = 'mensal' and extract(day from d.day) =
                 least(extract(day from r.start_date),
                       extract(day from date_trunc('month', d.day) + interval '1 month - 1 day')))
           ))
     )
     -- não cria disparos anteriores à criação/edição do lembrete
     and (d.day + r.time) at time zone v_tz >= r.updated_at - interval '1 minute'
  on conflict (reminder_id, scheduled_for) do nothing;
end $$;

create function app.run_automations(p_user uuid, p_now timestamptz default now()) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform app.generate_charges(p_user, p_now);
  perform app.generate_week(p_user, app.today(p_user, p_now));
  perform app.generate_week(p_user, app.today(p_user, p_now) + 7);
  perform app.materialize_reminders(p_user, p_now);
end $$;

-- ---------- FILA DE NOTIFICAÇÕES -------------------------------------
create function app.notify(p_user uuid, p_key text, p_title text, p_body text, p_url text,
                           p_occ uuid default null) returns void
language sql security definer set search_path = public as $$
  insert into notifications (user_id, dedupe_key, title, body, url, occurrence_id)
  values (p_user, p_key, p_title, p_body, p_url, p_occ)
  on conflict (user_id, dedupe_key) do nothing
$$;

create function app.enqueue_notifications(p_user uuid, p_now timestamptz default now()) returns void
language plpgsql security definer set search_path = public as $$
declare
  pf profiles; r record; v_tz text; v_today date; v_fire timestamptz; v_start timestamptz; v_hour text;
begin
  select * into pf from profiles where user_id = p_user;
  v_tz := app.tz(p_user);
  v_today := app.today(p_user, p_now);

  -- lembretes (inclusive os adiados)
  for r in
    select o.*, cl.name as client_name,
           case when o.status = 'adiado' then o.snoozed_until else o.scheduled_for end as fire_at
      from occurrences o
      join reminders rm on rm.id = o.reminder_id and rm.enabled
      left join clients cl on cl.id = o.client_id
     where o.user_id = p_user and o.status in ('pendente','adiado')
       and case when o.status = 'adiado' then o.snoozed_until else o.scheduled_for end
           between p_now - interval '12 hours' and p_now
       and (o.client_id is null or (cl.active and cl.archived_at is null))
       -- não avisa se o conteúdo daquele dia já foi todo publicado
       and not (rm.kind in ('stories','reels','post') and o.client_id is not null
         and exists (select 1 from contents c where c.client_id = o.client_id and c.type = rm.kind and not c.removed
                       and c.planned_date = (o.scheduled_for at time zone v_tz)::date)
         and not exists (select 1 from contents c where c.client_id = o.client_id and c.type = rm.kind and not c.removed
                       and c.planned_date = (o.scheduled_for at time zone v_tz)::date and c.status <> 'publicado'))
  loop
    perform app.notify(p_user, 'occ:' || r.id || ':' || extract(epoch from r.fire_at)::bigint,
      coalesce(r.client_name, r.title),
      coalesce(nullif(r.message, ''), r.title),
      '/#/lembrete/' || r.id, r.id);
  end loop;

  -- gravações: aviso no dia e aviso antecipado
  if coalesce(pf.notify_recordings, true) then
    for r in
      select g.*, cl.name as client_name from recordings g join clients cl on cl.id = g.client_id
       where g.user_id = p_user and g.status in ('agendada','confirmada')
         and g.date between v_today and v_today + 2 and cl.archived_at is null
    loop
      v_start := (r.date + r.start_time) at time zone v_tz;
      v_hour := to_char(r.start_time, 'FMHH24') || 'h' ||
                case when extract(minute from r.start_time) > 0 then to_char(r.start_time, 'MI') else '' end;
      v_fire := (r.date + coalesce(pf.recording_morning_time, '08:00'::time)) at time zone v_tz;
      if p_now >= v_fire and p_now < v_start then
        perform app.notify(p_user, 'rec-dia:' || r.id || ':' || r.date || r.start_time, 'Gravação agendada',
          'Você tem uma gravação em ' || r.client_name || ' hoje às ' || v_hour || '.', '/#/gravacao/' || r.id);
      end if;
      v_fire := v_start - make_interval(mins => coalesce(pf.recording_lead_minutes, 120));
      if coalesce(pf.recording_lead_minutes, 120) > 0 and p_now >= v_fire and p_now < v_start then
        perform app.notify(p_user, 'rec-antes:' || r.id || ':' || r.date || r.start_time, 'Gravação em breve',
          r.client_name || ': gravação ' || to_char(r.date, 'DD/MM') || ' às ' || v_hour || '.', '/#/gravacao/' || r.id);
      end if;
    end loop;
  end if;

  -- pagamentos: antes do vencimento, no dia e no dia seguinte (atrasado)
  if coalesce(pf.notify_payments, true)
     and p_now >= (v_today + coalesce(pf.payment_notify_time, '09:00'::time)) at time zone v_tz then
    for r in
      select i.id, i.due_date, i.amount - coalesce((select sum(amount) from payments p where p.installment_id = i.id), 0) as remaining,
             cl.name as client_name, ct.billing_mode, ch.kind
        from installments i
        join charges ch on ch.id = i.charge_id and not ch.canceled
        join clients cl on cl.id = ch.client_id
        left join contracts ct on ct.client_id = ch.client_id
       where i.user_id = p_user and cl.archived_at is null
         and i.due_date between v_today - 1 and v_today + coalesce(pf.payment_notice_days, 3)
    loop
      continue when r.remaining <= 0;
      if r.due_date < v_today then
        perform app.notify(p_user, 'pag-atraso:' || r.id || ':' || r.due_date, 'Pagamento atrasado',
          r.client_name || ': ' || app.brl(r.remaining) || ' venceu ontem.', '/#/financeiro/' || r.id);
      elsif r.due_date = v_today then
        perform app.notify(p_user, 'pag-hoje:' || r.id || ':' || r.due_date, 'Pagamento vence hoje',
          r.client_name || ': ' || app.brl(r.remaining) || ' vence hoje.', '/#/financeiro/' || r.id);
      else
        perform app.notify(p_user, 'pag-antes:' || r.id || ':' || r.due_date, 'Pagamento pendente',
          r.client_name || ': pagamento de ' || app.brl(r.remaining) || ' vence em ' || to_char(r.due_date, 'DD/MM') || '.',
          '/#/financeiro/' || r.id);
      end if;
    end loop;
  end if;
end $$;

-- Executada pelo agendador (pg_cron) a cada minuto
create function app.cron_tick(p_now timestamptz default now()) returns void
language plpgsql security definer set search_path = public as $$
declare u record;
begin
  for u in select user_id from profiles loop
    begin
      perform app.run_automations(u.user_id, p_now);
      perform app.enqueue_notifications(u.user_id, p_now);
    exception when others then
      raise warning 'cron_tick falhou para %: %', u.user_id, sqlerrm;
    end;
  end loop;
end $$;

-- ---------- GATILHOS -------------------------------------------------
create function app.t_contract_before() returns trigger language plpgsql security definer set search_path = public as $$
declare p packages;
begin
  if app.restoring() then return new; end if;
  select * into p from packages where id = new.package_id and user_id = new.user_id;
  if p.id is null or p.kind <> 'mensal' then raise exception 'Pacote mensal inválido'; end if;
  if tg_op = 'INSERT' or new.package_id <> old.package_id then
    new.package_name := p.name;
    new.original_price := p.original_price;
  end if;
  if new.billing_mode = 'semanal' and new.weekly_plan = 'manual' then
    if new.weekly_values is null or array_length(new.weekly_values, 1) not between 1 and 5
       or (select sum(x) from unnest(new.weekly_values) x) <> new.negotiated_price then
      raise exception 'A soma das parcelas semanais deve ser igual ao valor negociado';
    end if;
  end if;
  new.billing_from := date_trunc('month', new.billing_from)::date;
  if tg_op = 'UPDATE' and new.active and not old.active then
    new.billing_from := greatest(new.billing_from, date_trunc('month', app.today(new.user_id))::date);
  end if;
  return new;
end $$;
create trigger contract_before before insert or update on public.contracts
  for each row execute function app.t_contract_before();

create function app.t_contract_after() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if app.restoring() then return null; end if;
  if tg_op = 'INSERT' or new.negotiated_price <> old.negotiated_price or new.package_id <> old.package_id then
    insert into price_history (user_id, client_id, package_name, original_price, old_price, new_price)
    values (new.user_id, new.client_id, new.package_name, new.original_price,
            case when tg_op = 'UPDATE' then old.negotiated_price end, new.negotiated_price);
    perform app.log(new.user_id, new.client_id,
      case when tg_op = 'INSERT' then 'Contrato criado: ' else 'Contrato alterado: ' end
      || new.package_name || ' por ' || app.brl(new.negotiated_price));
  end if;
  if tg_op = 'UPDATE' and (new.post_days, new.reel_days, new.story_days, new.package_id, new.active)
       is distinct from (old.post_days, old.reel_days, old.story_days, old.package_id, old.active) then
    -- refaz apenas o que ainda não foi tocado, de amanhã em diante (e hoje, se intocado)
    delete from contents where client_id = new.client_id and source = 'pacote' and status = 'pendente'
      and done_quantity = 0 and not removed and planned_date = origin_date
      and planned_date >= app.today(new.user_id);
  end if;
  perform app.run_automations(new.user_id);
  return null;
end $$;
create trigger contract_after after insert or update on public.contracts
  for each row execute function app.t_contract_after();

create function app.t_client_after() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if app.restoring() then return null; end if;
  if tg_op = 'INSERT' then
    perform app.log(new.user_id, new.id, 'Cliente cadastrado: ' || new.name);
  else
    if new.archived_at is distinct from old.archived_at then
      perform app.log(new.user_id, new.id,
        case when new.archived_at is null then 'Cliente restaurado: ' else 'Cliente arquivado: ' end || new.name);
    else
      perform app.log(new.user_id, new.id, 'Cadastro atualizado: ' || new.name);
    end if;
    -- ao reativar, não cobra retroativamente o período parado
    if (new.active and new.archived_at is null) and (not old.active or old.archived_at is not null) then
      update contracts set billing_from = greatest(billing_from, date_trunc('month', app.today(new.user_id))::date)
       where client_id = new.id;
      perform app.run_automations(new.user_id);
    end if;
  end if;
  return null;
end $$;
create trigger client_after after insert or update on public.clients
  for each row execute function app.t_client_after();

create function app.t_payment_check() returns trigger language plpgsql security definer set search_path = public as $$
declare v_amount numeric; v_paid numeric;
begin
  if app.restoring() then return new; end if;
  select amount into v_amount from installments where id = new.installment_id for update;
  select coalesce(sum(amount), 0) into v_paid from payments where installment_id = new.installment_id and id <> new.id;
  if v_paid + new.amount > v_amount then
    raise exception 'Valor maior que o saldo da parcela (%)', app.brl(v_amount - v_paid);
  end if;
  return new;
end $$;
create trigger payment_check before insert or update on public.payments
  for each row execute function app.t_payment_check();

create function app.t_installment_check() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.amount < coalesce((select sum(amount) from payments where installment_id = new.id), 0) then
    raise exception 'A parcela não pode ficar menor que o valor já recebido';
  end if;
  return new;
end $$;
create trigger installment_check before update on public.installments
  for each row execute function app.t_installment_check();

create function app.t_payment_log() returns trigger language plpgsql security definer set search_path = public as $$
declare v_client uuid; v_name text; p payments;
begin
  if tg_op = 'DELETE' then p := old; else p := new; end if;
  select cl.id, cl.name into v_client, v_name from installments i
    join charges ch on ch.id = i.charge_id join clients cl on cl.id = ch.client_id where i.id = p.installment_id;
  if v_client is not null then
    perform app.log(p.user_id, v_client,
      case when tg_op = 'DELETE' then 'Pagamento estornado: ' else 'Pagamento recebido: ' end
      || app.brl(p.amount) || ' de ' || v_name);
  end if;
  return null;
end $$;
create trigger payment_log after insert or delete on public.payments
  for each row execute function app.t_payment_log();

create function app.t_recording_after() returns trigger language plpgsql security definer set search_path = public as $$
declare v_name text;
begin
  select name into v_name from clients where id = new.client_id;
  if tg_op = 'INSERT' then
    perform app.log(new.user_id, new.client_id, 'Gravação agendada em ' || v_name || ' para ' || to_char(new.date, 'DD/MM'));
  elsif new.status <> old.status then
    perform app.log(new.user_id, new.client_id, 'Gravação ' || new.status || ' · ' || v_name || ' ' || to_char(new.date, 'DD/MM'));
  elsif (new.date, new.start_time) is distinct from (old.date, old.start_time) then
    perform app.log(new.user_id, new.client_id, 'Gravação reagendada para ' || to_char(new.date, 'DD/MM') || ' · ' || v_name);
  end if;
  return null;
end $$;
create trigger recording_after after insert or update on public.recordings
  for each row execute function app.t_recording_after();

create function app.t_content_before() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if app.restoring() then return new; end if;
  if tg_op = 'UPDATE' and new.done_quantity <> old.done_quantity and new.status = old.status then
    if new.done_quantity >= new.quantity then new.status := 'publicado';
    elsif old.status in ('publicado','entregue','concluido') then new.status := 'pendente';
    elsif new.done_quantity > 0 then new.status := 'producao';
    else new.status := 'pendente'; end if;
  elsif tg_op = 'UPDATE' and new.status <> old.status then
    if new.status = 'publicado' then new.done_quantity := new.quantity;
    elsif new.status not in ('concluido','entregue') and old.status = 'publicado' then new.done_quantity := 0;
    end if;
  end if;
  new.done_quantity := least(new.done_quantity, new.quantity);
  if new.status in ('concluido','entregue','publicado') then
    new.completed_date := coalesce(new.completed_date, app.today(new.user_id));
  else new.completed_date := null; end if;
  if new.status in ('entregue','publicado') then new.delivered_at := coalesce(new.delivered_at, now());
  else new.delivered_at := null; end if;
  if new.status = 'publicado' then new.published_at := coalesce(new.published_at, now());
  else new.published_at := null; end if;
  return new;
end $$;
create trigger content_before before insert or update on public.contents
  for each row execute function app.t_content_before();

create function app.t_content_log() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status <> old.status and new.status in ('concluido','entregue','publicado') then
    perform app.log(new.user_id, new.client_id, new.title || ' → ' || new.status || ' · ' ||
      (select name from clients where id = new.client_id));
  end if;
  return null;
end $$;
create trigger content_log after update on public.contents for each row execute function app.t_content_log();

create function app.t_job_before() returns trigger language plpgsql as $$
begin new.total := round(new.hours * new.hourly_rate, 2); return new; end $$;
create trigger job_before before insert or update on public.jobs for each row execute function app.t_job_before();

create function app.t_reminder_before() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if app.restoring() then return new; end if;
  new.updated_at := now();
  if new.repeat = 'nenhuma' and new.date is null then raise exception 'Informe a data do lembrete'; end if;
  if new.repeat = 'semanal' and coalesce(array_length(new.weekdays, 1), 0) = 0 then
    raise exception 'Escolha ao menos um dia da semana'; end if;
  return new;
end $$;
create trigger reminder_before before insert or update on public.reminders
  for each row execute function app.t_reminder_before();

create function app.t_reminder_after() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if app.restoring() then return null; end if;
  if tg_op = 'UPDATE' then
    delete from occurrences where reminder_id = new.id and status = 'pendente' and scheduled_for > now() - interval '1 minute';
    update occurrences set title = new.title, message = new.message, client_id = new.client_id
     where reminder_id = new.id and status in ('pendente','adiado');
  end if;
  perform app.materialize_reminders(new.user_id);
  return null;
end $$;
create trigger reminder_after after insert or update on public.reminders
  for each row execute function app.t_reminder_after();

create function app.t_template_after() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if app.restoring() then return null; end if;
  if tg_op = 'UPDATE' then
    delete from tasks where template_id = new.id and done_at is null and date >= app.today(new.user_id);
  end if;
  perform app.generate_week(new.user_id, app.today(new.user_id));
  return null;
end $$;
create trigger template_after after insert or update on public.task_templates
  for each row execute function app.t_template_after();

-- ---------- VISÃO FINANCEIRA -----------------------------------------
create view public.installment_status with (security_invoker = true) as
select i.id, i.user_id, i.charge_id, i.number, i.due_date, i.amount,
       ch.client_id, ch.kind, ch.competence, ch.description, ch.package_name,
       coalesce(p.paid, 0)::numeric(10,2) as paid,
       (i.amount - coalesce(p.paid, 0))::numeric(10,2) as remaining,
       p.last_paid_at,
       case
         when i.amount - coalesce(p.paid, 0) <= 0 then 'pago'
         when i.due_date < (now() at time zone coalesce(pf.timezone, 'America/Sao_Paulo'))::date then 'atrasado'
         when coalesce(p.paid, 0) > 0 then 'parcial'
         else 'pendente'
       end as status
  from public.installments i
  join public.charges ch on ch.id = i.charge_id and not ch.canceled
  left join public.profiles pf on pf.user_id = i.user_id
  left join lateral (select sum(amount) as paid, max(paid_at) as last_paid_at
                       from public.payments where installment_id = i.id) p on true;

-- ---------- FUNÇÕES CHAMADAS PELO APLICATIVO -------------------------
create function app.uid() returns uuid language plpgsql stable as $$
begin
  if auth.uid() is null then raise exception 'Não autenticado'; end if;
  return auth.uid();
end $$;

create function public.bootstrap(p_timezone text default null) returns void
language plpgsql security definer set search_path = public as $$
declare u uuid := app.uid(); v_tz text;
begin
  select name into v_tz from pg_timezone_names where name = p_timezone;
  insert into profiles (user_id, timezone) values (u, coalesce(v_tz, 'America/Sao_Paulo'))
  on conflict (user_id) do nothing;
  insert into packages (user_id, code, name, kind, original_price, posts_per_week, reels_per_week, stories_per_day)
  values
    (u, 'essencial',     'Essencial',    'mensal', 450, 2, 1, 3),
    (u, 'profissional',  'Profissional', 'mensal', 650, 3, 2, 3),
    (u, 'completo',      'Completo',     'mensal', 800, 3, 3, 3),
    (u, 'videos',        'Captação avulsa · vídeos',           'avulso', 150, 0, 0, 0),
    (u, 'videos_imagens','Captação avulsa · vídeos e imagens', 'avulso', 200, 0, 0, 0)
  on conflict (user_id, code) do nothing;
  perform app.run_automations(u);
end $$;

create function public.generate_week(p_monday date) returns void
language plpgsql security definer set search_path = public as $$
begin
  -- só gera da semana atual em diante (até 8 semanas)
  if p_monday >= date_trunc('week', app.today(app.uid()))::date and p_monday < app.today(app.uid()) + 56 then
    perform app.generate_week(app.uid(), p_monday);
  end if;
end $$;

-- Recalcula as parcelas de uma mensalidade sem pagamentos (após mudar valor ou forma)
create function public.refresh_charge(p_charge uuid) returns void
language plpgsql security definer set search_path = public as $$
declare ch charges; a record;
begin
  select * into ch from charges where id = p_charge and user_id = app.uid() and kind = 'recorrente';
  if ch.id is null then raise exception 'Cobrança não encontrada'; end if;
  if exists (select 1 from payments p join installments i on i.id = p.installment_id where i.charge_id = ch.id) then
    raise exception 'Esta cobrança já tem pagamentos. Use desconto ou valor extra para ajustá-la.';
  end if;
  delete from installments where charge_id = ch.id;
  delete from adjustments where charge_id = ch.id;
  update charges set package_name = c.package_name, description = 'Mensalidade · ' || c.package_name
    from contracts c where charges.id = ch.id and c.client_id = ch.client_id;
  perform app.build_installments(ch.id);
end $$;

-- Desconto ou valor extra em uma cobrança específica
create function public.add_adjustment(p_charge uuid, p_kind text, p_amount numeric, p_description text default null)
returns void language plpgsql security definer set search_path = public as $$
declare ch charges; r record; v_left numeric := round(p_amount, 2); v_cut numeric; v_id uuid;
begin
  select * into ch from charges where id = p_charge and user_id = app.uid();
  if ch.id is null then raise exception 'Cobrança não encontrada'; end if;
  if p_amount is null or p_amount <= 0 or p_kind not in ('desconto','extra') then raise exception 'Valor inválido'; end if;

  if p_kind = 'desconto' then
    for r in select i.id, i.amount - coalesce((select sum(amount) from payments where installment_id = i.id), 0) as open
               from installments i where i.charge_id = ch.id order by i.number desc loop
      exit when v_left <= 0;
      v_cut := least(v_left, r.open);
      update installments set amount = amount - v_cut where id = r.id;
      v_left := v_left - v_cut;
    end loop;
    if v_left > 0 then raise exception 'Desconto maior que o saldo em aberto'; end if;
  else
    select i.id into v_id from installments i
     where i.charge_id = ch.id
       and i.amount > coalesce((select sum(amount) from payments where installment_id = i.id), 0)
     order by i.number desc limit 1;
    if v_id is null then
      insert into installments (user_id, charge_id, number, due_date, amount)
      select ch.user_id, ch.id, coalesce(max(number), 0) + 1, app.today(ch.user_id), v_left
        from installments where charge_id = ch.id;
    else
      update installments set amount = amount + v_left where id = v_id;
    end if;
  end if;
  insert into adjustments (user_id, charge_id, kind, amount, description)
  values (ch.user_id, ch.id, p_kind, p_amount, p_description);
end $$;

-- Cobrança pontual (fora do pacote)
create function public.create_extra_charge(p_client uuid, p_description text, p_amount numeric, p_due date)
returns uuid language plpgsql security definer set search_path = public as $$
declare u uuid := app.uid(); v_id uuid;
begin
  if not exists (select 1 from clients where id = p_client and user_id = u) then raise exception 'Cliente não encontrado'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'Valor inválido'; end if;
  insert into charges (user_id, client_id, kind, competence, description, package_name)
  values (u, p_client, 'extra', date_trunc('month', p_due)::date, p_description, 'Extra') returning id into v_id;
  insert into installments (user_id, charge_id, number, due_date, amount) values (u, v_id, 1, p_due, p_amount);
  return v_id;
end $$;

-- Captação avulsa: registra o serviço, a cobrança e (opcionalmente) a agenda
create function public.create_job(p_client uuid, p_type text, p_hours numeric, p_rate numeric, p_date date,
                                  p_due date, p_notes text default null, p_start time default null, p_end time default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare u uuid := app.uid(); v_job uuid; v_charge uuid; v_total numeric := round(p_hours * p_rate, 2);
  v_label text := case when p_type = 'videos' then 'vídeos' else 'vídeos e imagens' end;
begin
  if not exists (select 1 from clients where id = p_client and user_id = u) then raise exception 'Cliente não encontrado'; end if;
  insert into charges (user_id, client_id, kind, competence, description, package_name)
  values (u, p_client, 'avulso', date_trunc('month', p_due)::date,
          'Captação avulsa · ' || v_label || ' (' || trim(trailing '.' from to_char(p_hours, 'FM990.99')) || 'h)', 'Captação avulsa')
  returning id into v_charge;
  insert into installments (user_id, charge_id, number, due_date, amount) values (u, v_charge, 1, p_due, v_total);
  insert into jobs (user_id, client_id, capture_type, hours, hourly_rate, date, notes, charge_id)
  values (u, p_client, p_type, p_hours, p_rate, p_date, p_notes, v_charge) returning id into v_job;
  if p_start is not null and p_end is not null then
    insert into recordings (user_id, client_id, job_id, date, start_time, end_time, type, notes, address)
    select u, p_client, v_job, p_date, p_start, p_end, 'Captação avulsa · ' || v_label, p_notes, address
      from clients where id = p_client;
  end if;
  return v_job;
end $$;

-- Concluir / adiar / cancelar / reabrir um lembrete
create function public.occurrence_action(p_id uuid, p_action text, p_minutes int default 60) returns void
language plpgsql security definer set search_path = public as $$
declare o occurrences;
begin
  select * into o from occurrences where id = p_id and user_id = app.uid();
  if o.id is null then raise exception 'Tarefa não encontrada'; end if;
  if p_action = 'concluir' then
    update occurrences set status = 'concluido', done_at = now(), snoozed_until = null where id = p_id;
    perform app.log(o.user_id, o.client_id, 'Lembrete concluído: ' || o.title);
    -- lembrete de publicação conclui também o conteúdo previsto para o dia
    update contents c set status = 'publicado'
      from reminders r
     where r.id = o.reminder_id and r.kind in ('stories','reels','post')
       and c.client_id = o.client_id and c.type = r.kind and not c.removed and c.status <> 'publicado'
       and c.planned_date = (o.scheduled_for at time zone app.tz(o.user_id))::date;
  elsif p_action = 'adiar' then
    update occurrences set status = 'adiado', done_at = null,
      snoozed_until = date_trunc('minute', now()) + make_interval(mins => greatest(p_minutes, 5)) where id = p_id;
  elsif p_action = 'cancelar' then
    update occurrences set status = 'cancelado', snoozed_until = null where id = p_id;
  elsif p_action = 'reabrir' then
    update occurrences set status = 'pendente', done_at = null, snoozed_until = null where id = p_id;
  else
    raise exception 'Ação inválida';
  end if;
  update notifications set read_at = coalesce(read_at, now()) where occurrence_id = p_id;
end $$;

-- Usada apenas pela função de envio (chave secreta)
create function public.claim_notifications(p_limit int default 50) returns setof public.notifications
language sql security definer set search_path = public as $$
  update notifications n set claimed_at = now(), attempts = n.attempts + 1
   where n.id in (select id from notifications
                   where sent_at is null and attempts < 5 and created_at > now() - interval '24 hours'
                     and (claimed_at is null or claimed_at < now() - interval '2 minutes')
                   order by created_at limit p_limit for update skip locked)
  returning n.*
$$;

-- Restauração de backup (JSON exportado pelo próprio app). Não apaga nada existente.
create function public.restore_backup(p_data jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u uuid := app.uid(); t text; v_rows jsonb; v_n int; v_result jsonb := '{}';
begin
  perform set_config('app.restoring', '1', true);
  if not exists (select 1 from contracts where user_id = u)
     and not exists (select 1 from recordings where user_id = u)
     and jsonb_array_length(coalesce(p_data->'packages', '[]')) > 0 then
    delete from packages where user_id = u;
  end if;
  foreach t in array array['packages','clients','contracts','price_history','charges','installments','adjustments',
      'payments','jobs','recordings','contents','task_templates','tasks','reminders','occurrences','activity_log'] loop
    select coalesce(jsonb_agg(e || jsonb_build_object('user_id', u)), '[]') into v_rows
      from jsonb_array_elements(coalesce(p_data->t, '[]')) e;
    execute format('insert into public.%I select * from jsonb_populate_recordset(null::public.%I, $1) on conflict do nothing', t, t)
      using v_rows;
    get diagnostics v_n = row_count;
    v_result := v_result || jsonb_build_object(t, v_n);
  end loop;
  perform set_config('app.restoring', '', true);
  return v_result;
end $$;

-- ---------- SEGURANÇA ------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['profiles','packages','clients','contracts','price_history','charges','installments',
    'adjustments','payments','jobs','recordings','contents','task_templates','tasks','reminders','occurrences',
    'notifications','push_subscriptions','activity_log'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('create policy own_rows on public.%I for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
  end loop;
end $$;
-- históricos: o app só lê (quem escreve são os gatilhos)
revoke insert, update, delete on public.price_history, public.activity_log, public.occurrences from authenticated;
revoke insert, delete on public.notifications from authenticated;
revoke all on public.installment_status from anon;
grant select on public.installment_status to authenticated, service_role;

revoke all on schema app from public, anon, authenticated;
revoke execute on all functions in schema app from public, anon, authenticated;
revoke execute on all functions in schema public from public, anon;
grant execute on function public.bootstrap(text), public.generate_week(date), public.refresh_charge(uuid),
  public.add_adjustment(uuid, text, numeric, text), public.create_extra_charge(uuid, text, numeric, date),
  public.create_job(uuid, text, numeric, numeric, date, date, text, time, time),
  public.occurrence_action(uuid, text, int), public.restore_backup(jsonb) to authenticated;
revoke execute on function public.claim_notifications(int) from authenticated;
grant execute on function public.claim_notifications(int) to service_role;
