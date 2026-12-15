import { useEffect, useMemo, useState } from 'react';
import { supabase, must } from '@/lib/supabase';
import { money, todayIso, WEEKDAYS_LONG, fmtDate } from '@/lib/format';
import { previewInstallments } from '@/lib/finance';
import type { BillingFrequency, Contract, ContractStatus, Package } from '@/lib/types';
import { Button, DayPicker, Field, Input, Modal, MoneyInput, Select, Textarea, Tabs, useToast } from '@/components/ui';
import { useAsync, notifyDataChanged } from '@/hooks/useAsync';
import { useAuth } from '@/hooks/useAuth';

export interface ContractDraft {
  package_id: string; package_name: string; original_price: number; negotiated_price: number | '';
  posts_per_week: number; reels_per_week: number; stories_per_day: number; stories_weekdays: number[];
  billing_frequency: BillingFrequency; due_day: number; due_weekday: number; start_date: string; end_date: string;
  status: ContractStatus; notes: string; reason: string; apply_current: boolean;
}
export const emptyContract = (dueDay = 10, dueWeekday = 5): ContractDraft => ({
  package_id: '', package_name: '', original_price: 0, negotiated_price: '', posts_per_week: 0, reels_per_week: 0,
  stories_per_day: 0, stories_weekdays: [1, 2, 3, 4, 5], billing_frequency: 'mensal', due_day: dueDay, due_weekday: dueWeekday,
  start_date: todayIso(), end_date: '', status: 'ativo', notes: '', reason: '', apply_current: true,
});

export function usePackages(kind?: 'mensal' | 'avulso') {
  return useAsync(async () => {
    let q = supabase.from('packages').select('*').eq('active', true).order('sort_order');
    if (kind) q = q.eq('kind', kind);
    return must(await q) as Package[];
  }, [kind]);
}

