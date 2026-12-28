import React, { useEffect, useState } from 'react';
import { Redirect, router, type Href } from 'expo-router';
import { BentoScreen, ListTile, TileRow, type IconName } from '@/components/bento';
import { Chip, Skeleton, StateView } from '@/theme';
import { FEATURES } from '@/constants/features';
import { ROLE_HOME, useSession, type UserRole } from '@/context/session-context';
import { useInstitution } from '@/context/institution-context';
import { useLecturer } from '@/context/lecturer-context';
import { useSchoolWords } from '@/context/school-words-context';
import { refreshAccess, roleLine, useAccess } from '@/services/access-api';
import { capital } from '@/utils/school-words';

const ICON: Record<UserRole, IconName> = {
  student: 'school-outline',
  lecturer: 'easel-outline',
  institution: 'business-outline',
  parent: 'people-outline',
};

/**
 * Switch account: every way this person uses Zuri (student, lecturer, each
 * school they help run, parent), from the server.
 */
export default function AccountsScreen() {
  // Only the student app can open for now, so there is nothing to switch to.
  if (FEATURES.studentOnlyLaunch) return <Redirect href={'/' as Href} />;
  return <Accounts />;
}

function Accounts() {
  const { role, setRole, user } = useSession();
  const { institutionId, chooseSchool } = useInstitution();
  const lecturer = useLecturer();
  const words = useSchoolWords();
  const access = useAccess();
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');

  const load = () =>
    refreshAccess().then(
      () => setStatus('ready'),
      () => setStatus('error')
    );
  useEffect(() => {
    load();
  }, []);

  const open = (next: UserRole, school?: string) => {
    if (school) chooseSchool(school);
    setRole(next);
    router.replace(next === 'lecturer' && !lecturer.profile.onboarded ? ('/onboarding/lecturer-setup' as Href) : ROLE_HOME[next]);
  };

  const accounts = access?.accounts ?? [];
  const schools = [...new Set(accounts.filter((a) => a.type === 'school').map((a) => a.institution_id))];
  const rows = [
    // Several roles at one school open the same app, with everything they allow together.
    ...schools.map((id) => {
      const mine = accounts.filter((a) => a.type === 'school' && a.institution_id === id);
      return { key: `school:${id}`, role: 'institution' as const, school: id, title: mine.map(roleLine).join(', '), meta: mine[0].institution_name ?? 'Your school' };
    }),
    ...accounts
      .filter((a) => a.type !== 'school')
      .map((a) => ({
        key: `${a.type}:${a.institution_id}`,
        role: a.type as UserRole,
        school: undefined,
        title: a.type === 'lecturer' ? (a.institution_kind === 'secondary' ? 'Teacher' : 'Lecturer') : 'Student',
        meta: [a.institution_name, a.status === 'pending' ? 'Waiting for your school to confirm' : null].filter(Boolean).join(' · '),
      })),
    ...(access?.children
      ? [{ key: 'parent', role: 'parent' as const, school: undefined, title: 'Parent', meta: `${access.children} ${access.children === 1 ? 'student' : 'students'}` }]
      : []),
  ];
  // The app that's open now is always listed, also when the server doesn't know it (a student with no school).
  if (role && !rows.some((r) => r.role === role))
    rows.push({ key: role, role, school: undefined, title: role === 'institution' ? 'School' : role === 'lecturer' ? capital(words.teacher) : role[0].toUpperCase() + role.slice(1), meta: 'On this phone' });

  return (
    <BentoScreen back title="Switch account" subtitle={user?.email} edges={['top', 'bottom']} onRefresh={load}>
      {status === 'loading' && !access ? (
        <Skeleton height={160} rounded="lg" />
      ) : (
        <ListTile title="Your accounts">
          {rows.map((r) => {
            const here = r.role === role && (!r.school || r.school === institutionId);
            return (
              <TileRow
                key={r.key}
                icon={ICON[r.role]}
                title={r.title}
                meta={r.meta}
                trailing={here ? <Chip label="Open now" status="success" /> : undefined}
                onPress={here ? undefined : () => open(r.role, r.school)}
              />
            );
          })}
        </ListTile>
      )}
      {status === 'error' && <StateView kind="error" body="Couldn’t check your accounts. Check your connection and try again." actionLabel="Try again" onAction={load} />}
      <ListTile index={2} title="Add another">
        <TileRow icon="people-outline" title="I’m a parent or guardian" meta="Link to a student with their code" onPress={() => router.push('/parent/link' as Href)} />
        {role !== 'student' && !rows.some((r) => r.role === 'student') && (
          <TileRow icon="school-outline" title="I’m a student" meta={`Set up your ${words.courses} and timetable`} onPress={() => router.push('/onboarding/institution' as Href)} />
        )}
        <TileRow icon="business-outline" title="I help run a school" meta={`Your school’s administrator adds you by email${user?.email ? `: ${user.email}` : ''}`} />
      </ListTile>
    </BentoScreen>
  );
}
