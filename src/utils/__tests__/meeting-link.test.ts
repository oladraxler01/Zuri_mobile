import { meetingPlatform, normaliseMeetingUrl } from '@/utils/meeting-link';

describe('normaliseMeetingUrl', () => {
  it.each([
    ['https://meet.google.com/abc-defg-hij', 'https://meet.google.com/abc-defg-hij'],
    ['meet.google.com/abc-defg-hij', 'https://meet.google.com/abc-defg-hij'],
    ['abc-defg-hij', 'https://meet.google.com/abc-defg-hij'],
    ['  https://us02web.zoom.us/j/123456789?pwd=x  ', 'https://us02web.zoom.us/j/123456789?pwd=x'],
    ['https://teams.microsoft.com/l/meetup-join/abc', 'https://teams.microsoft.com/l/meetup-join/abc'],
  ])('%s → %s', (input, out) => expect(normaliseMeetingUrl(input)).toBe(out));

  it.each(['', 'hello', 'https://example.com/meet', 'javascript:alert(1)', 'https://meet.google.com.evil.com/x'])(
    'rejects %s',
    (input) => expect(normaliseMeetingUrl(input)).toBeNull()
  );
});

describe('meetingPlatform', () => {
  it('names the platform', () => {
    expect(meetingPlatform('https://meet.google.com/abc-defg-hij')).toBe('Google Meet');
    expect(meetingPlatform('https://us02web.zoom.us/j/1')).toBe('Zoom');
  });
});
