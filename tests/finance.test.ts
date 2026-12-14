import { describe, expect, it } from 'vitest';
import { splitAmount, weeklyDueDates, monthlyDueDate, previewInstallments, installmentStatus, balanceOf, summarize } from '../src/lib/finance';
import type { InstallmentRow, Invoice, Payment } from '../src/lib/types';

describe('Divisão de valores', () => {
  it('R$ 420 em 4 semanas = 4 × R$ 105', () => expect(splitAmount(420, 4)).toEqual([105, 105, 105, 105]));
  it('R$ 420 em 5 semanas mantém o total', () => {
    const p = splitAmount(420, 5); expect(p).toEqual([84, 84, 84, 84, 84]); expect(p.reduce((a, b) => a + b)).toBe(420);
  });
  it('centavos vão para a última parcela', () => {
    const p = splitAmount(650, 3); expect(p).toEqual([216.66, 216.66, 216.68]);
    expect(Math.round(p.reduce((a, b) => a + b) * 100)).toBe(65000);
  });
  it('rejeita número de parcelas inválido', () => expect(() => splitAmount(100, 0)).toThrow());
});

describe('Vencimentos', () => {
  it('dezembro/2026 tem 4 sextas', () => expect(weeklyDueDates('2026-12-01', 5)).toEqual(['2026-12-04', '2026-12-11', '2026-12-18', '2026-12-25']));
  it('janeiro/2027 tem 5 sextas (mês de 5 semanas)', () => expect(weeklyDueDates('2027-01-01', 5)).toHaveLength(5));
  it('dia 31 em fevereiro vira o último dia', () => expect(monthlyDueDate('2027-02-01', 31)).toBe('2027-02-28'));
  it('pré-visualização semanal respeita o total', () => {
    const p = previewInstallments(420, '2027-01-01', 'semanal', 10, 5);
    expect(p).toHaveLength(5); expect(p.reduce((s, x) => s + x.amount, 0)).toBe(420); expect(p[0].label).toBe('Semana 1 de 5');
  });
  it('pré-visualização mensal', () => expect(previewInstallments(420, '2026-12-01', 'mensal', 10, 5)).toEqual([{ number: 1, due_date: '2026-12-10', amount: 420, label: 'Mensalidade' }]));
});

describe('Status das parcelas', () => {
  const today = '2026-12-14';
  it('pago', () => expect(installmentStatus(420, 420, '2026-12-10', today)).toBe('pago'));
  it('pendente antes do vencimento', () => expect(installmentStatus(420, 0, '2026-12-20', today)).toBe('pendente'));
  it('vence hoje ainda não está atrasado', () => expect(installmentStatus(420, 0, today, today)).toBe('pendente'));
  it('atrasado depois do vencimento', () => expect(installmentStatus(420, 0, '2026-12-13', today)).toBe('atrasado'));
  it('parcialmente pago', () => expect(installmentStatus(105, 50, '2026-12-20', today)).toBe('parcial'));
  it('saldo restante', () => expect(balanceOf(105, 50)).toBe(55));
});

describe('Resumo financeiro', () => {
  const inv = (id: string, client: string, total: number, kind: Invoice['kind'] = 'mensal', pkg = 'Essencial') =>
    ({ id, client_id: client, client_name: client, contract_id: null, kind, competence: '2026-12-01', description: '', base_amount: total, adjustment: 0, adjustment_note: null, total, created_at: '', package_name: pkg });
  const inst = (id: string, invoice: string, client: string, amount: number, due: string, received: number, status: InstallmentRow['status']) =>
    ({ id, invoice_id: invoice, client_id: client, number: 1, label: null, due_date: due, amount, notes: null, competence: '2026-12-01', invoice_kind: 'mensal',
      contract_id: null, invoice_description: null, client_name: client, received, balance: amount - received, last_paid_at: null, status }) as InstallmentRow;
  const pay = (id: string, installment: string, amount: number, date: string) => ({ id, installment_id: installment, client_id: '', paid_at: date, amount, method: 'pix', notes: null, created_at: '' }) as Payment;

  it('separa recebido de previsto, pendente e atrasado', () => {
    const s = summarize(
      [inv('v1', 'Paula', 420), inv('v2', 'Signorelli', 650, 'mensal', 'Profissional'), inv('v3', 'Paula', 450, 'avulsa')],
      [inst('i1', 'v1', 'Paula', 420, '2026-12-10', 420, 'pago'), inst('i2', 'v2', 'Signorelli', 650, '2026-12-05', 0, 'atrasado'),
        inst('i3', 'v3', 'Paula', 450, '2026-12-20', 100, 'parcial')],
      [pay('p1', 'i1', 420, '2026-12-09'), pay('p2', 'i3', 100, '2026-12-12')],
      '2026-12-01', '2026-12-31', '2026-12-14');
    expect(s.faturamento).toBe(1520);
    expect(s.previsto).toBe(1520);
    expect(s.recebido).toBe(520);
    expect(s.pendente).toBe(350);
    expect(s.atrasado).toBe(650);
    expect(s.porPacote.find((g) => g.key === 'avulsa')?.previsto).toBe(450);
    expect(s.porCliente.find((g) => g.label === 'Paula')).toMatchObject({ previsto: 870, recebido: 520 });
  });
});

describe('Primeiro mês do contrato', () => {
  it('mensal: vencimento já passado vai para a data de início', () =>
    expect(previewInstallments(420, '2026-12-01', 'mensal', 10, 5, '2026-12-14')[0].due_date).toBe('2026-12-14'));
  it('semanal: só semanas a partir do início, mantendo o total', () => {
    const p = previewInstallments(420, '2026-12-01', 'semanal', 10, 5, '2026-12-14');
    expect(p.map((x) => x.due_date)).toEqual(['2026-12-18', '2026-12-25']);
    expect(p.reduce((s, x) => s + x.amount, 0)).toBe(420);
  });
  it('contrato que começa antes do mês não muda nada', () =>
    expect(previewInstallments(420, '2027-01-01', 'semanal', 10, 5, '2026-12-01')).toHaveLength(5));
});
