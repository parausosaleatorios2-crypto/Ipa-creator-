// "Itens do dia": conteúdos, tarefas, lembretes e gravações vistos como uma única lista
import React from 'react';
import { db } from '../lib/api';
import { useStore } from '../lib/store';
import { Badge, Check, go } from '../ui';
import { openModal } from '../forms';
import { CONTENT_STATUS, DONE, REC_STATUS, fmtShort, hm, iso, pad } from '../lib/util';

export type Item = { key: string; kind: 'content' | 'task' | 'occurrence' | 'recording'; row: any; client_id: string | null; date: string; time?: string; title: string; done: boolean; sort: number };

export const occDate = (o: any) => iso(new Date(o.status === 'adiado' && o.snoozed_until ? o.snoozed_until : o.scheduled_for));
export const occTime = (o: any) => { const d = new Date(o.status === 'adiado' && o.snoozed_until ? o.snoozed_until : o.scheduled_for); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };

export function dayItems(data: any, date: string): Item[] {
  const archived = new Set(data.clients.filter((c: any) => c.archived_at || !c.active).map((c: any) => c.id));
  const ok = (r: any) => !archived.has(r.client_id);
  const off = new Set(data.reminders.filter((r: any) => !r.enabled).map((r: any) => r.id));
  return [
    ...data.recordings.filter((r: any) => r.date === date && r.status !== 'cancelada' && ok(r)).map((r: any) => ({ key: r.id, kind: 'recording', row: r, client_id: r.client_id, date, time: hm(r.start_time), title: `Gravação · ${r.type}`, done: r.status === 'realizada', sort: -2 })),
    ...data.occurrences.filter((o: any) => o.status !== 'cancelado' && occDate(o) === date && ok(o) && (o.status === 'concluido' || !off.has(o.reminder_id))).map((o: any) => ({ key: o.id, kind: 'occurrence', row: o, client_id: o.client_id, date, time: occTime(o), title: o.title, done: o.status === 'concluido', sort: -1 })),
    ...data.contents.filter((c: any) => !c.removed && c.planned_date === date && ok(c)).map((c: any) => ({ key: c.id, kind: 'content', row: c, client_id: c.client_id, date, title: c.title, done: DONE.includes(c.status), sort: c.sort })),
    ...data.tasks.filter((t: any) => !t.removed && t.date === date && ok(t)).map((t: any) => ({ key: t.id, kind: 'task', row: t, client_id: t.client_id, date, title: t.title, done: !!t.done_at, sort: t.sort })),
  ] as Item[];
}

export function useToggle() {
  const { run } = useStore();
  return (i: Item, done: boolean) => run(() => {
    if (i.kind === 'content') return db.update('contents', i.row.id, i.row.type === 'outros' ? { status: done ? 'concluido' : 'pendente' } : { status: done ? 'publicado' : 'pendente', ...(done ? {} : { done_quantity: 0 }) });
    if (i.kind === 'task') return db.update('tasks', i.row.id, { done_at: done ? new Date().toISOString() : null });
    if (i.kind === 'occurrence') return db.rpc('occurrence_action', { p_id: i.row.id, p_action: done ? 'concluir' : 'reabrir' });
    return db.update('recordings', i.row.id, { status: done ? 'realizada' : 'agendada' });
  });
}

export function ItemRow({ item: i, showClient, showDate, extra }: { item: Item; showClient?: boolean; showDate?: boolean; extra?: any }) {
  const { client, run } = useStore();
  const toggle = useToggle();
  const open = () => i.kind === 'content' ? openModal('content', { id: i.row.id }) : i.kind === 'task' ? openModal('task', { id: i.row.id }) : go(i.kind === 'recording' ? '/gravacao/' + i.row.id : '/lembrete/' + i.row.id);
  const c = i.row;
  const sub = [showDate && fmtShort(i.date), i.time, showClient && (client(i.client_id)?.name ?? 'Geral'),
    i.kind === 'content' && !['pendente', 'publicado'].includes(c.status) && CONTENT_STATUS[c.status],
    i.kind === 'recording' && REC_STATUS[c.status], i.kind === 'occurrence' && 'Lembrete'].filter(Boolean).join(' · ');
  return (
    <div className="flex items-center gap-1 py-1">
      <Check checked={i.done} label={`Concluir ${i.title}`} onChange={(v: boolean) => toggle(i, v)} />
      <button type="button" onClick={open} className="min-w-0 flex-1 py-1 text-left text-sm">
        <span className={i.done ? 'text-mute line-through' : ''}>{i.title}</span>
        {sub && <span className="block text-xs text-mute">{sub}</span>}
      </button>
      {i.kind === 'content' && c.quantity > 1 && !i.done && (
        <button type="button" title="Marcar mais um" onClick={() => run(() => db.update('contents', c.id, { done_quantity: c.done_quantity + 1 }))} className="min-h-8 rounded-lg border border-line px-2 text-xs tabular-nums hover:bg-soft">{c.done_quantity}/{c.quantity} +1</button>
      )}
      {i.kind === 'content' && c.extra && <Badge>Extra</Badge>}
      {extra}
    </div>
  );
}

/** progresso de entregas: stories contam por unidade */
export function progressOf(contents: any[]) {
  const out: Record<string, { done: number; total: number }> = {};
  for (const c of contents.filter((x) => !x.removed)) {
    const k = c.extra ? 'extra' : c.type;
    out[k] ??= { done: 0, total: 0 };
    const q = c.type === 'stories' && !c.extra ? c.quantity : 1;
    out[k].total += q;
    out[k].done += DONE.includes(c.status) ? q : (c.type === 'stories' && !c.extra ? c.done_quantity : 0);
  }
  return out;
}
export const PROGRESS_LABELS: any = { post: 'Posts', reels: 'Reels', stories: 'Stories', outros: 'Outros', extra: 'Extras' };