/** Campos do contrato — reutilizados no cadastro rápido do cliente. */
export function ContractFields({ value: f, onChange, editing }: { value: ContractDraft; onChange: (v: ContractDraft) => void; editing?: Contract | null }) {
  const { data: packages } = usePackages('mensal');
  const set = <K extends keyof ContractDraft>(k: K, v: ContractDraft[K]) => onChange({ ...f, [k]: v });
  const month = todayIso().slice(0, 8) + '01';
  const price = f.negotiated_price === '' ? f.original_price : f.negotiated_price;
  const diff = Number(price) - f.original_price;
  const preview = useMemo(() => (Number(price) > 0 ? previewInstallments(Number(price), month, f.billing_frequency, f.due_day, f.due_weekday, f.start_date) : []),
    [price, month, f.billing_frequency, f.due_day, f.due_weekday, f.start_date]);

  function pickPackage(id: string) {
    const p = packages?.find((x) => x.id === id);
    if (!p) return onChange({ ...f, package_id: '' });
    onChange({
      ...f, package_id: p.id, package_name: p.name, original_price: Number(p.base_price),
      negotiated_price: editing ? f.negotiated_price : Number(p.base_price),
      posts_per_week: p.posts_per_week, reels_per_week: p.reels_per_week, stories_per_day: p.stories_per_day, stories_weekdays: p.stories_weekdays,
    });
  }

  return (
    <div className="space-y-4">
      <Field label="Pacote">
        <Select value={f.package_id} onChange={(e) => pickPackage(e.target.value)}>
          <option value="">Selecione…</option>
          {packages?.map((p) => <option key={p.id} value={p.id}>{p.name} — {money(p.base_price)}/mês</option>)}
        </Select>
      </Field>

      {(f.package_id || editing) && (
        <>
          <div className="grid grid-cols-2 gap-3 rounded-2xl bg-graphite-950/60 p-4 ring-1 ring-white/[0.06]">
            <div>
              <div className="text-xs text-mist/50">Pacote</div>
              <div className="font-display font-semibold text-white">{f.package_name}</div>
              <div className="mt-2 text-xs text-mist/50">Valor original</div>
              <div className="tabular-nums text-mist/80 line-through decoration-mist/30">{money(f.original_price)}</div>
            </div>
            <div>
              <Field label="Valor negociado" hint={diff === 0 ? 'Igual ao original' : diff < 0 ? `Desconto de ${money(-diff)}` : `Acréscimo de ${money(diff)}`}>
                <MoneyInput value={f.negotiated_price} onChange={(v) => set('negotiated_price', v)} />
              </Field>
            </div>
          </div>
          {editing && Number(price) !== Number(editing.negotiated_price) && (
            <div className="space-y-3 rounded-2xl bg-lime/[0.06] p-4 ring-1 ring-lime/20">
              <Field label="Motivo da alteração" optional><Input value={f.reason} onChange={(e) => set('reason', e.target.value)} placeholder="Ex.: desconto de fidelidade" /></Field>
              <label className="flex items-center gap-2 text-sm text-mist/80">
                <input type="checkbox" checked={f.apply_current} onChange={(e) => set('apply_current', e.target.checked)} className="accent-lime" />
                Aplicar às cobranças em aberto deste mês (sem pagamentos)
              </label>
            </div>
          )}

          <div className="grid grid-cols-3 gap-3">
            <Field label="Posts/semana"><Input type="number" min={0} value={f.posts_per_week} onChange={(e) => set('posts_per_week', +e.target.value)} /></Field>
            <Field label="Reels/semana"><Input type="number" min={0} value={f.reels_per_week} onChange={(e) => set('reels_per_week', +e.target.value)} /></Field>
            <Field label="Stories/dia"><Input type="number" min={0} value={f.stories_per_day} onChange={(e) => set('stories_per_day', +e.target.value)} /></Field>
          </div>
          <Field label="Dias de stories"><DayPicker value={f.stories_weekdays} onChange={(v) => set('stories_weekdays', v)} /></Field>

          <Field label="Forma de cobrança">
            <Tabs value={f.billing_frequency} onChange={(v) => set('billing_frequency', v)}
              items={[{ value: 'mensal', label: 'Mensal (1 pagamento)' }, { value: 'semanal', label: 'Semanal (dividido)' }]} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            {f.billing_frequency === 'mensal' ? (
              <Field label="Dia do vencimento"><Input type="number" min={1} max={31} value={f.due_day} onChange={(e) => set('due_day', Math.min(31, Math.max(1, +e.target.value)))} /></Field>
            ) : (
              <Field label="Vence toda">
                <Select value={f.due_weekday} onChange={(e) => set('due_weekday', +e.target.value)}>
                  {WEEKDAYS_LONG.map((w, i) => <option key={i} value={i}>{w}</option>)}
                </Select>
              </Field>
            )}
            <Field label="Início do contrato"><Input type="date" value={f.start_date} onChange={(e) => set('start_date', e.target.value)} /></Field>
          </div>
          {preview.length > 0 && (
            <div className="rounded-2xl bg-white/[0.03] p-3 ring-1 ring-white/[0.06]">
              <div className="mb-2 text-xs text-mist/50">Parcelas deste mês ({preview.length}) — total {money(price)}</div>
              <div className="flex flex-wrap gap-2">
                {preview.map((p) => (
                  <span key={p.number} className="rounded-lg bg-white/5 px-2 py-1 text-xs tabular-nums text-mist/80">{fmtDate(p.due_date, 'dd/MM')} · {money(p.amount)}</span>
                ))}
              </div>
            </div>
          )}
          {editing && (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Situação">
                <Select value={f.status} onChange={(e) => set('status', e.target.value as ContractStatus)}>
                  <option value="ativo">Ativo</option><option value="pausado">Pausado</option><option value="encerrado">Encerrado</option>
                </Select>
              </Field>
              <Field label="Término" optional><Input type="date" value={f.end_date} onChange={(e) => set('end_date', e.target.value)} /></Field>
            </div>
          )}
          <Field label="Observações" optional><Textarea rows={2} value={f.notes} onChange={(e) => set('notes', e.target.value)} /></Field>
        </>
      )}
    </div>
  );
}

