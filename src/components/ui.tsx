import { getLang } from '@/lib/i18n';
import clsx from 'clsx';
import { X, Loader2, Inbox } from 'lucide-react';
import { createContext, forwardRef, useCallback, useContext, useEffect, useState, type ReactNode, type ButtonHTMLAttributes, type InputHTMLAttributes, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import type { Tone } from '@/lib/format';

/* ---------------- Botões ---------------- */
type BtnVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export function Button({ variant = 'primary', size = 'md', loading, className, children, ...p }:
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; size?: 'sm' | 'md' | 'lg'; loading?: boolean }) {
  return (
    <button
      {...p}
      disabled={p.disabled || loading}
      className={clsx(
        'inline-flex select-none items-center justify-center gap-2 rounded-full font-semibold tracking-[-0.01em] disabled:cursor-not-allowed disabled:opacity-50',
        size === 'sm' && 'h-8 px-3.5 text-xs', size === 'md' && 'h-11 px-5 text-sm', size === 'lg' && 'h-12 px-6 text-[15px]',
        variant === 'primary' && 'btn-sheen bg-lime text-graphite shadow-glow hover:bg-[#C6F75A]',
        variant === 'secondary' && 'bg-white/[0.06] text-white ring-1 ring-white/10 backdrop-blur hover:bg-white/[0.1]',
        variant === 'ghost' && 'text-mist/80 hover:bg-white/5 hover:text-white',
        variant === 'danger' && 'bg-red-500/15 text-red-300 ring-1 ring-red-500/30 hover:bg-red-500/25',
        className,
      )}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </button>
  );
}

export function IconButton({ className, label, children, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button {...p} aria-label={label} title={label}
      className={clsx('grid h-9 w-9 place-items-center rounded-xl text-mist/70 transition hover:bg-white/10 hover:text-white', className)}>
      {children}
    </button>
  );
}

/* ---------------- Cartões ---------------- */
export function Card({ className, children, title, action, pad = true }: { className?: string; children: ReactNode; title?: ReactNode; action?: ReactNode; pad?: boolean }) {
  return (
    <section className={clsx('glass relative animate-rise rounded-3xl shadow-card ring-1 ring-white/[0.07]', pad && 'p-4 sm:p-6', className)}>
      {(title || action) && (
        <header className={clsx('mb-3 flex items-center justify-between gap-2', !pad && 'px-4 pt-4 sm:px-5')}>
          <h3 className="font-display text-[17px] font-semibold text-white">{title}</h3>
          {action}
        </header>
      )}
      {children}
    </section>
  );
}

export function Stat({ label, value, hint, accent, icon, onClick }: { label: string; value: ReactNode; hint?: ReactNode; accent?: boolean; icon?: ReactNode; onClick?: () => void }) {
  return (
    <button type="button" onClick={onClick} disabled={!onClick}
      className={clsx('noise group relative flex flex-col overflow-hidden rounded-3xl p-4 text-left ring-1 transition duration-300 disabled:cursor-default sm:p-5',
        accent ? 'lime-gradient text-graphite shadow-glow ring-lime/60' : 'glass ring-white/[0.07] enabled:hover:-translate-y-0.5 enabled:hover:ring-lime/40')}>
      <div className={clsx('flex items-start justify-between gap-2 text-[12px] font-semibold leading-tight sm:uppercase sm:tracking-[0.06em]', accent ? 'text-graphite/65' : 'text-mist/55')}>
        <span className="line-clamp-2">{label}</span>
        {icon && <span className={clsx('hidden h-8 w-8 shrink-0 place-items-center rounded-full sm:grid', accent ? 'bg-graphite/10' : 'bg-lime/10 text-lime')}>{icon}</span>}
      </div>
      <div className={clsx('mt-3 whitespace-nowrap font-display text-[clamp(18px,5.4vw,30px)] font-semibold leading-none tabular-nums', accent ? 'text-graphite' : 'text-white')}>{value}</div>
      {hint && <div className={clsx('mt-2 text-xs', accent ? 'text-graphite/70' : 'text-mist/50')}>{hint}</div>}
    </button>
  );
}

