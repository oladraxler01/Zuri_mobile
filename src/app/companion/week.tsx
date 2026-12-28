import React, { useState } from 'react';
import { Share } from 'react-native';
import { router, type Href } from 'expo-router';
import { Layer, leaveLayer, OneNumber, Statement, TextLink } from '@/components/layers';
import { useAcademic } from '@/context/academic-context';
import { useLectures } from '@/context/lectures-context';
import { useProgress } from '@/context/progress-context';
import { useCompanion } from '@/services/companion';
import { Button, Text } from '@/theme';
import { weekReport } from '@/utils/companion';
import { formatMinutes } from '@/utils/home-bento';
import { localDateKey } from '@/utils/planner';

const LAST = 3;

/** The student's own week, told in three screens. Made on the phone from what they did. */
export default function YourWeekScreen() {
  const { state } = useAcademic();
  const { lectures } = useLectures();
  const { events } = useProgress();
  const companion = useCompanion();
  const [at, setAt] = useState(1);
  const now = new Date();
  const r = weekReport({
    now,
    timetable: state.timetable,
    courses: state.courses,
    lectures,
    events,
    state: companion ?? { since: localDateKey(now), answers: {}, school: 'in_session' },
  });
  const from = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);
  const day = (d: Date) => d.toLocaleDateString([], { day: 'numeric', month: 'short' });
  const leave = () => leaveLayer('/(tabs)');
  const active = r.answered > 0 || r.minutes > 0;
  const shareWeek = () =>
    Share.share({
      message: `My week with Zuri: ${formatMinutes(r.minutes)} studied, ${r.answered} questions answered${r.accuracy === null ? '' : `, ${r.accuracy}% right`}, ${r.streak}-day streak. https://zurilearn.com`,
    }).catch(() => {});

  return (
    <Layer
      tone="forest"
      focus
      leave="close"
      onLeave={leave}
      label={`${day(from)} to ${day(now)}`}
      step={{ at, of: LAST }}
      footer={
        at < LAST ? (
          <Button label="Next" onPress={() => setAt(at + 1)} block />
        ) : (
          <>
            <Button label={r.weakest ? 'Practise it' : 'Practise now'} onPress={() => router.replace((r.weakest ? { pathname: '/study/session', params: { mode: 'weak' } } : '/study') as unknown as Href)} block />
            {active && <TextLink center label="Share my week" onPress={shareWeek} />}
          </>
        )
      }
    >
      {at === 1 && (
        <>
          <OneNumber value={formatMinutes(r.minutes)} label="studied" />
          <Text color="text-muted">{r.streak > 0 ? `${r.streak} ${r.streak === 1 ? 'day' : 'days'} in a row.` : 'Ten minutes tomorrow starts a new streak.'}</Text>
        </>
      )}
      {at === 2 && (
        <>
          <Statement>{r.answered ? `${r.answered} ${r.answered === 1 ? 'question' : 'questions'} answered${r.accuracy === null ? '' : `, ${r.accuracy}% right`}.` : 'No questions answered yet.'}</Statement>
          {!!r.insights[0] && <Text color="text-muted">{r.insights[0]}</Text>}
        </>
      )}
      {at === 3 && (
        <>
          <Statement>{r.weakest ? `${r.weakest} needs another look.` : 'Keep going next week.'}</Statement>
          {!!r.insights[1] && <Text color="text-muted">{r.insights[1]}</Text>}
        </>
      )}
    </Layer>
  );
}
