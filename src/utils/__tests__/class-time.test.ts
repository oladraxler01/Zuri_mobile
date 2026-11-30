jest.mock('@/components/ui/keyboard-sheet', () => ({ KeyboardSheet: () => null }));
jest.mock('@/context/academic-context', () => ({ useAcademic: () => ({}) }));
jest.mock('@/theme', () => ({ makeStyles: () => () => ({}), useTheme: () => ({ colors: {} }), Text: () => null }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));

import { normaliseTime } from '@/components/academic/class-editor-sheet';

describe('normaliseTime', () => {
  it.each([
    ['9', '09:00 AM'],
    ['9:30', '09:30 AM'],
    ['9.30am', '09:30 AM'],
    ['14:00', '02:00 PM'],
    ['2', '02:00 PM'],
    ['12:00 pm', '12:00 PM'],
    ['12 am', '12:00 AM'],
    ['08:00 AM', '08:00 AM'],
  ])('%s → %s', (input, out) => expect(normaliseTime(input)).toBe(out));

  it('rejects things that are not times', () => {
    expect(normaliseTime('noon')).toBeNull();
    expect(normaliseTime('25:00')).toBeNull();
  });
});
