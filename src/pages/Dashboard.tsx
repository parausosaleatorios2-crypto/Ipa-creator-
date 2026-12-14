import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { addDays } from 'date-fns';
import { UserPlus, Video, BellPlus, HandCoins, ChevronRight, Check } from 'lucide-react';
import clsx from 'clsx';
import { supabase, must } from '@/lib/supabase';
import { useAsync } from '@/hooks/useAsync';
import { useAuth } from '@/hooks/useAuth';
import { money, todayIso, iso, fmtDate, hhmm, fmtLong, cap } from '@/lib/format';
import { occursOn } from '@/lib/schedule';
import type { InstallmentRow, Payment, Recording, Reminder } from '@/lib/types';
import { Button, Card, Empty, ErrorBox, Spinner } from '@/components/ui';
import { POST_KINDS } from '@/components/forms/OpsForms';

async function load() {
  const today = todayIso();
  const monthStart = today.slice(0, 8) + '01';
  const nextMonth = iso(new Date(+today.slice(0, 4), +today.slice(5, 7), 1));
  const [clients, recs, reminders, inst, payments] = await Promise.all([
    supabase.from('clients').select('id,name').then(must),
    supabase.from('recordings').select('*').gte('recording_date', today).lte('recording_date', iso(addDays(new Date(), 7)))
      .in('status', ['agendada', 'confirmada']).order('recording_date').order('start_time').limit(5).then(must),
    supabase.from('reminders').select('*').eq('active', true).order('remind_time').then(must),
    supabase.from('installments_status').select('*').or(`and(due_date.gte.${monthStart},due_date.lt.${nextMonth}),status.eq.atrasado`).then(must),
    supabase.from('payments').select('amount,paid_at').gte('paid_at', monthStart).lt('paid_at', nextMonth).then(must),
  ]);
  return { clients: clients as { id: string; name: string }[], recs: recs as Recording[], reminders: reminders as Reminder[],
    inst: inst as InstallmentRow[], payments: payments as Pick<Payment, 'amount' | 'paid_at'>[], today };
}

/** Marca "já postei" de hoje — guardado neste aparelho. */
function usePostedToday(today: string) {
  const key = `oryon-posted-${today}`;
  const [done, setDone] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem(key) || '[]'); } catch { return []; } });
  const toggle = (id: string) => setDone((d) => {
    const n = d.includes(id) ? d.filter((x) => x !== id) : [...d, id];
    try { localStorage.setItem(key, JSON.stringify(n)); } catch { /* ignore */ }
    return n;
  });
  return [done, toggle] as const;
}

export default function Dashboard() {
  const { profile } = useAuth();
  const nav = useNavigate();
  const { data, error, loading, reload } = useAsync(load, []);
  const [done, toggle] = usePostedToday(todayIso());
  if (loading && !data) return <Spinner className="py-24" />;
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (!data) return null;

  const name = (id: string | null) => data.clients.find((c) => c.id === id)?.name ?? 'Geral';
  const wd = new Date().getDay();
  const postsToday = data.reminders.filter((r) => occursOn(r, data.today, wd) && POST_KINDS.some((k) => k.type === r.reminder_type));
  const pending = postsToday.filter((r) => !done.includes(r.id)).length;
  const received = data.payments.reduce((s, p) => s + Number(p.amount), 0);
  const toReceive = data.inst.filter((i) => i.status !== 'pago' && i.status !== 'atrasado').reduce((s, i) => s + Number(i.balance), 0);
  const late = data.inst.filter((i) => i.status === 'atrasado').reduce((s, i) => s + Number(i.balance), 0);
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
            {greet},<br /><span className="font-serif text-[40px] font-normal italic text-gradient animate-shimmer sm:text-[54px]">{profile?.full_name?.split(' ')[0] ?? 'criador'}</span>
          </h1>
          <p className="mt-3 text-[15px] text-mist/70">
            {postsToday.length === 0 ? 'Nenhuma postagem marcada para hoje.' : pending === 0 ? 'Todas as postagens de hoje feitas! 🎉' : pending === 1 ? 'Falta 1 postagem hoje.' : `Faltam ${pending} postagens hoje.`}
          </p>
        </div>
      </section>

      {/* Ações rápidas */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          { label: 'Novo cliente', icon: UserPlus, to: '/clientes?novo=1' },
          { label: 'Nova gravação', icon: Video, to: '/agenda?novo=1' },
          { label: 'Novo lembrete', icon: BellPlus, to: '/lembretes?novo=1' },
          { label: 'Recebi pagamento', icon: HandCoins, to: '/financeiro?pagar=1' },
        ].map((s) => (
          <Link key={s.label} to={s.to} className="glass flex items-center gap-2.5 rounded-full py-2 pl-2 pr-3 text-[13px] font-semibold text-white ring-1 ring-white/[0.07] transition active:scale-[0.98]">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-lime text-graphite"><s.icon className="h-4 w-4" strokeWidth={2.4} /></span>
            <span className="leading-tight">{s.label}</span>
          </Link>
        ))}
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
                  <button key={r.id} onClick={() => toggle(r.id)}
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
    </div>
  );
}
