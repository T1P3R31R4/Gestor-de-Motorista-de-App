# Tech Context

## Stack
- Linguagem: TypeScript
- Framework: React Native + Expo (SDK 54)
- Navegacao: Expo Router
- Banco local: expo-sqlite
- Estado: React Context API
- Graficos: react-native-gifted-charts
- Telemetria: Sentry (opcional por env)

## Dependencias-chave
- `expo`, `react-native`, `expo-router`, `expo-sqlite`
- `expo-notifications`, `expo-document-picker`, `expo-file-system`, `expo-sharing`
- `@sentry/react-native`
- `expo-updates` (configurado para EAS Update)

## Comandos uteis
- Dev: `npm run start`
- Lint: `npm run lint`
- Typecheck: `npx tsc --noEmit`
- Testes: `npm run test`
- Build preview: `npm run release:preview`
- Build production: `npm run release:production`

## Release/Infra
- EAS Build com perfis `preview` e `production`.
- Atualizacoes configuradas com `runtimeVersion.policy = appVersion`.
- Guia operacional em `docs/RELEASE.md`.

## Ambiente
- Foco atual em Android.
- iOS depende de conta Apple Developer e credenciais especificas.

## Observacoes de qualidade
- Rodar sempre: lint + typecheck + testes antes de build.
- Validar checklist de regressao de onboarding/persistencia em preview.
