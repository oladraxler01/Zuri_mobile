import React from 'react';
import { router } from 'expo-router';
import type { Href } from 'expo-router';
import { useInstitution } from '@/context/institution-context';
import { ScreenShell, Panel, Grid, StatTile, HBarList, InfoNote } from '@/components/dashboard';
import { EmptyState } from '@/components/states/state-view';
import { AICostsPanel } from '@/components/admin/ai-costs-panel';
import { SchoolReportPanel } from '@/components/admin/school-report-panel';
import { SchoolState } from '@/components/admin/school-state';
import { useSchoolWords } from '@/context/school-words-context';
import { capital } from '@/utils/school-words';

/** School analytics: only figures the server has (enrolment, published work, AI cost). */
export default function InstitutionAnalyticsScreen() {
  const words = useSchoolWords();
  const { courses, can } = useInstitution();
  const byEnrolment = [...courses].sort((a, b) => (b.enrolled_count || 0) - (a.enrolled_count || 0));
  const maxEnrolled = Math.max(1, ...courses.map((c) => c.enrolled_count || 0));
  const byPublished = [...courses].sort((a, b) => (b.published_items || 0) - (a.published_items || 0));
  const maxPublished = Math.max(1, ...courses.map((c) => c.published_items || 0));
  const published = courses.reduce((n, c) => n + (c.published_items || 0), 0);
  const enrolled = courses.reduce((n, c) => n + (c.enrolled_count || 0), 0);

  return (
    <ScreenShell eyebrow="ANALYTICS" title="Analytics">
      <SchoolState>
        <Grid min={150}>
          <StatTile label={`${capital(words.courses)} taught`} value={`${courses.length}`} icon="library-outline" />
          <StatTile label="Enrolments" value={enrolled.toLocaleString()} icon="people-outline" />
          <StatTile label="Items published" value={`${published}`} icon="megaphone-outline" />
        </Grid>

        {courses.length ? (
          <Grid min={340}>
            <Panel title={`Enrolment by ${words.course}`} subtitle={`Students enrolled on Zuri · tap a ${words.course}`}>
              <HBarList
                rows={byEnrolment.map((c) => ({ label: `${c.code} · ${c.title}`, value: c.enrolled_count || 0 }))}
                max={maxEnrolled}
                format={(v) => `${v}`}
                onPressRow={(i) => router.push(`/admin/course/${byEnrolment[i].id}` as Href)}
              />
            </Panel>
            <Panel title={`Published by ${words.teachers}`} subtitle="Announcements, quizzes, revision packs and assessments">
              <HBarList
                rows={byPublished.map((c) => ({ label: `${c.code} · ${c.title}`, value: c.published_items || 0 }))}
                max={maxPublished}
                format={(v) => `${v}`}
                onPressRow={(i) => router.push(`/admin/course/${byPublished[i].id}` as Href)}
              />
            </Panel>
          </Grid>
        ) : (
          <EmptyState compact icon="bar-chart-outline" title={`No ${words.courses} yet`} message={`Figures appear once your ${words.teachers} add the ${words.courses} they teach.`} />
        )}

        {can('report.view') && <SchoolReportPanel />}

        {can('school.manage') && <AICostsPanel />}

        <InfoNote text="Engagement over time and system health for the whole school aren't available yet." />
      </SchoolState>
    </ScreenShell>
  );
}
