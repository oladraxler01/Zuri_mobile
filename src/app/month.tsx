import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router, type Href } from 'expo-router';
import { Layer, Row, Rows, TextLink } from '@/components/layers';
import { DayRows, dayTitle, isFree, usePlanDays } from '@/components/planner/day-rows';
import { BottomSheet, Button, makeStyles, Text, useTheme } from '@/theme';
import { localDateKey } from '@/utils/planner';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** The month, on its own. Tap a day to see it. */
export default function MonthScreen() {
  const styles = useStyles();
  const { colors, size } = useTheme();
  const plan = usePlanDays();
  const today = new Date();
  const [month, setMonth] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1));
  const [open, setOpen] = useState<Date | null>(null);
  const [dates, setDates] = useState(false);

  const lead = (month.getDay() + 6) % 7; // weeks start on Monday
  const count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells = [...Array.from({ length: lead }, () => null), ...Array.from({ length: count }, (_, i) => new Date(month.getFullYear(), month.getMonth(), i + 1))];
  while (cells.length % 7) cells.push(null);
  const move = (by: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + by, 1));
  const picked = open && plan.day(open);

  return (
    <>
      <Layer
        leave="close"
        leaveTo="/(tabs)/plan"
        title={month.toLocaleDateString([], { month: 'long', year: 'numeric' })}
        actions={[
          { icon: 'chevron-back', label: 'Previous month', onPress: () => move(-1) },
          { icon: 'chevron-forward', label: 'Next month', onPress: () => move(1) },
        ]}
        footer={<Button variant="secondary" label="Go to today" onPress={() => setMonth(new Date(today.getFullYear(), today.getMonth(), 1))} block />}
      >
        <View style={styles.month}>
          <View style={styles.week}>
            {DAYS.map((d) => (
              <Text key={d} variant="caption" color="text-muted" style={styles.name}>
                {d}
              </Text>
            ))}
          </View>
          {Array.from({ length: cells.length / 7 }, (_, w) => (
            <View key={w} style={styles.week}>
              {cells.slice(w * 7, w * 7 + 7).map((d, i) => {
                if (!d) return <View key={i} style={styles.cell} />;
                const info = plan.day(d);
                const due = info.due.length;
                const now = info.key === localDateKey(today);
                return (
                  <Pressable
                    key={i}
                    onPress={() => setOpen(d)}
                    style={({ pressed }) => [styles.cell, pressed && styles.pressed]}
                    accessibilityRole="button"
                    accessibilityLabel={[d.toDateString(), due ? `${due} due` : '', info.events[0]?.title].filter(Boolean).join(', ')}
                  >
                    <View style={[styles.day, info.events.length > 0 && styles.event, now && styles.today]}>
                      <Text color={now ? 'on-primary' : 'text'}>{d.getDate()}</Text>
                    </View>
                    <View style={[styles.dot, due > 0 && styles.dotOn]} />
                  </Pressable>
                );
              })}
            </View>
          ))}
        </View>
        <View style={styles.key}>
          <View style={[styles.dot, styles.dotOn]} />
          <Text variant="footnote" color="text-muted">
            Something is due
          </Text>
        </View>
        {plan.calendar.length > 0 ? (
          <TextLink label="University dates" onPress={() => setDates(true)} />
        ) : (
          <Text variant="footnote" color="text-muted">
            No university dates yet. The deadlines you add show here.
          </Text>
        )}
      </Layer>

      <BottomSheet visible={!!picked} onDismiss={() => setOpen(null)} title={picked ? dayTitle(picked.date, today) : ''}>
        {picked && (isFree(picked) ? <Text color="text-muted">Nothing on this day.</Text> : <DayRows day={picked} courses={plan.courses} onLeave={() => setOpen(null)} />)}
        <Button
          variant="secondary"
          icon="add"
          label="Add a deadline"
          onPress={() => {
            setOpen(null);
            router.push('/assessment/edit' as Href);
          }}
          block
        />
      </BottomSheet>

      <BottomSheet visible={dates} onDismiss={() => setDates(false)} title="University dates">
        <Rows>
          {[...plan.calendar]
            .sort((a, b) => a.date.localeCompare(b.date))
            .map((e) => (
              <Row key={e.id} icon="flag-outline" title={e.title} hint={[e.date, e.endDate].filter(Boolean).map((x) => new Date(`${x}T00:00:00`).toLocaleDateString([], { day: 'numeric', month: 'short' })).join(' to ')} />
            ))}
        </Rows>
      </BottomSheet>
    </>
  );
}

const useStyles = makeStyles((t) => ({
  month: { gap: t.space[2], maxWidth: 560 },
  week: { flexDirection: 'row' },
  name: { flex: 1, textAlign: 'center' },
  cell: { flex: 1, minHeight: 52, alignItems: 'center', gap: t.space[1] },
  day: { width: 40, height: 40, borderRadius: t.radius.full, alignItems: 'center', justifyContent: 'center' },
  event: { backgroundColor: t.colors.tint },
  today: { backgroundColor: t.colors.primary },
  dot: { width: 6, height: 6, borderRadius: t.radius.full },
  dotOn: { backgroundColor: t.colors['accent-text'] },
  key: { flexDirection: 'row', alignItems: 'center', gap: t.space[2] },
  pressed: { opacity: 0.6 },
}));
