import React, { useState } from 'react';
import { LuPlus, LuPencil, LuArchive, LuArchiveRestore, LuTrash2, LuArrowLeft, LuMessageCircle, LuInstagram } from 'react-icons/lu';
import { db } from '../lib/api';
import { useStore } from '../lib/store';
import { Badge, Btn, Card, Empty, Input, Modal, Page, Progress, Segmented, Tabs, go, payTone } from '../ui';
import { openModal } from '../forms';
import { CONTENT_STATUS, DONE, PAY_STATUS, REC_STATUS, REMINDER_KINDS, WD, WD_LONG, fmtDate, fmtMonth, fmtStamp, hm, money, monday, addDays, today, monthStart, sum } from '../lib/util';
import { progressOf, PROGRESS_LABELS } from './shared';

export function monthStatus(data: any, clientId: string) {
  const items = data.installment_status.filter((i: any) => i.client_id === clientId);
  if (items.some((i: any) => i.status === 'atrasado')) return 'atrasado';
  const m = items.filter((i: any) => i.competence === monthStart());
  if (!m.length) return null;
  if (m.every((i: any) => i.status === 'pago')) return 'pago';
  return m.some((i: any) => Number(i.paid) > 0) ? 'parcial' : 'pendente';
}

export default function Clients() {
  const { data } = useStore();
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('ativos');
  const norm = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
  const list = data.clients.filter((c) => norm(c.name).includes(norm(q)))
    .filter((c) => filter === 'arquivados' ? c.archived_at : !c.archived_at && (filter === 'todos' || c.active === (filter === 'ativos')));
  return (
    <Page title="Clientes" sub={`${data.clients.filter((c) => c.active && !c.archived_at).length} ativos`} actions={<><Btn onClick={() => openModal('job')}>Captação avulsa</Btn><Btn kind="primary" onClick={() => openModal('client')}><LuPlus />Novo cliente</Btn></>}>
      <div className="flex flex-wrap items-center gap-2">
        <Input placeholder="Pesquisar pelo nome" aria-label="Pesquisar pelo nome" value={q} onChange={(e: any) => setQ(e.target.value)} className="max-w-xs" />
        <Segmented value={filter} onChange={setFilter} items={[['ativos', 'Ativos'], ['inativos', 'Inativos'], ['todos', 'Todos'], ['arquivados', 'Arquivados']]} />
      </div>
      {list.length === 0 ? <Card><Empty text={data.clients.length ? 'Nenhum cliente encontrado.' : 'Cadastre seu primeiro estabelecimento.'} /></Card> :
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {list.map((c) => {
            const k = data.contracts.find((x) => x.client_id === c.id); const st = monthStatus(data, c.id);
            return <button key={c.id} type="button" onClick={() => go('/clientes/' + c.id)} className="rounded-2xl border border-line bg-white p-4 text-left hover:border-ink/30">
              <div className="flex items-start justify-between gap-2"><strong className="font-semibold">{c.name}</strong>{st && <Badge tone={payTone(st)}>{PAY_STATUS[st]}</Badge>}</div>
              <div className="mt-1 text-sm text-mute">{c.owner_name || c.phone || 'Sem responsável informado'}</div>
              <div className="mt-3 flex justify-between text-sm"><span>{k ? k.package_name : 'Avulso'}{!c.active && ' · inativo'}</span><span className="tabular-nums font-medium">{k && money(k.negotiated_price)}</span></div>
            </button>;
          })}
        </div>}
    </Page>
  );
}

function DeleteDialog({ c, onClose }: any) {
  const { run } = useStore();
  const [name, setName] = useState('');
  return <Modal title="Excluir definitivamente" onClose={onClose}>
    <p className="mb-3 text-sm">Isso apaga <strong>todo o histórico</strong> de {c.name}: pagamentos, gravações, conteúdos e lembretes. Não pode ser desfeito. Para apenas tirar da lista, use Arquivar.</p>
    <p className="mb-1 text-sm">Digite <strong>{c.name}</strong> para confirmar:</p>
    <Input value={name} onChange={(e: any) => setName(e.target.value)} />
    <div className="mt-3 flex justify-end gap-2"><Btn onClick={onClose}>Voltar</Btn><Btn kind="danger" disabled={name.trim() !== c.name} onClick={async () => { if (await run(() => db.remove('clients', c.id), 'Cliente excluído')) go('/clientes'); }}>Excluir</Btn></div>
  </Modal>;
}

