// Todos os formulários do app, abertos por um único host (openModal)
import React, { useEffect, useState } from 'react';
import { db } from './lib/api';
import { useStore } from './lib/store';
import { Area, Badge, Btn, Days, Field, Form, Input, Modal, Select, payTone } from './ui';
import {
  CONTENT_STATUS, CONTENT_TYPES, METHODS, PAY_STATUS, REC_STATUS, REMINDER_KINDS, REPEATS, WD_LONG,
  addDays, fmtDate, fmtMonth, hm, money, monthStart, num, suggestDays, sum, today,
} from './lib/util';

let open: (m: any) => void = () => {};
export const openModal = (type: string, props: any = {}) => open({ type, ...props });

const nul = (s: any) => (s === '' || s === undefined ? null : s);
const activeClients = (data: any) => data.clients.filter((c: any) => !c.archived_at).map((c: any) => [c.id, c.name]);
const amount = (v: any, label = 'Valor') => { const n = num(v); if (!(n >= 0)) throw new Error(`${label} inválido.`); return Math.round(n * 100) / 100; };
const br = (n: any) => (n === null || n === undefined || n === '' ? '' : String(n).replace('.', ','));
const ClientSelect = ({ bind, data, optional }: any) => (
  <Field label="Estabelecimento"><Select {...bind('client_id')} required={!optional} placeholder={optional ? 'Nenhum (geral)' : 'Escolha…'} options={activeClients(data)} /></Field>
);
const Danger = ({ label, onConfirm }: any) => {
  const [sure, setSure] = useState(false);
  return <Btn kind="danger" onClick={() => (sure ? onConfirm() : setSure(true))}>{sure ? 'Confirmar?' : label}</Btn>;
};

