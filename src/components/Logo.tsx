import { useId } from 'react';
import clsx from 'clsx';

/**
 * Ícone ORYON: planeta (O) com o Y vazado, órbita e estrela — "Orion".
 * Desenhado em SVG para ficar nítido em qualquer tamanho.
 */
export function Mark({ className }: { className?: string }) {
  const id = useId().replace(/:/g, '');
  const G = '#1B1F1C';
  const orbit = 'M7 54 A43 12.5 0 0 0 93 54';
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      <defs>
        <linearGradient id={`${id}lg`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#EEFFB8" /><stop offset=".42" stopColor="#C2F548" /><stop offset="1" stopColor="#86C80F" />
        </linearGradient>
        <linearGradient id={`${id}pl`} x1=".2" y1="0" x2=".8" y2="1">
          <stop offset="0" stopColor="#3A403B" /><stop offset=".55" stopColor="#1B1F1C" /><stop offset="1" stopColor="#0B0D0C" />
        </linearGradient>
        <radialGradient id={`${id}hi`} cx=".32" cy=".28" r=".55">
          <stop offset="0" stopColor="#fff" stopOpacity=".22" /><stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
        <clipPath id={`${id}cp`}><circle cx="50" cy="54" r="30.5" /></clipPath>
      </defs>
      <rect width="100" height="100" rx="23" fill={`url(#${id}lg)`} />
      <ellipse cx="50" cy="54" rx="43" ry="12.5" fill="none" stroke={G} strokeWidth="3.4" transform="rotate(-24 50 54)" />
      <circle cx="50" cy="54" r="25" fill={`url(#${id}pl)`} />
      <circle cx="50" cy="54" r="25" fill={`url(#${id}hi)`} />
      <path d="M39.5 42 L50 55 L60.5 42 M50 55 L50 68.5" stroke={`url(#${id}lg)`} strokeWidth="7.2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <g transform="rotate(-24 50 54)">
        <path d={orbit} fill="none" stroke={`url(#${id}lg)`} strokeWidth="8.5" clipPath={`url(#${id}cp)`} />
        <path d={orbit} fill="none" stroke={G} strokeWidth="3.4" strokeLinecap="round" />
      </g>
      <path d="M80 13 Q80 21 88 21 Q80 21 80 29 Q80 21 72 21 Q80 21 80 13Z" fill={G} />
      <circle cx="20" cy="22" r="2" fill={G} opacity=".55" />
    </svg>
  );
}

export function Logo({ className, compact = false, sub = true }: { className?: string; compact?: boolean; sub?: boolean }) {
  return (
    <div className={clsx('flex items-center gap-2.5', className)}>
      <Mark className="h-10 w-10 shrink-0 drop-shadow-[0_6px_14px_rgba(184,242,59,0.45)]" />
      {!compact && (
        <div className="leading-none">
          <div className="font-display text-[19px] font-bold tracking-[0.16em] text-white">ORYON</div>
          {sub && <div className="mt-0.5 font-serif text-[15px] italic leading-none text-lime">studio</div>}
        </div>
      )}
    </div>
  );
}
