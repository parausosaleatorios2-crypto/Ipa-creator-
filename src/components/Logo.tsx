import { useId } from 'react';
import clsx from 'clsx';

/**
 * Ícone ORYON: bloco escuro com o monograma "OY" — o "O" é uma lente com o
 * play verde-limão dentro e o "Y" termina num corte limão. SVG nítido em qualquer tamanho.
 */
export function Mark({ className }: { className?: string }) {
  const id = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      <defs>
        <linearGradient id={`${id}bg`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#23272A" /><stop offset=".55" stopColor="#121514" /><stop offset="1" stopColor="#070808" />
        </linearGradient>
        <linearGradient id={`${id}lm`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#E4FF8A" /><stop offset=".5" stopColor="#B8F23B" /><stop offset="1" stopColor="#8FD415" />
        </linearGradient>
        <radialGradient id={`${id}gl`} cx=".72" cy=".7" r=".5">
          <stop offset="0" stopColor="#B8F23B" stopOpacity=".22" /><stop offset="1" stopColor="#B8F23B" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="100" height="100" rx="23" fill={`url(#${id}bg)`} />
      <rect width="100" height="100" rx="23" fill={`url(#${id}gl)`} />
      <rect x="1" y="1" width="98" height="98" rx="22" fill="none" stroke="#fff" strokeOpacity=".08" strokeWidth="1.2" />
      <rect x="13" y="29" width="37" height="42" rx="18.5" fill="none" stroke="#fff" strokeWidth="8" />
      <path d="M27.5 42.5 L27.5 57.5 L39.5 50 Z" fill={`url(#${id}lm)`} stroke={`url(#${id}lm)`} strokeWidth="3" strokeLinejoin="round" />
      <path d="M57 31 L68.5 50" stroke="#fff" strokeWidth="8" strokeLinecap="round" fill="none" />
      <path d="M85 31 L64 71" stroke={`url(#${id}lm)`} strokeWidth="8" strokeLinecap="round" fill="none" />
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
