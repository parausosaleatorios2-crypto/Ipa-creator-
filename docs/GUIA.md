# Pauta · Guia de instalação

O código está pronto. Para funcionar de verdade faltam três coisas que só você pode fazer: criar o banco (Supabase), publicar o site e autorizar as notificações no iPhone. Dá para fazer tudo pelo navegador de um computador, sem usar terminal. Reserve cerca de 40 minutos.

Você vai precisar de dois arquivos:

- `pauta-site.zip`: o aplicativo já compilado, para publicar.
- `pauta-projeto.zip`: o código-fonte, com os scripts do banco (pasta `supabase/`).

Os nomes de botões nos painéis do Supabase e da Netlify podem mudar um pouco com o tempo.

---

## 1. Criar o banco de dados

1. Crie uma conta em https://supabase.com e um **projeto novo** (região São Paulo). Guarde a senha do banco.
2. Abra **SQL Editor › New query**, cole todo o conteúdo de `supabase/01_schema.sql` e clique em **Run**. Deve terminar sem erros.

Use um projeto vazio, só para o Pauta.

## 2. Gerar as chaves das notificações

1. Descompacte `pauta-site.zip` e abra `gerar-chaves.html` no navegador.
2. Clique em **Gerar chaves** e copie os três valores para um lugar seguro: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` e `CRON_SECRET`.

Gere uma única vez. Se trocar depois, será preciso reativar as notificações no iPhone.

## 3. Criar a função que envia as notificações

1. No Supabase: **Edge Functions › Deploy a new function › Via Editor**.
2. Nome: **push** (exatamente assim).
3. Apague o exemplo, cole o conteúdo de `supabase/functions/push/index.ts` e publique.
4. Nas configurações da função, **desligue a verificação de JWT** (“Verify JWT”). A função faz a própria verificação.
5. Em **Edge Functions › Secrets**, crie:

| Nome | Valor |
|---|---|
| `VAPID_PUBLIC_KEY` | a chave pública gerada |
| `VAPID_PRIVATE_KEY` | a chave privada gerada |
| `CRON_SECRET` | o segredo gerado |
| `VAPID_SUBJECT` | `mailto:seu-email@exemplo.com` (use o seu) |

## 4. Ligar o agendador

1. Abra `supabase/02_agendador.sql` e troque `https://SEU-PROJETO.supabase.co` pela URL do seu projeto e `COLE_AQUI_O_CRON_SECRET` pelo segredo.
2. Cole no **SQL Editor** e clique em **Run**.

A partir daí o servidor roda a cada minuto, com o app aberto ou fechado.

## 5. Preencher o `config.js`

Na pasta descompactada do site, abra `config.js` num editor de texto e preencha:

- `supabaseUrl`: a URL do projeto (botão **Connect** ou **Project Settings**).
- `supabaseKey`: a chave **publishable** (em **Settings › API Keys**). **Nunca use a chave secret.**
- `vapidPublicKey`: a chave pública VAPID.

## 6. Publicar o site

1. Acesse https://app.netlify.com/drop e arraste a **pasta** do site (já com o `config.js` preenchido).
2. Crie a conta grátis quando pedir, para o site ficar permanente. Anote o endereço (algo como `https://nome.netlify.app`).

Vercel ou Cloudflare Pages também servem. O endereço precisa ser HTTPS.

## 7. Criar o seu login

1. No Supabase, **Authentication › URL Configuration**: coloque o endereço do site em **Site URL** e também em **Redirect URLs**.
2. Em **Authentication › Sign In / Providers › Email**, desligue **Confirm email** (o e-mail padrão do Supabase é bem limitado).
3. Abra o site, clique em **Criar conta** e use uma senha forte.
4. Volte ao Supabase e **desligue “Allow new users to sign up”**. Assim ninguém mais cria conta.

## 8. Instalar no iPhone e ativar as notificações

Precisa de iOS 16.4 ou mais novo.

1. Abra o endereço no **Safari**.
2. Toque em **Compartilhar › Adicionar à Tela de Início**.
3. Abra o **Pauta pelo ícone** (não pelo Safari) e faça login.
4. **Mais › Configurações › Ativar notificações** e permita.
5. Toque em **Enviar teste**.
6. Teste real: crie um lembrete para daqui a 3 minutos, **feche o app** e espere.

### Se a notificação não chegar

- Confira **Ajustes do iPhone › Notificações › Pauta** e se algum modo Foco está ligado.
- No SQL Editor: `select title, created_at, sent_at, error from notifications order by created_at desc limit 10;`
  - Sem linhas: confira o passo 4 com `select status, return_message from cron.job_run_details order by start_time desc limit 5;`
  - Com linhas e `sent_at` vazio: veja os **Logs** da função `push`. Segredo diferente entre o passo 3 e o passo 4 é a causa mais comum (erro 401).

---

## Primeiros passos no app

1. **Clientes › Novo cliente**: escolha o pacote, ajuste o **Valor negociado**, a forma de pagamento e os dias de Posts, Reels e Stories.
2. **Lembretes › Criar lembrete**: por exemplo, Stories de segunda a sexta às 08:00.
3. **Rotina da Semana**: marque o que for fazendo. Em **Tarefa**, marque “Repetir toda semana” para tarefas fixas.

## Como o app decide algumas coisas

