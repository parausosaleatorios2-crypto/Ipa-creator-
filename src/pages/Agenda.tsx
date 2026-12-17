import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { addDays, addMonths, addWeeks, endOfMonth, endOfWeek, format, isSameMonth, parseISO, startOfMonth, startOfWeek } from 'date-fns';
import clsx from 'clsx';
import { ChevronLeft, ChevronRight, Plus, MapPin, Clock } from 'lucide-react';
import { supabase, must } from '@/lib/supabase';
import { useAsync } from '@/hooks/useAsync';
import { iso, todayIso, hhmm, cap, RECORDING_STATUS, dateLocale, isEn } from '@/lib/format';
import type { Recording } from '@/lib/types';
import { Badge, Button, Card, Empty, IconButton, PageHeader, Spinner, Tabs } from '@/components/ui';
import { RecordingModal } from '@/components/forms/OpsForms';

type View = 'mes' | 'semana' | 'dia';
type Rec = Recording & { clients: { name: string } | null };

export default function Agenda() {
  const [params, setParams] = useSearchParams();
  const [view, setView] = useState<View>(() => (window.innerWidth < 640 ? 'semana' : 'mes'));
  const [cursor, setCursor] = useState(() => parseISO(params.get('data') ?? todayIso()));
  const [modal, setModal] = useState<{ rec?: Recording | null; date?: string } | null>(null);

  const range = useMemo(() => {
    if (view === 'mes') return [startOfWeek(startOfMonth(cursor), { weekStartsOn: 1 }), endOfWeek(endOfMonth(cursor), { weekStartsOn: 1 })];
    if (view === 'semana') return [startOfWeek(cursor, { weekStartsOn: 1 }), endOfWeek(cursor, { weekStartsOn: 1 })];
    return [cursor, cursor];
  }, [view, cursor]);

  const { data, loading, reload } = useAsync(async () =>
    must(await supabase.from('recordings').select('*, clients(name)').gte('recording_date', iso(range[0])).lte('recording_date', iso(range[1]))
      .order('recording_date').order('start_time')) as Rec[], [iso(range[0]), iso(range[1])]);

  useEffect(() => {
    if (params.get('novo')) setModal({ date: params.get('data') ?? todayIso() });
    const id = params.get('abrir');
    if (id) supabase.from('recordings').select('*').eq('id', id).single().then(({ data }) => data && setModal({ rec: data as Recording }));
    if (params.get('novo') || id) { params.delete('novo'); params.delete('abrir'); setParams(params, { replace: true }); }
  }, [params, setParams]);

  const byDay = useMemo(() => {
    const m = new Map<string, Rec[]>();
    for (const r of data ?? []) m.set(r.recording_date, [...(m.get(r.recording_date) ?? []), r]);
    return m;
  }, [data]);

  const move = (dir: 1 | -1) => setCursor((c) => (view === 'mes' ? addMonths(c, dir) : view === 'semana' ? addWeeks(c, dir) : addDays(c, dir)));
  const title = view === 'mes' ? format(cursor, isEn() ? 'MMMM yyyy' : "MMMM 'de' yyyy", { locale: dateLocale() })
    : view === 'semana' ? `${format(range[0], 'dd MMM', { locale: dateLocale() })} – ${format(range[1], 'dd MMM yyyy', { locale: dateLocale() })}`
    : format(cursor, isEn() ? 'EEEE, MMMM dd' : "EEEE, dd 'de' MMMM", { locale: dateLocale() });
  const today = todayIso();

  const RecCard = ({ r, compact }: { r: Rec; compact?: boolean }) => (
    <button onClick={(e) => { e.stopPropagation(); setModal({ rec: r }); }}
      className={clsx('w-full rounded-lg text-left transition hover:brightness-110',
        r.status === 'cancelada' ? 'bg-red-500/10 text-red-200/70 line-through' : r.status === 'realizada' ? 'bg-sky-400/10 text-sky-200' : 'bg-lime/15 text-lime',
        compact ? 'truncate px-1.5 py-0.5 text-[11px]' : 'p-3 ring-1 ring-white/[0.06]')}>
      {compact ? <>{hhmm(r.start_time)} {r.clients?.name}</> : (
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="font-medium text-white">{r.clients?.name}</div>
            <div className="mt-0.5 flex items-center gap-1 text-xs text-mist/60"><Clock className="h-3 w-3" />{hhmm(r.start_time)}{r.end_time ? `–${hhmm(r.end_time)}` : ''} · {r.recording_type}</div>
            {r.address && <div className="mt-0.5 flex items-center gap-1 truncate text-xs text-mist/50"><MapPin className="h-3 w-3" />{r.address}</div>}
          </div>
          <Badge tone={RECORDING_STATUS[r.status].tone}>{RECORDING_STATUS[r.status].label}</Badge>
        </div>
      )}
    </button>
  );

  return (
    <div>
      <PageHeader title="Agenda" subtitle="Gravações e captações" actions={<Button onClick={() => setModal({ date: iso(cursor) })}><Plus className="h-4 w-4" /> Nova gravação</Button>} />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1">
          <IconButton label="Anterior" onClick={() => move(-1)}><ChevronLeft className="h-5 w-5" /></IconButton>
          <IconButton label="Próximo" onClick={() => move(1)}><ChevronRight className="h-5 w-5" /></IconButton>
          <div className="ml-2 font-display text-lg font-semibold text-white">{cap(title)}</div>
          <Button size="sm" variant="ghost" className="ml-1" onClick={() => setCursor(new Date())}>Hoje</Button>
        </div>
        <Tabs value={view} onChange={setView} items={[{ value: 'mes', label: 'Mês' }, { value: 'semana', label: 'Semana' }, { value: 'dia', label: 'Dia' }]} />
      </div>

      {loading && !data ? <Spinner /> : view === 'mes' ? (
        <div className="overflow-hidden rounded-2xl bg-graphite-800 ring-1 ring-white/[0.06]">
          <div className="grid grid-cols-7 border-b border-white/[0.06] text-center text-[11px] uppercase tracking-wider text-mist/45">
            {['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'].map((d) => <div key={d} className="py-2">{d}</div>)}
          </div>
          <div className="grid grid-cols-7">
            {Array.from({ length: Math.round((+range[1] - +range[0]) / 86400000) + 1 }, (_, i) => addDays(range[0], i)).map((day) => {
              const k = iso(day); const items = byDay.get(k) ?? [];
              return (
                <div key={k} onClick={() => { setCursor(day); setView('dia'); }}
                  className={clsx('min-h-[76px] cursor-pointer border-b border-r border-white/[0.04] p-1.5 transition hover:bg-white/[0.03] sm:min-h-[104px]', !isSameMonth(day, cursor) && 'opacity-35')}>
                  <div className={clsx('mb-1 grid h-6 w-6 place-items-center rounded-full text-xs', k === today ? 'bg-lime font-bold text-graphite' : 'text-mist/70')}>{format(day, 'd')}</div>
                  <div className="hidden space-y-0.5 sm:block">{items.slice(0, 3).map((r) => <RecCard key={r.id} r={r} compact />)}{items.length > 3 && <div className="text-[10px] text-mist/50">+{items.length - 3}</div>}</div>
                  {items.length > 0 && <div className="flex gap-0.5 sm:hidden">{items.slice(0, 4).map((r) => <span key={r.id} className="h-1.5 w-1.5 rounded-full bg-lime" />)}</div>}
                </div>
              );
            })}
          </div>
        </div>
      ) : view === 'semana' ? (
        <div className="space-y-3">
          {Array.from({ length: 7 }, (_, i) => addDays(range[0], i)).map((day) => {
            const k = iso(day); const items = byDay.get(k) ?? [];
            return (
              <Card key={k} pad={false} className={clsx('p-3', k === today && 'ring-lime/40')}>
                <div className="flex items-center justify-between px-1 pb-2">
                  <button onClick={() => { setCursor(day); setView('dia'); }} className={clsx('text-sm font-semibold', k === today ? 'text-lime' : 'text-white')}>
                    {cap(format(day, isEn() ? 'EEEE, MM/dd' : 'EEEE, dd/MM', { locale: dateLocale() }))}
                  </button>
                  <IconButton label="Adicionar" onClick={() => setModal({ date: k })}><Plus className="h-4 w-4" /></IconButton>
                </div>
                {items.length === 0 ? <div className="px-1 pb-1 text-xs text-mist/35">Sem gravações</div> : <div className="space-y-2">{items.map((r) => <RecCard key={r.id} r={r} />)}</div>}
              </Card>
            );
          })}
        </div>
      ) : (
        <Card>
          {(byDay.get(iso(cursor)) ?? []).length === 0 ? <Empty title="Nenhuma gravação neste dia" action={<Button onClick={() => setModal({ date: iso(cursor) })}><Plus className="h-4 w-4" /> Agendar</Button>} /> : (
            <div className="relative space-y-2">
              {(byDay.get(iso(cursor)) ?? []).map((r) => (
                <div key={r.id} className="flex gap-3"><div className="w-12 pt-3 text-right font-display text-sm font-semibold tabular-nums text-lime">{hhmm(r.start_time)}</div><div className="flex-1"><RecCard r={r} /></div></div>
              ))}
            </div>
          )}
        </Card>
      )}

      <RecordingModal open={!!modal} onClose={() => { setModal(null); reload(true); }} recording={modal?.rec} date={modal?.date} />
    </div>
  );
}
