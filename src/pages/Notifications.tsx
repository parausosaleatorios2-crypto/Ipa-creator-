import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { format } from 'date-fns';
import { ArrowLeft, Check, Clock, Pencil, XCircle, ExternalLink, BellRing } from 'lucide-react';
import { supabase, must } from '@/lib/supabase';
import { useAsync, notifyDataChanged } from '@/hooks/useAsync';
import { todayIso, weekStart } from '@/lib/format';
import type { Notification, Reminder } from '@/lib/types';
import { Badge, Button, Card, Empty, ErrorBox, PageHeader, Spinner, useToast } from '@/components/ui';
import { ReminderModal } from '@/components/forms/OpsForms';
import { Mark } from '@/components/Logo';

const SOURCE: Record<Notification['source'], string> = { lembrete: 'Lembrete', gravacao: 'Gravação', pagamento: 'Pagamento', sistema: 'Sistema' };
const STATUS: Record<Notification['status'], { label: string; tone: 'lime' | 'neutral' | 'amber' | 'red' | 'blue' }> = {
  pendente: { label: 'Pendente', tone: 'neutral' }, enviada: { label: 'Enviada', tone: 'blue' }, concluida: { label: 'Concluída', tone: 'lime' },
  adiada: { label: 'Adiada', tone: 'amber' }, cancelada: { label: 'Cancelada', tone: 'red' },
};

/** Ao concluir um lembrete, marca a tarefa equivalente da rotina de hoje. */
const TASK_MATCH: Record<string, RegExp> = { publicar_stories: /stories/i, publicar_reels: /publicar reels/i, publicar_posts: /publicar post/i, editar_videos: /editar/i, realizar_gravacao: /grava/i };

export async function completeNotification(n: Notification) {
  must(await supabase.from('notifications').update({ status: 'concluida', read_at: n.read_at ?? new Date().toISOString(), snoozed_until: null }).eq('id', n.id));
  if (n.source === 'lembrete' && n.ref_id && n.client_id) {
    const { data: r } = await supabase.from('reminders').select('reminder_type').eq('id', n.ref_id).maybeSingle();
    const re = r && TASK_MATCH[r.reminder_type];
    if (re) {
      const wd = new Date().getDay() || 7;
      const { data: tasks } = await supabase.from('tasks').select('id,title').eq('week_start', weekStart()).eq('weekday', wd).eq('client_id', n.client_id).eq('done', false);
      const hit = (tasks ?? []).find((t) => re.test(t.title));
      if (hit) await supabase.from('tasks').update({ done: true }).eq('id', hit.id);
    }
  }
  if (n.source === 'gravacao' && n.ref_id) await supabase.from('recordings').update({ status: 'confirmada' }).eq('id', n.ref_id).eq('status', 'agendada');
  notifyDataChanged();
}
export async function snoozeNotification(n: Notification, minutes: number) {
  const until = new Date(Date.now() + minutes * 60000).toISOString();
  must(await supabase.from('notifications').update({ status: 'adiada', snoozed_until: until, read_at: n.read_at ?? new Date().toISOString() }).eq('id', n.id));
}

