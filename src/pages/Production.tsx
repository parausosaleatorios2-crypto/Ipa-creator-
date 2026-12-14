import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ChevronRight, Plus, ExternalLink, Check } from 'lucide-react';
import { supabase, must } from '@/lib/supabase';
import { useAsync, notifyDataChanged } from '@/hooks/useAsync';
import { CONTENT_STATUS, CONTENT_TYPES, fmtDate, todayIso, weekStart, weekDates } from '@/lib/format';
import { weeklyProgress } from '@/lib/routine';
import type { Client, Content, ContentStatus, ContentType, Contract, Delivery } from '@/lib/types';
import { Badge, Button, Card, Empty, PageHeader, Progress, Select, Spinner, Tabs, useToast } from '@/components/ui';
import { ContentModal, DeliveryModal } from '@/components/forms/OpsForms';
import { addWeeks, format, parseISO } from 'date-fns';

type Tab = 'progresso' | 'conteudos' | 'entregas';
const FLOW: ContentStatus[] = ['pendente', 'em_producao', 'em_edicao', 'aguardando_aprovacao', 'concluido', 'entregue', 'publicado'];

async function load() {
  const [clients, contracts, contents, deliveries] = await Promise.all([
    supabase.from('clients').select('id,name').eq('status', 'ativo').order('name').then(must),
    supabase.from('contracts').select('*').eq('status', 'ativo').then(must),
    supabase.from('contents').select('*').order('due_date', { ascending: true, nullsFirst: false }).limit(1000).then(must),
    supabase.from('deliveries').select('*').order('due_date').then(must),
  ]);
  return { clients: clients as Pick<Client, 'id' | 'name'>[], contracts: contracts as Contract[], contents: contents as Content[], deliveries: deliveries as Delivery[] };
}

