---
name: zuri-app-testing
description: Checks, tests and previewing for the Zuri phone app. Use before committing, when writing tests, or when a check fails.
---
# Checking a change

The same checks CI runs on a pull request:
```bash
npm run tokens:check     # needs Python
npm run typecheck
npm run lint             # must have 0 errors; old warnings remain
npm run test:ci
npx expo export --platform web --output-dir dist
```

- Tests are `*.test.ts(x)` in `__tests__/` folders, using Jest and React Native Testing Library 14, where rendering and events are async: `await render(...)`.
- `jest.setup.ts` replaces storage, files, haptics and animations. It also spaces out presses, because the app treats two instant taps as a double tap. Look there before adding another mock.
- Hex colours are lint errors in cleaned areas and warnings elsewhere (`eslint.config.js`). Add an area to the strict list once it is clean.
- A flaky suite may only be short of CPU: run it alone before changing it. Never skip a test to get a green run.
- Look at the real screen too: `npx expo start --web`, in light and dark. The web preview can't prove recording, push, sign-in sheets or anything else native. Say so when a real phone is still needed.
