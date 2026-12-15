import { describe, expect, it } from 'vitest';
import { buildSchedule } from '../src/lib/localReminders';
import type { Reminder } from '../src/lib/types';

const r = (p: Partial<Reminder>): Reminder => ({ id: Math.random().toString(), client_id: 'a', reminder_type: 'publicar_stories', title: 't', body: null,
  remind_time: '08:00:00', weekdays: [1, 2, 3, 4, 5], frequency: 'semanal', start_date: '2026-12-01', end_date: null, active: true, ...p });
const name = (id: string | null) => (id === 'a' ? 'Restaurante Sabor' : 'Clínica Bem-Estar');

describe('Notificações locais (iPhone)', () => {
  it('seg a sex às 08:00 → 5 agendamentos semanais', () => {
    const s = buildSchedule([r({})], name, '2026-12-15');
    expect(s.map((x) => x.weekday)).toEqual([1, 2, 3, 4, 5]);
    expect(s[0]).toMatchObject({ hour: 8, minute: 0, lines: ['📱 Stories · Restaurante Sabor'] });
  });
  it('agrupa lembretes do mesmo dia e horário numa notificação', () => {
    const s = buildSchedule([r({}), r({ client_id: 'b', reminder_type: 'publicar_reels' })], name, '2026-12-15');
    expect(s).toHaveLength(5);
    expect(s[0].lines).toEqual(['📱 Stories · Restaurante Sabor', '🎬 Reels · Clínica Bem-Estar']);
  });
  it('ignora pausados e vencidos', () => {
    expect(buildSchedule([r({ active: false }), r({ end_date: '2026-12-01' })], name, '2026-12-15')).toHaveLength(0);
  });
  it('nunca passa do limite do iOS', () => {
    const many = Array.from({ length: 30 }, (_, i) => r({ remind_time: `${String(6 + (i % 14)).padStart(2, '0')}:${i % 2 ? '30' : '00'}:00`, weekdays: [0, 1, 2, 3, 4, 5, 6] }));
    expect(buildSchedule(many, name, '2026-12-15').length).toBeLessThanOrEqual(60);
  });
});
