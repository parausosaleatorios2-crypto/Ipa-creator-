# Instalação e publicação — ORYON Studio

Tempo estimado: 30–40 minutos. Você precisa de uma conta gratuita no **Supabase** e de uma hospedagem com HTTPS (**Vercel** ou **Netlify**, ambas gratuitas).

---

## 1. Criar o banco (Supabase)

1. Crie um projeto em **supabase.com** (região *South America (São Paulo)*).
2. Abra **SQL Editor** e rode, nesta ordem, o conteúdo de:
   - `supabase/migrations/20261214000001_schema.sql`
   - `supabase/migrations/20261214000002_functions.sql`
   - `supabase/migrations/20261214000003_fixes.sql`
3. Em **Authentication › URL Configuration**, coloque a URL do site publicado (passo 4) em *Site URL* e em *Redirect URLs*.
4. A migração `20261214000003_fixes.sql` confirma as contas automaticamente (o link de confirmação do e-mail não abre no app do iPhone).

Ao criar a conta no app, o banco já cadastra automaticamente seus **pacotes** (Essencial R$ 450, Profissional R$ 650, Completo R$ 800) e as **captações avulsas** (R$ 150/h vídeos · R$ 200/h vídeos e imagens).

## 2. Variáveis do app

Copie `.env.example` para `.env` e preencha (Supabase › **Settings › API**):

```
VITE_SUPABASE_URL=https://xxxx.supabase.co
VITE_SUPABASE_ANON_KEY=eyJ...          # chave "anon public"
VITE_VAPID_PUBLIC_KEY=...              # passo 3
```

## 3. Notificações push (Web Push)

1. Gere as chaves VAPID (uma vez):
   ```bash
   npx web-push generate-vapid-keys
   ```
2. Coloque a **Public Key** em `VITE_VAPID_PUBLIC_KEY`.
3. Instale a Supabase CLI e publique a Edge Function:
   ```bash
   npx supabase login
   npx supabase link --project-ref SEU_PROJECT_REF
   npx supabase secrets set \
     VAPID_PUBLIC_KEY="..." VAPID_PRIVATE_KEY="..." VAPID_SUBJECT="mailto:seu@email.com" \
     CRON_SECRET="$(openssl rand -hex 24)"
   npx supabase functions deploy send-notifications
   ```
   Guarde o valor do `CRON_SECRET` — ele é usado no passo seguinte.
4. Ative os agendamentos: abra `supabase/cron.sql`, troque os dois valores `<<< >>>` (URL do projeto e o `CRON_SECRET`) e rode no SQL Editor.
   - `pg_cron` chama a função **a cada minuto** → lembretes, gravações e vencimentos.
   - Todo dia ela também gera as **cobranças recorrentes** (sem duplicar).

Conferir: `select * from cron.job_run_details order by start_time desc limit 10;`

## 4. Publicar (HTTPS)

**Vercel** (recomendado): importe o repositório, framework *Vite*, adicione as 3 variáveis `VITE_*` em *Environment Variables* e faça o deploy. O `vercel.json` já trata as rotas e o cache do `sw.js`.

**Netlify**: build `npm run build`, pasta `dist`. Os arquivos `public/_redirects` e `public/_headers` já estão prontos.

## 5. Instalar no iPhone (PWA)

1. Abra o site no **Safari**.
2. Toque em **Compartilhar › Adicionar à Tela de Início**.
3. Abra a ORYON **pelo ícone** (tela cheia), faça login.
4. Vá em **Lembretes** (ou Configurações) › **Ativar notificações** › *Permitir*.
5. Toque em **Enviar teste** — a notificação chega mesmo com o app fechado.

> Requisitos da Apple para push em PWA: iOS/iPadOS **16.4 ou superior**, app **instalado na Tela de Início** e permissão concedida pelo usuário. No Safari comum (sem instalar) o iOS não entrega push.

## 6. Primeiros passos no app

1. **Clientes › Novo cliente** — só nome, responsável e Instagram (o resto é opcional). Abra *Já definir pacote e valor* para escolher o pacote e o **valor negociado**.
2. **Financeiro** — as cobranças do mês são geradas sozinhas (mensal = 1 parcela; semanal = uma por semana, inclusive meses com 5 semanas, sempre somando o valor contratado).
3. **Rotina da Semana › Gerar rotina sugerida** — monta as tarefas a partir dos pacotes.
4. **Lembretes › Criar a partir dos pacotes** — cria os avisos de stories/Reels/posts.

## Atualizações

Após mudar o código: `npm run build` e novo deploy. O Service Worker busca a versão nova automaticamente; ao alterar `sw.js`, incremente `VERSION` nele.

## Problemas comuns

| Sintoma | Solução |
|---|---|
| Tela "Configuração necessária" | `.env`/variáveis da hospedagem não preenchidas |
| "Enviar teste" falha | Edge Function não publicada ou segredos VAPID ausentes |
| Teste OK, mas lembretes não chegam | `cron.sql` não executado ou `CRON_SECRET` diferente |
| iPhone não mostra "Ativar notificações" | abra pelo ícone da Tela de Início, não pelo Safari |
| Notificação no horário errado | ajuste o fuso em Configurações › Horários padrão |
