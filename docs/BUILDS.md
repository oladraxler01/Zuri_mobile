# Builds, updates and crash reporting

Roadmap Phase 0. How the app is built, shipped and monitored.

## Build profiles (`eas.json`)

| Profile | What it is | Channel | Diagnostics page |
|---|---|---|---|
| `development` | Dev client (`expo-dev-client`): runs your local Metro bundle, has native modules (background audio, etc.) that Expo Go lacks | `development` | yes |
| `preview` | Internal testers. Points at the live gateway until a staging gateway exists | `preview` | yes |
| `production` | Store builds, build number auto-incremented | `production` | no |

```bash
npx eas build --profile development --platform android
npx eas build --profile preview --platform all
```

## Over-the-air updates (`expo-updates`)

Publish JavaScript changes to the APKs testers already have:

```bash
npm run update:preview -- "Timetable import from photos"
npm run update:production -- "Fix sign-in"
```

Pushes to `main` publish to `preview` by themselves (see CI/CD pipeline below); these commands are for publishing by hand. Store users are on `production`: they get an update only from a release tag (`release.yml`) or `npm run update:production`, never from a merge. Use them, not plain `eas update`. `eas update` bundles on your computer, so `EXPO_PUBLIC_*` values would come from your local `.env` (APP_ENV=development, no diagnostics) instead of the build profile. `scripts/publish-update.mjs` copies the `env` of the `eas.json` profile that uses the channel.

**Who receives an update**
- Only builds on the same channel (preview APKs listen on `preview`).
- Only builds with the same runtime version. `runtimeVersion` follows `app.json` `"version"` (`"policy": "appVersion"`), now `1.4.0`. Apps built as `1.3.1` never receive `1.4.0` updates: those testers need the new build once.

**How it reaches the phone** (`src/services/app-updates.ts`, `src/components/update-banner.tsx`)
- The app checks when it opens and each time it comes back to the front (at most every 5 minutes).
- Once downloaded, a banner offers "Restart now". If the student ignores it, the app switches to the update the next time it comes back from the background.
- It never restarts while a lecture is being recorded or waiting to be saved (`src/services/recording/busy.ts`).
- You screen: "Check for updates" pulls one by hand; the build line shows `update ab12cd34` when an update is running.

**Telling people about a new store build:** once the App Store / Google Play really has it, set `latest` for that store in the backend's `services/gateway/internal/appversion/versions.json` (steps in its `docs/deployment/APP_UPDATE_PROMPT.md`). Older apps then show a pop-up with Update and Later. `minimum` blocks versions older than it until they update.

**Rule: when you add a package with native code, bump `app.json` `"version"` in the same PR.** The runtime version then changes, so the update can't reach older APKs that lack the native code (an older APK running JavaScript that calls a missing native module can crash). 1.2.0 was bumped for Google / Apple sign-in after exactly that slipped through; 1.3.0 for `expo-web-browser` (Zuri Plus checkout). 1.3.1 is the first store build with the Clerk key, so Google and Apple sign-in work on the first open. It also ships `expo-speech` (text to speech) before anything uses it, so Talk to Zuri can reach 1.3.1 phones as an over-the-air update instead of needing a 1.4.0 store build. 1.4.0 turns on recording with the phone locked, which needs new Android permissions and the iPhone audio background mode; it also needs `docs/store/PLAY_FOREGROUND_SERVICE.md` and `docs/store/LOCKED_RECORDING_TEST.md`.

**Plan native packages ahead.** If a planned feature needs a native package, add it to the next store build even before the feature is written. Then the feature itself can ship over the air.

