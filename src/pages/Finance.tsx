import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { addMonths, format, parseISO, subMonths } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { ChevronLeft, ChevronRight, HandCoins, Camera, FilePlus2, RefreshCw, CheckCheck } from 'lucide-react';
import { supabase, must } from '@/lib/supabase';
import { SwipeToDelete } from '@/components/Swipe';
import { useAsync, notifyDataChanged } from '@/hooks/useAsync';
import { money, todayIso, iso, cap, fmtDate, PAYMENT_METHODS } from '@/lib/format';
import { summarize } from '@/lib/finance';
import type { InstallmentRow, InstallmentStatus, Invoice, Payment } from '@/lib/types';
import { Button, Card, Empty, IconButton, PageHeader, Select, Spinner, Tabs, useToast, useConfirm } from '@/components/ui';
import { CaptureModal, ExtraChargeModal, InstallmentLine, InvoiceEditor, PaymentModal } from '@/components/forms/FinanceForms';

type InvJ = Invoice & { contracts: { package_name: string } | null; clients: { name: string } | null };

async function load(month: string) {
  const from = month; const to = iso(addMonths(parseISO(month), 1));
  const histFrom = iso(subMonths(parseISO(month), 5));
  const [inst, invoices, payments, hist, histPay] = await Promise.all([
    supabase.from('installments_status').select('*').or(`and(due_date.gte.${from},due_date.lt.${to}),status.eq.atrasado`).order('due_date').then(must),
    supabase.from('invoices').select('*, contracts(package_name), clients(name)').is('canceled_at', null).gte('competence', from).lt('competence', to).then(must),
    supabase.from('payments').select('*, clients(name)').gte('paid_at', from).lt('paid_at', to).order('paid_at', { ascending: false }).then(must),
    supabase.from('installments').select('due_date,amount').gte('due_date', histFrom).lt('due_date', to).then(must),
    supabase.from('payments').select('paid_at,amount').gte('paid_at', histFrom).lt('paid_at', to).then(must),
  ]);
  return { inst: inst as InstallmentRow[], invoices: invoices as InvJ[], payments: payments as (Payment & { clients: { name: string } | null })[],
    hist: hist as { due_date: string; amount: number }[], histPay: histPay as { paid_at: string; amount: number }[] };
}

