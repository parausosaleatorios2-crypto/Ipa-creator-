import { CurrencyNote } from '@/components/CurrencyNote';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { addDays, parseISO, subMonths } from 'date-fns';
import { UserPlus, BellPlus, HandCoins, ChevronRight, Check, Users, Wallet, Send, Clapperboard, Camera, Sparkles } from 'lucide-react';
import clsx from 'clsx';
import { supabase, must } from '@/lib/supabase';
import { useAsync, notifyDataChanged } from '@/hooks/useAsync';
import { useAuth } from '@/hooks/useAuth';
import { money, todayIso, iso, fmtDate, hhmm, fmtLong, cap, weekStart, weekDates } from '@/lib/format';
import { occursOn } from '@/lib/schedule';
import type { InstallmentRow, Payment, Recording, Reminder, Task } from '@/lib/types';
import { Button, Card, CountUp, Empty, ErrorBox, Ring, Spinner, Stat, useToast } from '@/components/ui';
import { CaptureModal } from '@/components/forms/FinanceForms';
import { celebrateAllDone, resetAllDone } from '@/lib/localReminders';
import { BarChart } from '@/components/Charts';
import { POST_KINDS } from '@/components/forms/OpsForms';

async function load() {
  const today = todayIso();
  const monthStart = today.slice(0, 8) + '01';
  const nextMonth = iso(new Date(+today.slice(0, 4), +today.slice(5, 7), 1));
  const histFrom = iso(subMonths(parseISO(monthStart), 5));
  const ws = weekStart();
  const [clients, recs, reminders, inst, payments, hist, histPay, monthRecs, tasks, invoices] = await Promise.all([
    supabase.from('clients').select('id,name,status').then(must),
    supabase.from('recordings').select('*').gte('recording_date', today).lte('recording_date', iso(addDays(new Date(), 7)))
      .in('status', ['agendada', 'confirmada']).order('recording_date').order('start_time').limit(5).then(must),
    supabase.from('reminders').select('*').eq('active', true).order('remind_time').then(must),
    supabase.from('installments_status').select('*').or(`and(due_date.gte.${monthStart},due_date.lt.${nextMonth}),status.eq.atrasado`).then(must),
    supabase.from('payments').select('amount,paid_at').gte('paid_at', monthStart).lt('paid_at', nextMonth).then(must),
    supabase.from('installments').select('due_date,amount').gte('due_date', histFrom).lt('due_date', nextMonth).then(must),
    supabase.from('payments').select('paid_at,amount').gte('paid_at', histFrom).lt('paid_at', nextMonth).then(must),
    supabase.from('recordings').select('id,status').gte('recording_date', monthStart).lt('recording_date', nextMonth).then(must),
    supabase.from('tasks').select('id,done').eq('week_start', ws).then(must),
    supabase.from('invoices').select('total').eq('competence', monthStart).is('canceled_at', null).then(must),
  ]);
  const months = Array.from({ length: 6 }, (_, k) => iso(subMonths(parseISO(monthStart), 5 - k)).slice(0, 7));
  const chart = months.map((m) => ({
    label: fmtDate(m + '-01', 'MMM'),
    a: (hist as { due_date: string; amount: number }[]).filter((h) => h.due_date.startsWith(m)).reduce((s, h) => s + Number(h.amount), 0),
    b: (histPay as { paid_at: string; amount: number }[]).filter((h) => h.paid_at.startsWith(m)).reduce((s, h) => s + Number(h.amount), 0),
  }));
  // postagens previstas na semana (pelos lembretes)
  const days = weekDates(ws);
  const weekPosts = (reminders as Reminder[]).filter((r) => ['publicar_stories', 'publicar_reels', 'publicar_posts'].includes(r.reminder_type))
    .reduce((s, r) => s + days.filter((d) => occursOn(r, d, parseISO(d).getDay())).length, 0);
  return { clients: clients as { id: string; name: string; status: string }[], recs: recs as Recording[], reminders: reminders as Reminder[],
    inst: inst as InstallmentRow[], payments: payments as Pick<Payment, 'amount' | 'paid_at'>[], today, chart, weekPosts,
    monthRecs: monthRecs as Pick<Recording, 'id' | 'status'>[], tasks: tasks as Pick<Task, 'id' | 'done'>[],
    billed: sumCents((invoices as { total: number }[]).map((v) => v.total)) };
}

