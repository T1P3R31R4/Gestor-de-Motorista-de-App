# Release Guide

## Required setup

- Configure `EXPO_TOKEN` in GitHub Actions repository secrets.
- Keep `EXPO_PUBLIC_SENTRY_DSN` configured for production telemetry.
- Ensure Apple/Google credentials are already configured in EAS.

## Release profiles

- `preview`
  - Internal distribution.
  - Uses EAS channel `preview`.
  - Recommended for QA and smoke tests.
- `production`
  - Public release profile.
  - Uses EAS channel `production`.
  - Auto-increments app version in EAS.

## Local release commands

- Preview build:
  - `npm run release:preview`
- Production build:
  - `npm run release:production`

## GitHub Actions release flow

Use `.github/workflows/release.yml` with manual dispatch:

1. Choose `profile` (`preview` or `production`).
2. Choose `platform` (`all`, `android`, `ios`).
3. Set `submit=true` only for production store submission.

The workflow runs quality gates before build:

- `npm run lint`
- `npx tsc --noEmit`
- `npm run test`

## Pre-release checklist

1. CI is green on target branch.
2. Key user flows tested manually on device:
   - onboarding
   - iniciar turno
   - fechar turno
   - abastecer
   - backup export/import
3. No migration errors on clean install and upgrade path.
4. Sentry DSN active in release environment.
5. Changelog and release notes updated.

## Onboarding persistence regression (required before new build)

Use this exact smoke test to validate data durability after onboarding.

### Scenario 1: Clean install (new user)

1. Install app fresh (no previous app data).
2. Complete onboarding with fixed values:
  - Nome: `Teste QA`
  - Meta mensal: `5500`
  - Modelo: `Onix QA`
  - Placa: `QAT-1234`
  - Ano: `2022`
  - Km atual: `45678`
  - Consumo: `11.5`
  - Maintenance km values filled in step 4
3. Tap `IR PARA O PAINEL`.
4. Validate after entering dashboard:
  - Home greeting shows `Teste QA`.
  - `Configurações` shows nome/meta/consumo/custo fields populated.
  - `Veículo` shows modelo/placa/ano populated.
  - `Manutenção` shows 3 cards with progress bars rendered.
5. Force close app and open again.
6. Repeat step 4 validations.

Expected result: all onboarding values remain persisted after restart.

### Scenario 2: Upgrade path (existing user)

1. Install previous QA build.
2. Create real data:
  - at least 1 shift
  - at least 1 fuel log
  - at least 1 expense
3. Update to new build without uninstalling.
4. Open app and validate:
  - Existing financial data still present.
  - Vehicle/settings data still present.
  - Maintenance cards and progress bars render.
  - App does not show onboarding again (unless intentionally reset).

Expected result: no data loss after upgrade.

### Scenario 3: Legacy/inconsistent local DB recovery

1. Start from a device that already had old versions installed.
2. Open app and complete onboarding again if prompted.
3. Force close and reopen app.
4. Validate same items from Scenario 1, step 4.
5. In `Configurações`, run `Exportar backup`; then `Importar backup` with the same file.
6. Reopen app and validate data again.

Expected result: schema self-healing runs silently; no partial onboarding save; no missing maintenance cards.

### Build gate

Only publish release if all 3 scenarios pass on at least:

1. One Android 13+ device.
2. One Android 10/11 device (older storage/runtime behavior).

## Rollout recommendation

1. Publish first to `preview` for internal QA.
2. Promote to `production` only after QA sign-off.
3. For production, release one platform first if risk is high, then the other.
4. Monitor telemetry and crash-free sessions after release.
