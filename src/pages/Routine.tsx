import { useEffect, useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import { Plus, Trash2 } from 'lucide-react';
import { supabase, must } from '@/lib/supabase';
import { useAsync, notifyDataChanged } from '@/hooks/useAsync';
import { fmtDate, weekStart, weekDates, todayIso } from '@/lib/format';
import { suggestWeek } from '@/lib/routine';
import type { Client, Contract, Recording, Task } from '@/lib/types';
import { Button, Card, Checkbox, Empty, Input, PageHeader, Progress, Select, Spinner, useToast } from '@/components/ui';

const DAYS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];

async function load(ws: string) {
  const days = weekDates(ws);
  const [tasks, clients, contracts, recs] = await Promise.all([
    supabase.from('tasks').select('*').eq('week_start', ws).order('weekday').order('position').then(must),
    supabase.from('clients').select('id,name').eq('status', 'ativo').order('name').then(must),
    supabase.from('contracts').select('*').eq('status', 'ativo').then(must),
    supabase.from('recordings').select('client_id,recording_date,start_time,status').gte('recording_date', days[0]).lte('recording_date', days[6]).then(must),
  ]);
  return { tasks: tasks as Task[], clients: clients as Pick<Client, 'id' | 'name'>[], contracts: contracts as Contract[], recs: recs as Recording[] };
}

/** Rotina simples: escolha o dia, marque o que fez, adicione o que faltar. */
export default function Routine() {
  const ws = weekStart();
  const days = weekDates(ws);
  const todayIdx = Math.max(0, days.indexOf(todayIso()));
  const [day, setDay] = useState(todayIdx + 1);
  const { data, loading, reload, setData } = useAsync(() => load(ws), [ws]);
  const [title, setTitle] = useState('');
  const [client, setClient] = useState('');
  const toast = useToast();
  const generated = useRef(false);

  // Semana vazia: cria a rotina sugerida a partir dos pacotes, automaticamente
  useEffect(() => {
    if (!data || generated.current || data.tasks.length > 0 || data.contracts.length === 0) return;
    generated.current = true;
    const rows = suggestWeek(data.contracts, data.recs, ws).map((s, i) => ({ ...s, priority: !!s.priority, week_start: ws, suggested: true, position: i }));
    if (rows.length) supabase.from('tasks').insert(rows).then(({ error }) => { if (!error) reload(true); });
  }, [data, ws, reload]);

  const name = (id: string | null) => (id ? data?.clients.find((c) => c.id === id)?.name ?? 'Cliente' : 'Geral');
  const dayTasks = useMemo(() => (data?.tasks ?? []).filter((t) => t.weekday === day).sort((a, b) => Number(a.done) - Number(b.done) || a.position - b.position), [data, day]);
  const groups = useMemo(() => {
    const m = new Map<string, Task[]>();
    dayTasks.forEach((t) => m.set(t.client_id ?? '', [...(m.get(t.client_id ?? '') ?? []), t]));
    return [...m.entries()];
  }, [dayTasks]);
  const doneCount = dayTasks.filter((t) => t.done).length;

  async function toggle(t: Task) {
    setData((d) => d && { ...d, tasks: d.tasks.map((x) => (x.id === t.id ? { ...x, done: !x.done } : x)) });
    const { error } = await supabase.from('tasks').update({ done: !t.done }).eq('id', t.id);
    if (error) { toast(error.message, 'error'); reload(true); } else notifyDataChanged();
  }
  async function remove(t: Task) {
    setData((d) => d && { ...d, tasks: d.tasks.filter((x) => x.id !== t.id) });
    await supabase.from('tasks').delete().eq('id', t.id);
  }
  async function add() {
    if (!title.trim()) return;
    const row = must(await supabase.from('tasks').insert({ title: title.trim(), client_id: client || null, week_start: ws, weekday: day, position: 999 }).select().single()) as Task;
    setData((d) => d && { ...d, tasks: [...d.tasks, row] });
    setTitle('');
  }

  return (
    <div>
      <PageHeader title="Rotina" eyebrow={`Semana de ${fmtDate(days[0], 'dd/MM')} a ${fmtDate(days[6], 'dd/MM')}`} />

      {/* Dias */}
      <div className="no-scrollbar -mx-4 mb-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        {DAYS.map((l, i) => {
          const n = (data?.tasks ?? []).filter((t) => t.weekday === i + 1);
          const left = n.filter((t) => !t.done).length;
          return (
            <button key={l} onClick={() => setDay(i + 1)}
              className={clsx('flex min-w-[64px] flex-col items-center rounded-3xl px-3 py-2.5 ring-1 transition',
                day === i + 1 ? 'bg-lime text-graphite shadow-glow ring-lime' : 'glass text-mist/75 ring-white/[0.07]')}>
              <span className="text-xs font-semibold">{i === todayIdx ? 'Hoje' : l}</span>
              <span className="font-display text-lg font-semibold">{fmtDate(days[i], 'dd')}</span>
              <span className={clsx('mt-0.5 h-1.5 w-1.5 rounded-full', n.length === 0 ? 'bg-transparent' : left === 0 ? 'bg-current' : 'bg-red-400')} />
            </button>
          );
        })}
      </div>

      {/* Adicionar */}
      <form className="mb-4 flex gap-2" onSubmit={(e) => { e.preventDefault(); add(); }}>
        <Input placeholder="Adicionar tarefa…" value={title} onChange={(e) => setTitle(e.target.value)} className="flex-1" />
        <Select value={client} onChange={(e) => setClient(e.target.value)} className="hidden max-w-[180px] sm:block">
          <option value="">Geral</option>{data?.clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
        <Button type="submit" className="h-12 w-12 shrink-0 !px-0" aria-label="Adicionar"><Plus className="h-5 w-5" /></Button>
      </form>

      {loading && !data ? <Spinner /> : !data ? null : (
        <Card>
          {dayTasks.length > 0 && (
            <div className="mb-4">
              <div className="mb-1.5 flex justify-between text-sm"><span className="text-mist/65">{doneCount} de {dayTasks.length} feitas</span></div>
              <Progress value={doneCount} max={dayTasks.length} />
            </div>
          )}
          {dayTasks.length === 0 ? (
            <Empty title="Nada para este dia" text={data.contracts.length ? 'Adicione uma tarefa acima.' : 'Cadastre o pacote dos clientes para a rotina ser montada sozinha.'} />
          ) : (
            <div className="space-y-4">
              {groups.map(([cid, list]) => (
                <div key={cid}>
                  <div className="mb-1 text-xs font-bold uppercase tracking-wider text-mist/50">{name(cid || null)}</div>
                  {list.map((t) => (
                    <div key={t.id} className="flex items-center gap-3 py-2">
                      <Checkbox checked={t.done} onChange={() => toggle(t)} />
                      <button onClick={() => toggle(t)} className={clsx('flex-1 text-left text-[15px]', t.done ? 'text-mist/40 line-through' : 'text-white')}>{t.title}</button>
                      <button onClick={() => remove(t)} className="p-2 text-mist/30 hover:text-red-300" aria-label="Remover"><Trash2 className="h-4 w-4" /></button>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
