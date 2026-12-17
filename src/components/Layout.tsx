import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import clsx from 'clsx';
import { House, Users, CalendarDays, Clapperboard, ListChecks, Wallet, BarChart3, Settings, Bell, MoreHorizontal, AlarmClock, LogOut, Sun, Moon } from 'lucide-react';
import { Logo } from './Logo';
import { Modal } from './ui';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/lib/supabase';
import { initNativePushRouting } from '@/lib/push';
import { syncLocalReminders } from '@/lib/localReminders';
import { useTheme } from '@/lib/theme';
import { LangSwitch } from './LangSwitch';

// Menu simples: 4 telas principais + "Mais"
export const NAV = [
  { to: '/', label: 'Início', icon: House, end: true },
  { to: '/clientes', label: 'Clientes', icon: Users },
  { to: '/agenda', label: 'Agenda', icon: CalendarDays },
  { to: '/lembretes', label: 'Lembretes', icon: AlarmClock },
];
const EXTRA = [
  { to: '/financeiro', label: 'Financeiro', icon: Wallet },
  { to: '/rotina', label: 'Rotina', icon: ListChecks },
  { to: '/producao', label: 'Produção', icon: Clapperboard },
  { to: '/relatorios', label: 'Relatórios', icon: BarChart3 },
  { to: '/configuracoes', label: 'Ajustes', icon: Settings },
];
const MOBILE_MAIN = NAV.map((n) => n.to);

function useUnread() {
  const [n, setN] = useState(0);
  const loc = useLocation();
  useEffect(() => {
    supabase.from('notifications').select('id', { count: 'exact', head: true }).is('read_at', null).not('sent_at', 'is', null)
      .then(({ count }) => setN(count ?? 0));
  }, [loc.pathname]);
  return n;
}

