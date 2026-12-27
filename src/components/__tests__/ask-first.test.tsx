/** "Remove", "Leave" and "Block" have to work in the browser too, where Alert does nothing. */
import React from 'react';
import { Alert, Platform } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AskFirstHost } from '@/components/ask-first-host';
import { askFirst } from '@/services/ask-first';

const os = Platform.OS;
afterEach(() => {
  Platform.OS = os;
});

it('asks in the browser, and runs only the button pressed', async () => {
  Platform.OS = 'web';
  const leave = jest.fn();
  const stay = jest.fn();
  await render(<AskFirstHost />);
  await act(async () =>
    askFirst('Leave this group?', 'You’ll stop seeing its posts.', [
      { text: 'Stay', style: 'cancel', onPress: stay },
      { text: 'Leave', style: 'destructive', onPress: leave },
    ]),
  );
  expect(screen.getByText('You’ll stop seeing its posts.')).toBeTruthy();
  await fireEvent.press(screen.getByText('Leave'));
  expect(leave).toHaveBeenCalledTimes(1);
  expect(stay).not.toHaveBeenCalled();
});

it('uses the phone’s own alert on a phone', () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  askFirst('Report sent', 'Thanks.');
  expect(alert).toHaveBeenCalledWith('Report sent', 'Thanks.');
});