export function ClientPage({ id }: { id: string }) {
  const { data, run, client } = useStore();
  const [tab, setTab] = useState('resumo');
  const [del, setDel] = useState(false);
  const c = client(id);
  if (!c) return <Page title="Cliente não encontrado" actions={<Btn onClick={() => go('/clientes')}>Voltar</Btn>} />;
  const k = data.contracts.find((x) => x.client_id === id);
  const inst = data.installment_status.filter((x) => x.client_id === id).slice().reverse();
  const recs = data.recordings.filter((x) => x.client_id === id);
  const upcoming = recs.filter((r) => r.date >= today() && ['agendada', 'confirmada'].includes(r.status));
  const contents = data.contents.filter((x) => x.client_id === id && !x.removed);
  const week = contents.filter((x) => x.planned_date >= monday() && x.planned_date <= addDays(monday(), 6));
  const st = monthStatus(data, id);
  const phone = (c.phone || '').replace(/\D/g, '');
  const days = (d: number[]) => d?.length ? d.map((x) => WD[x]).join(', ') : '—';
  const Info = ({ l, v }: any) => <div className="flex justify-between gap-4 border-t border-line py-2 text-sm first:border-0"><dt className="text-mute">{l}</dt><dd className="text-right break-words min-w-0">{v || '—'}</dd></div>;
  const RecList = ({ list, empty }: any) => list.length ? <div className="divide-y divide-line">{list.map((r: any) => <button key={r.id} type="button" onClick={() => openModal('recording', { id: r.id })} className="flex w-full justify-between gap-2 py-2.5 text-left text-sm"><span>{fmtDate(r.date)} · {hm(r.start_time)}<span className="block text-mute">{r.type}</span></span><Badge tone={r.status === 'cancelada' ? 'bad' : 'mute'}>{REC_STATUS[r.status]}</Badge></button>)}</div> : <Empty text={empty} />;
  const ContentList = ({ list }: any) => list.length ? <div className="max-h-80 overflow-y-auto divide-y divide-line">{list.map((x: any) => <button key={x.id} type="button" onClick={() => openModal('content', { id: x.id })} className="flex w-full justify-between gap-2 py-2 text-left text-sm"><span>{x.title}<span className="block text-xs text-mute">{fmtDate(x.planned_date)}{x.quantity > 1 && ` · ${x.done_quantity}/${x.quantity}`}</span></span><Badge>{CONTENT_STATUS[x.status]}</Badge></button>)}</div> : <Empty text="Nada aqui." />;

  return (
    <Page title={c.name} sub={c.archived_at ? 'Arquivado' : c.active ? 'Cliente ativo' : 'Cliente inativo'} actions={<>
      <Btn kind="plain" onClick={() => go('/clientes')}><LuArrowLeft />Clientes</Btn>
      <Btn onClick={() => openModal('client', { id })}><LuPencil />Editar</Btn>
      <Btn onClick={() => run(() => db.update('clients', id, c.archived_at ? { archived_at: null, active: true } : { archived_at: new Date().toISOString(), active: false }), c.archived_at ? 'Cliente restaurado' : 'Cliente arquivado')}>{c.archived_at ? <LuArchiveRestore /> : <LuArchive />}{c.archived_at ? 'Restaurar' : 'Arquivar'}</Btn>
      <Btn kind="danger" aria-label="Excluir" onClick={() => setDel(true)}><LuTrash2 /></Btn>
    </>}>
      {del && <DeleteDialog c={c} onClose={() => setDel(false)} />}
      <Tabs value={tab} onChange={setTab} items={[['resumo', 'Resumo'], ['financeiro', 'Financeiro'], ['gravacoes', 'Gravações'], ['conteudos', 'Conteúdos'], ['lembretes', 'Lembretes'], ['atividades', 'Atividades']]} />

      {tab === 'resumo' && <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card title="Informações" action={<span className="flex gap-1">
          {phone && <a className="rounded-lg border border-line p-2" aria-label="WhatsApp" target="_blank" rel="noreferrer" href={`https://wa.me/${phone.length <= 11 ? '55' + phone : phone}`}><LuMessageCircle /></a>}
          {c.instagram && <a className="rounded-lg border border-line p-2" aria-label="Instagram" target="_blank" rel="noreferrer" href={`https://instagram.com/${c.instagram.replace(/^@|.*instagram\.com\//g, '')}`}><LuInstagram /></a>}
        </span>}>
          <dl><Info l="Responsável" v={c.owner_name} /><Info l="Telefone / WhatsApp" v={c.phone} /><Info l="Instagram" v={c.instagram} /><Info l="Endereço" v={c.address} /><Info l="Início do contrato" v={fmtDate(c.contract_start)} /></dl>
        </Card>
        <Card title="Pacote contratado" action={st && <Badge tone={payTone(st)}>{PAY_STATUS[st]}</Badge>}>
          {k ? <dl><Info l="Pacote" v={k.package_name + (k.active ? '' : ' (cobrança pausada)')} /><Info l="Valor original" v={money(k.original_price)} /><Info l="Valor negociado" v={<strong>{money(k.negotiated_price)}</strong>} />
            <Info l="Forma de pagamento" v={k.billing_mode === 'mensal' ? `Mensal · dia ${k.due_day}` : `Semanal · ${WD_LONG[k.weekly_weekday].toLowerCase()}`} /><Info l="Posts / Reels" v={`${days(k.post_days)} / ${days(k.reel_days)}`} /><Info l="Stories" v={days(k.story_days)} /></dl>
            : <Empty text="Sem pacote mensal." action={<Btn small onClick={() => openModal('client', { id })}>Adicionar pacote</Btn>} />}
        </Card>
        <Card title="Entregas desta semana">{Object.keys(progressOf(week)).length ? <div className="space-y-3">{Object.entries(progressOf(week)).map(([t, p]) => <Progress key={t} label={PROGRESS_LABELS[t]} {...p} />)}</div> : <Empty text="Nada previsto nesta semana." />}</Card>
        <Card title="Observações"><p className="whitespace-pre-wrap text-sm">{c.notes || <span className="text-mute">Sem observações.</span>}</p></Card>
      </div>}

      {tab === 'financeiro' && <>
        <div className="flex flex-wrap gap-2"><Btn onClick={() => openModal('extra', { client_id: id })}>Cobrança extra</Btn><Btn onClick={() => openModal('job', { client_id: id })}>Captação avulsa</Btn></div>
        <Card title={`Histórico financeiro · recebido ${money(sum(inst, (i) => i.paid))}`}>
          {inst.length ? <div className="divide-y divide-line">{inst.map((i) => <button key={i.id} type="button" onClick={() => openModal('installment', { installment: i.id })} className="flex w-full items-center justify-between gap-2 py-2.5 text-left text-sm">
            <span>{i.description}<span className="block text-xs text-mute">{fmtMonth(i.competence)} · vence {fmtDate(i.due_date)}</span></span>
            <span className="text-right"><span className="block tabular-nums">{money(i.amount)}</span><Badge tone={payTone(i.status)}>{PAY_STATUS[i.status]}</Badge></span>
          </button>)}</div> : <Empty text="Nenhuma cobrança ainda." />}
        </Card>
        <Card title="Histórico de preços">{data.price_history.filter((h) => h.client_id === id).map((h) => <div key={h.id} className="flex justify-between gap-2 border-t border-line py-2 text-sm first:border-0"><span>{fmtStamp(h.changed_at)} · {h.package_name}</span><span className="tabular-nums">{h.old_price != null && `${money(h.old_price)} → `}<strong>{money(h.new_price)}</strong></span></div>)}</Card>
      </>}

      {tab === 'gravacoes' && <>
        <Btn onClick={() => openModal('recording', { client_id: id })}><LuPlus />Agendar gravação</Btn>
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <Card title="Próximas gravações"><RecList list={upcoming} empty="Nenhuma agendada." /></Card>
          <Card title="Histórico de gravações"><RecList list={recs.filter((r) => !upcoming.includes(r)).reverse()} empty="Sem histórico." /></Card>
        </div>
      </>}

      {tab === 'conteudos' && <>
        <Btn onClick={() => openModal('content', { client_id: id })}><LuPlus />Conteúdo extra</Btn>
        <div className="grid items-start gap-4 lg:grid-cols-3">
          <Card title="Pendentes"><ContentList list={contents.filter((x) => !DONE.includes(x.status))} /></Card>
          <Card title="Produzidos"><ContentList list={contents.filter((x) => x.status === 'concluido').reverse()} /></Card>
          <Card title="Entregues e publicados"><ContentList list={contents.filter((x) => ['entregue', 'publicado'].includes(x.status)).reverse()} /></Card>
        </div>
      </>}

      {tab === 'lembretes' && <Card title="Lembretes configurados" action={<Btn small onClick={() => openModal('reminder', { client_id: id })}><LuPlus />Novo</Btn>}>
        {data.reminders.filter((r) => r.client_id === id).map((r) => <button key={r.id} type="button" onClick={() => openModal('reminder', { id: r.id })} className="flex w-full justify-between border-t border-line py-2.5 text-left text-sm first:border-0"><span>{r.title}<span className="block text-xs text-mute">{REMINDER_KINDS[r.kind]} · {hm(r.time)}</span></span><Badge tone={r.enabled ? 'good' : 'mute'}>{r.enabled ? 'Ativo' : 'Desligado'}</Badge></button>)}
        {!data.reminders.some((r) => r.client_id === id) && <Empty text="Nenhum lembrete." />}
      </Card>}

      {tab === 'atividades' && <Card title="Histórico de atividades">{data.activity_log.filter((a) => a.client_id === id).slice(0, 100).map((a) => <div key={a.id} className="flex justify-between gap-3 border-t border-line py-2 text-sm first:border-0"><span>{a.description}</span><span className="shrink-0 text-xs text-mute">{fmtStamp(a.created_at)}</span></div>)}</Card>}
    </Page>
  );
}