/* ---------------- Cliente + contrato ---------------- */
function ClientForm({ id, close }: any) {
  const { data, run } = useStore();
  const c = data.clients.find((x) => x.id === id);
  const k = data.contracts.find((x) => x.client_id === id);
  const packs = data.packages.filter((p) => p.kind === 'mensal');
  const initial = {
    name: c?.name ?? '', owner_name: c?.owner_name ?? '', phone: c?.phone ?? '', instagram: c?.instagram ?? '', address: c?.address ?? '',
    contract_start: c?.contract_start ?? today(), notes: c?.notes ?? '', active: c ? c.active : true,
    package_id: k?.package_id ?? '', negotiated_price: br(k?.negotiated_price), billing_mode: k?.billing_mode ?? 'mensal',
    due_day: k?.due_day ?? 5, weekly_weekday: k?.weekly_weekday ?? 5, weekly_plan: k?.weekly_plan ?? 'auto',
    weekly_values: (k?.weekly_values ?? []).map(br).concat(['', '', '', '', '']).slice(0, 5),
    billing_from: (k?.billing_from ?? monthStart()).slice(0, 7), contract_active: k ? k.active : true,
    post_days: k?.post_days ?? [], reel_days: k?.reel_days ?? [], story_days: k?.story_days ?? [1, 2, 3, 4, 5], apply_now: true,
  };
  const save = async (v: any) => {
    const ok = await run(async () => {
      if (!v.name.trim()) throw new Error('Informe o nome do estabelecimento.');
      let contract: any = null;
      if (v.package_id) {
        const price = amount(v.negotiated_price, 'Valor negociado');
        const values = v.weekly_values.filter((x: string) => x !== '').map((x: string) => amount(x, 'Parcela'));
        const manual = v.billing_mode === 'semanal' && v.weekly_plan === 'manual';
        if (manual && sum(values, (x) => x) !== price) throw new Error(`As parcelas somam ${money(sum(values, (x) => x))}, mas o valor negociado é ${money(price)}.`);
        contract = {
          package_id: v.package_id, negotiated_price: price, billing_mode: v.billing_mode, due_day: Number(v.due_day),
          weekly_weekday: Number(v.weekly_weekday), weekly_plan: v.weekly_plan, weekly_values: manual ? values : null,
          billing_from: (v.billing_from || monthStart().slice(0, 7)) + '-01', active: v.contract_active,
          post_days: v.post_days, reel_days: v.reel_days, story_days: v.story_days,
        };
      }
      const row = {
        name: v.name.trim(), owner_name: nul(v.owner_name), phone: nul(v.phone), instagram: nul(v.instagram), address: nul(v.address),
        contract_start: nul(v.contract_start), notes: nul(v.notes), active: v.active,
      };
      let clientId = id;
      if (id) await db.update('clients', id, row);
      else clientId = (await db.insert('clients', row)).id;
      if (contract) {
        try {
          if (k) await db.update('contracts', k.id, contract);
          else await db.insert('contracts', { ...contract, client_id: clientId });
        } catch (e) {
          if (!id) await db.remove('clients', clientId); // não deixa cadastro pela metade
          throw e;
        }
        // atualiza a mensalidade do mês se ainda não houver pagamento
        const changed = k && (Number(k.negotiated_price) !== contract.negotiated_price || k.package_id !== contract.package_id
          || k.billing_mode !== contract.billing_mode || k.due_day !== contract.due_day || k.weekly_weekday !== contract.weekly_weekday
          || k.weekly_plan !== contract.weekly_plan || JSON.stringify(k.weekly_values?.map(Number) ?? null) !== JSON.stringify(contract.weekly_values));
        if (changed && v.apply_now) {
          const ch = data.charges.find((x) => x.client_id === clientId && x.kind === 'recorrente' && x.competence === monthStart() && !x.canceled);
          const paid = ch && data.installment_status.some((i) => i.charge_id === ch.id && Number(i.paid) > 0);
          if (ch && !paid) await db.rpc('refresh_charge', { p_charge: ch.id });
        }
      }
    }, id ? 'Cadastro atualizado' : 'Cliente cadastrado');
    if (ok) close();
  };
  return (
    <Form initial={initial} onSubmit={save}>
      {({ v, set, bind }: any) => {
        const p = packs.find((x) => x.id === v.package_id);
        const pick = (pid: string) => {
          const n = packs.find((x) => x.id === pid);
          set('package_id', pid);
          if (!n) return;
          set('negotiated_price', br(n.original_price));
          set('post_days', suggestDays(n.posts_per_week));
          set('reel_days', suggestDays(n.reels_per_week));
        };
        return <>
          <Field label="Nome do estabelecimento"><Input {...bind('name')} required autoFocus={!id} /></Field>
          <Field label="Responsável" half><Input {...bind('owner_name')} /></Field>
          <Field label="Telefone / WhatsApp" half><Input {...bind('phone')} type="tel" /></Field>
          <Field label="Instagram" half><Input {...bind('instagram')} placeholder="@perfil" autoCapitalize="none" /></Field>
          <Field label="Início do contrato" half><Input {...bind('contract_start')} type="date" /></Field>
          <Field label="Endereço"><Input {...bind('address')} /></Field>
          <Field label="Observações"><Area {...bind('notes')} /></Field>
          <label className="col-span-2 flex items-center gap-2 text-sm"><input type="checkbox" checked={v.active} onChange={(e) => set('active', e.target.checked)} /> Cliente ativo</label>

          <div className="col-span-2 mt-2 border-t border-line pt-3 text-[15px] font-semibold">Pacote e pagamento</div>
          <Field label="Pacote mensal" hint={k ? undefined : 'Deixe em branco para clientes só de captação avulsa.'}>
            <Select name="package_id" value={v.package_id} onChange={(e: any) => pick(e.target.value)} placeholder={k ? undefined : 'Sem pacote mensal'} options={packs.map((x) => [x.id, x.name])} />
          </Field>
          {p && <>
            <Field label="Valor original" half><Input value={money(k && k.package_id === p.id ? k.original_price : p.original_price)} disabled /></Field>
            <Field label="Valor negociado" half><Input {...bind('negotiated_price')} inputMode="decimal" required /></Field>
            <div className="col-span-2 text-xs text-mute">{p.posts_per_week} posts e {p.reels_per_week} Reels por semana · {p.stories_per_day} Stories por dia</div>
            <Field label="Cobrança" half><Select {...bind('billing_mode')} options={{ mensal: 'Mensal', semanal: 'Semanal' }} /></Field>
            {v.billing_mode === 'mensal'
              ? <Field label="Dia do vencimento" half><Input {...bind('due_day')} type="number" min={1} max={31} required /></Field>
              : <Field label="Vence toda" half><Select {...bind('weekly_weekday')} options={WD_LONG.map((d, i) => [i, d])} /></Field>}
            {v.billing_mode === 'semanal' && <Field label="Divisão" hint="Meses com cinco semanas são calculados automaticamente.">
              <Select {...bind('weekly_plan')} options={{ auto: 'Dividir pelas semanas do mês (4 ou 5)', quatro: 'Sempre 4 parcelas', manual: 'Definir cada valor' }} />
            </Field>}
            {v.billing_mode === 'semanal' && v.weekly_plan === 'manual' && <div className="col-span-2">
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                {v.weekly_values.map((x: string, i: number) => <label key={i} className="text-xs">Semana {i + 1}
                  <Input inputMode="decimal" value={x} onChange={(e: any) => set('weekly_values', v.weekly_values.map((y: string, j: number) => (j === i ? e.target.value : y)))} /></label>)}
              </div>
              <p className="mt-1 text-xs text-mute">A soma deve ser o valor negociado. Em mês de 4 semanas, a 5ª soma na 4ª. Deixando a 5ª vazia, a quinta semana não é cobrada.</p>
            </div>}
            <Field label="Gerar cobranças a partir de" half><Input {...bind('billing_from')} type="month" required /></Field>
            <label className="col-span-2 flex items-center gap-2 self-end py-2 text-sm sm:col-span-1"><input type="checkbox" checked={v.contract_active} onChange={(e) => set('contract_active', e.target.checked)} /> Cobrança recorrente ligada</label>
            {k && <label className="col-span-2 flex items-center gap-2 text-sm"><input type="checkbox" checked={v.apply_now} onChange={(e) => set('apply_now', e.target.checked)} /> Aplicar mudanças também ao mês atual (se ainda sem pagamento)</label>}
            <div className="col-span-2 mt-1 text-[13px] font-medium">Dias de Posts</div><div className="col-span-2"><Days value={v.post_days} onChange={(d: any) => set('post_days', d)} /></div>
            <div className="col-span-2 text-[13px] font-medium">Dias de Reels</div><div className="col-span-2"><Days value={v.reel_days} onChange={(d: any) => set('reel_days', d)} /></div>
            <div className="col-span-2 text-[13px] font-medium">Dias de Stories</div><div className="col-span-2"><Days value={v.story_days} onChange={(d: any) => set('story_days', d)} /></div>
          </>}
        </>;
      }}
    </Form>
  );
}

