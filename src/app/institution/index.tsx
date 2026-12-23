import React from 'react';
import { router } from 'expo-router';
import type { Href } from 'expo-router';
import { BentoScreen, ListTile, NumberTile, Pair, Tile, TileRow, type IconName } from '@/components/bento';
import { Chip, StateView, Text } from '@/theme';
import { SchoolState } from '@/components/admin/school-state';
import { useInstitution } from '@/context/institution-context';
import { useSchoolWords } from '@/context/school-words-context';
import { schoolWords } from '@/utils/school-words';
import { roleLine } from '@/services/access-api';

const go = (href: string) => () => router.push(href as Href);
const n = (count: number, one: string, many = `${one}s`) => `${count.toLocaleString()} ${count === 1 ? one : many}`;

/**
 * The school at a glance, for whoever is looking: a VC sees all of it, a dean
 * their faculty, a head of department their department. What needs someone
 * comes first.
 */
export default function InstitutionOverviewScreen() {
  const { hierarchy, courses, lecturers, requests, overview, accounts, can, reload } = useInstitution();
  const secondary = overview?.institution_kind === 'secondary';
  // The overview says which school this is; until it loads, the account's own school.
  const account = useSchoolWords();
  const words = overview ? schoolWords(secondary ? 'secondary' : 'university') : account;
  const { teacher, course } = words;
  const role = accounts.map(roleLine).join(', ');
  const t = overview?.totals;
  const checks = can('staff.approve') ? lecturers.filter((l) => l.verification === 'pending').length : 0;
  const unowned = courses.filter((c) => c.former_staff);
  const reviews = t?.open_reviews ?? 0;

  const todo: { icon: IconName; title: string; meta?: string; href: string }[] = [
    ...(requests.length ? [{ icon: 'person-add-outline' as const, title: `${n(requests.length, 'person wants', 'people want')} to teach here`, meta: 'Approve only people you know are staff', href: '/admin/lecturers' }] : []),
    ...(checks ? [{ icon: 'id-card-outline' as const, title: `${n(checks, 'staff ID')} to check`, href: '/admin/lecturers' }] : []),
    ...(unowned.length ? [{ icon: 'swap-horizontal-outline' as const, title: `${n(unowned.length, `${course} has`, `${course}s have`)} no ${teacher}`, meta: can('courses.manage') ? `Hand ${unowned.length === 1 ? 'it' : 'them'} to someone else` : undefined, href: `/admin/course/${unowned[0].id}` }] : []),
    ...(reviews ? [{ icon: 'eye-outline' as const, title: `${n(reviews, 'review')} not closed`, href: '/admin/reviews' }] : []),
  ];
  const unplaced = can('school.manage') ? (overview?.unplaced_courses ?? 0) : 0;
  const needsUnit = accounts.length > 0 && accounts.every((a) => a.needs_unit);
  const departments = overview?.departments ?? [];

  return (
    <BentoScreen eyebrow={role || hierarchy?.code || 'School'} title={overview?.institution_name || hierarchy?.name || 'Your school'} onRefresh={reload}>
      <SchoolState>
        {needsUnit && <StateView kind="empty" icon="git-branch-outline" title="Your department isn’t set yet" body={`Ask your school’s administrator to give you the role again and choose your ${words.faculty} or department.`} />}

        {todo.length > 0 ? (
          <ListTile index={1} title="Needs someone">
            {todo.map((x) => (
              <TileRow key={x.title} icon={x.icon} title={x.title} meta={x.meta} onPress={go(x.href)} />
            ))}
          </ListTile>
        ) : (
          !needsUnit && (
            <Tile index={1} tone="inverse">
              <Text variant="title-2" color="text-on-inverse">
                Nothing is waiting
              </Text>
              <Text variant="footnote" color="text-on-inverse-muted">
                New requests, checks and reviews show here first.
              </Text>
            </Tile>
          )
        )}

        <Pair>
          {t && <NumberTile index={2} tone="tint" label="Students" value={t.students.toLocaleString()} onPress={go('/admin/students')} />}
          <NumberTile index={3} label={`${teacher}s`} value={(t?.lecturers ?? lecturers.length).toLocaleString()} onPress={can('staff.view') ? go('/admin/lecturers') : undefined} />
        </Pair>
        <Pair>
          <NumberTile index={4} label={`${course}s`} value={(t?.courses ?? courses.length).toLocaleString()} note="taught on Zuri" onPress={can('courses.view') ? go('/institution/academics') : undefined} />
          {t && <NumberTile index={5} label="Gone quiet" value={t.quiet.toLocaleString()} note={`nothing posted in ${overview!.quiet_after_days} days`} onPress={go('/institution/analytics')} />}
        </Pair>

        <ListTile index={6} title="Work with your school">
          {secondary && can('classes.view') && <TileRow icon="ribbon-outline" title="Classes" meta={can('results.view') ? 'Results and report cards, class by class' : 'Who is in each class'} onPress={go('/admin/classes')} />}
          {secondary && can('fees.view') && <TileRow icon="receipt-outline" title="Fees" meta="Who has paid this term, and who owes" onPress={go('/admin/fees')} />}
          {can('reviews.view') && <TileRow icon="eye-outline" title="Reviews" meta={`Ask about a ${course} or department, and keep the answer`} onPress={go('/admin/reviews')} />}
          {can('people.appoint') && <TileRow icon="key-outline" title="Roles" meta={words.schoolRoles} onPress={go('/admin/people')} />}
          {can('notices.view') && <TileRow icon="megaphone-outline" title="Notices" meta={can('notices.send') ? 'Write to students and staff' : 'What was sent'} onPress={go('/admin/settings/notifications')} />}
          {can('audit.view') && <TileRow icon="list-outline" title="Activity log" meta="Who did what, and when" onPress={go('/admin/settings/audit')} />}
        </ListTile>

        {departments.length > 0 && (
          <ListTile index={7} title={overview!.whole_school ? 'Departments' : 'Your departments'}>
            {departments.map((d) => (
              <TileRow
                key={d.id}
                icon="git-branch-outline"
                title={d.name}
                meta={[n(d.lecturers, teacher), n(d.courses, course), d.quiet ? `${d.quiet} quiet` : null].filter(Boolean).join(' · ')}
                trailing={d.without_lecturer ? <Chip label={`${d.without_lecturer} with no ${teacher}`} status="warning" /> : d.open_reviews ? <Chip label={n(d.open_reviews, 'review')} icon="eye-outline" /> : undefined}
                onPress={go(`/admin/faculty/${d.faculty_id}`)}
              />
            ))}
          </ListTile>
        )}
        {unplaced > 0 && (
          <Text variant="footnote" color="text-muted">
            {n(unplaced, `${course} isn’t`, `${course}s aren’t`)} in a department, so no head of department sees {unplaced === 1 ? 'it' : 'them'}. Open the {course} to place it.
          </Text>
        )}
      </SchoolState>
    </BentoScreen>
  );
}
