/** Presses in a test come with no time between them, which the app takes for one double tap. This puts a second between them. */
import { fireEvent } from '@testing-library/react-native';

const now = Date.now.bind(Date);
const press = fireEvent.press;
let later = 0;

beforeEach(() => {
  jest.spyOn(Date, 'now').mockImplementation(() => now() + later);
});
fireEvent.press = ((...a: Parameters<typeof press>) => {
  later += 1000;
  return press(...a);
}) as typeof press;