/* ---------------- Pagamentos ---------------- */
function PaymentForm({ installment, close }: any) {
  const { data, run, client } = useStore();
  const open = data.installment_status.filter((i) => Number(i.remaining) > 0);
  const first = installment ?? '';
  const label = (i: any) => `${client(i.client_id)?.name} · vence ${fmtDate(i.due_date)} · ${money(i.remaining)}`;
  if (!open.length) return <p className="text-sm text-mute">Não há parcelas em aberto. Cadastre um pacote, uma captação avulsa ou uma cobrança extra.</p>;
  return (
    <Form submit="Registrar pagamento" initial={{ installment_id: first, amount: br(open.find((i) => i.id === first)?.remaining), paid_at: today(), method: 'pix', notes: '' }}
      onSubmit={async (v: any) => {
        if (await run(() => db.insert('payments', { installment_id: v.installment_id, amount: amount(v.amount), paid_at: v.paid_at, method: v.method, notes: nul(v.notes) }), 'Pagamento registrado')) close();
      }}>
      {({ v, set, bind }: any) => <>
        <Field label="Parcela"><Select name="installment_id" required value={v.installment_id} placeholder="Escolha…" options={open.map((i) => [i.id, label(i)])}
          onChange={(e: any) => { set('installment_id', e.target.value); set('amount', br(open.find((i) => i.id === e.target.value)?.remaining)); }} /></Field>
        <Field label="Valor recebido" half hint="Menor que o saldo = pagamento parcial."><Input {...bind('amount')} inputMode="decimal" required /></Field>
        <Field label="Data do pagamento" half><Input {...bind('paid_at')} type="date" required /></Field>
        <Field label="Forma"><Select {...bind('method')} options={METHODS} /></Field>
        <Field label="Observações"><Input {...bind('notes')} /></Field>
      </>}
    </Form>
  );
}

