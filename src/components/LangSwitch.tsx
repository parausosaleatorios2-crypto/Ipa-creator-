import { useEffect, useRef, useState } from 'react';
import { Check, Globe } from 'lucide-react';
import clsx from 'clsx';
import { LANGS, getLang, setLang, type Lang } from '@/lib/i18n';
import { supabase } from '@/lib/supabase';

/** Salva o idioma no aparelho e na conta (para valer também em outro aparelho / após sair e entrar). */
export async function chooseLang(l: Lang) {
  const { data } = await supabase.auth.getSession();
  if (data.session) await supabase.from('profiles').update({ language: l }).eq('id', data.session.user.id);
  setLang(l);
}

/** Seletor de idioma discreto: um globo com a sigla, abre um menu pequeno. */
export function LangSwitch({ className }: { className?: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const cur = getLang();
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);
  return (
    <div ref={ref} className={className ?? 'relative'} data-no-translate>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-label="Idioma"
        className="press flex h-10 items-center gap-1 rounded-full px-2.5 text-[12px] font-bold text-mist/70 hover:text-white">
        <Globe className="h-[17px] w-[17px]" /> {LANGS.find((l) => l.value === cur)!.short}
      </button>
      {open && (
        <div className="absolute right-0 top-11 z-50 w-48 overflow-hidden rounded-2xl bg-panel/95 p-1 shadow-lift ring-1 ring-white/10 backdrop-blur-xl animate-fade">
          {LANGS.map((l) => (
            <button key={l.value} type="button" onClick={() => { setOpen(false); if (l.value !== cur) chooseLang(l.value); }}
              className={clsx('flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-sm', l.value === cur ? 'font-semibold text-white' : 'text-mist/70 hover:bg-white/[0.05]')}>
              {l.label} {l.value === cur && <Check className="h-4 w-4 text-lime" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
