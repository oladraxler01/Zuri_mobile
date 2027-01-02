---
name: zuri-app-release
description: Updates, test builds, store releases, versions and store paperwork for the Zuri phone app. Use before merging, publishing an update, changing native code or app.json, or preparing Google Play or App Store submissions.
---
# Getting changes to phones

| What happens | Who gets it |
|---|---|
| Merge to `main` | Testers, as an over-the-air update (`preview`) |
| Tag `v*`, or `npm run update:production` | **Everyone** (`production`) |
| A new EAS build | Whoever installs it; needed for native changes |

Ask the owner before any of these.

- **Native change** (a package with native code, or plugins, permissions, icons or the name in `app.json`): raise `version` in `app.json` in the same pull request. Updates only reach phones on the same version, so an old app never receives code it can't run.
- Publish with the `npm run update:*` scripts, never plain `eas update`, which would use your local settings.
- Expo's free plan has 60 CI minutes a month. When they run out, merges stop reaching testers: check after merging.

## Where to read
| Need | Document |
|---|---|
| Builds, updates, crash reports | `docs/BUILDS.md` |
| Store release steps | `docs/STORE_RELEASE_CHECKLIST.md` |
| Listing text, privacy forms, reviewer notes, testers | `docs/store/` |
| Recording with the phone locked: declaration and phone test | `docs/store/PLAY_FOREGROUND_SERVICE.md`, `docs/store/LOCKED_RECORDING_TEST.md` |
| Google and Apple sign-in | `src/services/clerk-auth.ts`, and `docs/api/SOCIAL_SIGN_IN.md` in the backend repo |

If a feature collects something new, update `docs/store/PRIVACY_FORMS.md` and the privacy policy with it.
