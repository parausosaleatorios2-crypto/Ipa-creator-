import { describe, expect, it } from 'vitest';
import { buildSchedule } from '../src/lib/localReminders';
import type { Reminder } from '../src/lib/types';

const r = (p: Partial<Reminder>): Reminder => ({ id: 'r' + Math.random().toString(36).slice(2), client_id: 'a', reminder_type: 'publicar_stories', title: 't', body: null,
  remind_time: '08:00:00', weekdays: [1, 2, 3, 4, 5], frequency: 'semanal', start_date: '2026-12-01', end_date: null, active: true, ...p });
const name = (id: string | null) => (id === 'a' ? 'Restaurante Sabor' : 'Clínica Bem-Estar');
const monday7am = new Date(2026, 11, 14, 7, 0); // segunda, 14/12/2026 07:00

describe('Notificações locais (iPhone)', () => {
  it('seg a sex às 08:00 → uma notificação por dia útil nas próximas 2 semanas', () => {
    const s = buildSchedule([r({})], name, monday7am);
    expect(s).toHaveLength(10);
    expect(s[0]).toMatchObject({ date: '2026-12-14', lines: ['📱 Stories · Restaurante Sabor'] });
    expect(s[0].at.getHours()).toBe(8);
  });
  it('agrupa clientes do mesmo dia e horário', () => {
    const s = buildSchedule([r({}), r({ client_id: 'b', reminder_type: 'publicar_reels' })], name, monday7am);
    expect(s[0].lines).toEqual(['📱 Stories · Restaurante Sabor', '🎬 Reels · Clínica Bem-Estar']);
  });
  it('postagem já marcada hoje não gera notificação', () => {
    const a = r({ id: 'A' }), b = r({ id: 'B', client_id: 'b' });
    const s = buildSchedule([a, b], name, monday7am, new Set(['A|2026-12-14']));
    expect(s[0].lines).toEqual(['📱 Stories · Clínica Bem-Estar']);
    const s2 = buildSchedule([a], name, monday7am, new Set(['A|2026-12-14']));
    expect(s2[0].date).toBe('2026-12-15');
  });
  it('não agenda horário que já passou', () => {
    expect(buildSchedule([r({})], name, new Date(2026, 11, 14, 9, 0))[0].date).toBe('2026-12-15');
  });
  it('ignora pausados e vencidos; respeita o limite do iOS', () => {
    expect(buildSchedule([r({ active: false }), r({ end_date: '2026-12-01' })], name, monday7am)).toHaveLength(0);
    const many = Array.from({ length: 12 }, (_, i) => r({ remind_time: `${String(6 + i).padStart(2, '0')}:00:00`, weekdays: [0, 1, 2, 3, 4, 5, 6] }));
    expect(buildSchedule(many, name, monday7am).length).toBe(60);
  });
});
