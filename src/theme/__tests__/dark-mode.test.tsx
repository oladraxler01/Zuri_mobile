import { DARK_MODE_ENABLED } from '../theme-provider';

// Node's own modules: the app's types don't include them.
const fs = jest.requireActual('fs');
const path = jest.requireActual('path');

/** Every .tsx under a folder, tests left out. */
function files(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e: { name: string; isDirectory: () => boolean }) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return e.name === '__tests__' ? [] : files(p);
    return p.endsWith('.tsx') ? [p] : [];
  });
}

it('no screen is stuck in light colours or a dark status bar', () => {
  expect(DARK_MODE_ENABLED).toBe(true);
  const all = [...files('src/app'), ...files('src/components')];
  expect(all.length).toBeGreaterThan(100);
  expect(all.filter((f) => /\blightColors\b|\blightShadows\b|barStyle="dark-content"/.test(fs.readFileSync(f, 'utf8')))).toEqual([]);
});
