import { findZuriLink } from '@/utils/zuri-link';

it('finds each kind of link, from the web address or the app’s own', () => {
  for (const kind of ['c', 's', 'i']) {
    expect(findZuriLink(`https://app.zurilearn.com/${kind}/AB23CD45`)).toEqual({ href: `/${kind}/AB23CD45` });
    expect(findZuriLink(`leximobile://${kind}/AB23CD45`)).toEqual({ href: `/${kind}/AB23CD45` });
  }
});

it('finds it inside a whole message, and leaves the full stop behind', () => {
  expect(findZuriLink('Hi all!\n*CSC 200* is on Zuri\nhttps://app.zurilearn.com/c/AB23CD45.\nSee you')).toEqual({ href: '/c/AB23CD45' });
});

it('says what to do with anything else', () => {
  expect(findZuriLink('https://app.zurilearn.com/z/AB23CD45')).toEqual({ problem: 'Update Zuri to open this link.' });
  for (const wrong of ['hello', 'https://app.zurilearn.com', 'https://notzurilearn.com/c/AB23CD45', 'https://app.zurilearn.com.evil.com/c/AB23CD45'])
    expect(findZuriLink(wrong)).toEqual({ problem: 'That’s not a Zuri link.' });
  expect(findZuriLink('  ')).toEqual({ problem: 'Copy the link first, then tap Paste.' });
});
