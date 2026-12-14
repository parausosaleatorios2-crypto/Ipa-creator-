# ORYON Studio

Plataforma SaaS de gestão audiovisual: clientes, contratos, pacotes, valores negociados, financeiro (mensal e semanal), agenda de gravações, produção e entregas, rotina da semana, lembretes com **push real** e relatórios. Funciona como **PWA instalável no iPhone** e está pronta para virar um **app nativo (.ipa)** com Capacitor.

> Identidade **Graphite & Lime** · monograma **OY** · interface em português.

## Stack

| Camada | Tecnologia |
|---|---|
| Frontend | React 18 + TypeScript + Vite + Tailwind CSS |
| Banco / Auth | Supabase (PostgreSQL + Supabase Auth + Row Level Security) |
| Regras de negócio | Funções e triggers SQL (cobranças, parcelas, histórico de preços, atividades) |
| Notificações | Web Push API + Service Worker · APNs no app nativo |
| Agendamento | `pg_cron` + `pg_net` → Edge Function `send-notifications` (a cada minuto) |
| PWA | `manifest.webmanifest` + `sw.js` (offline, push, clique abre a tarefa) |
| Nativo | Capacitor 7 (projeto Xcode em `ios/`) + workflow do GitHub que gera o IPA |

## Estrutura

```
src/
  pages/          Dashboard, Clientes, Cliente (abas), Agenda, Produção, Rotina,
                  Lembretes, Financeiro, Relatórios, Configurações, Pacotes, Notificações
  components/     UI (ui.tsx), Layout (menu lateral + barra inferior), Logo OY, gráficos, formulários
  lib/            supabase, finance (cálculos), routine (rotina sugerida), push, formatação
supabase/
  migrations/     001_schema.sql (tabelas, RLS, triggers) · 002_functions.sql (cobranças)
  functions/      send-notifications (Edge Function) · _shared/schedule.ts (regras de recorrência)
  cron.sql        agendamentos do servidor
public/           sw.js, manifest, ícones e telas de abertura do iPhone
ios/              projeto Xcode (Capacitor)
tests/            testes unitários (Vitest) e testes do banco (SQL)
docs/             INSTALACAO.md · IOS_IPA.md · TESTES.md
```

## Começando

```bash
npm install
cp .env.example .env      # preencha com os dados do seu Supabase
npm run dev               # http://localhost:5173
```

O passo a passo completo (Supabase, push, cron, publicação e instalação no iPhone) está em **[docs/INSTALACAO.md](docs/INSTALACAO.md)**. A versão nativa está em **[docs/IOS_IPA.md](docs/IOS_IPA.md)**.

## Scripts

| Comando | O que faz |
|---|---|
| `npm run dev` | servidor de desenvolvimento |
| `npm run build` | checagem de tipos + build de produção em `dist/` |
| `npm test` | testes unitários (cálculos financeiros, recorrência, rotina) |
| `npm run test:db` | aplica as migrações num PostgreSQL local e roda os testes do banco |
| `npm run icons` | regenera ícones/splash a partir do monograma OY |
| `npm run cap:sync` | build + sincroniza o projeto iOS |

## Segurança

- Só a chave **anon** (pública) vai para o frontend. A `service_role`, as chaves VAPID privadas, o `CRON_SECRET` e a chave APNs ficam apenas como segredos da Edge Function.
- Todas as tabelas usam **Row Level Security** (`user_id = auth.uid()`) e chaves estrangeiras compostas `(id, user_id)`, que impedem relacionar dados de usuários diferentes — a base já está pronta para múltiplos usuários.
- Histórico de preços e de atividades é gravado por triggers e é somente leitura para o app.
