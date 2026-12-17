import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { supabase, must } from '@/lib/supabase';
import { money, moneyBRL, todayIso, fmtDate, PAYMENT_METHODS, INSTALLMENT_STATUS } from '@/lib/format';
import { splitAmount } from '@/lib/finance';
import type { InstallmentRow, Invoice, Package, PaymentMethod } from '@/lib/types';
import { Badge, Button, Field, Input, Modal, MoneyInput, Select, Tabs, Textarea, useConfirm, useToast } from '@/components/ui';
import { notifyDataChanged, useAsync } from '@/hooks/useAsync';
import { fetchClientOptions } from '@/lib/data';

/** Botão "Excluir cobrança" — para quando uma cobrança foi lançada por engano. */
export function DeleteInvoiceButton({ invoiceId, onDone }: { invoiceId: string; onDone: () => void }) {
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const [busy, setBusy] = useState(false);
  async function run() {
    if (!(await confirm('Excluir esta cobrança e todas as parcelas dela? Se for de uma captação avulsa, a captação também é apagada.'))) return;
    setBusy(true);
    try {
      const { data, error } = await supabase.rpc('delete_invoice', { p_invoice: invoiceId });
      if (error) throw error;
      toast(data === 'captacao' ? 'Cobrança e captação excluídas' : 'Cobrança excluída');
      notifyDataChanged(); onDone();
    } catch (e) { toast((e as Error).message, 'error'); } finally { setBusy(false); }
  }
  return (
    <>
      <button type="button" onClick={run} disabled={busy}
        className="press flex w-full items-center justify-center gap-2 rounded-2xl border border-red-500/30 bg-red-500/[0.06] px-4 py-3 text-sm font-semibold text-red-500 disabled:opacity-50">
        <Trash2 className="h-4 w-4" /> {busy ? 'Excluindo…' : 'Excluir cobrança'}
      </button>
      {dialog}
    </>
  );
}

