import React from 'react';
import { LuUserPlus, LuCalendarPlus, LuWallet, LuBellPlus } from 'react-icons/lu';
import { useStore } from '../lib/store';
import { Badge, Btn, Card, Empty, Page, Stat, go } from '../ui';
import { openModal } from '../forms';
import { DONE, REC_STATUS, WD_LONG, addDays, fmtShort, fmtStamp, hm, money, monthStart, parse, sum, today } from '../lib/util';
import { dayItems, ItemRow } from './shared';

export default function Dashboard() {
  const { data, client } = useStore();
  const t = today(), m = monthStart();
  const inMonth = (d: string) => d?.slice(0, 7) === m.slice(0, 7);
  const active = data.clients.filter((c) => c.active && !c.archived_at);
  const recs = data.recordings.filter((r) => r.status !== 'cancelada');
  const recToday = recs.filter((r) => r.date === t);
  const upcoming = recs.filter((r) => r.date >= t && r.status !== 'realizada').slice(0, 5);
  const due = data.contents.filter((c) => !c.removed && c.planned_date <= t && c.planned_date >= addDays(t, -30) && !client(c.client_id)?.archived_at);
  const toPublish = due.filter((c) => c.type !== 'outros' && c.status !== 'publicado');
  const toDeliver = due.filter((c) => !['entregue', 'publicado'].includes(c.status));
  const todayItems = dayItems(data, t);
  const pendingToday = todayItems.filter((i) => !i.done);
  const month = data.installment_status.filter((i) => i.competence === m);
  const billed = sum(month, (i) => i.amount);
  const received = sum(data.payments.filter((p) => inMonth(p.paid_at)), (p) => p.amount);
  const pending = sum(month.filter((i) => i.status !== 'atrasado'), (i) => i.remaining);
  const late = data.installment_status.filter((i) => i.status === 'atrasado');
  const next = Array.from({ length: 7 }, (_, i) => addDays(t, i + 1)).flatMap((d) => dayItems(data, d).filter((i) => !i.done)).slice(0, 6);
  const agenda = Array.from({ length: 14 }, (_, i) => addDays(t, i)).map((d) => ({
    d, items: [
      ...recs.filter((r) => r.date === d).map((r) => ({ k: r.id, text: `${hm(r.start_time)} · Gravação · ${client(r.client_id)?.name}`, go: () => go('/gravacao/' + r.id) })),
      ...data.installment_status.filter((i) => i.due_date === d && Number(i.remaining) > 0).map((i) => ({ k: i.id, text: `Vence ${money(i.remaining)} · ${client(i.client_id)?.name}`, go: () => openModal('installment', { installment: i.id }) })),
    ],
  })).filter((x) => x.items.length);

  return (
    <Page title="Dashboard" sub={`${WD_LONG[parse(t).getDay()]}, ${fmtShort(t)}`}>
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {[[LuUserPlus, 'Novo cliente', 'client'], [LuCalendarPlus, 'Agendar gravação', 'recording'], [LuWallet, 'Registrar pagamento', 'payment'], [LuBellPlus, 'Criar lembrete', 'reminder']].map(([I, l, m]: any) =>
          <Btn key={l} onClick={() => openModal(m)} className="justify-start text-left !text-[13px]"><I size={16} />{l}</Btn>)}
      </div>

      <div className="grid grid-cols-2 gap-2 md:gap-3 lg:grid-cols-4">
        <Stat label="Clientes ativos" value={active.length} onClick={() => go('/clientes')} />
        <Stat label="Gravações hoje" value={recToday.length} onClick={() => go('/agenda')} />
        <Stat label="Pendências de hoje" value={pendingToday.length} onClick={() => go('/rotina')} />
        <Stat label="Gravações realizadas no mês" value={data.recordings.filter((r) => r.status === 'realizada' && inMonth(r.date)).length} onClick={() => go('/relatorios')} />
        <Stat label="A publicar (até hoje)" value={toPublish.length} onClick={() => go('/producao')} />
        <Stat label="Ainda não entregues" value={toDeliver.length} onClick={() => go('/producao')} />
        <Stat label="Faturamento do mês" value={money(billed)} hint="previsto" onClick={() => go('/financeiro')} />
        <Stat label="Recebido no mês" value={money(received)} tone="text-good" hint="dinheiro que entrou" onClick={() => go('/financeiro')} />
        <Stat label="Pagamentos pendentes" value={money(pending)} hint="deste mês, a vencer" onClick={() => go('/financeiro')} />
        <Stat label="Pagamentos atrasados" value={money(sum(late, (i) => i.remaining))} tone={late.length ? 'text-bad' : ''} hint={`${late.length} parcela(s)`} onClick={() => go('/financeiro')} />
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card title="Hoje" action={<Btn small kind="plain" onClick={() => go('/rotina')}>Ver rotina</Btn>}>
          {todayItems.length ? <div className="divide-y divide-line">{todayItems.slice(0, 10).map((i) => <ItemRow key={i.key} item={i} showClient />)}</div> : <Empty text="Nada programado para hoje." />}
          {todayItems.length > 10 && <p className="pt-2 text-xs text-mute">+ {todayItems.length - 10} na rotina</p>}
        </Card>
        <Card title="Próximas gravações" action={<Btn small kind="plain" onClick={() => go('/agenda')}>Agenda</Btn>}>
          {upcoming.length ? <div className="divide-y divide-line">{upcoming.map((r) => (
            <button key={r.id} type="button" onClick={() => go('/gravacao/' + r.id)} className="flex w-full items-center justify-between gap-2 py-2.5 text-left text-sm">
              <span><strong className="font-medium">{client(r.client_id)?.name}</strong><span className="block text-mute">{r.date === t ? 'Hoje' : fmtShort(r.date)} · {hm(r.start_time)}–{hm(r.end_time)} · {r.type}</span></span>
              <Badge>{REC_STATUS[r.status]}</Badge>
            </button>))}</div> : <Empty text="Nenhuma gravação agendada." action={<Btn small onClick={() => openModal('recording')}>Agendar</Btn>} />}
        </Card>
        <Card title="Calendário · próximos 14 dias">
          {agenda.length ? agenda.map((x) => <div key={x.d} className="flex gap-3 border-t border-line py-2 first:border-0 text-sm">
            <div className="w-12 shrink-0 text-mute">{fmtShort(x.d)}</div>
            <div className="min-w-0 flex-1">{x.items.map((i) => <button key={i.k} type="button" onClick={i.go} className="block w-full py-0.5 text-left hover:underline">{i.text}</button>)}</div>
          </div>) : <Empty text="Sem compromissos no período." />}
        </Card>
        <div className="space-y-4">
          <Card title="Próximas tarefas">
            {next.length ? <div className="divide-y divide-line">{next.map((i) => <ItemRow key={i.key} item={i} showClient showDate />)}</div> : <Empty text="Nada nos próximos 7 dias." />}
          </Card>
          <Card title="Atividades recentes">
            {data.activity_log.length ? data.activity_log.slice(0, 6).map((a) => <div key={a.id} className="flex justify-between gap-3 py-1.5 text-sm"><span>{a.description}</span><span className="shrink-0 text-xs text-mute">{fmtStamp(a.created_at)}</span></div>) : <Empty text="Suas ações aparecerão aqui." />}
          </Card>
        </div>
      </div>
    </Page>
  );
}
