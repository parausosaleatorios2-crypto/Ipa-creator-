import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { addMonths, format, parseISO, subMonths } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { ChevronLeft, ChevronRight, HandCoins, Camera, FilePlus2, RefreshCw, CheckCheck } from 'lucide-react';
import { supabase, must } from '@/lib/supabase';
import { useAsync, notifyDataChanged } from '@/hooks/useAsync';
import { money, todayIso, iso, cap, PAYMENT_METHODS, fmtDate } from '@/lib/format';
import { summarize } from '@/lib/finance';
import type { InstallmentRow, InstallmentStatus, Invoice, Payment } from '@/lib/types';
import { Button, Card, Empty, IconButton, PageHeader, Select, Spinner, Stat, Tabs, useToast, useConfirm } from '@/components/ui';
import { CaptureModal, ExtraChargeModal, InstallmentLine, InvoiceEditor, PaymentModal } from '@/components/forms/FinanceForms';
import { BarChart, HBars } from '@/components/Charts';

type InvJ = Invoice & { contracts: { package_name: string } | null; clients: { name: string } | null };

async function load(month: string) {
  const from = month; const to = iso(addMonths(parseISO(month), 1));
  const histFrom = iso(subMonths(parseISO(month), 5));
  const [inst, invoices, payments, hist, histPay] = await Promise.all([
    supabase.from('installments_status').select('*').or(`and(due_date.gte.${from},due_date.lt.${to}),status.eq.atrasado`).order('due_date').then(must),
    supabase.from('invoices').select('*, contracts(package_name), clients(name)').gte('competence', from).lt('competence', to).then(must),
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

  const history = useMemo(() => Array.from({ length: 6 }, (_, k) => {
    const m = iso(subMonths(parseISO(month), 5 - k)).slice(0, 7);
    return { label: format(parseISO(m + '-01'), 'MMM', { locale: ptBR }),
      a: (data?.hist ?? []).filter((h) => h.due_date.startsWith(m)).reduce((s, h) => s + Number(h.amount), 0),
      b: (data?.histPay ?? []).filter((h) => h.paid_at.startsWith(m)).reduce((s, h) => s + Number(h.amount), 0) };
  }), [data, month]);

  async function quickPay(i: InstallmentRow) {
    if (!(await confirm(`Marcar ${i.client_name} — ${i.label ?? ''} como pago (${money(i.balance)} via Pix, hoje)?`, false))) return;
    try { must(await supabase.rpc('pay_installment_full', { p_installment: i.id, p_method: 'pix' })); toast('Pagamento registrado ✓'); notifyDataChanged(); reload(true); }
    catch (e) { toast((e as Error).message, 'error'); }
  }
  async function generate() {
    try {
      const n = must(await supabase.rpc('generate_invoices', { p_month: month })) as number;
      toast(n ? `${n} cobrança(s) gerada(s)` : 'Cobranças do mês já estavam geradas'); reload(true);
    } catch (e) { toast((e as Error).message, 'error'); }
  }

  return (
    <div>
      <PageHeader title="Financeiro" subtitle="Cobranças, recebimentos e previsões"
        actions={<>
          <Button variant="secondary" onClick={() => setModal({ kind: 'capture' })}><Camera className="h-4 w-4" /> Captação avulsa</Button>
          <Button variant="secondary" onClick={() => setModal({ kind: 'extra' })}><FilePlus2 className="h-4 w-4" /> Cobrança extra</Button>
          <Button onClick={() => setModal({ kind: 'pay' })}><HandCoins className="h-4 w-4" /> Registrar pagamento</Button>
        </>} />

      <div className="mb-4 flex items-center gap-1">
        <IconButton label="Mês anterior" onClick={() => setMonth(iso(subMonths(parseISO(month), 1)))}><ChevronLeft className="h-5 w-5" /></IconButton>
        <IconButton label="Próximo mês" onClick={() => setMonth(iso(addMonths(parseISO(month), 1)))}><ChevronRight className="h-5 w-5" /></IconButton>
        <div className="ml-2 font-display text-lg font-semibold text-white">{cap(format(parseISO(month), "MMMM 'de' yyyy", { locale: ptBR }))}</div>
        <Button size="sm" variant="ghost" className="ml-auto" onClick={generate}><RefreshCw className="h-3.5 w-3.5" /> Gerar cobranças do mês</Button>
      </div>

      {loading && !data ? <Spinner /> : !data || !fin ? null : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <Stat label="Faturamento do mês" value={money(fin.faturamento)} accent />
            <Stat label="Receita prevista" value={money(fin.previsto)} hint="vencimentos no mês" />
            <Stat label="Total recebido" value={money(fin.recebido)} hint={fin.previsto ? `${Math.round((fin.recebido / fin.previsto) * 100)}% do previsto` : undefined} />
            <Stat label="Total pendente" value={money(fin.pendente)} hint="a vencer" />
            <Stat label="Total atrasado" value={money(fin.atrasado)} hint="vencido e não pago" onClick={() => setStatus('atrasado')} />
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-2" title="Parcelas" action={<span className="text-xs text-mist/45">{list.length} itens</span>}>
              <div className="mb-3 flex flex-col gap-2 sm:flex-row">
                <Tabs value={status} onChange={setStatus} items={[{ value: 'todas', label: 'Todas' }, { value: 'pendente', label: 'Pendentes' }, { value: 'parcial', label: 'Parciais' }, { value: 'atrasado', label: 'Atrasadas' }, { value: 'pago', label: 'Pagas' }]} />
                <Select value={client} onChange={(e) => setClient(e.target.value)} className="sm:max-w-[220px]"><option value="">Todos os clientes</option>{clients.map(([id, n]) => <option key={id} value={id}>{n}</option>)}</Select>
              </div>
              {list.length === 0 ? <Empty title="Nada por aqui" text={data.inst.length ? 'Nenhuma parcela com esse filtro.' : 'Cadastre contratos para gerar as cobranças automaticamente.'} /> : (
                <div className="divide-y divide-white/[0.06]">
                  {list.map((i) => (
                    <div key={i.id} className="flex items-center gap-2">
                      <div className="min-w-0 flex-1"><InstallmentLine i={i} onPay={() => setModal({ kind: 'pay', inst: i })} onEdit={() => setModal({ kind: 'invoice', invoiceId: i.invoice_id })} /></div>
                      {i.status !== 'pago' && <IconButton label="Marcar como pago" onClick={() => quickPay(i)}><CheckCheck className="h-4 w-4" /></IconButton>}
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <div className="space-y-4">
              <Card title="Histórico mensal">
                <BarChart data={history} height={140} />
                <div className="mt-3 flex gap-4 text-xs text-mist/55"><span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm bg-white/25" />Previsto</span><span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm bg-lime" />Recebido</span></div>
              </Card>
              <Card title="Últimos recebimentos">
                {data.payments.length === 0 ? <div className="text-sm text-mist/45">Nenhum neste mês</div> : data.payments.slice(0, 8).map((p) => (
                  <div key={p.id} className="flex justify-between py-1.5 text-sm"><span className="truncate text-mist/80">{p.clients?.name} <span className="text-mist/40">· {PAYMENT_METHODS[p.method]} · {fmtDate(p.paid_at, 'dd/MM')}</span></span><span className="tabular-nums text-lime">{money(p.amount)}</span></div>
                ))}
              </Card>
            </div>

            <Card title="Receita por cliente"><HBars data={fin.porCliente.map((g) => ({ label: g.label, value: g.previsto, sub: g.recebido }))} /></Card>
            <Card title="Receita por pacote"><HBars data={fin.porPacote.map((g) => ({ label: g.label, value: g.previsto, sub: g.recebido }))} /></Card>
            <Card title="Legenda"><p className="text-sm text-mist/60"><span className="text-white">Barra clara</span>: valor previsto. <span className="text-lime">Verde</span>: valor já recebido. Valores negociados são sempre usados nos cálculos.</p></Card>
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
