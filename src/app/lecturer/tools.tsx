import React, { useEffect } from 'react';
import { View, Text, Pressable } from 'react-native';
import { router } from 'expo-router';
import type { Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useLecturer } from '@/context/lecturer-context';
import { ScreenShell, Grid, Panel, ListRow, Divider, StatusBadge } from '@/components/dashboard';
import { atSecondary, refreshAccess, useAccess } from '@/services/access-api';
import type { IoniconName } from '@/types/lecture';
import { formatDue } from '@/utils/planner';
import { formatLectureDate } from '@/utils/time';
import { useSchoolWords } from '@/context/school-words-context';
import { capital } from '@/utils/school-words';
import { makeStyles, useTheme } from '@/theme';

/** Teaching tools: generate quizzes and revision material, assessments, announcements. */
export default function LecturerToolsScreen() {
  const words = useSchoolWords();
  const { courses, quizzes, packs, assessments, announcements } = useLecturer();
  const access = useAccess();
  useEffect(() => {
    if (!access) refreshAccess().catch(() => {});
  }, [access]);
  const code = (id: string) => courses.find((c) => c.id === id)?.code ?? '';

  return (
    <ScreenShell eyebrow="TEACHING TOOLS" title="Tools">
      <Grid min={240}>
        {atSecondary(access, 'lecturer') && (
          <Tool icon="ribbon-outline" title="Results" desc="Enter your classes’ scores and comments for the term." onPress={() => router.push('/teach/results' as Href)} />
        )}
        <Tool
          icon="help-circle-outline"
          title="Generate quiz"
          desc={`Questions from a ${words.lecture} you recorded or a material you uploaded.`}
          onPress={() => router.push('/teach/quiz/new' as Href)}
        />
        <Tool
          icon="layers-outline"
          title="Revision material"
          desc={`A revision pack built from your ${words.lectures} and the class's weak topics.`}
          onPress={() => router.push({ pathname: '/teach/revision/[id]', params: { id: 'new' } } as any)}
        />
        <Tool
          icon="create-outline"
          title="Create assessment"
          desc="Set an assignment, test or exam; students get it on their Plan."
          onPress={() => router.push('/teach/assessment' as Href)}
        />
        <Tool
          icon="megaphone-outline"
          title={`${capital(words.course)} announcement`}
          desc={`Send a message to everyone in a ${words.course}.`}
          onPress={() => router.push('/teach/announcement' as Href)}
        />
      </Grid>

      <Grid min={320}>
        <Panel title="Quizzes" subtitle={quizzes.length ? undefined : 'None yet'}>
          {quizzes.map((q, i) => (
            <View key={q.id}>
              {i > 0 && <Divider />}
              <ListRow
                icon="help-circle-outline"
                title={q.title}
                subtitle={`${code(q.courseId)} · ${q.questions.length} questions · ${q.source}${notSynced(q)}`}
                right={<StatusBadge status={q.status === 'published' ? 'good' : 'warning'} label={q.status === 'published' ? 'Published' : 'Draft'} />}
                onPress={() => router.push(`/teach/quiz/${q.id}` as Href)}
              />
            </View>
          ))}
        </Panel>

        <Panel title="Revision packs" subtitle={packs.length ? undefined : 'None yet'}>
          {packs.map((p, i) => (
            <View key={p.id}>
              {i > 0 && <Divider />}
              <ListRow
                icon="layers-outline"
                title={p.title}
                subtitle={`${code(p.courseId)} · ${p.sections.length} sections${notSynced(p)}`}
                right={<StatusBadge status={p.published ? 'good' : 'warning'} label={p.published ? 'Shared' : 'Draft'} />}
                onPress={() => router.push(`/teach/revision/${p.id}` as Href)}
              />
            </View>
          ))}
        </Panel>
      </Grid>

      <Grid min={320}>
        <Panel title="Assessments" subtitle={assessments.length ? undefined : 'None yet'}>
          {[...assessments]
            .sort((a, b) => a.dueAt.localeCompare(b.dueAt))
            .map((a, i) => (
              <View key={a.id}>
                {i > 0 && <Divider />}
                <ListRow icon="calendar-outline" title={a.title} subtitle={`${code(a.courseId)} · ${a.kind} · ${formatDue(a.dueAt)}${notSynced(a)}`} />
              </View>
            ))}
        </Panel>

        <Panel
          title="Announcement history"
          subtitle={announcements.length ? undefined : 'None yet'}
          action={{ label: 'New', onPress: () => router.push('/teach/announcement' as Href) }}
        >
          {announcements.slice(0, 6).map((a, i) => (
            <View key={a.id}>
              {i > 0 && <Divider />}
              <ListRow
                icon={a.important ? 'alert-circle-outline' : 'megaphone-outline'}
                title={a.title}
                subtitle={`${code(a.courseId)} · ${formatLectureDate(a.createdAt)}${notSynced(a)}`}
              />
            </View>
          ))}
        </Panel>
      </Grid>
    </ScreenShell>
  );
}

function Tool({ icon, title, desc, onPress }: { icon: IoniconName; title: string; desc: string; onPress: () => void }) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <Pressable style={({ pressed }) => [styles.tool, pressed && { opacity: 0.9 }]} onPress={onPress} accessibilityRole="button">
      <View style={styles.toolIcon}>
        <Ionicons name={icon} size={22} color={colors.text} />
      </View>
      <Text style={styles.toolTitle}>{title}</Text>
      <Text style={styles.toolDesc}>{desc}</Text>
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  tool: { backgroundColor: t.colors['surface-raised'], borderRadius: t.radius.lg, padding: t.space[4], minHeight: 150 , boxShadow: t.shadows.card },
  toolIcon: { width: 44, height: 44, borderRadius: t.radius.md, backgroundColor: t.colors.tint, alignItems: 'center', justifyContent: 'center', marginBottom: t.space[3] },
  toolTitle: { ...t.type['title-2'], color: t.colors.text },
  toolDesc: { ...t.type.footnote, color: t.colors['text-muted'], marginTop: t.space[1] },
}));

/** Shown on anything still waiting to reach the server. */
function notSynced(x: { synced?: boolean }): string {
  return x.synced === false ? ' · Not synced yet' : '';
}
