import { useEffect, useState } from 'react';
import { BellRing, BellOff, Smartphone } from 'lucide-react';
import { disablePush, enablePush, isIOS, pushState, sendTestPush, type PushState } from '@/lib/push';
import { Button, Card, useToast } from './ui';

/** Ativação das notificações push neste dispositivo. */
export function PushCard() {
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const refresh = () => pushState().then(setState).catch(() => setState('indisponivel'));
  useEffect(() => { refresh(); }, []);

  async function run(fn: () => Promise<unknown>, ok: string) {
    setBusy(true);
    try { const r = await fn(); toast(typeof r === 'string' ? r : ok); } catch (e) { toast((e as Error).message, 'error'); }
    finally { setBusy(false); refresh(); }
  }

  return (
    <Card className={state === 'ativo' ? '' : 'ring-lime/30'}>
      <div className="flex items-start gap-3">
        <div className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${state === 'ativo' ? 'bg-lime text-graphite' : 'bg-white/10 text-mist/70'}`}>
          {state === 'ativo' ? <BellRing className="h-5 w-5" /> : state === 'instalar' ? <Smartphone className="h-5 w-5" /> : <BellOff className="h-5 w-5" />}
        </div>
        <div className="flex-1">
          <div className="font-medium text-white">
            {state === 'ativo' ? 'Notificações ativas neste dispositivo' : state === 'instalar' ? 'Instale a ORYON na Tela de Início' : state === 'negado' ? 'Notificações bloqueadas' : 'Ative as notificações'}
          </div>
          <p className="mt-0.5 text-sm text-mist/60">
            {state === 'ativo' && 'Você receberá os lembretes mesmo com o app fechado.'}
            {state === 'inativo' && 'Receba avisos de stories, gravações e pagamentos mesmo com o app fechado.'}
            {state === 'negado' && (isIOS() ? 'Libere em Ajustes › Notificações › ORYON.' : 'Libere as notificações nas configurações do navegador para este site.')}
            {state === 'indisponivel' && 'Este navegador não suporta notificações push.'}
            {state === 'instalar' && 'No iPhone, o push só funciona com o app instalado: Safari › botão Compartilhar › “Adicionar à Tela de Início”. Depois abra pelo ícone e ative aqui.'}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {(state === 'inativo' || state === 'negado') && <Button loading={busy} onClick={() => run(enablePush, 'Notificações ativadas ✓')}>Ativar notificações</Button>}
            {state === 'ativo' && <>
              <Button variant="secondary" loading={busy} onClick={() => run(sendTestPush, 'Teste enviado')}>Enviar teste</Button>
              <Button variant="ghost" onClick={() => run(disablePush, 'Notificações desativadas neste dispositivo')}>Desativar</Button>
            </>}
          </div>
        </div>
      </div>
    </Card>
  );
}
