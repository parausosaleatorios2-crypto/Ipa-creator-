import { Link, useNavigate } from 'react-router-dom';
import { addDays, format, parseISO } from 'date-fns';
import { UserPlus, Video, FilePlus2, BellPlus, HandCoins, CalendarClock, Users, Clapperboard, AlertTriangle, CheckCircle2, ArrowRight, Send, PackageCheck } from 'lucide-react';
import { supabase, must } from '@/lib/supabase';
import { useAsync } from '@/hooks/useAsync';
import { useAuth } from '@/hooks/useAuth';
import { money, todayIso, iso, weekStart, fmtDate, hhmm, fmtLong, cap, RECORDING_STATUS, CONTENT_TYPES } from '@/lib/format';
import { summarize } from '@/lib/finance';
import { occursOn } from '@/lib/schedule';
import type { Activity, Content, Delivery, InstallmentRow, Invoice, Payment, Recording, Reminder, Task } from '@/lib/types';
import { Badge, Card, Checkbox, Empty, ErrorBox, Progress, Ring, Spinner, Stat } from '@/components/ui';
import { InstallmentLine } from '@/components/forms/FinanceForms';

async function load() {
  const today = todayIso();
  const monthStart = today.slice(0, 8) + '01';
  const nextMonth = iso(new Date(+today.slice(0, 4), +today.slice(5, 7), 1));
  const in7 = iso(addDays(new Date(), 7));
  const ws = weekStart();
  const [clients, recs, monthRecs, tasks, contents, deliveries, inst, invoices, payments, reminders, activity] = await Promise.all([
    supabase.from('clients').select('id,name').eq('status', 'ativo').then(must),
    supabase.from('recordings').select('*').gte('recording_date', today).lte('recording_date', in7).neq('status', 'cancelada').order('recording_date').order('start_time').then(must),
    supabase.from('recordings').select('id,status').gte('recording_date', monthStart).lt('recording_date', nextMonth).then(must),
    supabase.from('tasks').select('*').eq('week_start', ws).order('position').then(must),
    supabase.from('contents').select('*').neq('status', 'publicado').then(must),
    supabase.from('deliveries').select('*').eq('status', 'pendente').order('due_date').then(must),
    supabase.from('installments_status').select('*').or(`due_date.gte.${monthStart},status.eq.atrasado,status.eq.parcial`).order('due_date').then(must),
    supabase.from('invoices').select('*, contracts(package_name), clients(name)').gte('competence', monthStart).lt('competence', nextMonth).then(must),
    supabase.from('payments').select('*').gte('paid_at', monthStart).lt('paid_at', nextMonth).then(must),
    supabase.from('reminders').select('*').eq('active', true).then(must),
    supabase.from('activity_log').select('*').order('created_at', { ascending: false }).limit(8).then(must),
  ]);
  type InvJoin = Invoice & { contracts: { package_name: string } | null; clients: { name: string } | null };
  const invs = (invoices as InvJoin[]).map((v) => ({ ...v, package_name: v.contracts?.package_name, client_name: v.clients?.name }));
  const fin = summarize(invs, inst as InstallmentRow[], payments as Payment[], monthStart, iso(addDays(parseISO(nextMonth), -1)), today);
  return {
    clients: clients as { id: string; name: string }[], recs: recs as Recording[], monthRecs: monthRecs as Pick<Recording, 'id' | 'status'>[],
    tasks: tasks as Task[], contents: contents as Content[], deliveries: deliveries as Delivery[], inst: inst as InstallmentRow[], fin,
    reminders: reminders as Reminder[], activity: activity as Activity[], today, ws,
  };
}