function InstallmentDetail({ installment, close }: any) {
  const { data, run, client } = useStore();
  const i = data.installment_status.find((x) => x.id === installment);
  if (!i) return <p className="text-sm text-mute">Esta parcela não existe mais.</p>;
  const ch = data.charges.find((c) => c.id === i.charge_id);
  const pays = data.payments.filter((p) => p.installment_id === i.id);
  const adj = data.adjustments.filter((a) => a.charge_id === i.charge_id);
  return (
    <div className="space-y-4 text-sm">
      <div className="flex items-start justify-between gap-2"><div><div className="font-semibold">{client(i.client_id)?.name}</div><div className="text-mute">{i.description} · {fmtMonth(i.competence)} · parcela {i.number}</div></div><Badge tone={payTone(i.status)}>{PAY_STATUS[i.status]}</Badge></div>
      <dl className="grid grid-cols-3 gap-2 rounded-xl bg-soft p-3 text-center tabular-nums">
        {[['Valor', i.amount], ['Recebido', i.paid], ['Saldo', i.remaining]].map(([l, x]: any) => <div key={l}><dt className="text-xs text-mute">{l}</dt><dd className="font-semibold">{money(x)}</dd></div>)}
      </dl>
      {Number(i.remaining) > 0 && <Btn kind="good" className="w-full" onClick={() => openModal('payment', { installment: i.id })}>Registrar pagamento</Btn>}
      {pays.length > 0 && <div><div className="mb-1 font-medium">Recebimentos</div>{pays.map((p) => (
        <div key={p.id} className="flex items-center justify-between gap-2 border-t border-line py-2"><span>{fmtDate(p.paid_at)} · {METHODS[p.method]} · {money(p.amount)}{p.notes && <span className="block text-mute">{p.notes}</span>}</span>
          <Danger label="Estornar" onConfirm={() => run(() => db.remove('payments', p.id), 'Pagamento estornado')} /></div>))}</div>}

      <Form key={i.amount + i.due_date} submit="Salvar parcela" initial={{ amount: br(i.amount), due_date: i.due_date }}
        onSubmit={(v: any) => run(() => db.update('installments', i.id, { amount: amount(v.amount), due_date: v.due_date }), 'Parcela atualizada')}>
        {({ bind }: any) => <><Field label="Valor da parcela" half><Input {...bind('amount')} inputMode="decimal" /></Field><Field label="Vencimento" half><Input {...bind('due_date')} type="date" /></Field></>}
      </Form>

      <div className="border-t border-line pt-3">
        <div className="mb-2 font-medium">Desconto ou valor extra nesta cobrança</div>
        {adj.map((a) => <div key={a.id} className="mb-1 text-mute">{a.kind === 'desconto' ? '− ' : '+ '}{money(a.amount)} {a.description}</div>)}
        <Form key={adj.length} submit="Aplicar" initial={{ kind: 'desconto', amount: '', description: '' }}
          onSubmit={(v: any) => run(() => db.rpc('add_adjustment', { p_charge: i.charge_id, p_kind: v.kind, p_amount: amount(v.amount), p_description: nul(v.description) }), 'Ajuste aplicado')}>
          {({ bind }: any) => <><Field label="Tipo" half><Select {...bind('kind')} options={{ desconto: 'Desconto', extra: 'Valor extra' }} /></Field><Field label="Valor" half><Input {...bind('amount')} inputMode="decimal" required /></Field><Field label="Motivo"><Input {...bind('description')} /></Field></>}
        </Form>
      </div>
      <div className="flex flex-wrap gap-2 border-t border-line pt-3">
        {ch?.kind === 'recorrente' && <Btn small onClick={() => run(() => db.rpc('refresh_charge', { p_charge: i.charge_id }), 'Parcelas recalculadas pelo contrato').then((ok) => ok && close())}>Recalcular pelo contrato (remove ajustes)</Btn>}
        <Danger label="Cancelar cobrança" onConfirm={async () => {
          if (await run(async () => {
            if (data.installment_status.some((x) => x.charge_id === i.charge_id && Number(x.paid) > 0)) throw new Error('Estorne os pagamentos antes de cancelar.');
            await db.update('charges', i.charge_id, { canceled: true });
          }, 'Cobrança cancelada')) close();
        }} />
      </div>
    </div>
  );
}

