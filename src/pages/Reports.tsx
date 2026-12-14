import React, { useState } from 'react';
import { useStore } from '../lib/store';
import { Btn, Card, Input, Page, Segmented, Stat } from '../ui';
import { DONE, MONTHS, addDays, addMonths, download, money, monthStart, sum, today } from '../lib/util';
import { Ranking, revenue } from './Finance';

function Bars({ months, series, format }: any) {
  const max = Math.max(1, ...series.flatMap((s: any) => s.values));
  return (
    <div>
      <div className="mb-3 flex gap-4 text-xs text-mute">{series.map((s: any) => <span key={s.name} className="flex items-center gap-1.5"><i className={`size-2.5 rounded-sm ${s.color}`} />{s.name}</span>)}</div>
      <div className="flex h-40 items-end gap-1 overflow-x-auto border-b border-line">
        {months.map((m: string, i: number) => <div key={m} className="flex h-full min-w-7 flex-1 items-end justify-center gap-0.5">
          {series.map((s: any) => <div key={s.name} tabIndex={0} title={`${MONTHS[+m.slice(5, 7) - 1]}: ${s.name} ${format(s.values[i])}`} className={`w-full max-w-5 rounded-t ${s.color}`} style={{ height: `${(s.values[i] / max) * 100}%`, minHeight: s.values[i] ? 3 : 0 }} />)}
        </div>)}
      </div>
      <div className="flex gap-1">{months.map((m: string) => <div key={m} className="min-w-7 flex-1 pt-1 text-center text-[11px] text-mute">{MONTHS[+m.slice(5, 7) - 1].slice(0, 3)}</div>)}</div>
    </div>
  );
}

export default function Reports() {
  const { data, client } = useStore();
  const [preset, setPreset] = useState('6');
  const [custom, setCustom] = useState({ from: addMonths(today(), -2).slice(0, 7), to: today().slice(0, 7) });
  const to = preset === 'x' ? (custom.to || today().slice(0, 7)) + '-01' : monthStart();
  let from = preset === 'x' ? (custom.from || today().slice(0, 7)) + '-01' : addMonths(to, -(Number(preset) - 1));
  if (from > to) from = to;
  const months: string[] = [];
  for (let m = from; m <= to && months.length < 36; m = addMonths(m, 1)) months.push(m);
  const end = addDays(addMonths(to, 1), -1);
  const within = (d?: string | null) => !!d && d >= from && d <= end;
  const inst = data.installment_status.filter((i) => i.competence >= from && i.competence <= to);
  const paid = data.payments.filter((p) => within(p.paid_at));
  const recs = data.recordings.filter((r) => r.status === 'realizada' && within(r.date));
  const produced = data.contents.filter((c) => !c.removed && DONE.includes(c.status) && within(c.completed_date));
  const delivered = data.contents.filter((c) => !c.removed && ['entregue', 'publicado'].includes(c.status) && within(c.completed_date));
  const per = (f: (m: string) => number) => months.map(f);
  const same = (d: string | null, m: string) => d?.slice(0, 7) === m.slice(0, 7);
  const csv = () => download(`recebimentos-${from.slice(0, 7)}-a-${to.slice(0, 7)}.csv`,
    '﻿Data;Cliente;Pacote;Valor;Forma\n' + paid.map((p) => { const i = data.installment_status.find((x) => x.id === p.installment_id); const q = (s: any) => `"${String(s ?? '').replace(/"/g, '""').replace(/^[=+\-@]/, "'$&")}"`; return [p.paid_at, q(client(i?.client_id)?.name), q(i?.package_name), String(p.amount).replace('.', ','), p.method].join(';'); }).join('\n'), 'text/csv');

  return (
    <Page title="Relatórios" actions={<Btn onClick={csv} disabled={!paid.length}>Exportar CSV</Btn>}>
      <div className="flex flex-wrap items-center gap-2">
        <Segmented value={preset} onChange={setPreset} items={[['1', 'Este mês'], ['3', '3 meses'], ['6', '6 meses'], ['12', '12 meses'], ['x', 'Período']]} />
        {preset === 'x' && <><Input type="month" aria-label="De" className="!w-40" value={custom.from} onChange={(e: any) => setCustom({ ...custom, from: e.target.value })} /><Input type="month" aria-label="Até" className="!w-40" value={custom.to} onChange={(e: any) => setCustom({ ...custom, to: e.target.value })} /></>}
      </div>
      <div className="grid grid-cols-2 gap-2 md:gap-3 lg:grid-cols-4">
        <Stat label="Faturamento" value={money(sum(inst, (i) => i.amount))} hint="cobranças do período" />
        <Stat label="Total recebido" value={money(sum(paid, (p) => p.amount))} tone="text-good" />
        <Stat label="Valores pendentes" value={money(sum(inst.filter((i) => i.status !== 'atrasado'), (i) => i.remaining))} />
        <Stat label="Valores atrasados" value={money(sum(inst.filter((i) => i.status === 'atrasado'), (i) => i.remaining))} tone="text-bad" />
        <Stat label="Clientes ativos" value={data.clients.filter((c) => c.active && !c.archived_at).length} hint="hoje" />
        <Stat label="Gravações realizadas" value={recs.length} />
        <Stat label="Conteúdos produzidos" value={sum(produced, (c) => c.quantity)} />
        <Stat label="Entregas concluídas" value={sum(delivered, (c) => c.quantity)} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Faturamento x recebido"><Bars months={months} format={money} series={[
          { name: 'Faturamento', color: 'bg-black/20', values: per((m) => sum(data.installment_status.filter((i) => i.competence === m), (i) => i.amount)) },
          { name: 'Recebido', color: 'bg-ink', values: per((m) => sum(data.payments.filter((p) => same(p.paid_at, m)), (p) => p.amount)) },
        ]} /></Card>
        <Card title="Produção"><Bars months={months} format={(n: number) => n} series={[
          { name: 'Gravações', color: 'bg-ink', values: per((m) => data.recordings.filter((r) => r.status === 'realizada' && same(r.date, m)).length) },
          { name: 'Conteúdos', color: 'bg-black/20', values: per((m) => sum(produced.filter((c) => same(c.completed_date, m)), (c) => c.quantity)) },
        ]} /></Card>
        <Card title="Receita por estabelecimento"><Ranking rows={revenue(data, paid, 'client')} /></Card>
        <Card title="Receita por pacote"><Ranking rows={revenue(data, paid, 'package')} /></Card>
      </div>
    </Page>
  );
}