export default function Finance() {
  const [params, setParams] = useSearchParams();
  const [month, setMonth] = useState(todayIso().slice(0, 8) + '01');
  const [status, setStatus] = useState<'todas' | InstallmentStatus>((params.get('status') as InstallmentStatus) || 'todas');
  const [client, setClient] = useState('');
  const [modal, setModal] = useState<null | { kind: 'pay' | 'capture' | 'extra' | 'invoice'; inst?: InstallmentRow | null; invoiceId?: string }>(null);
  const { data, loading, reload } = useAsync(() => load(month), [month]);
  const toast = useToast();
  const { confirm, dialog } = useConfirm();

  useEffect(() => {
    if (params.get('pagar')) setModal({ kind: 'pay' });
    const p = params.get('parcela');
    if (p) supabase.from('installments_status').select('*').eq('id', p).maybeSingle().then(({ data }) => data && setModal({ kind: 'pay', inst: data as InstallmentRow }));
    if (params.get('pagar') || p || params.get('status')) { ['pagar', 'parcela', 'status'].forEach((k) => params.delete(k)); setParams(params, { replace: true }); }
  }, [params, setParams]);

  const today = todayIso();
  const end = iso(addMonths(parseISO(month), 1)); const lastDay = iso(new Date(+end.slice(0, 4), +end.slice(5, 7) - 1, 0));
  const fin = useMemo(() => data ? summarize(data.invoices.map((v) => ({ ...v, package_name: v.contracts?.package_name, client_name: v.clients?.name })), data.inst, data.payments, month, lastDay, today) : null, [data, month, lastDay, today]);
  const clients = useMemo(() => [...new Map((data?.inst ?? []).map((i) => [i.client_id, i.client_name])).entries()].sort((a, b) => a[1].localeCompare(b[1])), [data]);
  const list = (data?.inst ?? []).filter((i) => (status === 'todas' || i.status === status) && (!client || i.client_id === client));


  async function quickPay(i: InstallmentRow) {
    if (!(await confirm(`Marcar ${i.client_name} — ${i.label ?? ''} como pago (${money(i.balance)} via Pix, hoje)?`, false))) return;
    try { must(await supabase.rpc('pay_installment_full', { p_installment: i.id, p_method: 'pix' })); toast('Pagamento registrado ✓'); notifyDataChanged(); reload(true); }
    catch (e) { toast((e as Error).message, 'error'); }
  }
  async function removePayment(p: Payment & { clients: { name: string } | null }) {
    if (!(await confirm(`Excluir o pagamento de ${money(p.amount)} (${p.clients?.name ?? 'cliente'})? A cobrança volta a ficar em aberto.`))) return;
    try { must(await supabase.from('payments').delete().eq('id', p.id)); toast('Pagamento excluído'); notifyDataChanged(); reload(true); }
    catch (e) { toast((e as Error).message, 'error'); }
  }
  async function undoInstallment(i: InstallmentRow) {
    if (!(await confirm(`Desfazer o pagamento de ${i.client_name} — ${i.label ?? ''} (${money(Number(i.received))})? A cobrança volta a ficar em aberto.`))) return;
    try { must(await supabase.from('payments').delete().eq('installment_id', i.id)); toast('Pagamento desfeito'); notifyDataChanged(); reload(true); }
    catch (e) { toast((e as Error).message, 'error'); }
  }
  async function generate() {
    try {
      const n = must(await supabase.rpc('generate_invoices', { p_month: month })) as number;
      toast(n ? `${n} cobrança(s) gerada(s)` : 'Cobranças do mês já estavam geradas'); reload(true);
    } catch (e) { toast((e as Error).message, 'error'); }
  }

  const open = list.filter((i) => i.status !== 'pago');
  const paid = list.filter((i) => i.status === 'pago');
  const shown = status === 'pago' ? paid : open;

  return (
    <div>
      <PageHeader title="Financeiro" actions={<Button onClick={() => setModal({ kind: 'pay' })}><HandCoins className="h-4 w-4" /> Recebi pagamento</Button>} />

      <div className="mb-4 flex items-center gap-1">
        <IconButton label="Mês anterior" onClick={() => setMonth(iso(subMonths(parseISO(month), 1)))}><ChevronLeft className="h-5 w-5" /></IconButton>
        <div className="flex-1 text-center font-display text-lg font-semibold text-white">{cap(format(parseISO(month), "MMMM 'de' yyyy", { locale: ptBR }))}</div>
        <IconButton label="Próximo mês" onClick={() => setMonth(iso(addMonths(parseISO(month), 1)))}><ChevronRight className="h-5 w-5" /></IconButton>
      </div>

      {loading && !data ? <Spinner /> : !data || !fin ? null : (
        <div className="space-y-4">
          <Card>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {([['Recebido', fin.recebido, 'text-lime'], ['A receber', fin.pendente, 'text-white'], ['Atrasado', fin.atrasado, fin.atrasado > 0 ? 'text-red-300' : 'text-white']] as const).map(([l, v, c]) => (
                <div key={l} className="flex items-baseline justify-between sm:block">
                  <div className="text-sm text-mist/65">{l}</div>
                  <div className={`font-display text-2xl font-semibold tabular-nums sm:mt-1 sm:text-3xl ${c}`}>{money(v)}</div>
                </div>
              ))}
            </div>
          </Card>

          <Card>
            <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <Tabs value={status === 'pago' ? 'pago' : 'todas'} onChange={(v) => setStatus(v)}
                items={[{ value: 'todas', label: `A receber (${open.length})` }, { value: 'pago', label: `Pagos (${paid.length})` }]} />
              {clients.length > 1 && <Select value={client} onChange={(e) => setClient(e.target.value)} className="sm:max-w-[220px]"><option value="">Todos os clientes</option>{clients.map(([id, n]) => <option key={id} value={id}>{n}</option>)}</Select>}
            </div>
            {shown.length === 0 ? (
              <Empty title={status === 'pago' ? 'Nenhum pagamento neste mês' : 'Nada a receber 🎉'}
                text={data.inst.length ? undefined : 'As cobranças aparecem aqui sozinhas quando o cliente tem um pacote.'} />
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {shown.map((i) => {
                  const row = (
                    <div role="button" tabIndex={0} className="cursor-pointer" onClick={() => setModal({ kind: i.status === 'pago' ? 'invoice' : 'pay', inst: i, invoiceId: i.invoice_id })}>
                      <InstallmentLine i={i} action={i.status !== 'pago' && (
                        <Button size="sm" onClick={(e) => { e.stopPropagation(); quickPay(i); }}><CheckCheck className="h-3.5 w-3.5" /> Recebi</Button>
                      )} />
                    </div>
                  );
                  return Number(i.received) > 0
                    ? <SwipeToDelete key={i.id} label="Desfazer" onDelete={() => undoInstallment(i)}>{row}</SwipeToDelete>
                    : <div key={i.id}>{row}</div>;
                })}
              </div>
            )}
          </Card>

          <Card title="Pagamentos recebidos">
            {data.payments.length > 0 && <div className="-mt-1 mb-2 text-xs text-mist/50">Confirmou errado? Arraste para o lado para excluir.</div>}
            {data.payments.length === 0 ? <Empty title="Nenhum pagamento neste mês" /> : (
              <div className="-mx-1 divide-y divide-white/[0.06]">
                {data.payments.map((p) => (
                  <SwipeToDelete key={p.id} onDelete={() => removePayment(p)}>
                    <div className="flex items-center justify-between gap-3 px-1 py-3 text-sm">
                      <div className="min-w-0">
                        <div className="truncate font-medium text-white">{p.clients?.name ?? 'Cliente'}</div>
                        <div className="text-xs text-mist/55">{fmtDate(p.paid_at)} · {PAYMENT_METHODS[p.method]}</div>
                      </div>
                      <div className="shrink-0 font-display text-base font-semibold tabular-nums text-lime">{money(p.amount)}</div>
                    </div>
                  </SwipeToDelete>
                ))}
              </div>
            )}
          </Card>

          <div className="flex flex-wrap justify-center gap-2 pt-1">
            <Button variant="ghost" size="sm" onClick={() => setModal({ kind: 'capture' })}><Camera className="h-3.5 w-3.5" /> Captação avulsa</Button>
            <Button variant="ghost" size="sm" onClick={() => setModal({ kind: 'extra' })}><FilePlus2 className="h-3.5 w-3.5" /> Cobrança extra</Button>
            <Button variant="ghost" size="sm" onClick={generate}><RefreshCw className="h-3.5 w-3.5" /> Atualizar cobranças</Button>
          </div>
        </div>
      )}

      <PaymentModal open={modal?.kind === 'pay'} onClose={() => { setModal(null); reload(true); }} installment={modal?.inst} />
      <CaptureModal open={modal?.kind === 'capture'} onClose={() => { setModal(null); reload(true); }} />
      <ExtraChargeModal open={modal?.kind === 'extra'} onClose={() => { setModal(null); reload(true); }} />
      <InvoiceEditor open={modal?.kind === 'invoice'} onClose={() => { setModal(null); reload(true); }} invoiceId={modal?.invoiceId ?? null} />
      {dialog}
    </div>
  );
}