| Situação | Comportamento |
|---|---|
| Mês com 5 semanas (cobrança semanal) | Padrão: divide o valor mensal pelas 5 datas. Dá para escolher “Sempre 4 parcelas” ou definir cada valor. |
| Parcela paga em parte e já vencida | Aparece como **Atrasado**, mostrando quanto já foi pago. |
| Mensalidades | Geradas quando o mês começa, sem duplicar. Escolha “Gerar cobranças a partir de” para lançar meses anteriores. |
| Mudança de preço | Atualiza o mês atual só se não houver pagamento. O preço do pacote nunca muda. |
| Conteúdos do pacote | Criados a partir do dia em que o contrato é cadastrado (nada retroativo). |
| Lembrete de Stories, Reels ou Post | Concluir o lembrete conclui o conteúdo do dia. Se o conteúdo já estiver publicado, não há aviso. |
| Avisos de pagamento | 3 dias antes (ajustável), no dia e no dia seguinte ao vencimento. |
| Botões na notificação | **No iPhone, o sistema não mostra Concluir/Adiar na própria notificação.** Toque nela e os botões aparecem na tela da tarefa. |

## Backup e custos

- Em **Configurações › Baixar backup** você salva tudo em um arquivo. Faça isso toda semana: o plano grátis do Supabase **não tem backup automático** (o Pro, a partir de US$ 25/mês, tem).
- O projeto grátis é pausado após cerca de 1 semana de pouca atividade. Usar o app todo dia costuma evitar; se pausar, reative no painel do Supabase.

---

## Versão nativa para iPhone (IPA)

**Não há um IPA neste pacote.** Gerar um exige um Mac com Xcode e a sua assinatura da Apple. A PWA acima já atende o uso diário; faça esta parte só se precisar do app nativo.

Requisitos: Mac com Xcode atualizado, Node.js 22 ou mais novo e **Apple Developer Program** (US$ 99/ano, necessário para notificações push).

```bash
# dentro da pasta do projeto, com public/config.js preenchido
npm install
npm install @capacitor/core@8 @capacitor/ios@8 @capacitor/push-notifications@8
npm install -D @capacitor/cli@8 @capacitor/assets
npm run ios:add        # cria a pasta ios/ (projeto Xcode)
npm run ios:assets     # ícone e splash a partir de ios-assets/
npm run ios:sync
npm run ios:open
```

No Xcode:

1. Selecione o alvo **App › Signing & Capabilities**, escolha seu **Team** e um Bundle Identifier único (se mudar `br.com.pauta.app`, mude também em `capacitor.config.json`).
2. **+ Capability › Push Notifications**.
3. Em `ios/App/App/AppDelegate.swift`, dentro da classe, adicione:

```swift
func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
  NotificationCenter.default.post(name: .capacitorDidRegisterForRemoteNotifications, object: deviceToken)
}
func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
  NotificationCenter.default.post(name: .capacitorDidFailToRegisterForRemoteNotifications, object: error)
}
```

**Notificações nativas (APNs).** No portal da Apple, crie uma **Key** com APNs, baixe o `.p8` e adicione aos segredos da função `push`: `APNS_KEY` (conteúdo do arquivo), `APNS_KEY_ID`, `APNS_TEAM_ID`, `APNS_TOPIC` (o Bundle Identifier) e, só em testes feitos direto pelo Xcode, `APNS_SANDBOX=true`.

**Gerar o IPA e instalar:**

1. No Xcode, escolha **Any iOS Device** e **Product › Archive**.
2. No Organizer, **Distribute App**:
   - **TestFlight** (mais simples): envia ao App Store Connect; instale pelo app TestFlight. Cada versão vale 90 dias.
   - **Ad Hoc / Release Testing**: exporta o `.ipa` assinado para os aparelhos cujo UDID você registrou. Instale pelo Apple Configurator ou pelo Xcode (**Window › Devices and Simulators**).

Para só testar no seu aparelho, basta conectar o iPhone e clicar em **Run**. Com conta gratuita o app expira em 7 dias e não recebe push.

---

## O que foi testado e o que não foi

Testado aqui com PostgreSQL 16 real, o aplicativo em Chromium (computador e tela de celular) e um **servidor local que imita a API do Supabase**: 44 verificações de regras no banco e 41 passos no navegador.

| # | Item | Situação |
|---|---|---|
| 1–2 | Cadastro, edição, arquivamento e exclusão | Testado |
| 3 | Três pacotes | Essencial e Profissional testados na tela; Completo está cadastrado, sem teste próprio |
| 4–6 | Captação avulsa, valor por cliente, histórico | Testado |
| 7–11 | Pagamento mensal, semanal, parcial, marcação e cálculos | Testado |
| 12 | Cobranças automáticas, meses de 4 e 5 semanas, sem duplicar | Testado no banco |
| 13 | Agendar, confirmar, reagendar, cancelar | Testado |
| 14–15 | Conteúdos e entregas | Testado |
| 16–17 | Lembretes e recorrência | Testado |
| 18 | Notificação com o app fechado | Testado só no nosso lado: fila, criptografia, assinatura e exibição no Chromium. **A entrega pela Apple a um iPhone não foi testada** |
| 19 | Rotina semanal | Testado |
| 20 | Sincronização | Testado com dois navegadores, no servidor local |
| 21 | Instalação no iPhone | **Não testado** (preparado: manifesto, ícones, splash) |
| 22 | Versão IPA | **Não testado**: configuração e instruções prontas; o projeto Xcode é criado no seu Mac |

Também não foram testados num projeto Supabase real: os scripts SQL (inclusive o agendador), a função `push` no ambiente Deno, o login com os e-mails deles e o envio APNs. Se algum passo der erro, copie a mensagem e me mande.

## Para quem for mexer no código

- `src/` telas (React + TypeScript + Tailwind) · `supabase/` banco e função · `tests/` testes.
- `npm install && npm run build` gera `dist/`. Preencha `public/config.js` antes, senão o build leva os valores de exemplo.
- `sh tests/run.sh` roda os testes (requer PostgreSQL 16, `tsx`, Playwright e Python com `cryptography`).
- Para atualizar o site, publique a nova pasta `dist/`. O app instalado se atualiza ao ser reaberto.
