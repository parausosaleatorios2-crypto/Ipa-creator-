import clsx from 'clsx';

/** Monograma OY: o "O" aberto e o braço do "Y" que rompe o círculo. */
export function Mark({ className, color = '#B8F23B' }: { className?: string; color?: string }) {
  return (
    <svg viewBox="0 0 100 100" fill="none" className={className} aria-hidden>
      <path d="M68.2 33.8 A30 30 0 1 0 76 54" stroke={color} strokeWidth="9" strokeLinecap="round" />
      <path d="M46 56 L31 41" stroke={color} strokeWidth="9" strokeLinecap="round" />
      <path d="M46 56 L84 18" stroke={color} strokeWidth="9" strokeLinecap="round" />
      <path d="M46 56 L46 79" stroke={color} strokeWidth="9" strokeLinecap="round" />
    </svg>
  );
}

export function Logo({ className, compact = false, sub = true }: { className?: string; compact?: boolean; sub?: boolean }) {
  return (
    <div className={clsx('flex items-center gap-2.5', className)}>
      <div className="grid h-10 w-10 place-items-center rounded-[14px] bg-gradient-to-br from-[#2A2E2B] to-[#141615] shadow-glow/0 ring-1 ring-lime/25">
        <Mark className="h-6 w-6" />
      </div>
      {!compact && (
        <div className="leading-none">
          <div className="font-display text-[19px] font-bold tracking-[0.16em] text-white">ORYON</div>
          {sub && <div className="mt-0.5 font-serif text-[15px] italic leading-none text-lime">studio</div>}
        </div>
      )}
    </div>
  );
}
