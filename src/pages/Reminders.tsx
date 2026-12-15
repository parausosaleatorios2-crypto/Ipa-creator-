import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, Wand2 } from 'lucide-react';
import { supabase, must } from '@/lib/supabase';
import { useAsync, notifyDataChanged } from '@/hooks/useAsync';
import { hhmm, REMINDER_TYPES, WEEKDAYS_SHORT, fmtDate } from '@/lib/format';
import type { Client, Contract, Reminder } from '@/lib/types';
import { Badge, Button, Card, Empty, PageHeader, Select, Spinner, Toggle, useToast } from '@/components/ui';
import { ReminderModal } from '@/components/forms/OpsForms';
import { PushCard } from '@/components/PushCard';

const freqLabel = (r: Reminder) => r.frequency === 'unica' ? `Uma vez · ${fmtDate(r.start_date, 'dd/MM')}` : r.frequency === 'diaria' ? 'Todos os dias'
  : r.frequency === 'mensal' ? `Todo dia ${+r.start_date.slice(8)}` : r.weekdays.length === 5 && !r.weekdays.includes(0) && !r.weekdays.includes(6) ? 'Segunda a sexta'
  : r.weekdays.length === 7 ? 'Todos os dias' : r.weekdays.map((d) => WEEKDAYS_SHORT[d]).join(', ');

export default function Reminders() {
  const [params, setParams] = useSearchParams();
  const [modal, setModal] = useState<{ item?: Reminder | null } | null>(null);
  const [client, setClient] = useState('');
  const toast = useToast();
  const { data, loading, reload, setData } = useAsync(async () => {
    const [rem, clients] = await Promise.all([
      supabase.from('reminders').select('*').order('remind_time').then(must),
      supabase.from('clients').select('id,name').order('name').then(must),
    ]);
    return { rem: rem as Reminder[], clients: clients as Pick<Client, 'id' | 'name'>[] };
  }, []);
  useEffect(() => { if (params.get('novo')) { setModal({}); params.delete('novo'); setParams(params, { replace: true }); } }, [params, setParams]);

  const name = (id: string | null) => (id ? data?.clients.find((c) => c.id === id)?.name ?? '—' : 'Geral');
  const list = (data?.rem ?? []).filter((r) => !client || r.client_id === client);

  async function toggle(r: Reminder, active: boolean) {
    setData((d) => d && { ...d, rem: d.rem.map((x) => (x.id === r.id ? { ...x, active } : x)) });
    const { error } = await supabase.from('reminders').update({ active }).eq('id', r.id);
    if (error) { toast(error.message, 'error'); reload(true); } else notifyDataChanged();
  }

  /** Cria os lembretes padrão a partir dos pacotes ativos. */
  async function createDefaults() {
    const contracts = must(await supabase.from('contracts').select('*').eq('status', 'ativo')) as Contract[];
    const existing = new Set((data?.rem ?? []).map((r) => `${r.client_id}|${r.reminder_type}`));
    const rows = contracts.flatMap((c) => {
      const out = [];
      if (c.stories_per_day > 0 && !existing.has(`${c.client_id}|publicar_stories`))
        out.push({ client_id: c.client_id, reminder_type: 'publicar_stories', title: 'Está na hora de publicar os stories de hoje.', remind_time: '08:00', weekdays: c.stories_weekdays, frequency: 'semanal' });
      if (c.reels_per_week > 0 && !existing.has(`${c.client_id}|publicar_reels`))
        out.push({ client_id: c.client_id, reminder_type: 'publicar_reels', title: 'Não se esqueça de publicar o Reels programado para hoje.', remind_time: '11:00',
          weekdays: ({ 1: [3], 2: [2, 4], 3: [1, 3, 5] } as Record<number, number[]>)[Math.min(3, c.reels_per_week)], frequency: 'semanal' });
      if (c.posts_per_week > 0 && !existing.has(`${c.client_id}|publicar_posts`))
        out.push({ client_id: c.client_id, reminder_type: 'publicar_posts', title: 'Hora de publicar o post de hoje.', remind_time: '18:00',
          weekdays: ({ 1: [3], 2: [2, 4], 3: [1, 3, 5] } as Record<number, number[]>)[Math.min(3, c.posts_per_week)], frequency: 'semanal' });
      return out;
    });
    if (!rows.length) return toast(contracts.length ? 'Os lembretes padrão já existem' : 'Nenhum contrato ativo', contracts.length ? 'ok' : 'error');
    must(await supabase.from('reminders').insert(rows));
    toast(`${rows.length} lembretes criados`); notifyDataChanged(); reload(true);
  }

  return (
    <div>
      <PageHeader title="Lembretes" eyebrow="Notificações" subtitle="Avisos para postar Stories, Reels e posts de cada cliente"
        actions={<><Button variant="secondary" onClick={createDefaults}><Wand2 className="h-4 w-4" /> Criar a partir dos pacotes</Button>
          <Button onClick={() => setModal({})}><Plus className="h-4 w-4" /> Novo lembrete</Button></>} />
      <div className="mb-5"><PushCard /></div>
      <Select value={client} onChange={(e) => setClient(e.target.value)} className="mb-4 sm:max-w-xs">
        <option value="">Todos</option>{data?.clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      </Select>
      {loading && !data ? <Spinner /> : list.length === 0 ? (
        <Empty title="Nenhum lembrete" text="Ex.: Restaurante Sabor da Casa · segunda a sexta · 08:00 · Stories" action={<Button onClick={() => setModal({})}><Plus className="h-4 w-4" /> Criar lembrete</Button>} />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {list.map((r) => (
            <Card key={r.id} className={r.active ? '' : 'opacity-60'}>
              <div className="flex items-start gap-3">
                <button onClick={() => setModal({ item: r })} className="flex-1 text-left">
                  <div className="flex items-baseline gap-2"><span className="font-display text-2xl font-semibold tabular-nums text-lime">{hhmm(r.remind_time)}</span>
                    <span className="text-xs text-mist/55">{freqLabel(r)}</span></div>
                  <div className="mt-1 font-medium text-white">{name(r.client_id)}</div>
                  <div className="text-sm text-mist/65">{r.title}</div>
                  <div className="mt-2 flex flex-wrap gap-1.5"><Badge>{REMINDER_TYPES[r.reminder_type]}</Badge>{r.end_date && <Badge tone="amber">até {fmtDate(r.end_date, 'dd/MM')}</Badge>}</div>
                </button>
                <Toggle checked={r.active} onChange={(v) => toggle(r, v)} />
              </div>
            </Card>
          ))}
        </div>
      )}
      <ReminderModal open={!!modal} onClose={() => { setModal(null); reload(true); }} reminder={modal?.item} />
    </div>
  );
}
