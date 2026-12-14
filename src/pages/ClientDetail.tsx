import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { format } from 'date-fns';
import { ArrowLeft, Pencil, Archive, ArchiveRestore, Trash2, AtSign as Instagram, Phone, MapPin, Plus, MessageCircle, Repeat } from 'lucide-react';
import { supabase, must } from '@/lib/supabase';
import { useAsync, notifyDataChanged } from '@/hooks/useAsync';
import { money, fmtDate, hhmm, todayIso, weekStart, instagramUrl, RECORDING_STATUS, CONTENT_STATUS, CONTENT_TYPES, REMINDER_TYPES, PAYMENT_METHODS, WEEKDAYS_SHORT, WEEKDAYS_LONG } from '@/lib/format';
import { weeklyProgress } from '@/lib/routine';
import type { Activity, Client, Content, Contract, Delivery, InstallmentRow, Payment, PriceHistory, Recording, Reminder } from '@/lib/types';
import { Badge, Button, Card, Empty, ErrorBox, Progress, Spinner, Tabs, useConfirm, useToast } from '@/components/ui';
import { ClientForm } from '@/components/forms/ClientForm';
import { ContractModal } from '@/components/forms/ContractForm';
import { CaptureModal, ExtraChargeModal, InstallmentLine, InvoiceEditor, PaymentModal } from '@/components/forms/FinanceForms';
import { ContentModal, DeliveryModal, RecordingModal, ReminderModal } from '@/components/forms/OpsForms';

type Tab = 'geral' | 'contrato' | 'financeiro' | 'agenda' | 'producao' | 'lembretes' | 'historico';

async function load(id: string) {
  const [client, contracts, history, inst, payments, recs, contents, deliveries, reminders, activity] = await Promise.all([
    supabase.from('clients').select('*').eq('id', id).single().then(must),
    supabase.from('contracts').select('*').eq('client_id', id).order('created_at', { ascending: false }).then(must),
    supabase.from('price_history').select('*').eq('client_id', id).order('changed_at', { ascending: false }).then(must),
    supabase.from('installments_status').select('*').eq('client_id', id).order('due_date', { ascending: false }).then(must),
    supabase.from('payments').select('*').eq('client_id', id).order('paid_at', { ascending: false }).then(must),
    supabase.from('recordings').select('*').eq('client_id', id).order('recording_date', { ascending: false }).then(must),
    supabase.from('contents').select('*').eq('client_id', id).order('due_date', { ascending: false }).then(must),
    supabase.from('deliveries').select('*').eq('client_id', id).order('due_date', { ascending: false }).then(must),
    supabase.from('reminders').select('*').eq('client_id', id).order('remind_time').then(must),
    supabase.from('activity_log').select('*').eq('client_id', id).order('created_at', { ascending: false }).limit(60).then(must),
  ]);
  return {
    client: client as Client, contracts: contracts as Contract[], history: history as PriceHistory[], inst: inst as InstallmentRow[],
    payments: payments as Payment[], recs: recs as Recording[], contents: contents as Content[], deliveries: deliveries as Delivery[],
    reminders: reminders as Reminder[], activity: activity as Activity[],
  };
}

