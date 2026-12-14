import React, { useState } from 'react';
import { LuPlus } from 'react-icons/lu';
import { db } from '../lib/api';
import { useStore } from '../lib/store';
import { Badge, Btn, Card, Empty, Page, Tabs, go } from '../ui';
import { openModal } from '../forms';
import { REMINDER_KINDS, WD, by, fmtDate, fmtStamp, hm, today } from '../lib/util';
import { dayItems, ItemRow, occDate } from './shared';

export default function Reminders() {
  const { data, run, client } = useStore();
  const [tab, setTab] = useState('pendentes');
  const when = (r: any) => r.repeat === 'nenhuma' ? fmtDate(r.date) : r.repeat === 'diaria' ? 'Todos os dias' : r.repeat === 'mensal' ? `Todo dia ${r.start_date.slice(8)}` : (r.interval_weeks > 1 ? `A cada ${r.interval_weeks} semanas · ` : '') + r.weekdays.map((d: number) => WD[d]).join(', ');
  const open = data.occurrences.filter((o) => ['pendente', 'adiado'].includes(o.status) && occDate(o) <= today()).slice().reverse();
  const done = data.occurrences.filter((o) => ['concluido', 'cancelado'].includes(o.status)).slice().reverse().slice(0, 100);
  const occ = (o: any) => ({ key: o.id, kind: 'occurrence' as const, row: o, client_id: o.client_id, date: occDate(o), title: o.title, done: o.status === 'concluido', sort: 0 });

  return (
    <Page title="Lembretes" actions={<Btn kind="primary" onClick={() => openModal('reminder')}><LuPlus />Criar lembrete</Btn>}>
      <Tabs value={tab} onChange={setTab} items={[['pendentes', `Pendentes (${open.length})`], ['config', 'Configurados'], ['historico', 'Histórico'], ['avisos', 'Notificações']]} />
      {tab === 'pendentes' && <Card>{open.length ? <div className="divide-y divide-line">{open.map((o) => <ItemRow key={o.id} item={occ(o)} showClient showDate />)}</div> : <Empty text="Nenhuma pendência de lembrete." />}</Card>}
      {tab === 'config' && <Card>{data.reminders.length ? <div className="divide-y divide-line">{data.reminders.map((r) => (
        <div key={r.id} className="flex items-center gap-3 py-2.5">
          <button type="button" onClick={() => openModal('reminder', { id: r.id })} className="min-w-0 flex-1 text-left text-sm">
            <strong className="font-medium">{r.title}</strong> <span className="text-mute">· {client(r.client_id)?.name ?? 'Geral'}</span>
            <span className="block text-xs text-mute">{REMINDER_KINDS[r.kind]} · {when(r)} · {hm(r.time)}{r.end_date && ` · até ${fmtDate(r.end_date)}`}</span>
          </button>
          <button type="button" role="switch" aria-checked={r.enabled} aria-label={`Notificações de ${r.title}`} onClick={() => run(() => db.update('reminders', r.id, { enabled: !r.enabled }))} className={`h-6 w-11 shrink-0 rounded-full p-0.5 ${r.enabled ? 'bg-ink' : 'bg-black/15'}`}><span className={`block size-5 rounded-full bg-white transition-transform ${r.enabled ? 'translate-x-5' : ''}`} /></button>
        </div>))}</div> : <Empty text="Crie, por exemplo, um lembrete de Stories de segunda a sexta às 08:00." action={<Btn onClick={() => openModal('reminder')}>Criar lembrete</Btn>} />}</Card>}
      {tab === 'historico' && <Card>{done.length ? done.map((o) => <button key={o.id} type="button" onClick={() => go('/lembrete/' + o.id)} className="flex w-full justify-between gap-2 border-t border-line py-2 text-left text-sm first:border-0"><span>{o.title}<span className="block text-xs text-mute">{client(o.client_id)?.name ?? 'Geral'} · {fmtStamp(o.scheduled_for)}</span></span><Badge tone={o.status === 'concluido' ? 'good' : 'mute'}>{o.status === 'concluido' ? 'Concluído' : 'Cancelado'}</Badge></button>) : <Empty text="Sem histórico ainda." />}</Card>}
      {tab === 'avisos' && <Card>{data.notifications.length ? data.notifications.slice(0, 60).map((n) => <button key={n.id} type="button" onClick={() => { if (!n.read_at) db.update('notifications', n.id, { read_at: new Date().toISOString() }); go(n.url.replace(/^\/#/, '')); }} className="flex w-full justify-between gap-2 border-t border-line py-2 text-left text-sm first:border-0"><span><strong className={n.read_at ? 'font-normal' : 'font-semibold'}>{n.title}</strong><span className="block text-mute">{n.body}</span></span><span className="shrink-0 text-right text-xs text-mute">{fmtStamp(n.created_at)}<br />{n.error ? 'não entregue' : n.sent_at ? 'enviada' : 'na fila'}</span></button>) : <Empty text="Nenhuma notificação gerada ainda." />}</Card>}
    </Page>
  );
}

/** Destino do toque na notificação */
export function Occurrence({ id }: { id: string }) {
  const { data, run, client } = useStore();
  const o = data.occurrences.find((x) => x.id === id);
  if (!o) return <Page title="Tarefa não encontrada" sub="Ela pode ter sido removida ou o lembrete alterado." actions={<Btn onClick={() => go('/lembretes')}>Ver lembretes</Btn>} />;
  const act = (p_action: string, p_minutes?: number, ok?: string) => run(() => db.rpc('occurrence_action', { p_id: id, p_action, ...(p_minutes ? { p_minutes } : {}) }), ok);
  const tomorrow = () => { const d = new Date(o.scheduled_for); const t = new Date(); t.setDate(t.getDate() + 1); t.setHours(d.getHours(), d.getMinutes(), 0, 0); return Math.round((t.getTime() - Date.now()) / 60000); };
  const openNow = ['pendente', 'adiado'].includes(o.status);
  const related = o.client_id ? dayItems(data, today()).filter((i) => i.client_id === o.client_id && i.kind !== 'occurrence') : [];
  return (
    <Page title={client(o.client_id)?.name ?? 'Lembrete'} sub={fmtStamp(o.scheduled_for)} actions={<Btn kind="plain" onClick={() => go('/lembretes')}>Todos os lembretes</Btn>}>
      <Card title={o.title} action={<Badge tone={o.status === 'concluido' ? 'good' : 'mute'}>{{ pendente: 'Pendente', adiado: 'Adiado', concluido: 'Concluído', cancelado: 'Cancelado' }[o.status as 'pendente']}</Badge>}>
        {o.message && <p className="mb-4 text-sm">{o.message}</p>}
        {o.status === 'adiado' && <p className="mb-3 text-sm text-mute">Novo aviso em {fmtStamp(o.snoozed_until)}</p>}
        {openNow ? <>
          <Btn kind="primary" className="w-full" onClick={() => act('concluir', undefined, 'Concluída')}>Marcar como concluída</Btn>
          <div className="mt-3 text-[13px] font-medium">Adiar</div>
          <div className="mt-1 flex flex-wrap gap-2">
            {[[15, '15 min'], [60, '1 hora'], [180, '3 horas']].map(([m, l]: any) => <Btn key={m} small onClick={() => act('adiar', m, 'Adiada por ' + l)}>{l}</Btn>)}
            <Btn small onClick={() => act('adiar', tomorrow(), 'Adiada para amanhã')}>Amanhã</Btn>
          </div>
          <div className="mt-4 flex gap-2 border-t border-line pt-3"><Btn onClick={() => openModal('reminder', { id: o.reminder_id })}>Editar</Btn><Btn kind="danger" onClick={() => act('cancelar', undefined, 'Cancelada')}>Cancelar</Btn></div>
        </> : <div className="flex gap-2"><Btn onClick={() => act('reabrir')}>Reabrir</Btn><Btn onClick={() => openModal('reminder', { id: o.reminder_id })}>Editar lembrete</Btn></div>}
      </Card>
      {related.length > 0 && <Card title="Hoje neste cliente"><div className="divide-y divide-line">{related.map((i) => <ItemRow key={i.key} item={i} />)}</div></Card>}
    </Page>
  );
}
