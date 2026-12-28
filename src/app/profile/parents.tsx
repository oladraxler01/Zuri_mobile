import React, { useState } from 'react';
import { Layer, Row, Rows, TextLink } from '@/components/layers';
import { GuardianCodeTile } from '@/components/guardian-code';
import { ConfirmSheet } from '@/components/ui/confirm-sheet';
import { BottomSheet, Text } from '@/theme';
import { FEATURES } from '@/constants/features';
import { useSchoolWords } from '@/context/school-words-context';
import { useSession } from '@/context/session-context';
import { useLoaded } from '@/hooks/use-loaded';
import { useAccess } from '@/services/access-api';
import { getMyGuardians, makeGuardianCode, unlinkGuardian, type Guardian } from '@/services/parent-api';
import { dayLabel } from '@/utils/time';

/** The student's side: who can see their summary, a code for someone new, and ending it. */
export default function MyParentsScreen() {
  return <MyParents />;
}

function MyParents() {
  const words = useSchoolWords();
  const { user } = useSession();
  const access = useAccess();
  const { data, error, loading, reload, setData } = useLoaded(user?.id ?? null, getMyGuardians);
  const [ending, setEnding] = useState<Guardian | null>(null);
  const [problem, setProblem] = useState('');
  const [asking, setAsking] = useState(false);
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
    <>
      <Layer leave="back" leaveTo="/settings" title="Who can follow you" onRefresh={user ? reload : undefined}>
        {!user && <Text color="text-muted">Sign in to see who follows you.</Text>}
        {loading && <Text color="text-muted">Loading…</Text>}
        {error && (
          <>
            <Text color="danger">{error}</Text>
            <TextLink label="Try again" onPress={reload} />
          </>
        )}
        {data && !data.length && <Text color="text-muted">No one.</Text>}
        {!!data?.length && (
          <Rows>
            {data.map((g) => (
              <Row
                key={g.id}
                icon="person-outline"
                title={g.name ?? 'Someone'}
                hint={[g.relation, g.since ? `since ${dayLabel(g.since)}` : null].filter(Boolean).join(' · ') || undefined}
                accessibilityLabel={g.can_remove ? `Remove ${g.name ?? 'this person'}` : undefined}
                onPress={g.can_remove ? () => setEnding(g) : undefined}
              />
            ))}
          </Rows>
        )}
        {!!problem && <Text color="danger">{problem}</Text>}
        {user && !schoolDecides && !FEATURES.studentOnlyLaunch && <GuardianCodeTile index={2} make={() => makeGuardianCode()} who="someone you trust" />}
        <TextLink label="What do they see?" onPress={() => setAsking(true)} />
      </Layer>
      <BottomSheet visible={asking} onDismiss={() => setAsking(false)} title="What they see" primary={{ label: 'OK', onPress: () => setAsking(false) }}>
        <Text>
          Your {words.courses} and {words.teachers}, work your {words.teachers} set, how many days you studied this week, and school notices to parents.
        </Text>
        <Text color="text-muted">
          Never your chats, notes, recordings, scores, private {words.courses} or your own planner.
        </Text>
        {schoolDecides && <Text color="text-muted">Your school decides who your parents are on Zuri. Ask the school office to change this.</Text>}
      </BottomSheet>
      <ConfirmSheet visible={!!ending} title={`Remove ${ending?.name ?? 'this person'}?`} message="They’ll stop seeing how you’re doing straight away." confirmLabel="Remove" destructive onConfirm={end} onCancel={() => setEnding(null)} />
    </>
  );
}