/* ---------------- Formulários ---------------- */
export function Field({ label, required, optional, error, hint, children, className }:
  { label: string; required?: boolean; optional?: boolean; error?: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <label className={clsx('block', className)}>
      <span className="mb-1.5 flex items-center gap-2 text-[13px] font-medium text-mist/90">
        {label}
        {required && <span className="rounded bg-lime/15 px-1.5 py-px text-[10px] font-semibold uppercase tracking-wide text-lime">Obrigatório</span>}
        {optional && <span className="text-[11px] font-normal text-mist/40">Opcional</span>}
      </span>
      {children}
      {error ? <span className="mt-1 block text-xs text-red-300">{error}</span> : hint ? <span className="mt-1 block text-xs text-mist/45">{hint}</span> : null}
    </label>
  );
}

const inputCls = 'w-full rounded-2xl bg-black/25 px-4 text-[15px] text-white placeholder:text-mist/30 ring-1 ring-white/10 outline-none transition focus:bg-black/35 focus:ring-2 focus:ring-lime/70';
export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }>(function Input({ className, invalid, ...p }, ref) {
  return <input ref={ref} {...p} className={clsx(inputCls, 'h-12', invalid && 'ring-red-400/70', className)} />;
});
export function Textarea({ className, ...p }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea rows={3} {...p} className={clsx(inputCls, 'py-2.5', className)} />;
}
export function Select({ className, children, ...p }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...p} className={clsx(inputCls, 'h-12 appearance-none bg-[length:16px] bg-[right_12px_center] bg-no-repeat pr-9', className)}
    style={{ backgroundImage: 'var(--chev)' }}>{children}</select>;
}
export function MoneyInput({ value, onChange, ...p }: { value: number | ''; onChange: (v: number | '') => void } & Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>) {
  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-mist/50">R$</span>
      <Input {...p} type="number" inputMode="decimal" step="0.01" min="0" className="pl-10 tabular-nums"
        value={value} onChange={(e) => onChange(e.target.value === '' ? '' : Number(e.target.value))} />
    </div>
  );
}
export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label?: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className="inline-flex items-center gap-2.5">
      <span className={clsx('relative h-6 w-11 rounded-full transition', checked ? 'bg-lime' : 'bg-white/15')}>
        <span className={clsx('absolute top-0.5 h-5 w-5 rounded-full bg-[#fff] shadow transition', checked ? 'left-[22px] !bg-graphite' : 'left-0.5')} />
      </span>
      {label && <span className="text-sm text-mist/85">{label}</span>}
    </button>
  );
}
export function Checkbox({ checked, onChange, className }: { checked: boolean; onChange: (v: boolean) => void; className?: string }) {
  return (
    <button type="button" role="checkbox" aria-checked={checked} onClick={() => onChange(!checked)}
      className={clsx('grid h-6 w-6 shrink-0 place-items-center rounded-lg ring-1 transition', checked ? 'animate-pulse-ring bg-lime ring-lime' : 'ring-white/25 hover:ring-lime/60', className)}>
      {checked && <svg viewBox="0 0 24 24" className="animate-check h-4 w-4" fill="none" stroke="#202321" strokeWidth="3"><path d="m5 12 5 5 9-10" /></svg>}
    </button>
  );
}
const DAY_INITIALS = { pt: ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'], en: ['S', 'M', 'T', 'W', 'T', 'F', 'S'], es: ['D', 'L', 'M', 'X', 'J', 'V', 'S'] };
export function DayPicker({ value, onChange, labels = DAY_INITIALS[getLang()] }: { value: number[]; onChange: (v: number[]) => void; labels?: string[] }) {
  return (
    <div className="flex gap-1.5" data-no-translate>
      {labels.map((l, i) => {
        const on = value.includes(i);
        return (
          <button key={i} type="button" onClick={() => onChange(on ? value.filter((x) => x !== i) : [...value, i].sort())}
            className={clsx('h-9 w-9 rounded-full text-sm font-semibold', on ? 'animate-check bg-lime text-graphite shadow-glow' : 'bg-white/5 text-mist/60 ring-1 ring-white/10')}>
            {l}
          </button>
        );
      })}
    </div>
  );
}

/* ---------------- Badges / progresso ---------------- */
export function Badge({ tone = 'neutral', children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={clsx('inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold tracking-wide',
      tone === 'lime' && 'bg-lime/15 text-lime', tone === 'neutral' && 'bg-white/10 text-mist/80',
      tone === 'red' && 'bg-red-500/15 text-red-300', tone === 'amber' && 'bg-amber-400/15 text-amber-300',
      tone === 'blue' && 'bg-sky-400/15 text-sky-300', className)}>
      {children}
    </span>
  );
}
export function Progress({ value, max, className }: { value: number; max: number; className?: string }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div className={clsx('h-2 w-full overflow-hidden rounded-full bg-white/10', className)}>
      <div className="h-full rounded-full bg-gradient-to-r from-lime/70 to-lime transition-all duration-700" style={{ width: `${pct}%` }} />
    </div>
  );
}
export function Ring({ value, max, size = 64 }: { value: number; max: number; size?: number }) {
  const target = max > 0 ? Math.min(1, value / max) : 0; const r = 26; const c = 2 * Math.PI * r;
  const [pct, setPct] = useState(0);
  useEffect(() => { const t = setTimeout(() => setPct(target), 80); return () => clearTimeout(t); }, [target]);
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} className="text-white">
      <circle cx="32" cy="32" r={r} stroke="currentColor" strokeOpacity=".12" strokeWidth="7" fill="none" />
      <circle cx="32" cy="32" r={r} stroke="#B8F23B" strokeWidth="7" fill="none" strokeLinecap="round"
        strokeDasharray={c} strokeDashoffset={c * (1 - pct)} transform="rotate(-90 32 32)" style={{ transition: 'stroke-dashoffset 1.1s cubic-bezier(.2,.8,.2,1)' }} />
      <text x="32" y="37" textAnchor="middle" fontSize="14" fontWeight="700" fill="currentColor">{Math.round(target * 100)}%</text>
    </svg>
  );
}