export default function Layout() {
  const { profile, signOut, session } = useAuth();
  const [more, setMore] = useState(false);
  const loc = useLocation();
  const nav = useNavigate();
  const unread = useUnread();
  const [theme, setTheme] = useTheme();
  const themeBtn = (
    <button onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} aria-label="Trocar tema"
      className="grid h-10 w-10 place-items-center rounded-full text-mist/70 hover:bg-white/10 hover:text-white">
      {theme === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
    </button>
  );

  // Mensagens do Service Worker (toque na notificação com app aberto)
  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (e.data?.type === 'oryon:navigate') { const u = new URL(e.data.url, location.origin); nav(u.pathname + u.search); }
    };
    navigator.serviceWorker?.addEventListener('message', onMsg);
    initNativePushRouting((url) => nav(url));
    // Lembretes como notificações locais do iPhone: refaz ao abrir e quando algo muda
    let t: ReturnType<typeof setTimeout>;
    const resync = () => { clearTimeout(t); t = setTimeout(() => { syncLocalReminders().catch(() => {}); }, 800); };
    resync();
    window.addEventListener('oryon:data-changed', resync);
    document.addEventListener('visibilitychange', resync);
    return () => { navigator.serviceWorker?.removeEventListener('message', onMsg); window.removeEventListener('oryon:data-changed', resync); document.removeEventListener('visibilitychange', resync); };
  }, [nav]);
  useEffect(() => { setMore(false); window.scrollTo(0, 0); }, [loc.pathname]);
  // Modo compacto: reduz a escala da interface (Tailwind usa rem)
  useEffect(() => { document.documentElement.style.fontSize = profile?.compact_mode ? '14px' : ''; }, [profile?.compact_mode]);

  const bell = (
    <NavLink to="/notificacoes" className="relative grid h-10 w-10 place-items-center rounded-xl text-mist/70 hover:bg-white/10 hover:text-white" aria-label="Notificações">
      <Bell className="h-5 w-5" />
      {unread > 0 && <span className="absolute right-1.5 top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-lime px-1 text-[10px] font-bold text-graphite">{unread > 9 ? '9+' : unread}</span>}
    </NavLink>
  );

  return (
    <div className="min-h-dvh lg:pl-[256px]">
      {/* Menu lateral (computador) */}
      <aside className="glass fixed inset-y-3 left-3 z-30 hidden w-[232px] flex-col rounded-[28px] ring-1 ring-white/[0.07] lg:flex">
        <div className="flex items-center justify-between px-5 py-6"><Logo /><div className="flex items-center"><LangSwitch />{themeBtn}{bell}</div></div>
        <nav className="flex-1 space-y-0.5 overflow-y-auto px-3">
          {NAV.map((i) => (
            <NavLink key={i.to} to={i.to} end={i.end}
              className={({ isActive }) => clsx('group flex items-center gap-3 rounded-full px-3.5 py-2.5 text-[14px] font-semibold transition duration-200',
                isActive ? 'nav-active bg-lime text-graphite shadow-glow' : 'text-mist/65 hover:bg-white/[0.06] hover:text-white')}>
              <i.icon className="h-[18px] w-[18px]" strokeWidth={2.2} />{i.label}
            </NavLink>
          ))}
          <div className="px-3 pb-1 pt-5 text-[11px] font-semibold uppercase tracking-wider text-mist/35">Mais</div>
          {EXTRA.map((i) => (
            <NavLink key={i.to} to={i.to}
              className={({ isActive }) => clsx('flex items-center gap-3 rounded-full px-3.5 py-2 text-sm transition',
                isActive ? 'bg-white/10 text-white' : 'text-mist/60 hover:bg-white/5 hover:text-white')}>
              <i.icon className="h-4 w-4" />{i.label}
            </NavLink>
          ))}
        </nav>
        <div className="m-3 flex items-center gap-3 rounded-[22px] bg-black/25 p-3 ring-1 ring-white/[0.06]">
          <div className="grid h-9 w-9 place-items-center rounded-full bg-lime font-display text-sm font-bold text-graphite">
            {(profile?.full_name || session?.user.email || 'O').charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-medium text-white">{profile?.full_name || 'Minha conta'}</div>
            <div className="truncate text-xs text-mist/45">{session?.user.email}</div>
          </div>
          <button onClick={signOut} className="text-mist/50 hover:text-white" aria-label="Sair"><LogOut className="h-4 w-4" /></button>
        </div>
      </aside>

      {/* Barra superior (celular) */}
      <header className="pt-safe sticky top-0 z-30 border-b border-white/[0.05] bg-canvas/75 backdrop-blur-2xl lg:hidden">
        <div className="flex h-14 items-center justify-between px-4"><Logo sub={false} /><div className="flex items-center"><LangSwitch />{themeBtn}{bell}</div></div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pb-32 pt-5 sm:px-6 lg:px-10 lg:pb-12 lg:pt-10">
        <Outlet />
      </main>

      {/* Barra inferior (celular) */}
      <nav className="fixed inset-x-3 bottom-[max(10px,env(safe-area-inset-bottom))] z-30 lg:hidden">
        <div className="grid grid-cols-5 rounded-full bg-panel/90 p-1.5 shadow-lift ring-1 ring-white/10 backdrop-blur-2xl">
          {NAV.filter((n) => MOBILE_MAIN.includes(n.to)).map((i) => (
            <NavLink key={i.to} to={i.to} end={i.end}
              className={({ isActive }) => clsx('flex flex-col items-center gap-0.5 rounded-full py-2 text-[10px] font-semibold transition duration-200',
                isActive ? 'nav-active bg-lime text-graphite shadow-glow' : 'text-mist/55')}>
              <i.icon className="h-[20px] w-[20px]" strokeWidth={2.2} />{i.label}
            </NavLink>
          ))}
          <button onClick={() => setMore(true)} className={clsx('flex flex-col items-center gap-0.5 rounded-full py-2 text-[10px] font-semibold',
            EXTRA.some((e) => loc.pathname.startsWith(e.to)) ? 'text-lime' : 'text-mist/55')}>
            <MoreHorizontal className="h-[20px] w-[20px]" strokeWidth={2.2} />Mais
          </button>
        </div>
      </nav>

      <Modal open={more} onClose={() => setMore(false)} title="Menu">
        <div className="grid grid-cols-3 gap-2 pb-2">
          {EXTRA.map((i) => (
            <NavLink key={i.to} to={i.to}
              className={({ isActive }) => clsx('flex flex-col items-center gap-2 rounded-3xl p-3.5 text-center text-xs font-semibold ring-1 transition',
                isActive ? 'bg-lime text-graphite ring-lime shadow-glow' : 'bg-white/[0.04] text-mist/80 ring-white/[0.06]')}>
              <i.icon className="h-5 w-5" />{i.label}
            </NavLink>
          ))}
          <button onClick={signOut} className="flex flex-col items-center gap-2 rounded-3xl bg-white/[0.04] p-3.5 text-xs font-semibold text-red-300 ring-1 ring-white/[0.06]">
            <LogOut className="h-5 w-5" />Sair
          </button>
        </div>
      </Modal>
    </div>
  );
}
