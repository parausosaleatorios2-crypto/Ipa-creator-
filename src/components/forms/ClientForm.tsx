import { useEffect, useState } from 'react';
import { supabase, must } from '@/lib/supabase';
import { normalizeInstagram } from '@/lib/format';
import type { Client } from '@/lib/types';
import { Button, Field, Input, Modal, Select, Textarea, useToast } from '@/components/ui';
import { notifyDataChanged } from '@/hooks/useAsync';
import { ContractFields, emptyContract, saveContract, type ContractDraft } from './ContractForm';
import { ChevronDown } from 'lucide-react';

type Draft = { name: string; contact_name: string; instagram: string; phone: string; address: string; contract_start: string; notes: string; status: Client['status'] };
const empty: Draft = { name: '', contact_name: '', instagram: '', phone: '', address: '', contract_start: '', notes: '', status: 'ativo' };

export function ClientForm({ open, onClose, client, onSaved }: { open: boolean; onClose: () => void; client?: Client | null; onSaved?: (c: Client) => void }) {
  const [f, setF] = useState<Draft>(empty);
  const [errors, setErrors] = useState<Partial<Record<keyof Draft, string>>>({});
  const [busy, setBusy] = useState(false);
  const [withContract, setWithContract] = useState(false);
  const [contract, setContract] = useState<ContractDraft>(emptyContract());
  const toast = useToast();

  useEffect(() => {
    if (!open) return;
    setErrors({}); setWithContract(false); setContract(emptyContract());
    setF(client ? {
      name: client.name, contact_name: client.contact_name, instagram: client.instagram, phone: client.phone ?? '',
      address: client.address ?? '', contract_start: client.contract_start ?? '', notes: client.notes ?? '', status: client.status,
    } : empty);
  }, [open, client]);

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => { setF((s) => ({ ...s, [k]: v })); setErrors((e) => ({ ...e, [k]: undefined })); };

  async function save() {
    // Somente os três campos obrigatórios são validados
    const errs: typeof errors = {};
    if (!f.name.trim()) errs.name = 'Informe o nome do estabelecimento';
    if (!f.contact_name.trim()) errs.contact_name = 'Informe o nome do responsável';
    if (!normalizeInstagram(f.instagram)) errs.instagram = 'Informe o Instagram do estabelecimento';
    setErrors(errs);
    if (Object.keys(errs).length) return;

    setBusy(true);
    try {
      const payload = {
        name: f.name.trim(), contact_name: f.contact_name.trim(), instagram: normalizeInstagram(f.instagram),
        phone: f.phone.trim() || null, address: f.address.trim() || null,
        contract_start: f.contract_start || (withContract ? contract.start_date : null) || null,
        notes: f.notes.trim() || null, status: f.status, archived_at: f.status === 'inativo' ? new Date().toISOString() : null,
      };
      const saved = client
        ? must(await supabase.from('clients').update(payload).eq('id', client.id).select().single())
        : must(await supabase.from('clients').insert(payload).select().single());
      if (!client && withContract && contract.package_id) await saveContract((saved as Client).id, contract, null);
      toast(client ? 'Cliente atualizado' : 'Cliente cadastrado');
      notifyDataChanged();
      onSaved?.(saved as Client);
      onClose();
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally { setBusy(false); }
  }

  return (
    <Modal open={open} onClose={onClose} title={client ? 'Editar cliente' : 'Novo cliente'}
      footer={<><Button variant="secondary" className="flex-1" onClick={onClose}>Cancelar</Button>
        <Button className="flex-1" loading={busy} onClick={save}>Salvar</Button></>}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <Field label="Nome do estabelecimento" required error={errors.name}>
          <Input autoFocus value={f.name} invalid={!!errors.name} onChange={(e) => set('name', e.target.value)} placeholder="Ex.: Restaurante Sabor da Casa" />
        </Field>
        <Field label="Nome do responsável" required error={errors.contact_name}>
          <Input value={f.contact_name} invalid={!!errors.contact_name} onChange={(e) => set('contact_name', e.target.value)} placeholder="Ex.: Ana Souza" />
        </Field>
        <Field label="Instagram do estabelecimento" required error={errors.instagram}>
          <Input value={f.instagram} invalid={!!errors.instagram} onChange={(e) => set('instagram', e.target.value)} placeholder="@seuestabelecimento"
            autoCapitalize="none" autoCorrect="off" />
        </Field>

        <div className="border-t border-white/[0.06] pt-4">
          <div className="mb-3 text-xs font-semibold uppercase tracking-wider text-mist/40">Informações opcionais</div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Telefone/WhatsApp" optional><Input type="tel" inputMode="tel" value={f.phone} onChange={(e) => set('phone', e.target.value)} /></Field>
            <Field label="Data de início do contrato" optional><Input type="date" value={f.contract_start} onChange={(e) => set('contract_start', e.target.value)} /></Field>
            <Field label="Endereço" optional className="sm:col-span-2"><Input value={f.address} onChange={(e) => set('address', e.target.value)} /></Field>
            <Field label="Observações" optional className="sm:col-span-2"><Textarea value={f.notes} onChange={(e) => set('notes', e.target.value)} /></Field>
            {client && (
              <Field label="Situação" className="sm:col-span-2">
                <Select value={f.status} onChange={(e) => set('status', e.target.value as Client['status'])}>
                  <option value="ativo">Ativo</option><option value="inativo">Inativo (arquivado)</option>
                </Select>
              </Field>
            )}
          </div>
        </div>

        {!client && (
          <div className="rounded-2xl bg-white/[0.03] ring-1 ring-white/[0.06]">
            <button type="button" onClick={() => setWithContract((v) => !v)} className="flex w-full items-center justify-between p-4 text-left">
              <div><div className="text-sm font-medium text-white">Já definir pacote e valor</div>
                <div className="text-xs text-mist/50">Opcional — pode ser feito depois na página do cliente</div></div>
              <ChevronDown className={`h-5 w-5 text-mist/50 transition ${withContract ? 'rotate-180' : ''}`} />
            </button>
            {withContract && <div className="px-4 pb-4"><ContractFields value={contract} onChange={setContract} /></div>}
          </div>
        )}
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}