**When you need a new build instead** (JS updates can't carry these)
- Adding or upgrading a package with native code (e.g. `expo-image-picker`), or changing `app.json` plugins, permissions, icon, splash or package name.
- Then bump `app.json` `"version"` (e.g. `1.2.0`), build (`npx eas build --profile preview --platform android`) and send testers the new APK. Updates published after that target the new version.

## CI/CD pipeline

| Where | When | What |
|---|---|---|
| GitHub Actions `.github/workflows/ci.yml` | Every pull request and push to `main` | Design tokens, typecheck, lint, tests, web export: the check before merging |
| EAS Workflows `.eas/workflows/deploy.yml` | Every push to `main` | Over-the-air **update to `preview`**: testers get each merge. The tests ran on GitHub already, so they aren't repeated here (saves Expo's free CI minutes) |
| EAS Workflows `.eas/workflows/release.yml` | When you release: push a tag (`git tag v1.1.1 && git push origin v1.1.1`) or run it on expo.dev | **Test** → **update to `production`** with everything merged since the last release, to everyone (for a smaller first batch, lower `rollout_percentage` in the file) |
| EAS Workflows `.eas/workflows/build-preview-apk.yml` | By hand only (expo.dev → Workflows, or `npx eas-cli workflow:run .eas/workflows/build-preview-apk.yml`) | A new test APK. Needed only for native changes or a version bump |

**Nothing here rebuilds the app on pull requests or merges.** Pull requests only run GitHub CI (checks, no app). Merges send an update, which is a few MB of JavaScript that installed apps download; the APK stays the same. A new build is only made when you start one, for a native change.

EAS Workflows run on Expo's servers. For pushes to start them, the GitHub repo must be connected to the Expo project: expo.dev → the project → **Settings → GitHub** → install the Expo GitHub app → pick `Zuri_mobile`. No GitHub secret is needed.

The `EXPO_PUBLIC_*` values for each update are set in `deploy.yml` and match the `eas.json` build profile, so updates behave like the builds they land on. Add `[eas skip]` to a commit message to skip a run.

Installed APKs only ever listen to the project, channel and runtime version they were built with. Publishing from a different Expo account or project never reaches them.

## Crash reporting (Sentry)

- On in every EAS build and update: the Sentry project is `zuri-mobile` in the `zuri-uc` organization (https://zuri-uc.sentry.io). Its DSN is in `eas.json` (each build profile) and in the update workflows (`.eas/workflows/deploy.yml`, `release.yml`). A DSN is a public, send-only key, so it's fine in the repo.
- Local runs and CI don't report unless you set `EXPO_PUBLIC_SENTRY_DSN` yourself (for example in `.env.local`).
- Environment = the update channel (`development`, `preview`, `production`). Traces: every one in development, 10% otherwise.
- No personal data: no user, no request bodies/headers/cookies, no console breadcrumbs, and URLs lose their query strings (`src/services/monitoring.ts`).
- Screen crashes caught by the root error boundary are reported too.

**Check a build:** open `/dev/design-system` (or Settings → Help in a test build) and tap **Send test error**. It shows up in Sentry as "Zuri test error (preview)". Checked on web on 11 Dec 2026 (ZURI-MOBILE-1).

**Still to do, for readable stack traces:** production builds are minified, so Sentry needs source maps. Create an organization auth token in Sentry (Settings → Developer Settings → Organization Tokens), save it as a secret EAS variable `SENTRY_AUTH_TOKEN` for `preview` and `production` (`npx eas env:create --name SENTRY_AUTH_TOKEN --visibility secret …`; never commit it), then remove `SENTRY_DISABLE_AUTO_UPLOAD` from `eas.json` and the update workflows. The org and project are already set in `app.json`. Over-the-air updates also need their maps uploaded after publishing (`npx sentry-expo-upload-sourcemaps dist`).

## Diagnostics page

`/dev/design-system` shows the component gallery and the crash-reporting check. It's available in dev and in builds with `EXPO_PUBLIC_DIAGNOSTICS=1` (development and preview profiles), and redirects home in production.

## Expo's free CI minutes

EAS Workflows on the free plan get 60 CI minutes a month. When they run out, every
"Test and stage for testers" run fails with "Free plan CI/CD ... limit reached" and
**no update reaches testers** (30 Nov 2026: four merges never shipped). Check the
commit's status on GitHub or the Workflows page on expo.dev after merging. When the
minutes are gone, publish by hand from a laptop (`npm run update:preview`, which
uses no CI minutes) or rerun the workflow after the monthly reset.
