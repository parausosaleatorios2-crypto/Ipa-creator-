import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Plus, Search, AtSign as Instagram, ChevronRight, Users } from 'lucide-react';
import { useAsync } from '@/hooks/useAsync';
import { fetchClients } from '@/lib/data';
import { money, INSTALLMENT_STATUS, instagramUrl } from '@/lib/format';
import { Badge, Button, Empty, ErrorBox, Input, PageHeader, Spinner, Tabs } from '@/components/ui';
import { ClientForm } from '@/components/forms/ClientForm';

type Filter = 'ativo' | 'inativo' | 'todos';

export default function Clients() {
  const { data, error, loading, reload } = useAsync(fetchClients, []);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>('ativo');
  const [params, setParams] = useSearchParams();
  const [open, setOpen] = useState(false);
  const nav = useNavigate();

  useEffect(() => { if (params.get('novo')) { setOpen(true); params.delete('novo'); setParams(params, { replace: true }); } }, [params, setParams]);

  const list = useMemo(() => {
    const s = q.trim().toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');
    return (data ?? []).filter((c) => (filter === 'todos' || c.status === filter)
      && (!s || c.name.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').includes(s)));
  }, [data, q, filter]);
  const counts = { ativo: data?.filter((c) => c.status === 'ativo').length ?? 0, inativo: data?.filter((c) => c.status === 'inativo').length ?? 0 };

  return (
    <div>
      <PageHeader title="Clientes" subtitle={`${counts.ativo} ativos · ${counts.inativo} inativos`}
        actions={<Button onClick={() => setOpen(true)}><Plus className="h-4 w-4" /> Novo cliente</Button>} />

      <div className="mb-4 flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-mist/40" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Pesquisar pelo nome do estabelecimento" className="pl-10" type="search" />
        </div>
        <Tabs value={filter} onChange={setFilter} items={[{ value: 'ativo', label: 'Ativos' }, { value: 'inativo', label: 'Inativos' }, { value: 'todos', label: 'Todos' }]} />
      </div>

      {error ? <ErrorBox error={error} onRetry={reload} /> : loading && !data ? <Spinner /> : list.length === 0 ? (
        <Empty icon={<Users className="h-5 w-5" />} title={q ? 'Nenhum cliente encontrado' : 'Nenhum cliente ainda'}
          text={q ? 'Tente outro nome.' : 'Cadastre em segundos — só nome, responsável e Instagram.'}
          action={!q && <Button onClick={() => setOpen(true)}><Plus className="h-4 w-4" /> Cadastrar cliente</Button>} />
      ) : (
        <>
          {/* Tabela (computador) */}
          <div className="hidden overflow-hidden rounded-2xl bg-graphite-800 ring-1 ring-white/[0.06] md:block">
            <table className="w-full text-sm">
              <thead><tr className="border-b border-white/[0.06] text-left text-xs uppercase tracking-wider text-mist/45">
                <th className="px-5 py-3 font-medium">Estabelecimento</th><th className="px-3 py-3 font-medium">Responsável</th><th className="px-3 py-3 font-medium">Instagram</th>
                <th className="px-3 py-3 font-medium">Pacote</th><th className="px-3 py-3 text-right font-medium">Valor negociado</th><th className="px-5 py-3 text-right font-medium">Pagamento</th>
              </tr></thead>
              <tbody>
                {list.map((c) => (
                  <tr key={c.id} onClick={() => nav(`/clientes/${c.id}`)} className="cursor-pointer border-b border-white/[0.04] last:border-0 hover:bg-white/[0.03]">
                    <td className="px-5 py-3.5 font-medium text-white">{c.name}{c.status === 'inativo' && <Badge className="ml-2">Inativo</Badge>}</td>
                    <td className="px-3 py-3.5 text-mist/75">{c.contact_name}</td>
                    <td className="px-3 py-3.5"><a href={instagramUrl(c.instagram)} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className="text-lime hover:underline">{c.instagram}</a></td>
                    <td className="px-3 py-3.5 text-mist/75">{c.contract?.package_name ?? <span className="text-mist/35">—</span>}</td>
                    <td className="px-3 py-3.5 text-right tabular-nums text-white">{c.contract ? money(c.contract.negotiated_price) : '—'}</td>
                    <td className="px-5 py-3.5 text-right">{c.payStatus ? <Badge tone={INSTALLMENT_STATUS[c.payStatus].tone}>{INSTALLMENT_STATUS[c.payStatus].label}</Badge> : <span className="text-mist/35">—</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {/* Cartões (celular) */}
          <div className="space-y-2 md:hidden">
            {list.map((c) => (
              <Link key={c.id} to={`/clientes/${c.id}`} className="flex items-center gap-3 rounded-2xl bg-graphite-800 p-4 ring-1 ring-white/[0.06] active:bg-graphite-700">
                <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-lime/15 font-display text-lg font-bold text-lime">{c.name.charAt(0).toUpperCase()}</div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2"><span className="truncate font-medium text-white">{c.name}</span>
                    {c.payStatus && <Badge tone={INSTALLMENT_STATUS[c.payStatus].tone}>{INSTALLMENT_STATUS[c.payStatus].label}</Badge>}</div>
                  <div className="truncate text-xs text-mist/55">{c.contact_name} · <Instagram className="inline h-3 w-3" /> {c.instagram}</div>
                  <div className="mt-1 text-xs text-mist/70">{c.contract ? <>{c.contract.package_name} · <span className="text-white">{money(c.contract.negotiated_price)}</span></> : 'Sem pacote'}</div>
                </div>
                <ChevronRight className="h-4 w-4 text-mist/35" />
              </Link>
            ))}
          </div>
        </>
      )}

      <ClientForm open={open} onClose={() => setOpen(false)} onSaved={() => reload(true)} />
    </div>
  );
}
