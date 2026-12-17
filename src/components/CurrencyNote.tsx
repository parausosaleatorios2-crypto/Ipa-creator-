import { rateInfo } from '@/lib/currency';
import { fmtDate } from '@/lib/format';

/** Aviso discreto quando os valores aparecem convertidos de reais. */
export function CurrencyNote({ className = '' }: { className?: string }) {
  const r = rateInfo();
  if (!r) return null;
  return (
    <div className={`text-[11px] text-mist/45 ${className}`}>
      Valores convertidos de reais (R$) · cotação BCE de {fmtDate(r.date)} · lançamentos registrados em R$
    </div>
  );
}
