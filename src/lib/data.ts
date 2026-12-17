import { localeOf } from './i18n';
// Consultas compartilhadas entre telas.
import { supabase, must } from './supabase';
import type { Client, Contract, InstallmentRow, InstallmentStatus } from './types';
import { todayIso } from './format';

export type ClientRow = Client & { contract: Contract | null; payStatus: InstallmentStatus | null; openBalance: number };

export async function fetchClients(): Promise<ClientRow[]> {
  const today = todayIso();
  const monthStart = today.slice(0, 8) + '01';
  const [clients, contracts, inst] = await Promise.all([
    supabase.from('clients').select('*').order('name').then(must),
    supabase.from('contracts').select('*').in('status', ['ativo', 'pausado']).order('created_at', { ascending: false }).then(must),
    supabase.from('installments_status').select('client_id,status,balance,due_date,competence')
      .or(`status.eq.atrasado,competence.eq.${monthStart}`).then(must),
  ]);
  const ctBy = new Map<string, Contract>();
  for (const c of contracts as Contract[]) if (!ctBy.has(c.client_id) || c.status === 'ativo') ctBy.set(c.client_id, c);
  const stBy = new Map<string, { list: InstallmentStatus[]; bal: number }>();
  for (const i of inst as Pick<InstallmentRow, 'client_id' | 'status' | 'balance'>[]) {
    const s = stBy.get(i.client_id) ?? { list: [], bal: 0 }; s.list.push(i.status); s.bal += Number(i.balance); stBy.set(i.client_id, s);
  }
  return (clients as Client[]).map((c) => {
    const s = stBy.get(c.id);
    let payStatus: InstallmentStatus | null = null;
    if (s) payStatus = s.list.includes('atrasado') ? 'atrasado' : s.list.includes('parcial') ? 'parcial' : s.list.includes('pendente') ? 'pendente' : 'pago';
    return { ...c, contract: ctBy.get(c.id) ?? null, payStatus, openBalance: s?.bal ?? 0 };
  });
}

export async function fetchClientOptions(includeInactive = false) {
  let q = supabase.from('clients').select('id,name,status,address').order('name');
  if (!includeInactive) q = q.eq('status', 'ativo');
  return must(await q) as Pick<Client, 'id' | 'name' | 'status' | 'address'>[];
}

export async function logNote(clientId: string, summary: string) {
  // Observações vão para o próprio cliente (notes) — o histórico registra a alteração.
  const { data } = await supabase.from('clients').select('notes').eq('id', clientId).single();
  const stamp = new Date().toLocaleString(localeOf(), { dateStyle: 'short', timeStyle: 'short' });
  const notes = [`[${stamp}] ${summary}`, data?.notes].filter(Boolean).join('\n');
  must(await supabase.from('clients').update({ notes }).eq('id', clientId));
}
