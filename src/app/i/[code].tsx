import React, { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import type { Href } from 'expo-router';
import { Button, Card, StateView, Text, makeStyles, useTheme } from '@/theme';
import { ScreenShell } from '@/components/dashboard';
import { useSession } from '@/context/session-context';
import { useNetwork } from '@/context/network-context';
import { acceptInvite, personLabel, previewInvite, type InvitePreviewDTO } from '@/services/people-api';
import { useSchoolWords } from '@/context/school-words-context';
import { reword } from '@/utils/school-words';

/** An invite code or link (leximobile://i/CODE): add a contact or join a course. */
export default function InviteScreen() {
  const words = useSchoolWords();
  const styles = useStyles();
  const { colors } = useTheme();
  const { code = '' } = useLocalSearchParams<{ code: string }>();
  const { user } = useSession();
  const { isOnline } = useNetwork();
  const [invite, setInvite] = useState<InvitePreviewDTO | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState('');

  useEffect(() => {
    if (!user || !isOnline || !code) return;
    setError('');
    previewInvite(String(code))
      .then(setInvite)
      .catch((e) => setError(e instanceof Error ? e.message : 'This code doesn’t work.'));
  }, [user, isOnline, code]);

  const accept = async () => {
    setBusy(true);
    setError('');
    try {
      const r = await acceptInvite(String(code));
      setDone(r.kind === 'course' ? `You’ve joined ${r.group.code}.` : `You and ${personLabel(r)} are now contacts.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Couldn’t use this code.');
    } finally {
      setBusy(false);
    }
  };

  const from = invite?.from ? personLabel(invite.from) : 'Someone';
  return (
    <ScreenShell back eyebrow="INVITE" title={`Code ${String(code).toUpperCase()}`} edges={['top', 'bottom']}>
      {!user ? (
        <StateView kind="empty" icon="person-outline" title="Sign in first" body="Sign in, then open the invite again." />
      ) : !isOnline ? (
        <StateView kind="offline" body="You’re offline. Invites need a connection." />
      ) : done ? (
        <StateView kind="empty" icon="checkmark-circle-outline" title="Done" body={done} actionLabel="See people" onAction={() => router.replace('/people' as Href)} />
      ) : error ? (
        <StateView kind="error" body={reword(error, words)} actionLabel="Back" onAction={() => router.back()} />
      ) : !invite ? (
        <ActivityIndicator color={colors.text} style={styles.loading} />
      ) : (
        <Card eyebrow={invite.kind === 'course' ? `JOIN A ${words.course.toUpperCase()}` : 'ADD A CONTACT'}>
          <View style={styles.stack}>
            {invite.kind === 'course' && invite.group ? (
              <>
                <Text variant="headline">
                  {invite.group.code} · {invite.group.title}
                </Text>
                <Text variant="footnote" color="text-muted">
                  {invite.group.lecturer_name ? `Taught by ${invite.group.lecturer_name}. ` : ''}
                  {invite.group.members} {invite.group.members === 1 ? 'member' : 'members'}. Members see what the class shares.
                </Text>
              </>
            ) : (
              <Text variant="headline">{from} wants to add you</Text>
            )}
            <Button label={invite.kind === 'course' ? `Join ${words.course}` : 'Add contact'} onPress={accept} loading={busy} block />
          </View>
        </Card>
      )}
    </ScreenShell>
  );
}

const useStyles = makeStyles(({ space }) => ({
  stack: { gap: space[3] },
  loading: { marginVertical: space[6] },
}));
