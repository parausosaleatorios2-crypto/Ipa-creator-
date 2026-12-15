import { useMemo, useState } from 'react';
import { eachMonthOfInterval, format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Printer } from 'lucide-react';
import { supabase, must } from '@/lib/supabase';
import { useAsync } from '@/hooks/useAsync';
import { money, todayIso } from '@/lib/format';
import { summarize } from '@/lib/finance';
import type { InstallmentRow, Invoice, Payment } from '@/lib/types';
import { Button, Card, Field, Input, PageHeader, Select, Spinner, Stat, Tabs } from '@/components/ui';
import { BarChart, Donut, HBars } from '@/components/Charts';

type Mode = 'mes' | 'ano' | 'periodo';
const COLORS = ['#B8F23B', '#E8EBE7', '#7DD3FC', '#FCD34D', '#F9A8D4', '#A78BFA', '#6B726C'];

export default function Reports() {
  const now = todayIso();
  const [mode, setMode] = useState<Mode>('mes');
  const [month, setMonth] = useState(now.slice(0, 7));
  const [year, setYear] = useState(now.slice(0, 4));
  const [from, setFrom] = useState(now.slice(0, 8) + '01');
  const [to, setTo] = useState(now);

  const [start, end] = useMemo(() => {
    if (mode === 'mes') { const [y, m] = month.split('-').map(Number); return [`${month}-01`, format(new Date(y, m, 0), 'yyyy-MM-dd')]; }
    if (mode === 'ano') return [`${year}-01-01`, `${year}-12-31`];
    return from <= to ? [from, to] : [to, from];
  }, [mode, month, year, from, to]);

  const { data, loading } = useAsync(async () => {
    const [inst, invoices, payments, clients, recs, contents, deliveries] = await Promise.all([
      supabase.from('installments_status').select('*').lte('due_date', end).or(`due_date.gte.${start},status.eq.atrasado`).then(must),
      supabase.from('invoices').select('*, contracts(package_name), clients(name)').is('canceled_at', null).gte('competence', start.slice(0, 8) + '01').lte('competence', end).then(must),
      supabase.from('payments').select('*').gte('paid_at', start).lte('paid_at', end).then(must),
      supabase.from('clients').select('id,status,created_at').then(must),
      supabase.from('recordings').select('id,status,recording_date').gte('recording_date', start).lte('recording_date', end).then(must),
      supabase.from('contents').select('id,status,content_type,completed_at,quantity').gte('completed_at', start).lte('completed_at', end).then(must),
      supabase.from('deliveries').select('id,status,delivered_at').eq('status', 'entregue').gte('delivered_at', start).lte('delivered_at', end).then(must),
    ]);
    type InvJ = Invoice & { contracts: { package_name: string } | null; clients: { name: string } | null };
    const invs = (invoices as InvJ[]).map((v) => ({ ...v, package_name: v.contracts?.package_name, client_name: v.clients?.name }));
    return { inst: inst as InstallmentRow[], invs, payments: payments as Payment[], clients: clients as { id: string; status: string }[],
      recs: recs as { status: string; recording_date: string }[], contents: contents as { content_type: string; quantity: number }[], deliveries: deliveries as unknown[] };
  }, [start, end]);

  const fin = useMemo(() => data && summarize(data.invs, data.inst, data.payments, start, end, now), [data, start, end, now]);
  const monthly = useMemo(() => {
    if (!data) return [];
    const months = eachMonthOfInterval({ start: parseISO(start), end: parseISO(end) });
    return months.slice(-12).map((m) => {
      const k = format(m, 'yyyy-MM');
      return { label: format(m, months.length > 6 ? 'MMM' : 'MMM/yy', { locale: ptBR }),
        a: data.inst.filter((i) => i.due_date.startsWith(k)).reduce((s, i) => s + Number(i.amount), 0),
        b: data.payments.filter((p) => p.paid_at.startsWith(k)).reduce((s, p) => s + Number(p.amount), 0) };
    });
  }, [data, start, end]);

  const produced = data?.contents.reduce((s, c) => s + c.quantity, 0) ?? 0;
  const byType = ['post', 'reels', 'stories', 'outros'].map((t) => ({ t, n: data?.contents.filter((c) => c.content_type === t).reduce((s, c) => s + c.quantity, 0) ?? 0 }));
  const years = Array.from({ length: 5 }, (_, i) => String(+now.slice(0, 4) - i));

  return (
    <div>
      <PageHeader title="Relatórios" subtitle="Desempenho financeiro e operacional" actions={<Button variant="secondary" onClick={() => window.print()}><Printer className="h-4 w-4" /> Imprimir / PDF</Button>} />
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end">
        <Tabs value={mode} onChange={setMode} items={[{ value: 'mes', label: 'Mês' }, { value: 'ano', label: 'Ano' }, { value: 'periodo', label: 'Período' }]} />
        {mode === 'mes' && <Input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="sm:max-w-[200px]" />}
        {mode === 'ano' && <Select value={year} onChange={(e) => setYear(e.target.value)} className="sm:max-w-[140px]">{years.map((y) => <option key={y}>{y}</option>)}</Select>}
        {mode === 'periodo' && <div className="grid grid-cols-2 gap-2"><Field label="De"><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></Field><Field label="Até"><Input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></Field></div>}
      </div>

      {loading && !data ? <Spinner /> : !data || !fin ? null : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label="Faturamento" value={money(fin.faturamento)} accent />
            <Stat label="Total recebido" value={money(fin.recebido)} />
            <Stat label="Valores pendentes" value={money(fin.pendente)} />
            <Stat label="Valores atrasados" value={money(fin.atrasado)} />
            <Stat label="Clientes ativos" value={data.clients.filter((c) => c.status === 'ativo').length} />
            <Stat label="Gravações realizadas" value={data.recs.filter((r) => r.status === 'realizada').length} hint={`${data.recs.filter((r) => r.status === 'cancelada').length} canceladas`} />
            <Stat label="Conteúdos produzidos" value={produced} hint={byType.filter((b) => b.n).map((b) => `${b.n} ${b.t}`).join(' · ') || undefined} />
            <Stat label="Entregas concluídas" value={data.deliveries.length} />
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <Card title="Previsto × recebido por mês" className="lg:col-span-2">
              <BarChart data={monthly} height={200} />
              <div className="mt-3 flex gap-4 text-xs text-mist/55"><span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm bg-white/25" />Previsto</span><span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm bg-lime" />Recebido</span></div>
            </Card>
            <Card title="Receita por estabelecimento"><HBars data={fin.porCliente.map((g) => ({ label: g.label, value: g.previsto, sub: g.recebido }))} /></Card>
            <Card title="Receita por pacote"><Donut parts={fin.porPacote.map((g, i) => ({ label: g.label, value: g.previsto, color: COLORS[i % COLORS.length] }))} /></Card>
          </div>
        </div>
      )}
    </div>
  );
}
