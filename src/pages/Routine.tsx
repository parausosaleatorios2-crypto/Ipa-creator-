import React, { useEffect, useState } from 'react';
import { LuPlus, LuArrowUp, LuArrowDown } from 'react-icons/lu';
import { db } from '../lib/api';
import { useStore } from '../lib/store';
import { Btn, Card, Empty, Nav, Page, Progress, Segmented, Select } from '../ui';
import { openModal } from '../forms';
import { WD_LONG, addDays, by, fmtShort, monday, parse, today } from '../lib/util';
import { dayItems, ItemRow, Item } from './shared';

export default function Routine() {
  const { data, client, run, refresh } = useStore();
  const [start, setStart] = useState(monday());
  const [who, setWho] = useState('');
  const [show, setShow] = useState('todas');
  const [onlyToday, setOnlyToday] = useState(false);
  const [arrange, setArrange] = useState(false);
  useEffect(() => { if (start >= monday()) db.rpc('generate_week', { p_monday: start }).then(refresh).catch(() => {}); }, [start]);

  const days = onlyToday ? [today()] : Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const filtered = (d: string) => dayItems(data, d).filter((i) => !who || i.client_id === who);
  const all = days.flatMap(filtered);
  const visible = (i: Item) => show === 'todas' || i.done === (show === 'concluidas');

  const reorder = (group: Item[], idx: number, dir: number) => {
    const next = group.slice(); [next[idx], next[idx + dir]] = [next[idx + dir], next[idx]];
    run(async () => { for (let n = 0; n < next.length; n++) await db.update(next[n].kind === 'task' ? 'tasks' : 'contents', next[n].row.id, { sort: n }); });
  };

  return (
    <Page title="Rotina da Semana" sub={onlyToday ? 'Somente hoje' : `${fmtShort(start)} a ${fmtShort(addDays(start, 6))}`} actions={<>
      <Btn onClick={() => openModal('templates')}>Tarefas fixas</Btn><Btn kind="primary" onClick={() => openModal('task', { client_id: who || undefined })}><LuPlus />Tarefa</Btn>
    </>}>
      {!onlyToday && <Nav label="" onPrev={() => setStart(addDays(start, -7))} onNext={() => setStart(addDays(start, 7))} onToday={() => setStart(monday())} />}
      <div className="flex flex-wrap items-center gap-2">
        <Segmented value={show} onChange={setShow} items={[['todas', 'Todas'], ['pendentes', 'Pendentes'], ['concluidas', 'Concluídas']]} />
        <Btn small kind={onlyToday ? 'primary' : 'ghost'} aria-pressed={onlyToday} onClick={() => setOnlyToday(!onlyToday)}>Minhas tarefas de hoje</Btn>
        <Btn small kind={arrange ? 'primary' : 'ghost'} aria-pressed={arrange} onClick={() => setArrange(!arrange)}>Reorganizar</Btn>
        <Select aria-label="Filtrar por estabelecimento" value={who} onChange={(e: any) => setWho(e.target.value)} placeholder="Todos os estabelecimentos" options={data.clients.filter((c) => c.active && !c.archived_at).map((c) => [c.id, c.name])} className="sm:!w-72" />
      </div>
      <Card><Progress label={onlyToday ? 'Progresso de hoje' : 'Progresso semanal'} done={all.filter((i) => i.done).length} total={all.length} /></Card>

      <div className="grid items-start gap-3 md:grid-cols-2 xl:grid-cols-3">
        {days.map((d) => {
          const items = filtered(d).filter(visible);
          const ids = [...new Set(items.map((i) => i.client_id))].sort(by((id: any) => client(id)?.name ?? 'zzz'));
          return (
            <Card key={d} className={d === today() ? '!border-ink' : ''} title={<span>{WD_LONG[parse(d).getDay()]} <span className="font-normal text-mute">{fmtShort(d)}</span></span>}
              action={<Btn small kind="plain" aria-label={`Adicionar tarefa em ${fmtShort(d)}`} onClick={() => openModal('task', { date: d, client_id: who || undefined })}><LuPlus /></Btn>}>
              {ids.length ? ids.map((cid) => {
                const fixed = items.filter((i) => i.client_id === cid && (i.kind === 'recording' || i.kind === 'occurrence')).sort(by((i: Item) => i.time));
                const movable = items.filter((i) => i.client_id === cid && (i.kind === 'task' || i.kind === 'content')).sort(by((i: Item) => [String(i.sort).padStart(4, '0'), i.row.created_at, i.key].join()));
                return <div key={cid ?? 'geral'} className="mb-3 last:mb-0">
                  <h3 className="text-[13px] font-semibold">{client(cid)?.name ?? 'Geral'}</h3>
                  {fixed.map((i) => <ItemRow key={i.key} item={i} />)}
                  {movable.map((i, n) => <ItemRow key={i.key} item={i} extra={arrange && <span className="flex">
                    <Btn small kind="plain" aria-label="Subir" disabled={n === 0} onClick={() => reorder(movable, n, -1)}><LuArrowUp /></Btn>
                    <Btn small kind="plain" aria-label="Descer" disabled={n === movable.length - 1} onClick={() => reorder(movable, n, 1)}><LuArrowDown /></Btn>
                    <input type="date" aria-label="Mover para outro dia" className="field !h-8 !w-9 !px-1 text-transparent" value={d} onChange={(e) => e.target.value && run(() => db.update(i.kind === 'task' ? 'tasks' : 'contents', i.row.id, i.kind === 'task' ? { date: e.target.value } : { planned_date: e.target.value }), 'Tarefa movida')} />
                  </span>} />)}
                </div>;
              }) : <Empty text="Nada neste dia." />}
            </Card>
          );
        })}
      </div>
    </Page>
  );
}
