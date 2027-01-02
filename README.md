# Zuri phone app

Zuri is an AI study partner for Nigerian students: classes and timetable, lecture recording with notes, questions answered from your own materials, quizzes and revision. This is the iPhone and Android app, built with Expo SDK 58, React Native and TypeScript.

## Run it

You need Node 22 or newer.

```bash
npm install
cp .env.example .env      # points at the live server by default
npx expo start
```

Press `w` for the browser. Recording, push and sign-in need a development build on a real phone: see `docs/BUILDS.md`.

To use a server on your own computer, set `EXPO_PUBLIC_API_GATEWAY_URL` in `.env` to its network address (a phone can't reach `localhost`) and restart Expo. Everything starting with `EXPO_PUBLIC_` ends up inside the app, so never put a secret there.

## Check it

```bash
npm run tokens:check && npm run typecheck && npm run lint && npm run test:ci
```

## Ship it

Merging to `main` updates the testers' phones. A `v*` tag updates everyone. Details: `docs/BUILDS.md`.

## Read more

- `.claude/skills/`: short guides by topic (code, design system, testing, releases)
- `docs/MOBILE_ROADMAP.md`: the original plan (November 2026)
- `docs/store/` and `docs/STORE_RELEASE_CHECKLIST.md`: Google Play and App Store
- The server and its API are in the `Backend_zuri_ed` repo
