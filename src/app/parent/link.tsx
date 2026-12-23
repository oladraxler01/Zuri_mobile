import React, { useState } from 'react';
import { router, type Href } from 'expo-router';
import { BentoScreen, ListTile } from '@/components/bento';
import { Button, Chip, StateView, Text, TextField } from '@/theme';
import { View } from 'react-native';
import { useSession } from '@/context/session-context';
import { refreshAccess } from '@/services/access-api';
import { linkChild } from '@/services/parent-api';

const RELATIONS = ['Mother', 'Father', 'Guardian'];

/** Link to a student with a one-time code. This is what makes someone a parent on Zuri. */
export default function LinkChildScreen() {
  const { user, role, completeOnboarding, setRole } = useSession();
  const [code, setCode] = useState('');
  const [relation, setRelation] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (!user)
    return (
      <BentoScreen back title="Link to your child" edges={['top', 'bottom']}>
        <StateView kind="empty" icon="person-outline" title="Sign in first" body="Make an account or sign in, then enter the code." actionLabel="Sign in" onAction={() => router.replace('/onboarding/sign-in' as Href)} />
      </BentoScreen>
    );

  const link = async () => {
    setBusy(true);
    setError('');
    try {
      const child = await linkChild(code, relation);
      refreshAccess().catch(() => {});
      // Their first app on Zuri: onboarding ends here. Otherwise they're just switching to it.
      if (role) setRole('parent');
      else completeOnboarding('parent');
      router.dismissAll?.();
      router.replace('/parent' as Href);
      router.push(`/parent/${child.id}` as Href);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Couldn’t link. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <BentoScreen back title="Link to your child" subtitle="Enter the code they or their school gave you. It works once and lasts 7 days." edges={['top', 'bottom']}>
      <ListTile>
        <TextField label="Parent code" value={code} onChangeText={setCode} placeholder="ABCDE-FGHJK" autoCapitalize="characters" autoCorrect={false} maxLength={14} error={error || undefined} />
        <Text variant="subhead">You are their</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {RELATIONS.map((r) => (
            <Chip key={r} label={r} role="radio" selected={relation === r} onPress={() => setRelation(relation === r ? '' : r)} />
          ))}
        </View>
        <Button block label="Link" loading={busy} disabled={code.replace(/[^a-z0-9]/gi, '').length < 10} onPress={link} />
      </ListTile>
      <ListTile index={2} title="Where to get a code">
        <Text variant="callout" color="text-muted">
          At university, your child makes it in Zuri: Profile, then Parents and guardians. At secondary school, ask the school office.
        </Text>
      </ListTile>
    </BentoScreen>
  );
}
