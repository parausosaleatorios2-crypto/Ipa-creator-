export type ClientStatus = 'ativo' | 'inativo';
export type BillingFrequency = 'mensal' | 'semanal';
export type ContractStatus = 'ativo' | 'pausado' | 'encerrado';
export type PaymentMethod = 'pix' | 'dinheiro' | 'transferencia' | 'outro';
export type RecordingStatus = 'agendada' | 'confirmada' | 'realizada' | 'cancelada';
export type ContentType = 'post' | 'reels' | 'stories' | 'outros';
export type ContentStatus = 'pendente' | 'em_producao' | 'em_edicao' | 'aguardando_aprovacao' | 'concluido' | 'entregue' | 'publicado';
export type InstallmentStatus = 'pago' | 'pendente' | 'atrasado' | 'parcial';
export type ReminderType = 'publicar_stories' | 'publicar_reels' | 'publicar_posts' | 'realizar_gravacao' | 'editar_videos'
  | 'entregar_materiais' | 'cobrar_pagamentos' | 'conferir_pagamentos' | 'conferir_publicacoes' | 'personalizada';
export type Frequency = 'unica' | 'diaria' | 'semanal' | 'mensal';

export interface Profile {
  id: string; full_name: string | null; business_name: string; business_instagram: string | null; business_phone: string | null;
  pix_key: string | null; timezone: string; default_reminder_time: string; recording_notify_minutes: number;
  payment_notify_days: number; payment_notify_time: string; notify_recordings: boolean; notify_payments: boolean;
  default_due_day: number; default_due_weekday: number; week_starts_on: number; compact_mode: boolean;
}
export interface Package {
  id: string; name: string; kind: 'mensal' | 'avulso'; base_price: number; hourly_rate: number | null;
  capture_type: 'video' | 'video_foto' | null; posts_per_week: number; reels_per_week: number; stories_per_day: number;
  stories_weekdays: number[]; description: string | null; active: boolean; sort_order: number;
}
export interface Client {
  id: string; name: string; contact_name: string; instagram: string; phone: string | null; address: string | null;
  contract_start: string | null; notes: string | null; status: ClientStatus; archived_at: string | null; created_at: string;
}
export interface Contract {
  id: string; client_id: string; package_id: string | null; package_name: string; original_price: number; negotiated_price: number;
  posts_per_week: number; reels_per_week: number; stories_per_day: number; stories_weekdays: number[];
  billing_frequency: BillingFrequency; due_day: number; due_weekday: number; start_date: string; end_date: string | null;
  status: ContractStatus; notes: string | null; created_at: string;
}
export interface PriceHistory { id: string; contract_id: string; client_id: string; old_price: number | null; new_price: number; reason: string | null; changed_at: string }
export interface Invoice {
  id: string; client_id: string; contract_id: string | null; kind: 'mensal' | 'avulsa' | 'extra'; competence: string;
  description: string | null; base_amount: number; adjustment: number; adjustment_note: string | null; total: number; created_at: string;
}
export interface InstallmentRow {
  id: string; invoice_id: string; client_id: string; number: number; label: string | null; due_date: string; amount: number;
  notes: string | null; competence: string; invoice_kind: Invoice['kind']; contract_id: string | null; invoice_description: string | null;
  client_name: string; received: number; balance: number; last_paid_at: string | null; status: InstallmentStatus;
}
export interface Payment { id: string; installment_id: string; client_id: string; paid_at: string; amount: number; method: PaymentMethod; notes: string | null; created_at: string }
export interface Capture { id: string; client_id: string; capture_type: 'video' | 'video_foto'; hours: number; capture_date: string; hourly_rate: number; total: number; notes: string | null; invoice_id: string | null }
export interface Recording {
  id: string; client_id: string; contract_id: string | null; recording_date: string; start_time: string; end_time: string | null;
  recording_type: string; address: string | null; notes: string | null; status: RecordingStatus; remind_minutes_before: number | null;
  rescheduled_from: string | null;
}
export interface Delivery { id: string; client_id: string; title: string; due_date: string | null; delivered_at: string | null; status: 'pendente' | 'entregue'; link: string | null; notes: string | null; created_at: string }
export interface Content {
  id: string; client_id: string; delivery_id: string | null; content_type: ContentType; title: string | null; due_date: string | null;
  completed_at: string | null; status: ContentStatus; is_extra: boolean; quantity: number; notes: string | null; created_at: string;
}
export interface Task {
  id: string; client_id: string | null; title: string; week_start: string; weekday: number; position: number;
  priority: boolean; done: boolean; done_at: string | null; suggested: boolean;
}
export interface Reminder {
  id: string; client_id: string | null; reminder_type: ReminderType; title: string; body: string | null; remind_time: string;
  weekdays: number[]; frequency: Frequency; start_date: string; end_date: string | null; active: boolean;
}
export interface Notification {
  id: string; source: 'lembrete' | 'gravacao' | 'pagamento' | 'sistema'; ref_id: string | null; client_id: string | null;
  title: string; body: string | null; url: string | null; scheduled_for: string; sent_at: string | null;
  status: 'pendente' | 'enviada' | 'concluida' | 'adiada' | 'cancelada'; snoozed_until: string | null; read_at: string | null;
}
export interface Activity { id: number; client_id: string | null; entity: string; entity_id: string | null; action: string; summary: string | null; created_at: string; details: unknown }
