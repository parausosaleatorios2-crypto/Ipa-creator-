import React, { useEffect, useState } from 'react';
import { auth, callFunction, db, getUser } from '../lib/api';
import { useStore } from '../lib/store';
import { Badge, Btn, Card, Field, Form, Input, Page } from '../ui';
import { currentEndpoint, disablePush, enablePush, pushBlocker } from '../lib/push';
import { download, hm, money, num, today, fmtStamp } from '../lib/util';

const BACKUP = ['profiles', 'packages', 'clients', 'contracts', 'price_history', 'charges', 'installments', 'adjustments', 'payments', 'jobs', 'recordings', 'contents', 'task_templates', 'tasks', 'reminders', 'occurrences', 'activity_log'];
const device = (ua: string) => /iphone/i.test(ua) ? 'iPhone' : /ipad/i.test(ua) ? 'iPad' : /android/i.test(ua) ? 'Android' : /mac/i.test(ua) ? 'Mac' : /windows/i.test(ua) ? 'Windows' : 'Navegador';

export default function Settings() {
  const { data, run, toast } = useStore();
  const [endpoint, setEndpoint] = useState<string | null>(null);
  const profile = data.profiles[0];
  useEffect(() => { currentEndpoint().then(setEndpoint); }, [data.push_subscriptions.length]);
  const here = data.push_subscriptions.some((s) => s.endpoint === endpoint);
  const blocker = pushBlocker();

  const exportBackup = async () => {
    try {
      const out: any = { app: 'pauta', version: 1, exported_at: new Date().toISOString() };
      for (const t of BACKUP) out[t] = await db.all(t, t === 'profiles' ? 'order=user_id' : 'order=id');
      download(`pauta-backup-${today()}.json`, JSON.stringify(out));
      toast('Backup gerado');
    } catch (e: any) { toast(e.message, true); }
  };
  const restore = (file: File) => run(async () => {
    const d = JSON.parse(await file.text());
    if (d.app !== 'pauta') throw new Error('Este arquivo não é um backup do Pauta.');
    await db.rpc('restore_backup', { p_data: d });
    if (d.profiles?.[0]) { const { user_id, ...p } = d.profiles[0]; await db.update('profiles', getUser().id, p, 'user_id'); }
  }, 'Backup restaurado');

  return (
    <Page title="Configurações" sub={getUser()?.email}>
      <Card title="Notificações neste aparelho" action={<Badge tone={here ? 'good' : 'mute'}>{here ? 'Ativadas' : 'Desativadas'}</Badge>}>
        {blocker && <p className="mb-3 text-sm text-warn">{blocker}</p>}
        <div className="flex flex-wrap gap-2">
          {!here && <Btn kind="primary" disabled={!!blocker} onClick={() => run(enablePush, 'Notificações ativadas')}>Ativar notificações</Btn>}
          {here && <Btn onClick={() => run(() => disablePush(endpoint!), 'Notificações desativadas')}>Desativar neste aparelho</Btn>}
          <Btn disabled={!data.push_subscriptions.length} onClick={() => run(async () => {
            const r = await callFunction('push', { action: 'test' });
            if (!r?.sent) throw new Error(r?.errors?.[0] || 'Nenhum aparelho recebeu o teste.');
          }, 'Teste enviado. Deve chegar em segundos.')}>Enviar teste</Btn>
        </div>
        {data.push_subscriptions.map((s) => <div key={s.id} className="mt-2 flex items-center justify-between gap-2 border-t border-line pt-2 text-sm"><span>{device(s.user_agent || '')}{s.platform === 'apns' && ' · app nativo'}{s.endpoint === endpoint && ' · este'}<span className="block text-xs text-mute">desde {fmtStamp(s.created_at)}</span></span><Btn small onClick={() => run(() => db.remove('push_subscriptions', s.id), 'Aparelho removido')}>Remover</Btn></div>)}
      </Card>

      {profile && <Card title="Quando avisar">
        <Form key={JSON.stringify(profile)} initial={{ ...profile, recording_morning_time: hm(profile.recording_morning_time), payment_notify_time: hm(profile.payment_notify_time) }}
          onSubmit={(v: any) => run(() => db.update('profiles', profile.user_id, {
            timezone: v.timezone, recording_lead_minutes: Number(v.recording_lead_minutes), recording_morning_time: v.recording_morning_time, payment_notice_days: Number(v.payment_notice_days),
            payment_notify_time: v.payment_notify_time, notify_recordings: v.notify_recordings, notify_payments: v.notify_payments,
          }, 'user_id'), 'Preferências salvas')}>
          {({ v, set, bind }: any) => <>
            <label className="col-span-2 flex items-center gap-2 text-sm"><input type="checkbox" checked={v.notify_recordings} onChange={(e) => set('notify_recordings', e.target.checked)} /> Avisar sobre gravações</label>
            <Field label="Aviso no dia da gravação" half><Input {...bind('recording_morning_time')} type="time" /></Field>
            <Field label="Antecedência (minutos)" half><Input {...bind('recording_lead_minutes')} type="number" min={0} max={2880} /></Field>
            <label className="col-span-2 flex items-center gap-2 text-sm"><input type="checkbox" checked={v.notify_payments} onChange={(e) => set('notify_payments', e.target.checked)} /> Avisar sobre pagamentos</label>
            <Field label="Dias antes do vencimento" half><Input {...bind('payment_notice_days')} type="number" min={0} max={30} /></Field>
            <Field label="Horário do aviso" half><Input {...bind('payment_notify_time')} type="time" /></Field>
            <Field label="Fuso horário"><Input {...bind('timezone')} /></Field>
          </>}
        </Form>
      </Card>}

      <Card title="Pacotes e preços originais">
        <p className="mb-3 text-sm text-mute">Mudar aqui não altera contratos já cadastrados: cada cliente mantém o valor negociado.</p>
        {data.packages.map((p) => <div key={p.id} className="border-t border-line py-3 first:border-0">
          <Form key={JSON.stringify(p)} initial={{ ...p, original_price: String(p.original_price).replace('.', ',') }}
            onSubmit={(v: any) => run(async () => {
              if (!(num(v.original_price) >= 0)) throw new Error('Valor inválido.');
              await db.update('packages', p.id, { name: v.name, original_price: num(v.original_price), posts_per_week: Number(v.posts_per_week), reels_per_week: Number(v.reels_per_week), stories_per_day: Number(v.stories_per_day) });
            }, 'Pacote salvo')}>
            {({ bind }: any) => <>
              <Field label="Nome" half><Input {...bind('name')} required /></Field>
              <Field label={p.kind === 'avulso' ? 'Valor por hora' : 'Valor original por mês'} half><Input {...bind('original_price')} inputMode="decimal" /></Field>
              {p.kind === 'mensal' && <div className="col-span-2 grid grid-cols-3 gap-2 text-xs">
                <label>Posts/semana<Input {...bind('posts_per_week')} type="number" min={0} max={7} /></label>
                <label>Reels/semana<Input {...bind('reels_per_week')} type="number" min={0} max={7} /></label>
                <label>Stories/dia<Input {...bind('stories_per_day')} type="number" min={0} max={30} /></label>
              </div>}
            </>}
          </Form>
        </div>)}
      </Card>

      <Card title="Backup e recuperação">
        <p className="mb-3 text-sm text-mute">Baixe uma cópia de tudo de tempos em tempos. Restaurar acrescenta o que estiver faltando e não apaga nem sobrescreve registros existentes.</p>
        <div className="flex flex-wrap gap-2">
          <Btn onClick={exportBackup}>Baixar backup (JSON)</Btn>
          <label className="inline-flex min-h-10 cursor-pointer items-center rounded-lg border border-line px-3.5 text-sm font-medium hover:bg-soft">Restaurar backup<input type="file" accept="application/json,.json" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) restore(f); e.target.value = ''; }} /></label>
        </div>
      </Card>

      <Card title="Conta">
        <Form submit="Trocar senha" initial={{ password: '' }} onSubmit={(v: any) => run(() => auth.updatePassword(v.password), 'Senha alterada')}>
          {({ bind }: any) => <Field label="Nova senha"><Input {...bind('password')} type="password" minLength={8} required autoComplete="new-password" /></Field>}
        </Form>
        <Btn className="mt-3" onClick={async () => { if (endpoint && here) { try { await disablePush(endpoint); } catch { /* segue */ } } await auth.signOut(); }}>Sair da conta</Btn>
      </Card>
    </Page>
  );
}
