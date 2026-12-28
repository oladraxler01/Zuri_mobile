import React, { useEffect, useRef, useState } from 'react';
import { Layer, Row, Rows } from '@/components/layers';
import { useSheet } from '@/components/layers/use-sheet';
import { PickSheet } from '@/components/ui/pick-sheet';
import { useAcademic } from '@/context/academic-context';
import { formatMinutes } from '@/utils/home-bento';
import { useSession } from '@/context/session-context';
import { completeGoal, createGoal, deleteGoal, listGoals } from '@/services/progress-api';
import { BottomSheet, Button, Text, TextField } from '@/theme';

const GPA_TARGETS = ['4.50+ (First Class)', '3.50–4.49 (Second Class Upper)', '2.40–3.49 (Second Class Lower)', 'Just pass every course'];

const HOURS = [6, 10, 14, 16, 20, 28];
/** The usual choices, plus whatever the student already had. */
const hourOptions = (now: number) => [...new Set([...HOURS, now])].sort((a, b) => a - b);

/** Goals: target GPA, weekly study hours and the student's own semester goals. */
export default function GoalsScreen() {
  const { state, updatePreferences, setAcademicInfo } = useAcademic();
  const p = state.preferences;
  const [text, setText] = useState('');
  const [sheet, setSheet] = useSheet<'result' | 'hours' | 'add' | 'goal'>();
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [syncNote, setSyncNote] = useState('');
  const { user } = useSession();
  const goalsRef = useRef(state.goals);
  goalsRef.current = state.goals;

  // Goals live in the account too (/analytics/goals): pull them in, and push any made offline.
  useEffect(() => {
    if (!user) return;
    (async () => {
      try {
        const server = await listGoals();
        let goals = [...goalsRef.current];
        const known = new Set(goals.map((g) => g.serverId).filter(Boolean));
        server
          .filter((s) => !known.has(s.id))
          .forEach((s) => goals.push({ id: `g_${s.id}`, serverId: s.id, text: s.title, done: s.is_completed }));
        goals = goals.map((g) => {
          const s = server.find((x) => x.id === g.serverId);
          return s && s.is_completed && !g.done ? { ...g, done: true } : g;
        });
        for (const g of goals.filter((x) => !x.serverId)) {
          const created = await createGoal(g.text);
          if (g.done) await completeGoal(created.id).catch(() => {});
          goals = goals.map((x) => (x.id === g.id ? { ...x, serverId: created.id } : x));
        }
        setAcademicInfo({ goals });
        setSyncNote('');
      } catch (e) {
        setSyncNote('Couldn’t sync your goals with your account right now.');
      }
    })();
  }, [user]);

  const add = async () => {
    if (!text.trim()) return;
    const goal = { id: `g_${Date.now().toString(36)}`, text: text.trim(), done: false };
    setAcademicInfo({ goals: [...state.goals, goal] });
    setText('');
    if (user) {
      try {
        const created = await createGoal(goal.text);
        setAcademicInfo({ goals: goalsRef.current.map((g) => (g.id === goal.id ? { ...g, serverId: created.id } : g)) });
      } catch {
        setSyncNote('Saved on this phone. It will be added to your account next time.');
      }
    }
  };
  const toggle = (id: string) => {
    const g = state.goals.find((x) => x.id === id);
    setAcademicInfo({ goals: state.goals.map((x) => (x.id === id ? { ...x, done: !x.done } : x)) });
    // The account can mark a goal complete but not undo it.
    if (user && g?.serverId && !g.done) completeGoal(g.serverId).catch(() => setSyncNote('Couldn’t update your account right now.'));
  };
  const remove = (id: string) => {
    const g = state.goals.find((x) => x.id === id);
    setAcademicInfo({ goals: state.goals.filter((x) => x.id !== id) });
    if (user && g?.serverId) deleteGoal(g.serverId).catch(() => setSyncNote('Couldn’t remove it from your account right now.'));
  };

  const picked = state.goals.find((g) => g.id === pickedId);
  const close = () => setSheet(null);

  return (
    <>
      <Layer leave="back" leaveTo="/(tabs)/you" title="My goals" footer={<Button variant="secondary" label="Add a goal" onPress={() => setSheet('add')} block />}>
        <Rows>
          <Row icon="ribbon-outline" title={p.targetGpa || 'Choose a target'} hint="Result" onPress={() => setSheet('result')} />
          <Row icon="time-outline" title={`${p.weeklyStudyHours} hours a week`} hint="Study time" onPress={() => setSheet('hours')} />
          {state.goals.map((g) => (
            <Row
              key={g.id}
              icon={g.done ? 'checkmark-circle' : 'ellipse-outline'}
              title={g.text}
              hint={g.done ? 'Done' : undefined}
              onPress={() => {
                setPickedId(g.id);
                setSheet('goal');
              }}
            />
          ))}
        </Rows>
        {!!syncNote && (
          <Text variant="footnote" color="text-muted">
            {syncNote}
          </Text>
        )}
      </Layer>
      <PickSheet visible={sheet === 'result'} title="What result do you want?" options={GPA_TARGETS.map((g) => ({ key: g, label: g }))} value={p.targetGpa} onPick={(targetGpa) => updatePreferences({ targetGpa })} onDismiss={close} />
      <PickSheet
        visible={sheet === 'hours'}
        title="Hours a week"
        note="Your plan spreads study time across the week."
        options={hourOptions(p.weeklyStudyHours).map((h) => ({ key: h, label: `${h} hours, about ${formatMinutes(Math.round((h * 60) / 7 / 5) * 5)} a day` }))}
        value={p.weeklyStudyHours}
        onPick={(weeklyStudyHours) => updatePreferences({ weeklyStudyHours })}
        onDismiss={close}
      />
      <BottomSheet
        visible={sheet === 'add'}
        onDismiss={close}
        title="Add a goal"
        primary={{
          label: 'Add',
          disabled: !text.trim(),
          onPress: () => {
            close();
            add();
          },
        }}
      >
        <TextField label="This semester I want to" value={text} onChangeText={setText} placeholder="e.g. Finish past questions" />
      </BottomSheet>
      <BottomSheet
        visible={sheet === 'goal'}
        onDismiss={close}
        title={picked?.text ?? ''}
        primary={{
          label: picked?.done ? 'Not done yet' : 'Mark as done',
          onPress: () => {
            close();
            if (picked) toggle(picked.id);
          },
        }}
        secondary={{
          label: 'Remove it',
          onPress: () => {
            close();
            if (picked) remove(picked.id);
          },
        }}
      />
    </>
  );
}
