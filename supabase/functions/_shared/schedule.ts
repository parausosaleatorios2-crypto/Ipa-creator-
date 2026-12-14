// Lógica pura de agendamento — usada pelo app (pré-visualização) e pela
// Edge Function que dispara as notificações. Sem dependências externas.

export type Frequency = 'unica' | 'diaria' | 'semanal' | 'mensal';

export interface ReminderRule {
  remind_time: string;      // 'HH:MM' ou 'HH:MM:SS'
  weekdays: number[];       // 0=dom … 6=sáb
  frequency: Frequency;
  start_date: string;       // 'YYYY-MM-DD'
  end_date: string | null;
  active: boolean;
}

/** Data/hora "de parede" num fuso (ex.: America/Sao_Paulo). */
export interface LocalNow { date: string; time: string; weekday: number; minutes: number }

export function localNow(tz: string, at: Date = new Date()): LocalNow {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'short',
  }).formatToParts(at);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  const wd = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(get('weekday'));
  const hh = get('hour'), mm = get('minute');
  return { date: `${get('year')}-${get('month')}-${get('day')}`, time: `${hh}:${mm}`, weekday: wd, minutes: +hh * 60 + +mm };
}

export const toMinutes = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + (m || 0); };

/** A regra ocorre nesta data local? */
export function occursOn(rule: ReminderRule, date: string, weekday: number): boolean {
  if (!rule.active) return false;
  if (date < rule.start_date) return false;
  if (rule.end_date && date > rule.end_date) return false;
  switch (rule.frequency) {
    case 'unica': return date === rule.start_date;
    case 'diaria': return true;
    case 'semanal': return rule.weekdays.includes(weekday);
    case 'mensal': {
      const day = +rule.start_date.slice(8, 10);
      const [y, m] = date.split('-').map(Number);
      const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
      return +date.slice(8, 10) === Math.min(day, last);
    }
  }
}

/**
 * Deve disparar agora? Considera uma janela (padrão 15 min) para tolerar
 * atrasos do cron; a deduplicação é feita pelo banco (índice único).
 */
export function isDueNow(rule: ReminderRule, now: LocalNow, windowMin = 15): boolean {
  if (!occursOn(rule, now.date, now.weekday)) return false;
  const t = toMinutes(rule.remind_time);
  return now.minutes >= t && now.minutes - t < windowMin;
}

/** Converte data+hora locais de um fuso para um instante UTC (ISO). */
export function zonedToUtcIso(date: string, time: string, tz: string): string {
  const [y, mo, d] = date.split('-').map(Number);
  const [h, mi] = time.split(':').map(Number);
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  // diferença entre o "relógio" do fuso nesse instante e UTC
  const ln = localNow(tz, new Date(guess));
  const [ly, lmo, ld] = ln.date.split('-').map(Number);
  const asUtc = Date.UTC(ly, lmo - 1, ld, Math.floor(ln.minutes / 60), ln.minutes % 60);
  return new Date(guess - (asUtc - guess)).toISOString();
}

/** Próximas ocorrências (para pré-visualização no app). */
export function nextOccurrences(rule: ReminderRule, fromDate: string, count = 5, maxDays = 400): string[] {
  const out: string[] = [];
  const [y, m, d] = fromDate.split('-').map(Number);
  for (let i = 0; i < maxDays && out.length < count; i++) {
    const dt = new Date(Date.UTC(y, m - 1, d + i));
    const iso = dt.toISOString().slice(0, 10);
    if (occursOn(rule, iso, dt.getUTCDay())) out.push(`${iso} ${rule.remind_time.slice(0, 5)}`);
  }
  return out;
}