export default function ClientDetail() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const { data, error, loading, reload } = useAsync(() => load(id), [id]);
  const [tab, setTab] = useState<Tab>('geral');
  const [modal, setModal] = useState<null | 'edit' | 'contract' | 'pay' | 'capture' | 'extra' | 'rec' | 'content' | 'delivery' | 'reminder' | 'invoice'>(null);
  const [sel, setSel] = useState<unknown>(null);
  const close = () => { setModal(null); setSel(null); reload(true); };
  const open = (m: NonNullable<typeof modal>, item: unknown = null) => { setSel(item); setModal(m); };

  if (loading && !data) return <Spinner className="py-24" />;
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (!data) return null;
  const { client: c } = data;
  const contract = data.contracts.find((x) => x.status === 'ativo') ?? data.contracts.find((x) => x.status === 'pausado') ?? null;
  const today = todayIso();
  const prog = weeklyProgress(data.contents, contract, weekStart());
  const pending = data.inst.filter((i) => i.status !== 'pago');
  const paid = data.inst.filter((i) => i.status === 'pago');
  const totalReceived = data.payments.reduce((s, p) => s + Number(p.amount), 0);

  async function toggleArchive() {
    const toInactive = c.status === 'ativo';
    must(await supabase.from('clients').update({ status: toInactive ? 'inativo' : 'ativo', archived_at: toInactive ? new Date().toISOString() : null }).eq('id', c.id));
    if (toInactive && contract && (await confirm('Também pausar o contrato ativo? (Novas cobranças deixam de ser geradas.)', false)))
      await supabase.from('contracts').update({ status: 'pausado' }).eq('id', contract.id);
    toast(toInactive ? 'Cliente arquivado' : 'Cliente reativado'); notifyDataChanged(); reload(true);
  }
  async function remove() {
    if (!(await confirm(`Excluir “${c.name}” e TODOS os dados ligados a ele (contratos, pagamentos, agenda, produção)? Essa ação não pode ser desfeita. Para manter o histórico, prefira arquivar.`))) return;
    must(await supabase.from('clients').delete().eq('id', c.id)); toast('Cliente excluído'); notifyDataChanged(); nav('/clientes');
  }

  const wa = c.phone ? `https://wa.me/55${c.phone.replace(/\D/g, '').replace(/^55/, '')}` : null;

  return (
    <div>
      <Link to="/clientes" className="mb-4 inline-flex items-center gap-1.5 text-sm text-mist/60 hover:text-white"><ArrowLeft className="h-4 w-4" /> Clientes</Link>

      <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-lime font-display text-2xl font-bold text-graphite">{c.name.charAt(0).toUpperCase()}</div>
          <div>
            <h1 className="font-display text-2xl font-semibold text-white">{c.name}</h1>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-mist/60">
              <span>{c.contact_name}</span>
              <a href={instagramUrl(c.instagram)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-lime"><Instagram className="h-3.5 w-3.5" />{c.instagram}</a>
              <Badge tone={c.status === 'ativo' ? 'lime' : 'neutral'}>{c.status === 'ativo' ? 'Ativo' : 'Inativo'}</Badge>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {wa && <a href={wa} target="_blank" rel="noreferrer"><Button variant="secondary"><MessageCircle className="h-4 w-4" /> WhatsApp</Button></a>}
          <Button variant="secondary" onClick={() => open('edit')}><Pencil className="h-4 w-4" /> Editar</Button>
          <Button variant="secondary" onClick={toggleArchive}>{c.status === 'ativo' ? <><Archive className="h-4 w-4" /> Arquivar</> : <><ArchiveRestore className="h-4 w-4" /> Reativar</>}</Button>
          <Button variant="danger" onClick={remove}><Trash2 className="h-4 w-4" /></Button>
        </div>
      </div>

      <Tabs value={tab} onChange={setTab} className="mb-5" items={[
        { value: 'geral', label: 'Visão geral' }, { value: 'contrato', label: 'Contrato' }, { value: 'financeiro', label: 'Financeiro' },
        { value: 'agenda', label: 'Agenda' }, { value: 'producao', label: 'Produção' }, { value: 'lembretes', label: 'Lembretes' }, { value: 'historico', label: 'Histórico' }]} />

      {tab === 'geral' && (
        <div className="grid gap-4 lg:grid-cols-3">
          <Card title="Dados do estabelecimento" className="lg:col-span-2">
            <dl className="grid gap-4 sm:grid-cols-2">
              {[['Estabelecimento', c.name], ['Responsável', c.contact_name], ['Instagram', c.instagram], ['Telefone/WhatsApp', c.phone],
                ['Endereço', c.address], ['Início do contrato', c.contract_start ? fmtDate(c.contract_start) : null]].map(([l, v]) => (
                <div key={l as string}><dt className="text-xs text-mist/50">{l}</dt><dd className="mt-0.5 text-white">{v || <span className="text-mist/35">Não informado</span>}</dd></div>
              ))}
            </dl>
            {c.notes && <div className="mt-4 whitespace-pre-wrap rounded-xl bg-white/[0.03] p-3 text-sm text-mist/75 ring-1 ring-white/[0.05]">{c.notes}</div>}
            <div className="mt-4 flex flex-wrap gap-2 text-xs">
              {c.phone && <a className="inline-flex items-center gap-1 text-mist/60 hover:text-white" href={`tel:${c.phone}`}><Phone className="h-3.5 w-3.5" />Ligar</a>}
              {c.address && <a className="inline-flex items-center gap-1 text-mist/60 hover:text-white" target="_blank" rel="noreferrer" href={`https://maps.apple.com/?q=${encodeURIComponent(c.address)}`}><MapPin className="h-3.5 w-3.5" />Abrir no mapa</a>}
            </div>
          </Card>
          <Card title="Pacote contratado">
            {contract ? (
              <div>
                <div className="font-display text-xl font-semibold text-white">{contract.package_name}</div>
                <div className="mt-1 text-sm text-mist/60">{money(contract.negotiated_price)}/mês · {contract.billing_frequency === 'mensal' ? `vence dia ${contract.due_day}` : `semanal (${WEEKDAYS_LONG[contract.due_weekday].toLowerCase()})`}</div>
                <div className="mt-4 space-y-3 text-sm">
                  {([['Posts', prog.post, 'concluídos'], ['Reels', prog.reels, 'concluídos'], ['Stories', prog.stories, 'publicados']] as const).map(([l, v, s]) => {
                    return v.target > 0 && (
                      <div key={l}><div className="mb-1 flex justify-between"><span className="text-mist/70">{l}</span><span className="tabular-nums text-white">{v.done} de {v.target} {s}</span></div><Progress value={v.done} max={v.target} /></div>
                    );
                  })}
                  <div className="text-xs text-mist/45">Progresso desta semana</div>
                </div>
              </div>
            ) : <Empty title="Sem pacote" action={<Button size="sm" onClick={() => open('contract')}><Plus className="h-4 w-4" />Definir pacote</Button>} />}
          </Card>
          <Card title="Em aberto">
            <div className="font-display text-2xl font-semibold text-white">{money(pending.reduce((s, i) => s + Number(i.balance), 0))}</div>
            <div className="text-xs text-mist/50">{pending.length} parcela(s) · recebido no total {money(totalReceived)}</div>
            <Button className="mt-4 w-full" onClick={() => open('pay')}>Registrar pagamento</Button>
          </Card>
          <Card title="Próxima gravação">
            {(() => { const r = data.recs.filter((r) => r.recording_date >= today && r.status !== 'cancelada').at(-1); return r ? (
              <div><div className="text-white">{fmtDate(r.recording_date, "EEEE, dd/MM")} às {hhmm(r.start_time)}</div><div className="text-sm text-mist/55">{r.recording_type}</div></div>
            ) : <div className="text-sm text-mist/50">Nenhuma agendada</div>; })()}
            <Button variant="secondary" className="mt-4 w-full" onClick={() => open('rec')}>Agendar gravação</Button>
          </Card>
          <Card title="Lembretes ativos">
            <div className="font-display text-2xl font-semibold text-white">{data.reminders.filter((r) => r.active).length}</div>
            <Button variant="secondary" className="mt-4 w-full" onClick={() => open('reminder')}>Novo lembrete</Button>
          </Card>
        </div>
      )}

      {tab === 'contrato' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title="Contrato atual" action={contract ? <Button size="sm" variant="secondary" onClick={() => open('contract', contract)}><Pencil className="h-3.5 w-3.5" /> Editar</Button> : null}>
            {contract ? (
              <dl className="grid grid-cols-2 gap-4 text-sm">
                <div><dt className="text-xs text-mist/50">Pacote</dt><dd className="font-medium text-white">{contract.package_name}</dd></div>
                <div><dt className="text-xs text-mist/50">Situação</dt><dd><Badge tone={contract.status === 'ativo' ? 'lime' : 'amber'}>{contract.status}</Badge></dd></div>
                <div><dt className="text-xs text-mist/50">Valor original</dt><dd className="tabular-nums text-mist/70 line-through">{money(contract.original_price)}</dd></div>
                <div><dt className="text-xs text-mist/50">Valor negociado</dt><dd className="font-display text-lg font-semibold tabular-nums text-lime">{money(contract.negotiated_price)}</dd></div>
                <div className="col-span-2"><dt className="text-xs text-mist/50">Serviços incluídos</dt><dd className="mt-1 text-white">
                  {contract.posts_per_week} posts/semana · {contract.reels_per_week} Reels/semana · {contract.stories_per_day} stories/dia ({contract.stories_weekdays.map((d) => WEEKDAYS_SHORT[d]).join(', ')})</dd></div>
                <div><dt className="text-xs text-mist/50">Cobrança</dt><dd className="text-white">{contract.billing_frequency === 'mensal' ? `Mensal · dia ${contract.due_day}` : `Semanal · ${WEEKDAYS_LONG[contract.due_weekday]}`}</dd></div>
                <div><dt className="text-xs text-mist/50">Início</dt><dd className="text-white">{fmtDate(contract.start_date)}</dd></div>
                {contract.notes && <div className="col-span-2 text-mist/70">{contract.notes}</div>}
              </dl>
            ) : <Empty title="Nenhum contrato ativo" action={<Button onClick={() => open('contract')}><Plus className="h-4 w-4" /> Novo contrato</Button>} />}
            {contract && <Button variant="ghost" size="sm" className="mt-4" onClick={() => open('contract')}><Repeat className="h-3.5 w-3.5" /> Trocar de pacote</Button>}
          </Card>
          <Card title="Histórico de valores">
            {data.history.length === 0 ? <Empty title="Sem alterações" /> : (
              <div className="divide-y divide-white/[0.06]">
                {data.history.map((h) => (
                  <div key={h.id} className="flex items-center justify-between py-2.5 text-sm">
                    <div><div className="text-white">{h.old_price !== null ? <><span className="text-mist/50 line-through">{money(h.old_price)}</span> → </> : null}{money(h.new_price)}</div>
                      <div className="text-xs text-mist/50">{h.reason}</div></div>
                    <div className="text-xs text-mist/45">{format(new Date(h.changed_at), 'dd/MM/yyyy HH:mm')}</div>
                  </div>
                ))}
              </div>
            )}
          </Card>
          {data.contracts.filter((x) => x.id !== contract?.id).length > 0 && (
            <Card title="Contratos anteriores" className="lg:col-span-2">
              {data.contracts.filter((x) => x.id !== contract?.id).map((x) => (
                <div key={x.id} className="flex justify-between py-2 text-sm"><span className="text-white">{x.package_name} · {money(x.negotiated_price)}</span>
                  <span className="text-mist/50">{fmtDate(x.start_date)} — {x.end_date ? fmtDate(x.end_date) : x.status}</span></div>
              ))}
            </Card>
          )}
        </div>
      )}

      {tab === 'financeiro' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="flex flex-wrap gap-2 lg:col-span-2">
            <Button onClick={() => open('pay')}>Registrar pagamento</Button>
            <Button variant="secondary" onClick={() => open('capture')}>Captação avulsa</Button>
            <Button variant="secondary" onClick={() => open('extra')}>Cobrança extra</Button>
          </div>
          <Card title={`Pendentes e próximos vencimentos (${pending.length})`} action={contract && <span className="text-xs text-mist/50">Forma: {contract.billing_frequency}</span>}>
            {pending.length === 0 ? <Empty title="Tudo em dia 🎉" /> :
              <div className="divide-y divide-white/[0.06]">{[...pending].reverse().map((i) => <InstallmentLine key={i.id} i={i} onPay={() => open('pay', i)} onEdit={() => open('invoice', i.invoice_id)} />)}</div>}
          </Card>
          <Card title="Pagamentos realizados">
            {data.payments.length === 0 ? <Empty title="Nenhum pagamento" /> : (
              <div className="divide-y divide-white/[0.06]">
                {data.payments.map((p) => (
                  <div key={p.id} className="flex items-center justify-between py-2.5 text-sm">
                    <div><div className="text-white">{money(p.amount)} <span className="text-mist/50">· {PAYMENT_METHODS[p.method]}</span></div>{p.notes && <div className="text-xs text-mist/50">{p.notes}</div>}</div>
                    <div className="flex items-center gap-2"><span className="text-xs text-mist/50">{fmtDate(p.paid_at)}</span>
                      <button className="text-mist/35 hover:text-red-300" title="Estornar" onClick={async () => {
                        if (!(await confirm(`Estornar o pagamento de ${money(p.amount)}?`))) return;
                        must(await supabase.from('payments').delete().eq('id', p.id)); toast('Pagamento estornado'); reload(true);
                      }}><Trash2 className="h-3.5 w-3.5" /></button></div>
                  </div>
                ))}
              </div>
            )}
          </Card>
          <Card title="Histórico de cobranças" className="lg:col-span-2">
            {paid.length === 0 ? <Empty title="Sem histórico" /> : <div className="divide-y divide-white/[0.06]">{paid.map((i) => <InstallmentLine key={i.id} i={i} onEdit={() => open('invoice', i.invoice_id)} />)}</div>}
          </Card>
        </div>
      )}

      {tab === 'agenda' && (
        <div className="space-y-4">
          <Button onClick={() => open('rec')}><Plus className="h-4 w-4" /> Nova gravação</Button>
          {[['Próximas gravações', data.recs.filter((r) => r.recording_date >= today).reverse()], ['Gravações anteriores', data.recs.filter((r) => r.recording_date < today)]].map(([t, list]) => (
            <Card key={t as string} title={t as string}>
              {(list as Recording[]).length === 0 ? <Empty title="Nenhuma gravação" /> : (
                <div className="divide-y divide-white/[0.06]">
                  {(list as Recording[]).map((r) => (
                    <button key={r.id} onClick={() => open('rec', r)} className="flex w-full items-center gap-3 py-3 text-left">
                      <div className="w-24 text-sm text-white">{fmtDate(r.recording_date, 'dd/MM/yy')}<div className="text-xs text-mist/50">{hhmm(r.start_time)}{r.end_time ? `–${hhmm(r.end_time)}` : ''}</div></div>
                      <div className="flex-1 text-sm text-mist/80">{r.recording_type}{r.rescheduled_from && <span className="ml-2 text-xs text-amber-300">reagendada</span>}</div>
                      <Badge tone={RECORDING_STATUS[r.status].tone}>{RECORDING_STATUS[r.status].label}</Badge>
                    </button>
                  ))}
                </div>
              )}
            </Card>
          ))}
        </div>
      )}

      {tab === 'producao' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="flex flex-wrap gap-2 lg:col-span-2">
            <Button onClick={() => open('content')}><Plus className="h-4 w-4" /> Conteúdo</Button>
            <Button variant="secondary" onClick={() => open('content', { is_extra: true })}>Tarefa extra</Button>
            <Button variant="secondary" onClick={() => open('delivery')}>Nova entrega</Button>
          </div>
          {[['Conteúdos previstos', data.contents.filter((x) => !['concluido', 'entregue', 'publicado'].includes(x.status))],
            ['Conteúdos produzidos', data.contents.filter((x) => x.status === 'concluido')],
            ['Publicações', data.contents.filter((x) => x.status === 'publicado' || x.status === 'entregue')]].map(([t, list]) => (
            <Card key={t as string} title={`${t} (${(list as Content[]).length})`}>
              {(list as Content[]).length === 0 ? <Empty title="Nada aqui" /> : (
                <div className="divide-y divide-white/[0.06]">
                  {(list as Content[]).slice(0, 30).map((x) => (
                    <button key={x.id} onClick={() => open('content', x)} className="flex w-full items-center justify-between gap-2 py-2.5 text-left text-sm">
                      <span className="truncate text-white">{CONTENT_TYPES[x.content_type]}{x.quantity > 1 ? ` ×${x.quantity}` : ''}{x.title ? ` · ${x.title}` : ''}{x.is_extra && <Badge tone="amber" className="ml-2">Extra</Badge>}</span>
                      <span className="flex shrink-0 items-center gap-2"><span className="text-xs text-mist/45">{fmtDate(x.due_date, 'dd/MM')}</span><Badge tone={CONTENT_STATUS[x.status].tone}>{CONTENT_STATUS[x.status].label}</Badge></span>
                    </button>
                  ))}
                </div>
              )}
            </Card>
          ))}
          <Card title={`Entregas (${data.deliveries.length})`}>
            {data.deliveries.length === 0 ? <Empty title="Nenhuma entrega" /> : data.deliveries.map((d) => (
              <button key={d.id} onClick={() => open('delivery', d)} className="flex w-full items-center justify-between py-2.5 text-left text-sm">
                <span className="text-white">{d.title}</span><Badge tone={d.status === 'entregue' ? 'lime' : 'amber'}>{d.status === 'entregue' ? `Entregue ${fmtDate(d.delivered_at, 'dd/MM')}` : `Até ${fmtDate(d.due_date, 'dd/MM')}`}</Badge>
              </button>
            ))}
          </Card>
        </div>
      )}

      {tab === 'lembretes' && (
        <Card title="Lembretes e tarefas recorrentes" action={<Button size="sm" onClick={() => open('reminder')}><Plus className="h-3.5 w-3.5" /> Lembrete</Button>}>
          {data.reminders.length === 0 ? <Empty title="Nenhum lembrete" text="Ex.: seg a sex às 08:00 — Publicar Stories." /> : (
            <div className="divide-y divide-white/[0.06]">
              {data.reminders.map((r) => (
                <button key={r.id} onClick={() => open('reminder', r)} className="flex w-full items-center gap-3 py-3 text-left">
                  <div className="w-14 font-display font-semibold tabular-nums text-lime">{hhmm(r.remind_time)}</div>
                  <div className="flex-1"><div className="text-sm text-white">{r.title}</div>
                    <div className="text-xs text-mist/50">{REMINDER_TYPES[r.reminder_type]} · {r.frequency === 'semanal' ? r.weekdays.map((d) => WEEKDAYS_SHORT[d]).join(', ') : r.frequency}</div></div>
                  <Badge tone={r.active ? 'lime' : 'neutral'}>{r.active ? 'Ativo' : 'Pausado'}</Badge>
                </button>
              ))}
            </div>
          )}
        </Card>
      )}

      {tab === 'historico' && (
        <Card title="Alterações e atividades">
          {data.activity.length === 0 ? <Empty title="Sem atividades" /> : (
            <ol className="relative ml-2 border-l border-white/10">
              {data.activity.map((a) => (
                <li key={a.id} className="mb-4 ml-4">
                  <span className="absolute -left-[5px] mt-1.5 h-2.5 w-2.5 rounded-full bg-lime" />
                  <div className="text-sm text-white">{a.summary} <span className="text-mist/45">· {a.action}</span></div>
                  <div className="text-xs text-mist/45">{format(new Date(a.created_at), 'dd/MM/yyyy HH:mm')}</div>
                </li>
              ))}
            </ol>
          )}
          {c.notes && <div className="mt-2 border-t border-white/[0.06] pt-4"><div className="mb-1 text-xs text-mist/50">Observações</div><div className="whitespace-pre-wrap text-sm text-mist/80">{c.notes}</div></div>}
        </Card>
      )}

      <ClientForm open={modal === 'edit'} onClose={close} client={c} />
      <ContractModal open={modal === 'contract'} onClose={close} clientId={c.id} contract={sel as Contract | null} />
      <PaymentModal open={modal === 'pay'} onClose={close} installment={sel as InstallmentRow | null} clientId={c.id} />
      <CaptureModal open={modal === 'capture'} onClose={close} clientId={c.id} />
      <ExtraChargeModal open={modal === 'extra'} onClose={close} clientId={c.id} />
      <InvoiceEditor open={modal === 'invoice'} onClose={close} invoiceId={sel as string | null} />
      <RecordingModal open={modal === 'rec'} onClose={close} recording={sel as Recording | null} clientId={c.id} />
      <ContentModal open={modal === 'content'} onClose={close} content={(sel as Content)?.id ? (sel as Content) : null} clientId={c.id} defaults={(sel as Content)?.id ? undefined : (sel as Partial<Content>) ?? undefined} />
      <DeliveryModal open={modal === 'delivery'} onClose={close} delivery={sel as Delivery | null} clientId={c.id} />
      <ReminderModal open={modal === 'reminder'} onClose={close} reminder={sel as Reminder | null} clientId={c.id} />
      {dialog}
    </div>
  );
}
