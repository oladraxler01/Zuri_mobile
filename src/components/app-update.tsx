import React, { useEffect, useState } from 'react';
import { TextLink } from '@/components/layers';
import { checkForAppUpdate, onUpdateStatus, restartIntoUpdate, updateStatus, type UpdateStatus } from '@/services/app-updates';
import { Text } from '@/theme';

const WORDS: Record<UpdateStatus, string> = {
  idle: 'Check for updates',
  checking: 'Checking for updates…',
  downloading: 'Downloading the update…',
  ready: 'Update ready. Restart now',
  'up-to-date': 'You have the latest version. Check again',
  error: 'Couldn’t check. Tap to try again',
};

/** Testers can pull the newest update by hand (it also happens on its own). */
export function UpdateCheck() {
  const [status, setStatus] = useState<UpdateStatus>(updateStatus());
  useEffect(() => onUpdateStatus(setStatus), []);
  if (__DEV__) return null;
  if (status === 'checking' || status === 'downloading') {
    return (
      <Text variant="subhead" color="text-muted" accessibilityLiveRegion="polite">
        {WORDS[status]}
      </Text>
    );
  }
  return <TextLink label={WORDS[status]} onPress={() => (status === 'ready' ? restartIntoUpdate() : checkForAppUpdate(true))} />;
}