export function ClientSelect({ value, onChange, required, allowEmpty, includeInactive }:
  { value: string; onChange: (id: string) => void; required?: boolean; allowEmpty?: string; includeInactive?: boolean }) {
  const { data } = useAsync(() => fetchClientOptions(includeInactive), [includeInactive]);
  return (
    <Select value={value} onChange={(e) => onChange(e.target.value)} required={required}>
      <option value="">{allowEmpty ?? 'Selecione o estabelecimento…'}</option>
      {data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
    </Select>
  );
}

/* ---------- Registrar pagamento (total ou parcial) ---------- */
export function PaymentModal({ open, onClose, installment, clientId: initialClient }:
  { open: boolean; onClose: () => void; installment?: InstallmentRow | null; clientId?: string }) {
  const [clientId, setClientId] = useState('');
  const [instId, setInstId] = useState('');
  const [amount, setAmount] = useState<number | ''>('');
  const [date, setDate] = useState(todayIso());
  const [method, setMethod] = useState<PaymentMethod>('pix');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  useEffect(() => {
    if (!open) return;
    setClientId(installment?.client_id ?? initialClient ?? ''); setInstId(installment?.id ?? '');
    setAmount(installment ? Number(installment.balance) : ''); setDate(todayIso()); setMethod('pix'); setNotes('');
  }, [open, installment, initialClient]);

  const { data: open_ } = useAsync(async () => {
    if (!clientId) return [] as InstallmentRow[];
    return must(await supabase.from('installments_status').select('*').eq('client_id', clientId).neq('status', 'pago').order('due_date')) as InstallmentRow[];
  }, [clientId, open]);
  const inst = open_?.find((i) => i.id === instId) ?? (installment?.id === instId ? installment : undefined);
  // preenche o saldo ao escolher a parcela (só quando a parcela muda)
  useEffect(() => { if (inst) setAmount(Number(inst.balance)); }, [inst?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const remaining = inst ? Math.max(0, Number(inst.balance) - Number(amount || 0)) : 0;

  async function save() {
    if (!inst) return toast('Selecione a parcela', 'error');
    if (!amount || amount <= 0) return toast('Informe o valor recebido', 'error');
    if (amount > Number(inst.balance) + 0.001) return toast(`O valor excede o saldo de ${moneyBRL(inst.balance)}`, 'error');
    setBusy(true);
    try {
      must(await supabase.from('payments').insert({ installment_id: inst.id, client_id: inst.client_id, amount, paid_at: date, method, notes: notes.trim() || null }));
      toast(remaining > 0 ? `Pagamento parcial registrado — faltam ${moneyBRL(remaining)}` : 'Pagamento registrado ✓');
      notifyDataChanged(); onClose();
    } catch (e) { toast((e as Error).message, 'error'); } finally { setBusy(false); }
  }

  return (
    <Modal open={open} onClose={onClose} title="Registrar pagamento"
      footer={<><Button variant="secondary" className="flex-1" onClick={onClose}>Cancelar</Button><Button className="flex-1" loading={busy} onClick={save}>Registrar</Button></>}>
      <div className="space-y-4">
        {!installment && (
          <>
            <Field label="Estabelecimento" required><ClientSelect value={clientId} onChange={(v) => { setClientId(v); setInstId(''); setAmount(''); }} includeInactive /></Field>
            {clientId && (
              <Field label="Parcela / cobrança" required>
                {open_ && open_.length === 0 ? <div className="rounded-xl bg-lime/10 p-3 text-sm text-lime">Nenhum valor em aberto para este cliente 🎉</div> : (
                  <Select value={instId} onChange={(e) => { setInstId(e.target.value); setAmount(''); }}>
                    <option value="">Selecione…</option>
                    {open_?.map((i) => (
                      <option key={i.id} value={i.id}>{fmtDate(i.due_date, 'dd/MM')} · {i.label ?? i.invoice_description} · saldo {moneyBRL(i.balance)}{i.status === 'atrasado' ? ' (atrasado)' : ''}</option>
                    ))}
                  </Select>
                )}
              </Field>
            )}
          </>
        )}
        {inst && (
          <div className="flex items-center justify-between rounded-2xl bg-graphite-950/60 p-4 ring-1 ring-white/[0.06]">
            <div>
              <div className="text-sm font-medium text-white">{inst.client_name}</div>
              <div className="text-xs text-mist/55">{inst.label ?? inst.invoice_description} · vence {fmtDate(inst.due_date)}</div>
            </div>
            <div className="text-right">
              <div className="text-xs text-mist/50">Saldo</div>
              <div className="font-display text-lg font-semibold tabular-nums text-white">{moneyBRL(inst.balance)}</div>
            </div>
          </div>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Valor recebido" hint={inst && remaining > 0 ? `Restará ${moneyBRL(remaining)}` : undefined}>
            <MoneyInput value={amount} onChange={setAmount} />
          </Field>
          <Field label="Data"><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        </div>
        <Field label="Forma de pagamento">
          <Tabs value={method} onChange={setMethod} items={(Object.keys(PAYMENT_METHODS) as PaymentMethod[]).map((k) => ({ value: k, label: PAYMENT_METHODS[k] }))} />
        </Field>
        <Field label="Observações" optional><Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
        {installment?.invoice_id && Number(installment.received) === 0 && (
          <div className="border-t border-white/[0.07] pt-4">
            <div className="mb-2 text-xs text-mist/60">Lançou essa cobrança por engano?</div>
            <DeleteInvoiceButton invoiceId={installment.invoice_id} onDone={onClose} />
          </div>
        )}
      </div>
    </Modal>
  );
}

/* ---------- Captação avulsa ---------- */
export function CaptureModal({ open, onClose, clientId: initial }: { open: boolean; onClose: () => void; clientId?: string }) {
  const [clientId, setClientId] = useState('');
  const [type, setType] = useState<'video' | 'video_foto'>('video');
  const [hours, setHours] = useState<number | ''>(1);
  const [rate, setRate] = useState<number | ''>(150);
  const [date, setDate] = useState(todayIso());
  const [notes, setNotes] = useState('');
  const [schedule, setSchedule] = useState(true);
  const [start, setStart] = useState('14:00');
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const { data: pkgs } = useAsync(async () => must(await supabase.from('packages').select('*').eq('kind', 'avulso')) as Package[], []);
  const rateFor = (t: string) => Number(pkgs?.find((p) => p.capture_type === t)?.hourly_rate ?? (t === 'video' ? 150 : 200));

  useEffect(() => { if (open) { setClientId(initial ?? ''); setType('video'); setHours(1); setRate(rateFor('video')); setDate(todayIso()); setNotes(''); setSchedule(true); } },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [open, initial, pkgs]);
  const total = Math.round(Number(hours || 0) * Number(rate || 0) * 100) / 100;

  async function save() {
    if (!clientId) return toast('Selecione o estabelecimento', 'error');
    if (!hours || hours <= 0) return toast('Informe a quantidade de horas', 'error');
    setBusy(true);
    try {
      must(await supabase.from('captures').insert({ client_id: clientId, capture_type: type, hours, hourly_rate: rate || 0, capture_date: date, notes: notes.trim() || null }));
      if (schedule) {
        const [h, m] = start.split(':').map(Number);
        const endMin = h * 60 + m + Math.round(Number(hours) * 60);
        const end = endMin < 24 * 60 ? `${String(Math.floor(endMin / 60)).padStart(2, '0')}:${String(endMin % 60).padStart(2, '0')}` : null;
        await supabase.from('recordings').insert({ client_id: clientId, recording_date: date, start_time: start, end_time: end,
          recording_type: type === 'video' ? 'Captação avulsa — vídeos' : 'Captação avulsa — vídeos e imagens', notes: notes.trim() || null });
      }
      toast(`Captação registrada — ${moneyBRL(total)}`); notifyDataChanged(); onClose();
    } catch (e) { toast((e as Error).message, 'error'); } finally { setBusy(false); }
  }

  return (
    <Modal open={open} onClose={onClose} title="Captação avulsa"
      footer={<><Button variant="secondary" className="flex-1" onClick={onClose}>Cancelar</Button><Button className="flex-1" loading={busy} onClick={save}>Salvar · {moneyBRL(total)}</Button></>}>
      <div className="space-y-4">
        <Field label="Estabelecimento" required><ClientSelect value={clientId} onChange={setClientId} /></Field>
        <Field label="Tipo de captação">
          <div className="grid grid-cols-2 gap-2">
            {([['video', 'Somente vídeos'], ['video_foto', 'Vídeos e imagens']] as const).map(([k, l]) => (
              <button key={k} type="button" onClick={() => { setType(k); setRate(rateFor(k)); }}
                className={`rounded-2xl p-3 text-left ring-1 transition ${type === k ? 'bg-lime/10 ring-lime' : 'bg-white/[0.03] ring-white/10'}`}>
                <div className="text-sm font-medium text-white">{l}</div>
                <div className="text-xs text-mist/55">{moneyBRL(rateFor(k))}/hora · entregue editado</div>
              </button>
            ))}
          </div>
        </Field>
        <div className="grid grid-cols-3 gap-3">
          <Field label="Horas"><Input type="number" step="0.5" min="0.5" inputMode="decimal" value={hours} onChange={(e) => setHours(e.target.value === '' ? '' : +e.target.value)} /></Field>
          <Field label="Valor/hora" className="col-span-2"><MoneyInput value={rate} onChange={setRate} /></Field>
        </div>
        <div className="flex items-center justify-between rounded-2xl bg-lime px-4 py-3 text-graphite">
          <span className="text-sm font-medium">Valor total</span><span className="font-display text-xl font-bold tabular-nums">{moneyBRL(total)}</span>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Data"><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
          <Field label="Início"><Input type="time" value={start} onChange={(e) => setStart(e.target.value)} disabled={!schedule} /></Field>
        </div>
        <label className="flex items-center gap-2 text-sm text-mist/80">
          <input type="checkbox" className="accent-lime" checked={schedule} onChange={(e) => setSchedule(e.target.checked)} /> Adicionar à agenda de gravações
        </label>
        <Field label="Observações" optional><Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
      </div>
    </Modal>
  );
}

/* ---------- Cobrança extra / ajuste ---------- */
export function ExtraChargeModal({ open, onClose, clientId: initial }: { open: boolean; onClose: () => void; clientId?: string }) {
  const [clientId, setClientId] = useState('');
  const [desc, setDesc] = useState('');
  const [amount, setAmount] = useState<number | ''>('');
  const [due, setDue] = useState(todayIso());
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  useEffect(() => { if (open) { setClientId(initial ?? ''); setDesc(''); setAmount(''); setDue(todayIso()); } }, [open, initial]);
  async function save() {
    if (!clientId || !desc.trim() || !amount) return toast('Preencha cliente, descrição e valor', 'error');
    setBusy(true);
    try {
      const inv = must(await supabase.from('invoices').insert({ client_id: clientId, kind: 'extra', competence: due.slice(0, 8) + '01', description: desc.trim(), base_amount: amount }).select().single()) as Invoice;
      must(await supabase.from('installments').insert({ invoice_id: inv.id, client_id: clientId, number: 1, label: desc.trim(), due_date: due, amount }));
      toast('Cobrança extra criada'); notifyDataChanged(); onClose();
    } catch (e) { toast((e as Error).message, 'error'); } finally { setBusy(false); }
  }
  return (
    <Modal open={open} onClose={onClose} title="Cobrança extra"
      footer={<><Button variant="secondary" className="flex-1" onClick={onClose}>Cancelar</Button><Button className="flex-1" loading={busy} onClick={save}>Criar cobrança</Button></>}>
      <div className="space-y-4">
        <Field label="Estabelecimento" required><ClientSelect value={clientId} onChange={setClientId} /></Field>
        <Field label="Descrição" required><Input value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Ex.: Reels extra de lançamento" /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Valor" required><MoneyInput value={amount} onChange={setAmount} /></Field>
          <Field label="Vencimento"><Input type="date" value={due} onChange={(e) => setDue(e.target.value)} /></Field>
        </div>
      </div>
    </Modal>
  );
}

/* ---------- Editar cobrança: ajuste (+/−) e parcelas personalizadas ---------- */
type InstDraft = { id?: string; number: number; label: string; due_date: string; amount: number; received: number };
export function InvoiceEditor({ open, onClose, invoiceId }: { open: boolean; onClose: () => void; invoiceId: string | null }) {
  const toast = useToast();
  const [inv, setInv] = useState<Invoice | null>(null);
  const [rows, setRows] = useState<InstDraft[]>([]);
  const [removed, setRemoved] = useState<string[]>([]);
  const [adjust, setAdjust] = useState<number | ''>(0);
  const [adjustNote, setAdjustNote] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open || !invoiceId) return;
    (async () => {
      const i = must(await supabase.from('invoices').select('*').eq('id', invoiceId).single()) as Invoice;
      const ins = must(await supabase.from('installments_status').select('*').eq('invoice_id', invoiceId).order('number')) as InstallmentRow[];
      setInv(i); setAdjust(Number(i.adjustment)); setAdjustNote(i.adjustment_note ?? ''); setRemoved([]);
      setRows(ins.map((r) => ({ id: r.id, number: r.number, label: r.label ?? '', due_date: r.due_date, amount: Number(r.amount), received: Number(r.received) })));
    })().catch((e) => toast(e.message, 'error'));
  }, [open, invoiceId, toast]);

  const total = inv ? Math.round((Number(inv.base_amount) + Number(adjust || 0)) * 100) / 100 : 0;
  const sum = useMemo(() => Math.round(rows.reduce((s, r) => s + r.amount * 100, 0)) / 100, [rows]);
  const diff = Math.round((total - sum) * 100) / 100;

  function redistribute() {
    const parts = splitAmount(total, Math.max(1, rows.length));
    setRows((rs) => rs.map((r, i) => ({ ...r, amount: Math.max(parts[i], r.received) })));
  }
  function addRow() {
    setRows((rs) => [...rs, { number: (rs.at(-1)?.number ?? 0) + 1, label: `Parcela ${rs.length + 1}`, due_date: rs.at(-1)?.due_date ?? todayIso(), amount: 0, received: 0 }]);
  }

  async function save() {
    if (!inv) return;
    if (Math.abs(diff) > 0.009) return toast(`A soma das parcelas (${moneyBRL(sum)}) precisa ser igual ao total (${moneyBRL(total)})`, 'error');
    if (rows.some((r) => r.amount < r.received)) return toast('Uma parcela ficou menor do que o valor já recebido nela', 'error');
    setBusy(true);
    try {
      must(await supabase.from('invoices').update({ adjustment: adjust || 0, adjustment_note: adjustNote.trim() || null }).eq('id', inv.id));
      for (const id of removed) must(await supabase.from('installments').delete().eq('id', id));
      // renumera para evitar conflito de número
      const tmp = rows.map((r, i) => ({ ...r, number: i + 1 }));
      for (const r of tmp.filter((r) => r.id)) must(await supabase.from('installments').update({ number: 1000 + r.number }).eq('id', r.id!));
      for (const r of tmp) {
        const payload = { number: r.number, label: r.label || null, due_date: r.due_date, amount: r.amount };
        if (r.id) must(await supabase.from('installments').update(payload).eq('id', r.id));
        else must(await supabase.from('installments').insert({ ...payload, invoice_id: inv.id, client_id: inv.client_id }));
      }
      toast('Cobrança atualizada'); notifyDataChanged(); onClose();
    } catch (e) { toast((e as Error).message, 'error'); } finally { setBusy(false); }
  }

  return (
    <Modal open={open} onClose={onClose} title="Editar cobrança" wide
      footer={<><Button variant="secondary" className="flex-1" onClick={onClose}>Cancelar</Button><Button className="flex-1" loading={busy} onClick={save}>Salvar</Button></>}>
      {inv && (
        <div className="space-y-4">
          <div className="text-sm text-mist/70">{inv.description}</div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Field label="Valor base"><div className="flex h-11 items-center rounded-xl bg-white/5 px-3 tabular-nums text-white">{moneyBRL(inv.base_amount)}</div></Field>
            <Field label="Desconto (−) / extra (+)"><Input type="number" step="0.01" inputMode="decimal" value={adjust} onChange={(e) => setAdjust(e.target.value === '' ? '' : +e.target.value)} /></Field>
            <Field label="Total" className="col-span-2 sm:col-span-1"><div className="flex h-11 items-center rounded-xl bg-lime/15 px-3 font-semibold tabular-nums text-lime">{moneyBRL(total)}</div></Field>
          </div>
          {Number(adjust) !== 0 && <Field label="Motivo do ajuste" optional><Input value={adjustNote} onChange={(e) => setAdjustNote(e.target.value)} /></Field>}

          <div className="flex items-center justify-between">
            <div className="text-sm font-medium text-white">Parcelas</div>
            <div className="flex gap-2">
              <Button size="sm" variant="secondary" onClick={redistribute}>Dividir igualmente</Button>
              <Button size="sm" variant="secondary" onClick={addRow}><Plus className="h-3.5 w-3.5" /> Parcela</Button>
            </div>
          </div>
          <div className="space-y-2">
            {rows.map((r, i) => (
              <div key={r.id ?? `n${i}`} className="grid grid-cols-[1fr_auto] gap-2 rounded-2xl bg-white/[0.03] p-3 ring-1 ring-white/[0.06] sm:grid-cols-[1.4fr_1fr_1fr_auto]">
                <Input value={r.label} placeholder="Descrição" onChange={(e) => setRows((rs) => rs.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
                <button className="grid h-11 w-11 place-items-center rounded-xl text-mist/50 hover:bg-red-500/15 hover:text-red-300 disabled:opacity-30 sm:order-last"
                  disabled={r.received > 0 || rows.length === 1} title={r.received > 0 ? 'Possui pagamento' : 'Remover'}
                  onClick={() => { if (r.id) setRemoved((x) => [...x, r.id!]); setRows((rs) => rs.filter((_, j) => j !== i)); }}>
                  <Trash2 className="h-4 w-4" />
                </button>
                <Input type="date" value={r.due_date} onChange={(e) => setRows((rs) => rs.map((x, j) => (j === i ? { ...x, due_date: e.target.value } : x)))} />
                <MoneyInput value={r.amount} onChange={(v) => setRows((rs) => rs.map((x, j) => (j === i ? { ...x, amount: Number(v || 0) } : x)))} />
                {r.received > 0 && <div className="col-span-full text-xs text-mist/50">Já recebido: {moneyBRL(r.received)}</div>}
              </div>
            ))}
          </div>
          <div className={`rounded-xl px-3 py-2 text-sm ${Math.abs(diff) < 0.01 ? 'bg-lime/10 text-lime' : 'bg-amber-400/10 text-amber-300'}`}>
            Soma das parcelas: {moneyBRL(sum)} {Math.abs(diff) >= 0.01 && `— diferença de ${moneyBRL(diff)}`}
          </div>
          {rows.every((r) => r.received === 0) && (
            <div className="border-t border-white/[0.07] pt-4">
              <DeleteInvoiceButton invoiceId={inv.id} onDone={onClose} />
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}

export function InstallmentLine({ i, onPay, onEdit, action }: { i: InstallmentRow; onPay?: () => void; onEdit?: () => void; action?: ReactNode }) {
  const st = INSTALLMENT_STATUS[i.status];
  const showBalance = i.status === 'parcial' || (i.status === 'atrasado' && i.received > 0);
  return (
    <div className="flex items-center gap-3 py-3">
      <div className="w-10 shrink-0 text-center">
        <div className="font-display text-lg font-semibold leading-none text-white">{fmtDate(i.due_date, 'dd')}</div>
        <div className="text-[10px] uppercase text-mist/50">{fmtDate(i.due_date, 'MMM')}</div>
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate font-semibold text-white">{i.client_name}</div>
        <div className="mt-0.5 flex items-center gap-1.5"><Badge tone={st.tone}>{st.label}</Badge><span className="truncate text-xs text-mist/50">{i.label ?? i.invoice_description}</span></div>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1.5">
        <div className="whitespace-nowrap font-semibold tabular-nums text-white">{money(showBalance ? i.balance : i.amount)}</div>
        {action}
        {onPay && i.status !== 'pago' && <Button size="sm" onClick={onPay}>Receber</Button>}
        {onEdit && <Button size="sm" variant="ghost" onClick={onEdit}>Editar</Button>}
      </div>
    </div>
  );
}
