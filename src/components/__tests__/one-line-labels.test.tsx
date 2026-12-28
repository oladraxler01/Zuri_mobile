/** "Courses" dropped its last letter onto a second line on narrow phones. Tab and icon labels must stay on one. */
import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { QuickActions } from '@/components/layers';
import { StudentNav } from '@/components/student-nav';
import { ZuriBottomTabBar } from '@/components/zuri-bottom-tab-bar';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('react-native-keyboard-controller', () => jest.requireActual('react-native-keyboard-controller/jest'));
jest.mock('@/components/layers/use-grid', () => ({ LAYER_WIDTH: 640, useGrid: () => ({ wide: false, margin: 20, content: 640 }) }));

const routes = [['index', 'Home'], ['explore', 'Courses'], ['plan', 'Plan'], ['you', 'You']].map(([name, title]) => ({ name, key: name, title }));
const props = {
  state: { index: 1, routes },
  descriptors: Object.fromEntries(routes.map((r) => [r.key, { options: { title: r.title } }])),
  emitter: { emit: jest.fn(() => ({})) },
  navigateToTab: jest.fn(),
} as any;

const staysOnOneLine = (label: string) => {
  const p = screen.getByText(label).props;
  expect(p).toMatchObject({ numberOfLines: 1, adjustsFontSizeToFit: true });
  expect(p.maxFontSizeMultiplier).toBeLessThanOrEqual(1.15);
};

it.each([['student bar', StudentNav], ['other bar', ZuriBottomTabBar]] as const)('%s', async (_n, Bar) => {
  await render(<Bar {...props} />);
  routes.forEach((r) => staysOnOneLine(r.title));
});

it('quick actions', async () => {
  await render(<QuickActions items={[{ icon: 'flash-outline', label: 'Practise', onPress: jest.fn() }]} />);
  staysOnOneLine('Practise');
});
