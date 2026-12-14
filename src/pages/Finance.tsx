import React, { useEffect, useState } from 'react';
import { useStore } from '../lib/store';
import { Badge, Btn, Card, Empty, Nav, Page, Segmented, Stat, go, payTone } from '../ui';
import { openModal } from '../forms';
import { METHODS, PAY_STATUS, addMonths, fmtDate, fmtMonth, fmtShort, money, monthStart, sum } from '../lib/util';

export const Ranking = ({ rows }: { rows: [string, number][] }) => {
  const max = Math.max(1, ...rows.map((r) => r[1]));
  return rows.length ? <div className="space-y-2.5">{rows.map(([n, v]) => <div key={n}><div className="flex justify-between gap-2 text-sm"><span className="min-w-0 truncate">{n}</span><span className="tabular-nums">{money(v)}</span></div><div className="mt-1 h-1.5 rounded-full bg-soft"><div className="h-full rounded-full bg-ink" style={{ width: `${(v / max) * 100}%` }} /></div></div>)}</div> : <Empty text="Sem recebimentos no período." />;
};
/** agrupa recebimentos por cliente ou pacote */
export function revenue(data: any, payments: any[], key: 'client' | 'package'): [string, number][] {
  const inst = new Map(data.installment_status.map((i: any) => [i.id, i]));
  const m: Record<string, number> = {};
  for (const p of payments) {
    const i: any = inst.get(p.installment_id); if (!i) continue;
    const n = key === 'client' ? data.clients.find((c: any) => c.id === i.client_id)?.name : i.package_name || 'Outros';
    m[n] = Math.round(((m[n] || 0) + Number(p.amount)) * 100) / 100;
  }
  return Object.entries(m).sort((a, b) => b[1] - a[1]);
}

export default function Finance({ focus }: { focus?: string }) {
  const { data, run, client } = useStore();
  const [month, setMonth] = useState(monthStart());
  const [filter, setFilter] = useState('todos');
  useEffect(() => { if (focus) { openModal('installment', { installment: focus }); history.replaceState(null, '', '#/financeiro'); } }, [focus]);
  const inMonth = data.installment_status.filter((i) => i.competence === month);
  const overdueOld = data.installment_status.filter((i) => i.status === 'atrasado' && i.competence < month);
  const paid = data.payments.filter((p) => p.paid_at.slice(0, 7) === month.slice(0, 7));
  const late = data.installment_status.filter((i) => i.status === 'atrasado');
  const list = [...overdueOld, ...inMonth].filter((i) => filter === 'todos' || i.status === filter);
  const inst = (id: string) => data.installment_status.find((i) => i.id === id);

  return (
    <Page title="Financeiro" actions={<>
      <Btn onClick={() => openModal('extra')}>Cobrança extra</Btn><Btn onClick={() => openModal('job')}>Captação avulsa</Btn><Btn kind="primary" onClick={() => openModal('payment')}>Registrar pagamento</Btn>
    </>}>
      <Nav label={fmtMonth(month)} onPrev={() => setMonth(addMonths(month, -1))} onNext={() => setMonth(addMonths(month, 1))} onToday={() => setMonth(monthStart())} />
      <div className="grid grid-cols-2 gap-2 md:gap-3 lg:grid-cols-4">
        <Stat label="Recebido no mês" value={money(sum(paid, (p) => p.amount))} tone="text-good" hint="dinheiro que já entrou" />
        <Stat label="Pendente" value={money(sum(inMonth.filter((i) => i.status !== 'atrasado'), (i) => i.remaining))} hint="ainda a receber, no prazo" />
        <Stat label="Atrasado" value={money(sum(late, (i) => i.remaining))} tone={late.length ? 'text-bad' : ''} hint="todos os meses" />
        <Stat label="Faturamento previsto" value={money(sum(inMonth, (i) => i.amount))} hint="total das cobranças do mês" />
      </div>
      {month > monthStart() && <p className="text-sm text-mute">As cobranças de um mês são geradas automaticamente quando ele começa.</p>}

      <Card title="Cobranças" action={<Segmented value={filter} onChange={setFilter} items={[['todos', 'Todas'], ['pendente', 'Pendentes'], ['atrasado', 'Atrasadas'], ['pago', 'Pagas']]} />}>
        {list.length ? <div className="divide-y divide-line">{list.map((i) => {
          const total = data.installment_status.filter((x) => x.charge_id === i.charge_id).length;
          return <div key={i.id} className="flex items-center gap-3 py-2.5">
            <button type="button" onClick={() => openModal('installment', { installment: i.id })} className="min-w-0 flex-1 text-left text-sm">
              <strong className="font-medium">{client(i.client_id)?.name}</strong>
              <span className="block text-xs text-mute">{i.package_name}{total > 1 && ` · semana ${i.number} de ${total}`} · vence {fmtShort(i.due_date)}{i.competence !== month && ` · ${fmtMonth(i.competence)}`}{Number(i.paid) > 0 && Number(i.remaining) > 0 && ` · pago ${money(i.paid)}, falta ${money(i.remaining)}`}</span>
            </button>
            <div className="text-right"><div className="text-sm font-medium tabular-nums">{money(i.amount)}</div><Badge tone={payTone(i.status)}>{PAY_STATUS[i.status]}</Badge></div>
            {Number(i.remaining) > 0 ? <Btn small onClick={() => openModal('payment', { installment: i.id })}>Marcar pago</Btn> : <span className="w-[92px] text-center text-xs text-mute">{fmtShort(i.last_paid_at || i.due_date)}</span>}
          </div>;
        })}</div> : <Empty text="Nenhuma cobrança neste filtro." />}
      </Card>

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card title="Receitas por estabelecimento"><Ranking rows={revenue(data, paid, 'client')} /></Card>
        <Card title="Receitas por pacote"><Ranking rows={revenue(data, paid, 'package')} /></Card>
      </div>
      <Card title="Histórico de recebimentos do mês">
        {paid.length ? <div className="divide-y divide-line">{paid.map((p) => <button key={p.id} type="button" onClick={() => openModal('installment', { installment: p.installment_id })} className="flex w-full justify-between gap-2 py-2 text-left text-sm"><span>{client(inst(p.installment_id)?.client_id)?.name}<span className="block text-xs text-mute">{fmtDate(p.paid_at)} · {METHODS[p.method]}{p.notes && ` · ${p.notes}`}</span></span><span className="tabular-nums text-good">{money(p.amount)}</span></button>)}</div> : <Empty text="Nenhum recebimento neste mês." />}
      </Card>
    </Page>
  );
}
