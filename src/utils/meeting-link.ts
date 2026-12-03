/**
 * Online class links. From 11 January 2027 classes move online (Google Classroom
 * with Google Meet), so each timetable class can hold its meeting link.
 */

const HOSTS = [/^meet\.google\.com$/, /(^|\.)zoom\.us$/, /^teams\.microsoft\.com$/, /^teams\.live\.com$/];

/**
 * Tidy a pasted link: adds https://, accepts Google Meet, Zoom and Teams.
 * Returns null when it isn't one of those (or isn't a link at all).
 * A bare Meet code ("abc-defg-hij") becomes a Meet link.
 */
export function normaliseMeetingUrl(input: string): string | null {
  const raw = input.trim();
  if (!raw) return null;
  if (/^[a-z]{3}-[a-z]{4}-[a-z]{3}$/i.test(raw)) return `https://meet.google.com/${raw.toLowerCase()}`;
  const withScheme = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  try {
    const url = new URL(withScheme);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    if (!HOSTS.some((h) => h.test(url.hostname.toLowerCase()))) return null;
    url.protocol = 'https:';
    return url.toString();
  } catch {
    return null;
  }
}

/** "Google Meet" / "Zoom" / "Teams", for button labels. */
export function meetingPlatform(url: string): string {
  const host = (() => {
    try {
      return new URL(url).hostname;
    } catch {
      return '';
    }
  })();
  if (host.includes('zoom')) return 'Zoom';
  if (host.includes('teams')) return 'Teams';
  return 'Google Meet';
}

/** Open the class's meeting link (the Meet / Zoom / Teams app if installed, else the browser). */
export async function openMeeting(url: string): Promise<boolean> {
  const { Linking } = await import('react-native');
  try {
    await Linking.openURL(url);
    return true;
  } catch {
    return false;
  }
}
