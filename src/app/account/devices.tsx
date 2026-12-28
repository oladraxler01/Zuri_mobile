import React, { useCallback, useEffect, useState } from 'react';
import { router } from 'expo-router';
import type { Href } from 'expo-router';
import { Layer, Row, Rows, TextLink } from '@/components/layers';
import { useSheet } from '@/components/layers/use-sheet';
import { BottomSheet, Button, Text } from '@/theme';
import { listSessions, logoutEverywhere, revokeSession, type DeviceSession } from '@/services/auth-api';
import { useSession } from '@/context/session-context';

/** Settings → Account → Signed-in devices (GET/DELETE /users/me/sessions, POST /auth/logout-all). */
export default function DevicesScreen() {
  const { user, signOut } = useSession();
  const [sessions, setSessions] = useState<DeviceSession[] | null>(null);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [sheet, setSheet] = useSheet<'one' | 'all'>();
  const [picked, setPicked] = useState<DeviceSession | null>(null);

  const load = useCallback(async () => {
    setError('');
    try {
      const list = await listSessions();
      list.sort((a, b) => Number(b.is_current) - Number(a.is_current) || b.last_active_at.localeCompare(a.last_active_at));
      setSessions(list);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'We couldn’t load your devices.');
      setSessions([]);
    }
  }, []);

  useEffect(() => {
    if (user) load();
  }, [user, load]);

  const remove = async (s: DeviceSession) => {
    setBusyId(s.id);
    try {
      await revokeSession(s.id);
      if (s.is_current) {
        signOut();
        router.replace('/onboarding/welcome' as Href);
        return;
      }
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'We couldn’t sign that device out.');
    } finally {
      setBusyId(null);
    }
  };

  const signOutAll = async () => {
    setSheet(null);
    setBusyId('all');
    try {
      await logoutEverywhere();
      signOut();
      router.replace('/onboarding/welcome' as Href);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'We couldn’t sign out your devices.');
      setBusyId(null);
    }
  };

  return (
    <>
      <Layer
        leave="back"
        leaveTo="/settings/account"
        title="Signed-in devices"
        onRefresh={user ? load : undefined}
        footer={user && sessions?.length ? <Button variant="secondary" label="Sign out everywhere" loading={busyId === 'all'} disabled={!!busyId} onPress={() => setSheet('all')} block /> : undefined}
      >
        {!!error && (
          <Text color="danger" accessibilityLiveRegion="polite">
            {error}
          </Text>
        )}
        {!user ? (
          <Text color="text-muted">Sign in to see your devices.</Text>
        ) : sessions === null ? (
          <Text color="text-muted">Loading…</Text>
        ) : sessions.length === 0 ? (
          <TextLink label="Try again" onPress={load} />
        ) : (
          <Rows>
            {sessions.map((s) => (
              <Row
                key={s.id}
                icon={isPhone(s) ? 'phone-portrait-outline' : 'laptop-outline'}
                title={s.is_current ? `This ${isPhone(s) ? 'phone' : 'browser'}` : describe(s)}
                hint={s.is_current ? 'Now' : when(s.last_active_at)}
                onPress={s.is_current ? undefined : () => { setPicked(s); setSheet('one'); }}
              />
            ))}
          </Rows>
        )}
      </Layer>
      <BottomSheet
        visible={sheet === 'one'}
        onDismiss={() => setSheet(null)}
        title={picked ? describe(picked) : ''}
        primary={{ label: 'Sign it out', variant: 'danger', onPress: () => { setSheet(null); if (picked) remove(picked); } }}
        secondary={{ label: 'It’s mine, keep it', onPress: () => setSheet(null) }}
      >
        <Text color="text-muted">{picked ? [picked.location, picked.ip_address, `Last used ${when(picked.last_active_at).toLowerCase()}`].filter(Boolean).join(' · ') : ''}</Text>
      </BottomSheet>
      <BottomSheet
        visible={sheet === 'all'}
        onDismiss={() => setSheet(null)}
        title="Sign out everywhere?"
        primary={{ label: 'Sign out', variant: 'danger', onPress: signOutAll }}
        secondary={{ label: 'Cancel', onPress: () => setSheet(null) }}
      >
        <Text>You’ll need to sign in again here too.</Text>
      </BottomSheet>
    </>
  );
}

const isPhone = (s: DeviceSession) => /mobile|phone|android|ios/i.test(`${s.device_type} ${s.os}`);

function describe(s: DeviceSession) {
  const name = s.device_name?.trim();
  if (name) return name;
  const parts = [s.os, s.browser].filter((x) => x && x.trim());
  return parts.length ? parts.join(' · ') : 'Unknown device';
}

function when(iso: string) {
  const t = new Date(iso).getTime();
  if (!t) return 'Recently';
  const mins = Math.round((Date.now() - t) / 60000);
  if (mins < 2) return 'Now';
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs} h ago`;
  return new Date(iso).toLocaleDateString();
}