function ExtraForm({ client_id, close }: any) {
  const { data, run } = useStore();
  return <Form initial={{ client_id: client_id ?? '', description: '', amount: '', due: today() }}
    onSubmit={async (v: any) => { if (await run(() => db.rpc('create_extra_charge', { p_client: v.client_id, p_description: v.description, p_amount: amount(v.amount), p_due: v.due }), 'Cobrança criada')) close(); }}>
    {({ bind }: any) => <><ClientSelect bind={bind} data={data} /><Field label="Descrição"><Input {...bind('description')} required /></Field><Field label="Valor" half><Input {...bind('amount')} inputMode="decimal" required /></Field><Field label="Vencimento" half><Input {...bind('due')} type="date" required /></Field></>}
  </Form>;
}

function JobForm({ client_id, close }: any) {
  const { data, run } = useStore();
  const rate = (t: string) => data.packages.find((p) => p.code === t)?.original_price ?? (t === 'videos' ? 150 : 200);
  return <Form submit="Contratar captação" initial={{ client_id: client_id ?? '', type: 'videos', hours: '1', rate: br(rate('videos')), date: today(), due: today(), start: '14:00', end: '15:00', schedule: true, notes: '' }}
    onSubmit={async (v: any) => {
      if (await run(() => db.rpc('create_job', { p_client: v.client_id, p_type: v.type, p_hours: amount(v.hours, 'Quantidade de horas'), p_rate: amount(v.rate, 'Valor por hora'), p_date: v.date, p_due: v.due, p_notes: nul(v.notes), p_start: v.schedule ? v.start : null, p_end: v.schedule ? v.end : null }), 'Captação registrada')) close();
    }}>
    {({ v, set, bind }: any) => <>
      <ClientSelect bind={bind} data={data} />
      <Field label="Tipo de captação"><Select value={v.type} onChange={(e: any) => { set('type', e.target.value); set('rate', br(rate(e.target.value))); }} options={{ videos: 'Somente vídeos', videos_imagens: 'Vídeos e imagens' }} /></Field>
      <Field label="Quantidade de horas" half><Input {...bind('hours')} inputMode="decimal" required /></Field>
      <Field label="Valor por hora" half><Input {...bind('rate')} inputMode="decimal" required /></Field>
      <div className="col-span-2 flex items-center justify-between rounded-xl bg-soft px-4 py-3"><span className="text-sm">Valor total</span><strong className="text-lg tabular-nums" data-testid="job-total">{money((num(v.hours) || 0) * (num(v.rate) || 0))}</strong></div>
      <Field label="Data da gravação" half><Input {...bind('date')} type="date" required /></Field>
      <Field label="Vencimento do pagamento" half><Input {...bind('due')} type="date" required /></Field>
      <label className="col-span-2 flex items-center gap-2 text-sm"><input type="checkbox" checked={v.schedule} onChange={(e) => set('schedule', e.target.checked)} /> Colocar na agenda</label>
      {v.schedule && <><Field label="Início" half><Input {...bind('start')} type="time" required /></Field><Field label="Término" half><Input {...bind('end')} type="time" required /></Field></>}
      <Field label="Observações" hint="Material entregue editado, conforme as referências do cliente."><Area {...bind('notes')} /></Field>
    </>}
  </Form>;
}

