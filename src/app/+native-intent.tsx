/**
 * Links the system opens the app with, before the router sees them.
 *
 * leximobile://sso-callback is only where Google's or Apple's page hands control
 * back; the sign-in in progress (clerk-auth.ts) reads it from the browser session.
 * Android also delivers it as a link, which used to open a screen that stepped
 * "back", sometimes after the app had already moved on to the next step, so
 * people landed on the sign-up page again. A warm link is now ignored; a cold
 * start (the app was closed mid-sign-in) opens the start screen.
 */
export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }): string {
  if (isSsoCallback(path)) return initial ? '/' : '';
  return path;
}

export function isSsoCallback(path: string): boolean {
  return /(^|[/:])sso-callback(\b|$)/.test(path);
}
