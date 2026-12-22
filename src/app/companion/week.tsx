import React from 'react';
import { Share, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { Button, Card, makeStyles, Text } from '@/theme';
import { CompanionScreen } from '@/components/companion-screen';
import { useAcademic } from '@/context/academic-context';
import { useLectures } from '@/context/lectures-context';
import { useProgress } from '@/context/progress-context';
import { useCompanion } from '@/services/companion';
import { weekReport } from '@/utils/companion';
import { localDateKey } from '@/utils/planner';
import { formatDuration } from '@/utils/time';

/** The student's own week, made on the phone from what they did. */
export default function YourWeekScreen() {
  const styles = useStyles();
  const { state } = useAcademic();
  const { lectures } = useLectures();
  const { events } = useProgress();
  const companion = useCompanion();
  const now = new Date();
  const r = weekReport({
    now, timetable: state.timetable, courses: state.courses, lectures, events,
    state: companion ?? { since: localDateKey(now), answers: {}, school: 'in_session' },
  });
  const from = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);
  const day = (d: Date) => d.toLocaleDateString([], { day: 'numeric', month: 'short' });
  const stats = [
    { label: 'Studied', value: formatDuration(r.minutes * 60) },
    { label: 'Questions answered', value: `${r.answered}` },
    { label: 'Answered right', value: r.accuracy === null ? '–' : `${r.accuracy}%` },
    { label: 'Day streak', value: `${r.streak}` },
  ];
  const message = `My week with Zuri: ${formatDuration(r.minutes * 60)} studied, ${r.answered} questions answered${r.accuracy === null ? '' : `, ${r.accuracy}% right`}, ${r.streak}-day streak. https://zurilearn.com`;

  return (
    <CompanionScreen eyebrow={`${day(from)} TO ${day(now)}`.toUpperCase()} title="Your week">
      <View style={styles.grid}>
        {stats.map((s) => (
          <View key={s.label} style={styles.stat} accessible accessibilityLabel={`${s.label}: ${s.value}`}>
            <Text style={styles.value}>{s.value}</Text>
            <Text style={styles.label}>{s.label}</Text>
          </View>
        ))}
      </View>
      <Card eyebrow="WHAT ZURI NOTICED">
        <View style={styles.list}>
          {r.insights.map((i) => <Text key={i} style={styles.body}>{i}</Text>)}
        </View>
      </Card>
      {r.weakest ? <Button block label={`Practise ${r.weakest}`} onPress={() => router.push('/study' as Href)} /> : <Button block label="Practise now" onPress={() => router.push('/study' as Href)} />}
      {r.answered || r.minutes ? <Button block variant="secondary" icon="share-outline" label="Share my week" onPress={() => Share.share({ message }).catch(() => {})} /> : null}
    </CompanionScreen>
  );
}

const useStyles = makeStyles((t) => ({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[3] },
  stat: { flexGrow: 1, flexBasis: '45%', backgroundColor: t.colors['surface-raised'], borderRadius: t.radius.lg, borderWidth: 1, borderColor: t.colors.border, padding: t.space[4], gap: t.space[1] },
  value: { ...t.type.stat, color: t.colors.text },
  label: { ...t.type.footnote, color: t.colors['text-muted'] },
  list: { gap: t.space[3], marginTop: t.space[2] },
  body: { ...t.type.callout, color: t.colors.text },
}));