/* ---------------- Agenda ---------------- */
function RecordingForm({ id, date, client_id, close }: any) {
  const { data, run } = useStore();
  const r = data.recordings.find((x) => x.id === id);
  const addr = (cid: string) => data.clients.find((c) => c.id === cid)?.address ?? '';
  const initial = r ? { ...r, start_time: hm(r.start_time), end_time: hm(r.end_time), package_id: r.package_id ?? '' }
    : { client_id: client_id ?? '', date: date ?? today(), start_time: '14:00', end_time: '15:00', type: 'Captação de vídeos', package_id: data.contracts.find((c) => c.client_id === client_id)?.package_id ?? '', address: addr(client_id), notes: '', status: 'agendada' };
  return <Form initial={initial}
    extra={r && <Danger label="Excluir" onConfirm={async () => { if (await run(() => db.remove('recordings', r.id), 'Gravação excluída')) close(); }} />}
    onSubmit={async (v: any) => {
      const row = { client_id: v.client_id, date: v.date, start_time: v.start_time, end_time: v.end_time, type: v.type, package_id: nul(v.package_id), address: nul(v.address), notes: nul(v.notes), status: v.status };
      if (await run(async () => { if (row.end_time <= row.start_time) throw new Error('O término deve ser depois do início.'); r ? await db.update('recordings', r.id, row) : await db.insert('recordings', row); }, r ? 'Gravação atualizada' : 'Gravação agendada')) close();
    }}>
    {({ v, set, bind }: any) => <>
      <Field label="Estabelecimento"><Select required value={v.client_id} placeholder="Escolha…" options={activeClients(data)} onChange={(e: any) => { set('client_id', e.target.value); set('address', addr(e.target.value)); set('package_id', data.contracts.find((c) => c.client_id === e.target.value)?.package_id ?? ''); }} /></Field>
      <Field label="Data"><Input {...bind('date')} type="date" required /></Field>
      <Field label="Início" half><Input {...bind('start_time')} type="time" required /></Field>
      <Field label="Término" half><Input {...bind('end_time')} type="time" required /></Field>
      <Field label="Tipo de gravação" half><Input {...bind('type')} required list="tipos-gravacao" /><datalist id="tipos-gravacao"><option value="Captação de vídeos" /><option value="Captação de vídeos e imagens" /><option value="Reels" /><option value="Institucional" /></datalist></Field>
      <Field label="Pacote relacionado" half><Select {...bind('package_id')} placeholder="Nenhum" options={data.packages.map((p) => [p.id, p.name])} /></Field>
      <Field label="Endereço"><Input {...bind('address')} /></Field>
      <Field label="Status"><Select {...bind('status')} options={REC_STATUS} /></Field>
      <Field label="Observações"><Area {...bind('notes')} /></Field>
    </>}
  </Form>;
}

/* ---------------- Produção e rotina ---------------- */
function ContentForm({ id, client_id, date, close }: any) {
  const { data, run } = useStore();
  const c = data.contents.find((x) => x.id === id);
  const initial = c ?? { client_id: client_id ?? '', type: 'post', title: '', planned_date: date ?? today(), status: 'pendente', quantity: 1, done_quantity: 0, notes: '' };
  return <Form initial={initial}
    extra={c && <Danger label="Remover" onConfirm={async () => { if (await run(() => db.update('contents', c.id, { removed: true }), 'Removido')) close(); }} />}
    onSubmit={async (v: any) => {
      const row: any = { client_id: v.client_id, type: v.type, title: v.title.trim() || CONTENT_TYPES[v.type], planned_date: v.planned_date, status: v.status, quantity: Number(v.quantity) || 1, notes: nul(v.notes) };
      if (c && c.status === v.status) row.done_quantity = Math.min(Number(v.done_quantity) || 0, row.quantity);
      if (await run(() => (c ? db.update('contents', c.id, row) : db.insert('contents', { ...row, extra: true })), 'Conteúdo salvo')) close();
    }}>
    {({ v, bind }: any) => <>
      <ClientSelect bind={bind} data={data} />
      <Field label="Tipo de conteúdo" half><Select {...bind('type')} options={CONTENT_TYPES} /></Field>
      <Field label="Data prevista" half><Input {...bind('planned_date')} type="date" required /></Field>
      <Field label="Título"><Input {...bind('title')} placeholder={CONTENT_TYPES[v.type]} /></Field>
      <Field label="Status"><Select {...bind('status')} options={CONTENT_STATUS} /></Field>
      <Field label="Quantidade" half><Input {...bind('quantity')} type="number" min={1} max={100} /></Field>
      {c && <Field label="Já publicados" half><Input {...bind('done_quantity')} type="number" min={0} max={v.quantity} /></Field>}
      {c?.completed_date && <div className="col-span-2 text-xs text-mute">Concluído em {fmtDate(c.completed_date)}</div>}
      <Field label="Observações"><Area {...bind('notes')} /></Field>
      {!c && <p className="col-span-2 text-xs text-mute">Entra como tarefa extra, fora do previsto no pacote.</p>}
    </>}
  </Form>;
}

