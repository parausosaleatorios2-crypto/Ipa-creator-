import React, { useEffect, useState } from 'react';
import { LuPlus } from 'react-icons/lu';
import { db } from '../lib/api';
import { useStore } from '../lib/store';
import { Badge, Btn, Card, Empty, Nav, Page, Progress, Segmented, Select } from '../ui';
import { openModal } from '../forms';
import { CONTENT_STATUS, CONTENT_TYPES, DONE, addDays, addMonths, fmtMonth, fmtShort, monday, monthStart, today } from '../lib/util';
import { progressOf, PROGRESS_LABELS } from './shared';

export default function Production() {
  const { data, run, client, refresh } = useStore();
  const [period, setPeriod] = useState('semana');
  const [ref, setRef] = useState(today());
  const [who, setWho] = useState('');
  const [type, setType] = useState('');
  const [status, setStatus] = useState('');
  const from = period === 'semana' ? monday(ref) : monthStart(ref);
  const to = period === 'semana' ? addDays(from, 6) : addDays(addMonths(from, 1), -1);
  useEffect(() => { if (period === 'semana' && from >= monday()) db.rpc('generate_week', { p_monday: from }).then(refresh).catch(() => {}); }, [from, period]);

  const base = data.contents.filter((c) => !c.removed && c.planned_date >= from && c.planned_date <= to && (!who || c.client_id === who) && !client(c.client_id)?.archived_at);
  const list = base.filter((c) => (!type || c.type === type) && (!status || (status === 'abertos' ? !DONE.includes(c.status) : c.status === status)));
  const clients = [...new Set(base.map((c) => c.client_id))].map(client).filter(Boolean);

  return (
    <Page title="Produção de Conteúdo" actions={<Btn kind="primary" onClick={() => openModal('content', { client_id: who || undefined })}><LuPlus />Adicionar conteúdo</Btn>}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Segmented value={period} onChange={setPeriod} items={[['semana', 'Semana'], ['mes', 'Mês']]} />
        <Nav label={period === 'semana' ? `${fmtShort(from)} a ${fmtShort(to)}` : fmtMonth(from)} onPrev={() => setRef(period === 'semana' ? addDays(ref, -7) : addMonths(ref, -1))} onNext={() => setRef(period === 'semana' ? addDays(ref, 7) : addMonths(ref, 1))} onToday={() => setRef(today())} />
      </div>
      <div className="grid gap-2 sm:grid-cols-3">
        <Select aria-label="Estabelecimento" value={who} onChange={(e: any) => setWho(e.target.value)} placeholder="Todos os estabelecimentos" options={data.clients.filter((c) => !c.archived_at).map((c) => [c.id, c.name])} />
        <Select aria-label="Tipo" value={type} onChange={(e: any) => setType(e.target.value)} placeholder="Todos os tipos" options={CONTENT_TYPES} />
        <Select aria-label="Status" value={status} onChange={(e: any) => setStatus(e.target.value)} placeholder="Todos os status" options={{ abertos: 'Ainda em aberto', ...CONTENT_STATUS }} />
      </div>

      {clients.length > 0 && <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {clients.map((c: any) => <Card key={c.id} title={c.name} action={<Badge>{data.contracts.find((k) => k.client_id === c.id)?.package_name ?? 'Avulso'}</Badge>}>
          <div className="space-y-2.5">{Object.entries(progressOf(base.filter((x) => x.client_id === c.id))).map(([t, p]) => <Progress key={t} label={PROGRESS_LABELS[t]} {...p} />)}</div>
        </Card>)}
      </div>}

      <Card title={`Tarefas de produção (${list.length})`}>
        {list.length ? <div className="divide-y divide-line">{list.map((c) => (
          <div key={c.id} className="flex flex-wrap items-center gap-2 py-2">
            <button type="button" onClick={() => openModal('content', { id: c.id })} className="min-w-0 flex-1 basis-40 text-left text-sm">
              <strong className="font-medium">{c.title}</strong>{c.extra && <> <Badge>Extra</Badge></>}
              <span className="block text-xs text-mute">{client(c.client_id)?.name} · {CONTENT_TYPES[c.type]} · {fmtShort(c.planned_date)}{c.completed_date && ` · concluído ${fmtShort(c.completed_date)}`}</span>
            </button>
            {c.quantity > 1 && <span className="flex items-center gap-1 text-sm tabular-nums">
              <Btn small aria-label="Menos um" disabled={c.done_quantity < 1} onClick={() => run(() => db.update('contents', c.id, { done_quantity: c.done_quantity - 1 }))}>−</Btn>
              {c.done_quantity}/{c.quantity}
              <Btn small aria-label="Mais um" disabled={c.done_quantity >= c.quantity} onClick={() => run(() => db.update('contents', c.id, { done_quantity: c.done_quantity + 1 }))}>+</Btn>
            </span>}
            <Select aria-label={`Status de ${c.title}`} value={c.status} options={CONTENT_STATUS} className="!w-44" onChange={(e: any) => run(() => db.update('contents', c.id, { status: e.target.value }))} />
          </div>
        ))}</div> : <Empty text="Nenhum conteúdo no período. Os itens do pacote são criados automaticamente a partir da semana em que o contrato foi cadastrado." />}
      </Card>
    </Page>
  );
}
