import { format, parseISO, startOfWeek, addDays } from 'date-fns';
import { ptBR, enUS, es } from 'date-fns/locale';
import { getLang } from './i18n';
export { money, moneyBRL } from './currency';
import type { ContentStatus, ContentType, InstallmentStatus, PaymentMethod, RecordingStatus, ReminderType } from './types';

const loc = () => ({ pt: ptBR, en: enUS, es }[getLang()]);
export const dateLocale = loc;
export const isEn = () => getLang() === 'en';
export const toNumber = (s: string) => Number(String(s).replace(/\./g, '').replace(',', '.')) || 0;

export const iso = (d: Date) => format(d, 'yyyy-MM-dd');
export const todayIso = () => iso(new Date());
export const d = (s: string) => parseISO(s);
const DATE_PATTERN: Record<string, string> = { 'dd/MM/yyyy': 'MM/dd/yyyy', 'dd/MM': 'MM/dd', 'dd/MM HH:mm': 'MM/dd h:mm a' };
export const fmtDate = (s: string | null | undefined, pattern = 'dd/MM/yyyy') =>
  (s ? format(parseISO(s), getLang() === 'en' ? (DATE_PATTERN[pattern] ?? pattern) : pattern, { locale: loc() }) : '—');
export const fmtLong = (s: string) => format(parseISO(s), getLang() === 'en' ? 'EEEE, MMMM d' : "EEEE, d 'de' MMMM", { locale: loc() });
export const fmtMonth = (s: string) => format(parseISO(s), getLang() === 'en' ? 'MMMM yyyy' : "MMMM 'de' yyyy", { locale: loc() });
export const hhmm = (t: string | null | undefined) => (t ? t.slice(0, 5) : '');
export const weekStart = (date = new Date()) => iso(startOfWeek(date, { weekStartsOn: 1 }));
export const weekDates = (ws: string) => Array.from({ length: 7 }, (_, i) => iso(addDays(parseISO(ws), i)));
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export const WEEKDAYS_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
export const WEEKDAYS_LONG = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];
/** weekday da rotina: 1=seg … 7=dom → rótulo */
export const routineDayLabel = (wd: number) => WEEKDAYS_LONG[wd % 7];

export const instagramUrl = (h: string) => `https://instagram.com/${h.replace(/^@/, '').replace(/^https?:\/\/(www\.)?instagram\.com\//, '').replace(/\/$/, '')}`;
export const normalizeInstagram = (h: string) => {
  const s = h.trim().replace(/^https?:\/\/(www\.)?instagram\.com\//, '').replace(/[/?].*$/, '');
  return s ? (s.startsWith('@') ? s : `@${s}`) : '';
};

export const INSTALLMENT_STATUS: Record<InstallmentStatus, { label: string; tone: Tone }> = {
  pago: { label: 'Pago', tone: 'lime' }, pendente: { label: 'Pendente', tone: 'neutral' },
  atrasado: { label: 'Atrasado', tone: 'red' }, parcial: { label: 'Parcial', tone: 'amber' },
};
export const PAYMENT_METHODS: Record<PaymentMethod, string> = { pix: 'Pix', dinheiro: 'Dinheiro', transferencia: 'Transferência', outro: 'Outro' };
export const RECORDING_STATUS: Record<RecordingStatus, { label: string; tone: Tone }> = {
  agendada: { label: 'Agendada', tone: 'neutral' }, confirmada: { label: 'Confirmada', tone: 'lime' },
  realizada: { label: 'Realizada', tone: 'blue' }, cancelada: { label: 'Cancelada', tone: 'red' },
};
export const CONTENT_TYPES: Record<ContentType, string> = { post: 'Post', reels: 'Reels', stories: 'Stories', outros: 'Outros' };
export const CONTENT_STATUS: Record<ContentStatus, { label: string; tone: Tone }> = {
  pendente: { label: 'Pendente', tone: 'neutral' }, em_producao: { label: 'Em produção', tone: 'blue' },
  em_edicao: { label: 'Em edição', tone: 'blue' }, aguardando_aprovacao: { label: 'Aguardando aprovação', tone: 'amber' },
  concluido: { label: 'Concluído', tone: 'lime' }, entregue: { label: 'Entregue', tone: 'lime' }, publicado: { label: 'Publicado', tone: 'lime' },
};
export const REMINDER_TYPES: Record<ReminderType, string> = {
  publicar_stories: 'Publicar Stories', publicar_reels: 'Publicar Reels', publicar_posts: 'Publicar posts',
  realizar_gravacao: 'Realizar gravação', editar_videos: 'Editar vídeos', entregar_materiais: 'Entregar materiais',
  cobrar_pagamentos: 'Cobrar pagamentos', conferir_pagamentos: 'Conferir pagamentos', conferir_publicacoes: 'Conferir publicações',
  personalizada: 'Tarefa personalizada',
};
export type Tone = 'lime' | 'neutral' | 'red' | 'amber' | 'blue';

/** Status simplificado da produção: A fazer → Pronto → Publicado */
export type SimpleStatus = 'afazer' | 'pronto' | 'publicado';
export const simpleStatus = (s: ContentStatus): SimpleStatus =>
  s === 'publicado' ? 'publicado' : s === 'concluido' || s === 'entregue' ? 'pronto' : 'afazer';
export const SIMPLE_STATUS: Record<SimpleStatus, { label: string; tone: Tone; db: ContentStatus; next?: ContentStatus }> = {
  afazer: { label: 'A fazer', tone: 'neutral', db: 'pendente', next: 'concluido' },
  pronto: { label: 'Pronto', tone: 'blue', db: 'concluido', next: 'publicado' },
  publicado: { label: 'Publicado', tone: 'lime', db: 'publicado' },
};
