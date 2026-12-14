import { describe, expect, it } from 'vitest';
import { isDueNow, localNow, nextOccurrences, occursOn, zonedToUtcIso, type ReminderRule } from '../supabase/functions/_shared/schedule';

const stories: ReminderRule = { remind_time: '08:00:00', weekdays: [1, 2, 3, 4, 5], frequency: 'semanal', start_date: '2026-12-01', end_date: null, active: true };

describe('Lembretes recorrentes', () => {
  it('seg a sex às 08:00 dispara na segunda', () => expect(isDueNow(stories, { date: '2026-12-14', time: '08:03', weekday: 1, minutes: 483 })).toBe(true));
  it('não dispara no sábado', () => expect(occursOn(stories, '2026-12-19', 6)).toBe(false));
  it('não dispara antes do horário', () => expect(isDueNow(stories, { date: '2026-12-14', time: '07:59', weekday: 1, minutes: 479 })).toBe(false));
  it('janela de 15 min tolera atraso do cron', () => expect(isDueNow(stories, { date: '2026-12-14', time: '08:20', weekday: 1, minutes: 500 })).toBe(false));
  it('respeita data de término', () => expect(occursOn({ ...stories, end_date: '2026-12-10' }, '2026-12-14', 1)).toBe(false));
  it('desativado não dispara', () => expect(occursOn({ ...stories, active: false }, '2026-12-14', 1)).toBe(false));
  it('única só na data', () => {
    const u: ReminderRule = { ...stories, frequency: 'unica', start_date: '2026-12-15' };
    expect(occursOn(u, '2026-12-15', 2)).toBe(true); expect(occursOn(u, '2026-12-16', 3)).toBe(false);
  });
  it('mensal no dia 31 cai no último dia do mês curto', () => {
    const m: ReminderRule = { ...stories, frequency: 'mensal', start_date: '2026-01-31' };
    expect(occursOn(m, '2027-02-28', 0)).toBe(true);
  });
  it('próximas ocorrências', () => expect(nextOccurrences(stories, '2026-12-18', 3)).toEqual(['2026-12-18 08:00', '2026-12-21 08:00', '2026-12-22 08:00']));
});

describe('Fuso horário', () => {
  it('08:00 em São Paulo = 11:00 UTC', () => expect(zonedToUtcIso('2026-12-14', '08:00', 'America/Sao_Paulo')).toBe('2026-12-14T11:00:00.000Z'));
  it('hora local a partir de UTC', () => {
    const n = localNow('America/Sao_Paulo', new Date('2026-12-14T17:30:00Z'));
    expect(n).toMatchObject({ date: '2026-12-14', time: '14:30', weekday: 1 });
  });
});
