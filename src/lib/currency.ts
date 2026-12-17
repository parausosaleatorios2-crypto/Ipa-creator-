/**
 * Moeda de exibição. Todos os lançamentos são registrados em reais (BRL) e
 * NUNCA são alterados. Ao escolher dólar ou euro, os valores são apenas
 * exibidos convertidos pela cotação oficial do Banco Central Europeu (via
 * Frankfurter). Sem cotação disponível, o app continua mostrando em reais.
 */

export type Currency = 'BRL' | 'USD' | 'EUR';
export const CURRENCIES: { value: Currency; label: string; symbol: string }[] = [
  { value: 'BRL', label: 'Real brasileiro', symbol: 'R$' },
  { value: 'USD', label: 'Dólar americano', symbol: 'US$' },
  { value: 'EUR', label: 'Euro', symbol: '€' },
];
type Rates = { date: string; USD: number; EUR: number; fetchedAt: number };

const KEY = 'oryon-currency', RKEY = 'oryon-rates';
const ls = { get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* ignore */ } } };

let currency: Currency = ((): Currency => { const v = ls.get(KEY); return v === 'USD' || v === 'EUR' ? v : 'BRL'; })();
let rates: Rates | null = (() => { try { return JSON.parse(ls.get(RKEY) ?? 'null'); } catch { return null; } })();

export const getCurrency = () => currency;
export const hasSavedCurrency = () => !!ls.get(KEY);
/** Moeda efetivamente usada na tela (cai para BRL se não houver cotação). */
export const shownCurrency = (): Currency => (currency !== 'BRL' && rates?.[currency] ? currency : 'BRL');
export const rateInfo = () => (currency !== 'BRL' && rates?.[currency] ? { currency, rate: rates[currency], date: rates.date } : null);

/** Busca a cotação do dia (no máximo a cada 6 h). */
export async function loadRates(force = false): Promise<void> {
  if (currency === 'BRL') return;
  if (!force && rates && Date.now() - rates.fetchedAt < 6 * 3600_000) return;
  try {
    const r = await fetch('https://api.frankfurter.dev/v1/latest?from=BRL&to=USD,EUR');
    if (!r.ok) return;
    const j = await r.json() as { date: string; rates: { USD: number; EUR: number } };
    if (!(j.rates?.USD > 0 && j.rates?.EUR > 0)) return;
    rates = { date: j.date, USD: j.rates.USD, EUR: j.rates.EUR, fetchedAt: Date.now() };
    ls.set(RKEY, JSON.stringify(rates));
  } catch { /* sem internet: mantém a última cotação ou mostra em reais */ }
}

export function setCurrency(c: Currency, reload = true) {
  ls.set(KEY, c); currency = c;
  if (reload) window.location.reload();
}

// Cada moeda sempre no seu padrão: R$ 1.500,00 · $1,500.00 · 1.500,00 €
const LOCALE: Record<Currency, string> = { BRL: 'pt-BR', USD: 'en-US', EUR: 'de-DE' };
const fmtCache = new Map<Currency, Intl.NumberFormat>();
function nf(c: Currency) {
  if (!fmtCache.has(c)) fmtCache.set(c, new Intl.NumberFormat(LOCALE[c], { style: 'currency', currency: c }));
  return fmtCache.get(c)!;
}
/** Formata um valor registrado em reais na moeda escolhida. */
export function money(v: number | string | null | undefined): string {
  const n = Number(v ?? 0);
  const c = shownCurrency();
  if (c === 'BRL') return nf('BRL').format(n);
  return nf(c).format(Math.round(n * rates![c] * 100) / 100);
}
/** Sempre em reais (valor original registrado). */
export const moneyBRL = (v: number | string | null | undefined) => nf('BRL').format(Number(v ?? 0));