export default function Dashboard() {
  const { profile } = useAuth();
  const nav = useNavigate();
  const { data, error, loading, reload, setData } = useAsync(load, []);
  if (loading && !data) return <Spinner className="py-24" />;
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (!data) return null;

  const { today } = data;
  const name = (id: string | null) => data.clients.find((c) => c.id === id)?.name ?? 'Geral';
  const todayRecs = data.recs.filter((r) => r.recording_date === today);
  const upcoming = data.recs.filter((r) => r.recording_date > today).slice(0, 5);
  const todayWd = new Date().getDay();
  const todayRoutineDay = todayWd === 0 ? 7 : todayWd;
  const todayReminders = data.reminders.filter((r) => occursOn(r, today, todayWd)).sort((a, b) => a.remind_time.localeCompare(b.remind_time));
  const tasksToday = data.tasks.filter((t) => t.weekday === todayRoutineDay);
  const priority = [...tasksToday.filter((t) => !t.done && t.priority), ...tasksToday.filter((t) => !t.done && !t.priority)].slice(0, 6);
  const pendingTasks = data.tasks.filter((t) => !t.done).length;
  const toPublish = data.contents.filter((c) => ['concluido', 'entregue'].includes(c.status) || (c.due_date && c.due_date <= today && c.status !== 'pendente'));
  const awaitingDelivery = data.deliveries.length + data.contents.filter((c) => c.status === 'concluido').length;
  const doneThisMonth = data.monthRecs.filter((r) => r.status === 'realizada').length;
  const dueSoon = data.inst.filter((i) => i.status !== 'pago' && i.due_date >= today && i.due_date <= iso(addDays(new Date(), 10))).slice(0, 5);
  const overdue = data.inst.filter((i) => i.status === 'atrasado');
  const weekDone = data.tasks.filter((t) => t.done).length;

  async function toggleTask(t: Task) {
    setData((d) => d && { ...d, tasks: d.tasks.map((x) => (x.id === t.id ? { ...x, done: !x.done } : x)) });
    await supabase.from('tasks').update({ done: !t.done }).eq('id', t.id);
  }

  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite';
  const shortcuts = [
    { label: 'Novo cliente', icon: UserPlus, to: '/clientes?novo=1' },
    { label: 'Nova gravação', icon: Video, to: '/agenda?novo=1' },
    { label: 'Novo conteúdo', icon: FilePlus2, to: '/producao?novo=1' },
    { label: 'Novo lembrete', icon: BellPlus, to: '/lembretes?novo=1' },
    { label: 'Registrar pagamento', icon: HandCoins, to: '/financeiro?pagar=1' },
  ];

  return (
    <div className="space-y-6">
      {/* Hero */}
      <section className="noise relative overflow-hidden rounded-[32px] bg-gradient-to-br from-[#1F231F] via-[#161917] to-[#111312] p-6 ring-1 ring-white/[0.07] sm:p-8 animate-rise">
        <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-lime/20 blur-3xl" />
        <div className="grid-bg pointer-events-none absolute inset-0 opacity-40 [mask-image:linear-gradient(to_left,black,transparent_70%)]" />
        <div className="relative flex flex-wrap items-end justify-between gap-6">
          <div>
            <div className="text-[12px] font-semibold uppercase tracking-[0.2em] text-lime/80">{cap(fmtLong(today))}</div>
            <h1 className="mt-2 font-display text-[34px] font-semibold leading-[1.02] text-white sm:text-[46px]">
              {greet},<br /><span className="font-serif text-[40px] font-normal italic text-gradient animate-shimmer sm:text-[54px]">{profile?.full_name?.split(' ')[0] ?? 'criador'}</span>
            </h1>
            <p className="mt-3 max-w-md text-sm text-mist/60">
              {todayRecs.length ? `${todayRecs.length} gravação(ões) hoje · ` : ''}{priority.length ? `${priority.length} tarefa(s) para fazer hoje` : 'Tudo em dia por aqui ✨'}
            </p>
          </div>
          <div className="flex gap-6">
            <div><div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-mist/45">Recebido no mês</div>
              <div className="mt-1 font-display text-3xl font-semibold tabular-nums text-white">{money(data.fin.recebido)}</div></div>
            <div className="hidden sm:block"><div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-mist/45">Semana</div>
              <div className="mt-1 font-display text-3xl font-semibold tabular-nums text-lime">{data.tasks.length ? Math.round((weekDone / data.tasks.length) * 100) : 0}%</div></div>
          </div>
        </div>
      </section>

      {/* Atalhos */}
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:grid sm:grid-cols-5 sm:px-0">
        {shortcuts.map((s) => (
          <Link key={s.label} to={s.to} className="glass flex shrink-0 items-center gap-2.5 rounded-full py-2 pl-2 pr-4 text-sm font-semibold text-white ring-1 ring-white/[0.07] transition duration-200 hover:-translate-y-0.5 hover:ring-lime/50">
            <span className="grid h-9 w-9 place-items-center rounded-full bg-lime text-graphite"><s.icon className="h-4 w-4" strokeWidth={2.4} /></span>{s.label}
          </Link>
        ))}
      </div>

      {/* Indicadores */}
      <div className="stagger grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Faturamento do mês" value={money(data.fin.faturamento)} hint={`Recebido ${money(data.fin.recebido)}`} accent onClick={() => nav('/financeiro')} />
        <Stat label="Clientes ativos" value={data.clients.length} icon={<Users className="h-4 w-4" />} onClick={() => nav('/clientes')} />
        <Stat label="Gravações hoje" value={todayRecs.length} hint={`${upcoming.length} nos próximos dias`} icon={<CalendarClock className="h-4 w-4" />} onClick={() => nav('/agenda')} />
        <Stat label="Tarefas pendentes" value={pendingTasks} hint="nesta semana" icon={<CheckCircle2 className="h-4 w-4" />} onClick={() => nav('/rotina')} />
        <Stat label="Para publicar" value={toPublish.length} icon={<Send className="h-4 w-4" />} onClick={() => nav('/producao')} />
        <Stat label="Aguardando entrega" value={awaitingDelivery} icon={<PackageCheck className="h-4 w-4" />} onClick={() => nav('/producao?aba=entregas')} />
        <Stat label="Gravações no mês" value={doneThisMonth} hint="realizadas" icon={<Clapperboard className="h-4 w-4" />} onClick={() => nav('/relatorios')} />
        <Stat label="Pagamentos atrasados" value={money(data.fin.atrasado)} hint={`${overdue.length} parcela(s) · pendente ${money(data.fin.pendente)}`}
          icon={<AlertTriangle className={`h-4 w-4 ${overdue.length ? 'text-red-300' : ''}`} />} onClick={() => nav('/financeiro?status=atrasado')} />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {/* Agenda do dia */}
        <Card title="Agenda do dia" action={<Link to="/agenda" className="text-xs text-lime">Ver agenda</Link>} className="lg:col-span-2">
          {todayRecs.length === 0 && todayReminders.length === 0 ? <Empty title="Dia livre" text="Nenhuma gravação ou lembrete para hoje." /> : (
            <div className="divide-y divide-white/[0.06]">
              {[
                ...todayRecs.map((r) => ({ time: hhmm(r.start_time), key: r.id, node: (
                  <Link to={`/agenda?data=${r.recording_date}&abrir=${r.id}`} className="flex flex-1 items-center justify-between gap-2">
                    <div><div className="font-medium text-white">Gravação · {name(r.client_id)}</div><div className="text-xs text-mist/50">{r.recording_type}{r.end_time ? ` · até ${hhmm(r.end_time)}` : ''}{r.address ? ` · ${r.address}` : ''}</div></div>
                    <Badge tone={RECORDING_STATUS[r.status].tone}>{RECORDING_STATUS[r.status].label}</Badge>
                  </Link>) })),
                ...todayReminders.map((r) => ({ time: hhmm(r.remind_time), key: r.id, node: (
                  <Link to="/lembretes" className="flex-1"><div className="font-medium text-white">{r.title}</div><div className="text-xs text-mist/50">{name(r.client_id)}</div></Link>) })),
              ].sort((a, b) => a.time.localeCompare(b.time)).map((it) => (
                <div key={it.key} className="flex items-center gap-4 py-3">
                  <div className="w-12 font-display text-sm font-semibold tabular-nums text-lime">{it.time}</div>{it.node}
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Progresso semanal */}
        <Card title="Progresso semanal" action={<Link to="/rotina" className="text-xs text-lime">Rotina</Link>}>
          <div className="flex items-center gap-4">
            <Ring value={weekDone} max={data.tasks.length} size={84} />
            <div className="text-sm"><div className="text-white"><b>{weekDone}</b> de {data.tasks.length} tarefas</div>
              <div className="mt-1 text-mist/50">{data.tasks.length - weekDone} pendentes nesta semana</div></div>
          </div>
          <div className="mt-4 grid grid-cols-7 gap-1.5">
            {['S', 'T', 'Q', 'Q', 'S', 'S', 'D'].map((l, i) => {
              const dayT = data.tasks.filter((t) => t.weekday === i + 1); const d = dayT.filter((t) => t.done).length;
              return (
                <div key={i} className="text-center">
                  <div className="mx-auto flex h-14 w-full items-end overflow-hidden rounded-lg bg-white/5">
                    <div className={`w-full ${i + 1 === todayRoutineDay ? 'bg-lime' : 'bg-lime/40'}`} style={{ height: dayT.length ? `${(d / dayT.length) * 100}%` : 0 }} />
                  </div>
                  <div className={`mt-1 text-[10px] ${i + 1 === todayRoutineDay ? 'font-bold text-lime' : 'text-mist/45'}`}>{l}</div>
                </div>
              );
            })}
          </div>
        </Card>

        {/* Tarefas prioritárias */}
        <Card title="Tarefas de hoje" action={<Link to="/rotina" className="text-xs text-lime">Todas</Link>}>
          {priority.length === 0 ? <Empty title={tasksToday.length ? 'Tudo feito hoje! 🎉' : 'Sem tarefas hoje'} text={tasksToday.length ? undefined : 'Gere a rotina sugerida na Rotina da Semana.'} /> : (
            <div className="space-y-1">
              {priority.map((t) => (
                <div key={t.id} className="flex items-center gap-3 rounded-xl px-1 py-2">
                  <Checkbox checked={t.done} onChange={() => toggleTask(t)} />
                  <div className="min-w-0 flex-1"><div className="truncate text-sm text-white">{t.title}</div><div className="truncate text-xs text-mist/45">{name(t.client_id)}</div></div>
                  {t.priority && <Badge tone="lime">Prioridade</Badge>}
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Próximos compromissos */}
        <Card title="Próximas gravações">
          {upcoming.length === 0 ? <Empty title="Nada agendado" text="Nenhuma gravação nos próximos 7 dias." /> : (
            <div className="space-y-2">
              {upcoming.map((r) => (
                <Link key={r.id} to={`/agenda?data=${r.recording_date}&abrir=${r.id}`} className="flex items-center gap-3 rounded-xl bg-white/[0.03] p-3 ring-1 ring-white/[0.05] hover:ring-lime/40">
                  <div className="w-11 text-center"><div className="font-display text-lg font-semibold leading-none text-white">{fmtDate(r.recording_date, 'dd')}</div><div className="text-[10px] uppercase text-mist/50">{fmtDate(r.recording_date, 'EEE')}</div></div>
                  <div className="min-w-0 flex-1"><div className="truncate text-sm font-medium text-white">{name(r.client_id)}</div><div className="text-xs text-mist/50">{hhmm(r.start_time)} · {r.recording_type}</div></div>
                </Link>
              ))}
            </div>
          )}
        </Card>

        {/* Próximos vencimentos */}
        <Card title="Próximos vencimentos" action={<Link to="/financeiro" className="text-xs text-lime">Financeiro</Link>}>
          {overdue.length > 0 && (
            <Link to="/financeiro?status=atrasado" className="mb-2 flex items-center justify-between rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-200 ring-1 ring-red-500/20">
              <span>{overdue.length} pagamento(s) atrasado(s)</span><ArrowRight className="h-4 w-4" />
            </Link>
          )}
          {dueSoon.length === 0 ? <Empty title="Sem vencimentos" text="Nada vence nos próximos 10 dias." /> :
            <div className="divide-y divide-white/[0.06]">{dueSoon.map((i) => <InstallmentLine key={i.id} i={i} />)}</div>}
        </Card>

        {/* Resumo financeiro */}
        <Card title="Resumo financeiro do mês" className="lg:col-span-2">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {[['Previsto', data.fin.previsto], ['Recebido', data.fin.recebido], ['A receber', data.fin.pendente], ['Atrasado', data.fin.atrasado]].map(([l, v]) => (
              <div key={l as string}><div className="text-xs text-mist/50">{l}</div><div className={`font-display text-lg font-semibold tabular-nums ${l === 'Atrasado' && Number(v) > 0 ? 'text-red-300' : l === 'Recebido' ? 'text-lime' : 'text-white'}`}>{money(v as number)}</div></div>
            ))}
          </div>
          <Progress className="mt-4" value={data.fin.recebido} max={data.fin.previsto} />
          <div className="mt-1.5 text-xs text-mist/45">{data.fin.previsto ? Math.round((data.fin.recebido / data.fin.previsto) * 100) : 0}% do previsto já recebido</div>
        </Card>

        {/* Conteúdos para publicar */}
        <Card title="Para publicar" action={<Link to="/producao" className="text-xs text-lime">Produção</Link>}>
          {toPublish.length === 0 ? <Empty title="Nada pendente" /> : (
            <div className="space-y-2">{toPublish.slice(0, 5).map((c) => (
              <Link key={c.id} to="/producao" className="flex items-center justify-between gap-2 text-sm">
                <span className="truncate text-white">{CONTENT_TYPES[c.content_type]} · {name(c.client_id)}</span>
                <span className="shrink-0 text-xs text-mist/50">{c.due_date ? fmtDate(c.due_date, 'dd/MM') : ''}</span>
              </Link>))}</div>
          )}
        </Card>

        {/* Atividades recentes */}
        <Card title="Atividades recentes" className="lg:col-span-2">
          {data.activity.length === 0 ? <Empty title="Nenhuma atividade ainda" /> : (
            <div className="space-y-2.5">
              {data.activity.map((a) => (
                <div key={a.id} className="flex items-start gap-3 text-sm">
                  <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-lime" />
                  <div className="flex-1 text-mist/80"><span className="text-white">{a.summary}</span> <span className="text-mist/45">· {a.action}</span></div>
                  <span className="shrink-0 text-xs text-mist/40">{format(new Date(a.created_at), 'dd/MM HH:mm')}</span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
