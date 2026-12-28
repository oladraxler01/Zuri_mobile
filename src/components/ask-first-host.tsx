import React, { useEffect, useState } from 'react';
import { View, type AlertButton } from 'react-native';
import { onAsk, type Asked } from '@/services/ask-first';
import { BottomSheet, Button, makeStyles, Text } from '@/theme';

/** Draws askFirst() questions in the browser. Mounted once, in the root layout. */
export function AskFirstHost() {
  const styles = useStyles();
  const [asked, setAsked] = useState<Asked | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(
    () =>
      onAsk((a) => {
        setAsked(a);
        setOpen(true);
      }),
    [],
  );
  if (!asked) return null;
  // The thing to do first, the way out last.
  const buttons = [...asked.buttons.filter((b) => b.style !== 'cancel'), ...asked.buttons.filter((b) => b.style === 'cancel')];
  const press = (b?: AlertButton) => {
    setOpen(false);
    (b?.onPress as (() => void) | undefined)?.();
  };
  return (
    <BottomSheet visible={open} onDismiss={() => press(asked.buttons.find((b) => b.style === 'cancel'))} title={asked.title}>
      {!!asked.message && <Text>{asked.message}</Text>}
      <View style={styles.buttons}>
        {buttons.map((b, i) => (
          <Button key={b.text} label={b.text ?? 'OK'} variant={b.style === 'destructive' ? 'danger' : b.style === 'cancel' || i > 0 ? 'secondary' : 'primary'} onPress={() => press(b)} block />
        ))}
      </View>
    </BottomSheet>
  );
}

const useStyles = makeStyles((t) => ({ buttons: { gap: t.space[2], marginTop: t.space[2] } }));