export default function Production() {
  const [params, setParams] = useSearchParams();
  const [tab, setTab] = useState<Tab>((params.get('aba') as Tab) || 'progresso');
  const [ws, setWs] = useState(weekStart());
  const [client, setClient] = useState('');
  const [status, setStatus] = useState<'abertos' | ContentStatus | 'todos'>('abertos');
  const [type, setType] = useState<ContentType | ''>('');
  const [modal, setModal] = useState<null | { kind: 'content' | 'delivery'; item?: Content | Delivery | null; clientId?: string; defaults?: Partial<Content> }>(null);
  const { data, loading, reload, setData } = useAsync(load, []);
  const toast = useToast();

  useEffect(() => { if (params.get('novo')) { setModal({ kind: 'content' }); params.delete('novo'); setParams(params, { replace: true }); } }, [params, setParams]);

  const name = (id: string) => data?.clients.find((c) => c.id === id)?.name ?? '—';
  const filtered = useMemo(() => (data?.contents ?? []).filter((c) =>
    (!client || c.client_id === client) && (!type || c.content_type === type)
    && (status === 'todos' || (status === 'abertos' ? c.status !== 'publicado' && c.status !== 'entregue' : c.status === status))), [data, client, type, status]);

  async function advance(c: Content) {
    const next = FLOW[Math.min(FLOW.length - 1, FLOW.indexOf(c.status) + 1)];
    setData((d) => d && { ...d, contents: d.contents.map((x) => (x.id === c.id ? { ...x, status: next } : x)) });
    const { error } = await supabase.from('contents').update({ status: next }).eq('id', c.id);
    if (error) { toast(error.message, 'error'); reload(true); } else { toast(`${CONTENT_TYPES[c.content_type]} → ${CONTENT_STATUS[next].label}`); notifyDataChanged(); }
  }
  async function deliver(d: Delivery) {
    must(await supabase.from('deliveries').update({ status: 'entregue', delivered_at: todayIso() }).eq('id', d.id));
    await supabase.from('contents').update({ status: 'entregue' }).eq('delivery_id', d.id).in('status', ['concluido', 'aguardando_aprovacao']);
    toast('Entrega concluída'); reload(true);
  }

  /** Gera os itens previstos do pacote para a semana (posts, reels, stories). */
  async function planWeek(ct: Contract) {
    const days = weekDates(ws);
    const existing = (data?.contents ?? []).filter((c) => c.client_id === ct.client_id && !c.is_extra && c.due_date && c.due_date >= days[0] && c.due_date <= days[6]);
    const rows: Partial<Content>[] = [];
    const spread = (n: number) => ({ 1: [2], 2: [1, 3], 3: [0, 2, 4], 4: [0, 1, 3, 4], 5: [0, 1, 2, 3, 4] } as Record<number, number[]>)[Math.min(n, 5)] ?? [];
    const need = (t: ContentType, n: number) => Math.max(0, n - existing.filter((c) => c.content_type === t).length);
    spread(ct.posts_per_week).slice(0, need('post', ct.posts_per_week)).forEach((i, k) => rows.push({ content_type: 'post', due_date: days[i], title: `Post ${k + 1}` }));
    spread(ct.reels_per_week).slice(0, need('reels', ct.reels_per_week)).forEach((i, k) => rows.push({ content_type: 'reels', due_date: days[i], title: `Reels ${k + 1}` }));
    if (ct.stories_per_day > 0 && !existing.some((c) => c.content_type === 'stories'))
      ct.stories_weekdays.forEach((wd) => rows.push({ content_type: 'stories', due_date: days[(wd + 6) % 7], quantity: ct.stories_per_day, title: 'Stories do dia' }));
    if (!rows.length) return toast('A semana já está planejada para este cliente');
    must(await supabase.from('contents').insert(rows.map((r) => ({ ...r, client_id: ct.client_id }))));
    toast(`${rows.length} itens previstos criados`); reload(true);
  }

  return (
    <div>
      <PageHeader title="Produção" subtitle="Conteúdos, progresso dos pacotes e entregas"
        actions={<><Button variant="secondary" onClick={() => setModal({ kind: 'delivery' })}>Nova entrega</Button><Button onClick={() => setModal({ kind: 'content' })}><Plus className="h-4 w-4" /> Novo conteúdo</Button></>} />
      <Tabs value={tab} onChange={setTab} className="mb-4" items={[{ value: 'progresso', label: 'Progresso da semana' }, { value: 'conteudos', label: 'Conteúdos' }, { value: 'entregas', label: 'Entregas' }]} />

      {loading && !data ? <Spinner /> : !data ? null : tab === 'progresso' ? (
        <>
          <div className="mb-4 flex items-center gap-2">
            <Button size="sm" variant="secondary" onClick={() => setWs(format(addWeeks(parseISO(ws), -1), 'yyyy-MM-dd'))}>‹</Button>
            <div className="text-sm text-white">Semana de {fmtDate(ws, 'dd/MM')} a {fmtDate(weekDates(ws)[6], 'dd/MM')}</div>
            <Button size="sm" variant="secondary" onClick={() => setWs(format(addWeeks(parseISO(ws), 1), 'yyyy-MM-dd'))}>›</Button>
          </div>
          {data.contracts.length === 0 ? <Empty title="Nenhum contrato ativo" text="Defina o pacote dos clientes para acompanhar o progresso." /> : (
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {data.contracts.map((ct) => {
                const p = weeklyProgress(data.contents.filter((c) => c.client_id === ct.client_id), ct, ws);
                return (
                  <Card key={ct.id}>
                    <div className="mb-3 flex items-start justify-between gap-2">
                      <div><div className="font-display text-[15px] font-semibold uppercase tracking-wide text-white">{name(ct.client_id)}</div>
                        <div className="text-xs font-semibold uppercase tracking-wider text-lime">{ct.package_name}</div></div>
                      <Button size="sm" variant="ghost" onClick={() => planWeek(ct)}>Planejar</Button>
                    </div>
                    <div className="space-y-3 text-sm">
                      {([['Posts', p.post, 'concluídos'], ['Reels', p.reels, 'concluídos'], ['Stories', p.stories, 'publicados']] as const).map(([l, v, s]) => v.target > 0 && (
                        <div key={l}>
                          <div className="mb-1 flex justify-between"><span className="text-mist/70">{l}</span>
                            <span className={`tabular-nums ${v.done >= v.target ? 'text-lime' : 'text-white'}`}>{v.done} de {v.target} {s}</span></div>
                          <Progress value={v.done} max={v.target} />
                        </div>
                      ))}
                      {p.extras > 0 && <div className="text-xs text-amber-300">+ {p.extras} tarefa(s) extra(s)</div>}
                    </div>
                    <div className="mt-3 flex gap-2">
                      <Button size="sm" variant="secondary" className="flex-1" onClick={() => { setClient(ct.client_id); setTab('conteudos'); }}>Ver conteúdos</Button>
                      <Button size="sm" variant="secondary" onClick={() => setModal({ kind: 'content', clientId: ct.client_id, defaults: { is_extra: true } })}>+ Extra</Button>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </>
      ) : tab === 'conteudos' ? (
        <>
          <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Select value={client} onChange={(e) => setClient(e.target.value)}><option value="">Todos os clientes</option>{data.clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>
            <Select value={type} onChange={(e) => setType(e.target.value as ContentType | '')}><option value="">Todos os tipos</option>{(Object.keys(CONTENT_TYPES) as ContentType[]).map((k) => <option key={k} value={k}>{CONTENT_TYPES[k]}</option>)}</Select>
            <Select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className="col-span-2 sm:col-span-1">
              <option value="abertos">Em aberto</option><option value="todos">Todos os status</option>
              {FLOW.map((s) => <option key={s} value={s}>{CONTENT_STATUS[s].label}</option>)}
            </Select>
          </div>
          {filtered.length === 0 ? <Empty title="Nenhum conteúdo" action={<Button onClick={() => setModal({ kind: 'content', clientId: client })}><Plus className="h-4 w-4" /> Novo conteúdo</Button>} /> : (
            <div className="space-y-2">
              {filtered.map((c) => {
                const late = c.due_date && c.due_date < todayIso() && !['concluido', 'entregue', 'publicado'].includes(c.status);
                return (
                  <div key={c.id} className="flex items-center gap-3 rounded-2xl bg-graphite-800 p-3 ring-1 ring-white/[0.06]">
                    <button className="min-w-0 flex-1 text-left" onClick={() => setModal({ kind: 'content', item: c })}>
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone="blue">{CONTENT_TYPES[c.content_type]}{c.quantity > 1 ? ` ×${c.quantity}` : ''}</Badge>
                        <span className="truncate text-sm font-medium text-white">{name(c.client_id)}</span>
                        {c.is_extra && <Badge tone="amber">Extra</Badge>}
                      </div>
                      <div className="mt-1 truncate text-xs text-mist/55">{c.title ?? 'Sem título'} · <span className={late ? 'text-red-300' : ''}>{c.due_date ? `prev. ${fmtDate(c.due_date, 'dd/MM')}` : 'sem data'}</span></div>
                    </button>
                    <Badge tone={CONTENT_STATUS[c.status].tone} className="hidden sm:inline-flex">{CONTENT_STATUS[c.status].label}</Badge>
                    {c.status !== 'publicado' && (
                      <Button size="sm" variant="secondary" onClick={() => advance(c)} title="Avançar status">
                        <span className="sm:hidden">{CONTENT_STATUS[c.status].label}</span><ChevronRight className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {data.deliveries.length === 0 ? <Empty title="Nenhuma entrega" text="Registre os materiais que precisam ser entregues aos clientes." /> : data.deliveries.map((d) => {
            const linked = data.contents.filter((c) => c.delivery_id === d.id);
            return (
              <Card key={d.id}>
                <div className="flex items-start justify-between gap-2">
                  <button className="text-left" onClick={() => setModal({ kind: 'delivery', item: d })}>
                    <div className="font-medium text-white">{d.title}</div><div className="text-xs text-mist/55">{name(d.client_id)}</div>
                  </button>
                  <Badge tone={d.status === 'entregue' ? 'lime' : d.due_date && d.due_date < todayIso() ? 'red' : 'amber'}>
                    {d.status === 'entregue' ? `Entregue ${fmtDate(d.delivered_at, 'dd/MM')}` : `Prazo ${fmtDate(d.due_date, 'dd/MM')}`}</Badge>
                </div>
                {linked.length > 0 && <div className="mt-2 text-xs text-mist/55">{linked.length} conteúdo(s) vinculado(s)</div>}
                <div className="mt-3 flex gap-2">
                  {d.link && <a href={d.link} target="_blank" rel="noreferrer"><Button size="sm" variant="secondary"><ExternalLink className="h-3.5 w-3.5" /> Arquivos</Button></a>}
                  {d.status === 'pendente' && <Button size="sm" onClick={() => deliver(d)}><Check className="h-3.5 w-3.5" /> Marcar entregue</Button>}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <ContentModal open={modal?.kind === 'content'} onClose={() => { setModal(null); reload(true); }} content={modal?.item as Content | null} clientId={modal?.clientId} defaults={modal?.defaults} />
      <DeliveryModal open={modal?.kind === 'delivery'} onClose={() => { setModal(null); reload(true); }} delivery={modal?.item as Delivery | null} />
    </div>
  );
}