/** Marcações "já postei" de hoje — salvas na conta (Supabase). */
function usePostChecks(today: string) {
  const [done, setDone] = useState<string[]>([]);
  useEffect(() => {
    supabase.from('post_checks').select('reminder_id').eq('check_date', today)
      .then(({ data }) => setDone((data ?? []).map((d) => d.reminder_id as string)));
  }, [today]);
  const toggle = async (id: string) => {
    const on = done.includes(id);
    setDone((d) => (on ? d.filter((x) => x !== id) : [...d, id]));
    const { error } = on
      ? await supabase.from('post_checks').delete().eq('reminder_id', id).eq('check_date', today)
      : await supabase.from('post_checks').upsert({ reminder_id: id, check_date: today }, { onConflict: 'reminder_id,check_date' });
    if (error) setDone((d) => (on ? [...d, id] : d.filter((x) => x !== id)));
    else notifyDataChanged(); // reagenda as notificações (pula o que já foi postado)
    return !error && !on;
  };
  return [done, toggle] as const;
}

/** Soma em centavos (evita 0,1 + 0,2 = 0,30000000000000004). */
const sumCents = (a: (number | string)[]) => a.reduce<number>((t, v) => t + Math.round(Number(v) * 100), 0) / 100;

export default function Dashboard() {
  const { profile } = useAuth();
  const nav = useNavigate();
  const { data, error, loading, reload } = useAsync(load, []);
  const [done, toggle] = usePostChecks(todayIso());
  const [capture, setCapture] = useState(false);
  const toast = useToast();
  if (loading && !data) return <Spinner className="py-24" />;
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (!data) return null;

  const name = (id: string | null) => data.clients.find((c) => c.id === id)?.name ?? 'Geral';
  const wd = new Date().getDay();
  const postsToday = data.reminders.filter((r) => occursOn(r, data.today, wd) && POST_KINDS.some((k) => k.type === r.reminder_type));
  const pending = postsToday.filter((r) => !done.includes(r.id)).length;
  const received = sumCents(data.payments.map((p) => p.amount));
  const toReceive = data.inst.filter((i) => i.status !== 'pago' && i.status !== 'atrasado').reduce((s, i) => s + Number(i.balance), 0);
  const late = data.inst.filter((i) => i.status === 'atrasado').reduce((s, i) => s + Number(i.balance), 0);
  const activeClients = data.clients.filter((c) => c.status === 'ativo').length;
  const billed = data.billed;
  const weekDone = data.tasks.filter((t) => t.done).length;
  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite';
  const kind = (t: string) => POST_KINDS.find((k) => k.type === t)!;

  return (
    <div className="space-y-5">
      {/* Saudação */}
      <section className="noise relative overflow-hidden rounded-[32px] bg-gradient-to-br from-hero1 via-hero2 to-canvas p-6 ring-1 ring-white/[0.07] animate-rise sm:p-8">
        <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-lime/20 blur-3xl" />
        <div className="relative">
          <div className="text-[12px] font-semibold uppercase tracking-[0.2em] text-lime/80">{cap(fmtLong(data.today))}</div>
          <h1 className="mt-2 font-display text-[34px] font-semibold leading-[1.02] text-white sm:text-[46px]">
            {greet}, <span className="font-bold text-lime">{profile?.full_name?.trim().split(' ')[0] || 'criador'}</span>!
          </h1>
          <p className="mt-3 text-[15px] text-mist/70">
            {postsToday.length === 0 ? 'Nenhuma postagem marcada para hoje.' : pending === 0 ? 'Todas as postagens de hoje feitas! 🎉' : pending === 1 ? 'Falta 1 postagem hoje.' : `Faltam ${pending} postagens hoje.`}
          </p>
        </div>
      </section>

      {/* Ações rápidas — Captação avulsa em destaque */}
      <button onClick={() => setCapture(true)}
        className="noise lime-gradient relative flex w-full items-center gap-4 overflow-hidden rounded-[28px] p-4 text-left text-graphite shadow-glow ring-1 ring-lime/60 animate-rise sm:p-5">
        <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-graphite text-lime"><Camera className="h-7 w-7" strokeWidth={2.2} /></span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5 font-display text-xl font-semibold">Captação avulsa <Sparkles className="h-4 w-4" /></span>
          <span className="block text-sm text-graphite/70">Registrar horas, valor e já colocar na agenda</span>
        </span>
        <ChevronRight className="h-6 w-6 shrink-0" />
      </button>
      <div className="grid grid-cols-3 gap-2">
        {[
          { label: 'Novo cliente', icon: UserPlus, to: '/clientes?novo=1' },
          { label: 'Novo lembrete', icon: BellPlus, to: '/lembretes?novo=1' },
          { label: 'Recebi pagamento', icon: HandCoins, to: '/financeiro?pagar=1' },
        ].map((s) => (
          <Link key={s.label} to={s.to} className="press glass flex flex-col items-center gap-2 rounded-3xl px-2 py-3 text-center text-[12px] font-semibold leading-tight text-white ring-1 ring-white/[0.07]">
            <span className="grid h-10 w-10 place-items-center rounded-full bg-lime text-graphite"><s.icon className="h-[18px] w-[18px]" strokeWidth={2.4} /></span>
            {s.label}
          </Link>
        ))}
      </div>

      {/* Painel */}
      <div className="flex items-end justify-between pt-1">
        <h2 className="font-display text-[22px] font-semibold text-white">Painel</h2>
        <Link to="/relatorios" className="text-xs font-semibold text-lime">Relatórios</Link>
      </div>
      <div className="stagger grid grid-cols-2 gap-3">
        <Stat label="Faturamento do mês" accent icon={<Wallet className="h-4 w-4" />} onClick={() => nav('/financeiro')}
          value={<CountUp value={billed} format={(n) => money(n)} />} hint="trabalhos registrados" />
        <Stat label="Total recebido" icon={<HandCoins className="h-4 w-4" />} onClick={() => nav('/financeiro')}
          value={<CountUp value={received} format={(n) => money(n)} />} hint={billed > 0 ? `${Math.round((received / billed) * 100)}% do faturamento` : 'pago pelos clientes'} />
      </div>
          <CurrencyNote className="-mt-1 px-1" />
      <div className="stagger grid grid-cols-3 gap-3">
        <Stat label="Clientes ativos" icon={<Users className="h-4 w-4" />} onClick={() => nav('/clientes')}
          value={<CountUp value={activeClients} />} />
        <Stat label="Gravações no mês" icon={<Clapperboard className="h-4 w-4" />} onClick={() => nav('/agenda')}
          value={<CountUp value={data.monthRecs.length} />} hint={`${data.monthRecs.filter((r) => r.status === 'realizada').length} realizadas`} />
        <Stat label="Postagens na semana" icon={<Send className="h-4 w-4" />} onClick={() => nav('/lembretes')}
          value={<CountUp value={data.weekPosts} />} />
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Faturamento · 6 meses" className="lg:col-span-2">
          <BarChart data={data.chart} height={150} />
          <div className="mt-3 flex gap-4 text-xs text-mist/55">
            <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm bg-white/25" />Previsto</span>
            <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm bg-lime" />Recebido</span>
          </div>
        </Card>
        <Card title="Rotina da semana" action={<Link to="/rotina" className="text-xs font-semibold text-lime">Abrir</Link>}>
          <div className="flex items-center gap-4">
            <Ring value={weekDone} max={data.tasks.length} size={92} />
            <div>
              <div className="font-display text-2xl font-semibold text-white"><CountUp value={weekDone} /> <span className="text-base font-normal text-mist/55">de {data.tasks.length}</span></div>
              <div className="text-sm text-mist/55">tarefas feitas</div>
            </div>
          </div>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {/* Postar hoje */}
        <Card title="Postar hoje" action={<Link to="/lembretes" className="text-xs font-semibold text-lime">Lembretes</Link>} className="lg:col-span-2">
          {postsToday.length === 0 ? (
            <Empty title="Nada para postar hoje" text="Crie lembretes para cada cliente: Stories, Reels ou Post."
              action={<Button onClick={() => nav('/lembretes?novo=1')}><BellPlus className="h-4 w-4" /> Criar lembrete</Button>} />
          ) : (
            <div className="space-y-2">
              {postsToday.map((r) => {
                const k = kind(r.reminder_type); const ok = done.includes(r.id);
                return (
                  <button key={r.id} onClick={async () => {
                    const marked = await toggle(r.id);
                    if (!marked) { resetAllDone(); return; }
                    const left = postsToday.filter((x) => x.id !== r.id && !done.includes(x.id)).length;
                    if (left === 0) { toast('Tudo postado hoje! 🎉 Mandou bem!'); celebrateAllDone(postsToday.length); }
                  }}
                    className={clsx('flex w-full items-center gap-3 rounded-3xl p-3 text-left ring-1 transition active:scale-[0.99]',
                      ok ? 'bg-lime/10 ring-lime/30' : 'bg-white/[0.03] ring-white/[0.06]')}>
                    <span className="text-2xl">{k.emoji}</span>
                    <div className="min-w-0 flex-1">
                      <div className={clsx('truncate font-semibold', ok ? 'text-mist/50 line-through' : 'text-white')}>{k.label} · {name(r.client_id)}</div>
                      <div className="text-xs text-mist/55">{hhmm(r.remind_time)}</div>
                    </div>
                    <span className={clsx('grid h-8 w-8 place-items-center rounded-full ring-1', ok ? 'bg-lime text-graphite ring-lime' : 'ring-white/20 text-transparent')}>
                      <Check className="h-4 w-4" strokeWidth={3} />
                    </span>
                  </button>
                );
              })}
              <p className="pt-1 text-center text-xs text-mist/45">Toque para marcar como postado</p>
            </div>
          )}
        </Card>

        {/* Dinheiro do mês */}
        <Card title="Dinheiro do mês" action={<Link to="/financeiro" className="text-xs font-semibold text-lime">Ver tudo</Link>}>
          <div className="space-y-3">
            {[['Recebido', received, 'text-lime'], ['A receber', toReceive, 'text-white'], ['Atrasado', late, late > 0 ? 'text-red-300' : 'text-white']].map(([l, v, c]) => (
              <div key={l as string} className="flex items-baseline justify-between">
                <span className="text-sm text-mist/65">{l}</span>
                <span className={clsx('font-display text-2xl font-semibold tabular-nums', c as string)}>{money(v as number)}</span>
              </div>
            ))}
          </div>
        </Card>

        {/* Gravações */}
        <Card title="Próximas gravações" action={<Link to="/agenda" className="text-xs font-semibold text-lime">Agenda</Link>} className="lg:col-span-3">
          {data.recs.length === 0 ? <Empty title="Nenhuma gravação nos próximos dias" /> : (
            <div className="grid gap-2 sm:grid-cols-2">
              {data.recs.map((r) => (
                <Link key={r.id} to={`/agenda?data=${r.recording_date}&abrir=${r.id}`} className="flex items-center gap-3 rounded-3xl bg-white/[0.03] p-3 ring-1 ring-white/[0.06]">
                  <div className="w-12 text-center">
                    <div className="font-display text-xl font-semibold leading-none text-white">{fmtDate(r.recording_date, 'dd')}</div>
                    <div className="text-[10px] uppercase text-mist/50">{r.recording_date === data.today ? 'hoje' : fmtDate(r.recording_date, 'EEE')}</div>
                  </div>
                  <div className="min-w-0 flex-1"><div className="truncate font-semibold text-white">{name(r.client_id)}</div>
                    <div className="text-xs text-mist/55">{hhmm(r.start_time)} · {r.recording_type}</div></div>
                  <ChevronRight className="h-4 w-4 text-mist/35" />
                </Link>
              ))}
            </div>
          )}
        </Card>
      </div>
      <CaptureModal open={capture} onClose={() => { setCapture(false); reload(true); }} />
    </div>
  );
}
