---
name: zuri-app-code
description: How the Zuri phone app's code is organised and written. Folders, server calls, offline saving, sync, roles, feature flags. Use when adding or changing a screen, service or shared state.
---
# The app's code

| Folder | Holds |
|---|---|
| `src/app/` | Screens; the file path is the route (expo-router). `(tabs)/` is the student app; `lecturer`, `institution`, `teach`, `parent` and `admin` are for other roles |
| `src/components/` | Shared UI by area; `bento` and `dashboard` are the building blocks for screens |
| `src/context/` | Shared state (session, academic, lectures, materials, conversations, planner…) |
| `src/services/` | Server calls, one file per area, all through `api-client.ts` |
| `src/services/phase3/` | Sync engine: changes wait on the phone, upload later, and reach other devices |
| `src/services/recording/` | Lecture recording |
| `src/theme/` | Colours, type and spacing, generated from the design skill |

## Rules
- **Server calls** go through `api-client.ts`, which handles tokens, refresh and errors. Server documents are in the backend repo (`Backend_zuri_ed`, `docs/integration/MOBILE_API_GUIDE.md`).
- **Offline first:** anything a student makes is saved on the phone before it is sent. Retried POSTs carry an `Idempotency-Key`. Never drop unsent work, including at sign-out.
- **Every data screen has four states:** loading, empty, error and offline.
- **Feature flags:** `src/services/feature-flags.ts` (`useFlag`). Unknown means off, and off must behave like the old app.
- **Roles:** the server decides what an account may open (`account-role.ts`, `RoleGate`). Changing a shared context can break the lecturer, school and research screens, so check them too.
- **Recording:** read `docs/spikes/RECORDING_SPIKE.md` first. Nothing may restart the app while a recording is running or unsaved (`recording/busy.ts`).
- **Dependencies:** a package with native code needs a new store build (see `zuri-app-release`). Don't add `expo-modules-core` directly.
- **UI and wording:** use the `zuri-design-system` skill.
