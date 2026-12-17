/**
 * Idiomas da ORYON Studio: português (padrão), inglês e espanhol.
 *
 * O app é escrito em português; os dicionários mapeiam cada texto em português
 * para a tradução. Um tradutor de interface percorre a tela (textos, placeholders,
 * títulos) e troca pelo idioma escolhido — assim todas as telas, modais, avisos e
 * mensagens são traduzidos. Nomes de clientes/estabelecimentos não estão nos
 * dicionários e por isso nunca são alterados.
 */
import { en, enRules } from './en';
import { es, esRules } from './es';

export type Lang = 'pt' | 'en' | 'es';
export const LANGS: { value: Lang; label: string; short: string; locale: string }[] = [
  { value: 'pt', label: 'Português (Brasil)', short: 'PT', locale: 'pt-BR' },
  { value: 'en', label: 'English', short: 'EN', locale: 'en-US' },
  { value: 'es', label: 'Español', short: 'ES', locale: 'es-ES' },
];
export type Rule = [RegExp, (m: RegExpMatchArray) => string];

const KEY = 'oryon-lang';
const read = (): Lang => { try { const v = localStorage.getItem(KEY); return v === 'en' || v === 'es' ? v : 'pt'; } catch { return 'pt'; } };
let current: Lang = read();

export const getLang = () => current;
export const hasSavedLang = () => { try { return !!localStorage.getItem(KEY); } catch { return false; } };
export const localeOf = (l: Lang = current) => LANGS.find((x) => x.value === l)!.locale;

const DICTS: Record<Exclude<Lang, 'pt'>, { dict: Record<string, string>; rules: Rule[] }> = {
  en: { dict: en, rules: enRules },
  es: { dict: es, rules: esRules },
};

/** Traduz um texto escrito em português para o idioma atual. */
export function t(s: string, lang: Lang = current): string {
  if (lang === 'pt' || !s) return s;
  const { dict, rules } = DICTS[lang];
  const hit = dict[s];
  if (hit !== undefined) return hit;
  for (const [re, fn] of rules) {
    const m = s.match(re);
    if (m) return fn(m);
  }
  return s;
}

/** Traduz preservando espaços nas pontas; devolve null se não houver tradução. */
function translateText(raw: string): string | null {
  const s = raw.trim();
  if (!s || !/[A-Za-zÀ-ú]/.test(s)) return null;
  const out = t(s);
  if (out === s) { missing(s); return null; }
  return raw.replace(s, out);
}

// Lista de textos ainda sem tradução (para revisão em desenvolvimento)
const MISSING = new Set<string>();
const W = (typeof window !== 'undefined' ? window : {}) as { __oryonI18n?: boolean; __missingI18n?: () => string[] };
function missing(s: string) { if (import.meta.env.DEV || W.__oryonI18n) MISSING.add(s); }
W.__missingI18n = () => [...MISSING];

const ATTRS = ['placeholder', 'title', 'aria-label', 'alt'] as const;
const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'CODE', 'PRE']);
const done = new WeakMap<Node, string>(); // nó → último texto traduzido aplicado

function skipEl(el: Element | null): boolean {
  for (let e = el; e; e = e.parentElement) {
    if (SKIP.has(e.tagName) || (e as HTMLElement).isContentEditable || e.hasAttribute('data-no-translate')) return true;
  }
  return false;
}
function doText(n: Text) {
  const v = n.nodeValue ?? '';
  if (done.get(n) === v) return;
  if (skipEl(n.parentElement)) return;
  const out = translateText(v);
  if (out !== null) { done.set(n, out); n.nodeValue = out; } else done.set(n, v);
}
function doEl(el: Element) {
  if (skipEl(el)) return;
  for (const a of ATTRS) {
    const v = el.getAttribute(a);
    if (!v) continue;
    const mark = `data-i18n-${a}`;
    if (el.getAttribute(mark) === v) continue;
    const out = translateText(v);
    if (out !== null) { el.setAttribute(mark, out); el.setAttribute(a, out); }
  }
}
function walk(root: Node) {
  if (root.nodeType === Node.TEXT_NODE) { doText(root as Text); return; }
  if (root.nodeType !== Node.ELEMENT_NODE) return;
  doEl(root as Element);
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  for (let n = w.nextNode(); n; n = w.nextNode()) n.nodeType === Node.TEXT_NODE ? doText(n as Text) : doEl(n as Element);
}

let observer: MutationObserver | null = null;
/** Liga o tradutor de interface (não faz nada em português). */
export function startTranslator() {
  document.documentElement.lang = localeOf();
  if (current === 'pt' || observer) return;
  document.title = t(document.title);
  walk(document.body);
  observer = new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === 'characterData') doText(m.target as Text);
      else if (m.type === 'attributes') doEl(m.target as Element);
      else m.addedNodes.forEach(walk);
    }
  });
  observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: [...ATTRS] });
}

/** Troca o idioma: salva no aparelho e recarrega a interface já traduzida. */
export function setLang(l: Lang, reload = true) {
  try { localStorage.setItem(KEY, l); } catch { /* ignore */ }
  current = l;
  if (reload) window.location.reload();
}
