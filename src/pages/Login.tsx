import { useState, type FormEvent } from 'react';
import { supabase, translateError } from '@/lib/supabase';
import { Button, Field, Input, useToast } from '@/components/ui';
import { Logo, Mark } from '@/components/Logo';

type Mode = 'entrar' | 'criar' | 'recuperar';

export default function Login() {
  const [mode, setMode] = useState<Mode>('entrar');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const toast = useToast();

  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setMsg(null);
    try {
      if (mode === 'entrar') {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      } else if (mode === 'criar') {
        const { data, error } = await supabase.auth.signUp({ email, password, options: { data: { full_name: name } } });
        if (error) throw error;
        // A conta é confirmada automaticamente no servidor: entra direto
        if (!data.session) {
          const { error: e2 } = await supabase.auth.signInWithPassword({ email, password });
          if (e2) setMsg('Conta criada! Agora é só entrar com seu e-mail e senha.');
        }
      } else {
        const web = location.protocol.startsWith('http') && !/localhost|127\.0\.0\.1/.test(location.hostname);
        const { error } = await supabase.auth.resetPasswordForEmail(email, web ? { redirectTo: `${location.origin}/configuracoes?senha=1` } : undefined);
        if (error) throw error;
        setMsg('Enviamos um link de recuperação para o seu e-mail. Abra-o neste aparelho e defina a nova senha em Configurações.');
      }
    } catch (err) {
      const m = err as { message: string; code?: string };
      toast(translateError(m.message, m.code), 'error');
    } finally { setBusy(false); }
  }

  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <div className="relative hidden overflow-hidden bg-graphite lg:block">
        <div className="grid-bg absolute inset-0" />
        <Mark className="absolute -bottom-24 -right-24 h-[520px] w-[520px] opacity-[0.07]" />
        <div className="relative flex h-full flex-col justify-between p-12">
          <Logo />
          <div>
            <h2 className="max-w-md font-display text-4xl font-semibold leading-tight text-white">
              Sua operação audiovisual, <span className="text-lime">organizada</span> em um só lugar.
            </h2>
            <p className="mt-4 max-w-md text-mist/60">Clientes, contratos, gravações, produção, pagamentos e lembretes — com notificações no seu iPhone.</p>
          </div>
          <div className="text-xs text-mist/35">© {new Date().getFullYear()} ORYON Studio</div>
        </div>
      </div>

      <div className="flex flex-col justify-center px-6 py-10 pt-safe sm:px-12">
        <div className="mx-auto w-full max-w-sm">
          <div className="mb-10 flex justify-center lg:hidden">
            <div className="flex flex-col items-center gap-4">
              <div className="grid h-20 w-20 place-items-center rounded-[26px] bg-graphite ring-1 ring-white/10"><Mark className="h-12 w-12" /></div>
              <div className="text-center"><div className="font-display text-2xl font-bold tracking-[0.25em] text-white">ORYON</div>
                <div className="mt-1 text-[11px] uppercase tracking-[0.35em] text-lime">Studio</div></div>
            </div>
          </div>
          <h1 className="font-display text-2xl font-semibold text-white">
            {mode === 'entrar' ? 'Entrar' : mode === 'criar' ? 'Criar conta' : 'Recuperar senha'}
          </h1>
          <p className="mt-1 text-sm text-mist/55">
            {mode === 'entrar' ? 'Acesse seu painel da ORYON Studio.' : mode === 'criar' ? 'Configure seu acesso em segundos.' : 'Informe seu e-mail cadastrado.'}
          </p>

          <form onSubmit={submit} className="mt-7 space-y-4">
            {mode === 'criar' && <Field label="Seu nome"><Input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" /></Field>}
            <Field label="E-mail"><Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></Field>
            {mode !== 'recuperar' && (
              <Field label="Senha"><Input type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)}
                autoComplete={mode === 'entrar' ? 'current-password' : 'new-password'} /></Field>
            )}
            {msg && <div className="rounded-xl bg-lime/10 p-3 text-sm text-lime ring-1 ring-lime/25">{msg}</div>}
            <Button type="submit" size="lg" className="w-full" loading={busy}>
              {mode === 'entrar' ? 'Entrar' : mode === 'criar' ? 'Criar conta' : 'Enviar link'}
            </Button>
          </form>

          <div className="mt-6 flex justify-between text-sm">
            {mode !== 'entrar' ? <button className="text-mist/60 hover:text-white" onClick={() => setMode('entrar')}>Já tenho conta</button>
              : <button className="text-mist/60 hover:text-white" onClick={() => setMode('criar')}>Criar conta</button>}
            {mode === 'entrar' && <button className="text-mist/60 hover:text-white" onClick={() => setMode('recuperar')}>Esqueci a senha</button>}
          </div>
        </div>
      </div>
    </div>
  );
}
