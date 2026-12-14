import { useEffect, useState } from 'react';
import { supabase, must } from '@/lib/supabase';
import { todayIso, CONTENT_STATUS, CONTENT_TYPES, REMINDER_TYPES, hhmm, fmtDate } from '@/lib/format';
import { nextOccurrences } from '@/lib/schedule';
import type { Content, ContentStatus, ContentType, Delivery, Frequency, Recording, RecordingStatus, Reminder, ReminderType } from '@/lib/types';
import { Button, DayPicker, Field, Input, Modal, Select, Tabs, Textarea, Toggle, useToast, useConfirm } from '@/components/ui';
import { notifyDataChanged, useAsync } from '@/hooks/useAsync';
import { useAuth } from '@/hooks/useAuth';
import { ClientSelect } from './FinanceForms';

/* ================= Gravação ================= */
export function RecordingModal({ open, onClose, recording, date, clientId }:
  { open: boolean; onClose: () => void; recording?: Recording | null; date?: string; clientId?: string }) {
  const empty = { client_id: '', recording_date: todayIso(), start_time: '14:00', end_time: '16:00', recording_type: 'Captação de vídeo', address: '', notes: '', status: 'agendada' as RecordingStatus, remind_minutes_before: '' as number | '' };
  const [f, setF] = useState(empty);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const set = <K extends keyof typeof empty>(k: K, v: (typeof empty)[K]) => setF((s) => ({ ...s, [k]: v }));

  useEffect(() => {
    if (!open) return;
    setF(recording ? {
      client_id: recording.client_id, recording_date: recording.recording_date, start_time: hhmm(recording.start_time), end_time: hhmm(recording.end_time),
      recording_type: recording.recording_type, address: recording.address ?? '', notes: recording.notes ?? '', status: recording.status,
      remind_minutes_before: recording.remind_minutes_before ?? '',
    } : { ...empty, recording_date: date ?? todayIso(), client_id: clientId ?? '' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, recording, date, clientId]);

  // endereço do cliente como sugestão
  useEffect(() => {
    if (!open || recording || !f.client_id || f.address) return;
    supabase.from('clients').select('address').eq('id', f.client_id).single().then(({ data }) => data?.address && set('address', data.address));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f.client_id]);

  async function save() {
    if (!f.client_id) return toast('Selecione o estabelecimento', 'error');
    if (f.end_time && f.end_time <= f.start_time) return toast('O término precisa ser depois do início', 'error');
    setBusy(true);
    try {
      const { data: ct } = await supabase.from('contracts').select('id').eq('client_id', f.client_id).eq('status', 'ativo').maybeSingle();
      const payload = {
        client_id: f.client_id, recording_date: f.recording_date, start_time: f.start_time, end_time: f.end_time || null,
        recording_type: f.recording_type.trim() || 'Gravação', address: f.address.trim() || null, notes: f.notes.trim() || null,
        status: f.status, remind_minutes_before: f.remind_minutes_before === '' ? null : f.remind_minutes_before, contract_id: ct?.id ?? null,
        ...(recording && recording.recording_date !== f.recording_date ? { rescheduled_from: recording.recording_date } : {}),
      };
      if (recording) must(await supabase.from('recordings').update(payload).eq('id', recording.id));
      else must(await supabase.from('recordings').insert(payload));
      toast(recording && recording.recording_date !== f.recording_date ? 'Gravação reagendada' : 'Gravação salva');
      notifyDataChanged(); onClose();
    } catch (e) { toast((e as Error).message, 'error'); } finally { setBusy(false); }
  }
  async function remove() {
    if (!recording || !(await confirm('Excluir esta gravação definitivamente? (Para manter o histórico, prefira marcar como Cancelada.)'))) return;
    must(await supabase.from('recordings').delete().eq('id', recording.id)); toast('Gravação excluída'); notifyDataChanged(); onClose();
  }

  return (
    <Modal open={open} onClose={onClose} title={recording ? 'Editar gravação' : 'Nova gravação'}
      footer={<>{recording && <Button variant="danger" onClick={remove}>Excluir</Button>}
        <Button variant="secondary" className="flex-1" onClick={onClose}>Cancelar</Button><Button className="flex-1" loading={busy} onClick={save}>Salvar</Button></>}>
      <div className="space-y-4">
        <Field label="Estabelecimento" required><ClientSelect value={f.client_id} onChange={(v) => set('client_id', v)} /></Field>
        <Field label="Tipo de gravação"><Input value={f.recording_type} onChange={(e) => set('recording_type', e.target.value)} list="rec-types" />
          <datalist id="rec-types"><option value="Captação de vídeo" /><option value="Captação de vídeos e imagens" /><option value="Reels" /><option value="Fotos de produto" /><option value="Bastidores / Stories" /></datalist>
        </Field>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Field label="Data" className="col-span-2 sm:col-span-1"><Input type="date" value={f.recording_date} onChange={(e) => set('recording_date', e.target.value)} /></Field>
          <Field label="Início"><Input type="time" value={f.start_time} onChange={(e) => set('start_time', e.target.value)} /></Field>
          <Field label="Término"><Input type="time" value={f.end_time} onChange={(e) => set('end_time', e.target.value)} /></Field>
        </div>
        {recording && (
          <Field label="Status">
            <Tabs value={f.status} onChange={(v) => set('status', v)} items={[
              { value: 'agendada', label: 'Agendada' }, { value: 'confirmada', label: 'Confirmada' }, { value: 'realizada', label: 'Realizada' }, { value: 'cancelada', label: 'Cancelada' }]} />
          </Field>
        )}
        <Field label="Endereço" optional><Input value={f.address} onChange={(e) => set('address', e.target.value)} /></Field>
        <Field label="Lembrete" hint="Notificação antes do horário (vazio = padrão das configurações)">
          <Select value={f.remind_minutes_before} onChange={(e) => set('remind_minutes_before', e.target.value === '' ? '' : +e.target.value)}>
            <option value="">Padrão</option><option value={0}>No horário</option><option value={15}>15 min antes</option><option value={30}>30 min antes</option>
            <option value={60}>1 hora antes</option><option value={120}>2 horas antes</option><option value={1440}>1 dia antes</option>
          </Select>
        </Field>
        <Field label="Observações" optional><Textarea rows={2} value={f.notes} onChange={(e) => set('notes', e.target.value)} /></Field>
      </div>
      {dialog}
    </Modal>
  );
}

/* ================= Conteúdo ================= */
export function ContentModal({ open, onClose, content, clientId, defaults }:
  { open: boolean; onClose: () => void; content?: Content | null; clientId?: string; defaults?: Partial<Content> }) {
  const empty = { client_id: '', content_type: 'post' as ContentType, title: '', due_date: todayIso(), status: 'pendente' as ContentStatus, is_extra: false, quantity: 1, notes: '', delivery_id: '' };
  const [f, setF] = useState(empty);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const set = <K extends keyof typeof empty>(k: K, v: (typeof empty)[K]) => setF((s) => ({ ...s, [k]: v }));
  const { data: deliveries } = useAsync(async () => f.client_id
    ? must(await supabase.from('deliveries').select('*').eq('client_id', f.client_id).eq('status', 'pendente').order('due_date')) as Delivery[] : [], [f.client_id]);

  useEffect(() => {
    if (!open) return;
    setF(content ? {
      client_id: content.client_id, content_type: content.content_type, title: content.title ?? '', due_date: content.due_date ?? '', status: content.status,
      is_extra: content.is_extra, quantity: content.quantity, notes: content.notes ?? '', delivery_id: content.delivery_id ?? '',
    } : { ...empty, client_id: clientId ?? '', ...(defaults as object) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, content, clientId]);

  async function save() {
    if (!f.client_id) return toast('Selecione o estabelecimento', 'error');
    setBusy(true);
    try {
      const payload = { client_id: f.client_id, content_type: f.content_type, title: f.title.trim() || null, due_date: f.due_date || null, status: f.status,
        is_extra: f.is_extra, quantity: Math.max(1, f.quantity), notes: f.notes.trim() || null, delivery_id: f.delivery_id || null };
      if (content) must(await supabase.from('contents').update(payload).eq('id', content.id));
      else must(await supabase.from('contents').insert(payload));
      toast('Conteúdo salvo'); notifyDataChanged(); onClose();
    } catch (e) { toast((e as Error).message, 'error'); } finally { setBusy(false); }
  }
  async function remove() {
    if (!content || !(await confirm('Excluir este conteúdo?'))) return;
    must(await supabase.from('contents').delete().eq('id', content.id)); toast('Conteúdo excluído'); notifyDataChanged(); onClose();
  }

  return (
    <Modal open={open} onClose={onClose} title={content ? 'Editar conteúdo' : 'Novo conteúdo'}
      footer={<>{content && <Button variant="danger" onClick={remove}>Excluir</Button>}
        <Button variant="secondary" className="flex-1" onClick={onClose}>Cancelar</Button><Button className="flex-1" loading={busy} onClick={save}>Salvar</Button></>}>
      <div className="space-y-4">
        <Field label="Estabelecimento" required><ClientSelect value={f.client_id} onChange={(v) => set('client_id', v)} /></Field>
        <Field label="Tipo de conteúdo">
          <Tabs value={f.content_type} onChange={(v) => set('content_type', v)} items={(Object.keys(CONTENT_TYPES) as ContentType[]).map((k) => ({ value: k, label: CONTENT_TYPES[k] }))} />
        </Field>
        <Field label="Título / descrição" optional><Input value={f.title} onChange={(e) => set('title', e.target.value)} placeholder="Ex.: Reels do lanche da semana" /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Data prevista"><Input type="date" value={f.due_date} onChange={(e) => set('due_date', e.target.value)} /></Field>
          <Field label="Quantidade" hint={f.content_type === 'stories' ? 'Ex.: 3 stories' : undefined}><Input type="number" min={1} value={f.quantity} onChange={(e) => set('quantity', +e.target.value)} /></Field>
        </div>
        <Field label="Status">
          <Select value={f.status} onChange={(e) => set('status', e.target.value as ContentStatus)}>
            {(Object.keys(CONTENT_STATUS) as ContentStatus[]).map((k) => <option key={k} value={k}>{CONTENT_STATUS[k].label}</option>)}
          </Select>
        </Field>
        {deliveries && deliveries.length > 0 && (
          <Field label="Entrega vinculada" optional>
            <Select value={f.delivery_id} onChange={(e) => set('delivery_id', e.target.value)}>
              <option value="">Nenhuma</option>
              {deliveries.map((d) => <option key={d.id} value={d.id}>{d.title}{d.due_date ? ` · ${fmtDate(d.due_date, 'dd/MM')}` : ''}</option>)}
            </Select>
          </Field>
        )}
        <Toggle checked={f.is_extra} onChange={(v) => set('is_extra', v)} label="Tarefa extra (fora do pacote)" />
        <Field label="Observações" optional><Textarea rows={2} value={f.notes} onChange={(e) => set('notes', e.target.value)} /></Field>
      </div>
      {dialog}
    </Modal>
  );
}

/* ================= Entrega ================= */
export function DeliveryModal({ open, onClose, delivery, clientId }: { open: boolean; onClose: () => void; delivery?: Delivery | null; clientId?: string }) {
  const empty = { client_id: '', title: '', due_date: todayIso(), link: '', notes: '', status: 'pendente' as Delivery['status'], delivered_at: '' };
  const [f, setF] = useState(empty);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const set = <K extends keyof typeof empty>(k: K, v: (typeof empty)[K]) => setF((s) => ({ ...s, [k]: v }));
  useEffect(() => {
    if (!open) return;
    setF(delivery ? { client_id: delivery.client_id, title: delivery.title, due_date: delivery.due_date ?? '', link: delivery.link ?? '', notes: delivery.notes ?? '',
      status: delivery.status, delivered_at: delivery.delivered_at ?? '' } : { ...empty, client_id: clientId ?? '' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, delivery, clientId]);
  async function save() {
    if (!f.client_id || !f.title.trim()) return toast('Informe o estabelecimento e o título', 'error');
    setBusy(true);
    try {
      const payload = { client_id: f.client_id, title: f.title.trim(), due_date: f.due_date || null, link: f.link.trim() || null, notes: f.notes.trim() || null,
        status: f.status, delivered_at: f.status === 'entregue' ? (f.delivered_at || todayIso()) : null };
      if (delivery) must(await supabase.from('deliveries').update(payload).eq('id', delivery.id));
      else must(await supabase.from('deliveries').insert(payload));
      toast('Entrega salva'); notifyDataChanged(); onClose();
    } catch (e) { toast((e as Error).message, 'error'); } finally { setBusy(false); }
  }
  return (
    <Modal open={open} onClose={onClose} title={delivery ? 'Editar entrega' : 'Nova entrega'}
      footer={<><Button variant="secondary" className="flex-1" onClick={onClose}>Cancelar</Button><Button className="flex-1" loading={busy} onClick={save}>Salvar</Button></>}>
      <div className="space-y-4">
        <Field label="Estabelecimento" required><ClientSelect value={f.client_id} onChange={(v) => set('client_id', v)} /></Field>
        <Field label="O que será entregue" required><Input value={f.title} onChange={(e) => set('title', e.target.value)} placeholder="Ex.: 4 Reels editados — dezembro" /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Prazo"><Input type="date" value={f.due_date} onChange={(e) => set('due_date', e.target.value)} /></Field>
          <Field label="Situação"><Select value={f.status} onChange={(e) => set('status', e.target.value as Delivery['status'])}><option value="pendente">Pendente</option><option value="entregue">Entregue</option></Select></Field>
        </div>
        <Field label="Link dos arquivos" optional><Input type="url" value={f.link} onChange={(e) => set('link', e.target.value)} placeholder="Google Drive, WeTransfer…" /></Field>
        <Field label="Observações" optional><Textarea rows={2} value={f.notes} onChange={(e) => set('notes', e.target.value)} /></Field>
      </div>
    </Modal>
  );
}

/* ================= Lembrete ================= */
export function ReminderModal({ open, onClose, reminder, clientId }: { open: boolean; onClose: () => void; reminder?: Reminder | null; clientId?: string }) {
  const { profile } = useAuth();
  const empty = { client_id: '', reminder_type: 'publicar_stories' as ReminderType, title: '', body: '', remind_time: '08:00', weekdays: [1, 2, 3, 4, 5],
    frequency: 'semanal' as Frequency, start_date: todayIso(), end_date: '', active: true };
  const [f, setF] = useState(empty);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const set = <K extends keyof typeof empty>(k: K, v: (typeof empty)[K]) => setF((s) => ({ ...s, [k]: v }));

  useEffect(() => {
    if (!open) return;
    setF(reminder ? { client_id: reminder.client_id ?? '', reminder_type: reminder.reminder_type, title: reminder.title, body: reminder.body ?? '',
      remind_time: hhmm(reminder.remind_time), weekdays: reminder.weekdays, frequency: reminder.frequency, start_date: reminder.start_date,
      end_date: reminder.end_date ?? '', active: reminder.active }
      : { ...empty, client_id: clientId ?? '', remind_time: hhmm(profile?.default_reminder_time) || '08:00' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, reminder, clientId]);

  const autoTitle = REMINDER_TYPES[f.reminder_type];
  const preview = nextOccurrences({ ...f, end_date: f.end_date || null, remind_time: f.remind_time }, todayIso(), 4);

  async function save() {
    if (f.frequency === 'semanal' && f.weekdays.length === 0) return toast('Escolha ao menos um dia da semana', 'error');
    setBusy(true);
    try {
      const payload = { client_id: f.client_id || null, reminder_type: f.reminder_type, title: f.title.trim() || autoTitle, body: f.body.trim() || null,
        remind_time: f.remind_time, weekdays: f.weekdays, frequency: f.frequency, start_date: f.start_date, end_date: f.end_date || null, active: f.active };
      if (reminder) must(await supabase.from('reminders').update(payload).eq('id', reminder.id));
      else must(await supabase.from('reminders').insert(payload));
      toast('Lembrete salvo'); notifyDataChanged(); onClose();
    } catch (e) { toast((e as Error).message, 'error'); } finally { setBusy(false); }
  }
  async function remove() {
    if (!reminder || !(await confirm('Cancelar e excluir este lembrete? As próximas notificações não serão enviadas.'))) return;
    must(await supabase.from('reminders').delete().eq('id', reminder.id)); toast('Lembrete excluído'); notifyDataChanged(); onClose();
  }

  return (
    <Modal open={open} onClose={onClose} title={reminder ? 'Editar lembrete' : 'Novo lembrete'}
      footer={<>{reminder && <Button variant="danger" onClick={remove}>Excluir</Button>}
        <Button variant="secondary" className="flex-1" onClick={onClose}>Cancelar</Button><Button className="flex-1" loading={busy} onClick={save}>Salvar</Button></>}>
      <div className="space-y-4">
        <Field label="Estabelecimento" optional><ClientSelect value={f.client_id} onChange={(v) => set('client_id', v)} allowEmpty="Geral (sem estabelecimento)" /></Field>
        <Field label="Tipo de tarefa">
          <Select value={f.reminder_type} onChange={(e) => set('reminder_type', e.target.value as ReminderType)}>
            {(Object.keys(REMINDER_TYPES) as ReminderType[]).map((k) => <option key={k} value={k}>{REMINDER_TYPES[k]}</option>)}
          </Select>
        </Field>
        <Field label="Texto da notificação" optional hint={`Se vazio: “${autoTitle}”`}><Input value={f.title} onChange={(e) => set('title', e.target.value)} placeholder="Ex.: Está na hora de publicar os stories de hoje." /></Field>
        <Field label="Repetição">
          <Tabs value={f.frequency} onChange={(v) => set('frequency', v)} items={[{ value: 'unica', label: 'Uma vez' }, { value: 'diaria', label: 'Diária' }, { value: 'semanal', label: 'Dias da semana' }, { value: 'mensal', label: 'Mensal' }]} />
        </Field>
        {f.frequency === 'semanal' && (
          <Field label="Dias da semana">
            <div className="space-y-2">
              <DayPicker value={f.weekdays} onChange={(v) => set('weekdays', v)} />
              <div className="flex gap-2 text-xs">
                <button type="button" className="text-lime" onClick={() => set('weekdays', [1, 2, 3, 4, 5])}>Seg a sex</button>
                <button type="button" className="text-mist/60" onClick={() => set('weekdays', [0, 1, 2, 3, 4, 5, 6])}>Todos</button>
              </div>
            </div>
          </Field>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Horário"><Input type="time" value={f.remind_time} onChange={(e) => set('remind_time', e.target.value)} /></Field>
          <Field label={f.frequency === 'unica' ? 'Data' : 'Início'}><Input type="date" value={f.start_date} onChange={(e) => set('start_date', e.target.value)} /></Field>
        </div>
        {f.frequency !== 'unica' && <Field label="Término" optional><Input type="date" value={f.end_date} onChange={(e) => set('end_date', e.target.value)} /></Field>}
        <Toggle checked={f.active} onChange={(v) => set('active', v)} label={f.active ? 'Ativo' : 'Desativado'} />
        {f.active && preview.length > 0 && (
          <div className="rounded-2xl bg-white/[0.03] p-3 text-xs text-mist/60 ring-1 ring-white/[0.06]">
            Próximos avisos: {preview.map((p) => fmtDate(p.slice(0, 10), 'EEE dd/MM') + ' ' + p.slice(11)).join(' · ')}
          </div>
        )}
      </div>
      {dialog}
    </Modal>
  );
}