export default function Notifications() {
  const nav = useNavigate();
  const { data, loading, reload } = useAsync(async () =>
    must(await supabase.from('notifications').select('*').not('sent_at', 'is', null).order('scheduled_for', { ascending: false }).limit(100)) as Notification[], []);
  async function markAll() {
    await supabase.from('notifications').update({ read_at: new Date().toISOString() }).is('read_at', null);
    reload(true);
  }
  return (
    <div>
      <PageHeader title="Notificações" subtitle="Histórico dos avisos enviados" actions={<Button variant="secondary" onClick={markAll}>Marcar todas como lidas</Button>} />
      {loading && !data ? <Spinner /> : !data?.length ? <Empty icon={<BellRing className="h-5 w-5" />} title="Nenhuma notificação enviada ainda" text="Crie lembretes e ative as notificações para receber os avisos." action={<Link to="/lembretes"><Button>Lembretes</Button></Link>} /> : (
        <div className="space-y-2">
          {data.map((n) => (
            <button key={n.id} onClick={() => nav(`/notificacao/${n.id}`)} className={`flex w-full items-start gap-3 rounded-2xl p-4 text-left ring-1 transition ${n.read_at ? 'bg-graphite-800/60 ring-white/[0.04]' : 'bg-graphite-800 ring-lime/30'}`}>
              <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-graphite-950"><Mark className="h-5 w-5" /></div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2"><span className="truncate font-medium text-white">{n.title}</span>{!n.read_at && <span className="h-2 w-2 shrink-0 rounded-full bg-lime" />}</div>
                <div className="truncate text-sm text-mist/60">{n.body}</div>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-mist/45"><Badge>{SOURCE[n.source]}</Badge><Badge tone={STATUS[n.status].tone}>{STATUS[n.status].label}</Badge>{format(new Date(n.scheduled_for), 'dd/MM HH:mm')}</div>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Tela aberta ao tocar na notificação: concluir, adiar, editar ou cancelar. */
export function NotificationTargetView() {
  const { id = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const nav = useNavigate();
  const toast = useToast();
  const [editing, setEditing] = useState<Reminder | null>(null);
  const { data, error, loading, reload } = useAsync(async () => {
    const n = must(await supabase.from('notifications').select('*').eq('id', id).single()) as Notification;
    if (!n.read_at) await supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', id);
    const reminder = n.source === 'lembrete' && n.ref_id ? (await supabase.from('reminders').select('*').eq('id', n.ref_id).maybeSingle()).data as Reminder | null : null;
    return { n, reminder };
  }, [id]);

  // Ações vindas dos botões da notificação (Concluir / Adiar)
  useEffect(() => {
    const acao = params.get('acao'); if (!acao || !data) return;
    params.delete('acao'); setParams(params, { replace: true });
    (acao === 'concluir' ? completeNotification(data.n).then(() => toast('Concluído ✓'))
      : snoozeNotification(data.n, 30).then(() => toast('Adiado por 30 minutos'))).then(() => reload(true)).catch((e) => toast(e.message, 'error'));
  }, [params, data, setParams, toast, reload]);

  if (loading && !data) return <Spinner className="py-24" />;
  if (error) return <ErrorBox error={error} />;
  if (!data) return null;
  const { n, reminder } = data;
  const related = n.source === 'gravacao' ? `/agenda?abrir=${n.ref_id}` : n.source === 'pagamento' ? `/financeiro?parcela=${n.ref_id}` : n.client_id ? `/clientes/${n.client_id}` : '/rotina';

  async function act(fn: () => Promise<unknown>, msg: string) {
    try { await fn(); toast(msg); reload(true); } catch (e) { toast((e as Error).message, 'error'); }
  }
  const tomorrow8 = () => { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(8, 0, 0, 0); return Math.round((+d - Date.now()) / 60000); };

  return (
    <div className="mx-auto max-w-lg">
      <button onClick={() => nav(-1)} className="mb-4 inline-flex items-center gap-1.5 text-sm text-mist/60 hover:text-white"><ArrowLeft className="h-4 w-4" /> Voltar</button>
      <Card>
        <div className="flex items-center gap-2 text-xs text-mist/50"><Badge>{SOURCE[n.source]}</Badge><Badge tone={STATUS[n.status].tone}>{STATUS[n.status].label}</Badge>{format(new Date(n.scheduled_for), "dd/MM 'às' HH:mm")}</div>
        <h1 className="mt-3 font-display text-2xl font-semibold text-white">{n.title}</h1>
        {n.body && <p className="mt-1 text-mist/70">{n.body}</p>}
        {n.status === 'adiada' && n.snoozed_until && <p className="mt-2 text-sm text-amber-300">Você será lembrado novamente às {format(new Date(n.snoozed_until), 'HH:mm')}{format(new Date(n.snoozed_until), 'yyyy-MM-dd') !== todayIso() ? ` de ${format(new Date(n.snoozed_until), 'dd/MM')}` : ''}.</p>}

        <div className="mt-6 grid gap-2">
          {n.status !== 'concluida' && <Button size="lg" onClick={() => act(() => completeNotification(n), 'Marcado como concluído ✓')}><Check className="h-5 w-5" /> Marcar como concluída</Button>}
          {n.status !== 'concluida' && (
            <div className="grid grid-cols-3 gap-2">
              {[[15, '15 min'], [60, '1 hora'], [0, 'Amanhã 8h']].map(([m, l]) => (
                <Button key={l as string} variant="secondary" onClick={() => act(() => snoozeNotification(n, (m as number) || tomorrow8()), `Adiado — ${l}`)}><Clock className="h-4 w-4" />{l}</Button>
              ))}
            </div>
          )}
          <Link to={related}><Button variant="secondary" className="w-full"><ExternalLink className="h-4 w-4" /> Abrir tarefa relacionada</Button></Link>
          {reminder && <Button variant="secondary" onClick={() => setEditing(reminder)}><Pencil className="h-4 w-4" /> Editar lembrete</Button>}
          {reminder?.active && (
            <Button variant="danger" onClick={() => act(async () => {
              must(await supabase.from('reminders').update({ active: false }).eq('id', reminder.id));
              await supabase.from('notifications').update({ status: 'cancelada', snoozed_until: null }).eq('id', n.id);
            }, 'Lembrete cancelado — não será mais enviado')}><XCircle className="h-4 w-4" /> Cancelar lembrete</Button>
          )}
        </div>
      </Card>
      <ReminderModal open={!!editing} onClose={() => { setEditing(null); reload(true); }} reminder={editing} />
    </div>
  );
}
