import React, { useEffect, useState } from 'react';
import { LuX, LuChevronLeft, LuChevronRight, LuCheck } from 'react-icons/lu';
import { WD } from './lib/util';

export const go = (path: string) => { location.hash = path; };

export function Btn({ kind = 'ghost', small, className = '', ...p }: any) {
  const k: any = {
    primary: 'bg-ink text-white hover:bg-black/80', ghost: 'border border-line bg-white hover:bg-soft',
    plain: 'hover:bg-soft text-mute', danger: 'border border-line bg-white text-bad hover:bg-bad/5', good: 'bg-good text-white hover:opacity-90',
  };
  return <button type="button" {...p} className={`inline-flex items-center justify-center gap-1.5 rounded-lg font-medium transition-colors disabled:opacity-50 ${small ? 'min-h-8 px-2.5 text-[13px]' : 'min-h-10 px-3.5 text-sm'} ${k[kind]} ${className}`} />;
}
export const Card = ({ title, action, children, className = '' }: any) => (
  <section className={`rounded-2xl border border-line bg-white p-4 md:p-5 shadow-[0_1px_2px_rgba(0,0,0,.04)] ${className}`}>
    {(title || action) && <header className="mb-3 flex flex-wrap items-center justify-between gap-2"><h2 className="text-[15px] font-semibold">{title}</h2>{action}</header>}
    {children}
  </section>
);
export const Stat = ({ label, value, tone = '', hint, onClick }: any) => (
  <button type="button" onClick={onClick} disabled={!onClick} className="rounded-2xl border border-line bg-white p-4 text-left shadow-[0_1px_2px_rgba(0,0,0,.04)] enabled:hover:border-ink/30">
    <div className="text-[13px] text-mute">{label}</div>
    <div className={`mt-1 text-[22px] font-semibold tabular-nums tracking-tight ${tone}`}>{value}</div>
    {hint && <div className="mt-0.5 text-xs text-mute">{hint}</div>}
  </button>
);
export const Page = ({ title, sub, actions, children }: any) => (
  <div className="mx-auto w-full max-w-6xl">
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0"><h1 className="text-2xl font-semibold tracking-tight break-words">{title}</h1>{sub && <p className="mt-0.5 text-sm text-mute">{sub}</p>}</div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
    <div className="space-y-4">{children}</div>
  </div>
);
export const Empty = ({ text, action }: any) => <div className="flex flex-col items-center gap-3 py-6 text-center text-sm text-mute"><p>{text}</p>{action}</div>;
export const Badge = ({ tone = 'mute', children }: any) => {
  const t: any = { mute: 'bg-soft text-mute', good: 'bg-good/10 text-good', bad: 'bg-bad/10 text-bad', ink: 'bg-ink text-white', warn: 'bg-warn/10 text-warn' };
  return <span className={`inline-block whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-medium ${t[tone]}`}>{children}</span>;
};
export const payTone = (s: string) => ({ pago: 'good', atrasado: 'bad', parcial: 'warn', pendente: 'mute' } as any)[s];
export const Progress = ({ label, done, total }: any) => (
  <div>
    <div className="mb-1 flex justify-between text-[13px]"><span>{label}</span><span className="tabular-nums text-mute">{done} de {total}</span></div>
    <div className="h-1.5 overflow-hidden rounded-full bg-soft"><div className={`h-full rounded-full ${total && done >= total ? 'bg-good' : 'bg-ink'}`} style={{ width: `${total ? Math.min(100, (done / total) * 100) : 0}%` }} /></div>
  </div>
);
export const Check = ({ checked, onChange, label }: any) => (
  <button type="button" role="checkbox" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)} className="grid size-9 shrink-0 place-items-center">
    <span className={`grid size-5 place-items-center rounded-md border ${checked ? 'border-ink bg-ink text-white' : 'border-black/30'}`}>{checked && <LuCheck size={14} />}</span>
  </button>
);
export const Tabs = ({ value, onChange, items }: any) => (
  <div className="-mx-4 flex gap-1 overflow-x-auto border-b border-line px-4 md:mx-0 md:px-0" role="tablist">
    {items.map(([k, l]: any) => <button key={k} type="button" role="tab" aria-selected={value === k} onClick={() => onChange(k)}
      className={`whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-medium ${value === k ? 'border-ink' : 'border-transparent text-mute hover:text-ink'}`}>{l}</button>)}
  </div>
);
export const Segmented = ({ value, onChange, items }: any) => (
  <div className="inline-flex rounded-lg border border-line bg-soft p-0.5">
    {items.map(([k, l]: any) => <button key={k} type="button" aria-pressed={value === k} onClick={() => onChange(k)} className={`min-h-8 rounded-md px-3 text-[13px] font-medium ${value === k ? 'bg-white shadow-sm' : 'text-mute'}`}>{l}</button>)}
  </div>
);
export const Nav = ({ label, onPrev, onNext, onToday }: any) => (
  <div className="flex items-center gap-1">
    <Btn small aria-label="Anterior" onClick={onPrev}><LuChevronLeft /></Btn>
    <Btn small onClick={onToday}>Hoje</Btn>
    <Btn small aria-label="Próximo" onClick={onNext}><LuChevronRight /></Btn>
    <span className="ml-2 text-sm font-medium first-letter:uppercase">{label}</span>
  </div>
);

