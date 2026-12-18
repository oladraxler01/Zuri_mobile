import { redirectSystemPath } from '@/app/+native-intent';

describe('+native-intent', () => {
  it('ignores the Google / Apple return link while the app is open', () => {
    expect(redirectSystemPath({ path: 'leximobile://sso-callback?rotating_token_nonce=x', initial: false })).toBe('');
    expect(redirectSystemPath({ path: '/sso-callback', initial: false })).toBe('');
  });

  it('opens the start screen when the app was closed mid-sign-in', () => {
    expect(redirectSystemPath({ path: 'leximobile://sso-callback', initial: true })).toBe('/');
  });

  it('leaves every other link alone', () => {
    expect(redirectSystemPath({ path: 'leximobile://i/AB23CD45', initial: false })).toBe('leximobile://i/AB23CD45');
    expect(redirectSystemPath({ path: '/groups/lc_1', initial: true })).toBe('/groups/lc_1');
  });
});