/* ---------------- Tabs ---------------- */
export function Tabs<T extends string>({ value, onChange, items, className }: { value: T; onChange: (v: T) => void; items: { value: T; label: ReactNode }[]; className?: string }) {
  return (
    <div className={clsx('no-scrollbar flex gap-1 overflow-x-auto rounded-full bg-black/25 p-1 ring-1 ring-white/[0.07]', className)}>
      {items.map((it) => (
        <button key={it.value} type="button" onClick={() => onChange(it.value)}
          className={clsx('flex-1 whitespace-nowrap rounded-full px-3 py-1.5 text-[13px] font-semibold transition duration-200',
            value === it.value ? 'bg-lime text-graphite shadow-glow' : 'text-mist/65 hover:text-white')}>
          {it.label}
        </button>
      ))}
    </div>
  );
}

/* ---------------- Modal (sheet no celular) ---------------- */
export function Modal({ open, onClose, title, children, footer, wide }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey); document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6">
      <div className="absolute inset-0 bg-[#000]/50 backdrop-blur-sm animate-fade" onClick={onClose} />
      <div className={clsx('relative flex max-h-[92dvh] w-full flex-col rounded-t-[28px] bg-panel/95 shadow-lift ring-1 ring-white/10 backdrop-blur-2xl animate-sheet sm:rounded-[28px]', wide ? 'sm:max-w-2xl' : 'sm:max-w-lg')}>
        <div className="mx-auto mt-2 h-1 w-10 rounded-full bg-white/20 sm:hidden" />
        <header className="flex items-center justify-between px-5 pb-2 pt-3 sm:pt-5">
          <h2 className="font-display text-xl font-semibold text-white">{title}</h2>
          <IconButton label="Fechar" onClick={onClose}><X className="h-5 w-5" /></IconButton>
        </header>
        <div className="flex-1 overflow-y-auto px-5 pb-4">{children}</div>
        {footer && <footer className="flex gap-2 border-t border-white/[0.06] px-5 py-3 pb-[max(12px,env(safe-area-inset-bottom))]">{footer}</footer>}
      </div>
    </div>
  );
}

