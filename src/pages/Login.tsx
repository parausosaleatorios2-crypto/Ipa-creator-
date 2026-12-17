import { useState, type FormEvent, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, Eye, EyeOff, Lock, Mail, ShieldCheck, User } from 'lucide-react';
import clsx from 'clsx';
import { supabase, translateError, RESET_URL } from '@/lib/supabase';
import { Button, Input, useToast } from '@/components/ui';
import { Logo, Mark } from '@/components/Logo';
import { LangSwitch } from '@/components/LangSwitch';

type Mode = 'entrar' | 'criar' | 'recuperar';

/** Campo com ícone à esquerda (e ação opcional à direita). */
function IconField({ label, icon, right, children, extra }: { label: string; icon: ReactNode; right?: ReactNode; children: ReactNode; extra?: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 flex items-center justify-between text-[13px] font-medium text-mist/70">{label}{extra}</span>
      <span className="relative block">
        <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-mist/45">{icon}</span>
        {children}
        {right && <span className="absolute right-2 top-1/2 -translate-y-1/2">{right}</span>}
      </span>
    </label>
  );
}

export default function Login() {
  const [mode, setMode] = useState<Mode>('entrar');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const toast = useToast();

  const go = (m: Mode) => { setMode(m); setMsg(null); };

  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setMsg(null);
    try {
      if (mode === 'entrar') {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
      } else if (mode === 'criar') {
        const { data, error } = await supabase.auth.signUp({ email: email.trim(), password, options: { data: { full_name: name.trim() } } });
        if (error) throw error;
        // A conta é confirmada automaticamente no servidor: entra direto
        if (!data.session) {
          const { error: e2 } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
          if (e2) setMsg('Conta criada! Agora é só entrar com seu e-mail e senha.');
        }
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: RESET_URL });
        if (error) throw error;
        setMsg('Enviamos um link para o seu e-mail. Abra, crie a nova senha e depois volte aqui para entrar.');
      }
    } catch (err) {
      const m = err as { message: string; code?: string };
      toast(translateError(m.message, m.code), 'error');
    } finally { setBusy(false); }
  }

  const inputCls = 'h-[52px] pl-11';

  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.05fr_1fr]">
      {/* Lado institucional (computador) */}
      <div className="dark-scope relative hidden overflow-hidden bg-graphite lg:block">
        <div className="grid-bg absolute inset-0 opacity-60" />
        <div className="absolute -left-32 top-1/3 h-[420px] w-[420px] rounded-full bg-lime/10 blur-[120px]" />
        <div className="relative flex h-full flex-col justify-between p-12">
          <Logo />
          <div>
            <div className="mb-5 inline-flex items-center gap-2 rounded-full bg-white/[0.06] px-3 py-1.5 text-xs font-medium text-mist/70 ring-1 ring-white/10">
              <span className="h-1.5 w-1.5 rounded-full bg-lime" /> Gestão para produtores audiovisuais
            </div>
            <h2 className="max-w-lg font-display text-5xl font-semibold leading-[1.04] tracking-tight text-white">
              Sua operação audiovisual, <span className="text-gradient">organizada</span> em um só lugar.
            </h2>
            <ul className="mt-8 space-y-3 text-[15px] text-mist/70">
              {['Clientes, contratos e cobranças automáticas', 'Agenda de gravações e captações avulsas', 'Lembretes de postagem no seu iPhone'].map((t) => (
                <li key={t} className="flex items-center gap-3"><span className="grid h-5 w-5 place-items-center rounded-full bg-lime/15 text-[11px] font-bold text-lime">✓</span>{t}</li>
              ))}
            </ul>
          </div>
          <div className="text-xs text-mist/35">© {new Date().getFullYear()} ORYON Studio</div>
        </div>
      </div>

      {/* Formulário */}
      <div className="relative flex flex-col overflow-hidden px-6 pb-8 pt-safe sm:px-12">
        <LangSwitch className="absolute right-3 top-[max(env(safe-area-inset-top),12px)] z-10" />
        <div className="pointer-events-none absolute -top-40 left-1/2 h-[360px] w-[360px] -translate-x-1/2 rounded-full bg-lime/[0.13] blur-[100px] lg:hidden" />
        <div className="relative mx-auto flex w-full max-w-[400px] flex-1 flex-col justify-center py-8">
          <div className="mb-9 flex items-center gap-3 lg:hidden">
            <Mark className="h-12 w-12 drop-shadow-[0_10px_24px_rgba(0,0,0,0.25)]" />
            <div className="leading-none">
              <div className="font-display text-xl font-bold tracking-[0.18em] text-white">ORYON</div>
              <div className="mt-1 text-[11px] font-semibold uppercase tracking-[0.32em] text-lime">studio</div>
            </div>
          </div>

          {mode === 'recuperar' ? (
            <button onClick={() => go('entrar')} className="press mb-6 inline-flex w-fit items-center gap-1.5 text-sm font-medium text-mist/60 hover:text-white">
              <ArrowLeft className="h-4 w-4" /> Voltar para o login
            </button>
          ) : (
            <div className="mb-7 grid grid-cols-2 rounded-2xl bg-white/[0.05] p-1 ring-1 ring-white/[0.07]">
              {(['entrar', 'criar'] as const).map((m) => (
                <button key={m} type="button" onClick={() => go(m)}
                  className={clsx('rounded-xl py-2.5 text-sm font-semibold transition-all',
                    mode === m ? 'bg-panel text-white shadow-[0_2px_10px_rgba(0,0,0,0.12)] ring-1 ring-white/10' : 'text-mist/55 hover:text-white')}>
                  {m === 'entrar' ? 'Entrar' : 'Criar conta'}
                </button>
              ))}
            </div>
          )}

          <h1 className="font-display text-[30px] font-semibold leading-tight tracking-tight text-white">
            {mode === 'entrar' ? 'Bem-vindo de volta' : mode === 'criar' ? 'Crie sua conta' : 'Recuperar senha'}
          </h1>
          <p className="mt-1.5 text-[15px] text-mist/55">
            {mode === 'entrar' ? 'Entre para acessar seu painel.' : mode === 'criar' ? 'Leva menos de um minuto.' : 'Enviaremos um link para criar uma nova senha.'}
          </p>

          <form onSubmit={submit} className="mt-7 space-y-4">
            {mode === 'criar' && (
              <IconField label="Nome" icon={<User className="h-[18px] w-[18px]" />}>
                <Input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" placeholder="Como quer ser chamado" />
              </IconField>
            )}
            <IconField label="E-mail" icon={<Mail className="h-[18px] w-[18px]" />}>
              <Input className={inputCls} type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" inputMode="email" placeholder="voce@email.com" />
            </IconField>
            {mode !== 'recuperar' && (
              <IconField label="Senha" icon={<Lock className="h-[18px] w-[18px]" />}
                extra={mode === 'entrar' && <button type="button" onClick={() => go('recuperar')} className="text-[13px] font-semibold text-lime">Esqueceu a senha?</button>}
                right={<button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? 'Ocultar senha' : 'Mostrar senha'}
                  className="grid h-10 w-10 place-items-center rounded-xl text-mist/50 hover:text-white">{show ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}</button>}>
                <Input className={clsx(inputCls, 'pr-12')} type={show ? 'text' : 'password'} required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)}
                  autoComplete={mode === 'entrar' ? 'current-password' : 'new-password'} placeholder={mode === 'criar' ? 'Mínimo de 6 caracteres' : '••••••••'} />
              </IconField>
            )}
            {msg && <div className="rounded-2xl bg-lime/10 p-3.5 text-sm text-lime ring-1 ring-lime/25">{msg}</div>}
            <Button type="submit" size="lg" className="mt-2 w-full" loading={busy}>
              {mode === 'entrar' ? 'Entrar' : mode === 'criar' ? 'Criar conta' : 'Enviar link'} {!busy && <ArrowRight className="h-[18px] w-[18px]" />}
            </Button>
          </form>
        </div>

        <div className="relative mx-auto flex w-full max-w-[400px] items-center justify-center gap-2 text-xs text-mist/45">
          <ShieldCheck className="h-4 w-4 text-lime" /> Conexão segura · seus dados ficam protegidos
        </div>
      </div>
    </div>
  );
}
