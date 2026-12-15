# Versão nativa iOS (.ipa) — ORYON Studio

O projeto já contém o app iOS gerado pelo **Capacitor 7** em `ios/`:

- Bundle ID **`studio.oryon.app`**, nome na tela inicial **ORYON**
- Ícone 1024 px e splash Graphite & Lime com o monograma OY
- Push nativo (APNs): plugin `@capacitor/push-notifications`, `AppDelegate` já repassa o token, `App.entitlements` com `aps-environment`, `UIBackgroundModes › remote-notification`
- Status bar clara, splash screen, abertura em tela cheia

> **Importante — o que não dá para fazer sem a Apple:** um `.ipa` só instala num iPhone se for **assinado** com um certificado da Apple. Isso exige um **Mac com Xcode** (ou o Mac na nuvem do GitHub Actions) e um **Apple ID**. Por isso não há um `.ipa` pronto anexado: ele precisa ser assinado com a *sua* conta.

## Qual caminho escolher

| | Apple ID gratuito | Apple Developer (US$ 99/ano) |
|---|---|---|
| Instalar no seu iPhone | ✅ (Sideloadly/AltStore ou Xcode) | ✅ |
| Validade da instalação | 7 dias (reinstalar) | 1 ano (ad-hoc) / TestFlight |
| **Lembretes de postagem (notificações locais)** | ✅ agendados no próprio iPhone | ✅ |
| Push vindo do servidor (APNs) | ❌ não permitido pela Apple | ✅ |
| Mac necessário | só para o Xcode; não para o GitHub Actions | idem |

No app instalado pelo IPA, os lembretes de postagem são **notificações locais**: o app agenda no próprio iPhone (até 60 horários, agrupando clientes do mesmo horário) e elas chegam mesmo com o app fechado. A agenda é refeita sempre que você cria, edita ou pausa um lembrete, e toda vez que o app abre.

---

## Opção A — GitHub Actions (sem ter um Mac)

1. Suba o projeto para um repositório no GitHub.
2. Em **Settings › Secrets and variables › Actions**, crie `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` e (opcional) `VITE_VAPID_PUBLIC_KEY`.
3. **Actions › Gerar IPA (iOS) › Run workflow**.
4. Baixe o artefato **ORYON-Studio-ipa**.

Sem certificados configurados você recebe **`ORYON-Studio-unsigned.ipa`**. Para instalar:
- **Sideloadly** (Windows/Mac): conecte o iPhone, arraste o `.ipa`, entre com seu Apple ID → Start. No iPhone: *Ajustes › Geral › VPN e Gerenciamento de Dispositivo › confiar*. (iOS 16+: ative *Ajustes › Privacidade › Modo de Desenvolvedor*.)
- **AltStore**: *My Apps › +* e selecione o `.ipa`.

Com conta paga, adicione também os segredos `IOS_CERTIFICATE_P12_BASE64`, `IOS_CERTIFICATE_PASSWORD`, `IOS_PROVISIONING_PROFILE_BASE64`, `IOS_TEAM_ID` e `IOS_EXPORT_METHOD` (`development` ou `ad-hoc`) — o workflow gera **`ORYON-Studio.ipa` assinado**. Para converter em base64 no Mac: `base64 -i arquivo.p12 | pbcopy`.

## Opção B — Xcode no Mac

```bash
npm install
cp .env.example .env    # preencha
npm run cap:sync        # build + copia para ios/ + pod install
npm run cap:open        # abre o Xcode
```

No Xcode: alvo **App › Signing & Capabilities** → marque *Automatically manage signing*, escolha seu **Team** (se o Bundle ID estiver em uso, troque `studio.oryon.app` aqui e em `capacitor.config.ts`). Com conta paga, clique **+ Capability › Push Notifications**. Conecte o iPhone e clique ▶︎ (Run). Para gerar o arquivo: **Product › Archive › Distribute App › Ad Hoc/Development › Export**.

Dependências: macOS 14+, **Xcode 16+**, CocoaPods (`sudo gem install cocoapods`), Node 20+.

## Push nativo (APNs) — somente conta paga

1. developer.apple.com › **Keys** › + › marque *Apple Push Notifications service* → baixe o arquivo `.p8` e anote o **Key ID** e o **Team ID**.
2. Configure a Edge Function:
   ```bash
   npx supabase secrets set APNS_KEY_ID="ABC123" APNS_TEAM_ID="TEAMID1234" \
     APNS_BUNDLE_ID="studio.oryon.app" APNS_PRODUCTION="false" \
     APNS_PRIVATE_KEY="$(cat AuthKey_ABC123.p8)"
   npx supabase functions deploy send-notifications
   ```
   Use `APNS_PRODUCTION="true"` para builds ad-hoc/TestFlight/App Store.
3. No app instalado: **Configurações › Ativar notificações**. O token do aparelho é salvo e a mesma Edge Function passa a enviar para o PWA e para o app nativo.

Ao tocar numa notificação, o app abre a tela da tarefa (concluir, adiar, editar ou cancelar).
