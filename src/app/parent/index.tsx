import React from 'react';
import { router, type Href } from 'expo-router';
import { BentoScreen, ListTile, Tile, TileRow } from '@/components/bento';
import { Button, Skeleton, StateView, Text } from '@/theme';
import { RoleGate } from '@/components/role-gate';
import { useSession } from '@/context/session-context';
import { useLoaded } from '@/hooks/use-loaded';
import { getChildren, type ChildCard } from '@/services/parent-api';

/** Parent home: the students they're linked to. */
export default function ParentHomeScreen() {
  return (
    <RoleGate role="parent">
      <Children />
    </RoleGate>
  );
}

export const childPlace = (c: ChildCard) => [c.class_name, c.institution_name].filter(Boolean).join(' · ');

function Children() {
  const { user, signOut } = useSession();
  const { data, error, loading, reload } = useLoaded(user?.id ?? null, getChildren);
  return (
    <BentoScreen eyebrow="Parent" title="Your children" onRefresh={reload}>
      {loading && <Skeleton height={120} rounded="lg" />}
      {error && <StateView kind="error" body={error} actionLabel="Try again" onAction={reload} />}
      {data?.length === 0 && (
        <StateView
          kind="empty"
          icon="people-outline"
          title="No one linked yet"
          body="Ask your child, or their school, for a parent code."
          actionLabel="Enter a code"
          onAction={() => router.push('/parent/link' as Href)}
        />
      )}
      {data?.map((c, i) => (
        <Tile key={c.id} index={i + 1} tone={i === 0 ? 'inverse' : 'raised'} onPress={() => router.push(`/parent/${c.id}` as Href)} accessibilityLabel={`Open ${c.name ?? 'student'}, ${childPlace(c)}`}>
          <Text variant="title-2" color={i === 0 ? 'text-on-inverse' : 'text'}>
            {c.name ?? 'Student'}
          </Text>
          <Text variant="footnote" color={i === 0 ? 'text-on-inverse-muted' : 'text-muted'}>
            {childPlace(c)}
          </Text>
        </Tile>
      ))}
      {!!data?.length && (
        <ListTile index={data.length + 1}>
          <TileRow icon="add-outline" title="Add another child" meta="With a code from them or their school" onPress={() => router.push('/parent/link' as Href)} />
        </ListTile>
      )}
      <ListTile index={(data?.length ?? 0) + 2} title="Account">
        <TileRow icon="swap-horizontal-outline" title="Switch account" meta={user?.email} onPress={() => router.push('/accounts' as Href)} />
        <TileRow icon="contrast-outline" title="Appearance" meta="Light, dark, or the same as your phone" onPress={() => router.push('/settings/appearance' as Href)} />
        <TileRow icon="person-circle-outline" title="Account settings" meta="Password, sign-in, delete account" onPress={() => router.push('/settings/account' as Href)} />
      </ListTile>
      <Button
        label="Sign out"
        variant="text"
        icon="log-out-outline"
        onPress={() => {
          signOut();
          router.replace('/onboarding/welcome' as Href);
        }}
      />
    </BentoScreen>
  );
}
