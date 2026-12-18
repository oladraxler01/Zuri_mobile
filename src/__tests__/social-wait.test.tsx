import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { SocialWait } from '@/components/auth/social-wait';

describe('SocialWait', () => {
  it('covers the screen while Apple is signing someone in', async () => {
    await render(<SocialWait provider="apple" />);
    expect(screen.getByText('Waiting for Apple…')).toBeTruthy();
  });

  it('shows nothing when no sign-in is running', async () => {
    await render(<SocialWait provider={null} />);
    expect(screen.queryByText(/Waiting for/)).toBeNull();
  });
});
