import React, { useState } from 'react';
import { Redirect, type Href } from 'expo-router';
import { BentoScreen, ListTile, TileRow } from '@/components/bento';
import { GuardianCodeTile } from '@/components/guardian-code';
import { ConfirmSheet } from '@/components/ui/confirm-sheet';
import { Button, Skeleton, StateView, Text } from '@/theme';
import { FEATURES } from '@/constants/features';
import { useSchoolWords } from '@/context/school-words-context';
import { useSession } from '@/context/session-context';
import { useLoaded } from '@/hooks/use-loaded';
import { useAccess } from '@/services/access-api';
import { getMyGuardians, makeGuardianCode, unlinkGuardian, type Guardian } from '@/services/parent-api';
import { dayLabel } from '@/utils/time';

/** The student's side: who can see their summary, a code for someone new, and ending it. */
export default function MyParentsScreen() {
  // Parents can't use Zuri yet, so there is no one to share with.
  if (FEATURES.studentOnlyLaunch) return <Redirect href={'/' as Href} />;
  return <MyParents />;
}

function MyParents() {
  const words = useSchoolWords();
  const { user } = useSession();
  const access = useAccess();
  const { data, error, loading, reload, setData } = useLoaded(user?.id ?? null, getMyGuardians);
  const [ending, setEnding] = useState<Guardian | null>(null);
  const [problem, setProblem] = useState('');
  const schoolDecides = !!access?.accounts.some((a) => a.type === 'student' && a.institution_kind === 'secondary');

  const end = async () => {
    const g = ending!;
    setEnding(null);
    setProblem('');
    try {
      await unlinkGuardian(g.id);
      setData((data ?? []).filter((x) => x.id !== g.id));
    } catch (e) {
      setProblem(e instanceof Error ? e.message : 'Couldn’t end the link. Try again.');
    }
  };

  return (
    <BentoScreen back title="Parents and guardians" subtitle="Let a parent follow how you’re doing. You choose who, and can stop it at any time." edges={['top', 'bottom']}>
      {!user && <StateView kind="empty" icon="person-outline" title="Sign in first" body="Parents link to your Zuri account." />}
      {loading && <Skeleton height={120} rounded="lg" />}
      {error && <StateView kind="error" body={error} actionLabel="Try again" onAction={reload} />}
      {data && (
        <ListTile title="Who can see you">
          {data.length ? (
            data.map((g) => (
              <TileRow
                key={g.id}
                icon="person-outline"
                title={g.name ?? 'Someone'}
                meta={[g.relation, g.since ? `since ${dayLabel(g.since)}` : null].filter(Boolean).join(' · ')}
                trailing={g.can_remove ? <Button size="sm" variant="text" label="Remove" accessibilityLabel={`Remove ${g.name ?? 'this person'}`} onPress={() => setEnding(g)} /> : undefined}
              />
            ))
          ) : (
            <Text variant="callout" color="text-muted">
              No one.
            </Text>
          )}
          {!!problem && (
            <Text variant="footnote" color="danger">
              {problem}
            </Text>
          )}
        </ListTile>
      )}
      {user && !schoolDecides && <GuardianCodeTile index={2} make={() => makeGuardianCode()} who="someone you trust" />}
      <ListTile index={3} title="What they see">
        <Text variant="callout" color="text-muted">
          Your {words.courses} and {words.teachers}, work your {words.teachers} set, how many days you studied this week, and school notices to parents.
        </Text>
        <Text variant="callout" color="text-muted">
          Never your chats, notes, recordings, scores, private {words.courses} or your own planner.
        </Text>
        {schoolDecides && (
          <Text variant="callout" color="text-muted">
            Your school decides who your parents are on Zuri. Ask the school office to change this.
          </Text>
        )}
      </ListTile>
      <ConfirmSheet visible={!!ending} title={`Remove ${ending?.name ?? 'this person'}?`} message="They’ll stop seeing how you’re doing straight away." confirmLabel="Remove" destructive onConfirm={end} onCancel={() => setEnding(null)} />
    </BentoScreen>
  );
}
