/** Forgot password against a fake server that, like the real one, needs the email with the code. */
import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen } from '@testing-library/react-native';
import './helpers/unhurried';
import ForgotPasswordScreen from '@/app/onboarding/forgot-password';
import { ApiError, apiRequest } from '@/services/api-client';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => false },
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => false }),
  useLocalSearchParams: () => ({}),
}));
jest.mock('expo-file-system', () => ({ Directory: jest.fn(), Paths: {} }));
jest.mock('react-native-keyboard-controller', () => jest.requireActual('react-native-keyboard-controller/jest'));
jest.mock('@/services/api-client', () => ({ ...jest.requireActual('@/services/api-client'), apiRequest: jest.fn() }));

const request = apiRequest as jest.Mock;

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  request.mockImplementation(async (path: string, { body }: any) => {
    if (path !== '/auth/reset-password') return {};
    if (body.code === '999999') throw new ApiError('server', 'too many wrong codes, please request a new reset code', { status: 429 });
    if (body.email !== 'agada@x.com' || body.code !== '123456')
      throw new ApiError('server', 'invalid or expired reset code', { status: 400 });
    return {};
  });
});

async function resetWith(code: string) {
  await render(<ForgotPasswordScreen />);
  await fireEvent.changeText(screen.getByPlaceholderText('name@example.com'), ' Agada@X.com ');
  await fireEvent.press(screen.getByText('Send code'));
  await fireEvent.changeText(await screen.findByLabelText('Code from the email'), code);
  await fireEvent.changeText(screen.getByPlaceholderText(/At least/), 'a-new-password');
  await fireEvent.press(screen.getByText('Save password'));
}

it('changes the password with the emailed code', async () => {
  await resetWith('123 456');
  expect(await screen.findByText('Password changed')).toBeTruthy();
  expect(request).toHaveBeenLastCalledWith(
    '/auth/reset-password',
    expect.objectContaining({ body: { email: 'agada@x.com', code: '123456', new_password: 'a-new-password' } }),
  );
});

it('says when the code is wrong', async () => {
  await resetWith('000000');
  expect(await screen.findByText(/reset code is wrong or has expired/)).toBeTruthy();
});

it('says what to do after too many wrong codes', async () => {
  await resetWith('999999');
  expect(await screen.findByText(/Too many wrong codes/)).toBeTruthy();
});
