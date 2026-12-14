// Cálculos financeiros puros (testados em tests/finance.test.ts).
// O banco aplica as mesmas regras (split_amount / installments_status).
import type { InstallmentRow, InstallmentStatus, Invoice, Payment } from './types';

const cents = (v: number) => Math.round(v * 100);

/** Divide o total em N partes; a diferença de centavos vai para a última. */
export function splitAmount(total: number, parts: number): number[] {
  if (parts < 1 || !Number.isInteger(parts)) throw new Error('Número de parcelas inválido');
  const c = cents(total);
  const base = Math.floor(c / parts);
  return Array.from({ length: parts }, (_, i) => (i < parts - 1 ? base : c - base * (parts - 1)) / 100);
}

/** Todas as datas (YYYY-MM-DD) do mês que caem no dia da semana (0=dom). */
export function weeklyDueDates(month: string, weekday: number): string[] {
  const [y, m] = month.split('-').map(Number);
  const out: string[] = [];
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  for (let day = 1; day <= last; day++) {
    const dt = new Date(Date.UTC(y, m - 1, day));
    if (dt.getUTCDay() === weekday) out.push(dt.toISOString().slice(0, 10));
  }
  return out;
}

export function monthlyDueDate(month: string, dueDay: number): string {
  const [y, m] = month.split('-').map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${y}-${String(m).padStart(2, '0')}-${String(Math.min(dueDay, last)).padStart(2, '0')}`;
}

/** Pré-visualiza as parcelas de um mês para a frequência escolhida. */
export function previewInstallments(total: number, month: string, frequency: 'mensal' | 'semanal', dueDay: number, dueWeekday: number, startDate?: string) {
  let dates = frequency === 'semanal' ? weeklyDueDates(month, dueWeekday) : [monthlyDueDate(month, dueDay)];
  // primeiro mês do contrato: nada vence antes do início (mesma regra do banco)
  if (startDate && startDate > month) {
    if (frequency === 'semanal') { dates = dates.filter((d) => d >= startDate); if (!dates.length) dates = [startDate]; }
    else if (dates[0] < startDate) dates = [startDate];
  }
  const amounts = splitAmount(total, dates.length);
  return dates.map((date, i) => ({
    number: i + 1, due_date: date, amount: amounts[i],
    label: frequency === 'semanal' ? `Semana ${i + 1} de ${dates.length}` : 'Mensalidade',
  }));
}

/** Situação da parcela — nunca "atrasado" antes do vencimento. */
export function installmentStatus(amount: number, received: number, dueDate: string, today: string): InstallmentStatus {
  if (amount <= 0 || cents(received) >= cents(amount)) return 'pago';
  if (dueDate < today) return 'atrasado';
  if (received > 0) return 'parcial';
  return 'pendente';
}

export const balanceOf = (amount: number, received: number) => Math.max(0, (cents(amount) - cents(received)) / 100);

export interface Summary {
  faturamento: number; previsto: number; recebido: number; pendente: number; atrasado: number;
  porCliente: { key: string; label: string; previsto: number; recebido: number }[];
  porPacote: { key: string; label: string; previsto: number; recebido: number }[];
}

/**
 * Resumo de um período [from, to].
 * - faturamento: cobranças com competência no período (inclui avulsas/extras)
 * - previsto: parcelas com vencimento no período
 * - recebido: pagamentos com data no período
 * - pendente: saldo a vencer (vencimento no período, ainda não vencido)
 * - atrasado: saldo vencido até hoje (de qualquer período até `to`)
 */
export function summarize(
  invoices: (Invoice & { package_name?: string | null; client_name?: string })[],
  installments: InstallmentRow[],
  payments: Payment[],
  from: string, to: string, today: string,
): Summary {
  const inRange = (s: string) => s >= from && s <= to;
  const sum = (a: number[]) => a.reduce((x, y) => x + cents(y), 0) / 100;
  const instById = new Map(installments.map((i) => [i.id, i]));
  const invById = new Map(invoices.map((v) => [v.id, v]));

  const periodInv = invoices.filter((v) => inRange(v.competence));
  const periodInst = installments.filter((i) => inRange(i.due_date));
  const periodPay = payments.filter((p) => inRange(p.paid_at));

  const group = (keyOf: (inv: Invoice & { package_name?: string | null; client_name?: string }) => [string, string]) => {
    const m = new Map<string, { key: string; label: string; previsto: number; recebido: number }>();
    const get = (k: string, label: string) => m.get(k) ?? (m.set(k, { key: k, label, previsto: 0, recebido: 0 }), m.get(k)!);
    for (const i of periodInst) {
      const inv = invById.get(i.invoice_id); if (!inv) continue;
      const [k, l] = keyOf(inv); const g = get(k, l); g.previsto = (cents(g.previsto) + cents(i.amount)) / 100;
    }
    for (const p of periodPay) {
      const inst = instById.get(p.installment_id); const inv = inst && invById.get(inst.invoice_id); if (!inv) continue;
      const [k, l] = keyOf(inv); const g = get(k, l); g.recebido = (cents(g.recebido) + cents(p.amount)) / 100;
    }
    return [...m.values()].sort((a, b) => b.previsto - a.previsto || b.recebido - a.recebido);
  };

  return {
    faturamento: sum(periodInv.map((v) => v.total)),
    previsto: sum(periodInst.map((i) => i.amount)),
    recebido: sum(periodPay.map((p) => p.amount)),
    pendente: sum(periodInst.filter((i) => i.due_date >= today).map((i) => i.balance)),
    atrasado: sum(installments.filter((i) => i.due_date < today && i.due_date <= to).map((i) => i.balance)),
    porCliente: group((v) => [v.client_id, v.client_name ?? 'Cliente']),
    porPacote: group((v) =>
      v.kind === 'avulsa' ? ['avulsa', 'Captação avulsa'] : v.kind === 'extra' ? ['extra', 'Extras'] : [v.package_name ?? 'mensal', v.package_name ?? 'Pacote']),
  };
}
