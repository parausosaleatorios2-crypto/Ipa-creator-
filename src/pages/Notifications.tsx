import { useEffect } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { format } from 'date-fns';
import { ArrowLeft, Check, Clock, BellRing } from 'lucide-react';
import { supabase, must } from '@/lib/supabase';
import { useAsync, notifyDataChanged } from '@/hooks/useAsync';
import { todayIso, weekStart } from '@/lib/format';
import type { Notification } from '@/lib/types';
import { Badge, Button, Card, Empty, ErrorBox, PageHeader, Spinner, useToast } from '@/components/ui';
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
  if (n.source === 'lembrete' && n.ref_id) {
    const d = new Date();
    const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    await supabase.from('post_checks').upsert({ reminder_id: n.ref_id, check_date: day }, { onConflict: 'reminder_id,check_date' });
  }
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
              <Mark className="h-9 w-9 shrink-0" />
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
  const { data, error, loading, reload } = useAsync(async () => {
    const n = must(await supabase.from('notifications').select('*').eq('id', id).single()) as Notification;
    if (!n.read_at) await supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', id);
    return { n };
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
  const { n } = data;

  async function act(fn: () => Promise<unknown>, msg: string) {
    try { await fn(); toast(msg); reload(true); } catch (e) { toast((e as Error).message, 'error'); }
  }

  return (
    <div className="mx-auto max-w-lg">
      <button onClick={() => nav(-1)} className="mb-4 inline-flex items-center gap-1.5 text-sm text-mist/60 hover:text-white"><ArrowLeft className="h-4 w-4" /> Voltar</button>
      <Card>
        <div className="flex items-center gap-2 text-xs text-mist/50"><Badge>{SOURCE[n.source]}</Badge><Badge tone={STATUS[n.status].tone}>{STATUS[n.status].label}</Badge>{format(new Date(n.scheduled_for), "dd/MM 'às' HH:mm")}</div>
        <h1 className="mt-3 font-display text-2xl font-semibold text-white">{n.title}</h1>
        {n.body && <p className="mt-1 text-mist/70">{n.body}</p>}
        {n.status === 'adiada' && n.snoozed_until && <p className="mt-2 text-sm text-amber-300">Você será lembrado novamente às {format(new Date(n.snoozed_until), 'HH:mm')}{format(new Date(n.snoozed_until), 'yyyy-MM-dd') !== todayIso() ? ` de ${format(new Date(n.snoozed_until), 'dd/MM')}` : ''}.</p>}

        <div className="mt-6 grid gap-2">
          {n.status !== 'concluida' ? (
            <>
              <Button size="lg" onClick={() => act(() => completeNotification(n), 'Feito ✓')}><Check className="h-5 w-5" /> Já postei</Button>
              <Button size="lg" variant="secondary" onClick={() => act(() => snoozeNotification(n, 30), 'Vou te lembrar de novo em 30 min')}><Clock className="h-5 w-5" /> Lembrar em 30 min</Button>
            </>
          ) : <div className="rounded-2xl bg-lime/10 p-4 text-center font-semibold text-lime">Feito ✓</div>}
          <Link to="/lembretes"><Button variant="ghost" className="w-full">Ver meus lembretes</Button></Link>
        </div>
      </Card>
    </div>
  );
}