export async function saveContract(clientId: string, f: ContractDraft, editing: Contract | null) {
  const price = f.negotiated_price === '' ? f.original_price : Number(f.negotiated_price);
  const base = {
    package_id: f.package_id || null, package_name: f.package_name, original_price: f.original_price,
    posts_per_week: f.posts_per_week, reels_per_week: f.reels_per_week, stories_per_day: f.stories_per_day, stories_weekdays: f.stories_weekdays,
    billing_frequency: f.billing_frequency, due_day: f.due_day, due_weekday: f.due_weekday, start_date: f.start_date,
    end_date: f.end_date || null, status: f.status, notes: f.notes.trim() || null,
  };
  if (editing) {
    must(await supabase.from('contracts').update(base).eq('id', editing.id));
    if (price !== Number(editing.negotiated_price)) {
      must(await supabase.rpc('update_negotiated_price', { p_contract: editing.id, p_price: price, p_reason: f.reason || null, p_apply_current: f.apply_current }));
    }
    // Mudou a forma de cobrança: refaz parcelas do mês atual ainda sem pagamento
    if (editing.billing_frequency !== f.billing_frequency || editing.due_day !== f.due_day || editing.due_weekday !== f.due_weekday) {
      const month = todayIso().slice(0, 8) + '01';
      const inv = must(await supabase.from('invoices').select('id').eq('contract_id', editing.id).is('canceled_at', null).gte('competence', month)) as { id: string }[];
      for (const i of inv) await supabase.rpc('resplit_invoice', { p_invoice: i.id, p_frequency: f.billing_frequency, p_due_day: f.due_day, p_due_weekday: f.due_weekday });
    }
  } else {
    // encerra contrato ativo anterior, se houver
    const { data: old } = await supabase.from('contracts').select('id,start_date').eq('client_id', clientId).eq('status', 'ativo').maybeSingle();
    if (old) must(await supabase.from('contracts').update({ status: 'encerrado', end_date: old.start_date > todayIso() ? old.start_date : todayIso() }).eq('id', old.id));
    must(await supabase.from('contracts').insert({ ...base, client_id: clientId, negotiated_price: price }));
  }
  await supabase.rpc('generate_invoices', { p_month: todayIso().slice(0, 8) + '01' });
}

export function ContractModal({ open, onClose, clientId, contract }: { open: boolean; onClose: () => void; clientId: string; contract?: Contract | null }) {
  const { profile } = useAuth();
  const [f, setF] = useState<ContractDraft>(emptyContract());
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  useEffect(() => {
    if (!open) return;
    if (contract) setF({
      package_id: contract.package_id ?? '', package_name: contract.package_name, original_price: Number(contract.original_price),
      negotiated_price: Number(contract.negotiated_price), posts_per_week: contract.posts_per_week, reels_per_week: contract.reels_per_week,
      stories_per_day: contract.stories_per_day, stories_weekdays: contract.stories_weekdays, billing_frequency: contract.billing_frequency,
      due_day: contract.due_day, due_weekday: contract.due_weekday, start_date: contract.start_date, end_date: contract.end_date ?? '',
      status: contract.status, notes: contract.notes ?? '', reason: '', apply_current: true,
    });
    else setF(emptyContract(profile?.default_due_day, profile?.default_due_weekday));
  }, [open, contract, profile]);

  async function save() {
    if (!f.package_name) return toast('Selecione um pacote', 'error');
    setBusy(true);
    try { await saveContract(clientId, f, contract ?? null); toast('Contrato salvo'); notifyDataChanged(); onClose(); }
    catch (e) { toast((e as Error).message, 'error'); } finally { setBusy(false); }
  }
  return (
    <Modal open={open} onClose={onClose} title={contract ? 'Editar contrato' : 'Novo contrato'}
      footer={<><Button variant="secondary" className="flex-1" onClick={onClose}>Cancelar</Button><Button className="flex-1" loading={busy} onClick={save}>Salvar contrato</Button></>}>
      <ContractFields value={f} onChange={setF} editing={contract} />
    </Modal>
  );
}