function TaskForm({ id, date, client_id, close }: any) {
  const { data, run } = useStore();
  const t = data.tasks.find((x) => x.id === id);
  return <Form initial={t ? { ...t, client_id: t.client_id ?? '', repeat: false, weekdays: [] } : { title: '', client_id: client_id ?? '', date: date ?? today(), repeat: false, weekdays: [1] }}
    extra={t && <Danger label="Remover" onConfirm={async () => { if (await run(() => db.update('tasks', t.id, { removed: true }), 'Tarefa removida')) close(); }} />}
    onSubmit={async (v: any) => {
      if (await run(async () => {
        if (v.repeat) {
          if (!v.weekdays.length) throw new Error('Escolha os dias da semana.');
          await db.insert('task_templates', { title: v.title.trim(), client_id: nul(v.client_id), weekdays: v.weekdays });
        } else {
          const row = { title: v.title.trim(), client_id: nul(v.client_id), date: v.date };
          t ? await db.update('tasks', t.id, row) : await db.insert('tasks', row);
        }
      }, 'Tarefa salva')) close();
    }}>
    {({ v, set, bind }: any) => <>
      <Field label="Tarefa"><Input {...bind('title')} required autoFocus /></Field>
      <ClientSelect bind={bind} data={data} optional />
      {!t && <label className="col-span-2 flex items-center gap-2 text-sm"><input type="checkbox" checked={v.repeat} onChange={(e) => set('repeat', e.target.checked)} /> Repetir toda semana</label>}
      {v.repeat ? <div className="col-span-2"><Days value={v.weekdays} onChange={(d: any) => set('weekdays', d)} /></div> : <Field label="Dia"><Input {...bind('date')} type="date" required /></Field>}
    </>}
  </Form>;
}

function TemplateList() {
  const { data, run, client } = useStore();
  if (!data.task_templates.length) return <p className="text-sm text-mute">Nenhuma tarefa fixa. Ao criar uma tarefa, marque "Repetir toda semana".</p>;
  return <div className="space-y-3">{data.task_templates.map((t) => (
    <div key={t.id} className="rounded-xl border border-line p-3">
      <div className="mb-2 flex justify-between gap-2 text-sm"><span><strong className="font-medium">{t.title}</strong> <span className="text-mute">· {client(t.client_id)?.name ?? 'Geral'}</span></span>
        <Danger label="Excluir" onConfirm={() => run(() => db.remove('task_templates', t.id), 'Tarefa fixa excluída')} /></div>
      <Days value={t.weekdays} onChange={(d: any) => run(() => db.update('task_templates', t.id, { weekdays: d }))} />
    </div>))}</div>;
}

