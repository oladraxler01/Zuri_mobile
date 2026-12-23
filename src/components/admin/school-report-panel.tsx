import React, { useEffect, useState } from 'react';
import { Share, View } from 'react-native';
import { Button, makeStyles, Skeleton, Text } from '@/theme';
import { Panel } from '@/components/dashboard';
import { useInstitution } from '@/context/institution-context';
import { getSchoolReport, type SchoolReport } from '@/services/companion';

/** The report as plain text, for an email or a meeting. */
export function reportText(r: SchoolReport): string {
  return [
    `Zuri school report, ${r.from} to ${r.to}`,
    ...r.insights.map((i) => `- ${i}`),
    ...(r.classes.length ? ['', 'Classes (from student check-ins)', ...r.classes.map((c) => `- ${c.course_code}: ${c.held} held, ${c.cancelled} cancelled, ${c.moved} moved`)] : []),
    ...(r.topics.length ? ['', 'Topics students find hard', ...r.topics.map((t) => `- ${t.course_code}, ${t.topic}: average ${t.average}% (${t.students} students)`)] : []),
    '', r.note,
  ].join('\n');
}

/** School report: classes held and cancelled, hard topics and activity (GET /academic/companion/school-report). */
export function SchoolReportPanel() {
  const styles = useStyles();
  const { institutionId } = useInstitution();
  const [days, setDays] = useState(7);
  const [attempt, setAttempt] = useState(0);
  const asked = `${institutionId}:${days}:${attempt}`;
  const [answer, setAnswer] = useState<{ asked: string; report?: SchoolReport; error?: string } | null>(null);

  useEffect(() => {
    if (!institutionId) return;
    let live = true;
    getSchoolReport(days, institutionId)
      .then((report) => live && setAnswer({ asked, report }))
      .catch((e) => live && setAnswer({ asked, error: e instanceof Error ? e.message : 'Couldn’t load the report.' }));
    return () => {
      live = false;
    };
  }, [asked, days, institutionId]);

  if (!institutionId) return null;
  const now = answer?.asked === asked ? answer : null;
  const r = now?.report;

  return (
    <Panel title="School report" subtitle="What students’ activity says about teaching and learning">
      <View style={styles.stack}>
        <View style={styles.row}>
          {[7, 30].map((d) => (
            <Button key={d} size="sm" variant={days === d ? 'tonal' : 'text'} label={`Last ${d} days`} onPress={() => setDays(d)} />
          ))}
        </View>
        {!now ? <Skeleton height={96} /> : null}
        {now?.error ? (
          <>
            <Text style={styles.body}>{now.error}</Text>
            <Button size="sm" variant="secondary" label="Try again" onPress={() => setAttempt((n) => n + 1)} />
          </>
        ) : null}
        {r ? (
          <>
            {r.insights.length ? r.insights.map((i) => <Text key={i} style={styles.body}>{i}</Text>) : <Text style={styles.body}>Not enough activity yet. Figures appear once at least five students are using Zuri.</Text>}
            {r.classes.length ? <Text style={styles.head}>Classes</Text> : null}
            {r.classes.slice(0, 8).map((c) => <Text key={c.course_id} style={styles.line}>{`${c.course_code}: ${c.held} held, ${c.cancelled} cancelled, ${c.moved} moved`}</Text>)}
            {r.topics.length ? <Text style={styles.head}>Topics students find hard</Text> : null}
            {r.topics.map((t) => <Text key={`${t.course_id}${t.topic}`} style={styles.line}>{`${t.course_code}, ${t.topic}: average ${t.average}% (${t.students} students)`}</Text>)}
            <Text style={styles.note}>{r.note}</Text>
            {r.insights.length ? <Button size="sm" variant="secondary" icon="share-outline" label="Share report" onPress={() => Share.share({ message: reportText(r) }).catch(() => {})} /> : null}
          </>
        ) : null}
      </View>
    </Panel>
  );
}

const useStyles = makeStyles((t) => ({
  stack: { gap: t.space[3] },
  row: { flexDirection: 'row', gap: t.space[2] },
  head: { ...t.type.headline, color: t.colors.text },
  body: { ...t.type.callout, color: t.colors.text },
  line: { ...t.type.callout, color: t.colors['text-muted'] },
  note: { ...t.type.footnote, color: t.colors['text-muted'] },
}));
