import { useEffect, useRef, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { Download, Upload, Package, ShieldCheck } from 'lucide-react';
import { supabase, must } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { notifyDataChanged } from '@/hooks/useAsync';
import { WEEKDAYS_LONG, hhmm } from '@/lib/format';
import type { Profile } from '@/lib/types';
import { Button, Card, Field, Input, PageHeader, Select, Toggle, useToast, useConfirm } from '@/components/ui';
import { PushCard } from '@/components/PushCard';
import { Logo } from '@/components/Logo';

const BACKUP_TABLES = ['packages', 'clients', 'contracts', 'invoices', 'installments', 'payments', 'captures', 'recordings', 'deliveries', 'contents', 'tasks', 'reminders'] as const;

export default function Settings() {
  const { profile, refreshProfile, session } = useAuth();
  const [p, setP] = useState<Profile | null>(profile);
  const [busy, setBusy] = useState(false);
  const [pwd, setPwd] = useState({ a: '', b: '' });
  const [params] = useSearchParams();
  const pwdRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const toast = useToast();
  const { confirm, dialog } = useConfirm();

  useEffect(() => setP(profile), [profile]);
  useEffect(() => { if (params.get('senha')) setTimeout(() => pwdRef.current?.focus(), 300); }, [params]);
  if (!p) return null;
  const set = <K extends keyof Profile>(k: K, v: Profile[K]) => setP((s) => s && { ...s, [k]: v });

  async function saveProfile() {
    setBusy(true);
    try {
      const { id, ...rest } = p!;
      must(await supabase.from('profiles').update(rest).eq('id', id));
      await refreshProfile(); toast('Configurações salvas');
    } catch (e) { toast((e as Error).message, 'error'); } finally { setBusy(false); }
  }
  async function changePassword() {
    if (pwd.a.length < 6) return toast('A senha precisa ter pelo menos 6 caracteres', 'error');
    if (pwd.a !== pwd.b) return toast('As senhas não conferem', 'error');
    const { error } = await supabase.auth.updateUser({ password: pwd.a });
    if (error) return toast(error.message, 'error');
    setPwd({ a: '', b: '' }); toast('Senha alterada ✓');
  }
  async function exportBackup() {
    const out: Record<string, unknown> = { app: 'ORYON Studio', version: 1, exported_at: new Date().toISOString() };
    for (const t of BACKUP_TABLES) out[t] = must(await supabase.from(t).select('*'));
    out.profile = p; out.price_history = must(await supabase.from('price_history').select('*'));
    const name = `oryon-backup-${new Date().toISOString().slice(0, 10)}.json`;
    const file = new File([JSON.stringify(out, null, 2)], name, { type: 'application/json' });
    // No iPhone (app instalado) o download direto não funciona: usa o menu Compartilhar (Salvar em Arquivos)
    const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean };
    if (nav.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file], title: 'Backup ORYON Studio' }); toast('Backup pronto'); return; }
      catch (e) { if ((e as Error).name === 'AbortError') return; }
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; a.click();
    toast('Backup exportado');
  }
  async function importBackup(file: File) {
    try {
      const json = JSON.parse(await file.text());
      if (json.app !== 'ORYON Studio') throw new Error('Arquivo não é um backup da ORYON Studio');
      if (!(await confirm('Restaurar este backup? Registros com o mesmo identificador serão atualizados e os ausentes recriados. Nada será apagado.', false))) return;
      setBusy(true);
      for (const t of BACKUP_TABLES) {
        const rows = (json[t] ?? []) as Record<string, unknown>[];
        if (!rows.length) continue;
        const clean = rows.map(({ user_id: _u, total: _t, ...r }) => (t === 'captures' ? { ...r, invoice_id: null } : r));
        for (let i = 0; i < clean.length; i += 200) must(await supabase.from(t).upsert(clean.slice(i, i + 200), { onConflict: 'id' }));
        if (t === 'captures') {
          // a restauração recria a cobrança da captação; mantém a original do backup
          for (const r of rows) {
            if (!r.invoice_id) continue;
            const { data: cur } = await supabase.from('captures').select('invoice_id').eq('id', r.id as string).single();
            if (cur?.invoice_id && cur.invoice_id !== r.invoice_id) await supabase.from('invoices').delete().eq('id', cur.invoice_id);
            await supabase.from('captures').update({ invoice_id: r.invoice_id }).eq('id', r.id as string);
          }
        }
      }
      notifyDataChanged(); toast('Backup restaurado ✓');
    } catch (e) { toast((e as Error).message, 'error'); } finally { setBusy(false); if (fileRef.current) fileRef.current.value = ''; }
  }

  return (
    <div className="space-y-4">
      <PageHeader title="Configurações" actions={<Button loading={busy} onClick={saveProfile}>Salvar alterações</Button>} />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Dados da conta">
          <div className="space-y-4">
            <Field label="Seu nome"><Input value={p.full_name ?? ''} onChange={(e) => set('full_name', e.target.value)} /></Field>
            <Field label="E-mail"><Input value={session?.user.email ?? ''} disabled /></Field>
          </div>
        </Card>
        <Card title="Alterar senha">
          <div className="space-y-4">
            <Field label="Nova senha"><Input ref={pwdRef} type="password" autoComplete="new-password" value={pwd.a} onChange={(e) => setPwd((s) => ({ ...s, a: e.target.value }))} /></Field>
            <Field label="Confirmar nova senha"><Input type="password" autoComplete="new-password" value={pwd.b} onChange={(e) => setPwd((s) => ({ ...s, b: e.target.value }))} /></Field>
            <Button variant="secondary" onClick={changePassword}>Alterar senha</Button>
          </div>
        </Card>

        <div className="lg:col-span-2"><PushCard /></div>
        <Card title="Preferências de notificações">
          <div className="space-y-4">
            <Toggle checked={p.notify_recordings} onChange={(v) => set('notify_recordings', v)} label="Avisar sobre gravações agendadas" />
            <Field label="Antecedência padrão das gravações">
              <Select value={p.recording_notify_minutes} onChange={(e) => set('recording_notify_minutes', +e.target.value)}>
                {[[0, 'No horário'], [15, '15 minutos'], [30, '30 minutos'], [60, '1 hora'], [120, '2 horas'], [1440, '1 dia']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </Select>
            </Field>
            <Toggle checked={p.notify_payments} onChange={(v) => set('notify_payments', v)} label="Avisar sobre vencimentos de pagamentos" />
            <div className="grid grid-cols-2 gap-3">
              <Field label="Dias antes do vencimento"><Input type="number" min={0} max={30} value={p.payment_notify_days} onChange={(e) => set('payment_notify_days', +e.target.value)} /></Field>
              <Field label="Horário do aviso"><Input type="time" value={hhmm(p.payment_notify_time)} onChange={(e) => set('payment_notify_time', e.target.value)} /></Field>
            </div>
          </div>
        </Card>
        <Card title="Horários padrão">
          <div className="space-y-4">
            <Field label="Horário padrão dos novos lembretes"><Input type="time" value={hhmm(p.default_reminder_time)} onChange={(e) => set('default_reminder_time', e.target.value)} /></Field>
            <Field label="Fuso horário"><Select value={p.timezone} onChange={(e) => set('timezone', e.target.value)}>
              {['America/Sao_Paulo', 'America/Manaus', 'America/Cuiaba', 'America/Belem', 'America/Fortaleza', 'America/Recife', 'America/Bahia', 'America/Rio_Branco', 'America/Noronha'].map((z) => <option key={z}>{z}</option>)}
            </Select></Field>
          </div>
        </Card>

        <Card title="Dados da ORYON">
          <div className="mb-4"><Logo /></div>
          <div className="space-y-4">
            <Field label="Nome do negócio"><Input value={p.business_name} onChange={(e) => set('business_name', e.target.value)} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Instagram" optional><Input value={p.business_instagram ?? ''} onChange={(e) => set('business_instagram', e.target.value)} /></Field>
              <Field label="Telefone" optional><Input value={p.business_phone ?? ''} onChange={(e) => set('business_phone', e.target.value)} /></Field>
            </div>
            <Field label="Chave Pix" optional hint="Usada como referência nas cobranças"><Input value={p.pix_key ?? ''} onChange={(e) => set('pix_key', e.target.value)} /></Field>
          </div>
        </Card>
        <Card title="Configurações financeiras">
          <div className="space-y-4">
            <Field label="Dia padrão de vencimento (mensal)"><Input type="number" min={1} max={28} value={p.default_due_day} onChange={(e) => set('default_due_day', Math.min(28, Math.max(1, +e.target.value)))} /></Field>
            <Field label="Dia padrão de vencimento (semanal)"><Select value={p.default_due_weekday} onChange={(e) => set('default_due_weekday', +e.target.value)}>{WEEKDAYS_LONG.map((w, i) => <option key={i} value={i}>{w}</option>)}</Select></Field>
            <Link to="/pacotes"><Button variant="secondary"><Package className="h-4 w-4" /> Pacotes e valores originais</Button></Link>
          </div>
        </Card>

        <Card title="Preferências de interface">
          <div className="space-y-3 text-sm text-mist/70">
            <Toggle checked={p.compact_mode} onChange={(v) => set('compact_mode', v)} label="Modo compacto nas listas" />
            <p>Reduz o tamanho dos elementos para ver mais informação na tela. Tema Graphite & Lime. Para instalar no iPhone: Safari › Compartilhar › Adicionar à Tela de Início.</p>
          </div>
        </Card>
        <Card title="Backup e recuperação">
          <p className="text-sm text-mist/60">Seus dados ficam salvos na nuvem (Supabase) e sincronizados entre dispositivos. Exporte uma cópia de segurança sempre que quiser.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button variant="secondary" onClick={exportBackup}><Download className="h-4 w-4" /> Exportar backup (.json)</Button>
            <Button variant="secondary" onClick={() => fileRef.current?.click()} loading={busy}><Upload className="h-4 w-4" /> Restaurar backup</Button>
            <input ref={fileRef} type="file" accept="application/json" hidden onChange={(e) => e.target.files?.[0] && importBackup(e.target.files[0])} />
          </div>
          <div className="mt-4 flex items-center gap-2 text-xs text-mist/45"><ShieldCheck className="h-4 w-4 text-lime" /> Acesso protegido por login e Row Level Security.</div>
        </Card>
      </div>
      {dialog}
    </div>
  );
}
