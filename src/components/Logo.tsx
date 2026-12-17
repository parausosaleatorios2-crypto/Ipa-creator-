import { useId } from 'react';
import clsx from 'clsx';

/** Partes do símbolo ORYON (viewBox 100×100), usadas no ícone e na animação de abertura. */
export const ORBIT_BACK = 'M12 50 A38 12.5 0 0 1 88 50';
export const ORBIT_FRONT = 'M88 50 A38 12.5 0 0 1 12 50';
export const PLAY = 'M45 40.5 L45 59.5 L60 50 Z';
export const ORBIT_TILT = 'rotate(-24 50 50)';

/** Gradientes e máscaras do símbolo (ids prefixados para poder repetir na mesma tela). */
export function MarkDefs({ id }: { id: string }) {
  return (
    <defs>
      <linearGradient id={`${id}bg`} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#22262A" /><stop offset=".55" stopColor="#121514" /><stop offset="1" stopColor="#070808" />
      </linearGradient>
      <linearGradient id={`${id}lm`} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#E6FF94" /><stop offset=".5" stopColor="#B8F23B" /><stop offset="1" stopColor="#86C90F" />
      </linearGradient>
      <radialGradient id={`${id}gl`} cx=".5" cy=".55" r=".55">
        <stop offset="0" stopColor="#B8F23B" stopOpacity=".16" /><stop offset="1" stopColor="#B8F23B" stopOpacity="0" />
      </radialGradient>
      <mask id={`${id}in`}><rect width="100" height="100" fill="#000" /><circle cx="50" cy="50" r="25.5" fill="#fff" /></mask>
      <mask id={`${id}out`}><rect width="100" height="100" fill="#fff" /><circle cx="50" cy="50" r="24.5" fill="#000" /></mask>
    </defs>
  );
}

/**
 * Ícone ORYON: símbolo orbital — círculo branco com o play verde-limão,
 * envolvido por uma órbita limão que passa por trás e pela frente.
 */
export function Mark({ className, bare }: { className?: string; bare?: boolean }) {
  const id = useId().replace(/:/g, '');
  const lm = `url(#${id}lm)`;
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      <MarkDefs id={id} />
      {!bare && <><rect width="100" height="100" rx="23" fill={`url(#${id}bg)`} /><rect width="100" height="100" rx="23" fill={`url(#${id}gl)`} /></>}
      <path transform={ORBIT_TILT} d={ORBIT_BACK} fill="none" stroke={lm} strokeWidth="4.2" strokeLinecap="round" mask={`url(#${id}out)`} opacity=".9" />
      <circle cx="50" cy="50" r="20.5" fill="none" stroke="#fff" strokeWidth="7.5" />
      <path d={PLAY} fill={lm} stroke={lm} strokeWidth="3.4" strokeLinejoin="round" />
      <g transform={ORBIT_TILT}>
        <path d={ORBIT_FRONT} fill="none" stroke="#151817" strokeWidth="9.5" strokeLinecap="round" mask={`url(#${id}in)`} />
        <path d={ORBIT_FRONT} fill="none" stroke={lm} strokeWidth="4.2" strokeLinecap="round" />
      </g>
      <circle cx="84" cy="23" r="2.4" fill="#E6FF94" />
    </svg>
  );
}

export function Logo({ className, compact = false, sub = true }: { className?: string; compact?: boolean; sub?: boolean }) {
  return (
    <div className={clsx('flex items-center gap-2.5', className)}>
      <Mark className="h-10 w-10 shrink-0 drop-shadow-[0_6px_14px_rgba(0,0,0,0.28)]" />
      {!compact && (
        <div className="leading-none">
          <div className="font-display text-[19px] font-bold tracking-[0.16em] text-white">ORYON</div>
          {sub && <div className="mt-1 text-[10px] font-semibold uppercase leading-none tracking-[0.32em] text-lime">studio</div>}
        </div>
      )}
    </div>
  );
}
