import React, { useState } from 'react';
import { LuPlus } from 'react-icons/lu';
import { db } from '../lib/api';
import { useStore } from '../lib/store';
import { Badge, Btn, Card, Empty, Nav, Page, Segmented, Select, go } from '../ui';
import { openModal } from '../forms';
import { REC_STATUS, WD, WD_LONG, addDays, addMonths, fmtDate, fmtMonth, fmtShort, hm, monday, monthStart, parse, today } from '../lib/util';

function RecCard({ r }: { r: any }) {
  const { client, run } = useStore();
  const set = (status: string) => run(() => db.update('recordings', r.id, { status }), 'Status atualizado');
  const active = r.status === 'agendada' || r.status === 'confirmada';
  return (
    <div className="rounded-xl border border-line p-3">
      <div className="flex justify-between gap-2"><div className="text-sm"><strong>{hm(r.start_time)}–{hm(r.end_time)}</strong> · {client(r.client_id)?.name}</div><Badge tone={r.status === 'cancelada' ? 'bad' : r.status === 'realizada' ? 'good' : 'mute'}>{REC_STATUS[r.status]}</Badge></div>
      <div className="mt-1 text-sm text-mute">{r.type}{r.address && <> · <a className="underline" target="_blank" rel="noreferrer" href={'https://maps.google.com/?q=' + encodeURIComponent(r.address)}>{r.address}</a></>}</div>
      {r.notes && <p className="mt-1 whitespace-pre-wrap text-sm">{r.notes}</p>}
      <div className="mt-2 flex flex-wrap gap-1.5">
        {r.status === 'agendada' && <Btn small onClick={() => set('confirmada')}>Confirmar</Btn>}
        {active && <Btn small onClick={() => set('realizada')}>Realizada</Btn>}
        <Btn small onClick={() => openModal('recording', { id: r.id })}>{active ? 'Editar / reagendar' : 'Editar'}</Btn>
        {active && <Btn small kind="danger" onClick={() => set('cancelada')}>Cancelar</Btn>}
      </div>
    </div>
  );
}

export default function Agenda({ focus }: { focus?: string }) {
  const { data, client } = useStore();
  const focused = data.recordings.find((r) => r.id === focus);
  const [view, setView] = useState('mes');
  const [day, setDay] = useState(focused?.date ?? today());
  const [who, setWho] = useState('');
  const recs = data.recordings.filter((r) => !who || r.client_id === who);
  const on = (d: string) => recs.filter((r) => r.date === d);
  const shift = (n: number) => setDay(view === 'mes' ? addMonths(day, n) : addDays(day, n * (view === 'semana' ? 7 : 1)));
  const first = monday(monthStart(day));
  const cells = Array.from({ length: 42 }, (_, i) => addDays(first, i)).filter((d, i) => i < 35 || d.slice(0, 7) === day.slice(0, 7) || addDays(first, 35).slice(0, 7) === day.slice(0, 7));
  const week = Array.from({ length: 7 }, (_, i) => addDays(monday(day), i));
  const label = view === 'mes' ? fmtMonth(day) : view === 'semana' ? `${fmtShort(week[0])} a ${fmtShort(week[6])}` : `${WD_LONG[parse(day).getDay()]}, ${fmtDate(day)}`;

  return (
    <Page title="Agenda" actions={<Btn kind="primary" onClick={() => openModal('recording', { date: day })}><LuPlus />Agendar gravação</Btn>}>
      {focused && <Card title="Gravação" action={<Btn small kind="plain" onClick={() => go('/agenda')}>Fechar</Btn>}><div className="mb-2 text-sm text-mute">{fmtDate(focused.date)}</div><RecCard r={focused} /></Card>}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Segmented value={view} onChange={setView} items={[['mes', 'Mensal'], ['semana', 'Semanal'], ['dia', 'Diária']]} />
        <Select aria-label="Filtrar estabelecimento" value={who} onChange={(e: any) => setWho(e.target.value)} placeholder="Todos os estabelecimentos" options={data.clients.map((c) => [c.id, c.name])} className="max-w-60" />
      </div>
      <Nav label={label} onPrev={() => shift(-1)} onNext={() => shift(1)} onToday={() => setDay(today())} />

      {view === 'mes' && <>
        <div className="overflow-hidden rounded-2xl border border-line bg-white">
          <div className="grid grid-cols-7 border-b border-line text-center text-xs text-mute">{[1, 2, 3, 4, 5, 6, 0].map((d) => <div key={d} className="py-2">{WD[d]}</div>)}</div>
          <div className="grid grid-cols-7">
            {cells.map((d) => (
              <button key={d} type="button" data-date={d} aria-label={fmtDate(d)}
                onClick={() => { if (day === d && !on(d).length) openModal('recording', { date: d }); setDay(d); }}
                onDoubleClick={() => openModal('recording', { date: d })}
                className={`min-h-14 min-w-0 border-b border-r border-line p-1 text-left align-top md:min-h-24 [&:nth-child(7n)]:border-r-0 ${d === day ? 'bg-soft' : ''} ${d.slice(0, 7) !== day.slice(0, 7) ? 'text-black/30' : ''}`}>
                <span className={`inline-grid size-6 place-items-center rounded-full text-xs ${d === today() ? 'bg-ink text-white' : ''}`}>{+d.slice(8)}</span>
                <span className="mt-1 flex flex-wrap gap-0.5 md:hidden">{on(d).filter((r) => r.status !== 'cancelada').map((r) => <i key={r.id} className="size-1.5 rounded-full bg-ink" />)}</span>
                <span className="hidden md:block">{on(d).slice(0, 3).map((r) => <span key={r.id} className={`mt-0.5 block truncate rounded px-1 text-[11px] ${r.status === 'cancelada' ? 'text-mute line-through' : 'bg-soft text-ink'}`}>{hm(r.start_time)} {client(r.client_id)?.name}</span>)}</span>
              </button>
            ))}
          </div>
        </div>
        <Card title={`${fmtDate(day)}`} action={<Btn small onClick={() => openModal('recording', { date: day })}><LuPlus />Novo neste dia</Btn>}>
          {on(day).length ? <div className="space-y-2">{on(day).map((r) => <RecCard key={r.id} r={r} />)}</div> : <Empty text="Dia livre. Toque de novo na data para agendar." />}
        </Card>
      </>}

      {view === 'semana' && <div className="grid gap-3 lg:grid-cols-7">
        {week.map((d) => <div key={d} className="min-w-0 rounded-2xl border border-line bg-white p-2">
          <button type="button" onClick={() => openModal('recording', { date: d })} className="flex w-full items-center justify-between px-1 py-1 text-sm font-semibold"><span>{WD[parse(d).getDay()]} {fmtShort(d)}</span><LuPlus className="text-mute" /></button>
          <div className="mt-1 space-y-1.5">{on(d).map((r) => <button key={r.id} type="button" onClick={() => openModal('recording', { id: r.id })} className={`block w-full rounded-lg bg-soft p-2 text-left text-xs ${r.status === 'cancelada' ? 'line-through text-mute' : ''}`}><strong>{hm(r.start_time)}</strong> <span className="break-words">{client(r.client_id)?.name}</span></button>)}</div>
        </div>)}
      </div>}

      {view === 'dia' && <Card title="Compromissos do dia">
        {on(day).length ? <div className="space-y-2">{on(day).map((r) => <RecCard key={r.id} r={r} />)}</div> : <Empty text="Nenhuma gravação neste dia." action={<Btn onClick={() => openModal('recording', { date: day })}>Agendar</Btn>} />}
      </Card>}
    </Page>
  );
}
