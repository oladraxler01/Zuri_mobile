import React, { useState } from 'react';
import { askFirst } from '@/services/ask-first';
import { BottomSheet, Text, TextField } from '@/theme';

/** Tell Zuri what's wrong with something. What they typed stays if it didn't send. */
export function ReportSheet({ visible, title, onClose, send }: { visible: boolean; title: string; onClose: () => void; send: (reason: string) => Promise<unknown> }) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const go = async () => {
    setBusy(true);
    setError('');
    try {
      await send(reason.trim());
      setReason('');
      onClose();
      askFirst('Report sent', 'Thanks. Zuri will look at it.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That didn’t send. Try again.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <BottomSheet visible={visible} onDismiss={onClose} title={title} primary={{ label: 'Send report', onPress: go, loading: busy, disabled: !reason.trim() }}>
      <TextField label="What’s wrong?" value={reason} onChangeText={setReason} maxLength={500} placeholder="e.g. Not theirs to share" multiline />
      {!!error && <Text color="danger">{error}</Text>}
    </BottomSheet>
  );
}
