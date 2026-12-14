import { useMemo, useState } from 'react';
import { addWeeks, format, parseISO } from 'date-fns';
import clsx from 'clsx';
import { ChevronLeft, ChevronRight, Sparkles, Plus, Trash2, ArrowUp, ArrowDown, Star, Pencil, Check, X } from 'lucide-react';
import { supabase, must } from '@/lib/supabase';
import { useAsync, notifyDataChanged } from '@/hooks/useAsync';
import { fmtDate, routineDayLabel, weekStart, weekDates, todayIso } from '@/lib/format';
import { suggestWeek } from '@/lib/routine';
import type { Client, Contract, Recording, Task } from '@/lib/types';
import { Button, Card, Checkbox, Empty, IconButton, Input, PageHeader, Progress, Select, Spinner, Stat, Tabs, useToast } from '@/components/ui';
import { Link } from 'react-router-dom';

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

export default function Routine() {
  const [ws, setWs] = useState(weekStart());
  const { data, loading, reload, setData } = useAsync(() => load(ws), [ws]);
  const [client, setClient] = useState('');
  const [scope, setScope] = useState<'semana' | 'hoje'>('semana');
  const [show, setShow] = useState<'todas' | 'pendentes' | 'concluidas'>('todas');
  const [adding, setAdding] = useState<number | null>(null);
  const [draft, setDraft] = useState({ title: '', client_id: '' });
  const [editing, setEditing] = useState<{ id: string; title: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  const days = weekDates(ws);
  const todayIdx = days.indexOf(todayIso());
  const name = (id: string | null) => (id ? data?.clients.find((c) => c.id === id)?.name ?? 'Cliente' : 'Geral');

  const tasks = useMemo(() => (data?.tasks ?? []).filter((t) => (!client || t.client_id === client)
    && (show === 'todas' || (show === 'pendentes' ? !t.done : t.done))), [data, client, show]);
  const all = (data?.tasks ?? []).filter((t) => !client || t.client_id === client);
  const done = all.filter((t) => t.done).length;
  const todayTasks = all.filter((t) => t.weekday === todayIdx + 1);

  const patch = (id: string, p: Partial<Task>) => setData((d) => d && { ...d, tasks: d.tasks.map((t) => (t.id === id ? { ...t, ...p } : t)) });
  async function update(t: Task, p: Partial<Task>) {
    patch(t.id, p);
    const { error } = await supabase.from('tasks').update(p).eq('id', t.id);
    if (error) { toast(error.message, 'error'); reload(true); } else notifyDataChanged();
  }
  async function remove(t: Task) {
    setData((d) => d && { ...d, tasks: d.tasks.filter((x) => x.id !== t.id) });
    must(await supabase.from('tasks').delete().eq('id', t.id));
  }
  async function move(t: Task, dir: -1 | 1) {
    const list = (data?.tasks ?? []).filter((x) => x.weekday === t.weekday).sort((a, b) => a.position - b.position);
    const i = list.findIndex((x) => x.id === t.id); const j = i + dir;
    if (j < 0 || j >= list.length) return;
    const reordered = [...list]; [reordered[i], reordered[j]] = [reordered[j], reordered[i]];
    reordered.forEach((x, k) => patch(x.id, { position: k }));
    await Promise.all(reordered.map((x, k) => supabase.from('tasks').update({ position: k }).eq('id', x.id)));
  }
  async function add(weekday: number) {
    if (!draft.title.trim()) return;
    const pos = (data?.tasks ?? []).filter((x) => x.weekday === weekday).length;
    const row = must(await supabase.from('tasks').insert({ title: draft.title.trim(), client_id: draft.client_id || null, week_start: ws, weekday, position: pos }).select().single()) as Task;
    setData((d) => d && { ...d, tasks: [...d.tasks, row] });
    setDraft((s) => ({ ...s, title: '' }));
  }
  async function generate() {
    if (!data) return;
    setBusy(true);
    try {
      const sugg = suggestWeek(data.contracts, data.recs, ws);
      const existing = new Set(data.tasks.map((t) => `${t.client_id}|${t.weekday}|${t.title}`));
      const counters: Record<number, number> = {};
      data.tasks.forEach((t) => { counters[t.weekday] = Math.max(counters[t.weekday] ?? 0, t.position + 1); });
      const rows = sugg.filter((s) => !existing.has(`${s.client_id}|${s.weekday}|${s.title}`))
        .map((s) => ({ ...s, priority: !!s.priority, week_start: ws, suggested: true, position: (counters[s.weekday] = (counters[s.weekday] ?? 0) + 1) - 1 }));
      if (!rows.length) { toast(data.contracts.length ? 'A rotina sugerida já está completa' : 'Cadastre contratos para gerar a rotina', data.contracts.length ? 'ok' : 'error'); return; }
      must(await supabase.from('tasks').insert(rows));
      toast(`${rows.length} tarefas sugeridas adicionadas`); reload(true);
    } catch (e) { toast((e as Error).message, 'error'); } finally { setBusy(false); }
  }
  async function copyPrevious() {
    const prev = format(addWeeks(parseISO(ws), -1), 'yyyy-MM-dd');
    const old = must(await supabase.from('tasks').select('*').eq('week_start', prev).eq('suggested', false)) as Task[];
    if (!old.length) return toast('Nenhuma tarefa manual na semana anterior', 'error');
    must(await supabase.from('tasks').insert(old.map((t) => ({ title: t.title, client_id: t.client_id, weekday: t.weekday, position: t.position + 100, priority: t.priority, week_start: ws }))));
    toast(`${old.length} tarefas copiadas`); reload(true);
  }

  const dayIndexes = scope === 'hoje' && todayIdx >= 0 ? [todayIdx] : [0, 1, 2, 3, 4, 5, 6];

  return (
    <div>
      <PageHeader title="Rotina da Semana" subtitle="Tudo o que precisa ser feito, de segunda a domingo"
        actions={<><Button variant="secondary" onClick={copyPrevious}>Copiar semana anterior</Button>
          <Button onClick={generate} loading={busy}><Sparkles className="h-4 w-4" /> Gerar rotina sugerida</Button></>} />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <IconButton label="Semana anterior" onClick={() => setWs(format(addWeeks(parseISO(ws), -1), 'yyyy-MM-dd'))}><ChevronLeft className="h-5 w-5" /></IconButton>
        <IconButton label="Próxima semana" onClick={() => setWs(format(addWeeks(parseISO(ws), 1), 'yyyy-MM-dd'))}><ChevronRight className="h-5 w-5" /></IconButton>
        <div className="font-display font-semibold text-white">{fmtDate(days[0], 'dd/MM')} – {fmtDate(days[6], 'dd/MM/yyyy')}</div>
        {ws !== weekStart() && <Button size="sm" variant="ghost" onClick={() => setWs(weekStart())}>Semana atual</Button>}
      </div>

      <div className="mb-4 grid grid-cols-3 gap-3">
        <Stat label="Pendentes" value={all.length - done} />
        <Stat label="Concluídas" value={done} />
        <Stat label="Hoje" value={`${todayTasks.filter((t) => t.done).length}/${todayTasks.length}`} />
      </div>
      <Progress value={done} max={all.length} className="mb-5" />

      <div className="mb-5 flex flex-col gap-2 sm:flex-row">
        <Select value={client} onChange={(e) => setClient(e.target.value)} className="sm:max-w-xs">
          <option value="">Todos os estabelecimentos</option>{data?.clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
        <Tabs value={scope} onChange={setScope} items={[{ value: 'semana', label: 'Semana' }, { value: 'hoje', label: 'Tarefas de hoje' }]} />
        <Tabs value={show} onChange={setShow} items={[{ value: 'todas', label: 'Todas' }, { value: 'pendentes', label: 'Pendentes' }, { value: 'concluidas', label: 'Concluídas' }]} />
      </div>

      {loading && !data ? <Spinner /> : !data ? null : data.tasks.length === 0 ? (
        <Empty title="Semana sem tarefas" text={data.contracts.length ? 'Gere a rotina a partir dos pacotes contratados ou adicione tarefas manualmente.' : 'Cadastre o pacote dos seus clientes para receber sugestões automáticas.'}
          action={data.contracts.length ? <Button onClick={generate} loading={busy}><Sparkles className="h-4 w-4" /> Gerar rotina sugerida</Button> : <Link to="/clientes"><Button>Ir para Clientes</Button></Link>} />
      ) : (
        <div className="space-y-4">
          {dayIndexes.map((i) => {
            const wd = i + 1; const dayTasks = tasks.filter((t) => t.weekday === wd).sort((a, b) => a.position - b.position);
            const groups = new Map<string, Task[]>();
            dayTasks.forEach((t) => groups.set(t.client_id ?? '', [...(groups.get(t.client_id ?? '') ?? []), t]));
            const dDone = all.filter((t) => t.weekday === wd && t.done).length; const dAll = all.filter((t) => t.weekday === wd).length;
            return (
              <Card key={wd} className={clsx(i === todayIdx && 'ring-lime/40')}>
                <div className="mb-3 flex items-center justify-between">
                  <div>
                    <div className={clsx('font-display text-sm font-bold uppercase tracking-wider', i === todayIdx ? 'text-lime' : 'text-white')}>{routineDayLabel(wd)}{i === todayIdx && ' · hoje'}</div>
                    <div className="text-xs text-mist/45">{fmtDate(days[i], 'dd/MM')} · {dDone}/{dAll} concluídas</div>
                  </div>
                  <IconButton label="Adicionar tarefa" onClick={() => { setAdding(adding === wd ? null : wd); setDraft({ title: '', client_id: client }); }}><Plus className="h-5 w-5" /></IconButton>
                </div>

                {adding === wd && (
                  <form className="mb-3 flex flex-col gap-2 rounded-xl bg-white/[0.03] p-3 ring-1 ring-white/[0.06] sm:flex-row" onSubmit={(e) => { e.preventDefault(); add(wd); }}>
                    <Select value={draft.client_id} onChange={(e) => setDraft((s) => ({ ...s, client_id: e.target.value }))} className="sm:w-48">
                      <option value="">Geral</option>{data.clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </Select>
                    <Input autoFocus placeholder="Nova tarefa…" value={draft.title} onChange={(e) => setDraft((s) => ({ ...s, title: e.target.value }))} />
                    <Button type="submit">Adicionar</Button>
                  </form>
                )}

                {dayTasks.length === 0 ? <div className="text-sm text-mist/35">Nenhuma tarefa</div> : (
                  <div className="space-y-3">
                    {[...groups.entries()].map(([cid, list]) => (
                      <div key={cid}>
                        <div className="mb-1 text-xs font-semibold text-mist/55">{name(cid || null)}:</div>
                        <div className="space-y-0.5">
                          {list.map((t) => (
                            <div key={t.id} className="group flex items-center gap-3 rounded-xl px-1 py-1.5 hover:bg-white/[0.03]">
                              <Checkbox checked={t.done} onChange={(v) => update(t, { done: v })} />
                              {editing?.id === t.id ? (
                                <form className="flex flex-1 gap-1" onSubmit={(e) => { e.preventDefault(); update(t, { title: editing.title.trim() || t.title }); setEditing(null); }}>
                                  <Input autoFocus value={editing.title} onChange={(e) => setEditing({ id: t.id, title: e.target.value })} className="h-9" />
                                  <IconButton label="Salvar" type="submit"><Check className="h-4 w-4" /></IconButton>
                                  <IconButton label="Cancelar" type="button" onClick={() => setEditing(null)}><X className="h-4 w-4" /></IconButton>
                                </form>
                              ) : (
                                <span className={clsx('flex-1 text-sm', t.done ? 'text-mist/40 line-through' : 'text-white')}>{t.title}</span>
                              )}
                              {editing?.id !== t.id && (
                                <div className="flex items-center opacity-100 sm:opacity-0 sm:group-hover:opacity-100">
                                  <button onClick={() => update(t, { priority: !t.priority })} className={clsx('p-1.5', t.priority ? 'text-lime' : 'text-mist/35')} title="Prioridade"><Star className="h-3.5 w-3.5" fill={t.priority ? 'currentColor' : 'none'} /></button>
                                  <button onClick={() => move(t, -1)} className="hidden p-1.5 text-mist/40 hover:text-white sm:block" title="Subir"><ArrowUp className="h-3.5 w-3.5" /></button>
                                  <button onClick={() => move(t, 1)} className="hidden p-1.5 text-mist/40 hover:text-white sm:block" title="Descer"><ArrowDown className="h-3.5 w-3.5" /></button>
                                  <select value={t.weekday} onChange={(e) => update(t, { weekday: +e.target.value })} title="Mover para outro dia"
                                    className="w-12 bg-transparent text-xs text-mist/45 outline-none"><option value={1}>Seg</option><option value={2}>Ter</option><option value={3}>Qua</option><option value={4}>Qui</option><option value={5}>Sex</option><option value={6}>Sáb</option><option value={7}>Dom</option></select>
                                  <button onClick={() => setEditing({ id: t.id, title: t.title })} className="p-1.5 text-mist/40 hover:text-white" title="Editar"><Pencil className="h-3.5 w-3.5" /></button>
                                  <button onClick={() => remove(t)} className="p-1.5 text-mist/40 hover:text-red-300" title="Remover"><Trash2 className="h-3.5 w-3.5" /></button>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
