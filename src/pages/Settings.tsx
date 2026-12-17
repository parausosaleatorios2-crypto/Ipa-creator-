import { LANGS, getLang } from '@/lib/i18n';
import { CURRENCIES, getCurrency, setCurrency, loadRates, rateInfo, type Currency } from '@/lib/currency';
import { chooseLang } from '@/components/LangSwitch';
import { useEffect, useRef, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { Download, Upload, Package, ShieldCheck, Sun, Moon, LogOut } from 'lucide-react';
import { supabase, must } from '@/lib/supabase';
import { useAuth } from '@/hooks/useAuth';
import { notifyDataChanged } from '@/hooks/useAsync';
import { hhmm, fmtDate } from '@/lib/format';
import type { Profile } from '@/lib/types';
import { Button, Card, Field, Input, PageHeader, Select, useToast, useConfirm } from '@/components/ui';
import { PushCard } from '@/components/PushCard';
import { useTheme } from '@/lib/theme';

const BACKUP_TABLES = ['packages', 'clients', 'contracts', 'invoices', 'installments', 'payments', 'captures', 'recordings', 'deliveries', 'contents', 'tasks', 'reminders'] as const;

async function chooseCurrency(c: Currency) {
  const { data } = await supabase.auth.getSession();
  if (data.session) await supabase.from('profiles').update({ currency: c }).eq('id', data.session.user.id);
  if (c !== 'BRL') { setCurrency(c, false); await loadRates(true); }
  setCurrency(c);
}

export default function Settings() {
  const ri = rateInfo();
  const currencyHint = getCurrency() === 'BRL'
    ? 'Os valores são registrados em reais.'
    : ri ? `Valores registrados em reais, exibidos convertidos pela cotação do Banco Central Europeu de ${fmtDate(ri.date)} (1 R$ = ${ri.rate.toFixed(4)} ${ri.currency}). Os lançamentos não são alterados.`
      : 'Cotação indisponível no momento — os valores continuam em reais até a próxima conexão.';
  const { profile, refreshProfile, session, signOut } = useAuth();
  const [theme, setTheme] = useTheme();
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
      await refreshProfile(); toast('Salvo ✓');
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
      <PageHeader title="Ajustes" />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Aparência">
          <div className="grid grid-cols-2 gap-2">
            {([['light', 'Claro', Sun], ['dark', 'Escuro', Moon]] as const).map(([v, l, Icon]) => (
              <button key={v} onClick={() => setTheme(v)}
                className={`flex flex-col items-center gap-2 rounded-3xl py-5 font-semibold ring-1 transition ${theme === v ? 'bg-lime text-graphite shadow-glow ring-lime' : 'bg-white/[0.04] text-mist/75 ring-white/10'}`}>
                <Icon className="h-6 w-6" />{l}
              </button>
            ))}
          </div>
        </Card>

        <Card title="Idioma e moeda">
          <div className="space-y-4">
            <div>
              <div className="mb-2 text-[13px] font-medium text-mist/70">Idioma</div>
              <div className="grid grid-cols-3 gap-2" data-no-translate>
                {LANGS.map((l) => (
                  <button key={l.value} onClick={() => l.value !== getLang() && chooseLang(l.value)}
                    className={`rounded-2xl px-2 py-3 text-sm font-semibold ring-1 transition ${getLang() === l.value ? 'bg-lime text-graphite ring-lime' : 'bg-white/[0.04] text-mist/75 ring-white/10'}`}>
                    {l.label.replace(' (Brasil)', '')}
                  </button>
                ))}
              </div>
            </div>
            <Field label="Moeda de exibição" hint={currencyHint}>
              <Select value={getCurrency()} onChange={(e) => chooseCurrency(e.target.value as Currency)}>
                {CURRENCIES.map((c) => <option key={c.value} value={c.value}>{c.label} ({c.symbol}){c.value === 'BRL' ? ' — padrão' : ''}</option>)}
              </Select>
            </Field>
          </div>
        </Card>

        <Card title="Notificações">
          <div className="space-y-4">
            <PushCard />
            <Field label="Horário padrão dos lembretes" hint="Usado ao criar um lembrete novo.">
              <Input type="time" value={hhmm(p.default_reminder_time)} onChange={(e) => set('default_reminder_time', e.target.value)} onBlur={saveProfile} />
            </Field>
          </div>
        </Card>

        <Card title="Minha conta">
          <div className="space-y-4">
            <Field label="Seu nome"><Input value={p.full_name ?? ''} onChange={(e) => set('full_name', e.target.value)} onBlur={saveProfile} /></Field>
            <Field label="E-mail"><Input value={session?.user.email ?? ''} disabled /></Field>
            <div className="grid grid-cols-2 gap-2">
              <Input ref={pwdRef} type="password" placeholder="Nova senha" autoComplete="new-password" value={pwd.a} onChange={(e) => setPwd((s) => ({ ...s, a: e.target.value }))} />
              <Input type="password" placeholder="Repita a senha" autoComplete="new-password" value={pwd.b} onChange={(e) => setPwd((s) => ({ ...s, b: e.target.value }))} />
            </div>
            {pwd.a && <Button variant="secondary" onClick={changePassword}>Salvar nova senha</Button>}
          </div>
        </Card>

        <Card title="Outros">
          <div className="grid gap-2">
            <Link to="/pacotes"><Button variant="secondary" className="w-full"><Package className="h-4 w-4" /> Pacotes e preços</Button></Link>
            <Button variant="secondary" onClick={exportBackup}><Download className="h-4 w-4" /> Fazer backup</Button>
            <Button variant="secondary" onClick={() => fileRef.current?.click()} loading={busy}><Upload className="h-4 w-4" /> Restaurar backup</Button>
            <input ref={fileRef} type="file" accept="application/json" hidden onChange={(e) => e.target.files?.[0] && importBackup(e.target.files[0])} />
            <Button variant="danger" onClick={signOut}><LogOut className="h-4 w-4" /> Sair da conta</Button>
          </div>
          <div className="mt-4 flex items-center gap-2 text-xs text-mist/45"><ShieldCheck className="h-4 w-4 text-lime" /> Seus dados ficam salvos na nuvem e protegidos.</div>
        </Card>
      </div>
      {dialog}
    </div>
  );
}
