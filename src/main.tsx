import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { LuLayoutDashboard, LuUsers, LuCalendar, LuClapperboard, LuListChecks, LuWallet, LuChartColumn, LuBell, LuSettings, LuEllipsis } from 'react-icons/lu';
import { auth, configured, errorText, getUser, onAuthChange } from './lib/api';
import { StoreProvider, useStore } from './lib/store';
import { currentEndpoint, enablePush, listenNativeTaps } from './lib/push';
import { Btn, Card, Field, Form, Input, Modal, go } from './ui';
import { ModalHost } from './forms';
import Dashboard from './pages/Dashboard';
import Clients, { ClientPage } from './pages/Clients';
import Agenda from './pages/Agenda';
import Production from './pages/Production';
import Routine from './pages/Routine';
import Finance from './pages/Finance';
import Reports from './pages/Reports';
import Reminders, { Occurrence } from './pages/Reminders';
import Settings from './pages/Settings';

const NAV: [string, string, any][] = [
  ['', 'Dashboard', LuLayoutDashboard], ['clientes', 'Clientes', LuUsers], ['agenda', 'Agenda', LuCalendar], ['producao', 'Produção', LuClapperboard],
  ['rotina', 'Rotina da Semana', LuListChecks], ['financeiro', 'Financeiro', LuWallet], ['relatorios', 'Relatórios', LuChartColumn], ['lembretes', 'Lembretes', LuBell], ['config', 'Configurações', LuSettings],
];
const route = () => location.hash.replace(/^#\/?/, '').split('/');

function Screen({ path }: { path: string[] }) {
  const [a, b, c] = path;
  const { run } = useStore();
  useEffect(() => { // ações vindas dos botões da notificação (Android/computador)
    if (a === 'lembrete' && b && (c === 'concluir' || c === 'adiar')) {
      history.replaceState(null, '', `#/lembrete/${b}`);
      import('./lib/api').then(({ db }) => run(() => db.rpc('occurrence_action', { p_id: b, p_action: c }), c === 'concluir' ? 'Concluída' : 'Adiada por 1 hora'));
    }
  }, [a, b, c]);
  switch (a) {
    case 'clientes': return b ? <ClientPage key={b} id={b} /> : <Clients />;
    case 'agenda': return <Agenda />;
    case 'gravacao': return <Agenda key={b} focus={b} />;
    case 'producao': return <Production />;
    case 'rotina': return <Routine />;
    case 'financeiro': return <Finance focus={b} />;
    case 'relatorios': return <Reports />;
    case 'lembretes': return <Reminders />;
    case 'lembrete': return <Occurrence id={b} />;
    case 'config': return <Settings />;
    default: return <Dashboard />;
  }
}

function Shell() {
  const { ready, loadError, refresh, data } = useStore();
  const [path, setPath] = useState(route);
  const [more, setMore] = useState(false);
  useEffect(() => {
    const h = () => { setPath(route()); setMore(false); scrollTo(0, 0); };
    addEventListener('hashchange', h);
    listenNativeTaps();
    const onMsg = (e: MessageEvent) => { if (e.data?.type === 'navigate') { location.hash = String(e.data.url).replace(/^\/#/, ''); refresh(); } };
    navigator.serviceWorker?.addEventListener('message', onMsg);
    currentEndpoint().then((ep) => { if (ep && 'Notification' in window && Notification.permission === 'granted') enablePush().catch(() => {}); });
    return () => { removeEventListener('hashchange', h); navigator.serviceWorker?.removeEventListener('message', onMsg); };
  }, []);
  const section = ({ gravacao: 'agenda', lembrete: 'lembretes' } as any)[path[0]] ?? path[0];
  const unread = data.notifications.filter((n) => !n.read_at).length;
  const link = ([k, l, I]: any, onClick?: any) => (
    <button key={k} type="button" onClick={() => { onClick?.(); go('/' + k); }} aria-current={section === k ? 'page' : undefined}
      className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm ${section === k ? 'bg-ink font-medium text-white' : 'text-mute hover:bg-soft hover:text-ink'}`}>
      <I size={18} />{l}{k === 'lembretes' && unread > 0 && <span className="ml-auto rounded-full bg-bad px-1.5 text-[11px] text-white">{unread}</span>}
    </button>
  );
  return (
    <div className="min-h-dvh md:pl-60">
      <aside className="fixed inset-y-0 left-0 hidden w-60 flex-col gap-1 border-r border-line bg-white p-3 md:flex">
        <div className="px-3 py-3 text-lg font-semibold tracking-tight">Pauta</div>
        <nav aria-label="Principal" className="space-y-1">{NAV.map((n) => link(n))}</nav>
      </aside>
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-white/95 px-4 pt-[env(safe-area-inset-top)] md:hidden">
        <span className="py-3 font-semibold tracking-tight">Pauta</span>
        <button type="button" aria-label="Lembretes" onClick={() => go('/lembretes')} className="relative p-2"><LuBell size={20} />{unread > 0 && <i className="absolute right-1.5 top-1.5 size-2 rounded-full bg-bad" />}</button>
      </header>
      <main className="px-4 py-5 pb-[calc(6rem+env(safe-area-inset-bottom))] md:px-8 md:py-8">
        {loadError && <div className="mx-auto mb-4 max-w-6xl rounded-xl border border-bad/30 bg-bad/5 p-3 text-sm text-bad">{loadError} <button type="button" className="underline" onClick={refresh}>Tentar de novo</button></div>}
        {ready ? <Screen path={path} /> : !loadError && <p className="text-center text-sm text-mute">Carregando…</p>}
      </main>
      <nav aria-label="Navegação" className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] md:hidden">
        {[['', 'Início', LuLayoutDashboard], ['rotina', 'Rotina', LuListChecks], ['agenda', 'Agenda', LuCalendar], ['financeiro', 'Financeiro', LuWallet]].map(([k, l, I]: any) =>
          <button key={k} type="button" onClick={() => go('/' + k)} className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] ${section === k ? 'font-semibold' : 'text-mute'}`}><I size={20} />{l}</button>)}
        <button type="button" onClick={() => setMore(true)} className="flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] text-mute"><LuEllipsis size={20} />Mais</button>
      </nav>
      {more && <Modal title="Menu" onClose={() => setMore(false)}><div className="space-y-1">{NAV.map((n) => link(n, () => setMore(false)))}</div></Modal>}
      <ModalHost />
    </div>
  );
}

const Center = ({ children }: any) => <div className="grid min-h-dvh place-items-center p-4"><div className="w-full max-w-sm">{children}</div></div>;

function Login() {
  const [mode, setMode] = useState<'in' | 'up' | 'forgot'>('in');
  const [msg, setMsg] = useState<{ t: string; bad?: boolean } | null>(null);
  const submit = async (v: any) => {
    setMsg(null);
    try {
      if (mode === 'in') await auth.signIn(v.email, v.password);
      else if (mode === 'up') { if (!(await auth.signUp(v.email, v.password))) setMsg({ t: 'Conta criada. Abra o e-mail de confirmação que enviamos.' }); }
      else { await auth.recover(v.email); setMsg({ t: 'Se o e-mail existir, você receberá um link para criar nova senha.' }); }
    } catch (e) { setMsg({ t: errorText(e), bad: true }); }
  };
  return (
    <Center>
      <h1 className="text-center text-3xl font-semibold tracking-tight">Pauta</h1>
      <p className="mb-6 mt-1 text-center text-sm text-mute">Clientes, gravações, produção e pagamentos</p>
      <Card>
        <Form key={mode} initial={{ email: '', password: '' }} onSubmit={submit} submit={{ in: 'Entrar', up: 'Criar conta', forgot: 'Enviar link' }[mode]}>
          {({ bind }: any) => <>
            <Field label="E-mail"><Input {...bind('email')} type="email" required autoComplete="email" autoCapitalize="none" /></Field>
            {mode !== 'forgot' && <Field label="Senha"><Input {...bind('password')} type="password" required minLength={mode === 'up' ? 8 : undefined} autoComplete={mode === 'up' ? 'new-password' : 'current-password'} /></Field>}
          </>}
        </Form>
        {msg && <p role="alert" className={`mt-3 text-sm ${msg.bad ? 'text-bad' : 'text-good'}`}>{msg.t}</p>}
        <div className="mt-3 flex justify-between">
          <Btn small kind="plain" onClick={() => { setMode(mode === 'in' ? 'up' : 'in'); setMsg(null); }}>{mode === 'in' ? 'Criar conta' : 'Voltar para entrar'}</Btn>
          {mode === 'in' && <Btn small kind="plain" onClick={() => { setMode('forgot'); setMsg(null); }}>Esqueci a senha</Btn>}
        </div>
      </Card>
    </Center>
  );
}

function NewPassword({ done }: any) {
  const [err, setErr] = useState('');
  return <Center><Card title="Criar nova senha">
    <Form initial={{ password: '' }} onSubmit={async (v: any) => { try { await auth.updatePassword(v.password); done(); } catch (e) { setErr(errorText(e)); } }}>
      {({ bind }: any) => <Field label="Nova senha"><Input {...bind('password')} type="password" minLength={8} required autoComplete="new-password" /></Field>}
    </Form>{err && <p className="mt-2 text-sm text-bad">{err}</p>}
  </Card></Center>;
}

function App() {
  const [user, setUser] = useState(getUser());
  const [recovery, setRecovery] = useState(false);
  useEffect(() => {
    const off = onAuthChange(() => setUser(getUser()));
    auth.consumeUrl().then((r) => setRecovery(r === 'recovery')).catch(() => history.replaceState(null, '', '#/'));
    return () => { off(); };
  }, []);
  if (!configured) return <Center><Card title="Falta configurar"><p className="text-sm">Abra o arquivo <code>config.js</code> e preencha a URL e a chave pública do seu projeto Supabase. O passo a passo está no guia de instalação.</p></Card></Center>;
  if (recovery) return <NewPassword done={() => setRecovery(false)} />;
  if (!user) return <Login />;
  return <StoreProvider key={user.id}><Shell /></StoreProvider>;
}

createRoot(document.getElementById('root')!).render(<App />);
if ('serviceWorker' in navigator && !(window as any).Capacitor?.isNativePlatform?.()) navigator.serviceWorker.register('./sw.js').catch(() => {});
