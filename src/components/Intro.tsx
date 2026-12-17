import { useEffect, useId, useState } from 'react';
import { MarkDefs, ORBIT_BACK, ORBIT_FRONT, ORBIT_TILT, PLAY } from './Logo';
import { applyTheme, getTheme } from '@/lib/theme';

const KEY = 'oryon-intro-shown';
const isNative = () => !!(window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.();

/** A abertura aparece uma vez por inicialização do app (não a cada tela nem ao trocar idioma). */
export function shouldShowIntro() {
  try { return !sessionStorage.getItem(KEY); } catch { return true; }
}

/**
 * Abertura ORYON: o anel orbital surge girando, puxa e revela o círculo e o play,
 * a palavra ORYON e STUDIO aparecem, depois a frase e a descrição.
 * Total ≈ 3,6 s · toque para pular · versão curta se o sistema pedir menos movimento.
 */
export default function Intro() {
  const id = useId().replace(/:/g, '');
  const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const [phase, setPhase] = useState<'play' | 'leave' | 'gone'>('play');

  useEffect(() => {
    try { sessionStorage.setItem(KEY, '1'); } catch { /* ignore */ }
    document.getElementById('boot')?.remove();
    if (isNative()) import('@capacitor/status-bar').then(({ StatusBar, Style }) => StatusBar.setStyle({ style: Style.Dark }).catch(() => {}));
    const t1 = setTimeout(() => setPhase('leave'), reduced ? 1300 : 3300);
    return () => clearTimeout(t1);
  }, [reduced]);

  useEffect(() => {
    if (phase !== 'leave') return;
    const t = setTimeout(() => { setPhase('gone'); applyTheme(getTheme()); }, 520);
    return () => clearTimeout(t);
  }, [phase]);

  if (phase === 'gone') return null;
  const lm = `url(#${id}lm)`;
  const d = (ms: number) => ({ animationDelay: `${reduced ? 0 : ms}ms` });

  return (
    <div role="presentation" onClick={() => setPhase('leave')}
      className={`intro fixed inset-0 z-[200] flex flex-col items-center justify-center overflow-hidden bg-[#0A0C0B] px-8 text-center ${reduced ? 'intro-reduced' : ''} ${phase === 'leave' ? 'intro-leave' : ''}`}>
      <div className="intro-glow pointer-events-none absolute left-1/2 top-[42%] h-[420px] w-[420px] -translate-x-1/2 -translate-y-1/2 rounded-full" style={d(500)} />

      <svg viewBox="0 0 100 100" className="relative h-[132px] w-[132px] overflow-visible" aria-hidden>
        <MarkDefs id={id} />
        {/* Órbita girando — metade de trás */}
        <g className="intro-spin" style={d(120)}>
          <path transform={ORBIT_TILT} d={ORBIT_BACK} pathLength={100} fill="none" stroke={lm} strokeWidth="4.2" strokeLinecap="round"
            mask={`url(#${id}out)`} opacity=".9" className="intro-draw" style={{ ...d(120), animationDuration: '520ms' }} />
        </g>
        {/* Círculo puxado pela órbita */}
        <circle cx="50" cy="50" r="20.5" pathLength={100} fill="none" stroke="#fff" strokeWidth="7.5" transform="rotate(-30 50 50)"
          className="intro-draw" style={{ ...d(620), animationDuration: '620ms' }} />
        {/* Play central */}
        <path d={PLAY} fill={lm} stroke={lm} strokeWidth="3.4" strokeLinejoin="round" className="intro-pop" style={d(1060)} />
        {/* Órbita — metade da frente */}
        <g className="intro-spin" style={d(120)}>
          <g transform={ORBIT_TILT}>
            <path d={ORBIT_FRONT} pathLength={100} fill="none" stroke="#0A0C0B" strokeWidth="9.5" strokeLinecap="round" mask={`url(#${id}in)`}
              className="intro-draw" style={{ ...d(560), animationDuration: '560ms' }} />
            <path d={ORBIT_FRONT} pathLength={100} fill="none" stroke={lm} strokeWidth="4.2" strokeLinecap="round"
              className="intro-draw" style={{ ...d(560), animationDuration: '560ms' }} />
          </g>
        </g>
        <circle cx="84" cy="23" r="2.4" fill="#E6FF94" className="intro-pop" style={d(1300)} />
      </svg>

      <div className="relative mt-7">
        <div className="intro-up font-display text-[34px] font-bold leading-none tracking-[0.26em] text-[#FFFFFF]" style={{ ...d(1380), paddingLeft: '0.26em' }}>ORYON</div>
        <div className="intro-up mt-2.5 text-[12px] font-semibold uppercase tracking-[0.55em] text-[#B8F23B]" style={{ ...d(1560), paddingLeft: '0.55em' }}>Studio</div>
      </div>

      <div className="relative mt-12 max-w-[300px]">
        <div className="intro-up font-display text-[22px] font-semibold leading-tight text-[#FFFFFF]" style={d(1900)}>Suas produções sob controle.</div>
        <p className="intro-up mt-2.5 text-[14.5px] leading-relaxed text-[rgba(255,255,255,0.58)]" style={d(2120)}>Gerencie gravações, organize clientes e acompanhe seu faturamento em um só lugar.</p>
      </div>
    </div>
  );
}
