import { Logo } from '@/components/Logo';
import { Card } from '@/components/ui';

/** Exibida apenas se o .env do Supabase não foi configurado. */
export default function Setup() {
  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center gap-6 p-6">
      <Logo />
      <Card title="Configuração necessária">
        <p className="text-sm text-mist/70">A ORYON Studio precisa do seu projeto Supabase para salvar os dados na nuvem.</p>
        <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm text-mist/80">
          <li>Crie um projeto em supabase.com e rode os arquivos de <code className="text-lime">supabase/migrations</code> no SQL Editor.</li>
          <li>Copie <code className="text-lime">.env.example</code> para <code className="text-lime">.env</code> e preencha <code>VITE_SUPABASE_URL</code> e <code>VITE_SUPABASE_ANON_KEY</code>.</li>
          <li>Rode <code className="text-lime">npm run build</code> e publique novamente.</li>
        </ol>
        <p className="mt-4 text-xs text-mist/45">O passo a passo completo está em docs/INSTALACAO.md.</p>
      </Card>
    </div>
  );
}
