import React, { useState } from 'react';
import { View } from 'react-native';
import { askFirst } from '@/services/ask-first';
import { BottomSheet, Button, Text, TextField, makeStyles } from '@/theme';
import { contactAction, personLabel, removeContact, reportPerson, type PersonCard } from '@/services/people-api';
import { useSchoolWords } from '@/context/school-words-context';
import { reword } from '@/utils/school-words';

export interface PersonTarget {
  person: PersonCard;
  /** Already blocked: offers Unblock instead. */
  blocked?: boolean;
  /** Teaches the course: their official posts stay even when blocked. */
  lecturer?: boolean;
}

/**
 * What you can do about a person: report them to Zuri, or block them. Any screen
 * that shows other people opens this; `extra` adds that screen's own action.
 */
export function PersonSheet({
  target,
  onClose,
  onChanged,
  extra,
}: {
  target: PersonTarget | null;
  onClose: () => void;
  /** After blocking or unblocking. */
  onChanged: () => void;
  extra?: { label: string; onPress: () => void };
}) {
  const styles = useStyles();
  const words = useSchoolWords();
  const [reporting, setReporting] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState<'report' | 'block' | null>(null);
  const [error, setError] = useState('');
  // Keeps the name on screen while the sheet slides away.
  const [shown, setShown] = useState(target);
  if (target && target !== shown) setShown(target);

  if (!shown) return null;
  const { person, blocked, lecturer } = shown;
  const name = personLabel(person);

  const close = () => {
    setReporting(false);
    setReason('');
    setError('');
    onClose();
  };

  const run = async (key: 'report' | 'block', fn: () => Promise<unknown>, after: () => void) => {
    setBusy(key);
    setError('');
    try {
      await fn();
      close();
      after();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That didn’t work. Please try again.');
    } finally {
      setBusy(null);
    }
  };

  const block = () => run('block', () => contactAction(person.user_id, 'block'), onChanged);
  const confirmBlock = () =>
    askFirst(
      `Block ${name}?`,
      lecturer
        ? `They can’t add you or send you things. You’ll still see what they post to the class as its ${words.teacher}.`
        : 'They can’t add you or send you things, and you won’t see what they share. They aren’t told.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Block', style: 'destructive', onPress: block },
      ],
    );

  if (reporting) {
    return (
      <BottomSheet
        visible={!!target}
        onDismiss={close}
        title={`Report ${name}`}
        primary={{
          label: 'Send report',
          loading: busy === 'report',
          disabled: !reason.trim(),
          onPress: () =>
            run('report', () => reportPerson(person.user_id, reason.trim()), () =>
              askFirst('Report sent', `Thanks. Zuri will review it. ${name} isn’t told who reported them.`),
            ),
        }}
        secondary={{ label: 'Cancel', onPress: close }}
      >
        <TextField
          label="What’s wrong?"
          value={reason}
          onChangeText={setReason}
          maxLength={500}
          placeholder="e.g. Harassment, spam, or pretending to be someone else"
          error={error || undefined}
          multiline
        />
      </BottomSheet>
    );
  }

  return (
    <BottomSheet visible={!!target} onDismiss={close} title={name} secondary={{ label: 'Cancel', onPress: close }}>
      <View style={styles.stack}>
        {!!person.username && person.name && (
          <Text variant="footnote" color="text-muted">
            @{person.username}
          </Text>
        )}
        {extra && (
          <Button
            block
            label={extra.label}
            variant="secondary"
            onPress={() => {
              close();
              extra.onPress();
            }}
          />
        )}
        <Button block label="Report" icon="flag-outline" variant="secondary" onPress={() => setReporting(true)} />
        {blocked ? (
          <Button
            block
            label="Unblock"
            variant="secondary"
            loading={busy === 'block'}
            onPress={() => run('block', () => removeContact(person.user_id), onChanged)}
          />
        ) : (
          <Button block label="Block" icon="ban-outline" variant="danger" loading={busy === 'block'} onPress={confirmBlock} />
        )}
        {!!error && (
          <Text variant="footnote" color="danger" accessibilityLiveRegion="polite">
            {reword(error, words)}
          </Text>
        )}
      </View>
    </BottomSheet>
  );
}

const useStyles = makeStyles(({ space }) => ({
  stack: { gap: space[2] },
}));
