import { describe, expect, it } from 'vitest';
import { spreadDays, suggestWeek, weeklyProgress } from '../src/lib/routine';
import type { Contract } from '../src/lib/types';

const essencial = { id: 'c1', client_id: 'restaurante', status: 'ativo', posts_per_week: 2, reels_per_week: 1, stories_per_day: 3, stories_weekdays: [1, 2, 3, 4, 5] } as Contract;

describe('Rotina sugerida', () => {
  it('distribui entregas na semana', () => { expect(spreadDays(2)).toEqual([2, 4]); expect(spreadDays(3)).toEqual([1, 3, 5]); });
  it('gera stories de segunda a sexta', () => {
    const t = suggestWeek([essencial], [], '2026-12-14');
    expect(t.filter((x) => x.title === 'Publicar 3 Stories').map((x) => x.weekday)).toEqual([1, 2, 3, 4, 5]);
    expect(t.filter((x) => x.title === 'Publicar post')).toHaveLength(2);
    expect(t.filter((x) => x.title === 'Publicar Reels')).toHaveLength(1);
    expect(t.some((x) => x.weekday === 1 && x.title === 'Produzir conteúdo da semana')).toBe(true);
  });
  it('inclui gravações da semana', () => {
    const t = suggestWeek([], [{ client_id: 'restaurante', recording_date: '2026-12-16', start_time: '14:00:00', status: 'agendada' }], '2026-12-14');
    expect(t).toEqual([{ client_id: 'restaurante', weekday: 3, title: 'Gravação às 14:00', priority: true }]);
  });
});

describe('Progresso de produção', () => {
  it('Restaurante Sabor | Essencial: posts 2/2, reels 1/1, stories 8/15', () => {
    const p = weeklyProgress([
      { content_type: 'post', status: 'concluido', quantity: 1, due_date: '2026-12-15', completed_at: null, is_extra: false },
      { content_type: 'post', status: 'publicado', quantity: 1, due_date: '2026-12-17', completed_at: null, is_extra: false },
      { content_type: 'reels', status: 'entregue', quantity: 1, due_date: '2026-12-16', completed_at: null, is_extra: false },
      { content_type: 'stories', status: 'publicado', quantity: 3, due_date: '2026-12-14', completed_at: null, is_extra: false },
      { content_type: 'stories', status: 'publicado', quantity: 3, due_date: '2026-12-15', completed_at: null, is_extra: false },
      { content_type: 'stories', status: 'publicado', quantity: 2, due_date: '2026-12-16', completed_at: null, is_extra: false },
      { content_type: 'stories', status: 'pendente', quantity: 3, due_date: '2026-12-17', completed_at: null, is_extra: false },
    ], essencial, '2026-12-14');
    expect(p.post).toEqual({ done: 2, target: 2 });
    expect(p.reels).toEqual({ done: 1, target: 1 });
    expect(p.stories).toEqual({ done: 8, target: 15 });
  });
});
