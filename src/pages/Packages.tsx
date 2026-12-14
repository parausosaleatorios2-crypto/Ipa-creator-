import { useState } from 'react';
import { Plus, Pencil } from 'lucide-react';
import { supabase, must } from '@/lib/supabase';
import { useAsync, notifyDataChanged } from '@/hooks/useAsync';
import { money, WEEKDAYS_SHORT } from '@/lib/format';
import type { Package } from '@/lib/types';
import { Badge, Button, Card, DayPicker, Field, Input, Modal, MoneyInput, PageHeader, Spinner, Tabs, Textarea, Toggle, useToast } from '@/components/ui';
import { CaptureModal } from '@/components/forms/FinanceForms';

type Draft = Omit<Package, 'id' | 'sort_order'> & { id?: string };
const blank: Draft = { name: '', kind: 'mensal', base_price: 0, hourly_rate: null, capture_type: null, posts_per_week: 0, reels_per_week: 0, stories_per_day: 0, stories_weekdays: [1, 2, 3, 4, 5], description: '', active: true };

export default function Packages() {
  const { data, loading, reload } = useAsync(async () => must(await supabase.from('packages').select('*').order('sort_order')) as Package[], []);
  const [edit, setEdit] = useState<Draft | null>(null);
  const [capture, setCapture] = useState(false);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setEdit((s) => s && { ...s, [k]: v });

  async function save() {
    if (!edit || !edit.name.trim()) return toast('Informe o nome do pacote', 'error');
    setBusy(true);
    try {
      const { id, ...p } = edit;
      const payload = { ...p, name: p.name.trim(), description: p.description?.trim() || null, hourly_rate: p.kind === 'avulso' ? p.hourly_rate ?? 0 : null,
        capture_type: p.kind === 'avulso' ? p.capture_type ?? 'video' : null };
      if (id) must(await supabase.from('packages').update(payload).eq('id', id));
      else must(await supabase.from('packages').insert({ ...payload, sort_order: (data?.length ?? 0) + 1 }));
      toast('Pacote salvo · contratos existentes mantêm seus valores negociados'); notifyDataChanged(); setEdit(null); reload(true);
    } catch (e) { toast((e as Error).message, 'error'); } finally { setBusy(false); }
  }

  const monthly = data?.filter((p) => p.kind === 'mensal') ?? [];
  const avulsos = data?.filter((p) => p.kind === 'avulso') ?? [];

  return (
    <div>
      <PageHeader title="Pacotes e serviços" subtitle="Valores originais — cada cliente pode ter um valor negociado próprio"
        actions={<><Button variant="secondary" onClick={() => setCapture(true)}>Registrar captação avulsa</Button><Button onClick={() => setEdit({ ...blank })}><Plus className="h-4 w-4" /> Novo pacote</Button></>} />
      {loading && !data ? <Spinner /> : (
        <>
          <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-mist/45">Pacotes mensais</h2>
          <div className="mb-8 grid gap-3 md:grid-cols-3">
            {monthly.map((p) => (
              <Card key={p.id} className={p.active ? '' : 'opacity-50'}>
                <div className="flex items-start justify-between">
                  <div className="font-display text-lg font-bold uppercase tracking-wide text-white">{p.name}</div>
                  <button onClick={() => setEdit(p)} className="text-mist/45 hover:text-white"><Pencil className="h-4 w-4" /></button>
                </div>
                <div className="mt-1 font-display text-3xl font-semibold text-lime">{money(p.base_price)}<span className="text-sm font-normal text-mist/50">/mês</span></div>
                <ul className="mt-4 space-y-1.5 text-sm text-mist/80">
                  <li>• {p.posts_per_week} posts por semana</li>
                  <li>• {p.reels_per_week} vídeo{p.reels_per_week > 1 ? 's' : ''} (Reels) por semana</li>
                  <li>• {p.stories_per_day} stories por dia ({p.stories_weekdays.map((d) => WEEKDAYS_SHORT[d]).join(', ')})</li>
                </ul>
                {!p.active && <Badge className="mt-3">Inativo</Badge>}
              </Card>
            ))}
          </div>
          <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-mist/45">Captação avulsa</h2>
          <div className="grid gap-3 md:grid-cols-2">
            {avulsos.map((p) => (
              <Card key={p.id}>
                <div className="flex items-start justify-between">
                  <div className="font-medium text-white">{p.name}</div>
                  <button onClick={() => setEdit(p)} className="text-mist/45 hover:text-white"><Pencil className="h-4 w-4" /></button>
                </div>
                <div className="mt-1 font-display text-2xl font-semibold text-lime">{money(p.hourly_rate)}<span className="text-sm font-normal text-mist/50">/hora</span></div>
                <p className="mt-2 text-sm text-mist/65">{p.description}</p>
              </Card>
            ))}
          </div>
        </>
      )}

      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Editar pacote' : 'Novo pacote'}
        footer={<><Button variant="secondary" className="flex-1" onClick={() => setEdit(null)}>Cancelar</Button><Button className="flex-1" loading={busy} onClick={save}>Salvar</Button></>}>
        {edit && (
          <div className="space-y-4">
            {!edit.id && <Tabs value={edit.kind} onChange={(v) => set('kind', v)} items={[{ value: 'mensal', label: 'Pacote mensal' }, { value: 'avulso', label: 'Captação avulsa' }]} />}
            <Field label="Nome" required><Input value={edit.name} onChange={(e) => set('name', e.target.value)} /></Field>
            {edit.kind === 'mensal' ? (
              <>
                <Field label="Valor original (mensal)"><MoneyInput value={edit.base_price} onChange={(v) => set('base_price', Number(v || 0))} /></Field>
                <div className="grid grid-cols-3 gap-3">
                  <Field label="Posts/semana"><Input type="number" min={0} value={edit.posts_per_week} onChange={(e) => set('posts_per_week', +e.target.value)} /></Field>
                  <Field label="Reels/semana"><Input type="number" min={0} value={edit.reels_per_week} onChange={(e) => set('reels_per_week', +e.target.value)} /></Field>
                  <Field label="Stories/dia"><Input type="number" min={0} value={edit.stories_per_day} onChange={(e) => set('stories_per_day', +e.target.value)} /></Field>
                </div>
                <Field label="Dias de stories"><DayPicker value={edit.stories_weekdays} onChange={(v) => set('stories_weekdays', v)} /></Field>
              </>
            ) : (
              <>
                <Field label="Valor por hora"><MoneyInput value={edit.hourly_rate ?? 0} onChange={(v) => set('hourly_rate', Number(v || 0))} /></Field>
                <Tabs value={edit.capture_type ?? 'video'} onChange={(v) => set('capture_type', v)} items={[{ value: 'video', label: 'Somente vídeos' }, { value: 'video_foto', label: 'Vídeos e imagens' }]} />
              </>
            )}
            <Field label="Descrição" optional><Textarea rows={2} value={edit.description ?? ''} onChange={(e) => set('description', e.target.value)} /></Field>
            <Toggle checked={edit.active} onChange={(v) => set('active', v)} label={edit.active ? 'Disponível para novos contratos' : 'Inativo'} />
          </div>
        )}
      </Modal>
      <CaptureModal open={capture} onClose={() => setCapture(false)} />
    </div>
  );
}
