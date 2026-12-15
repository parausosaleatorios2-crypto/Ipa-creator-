import { money } from '@/lib/format';

/** Barras agrupadas simples (previsto x recebido). */
export function BarChart({ data, height = 180 }: { data: { label: string; a: number; b?: number }[]; height?: number }) {
  const max = Math.max(1, ...data.flatMap((d) => [d.a, d.b ?? 0]));
  return (
    <div>
      <div className="flex items-end gap-2" style={{ height }}>
        {data.map((d, i) => (
          <div key={i} className="group relative flex h-full flex-1 flex-col justify-end">
            <div className="flex h-full items-end justify-center gap-[3px]">
              <div className="animate-grow w-full max-w-[18px] rounded-t-md bg-white/15 transition group-hover:bg-white/25" style={{ height: `${(d.a / max) * 100}%`, animationDelay: `${i * 60}ms` }} />
              {d.b !== undefined && <div className="animate-grow w-full max-w-[18px] rounded-t-md bg-lime transition group-hover:bg-lime-300" style={{ height: `${(d.b / max) * 100}%`, animationDelay: `${i * 60 + 120}ms` }} />}
            </div>
            <div className="pointer-events-none absolute -top-2 left-1/2 z-10 hidden -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-lg bg-graphite-950 px-2 py-1 text-[11px] text-white ring-1 ring-white/10 group-hover:block">
              Previsto {money(d.a)}{d.b !== undefined && <><br />Recebido {money(d.b)}</>}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-2 flex gap-2">
        {data.map((d, i) => <div key={i} className="flex-1 truncate text-center text-[10px] uppercase text-mist/45">{d.label}</div>)}
      </div>
    </div>
  );
}

/** Lista com barras horizontais. */
export function HBars({ data, format = money }: { data: { label: string; value: number; sub?: number }[]; format?: (n: number) => string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  if (!data.length) return <div className="py-6 text-center text-sm text-mist/45">Sem dados no período</div>;
  return (
    <div className="space-y-3">
      {data.map((d, i) => (
        <div key={i}>
          <div className="mb-1 flex justify-between text-sm"><span className="truncate text-mist/85">{d.label}</span><span className="tabular-nums text-white">{format(d.value)}</span></div>
          <div className="relative h-2 overflow-hidden rounded-full bg-white/10">
            <div className="absolute inset-y-0 left-0 rounded-full bg-white/20" style={{ width: `${(d.value / max) * 100}%` }} />
            {d.sub !== undefined && <div className="absolute inset-y-0 left-0 rounded-full bg-lime" style={{ width: `${(Math.min(d.sub, d.value) / max) * 100}%` }} />}
          </div>
        </div>
      ))}
    </div>
  );
}

/** Rosca com segmentos. */
export function Donut({ parts, size = 140 }: { parts: { label: string; value: number; color: string }[]; size?: number }) {
  const total = parts.reduce((s, p) => s + p.value, 0); const r = 52; const c = 2 * Math.PI * r; let acc = 0;
  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row">
      <svg viewBox="0 0 140 140" width={size} height={size} className="shrink-0 text-white">
        <circle cx="70" cy="70" r={r} stroke="currentColor" strokeOpacity=".1" strokeWidth="16" fill="none" />
        {total > 0 && parts.map((p, i) => {
          const len = (p.value / total) * c; const el = (
            <circle key={i} cx="70" cy="70" r={r} stroke={p.color} strokeWidth="16" fill="none" strokeDasharray={`${len} ${c - len}`} strokeDashoffset={-acc} transform="rotate(-90 70 70)" />);
          acc += len; return el;
        })}
        <text x="70" y="66" textAnchor="middle" fontSize="11" fill="currentColor" opacity=".55">Total</text>
        <text x="70" y="84" textAnchor="middle" fontSize="14" fontWeight="700" fill="currentColor">{money(total).replace(',00', '')}</text>
      </svg>
      <div className="w-full min-w-0 space-y-2 text-sm">
        {parts.map((p) => (
          <div key={p.label} className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ background: p.color }} />
            <span className="text-mist/70">{p.label}</span><span className="ml-auto pl-3 tabular-nums text-white">{money(p.value)}</span></div>
        ))}
      </div>
    </div>
  );
}
