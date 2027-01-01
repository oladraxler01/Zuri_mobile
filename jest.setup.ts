// Native modules that have no JS implementation under Jest.
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium', Heavy: 'heavy' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

// Entrance animations (components/bento): render the final state straight away.
jest.mock('react-native-reanimated', () => {
  const chain: Record<string, unknown> = {};
  for (const k of ['delay', 'duration', 'reduceMotion']) chain[k] = () => chain;
  return { __esModule: true, default: { View: jest.requireActual('react-native').View }, FadeIn: chain, FadeInDown: chain, ReduceMotion: { System: 'system' } };
});

// Files live in memory. A test can look at them, or fill the phone, through src/__tests__/helpers/files.
jest.mock('expo-file-system', () => require('./src/__tests__/helpers/files'));

// Presses in a test come with no time between them, which the app takes for one double tap. A second goes by before each.
jest.mock('@testing-library/react-native', () => {
  const library = jest.requireActual('@testing-library/react-native');
  const { press } = library.fireEvent;
  const now = Date.now;
  let later = 0;
  Date.now = () => now() + later;
  library.fireEvent.press = (...a: unknown[]) => {
    later += 1000;
    return press(...a);
  };
  return library;
});
