// Sugestão automática da rotina semanal a partir dos pacotes contratados.
import type { Contract, Recording } from './types';

/** Dias (1=seg … 7=dom) em que distribuir N entregas na semana. */
export function spreadDays(n: number): number[] {
  const table: Record<number, number[]> = { 0: [], 1: [3], 2: [2, 4], 3: [1, 3, 5], 4: [1, 2, 4, 5], 5: [1, 2, 3, 4, 5], 6: [1, 2, 3, 4, 5, 6], 7: [1, 2, 3, 4, 5, 6, 7] };
  return table[Math.min(Math.max(0, Math.floor(n)), 7)];
}

export interface SuggestedTask { client_id: string; weekday: number; title: string; priority?: boolean }

/** jsWeekday (0=dom) → dia da rotina (1=seg … 7=dom) */
export const toRoutineDay = (js: number) => (js === 0 ? 7 : js);

export function suggestWeek(contracts: Contract[], recordings: Pick<Recording, 'client_id' | 'recording_date' | 'start_time' | 'status'>[], weekStart: string): SuggestedTask[] {
  const out: SuggestedTask[] = [];
  const ws = new Date(weekStart + 'T00:00:00Z');
  for (const c of contracts.filter((c) => c.status === 'ativo')) {
    const id = c.client_id;
    out.push({ client_id: id, weekday: 1, title: 'Produzir conteúdo da semana', priority: true });
    out.push({ client_id: id, weekday: 1, title: 'Conferir materiais pendentes' });
    if (c.stories_per_day > 0) {
      for (const js of c.stories_weekdays) out.push({ client_id: id, weekday: toRoutineDay(js), title: `Publicar ${c.stories_per_day} Stories` });
    }
    const posts = spreadDays(c.posts_per_week);
    posts.forEach((wd) => {
      out.push({ client_id: id, weekday: wd, title: 'Publicar post' });
      if (wd > 1) out.push({ client_id: id, weekday: wd - 1, title: 'Produzir post' });
    });
    spreadDays(c.reels_per_week).forEach((wd) => {
      out.push({ client_id: id, weekday: wd, title: 'Publicar Reels', priority: true });
      if (wd > 1) out.push({ client_id: id, weekday: wd - 1, title: 'Editar Reels' });
    });
  }
  for (const r of recordings.filter((r) => r.status !== 'cancelada' && r.status !== 'realizada')) {
    const diff = Math.round((new Date(r.recording_date + 'T00:00:00Z').getTime() - ws.getTime()) / 86400000);
    if (diff >= 0 && diff < 7) out.push({ client_id: r.client_id, weekday: diff + 1, title: `Gravação às ${r.start_time.slice(0, 5)}`, priority: true });
  }
  // remove duplicados (mesmo cliente, dia e título)
  const seen = new Set<string>();
  return out.filter((t) => { const k = `${t.client_id}|${t.weekday}|${t.title}`; if (seen.has(k)) return false; seen.add(k); return true; });
}

/** Meta do pacote numa semana: posts, reels, stories */
export function weeklyTargets(c: Pick<Contract, 'posts_per_week' | 'reels_per_week' | 'stories_per_day' | 'stories_weekdays'>) {
  return { post: c.posts_per_week, reels: c.reels_per_week, stories: c.stories_per_day * c.stories_weekdays.length };
}

/** Progresso da semana de um cliente: concluídos x meta do pacote. */
export function weeklyProgress(
  contents: { content_type: string; status: string; quantity: number; due_date: string | null; completed_at: string | null; is_extra: boolean }[],
  contract: Pick<Contract, 'posts_per_week' | 'reels_per_week' | 'stories_per_day' | 'stories_weekdays'> | null,
  weekStart: string,
) {
  const end = new Date(new Date(weekStart + 'T00:00:00Z').getTime() + 6 * 86400000).toISOString().slice(0, 10);
  const inWeek = (c: { due_date: string | null; completed_at: string | null }) => {
    const ref = c.due_date ?? c.completed_at; return !!ref && ref >= weekStart && ref <= end;
  };
  const done = new Set(['concluido', 'entregue', 'publicado']);
  const week = contents.filter(inWeek);
  const count = (type: string, onlyPublished = false) =>
    week.filter((c) => c.content_type === type && (onlyPublished ? c.status === 'publicado' : done.has(c.status))).reduce((s, c) => s + c.quantity, 0);
  const t = contract ? weeklyTargets(contract) : { post: 0, reels: 0, stories: 0 };
  return {
    post: { done: count('post'), target: t.post },
    reels: { done: count('reels'), target: t.reels },
    stories: { done: count('stories', true), target: t.stories },
    extras: week.filter((c) => c.is_extra).length,
  };
}