/* ---------------- Estados ---------------- */
export function Empty({ title, text, action, icon }: { title: string; text?: string; action?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-white/10 px-6 py-10 text-center">
      <div className="mb-3 grid h-12 w-12 place-items-center rounded-full bg-lime/10 text-lime">{icon ?? <Inbox className="h-5 w-5" />}</div>
      <div className="font-display text-lg font-semibold text-white">{title}</div>
      {text && <p className="mt-1 max-w-xs text-sm text-mist/55">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
export function Spinner({ className }: { className?: string }) {
  return <div className={clsx('flex justify-center py-10', className)}><Loader2 className="h-6 w-6 animate-spin text-lime" /></div>;
}
export function ErrorBox({ error, onRetry }: { error: string; onRetry?: () => void }) {
  return (
    <div className="rounded-2xl bg-red-500/10 p-4 text-sm text-red-200 ring-1 ring-red-500/25">
      {error} {onRetry && <button className="ml-2 underline" onClick={onRetry}>Tentar novamente</button>}
    </div>
  );
}

export function PageHeader({ title, subtitle, actions, eyebrow }: { title: string; subtitle?: ReactNode; actions?: ReactNode; eyebrow?: string }) {
  return (
    <div className="mb-6 flex animate-rise flex-wrap items-end justify-between gap-3">
      <div>
        <div className="mb-1.5 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-lime/80">
          <span className="h-1.5 w-1.5 rounded-full bg-lime" />{eyebrow ?? 'ORYON Studio'}
        </div>
        <h1 className="font-display text-[32px] font-semibold leading-[1.05] text-white sm:text-[40px]">{title}</h1>
        {subtitle && <p className="mt-2 text-sm text-mist/55">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

/* ---------------- Toasts ---------------- */
type ToastT = { id: number; text: string; tone: 'ok' | 'error' };
const ToastCtx = createContext<(text: string, tone?: 'ok' | 'error') => void>(() => {});
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastT[]>([]);
  const push = useCallback((text: string, tone: 'ok' | 'error' = 'ok') => {
    const id = Date.now() + Math.random();
    setItems((s) => [...s, { id, text, tone }]);
    setTimeout(() => setItems((s) => s.filter((t) => t.id !== id)), tone === 'error' ? 5000 : 2800);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 top-[max(12px,env(safe-area-inset-top))] z-[60] flex flex-col items-center gap-2 px-4">
        {items.map((t) => (
          <div key={t.id} className={clsx('pointer-events-auto max-w-md rounded-full px-5 py-3 text-sm font-semibold shadow-xl animate-toast',
            t.tone === 'ok' ? 'bg-lime text-graphite' : 'bg-red-500 text-[#fff]')}>{t.text}</div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

/* ---------------- Confirmação ---------------- */
export function useConfirm() {
  const [state, setState] = useState<{ text: string; resolve: (v: boolean) => void; danger?: boolean } | null>(null);
  const confirm = (text: string, danger = true) => new Promise<boolean>((resolve) => setState({ text, resolve, danger }));
  const close = (v: boolean) => { state?.resolve(v); setState(null); };
  const dialog = (
    <Modal open={!!state} onClose={() => close(false)} title="Confirmar"
      footer={<><Button variant="secondary" className="flex-1" onClick={() => close(false)}>Cancelar</Button>
        <Button variant={state?.danger ? 'danger' : 'primary'} className="flex-1" onClick={() => close(true)}>Confirmar</Button></>}>
      <p className="text-mist/80">{state?.text}</p>
    </Modal>
  );
  return { confirm, dialog };
}

/* ---------------- Número que sobe contando ---------------- */
export function CountUp({ value, format = (n: number) => String(Math.round(n)), duration = 900 }: { value: number; format?: (n: number) => string; duration?: number }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { setN(value); return; }
    let raf = 0; const start = performance.now(); const from = 0;
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setN(from + (value - from) * eased);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);
  return <>{format(n)}</>;
}