export function Modal({ title, onClose, children }: any) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    addEventListener('keydown', k);
    document.body.style.overflow = 'hidden';
    return () => { removeEventListener('keydown', k); document.body.style.overflow = ''; };
  }, []);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/30 sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-label={title} className="flex max-h-[92dvh] w-full max-w-lg flex-col rounded-t-2xl bg-white shadow-xl sm:rounded-2xl">
        <header className="flex items-center justify-between border-b border-line px-5 py-3"><h2 className="font-semibold">{title}</h2><Btn small kind="plain" aria-label="Fechar" onClick={onClose}><LuX size={18} /></Btn></header>
        <div className="overflow-y-auto px-5 pt-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">{children}</div>
      </div>
    </div>
  );
}

/** Formulário com estado, envio único e botão de salvar */
export function Form({ initial, onSubmit, children, submit = 'Salvar', extra }: any) {
  const [v, setV] = useState<any>(initial);
  const [busy, setBusy] = useState(false);
  const set = (k: string, val: any) => setV((o: any) => ({ ...o, [k]: val }));
  const bind = (k: string) => ({ name: k, value: v[k] ?? '', onChange: (e: any) => set(k, e.target.value) });
  return (
    <form className="grid grid-cols-2 gap-3" onSubmit={async (e) => { e.preventDefault(); if (busy) return; setBusy(true); try { await onSubmit(v); } finally { setBusy(false); } }}>
      {children({ v, set, bind })}
      <div className="col-span-2 mt-2 flex flex-wrap justify-end gap-2">{extra}<Btn type="submit" kind="primary" disabled={busy}>{busy ? 'Salvando…' : submit}</Btn></div>
    </form>
  );
}
export const Field = ({ label, half, hint, children }: any) => (
  <label className={`block min-w-0 ${half ? 'col-span-2 sm:col-span-1' : 'col-span-2'}`}>
    <span className="mb-1 block text-[13px] font-medium">{label}</span>{children}
    {hint && <span className="mt-1 block text-xs text-mute">{hint}</span>}
  </label>
);
export const Input = (p: any) => <input {...p} className={`field ${p.className || ''}`} />;
export const Area = (p: any) => <textarea rows={3} {...p} className="field" />;
export const Select = ({ options, placeholder, ...p }: any) => (
  <select {...p} className={`field ${p.className || ''}`}>
    {placeholder !== undefined && <option value="">{placeholder}</option>}
    {(Array.isArray(options) ? options : Object.entries(options)).map(([k, l]: any) => <option key={k} value={k}>{l}</option>)}
  </select>
);
export const Days = ({ value = [], onChange }: any) => (
  <div className="flex flex-wrap gap-1">
    {[1, 2, 3, 4, 5, 6, 0].map((d) => { const on = value.includes(d); return (
      <button key={d} type="button" aria-pressed={on} onClick={() => onChange(on ? value.filter((x: number) => x !== d) : [...value, d].sort())}
        className={`h-9 min-w-10 rounded-lg border px-1 text-[13px] ${on ? 'border-ink bg-ink text-white' : 'border-line bg-white text-mute'}`}>{WD[d]}</button>
    ); })}
  </div>
);
