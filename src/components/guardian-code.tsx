import React, { useState } from 'react';
import { Share } from 'react-native';
import { ListTile } from '@/components/bento';
import { Button, Text } from '@/theme';
import type { GuardianCode } from '@/services/parent-api';
import { dayLabel } from '@/utils/time';

/** Make a one-time parent code and share it. The code is only shown here, once. */
export function GuardianCodeTile({ index, make, who }: { index?: number; make: () => Promise<GuardianCode>; who: string }) {
  const [code, setCode] = useState<GuardianCode | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = async () => {
    setBusy(true);
    setError('');
    try {
      setCode(await make());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Couldn’t make a code. Try again.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <ListTile index={index} title="Parent code">
      {code ? (
        <>
          <Text variant="title-1" selectable accessibilityLabel={`Code ${code.code.split('').join(' ')}`}>
            {code.code}
          </Text>
          <Text variant="footnote" color="text-muted">
            Works once, until {dayLabel(code.expires_at)}. Give it only to {who}.
          </Text>
          <Button
            label="Share code"
            icon="share-outline"
            onPress={() => Share.share({ message: `Your Zuri parent code is ${code.code}. In the Zuri app, choose Parent and enter it. It works once and lasts 7 days.` }).catch(() => {})}
          />
        </>
      ) : (
        <Text variant="callout" color="text-muted">
          Give it to one parent or guardian. Each person needs their own.
        </Text>
      )}
      {!!error && (
        <Text variant="footnote" color="danger" accessibilityLiveRegion="polite">
          {error}
        </Text>
      )}
      <Button label={code ? 'Make another' : 'Make a code'} variant={code ? 'text' : 'primary'} loading={busy} onPress={run} />
    </ListTile>
  );
}
