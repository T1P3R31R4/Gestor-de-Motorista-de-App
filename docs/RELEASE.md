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

## Rollout recommendation

1. Publish first to `preview` for internal QA.
2. Promote to `production` only after QA sign-off.
3. For production, release one platform first if risk is high, then the other.
4. Monitor telemetry and crash-free sessions after release.
