# Testes — ORYON Studio

Três camadas de verificação:

1. **Banco** (`npm run test:db`): aplica as migrações reais num PostgreSQL 16 local com um simulador mínimo do Supabase (papéis `anon`/`authenticated`, `auth.uid()`) e verifica as regras de negócio, inclusive o RLS. **42 verificações.**
2. **Unitários** (`npm test`, Vitest): cálculos financeiros, recorrência dos lembretes, fuso horário e rotina sugerida. **31 testes.**
3. **Build** (`npm run build`): checagem de tipos TypeScript (strict) + build de produção. A Edge Function é checada com `deno check`.

Resultado na entrega: todas as verificações automáticas passaram. Além disso, as telas foram abertas num Chromium (celular 393 px e computador 1440 px) com dados de exemplo, sem erros no console.

## Matriz dos 26 testes obrigatórios

| # | Teste | Como foi verificado | Status |
|---|---|---|---|
| 1 | Cadastro de clientes | DB: insert só com 3 campos · navegador: formulário envia o POST | ✅ automático |
| 2 | Edição de clientes | DB: update de telefone/observações | ✅ automático |
| 3 | Validação dos 3 obrigatórios | DB: `check` rejeita nome/Instagram vazios · UI: mensagens por campo | ✅ automático |
| 4 | Salvar com opcionais vazios | DB + navegador (payload com `null`) | ✅ automático |
| 5 | Cadastro de pacotes | DB: 5 pacotes padrão com valores corretos | ✅ automático |
| 6 | Captação avulsa | DB: 3 h × R$ 150 = R$ 450; edição recalcula (2,5 h × R$ 200 = R$ 500) | ✅ automático |
| 7 | Valores negociados | DB: contrato R$ 420 não altera o pacote (R$ 450); cobrança usa R$ 420 | ✅ automático |
| 8 | Histórico de preços | DB: valor inicial, valor anterior, motivo e data | ✅ automático |
| 9 | Pagamentos mensais | DB: 1 parcela no dia configurado; "marcar como pago" zera o saldo | ✅ automático |
| 10 | Pagamentos semanais | DB + unit: R$ 420 → 4 × R$ 105 (dez/2026) | ✅ automático |
| 11 | Pagamentos parciais | DB: R$ 50 de R$ 84 → "parcial", saldo R$ 34; bloqueia valor acima do saldo | ✅ automático |
| 12 | Registro de pagamentos | DB: data, valor, forma e observações | ✅ automático |
| 13 | Cobranças recorrentes | DB: gerar 2× o mesmo mês não duplica; mês de 5 semanas soma R$ 420 | ✅ automático |
| 14 | Cálculos financeiros | Unit: previsto × recebido × pendente × atrasado; por cliente e por pacote; nunca "atrasado" antes do vencimento | ✅ automático |
| 15 | Agendamento de gravações | DB: insert + validação de término > início | ✅ automático |
| 16 | Reagendamento | DB: troca de data registra "reagendado" no histórico | ✅ automático |
| 17 | Controle de produção | DB: data de conclusão automática · unit: "Posts 2 de 2 · Reels 1 de 1 · Stories 8 de 15" | ✅ automático |
| 18 | Entregas | DB: entrega pendente → entregue | ✅ automático |
| 19 | Lembretes | DB: lembrete recorrente salvo · unit: seg–sex 08:00, término, desativado | ✅ automático |
| 20 | Notificações recorrentes | Unit: regra dispara na janela certa e no fuso de São Paulo; deduplicação por índice único | ✅ lógica · ☐ envio real no seu Supabase |
| 21 | Notificações com app fechado | Service Worker (`push` + `notificationclick`) e Edge Function prontos | ☐ manual no iPhone (passo 5 da instalação) |
| 22 | Rotina semanal | Unit: stories seg–sex, posts/Reels distribuídos, gravações da semana | ✅ automático |
| 23 | Sincronização dos dados | DB/RLS: isolamento por usuário; app recarrega ao voltar para a tela | ✅ automático · ☐ 2 aparelhos |
| 24 | Instalação PWA | Manifest, ícones, splash iOS, `apple-mobile-web-app-*` | ☐ manual no Safari |
| 25 | Preparação para IPA | Projeto Xcode gerado, push nativo configurado, workflow de build | ☐ compilar no Mac/GitHub |
| 26 | Responsividade | Capturas em 393 px e 1440 px (menu lateral × barra inferior) | ✅ verificado |

Os itens marcados ☐ dependem do seu Supabase, do seu iPhone ou de um Mac/conta Apple. São etapas que não podem ser feitas fora desses ambientes.

## Roteiro manual (5 minutos, no iPhone)

1. Instale pela Tela de Início, faça login e toque em **Ativar notificações** › **Enviar teste**. A notificação deve chegar.
2. Crie um lembrete para daqui a 2 minutos e **feche o app**. Ele deve chegar no horário.
3. Toque na notificação. Deve abrir a tela da tarefa. Teste **Adiar 15 min** e depois **Concluir**.
4. Cadastre um cliente com pacote **semanal**. Em Financeiro devem aparecer 4 ou 5 parcelas que somam o valor negociado.
5. Abra o app no computador com a mesma conta. Os dados devem ser os mesmos.

## Rodando os testes do banco

Precisa de PostgreSQL 15+ local, rodando com socket em `/tmp/pg` na porta 5433 (ajuste com `PGHOST`/`PGPORT`):

```bash
npm run test:db
```
