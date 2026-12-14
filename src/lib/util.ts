export const pad = (n: number) => String(n).padStart(2, '0');
export const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parse = (s: string) => { const [y, m, d] = s.slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d, 12); };
export const today = () => iso(new Date());
export const addDays = (s: string, n: number) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
export const monthStart = (s = today()) => s.slice(0, 8) + '01';
export const addMonths = (s: string, n: number) => { const d = parse(monthStart(s)); d.setMonth(d.getMonth() + n); return iso(d); };
export const monday = (s = today()) => addDays(s, -((parse(s).getDay() + 6) % 7));
export const WD = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
export const WD_LONG = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];
export const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const fmtDate = (s?: string | null) => (s ? parse(s).toLocaleDateString('pt-BR') : '—');
export const fmtShort = (s: string) => `${s.slice(8, 10)}/${s.slice(5, 7)}`;
export const fmtMonth = (s: string) => `${MONTHS[+s.slice(5, 7) - 1]} de ${s.slice(0, 4)}`;
export const fmtStamp = (s: string) => new Date(s).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
export const hm = (t?: string | null) => (t ? t.slice(0, 5) : '');
export const money = (v: any) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
/** aceita "420", "420,50", "1.420,50" */
export const num = (v: any): number => {
  if (typeof v === 'number') return v;
  let s = String(v ?? '').replace(/[R$\s]/g, '');
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  return s === '' ? NaN : Number(s);
};
export const sum = <T,>(a: T[], f: (x: T) => any) => Math.round(a.reduce((t, x) => t + Number(f(x) || 0), 0) * 100) / 100;
export const by = <T,>(f: (x: T) => any) => (a: T, b: T) => (f(a) < f(b) ? -1 : f(a) > f(b) ? 1 : 0);

export const CONTENT_TYPES: Record<string, string> = { post: 'Post', reels: 'Reels', stories: 'Stories', outros: 'Outros' };
export const CONTENT_STATUS: Record<string, string> = {
  pendente: 'Pendente', producao: 'Em produção', edicao: 'Em edição', aprovacao: 'Aguardando aprovação',
  concluido: 'Concluído', entregue: 'Entregue', publicado: 'Publicado',
};
export const DONE = ['concluido', 'entregue', 'publicado'];
export const REC_STATUS: Record<string, string> = { agendada: 'Agendada', confirmada: 'Confirmada', realizada: 'Realizada', cancelada: 'Cancelada' };
export const PAY_STATUS: Record<string, string> = { pago: 'Pago', pendente: 'Pendente', atrasado: 'Atrasado', parcial: 'Parcialmente pago' };
export const METHODS: Record<string, string> = { pix: 'Pix', dinheiro: 'Dinheiro', transferencia: 'Transferência', outro: 'Outro' };
export const REMINDER_KINDS: Record<string, string> = {
  stories: 'Publicar Stories', reels: 'Publicar Reels', post: 'Publicar posts', gravacao: 'Fazer gravação',
  editar: 'Editar vídeos', entregar: 'Entregar materiais', cobrar: 'Cobrar pagamento', conferir: 'Conferir pagamentos', outro: 'Outra tarefa',
};
export const REPEATS: Record<string, string> = { nenhuma: 'Não repetir', diaria: 'Todos os dias', semanal: 'Semanal (dias escolhidos)', mensal: 'Mensal' };
/** dias sugeridos para N publicações por semana (1 = segunda) */
export const suggestDays = (n: number) => [[], [3], [2, 4], [1, 3, 5], [1, 2, 4, 5], [1, 2, 3, 4, 5], [1, 2, 3, 4, 5, 6], [0, 1, 2, 3, 4, 5, 6]][n] ?? [];
export const download = (name: string, text: string, type = 'application/json') => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
};