/* ---------------- Lembretes ---------------- */
function ReminderForm({ id, client_id, close }: any) {
  const { data, run } = useStore();
  const r = data.reminders.find((x) => x.id === id);
  const msg = (k: string) => ({ stories: 'Está na hora de publicar os stories de hoje.', reels: 'Não se esqueça de publicar o Reels programado para hoje.', post: 'Hoje tem post para publicar.', gravacao: 'Você tem uma gravação para fazer.', editar: 'Hora de editar os vídeos.', entregar: 'Há materiais para entregar.', cobrar: 'Lembre-se de cobrar o pagamento.', conferir: 'Confira os pagamentos de hoje.', outro: '' } as any)[k];
  const initial = r ? { ...r, client_id: r.client_id ?? '', time: hm(r.time), date: r.date ?? today(), end_date: r.end_date ?? '' }
    : { client_id: client_id ?? '', kind: 'stories', title: REMINDER_KINDS.stories, message: msg('stories'), time: '08:00', repeat: 'semanal', date: today(), weekdays: [1, 2, 3, 4, 5], interval_weeks: 1, start_date: today(), end_date: '', enabled: true };
  return <Form initial={initial}
    extra={r && <Danger label="Excluir" onConfirm={async () => { if (await run(() => db.remove('reminders', r.id), 'Lembrete excluído')) close(); }} />}
    onSubmit={async (v: any) => {
      const row = { client_id: nul(v.client_id), kind: v.kind, title: v.title.trim(), message: v.message.trim(), time: v.time, repeat: v.repeat, date: v.repeat === 'nenhuma' ? v.date : null, weekdays: v.weekdays, interval_weeks: Number(v.interval_weeks), start_date: v.repeat === 'nenhuma' ? v.date : v.start_date, end_date: v.repeat === 'nenhuma' ? null : nul(v.end_date), enabled: v.enabled };
      if (await run(() => (r ? db.update('reminders', r.id, row) : db.insert('reminders', row)), 'Lembrete salvo')) close();
    }}>
    {({ v, set, bind }: any) => <>
      <ClientSelect bind={bind} data={data} optional />
      <Field label="Tipo de tarefa"><Select value={v.kind} options={REMINDER_KINDS} onChange={(e: any) => { const k = e.target.value; if (v.title === REMINDER_KINDS[v.kind]) set('title', k === 'outro' ? '' : REMINDER_KINDS[k]); if (!v.message || v.message === msg(v.kind)) set('message', msg(k)); set('kind', k); }} /></Field>
      <Field label="Título"><Input {...bind('title')} required /></Field>
      <Field label="Mensagem da notificação"><Area {...bind('message')} /></Field>
      <Field label="Horário" half><Input {...bind('time')} type="time" required /></Field>
      <Field label="Repetição" half><Select {...bind('repeat')} options={REPEATS} /></Field>
      {v.repeat === 'nenhuma' ? <Field label="Data"><Input {...bind('date')} type="date" required /></Field> : <>
        {v.repeat === 'semanal' && <><div className="col-span-2"><Days value={v.weekdays} onChange={(d: any) => set('weekdays', d)} /></div>
          <Field label="A cada quantas semanas"><Input {...bind('interval_weeks')} type="number" min={1} max={8} /></Field></>}
        <Field label="Data de início" half hint={v.repeat === 'mensal' ? 'Repete neste dia do mês.' : undefined}><Input {...bind('start_date')} type="date" required /></Field>
        <Field label="Data de término" half><Input {...bind('end_date')} type="date" min={v.start_date} /></Field>
      </>}
      <label className="col-span-2 flex items-center gap-2 text-sm"><input type="checkbox" checked={v.enabled} onChange={(e) => set('enabled', e.target.checked)} /> Notificações ativadas</label>
    </>}
  </Form>;
}

const MODALS: any = {
  client: [ClientForm, (p: any) => (p.id ? 'Editar cliente' : 'Novo cliente')], payment: [PaymentForm, () => 'Registrar pagamento'],
  installment: [InstallmentDetail, () => 'Parcela'], extra: [ExtraForm, () => 'Cobrança extra'], job: [JobForm, () => 'Captação avulsa'],
  recording: [RecordingForm, (p: any) => (p.id ? 'Editar gravação' : 'Agendar gravação')], content: [ContentForm, (p: any) => (p.id ? 'Conteúdo' : 'Novo conteúdo')],
  task: [TaskForm, (p: any) => (p.id ? 'Editar tarefa' : 'Nova tarefa')], templates: [TemplateList, () => 'Tarefas fixas da semana'],
  reminder: [ReminderForm, (p: any) => (p.id ? 'Editar lembrete' : 'Novo lembrete')],
};
export function ModalHost() {
  const [stack, setStack] = useState<any[]>([]);
  useEffect(() => { open = (m) => setStack((s) => [...s, { ...m, key: Date.now() + Math.random() }]); const clear = () => setStack([]); addEventListener('hashchange', clear); return () => removeEventListener('hashchange', clear); }, []);
  return <>{stack.map((m) => {
    const [C, title] = MODALS[m.type];
    const close = () => setStack((s) => s.filter((x) => x.key !== m.key));
    return <Modal key={m.key} title={title(m)} onClose={close}><C {...m} close={close} /></Modal>;
  })}</>;
}
