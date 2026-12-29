import React from 'react';
import { View } from 'react-native';
import { Layer, QuickActions, Row, Rows } from '@/components/layers';
import { useGrid } from '@/components/layers/use-grid';
import { HomeCard, type HomeCardProps } from './home-card';
import type { BentoHomeData } from '@/utils/home-bento';
import { Button, makeStyles, Skeleton, Text } from '@/theme';

export interface HomeActions {
  record: () => void;
  ask: () => void;
  upload: () => void;
  practise: () => void;
  search: () => void;
  notifications: () => void;
  /** Absent where class packs are off (never at a secondary school). */
  myClass?: () => void;
  startClass: (courseId: string) => void;
  openClass: (slotId: string) => void;
  joinOnline: (url: string) => void;
  addTimetable: () => void;
  openDue: (id: string) => void;
  openWeek: () => void;
  openHistory: () => void;
}

/**
 * Home says what you can do, what's on now and what's due next, then one card with the
 * student's own shortcuts. Streak, recap and weak topics are one tap down, in "Your week".
 */
export function StudentHome({
  data,
  greeting,
  unread,
  firstTime,
  card,
  actions: a,
  onRefresh,
  notice,
}: {
  data: BentoHomeData;
  greeting: string;
  unread: number;
  /** Nothing recorded yet: the first lecture comes before the timetable. */
  firstTime?: boolean;
  card: Pick<HomeCardProps, 'shortcuts' | 'picked' | 'onPick' | 'lastOpened'>;
  actions: HomeActions;
  onRefresh?: () => Promise<unknown>;
  /** Rare, server-sent: the plan message. */
  notice?: React.ReactNode;
}) {
  const styles = useStyles();
  const { wide } = useGrid();
  const cls = data.nextClass;
  const due = data.due[0];

  return (
    <Layer
      bottomEdge={false}
      title={greeting}
      onRefresh={onRefresh}
      actions={[
        ...(a.myClass ? [{ icon: 'people-circle-outline' as const, label: 'Your class and course rep', onPress: a.myClass }] : []),
        { icon: 'search-outline', label: 'Search', onPress: a.search },
        { icon: 'notifications-outline', label: unread ? `Notifications, ${unread} unread` : 'Notifications', onPress: a.notifications, dot: unread > 0 },
      ]}
    >
      <QuickActions
        items={[
          { icon: 'mic-outline', label: 'Record', onPress: a.record },
          { icon: 'sparkles-outline', label: 'Ask', onPress: a.ask },
          { icon: 'cloud-upload-outline', label: 'Upload', onPress: a.upload },
          { icon: 'flash-outline', label: 'Practise', onPress: a.practise },
        ]}
      />

      <View style={wide ? styles.columns : styles.stack}>
        <View style={wide && styles.column}>
          {!cls && firstTime ? (
            <>
              <Panel eyebrow="No lectures yet" title="Record your first one" note="Zuri turns it into notes you can study." action="Record a lecture" onPress={a.record} />
              <Row icon="calendar-outline" title="Add your timetable" hint="See your next class and get reminders" onPress={a.addTimetable} />
            </>
          ) : !cls ? (
            <Panel eyebrow="Start here" title="Add your timetable" note="Zuri will show your next class and remind you." action="Add timetable" onPress={a.addTimetable} />
          ) : (
            <Panel
              eyebrow={[cls.inProgress ? 'On now' : cls.when, cls.venue].filter(Boolean).join(' · ')}
              title={cls.courseCode}
              note={cls.title !== cls.courseCode ? cls.title : ''}
              {...(cls.meetingUrl && cls.inProgress
                ? { action: 'Join class', onPress: () => a.joinOnline(cls.meetingUrl!) }
                : cls.inProgress
                  ? { action: 'Start class', onPress: () => a.startClass(cls.courseId) }
                  : { action: 'Get ready', onPress: () => a.openClass(cls.slotId) })}
            />
          )}
        </View>
        <View style={[styles.stack, wide && styles.column]}>
          {due && (
            <Rows>
              <Row icon={due.icon} title={due.title} hint={due.when} hintTone={due.days < 0 ? 'danger' : 'text-muted'} onPress={() => a.openDue(due.id)} />
            </Rows>
          )}
          <View style={(!wide || due) && styles.apart}>
            <HomeCard {...card} week={data.week} onWeek={a.openWeek} onHistory={a.openHistory} />
          </View>
        </View>
      </View>
      {notice}
    </Layer>
  );
}

/** The one dark block a tab may have. */
export function Panel({ eyebrow, title, note, action, onPress }: { eyebrow: string; title: string; note?: string; action: string; onPress: () => void }) {
  const styles = useStyles();
  return (
    <View style={styles.panel}>
      <Text variant="footnote" color="text-on-inverse-muted">
        {eyebrow}
      </Text>
      <Text variant="title-1" color="text-on-inverse">
        {title}
      </Text>
      {!!note && <Text color="text-on-inverse">{note}</Text>}
      <View style={styles.panelAction}>
        <Button variant="gold" label={action} onPress={onPress} block />
      </View>
    </View>
  );
}

export function StudentHomeSkeleton() {
  const styles = useStyles();
  return (
    <Layer bottomEdge={false}>
      <View accessible accessibilityLabel="Loading your day" style={styles.stack}>
        <Skeleton height={34} width="60%" />
        <Skeleton height={84} />
        <Skeleton height={190} />
        <Skeleton height={60} />
      </View>
    </Layer>
  );
}

const useStyles = makeStyles((t) => ({
  stack: { gap: t.space[4] },
  /** Room above the card, so it reads as its own block. */
  apart: { marginTop: t.space[4] },
  columns: { flexDirection: 'row', gap: t.space[8], alignItems: 'flex-start' },
  column: { flex: 1, minWidth: 0 },
  panel: { backgroundColor: t.colors['surface-inverse'], borderRadius: t.radius.lg, padding: t.space[5], gap: t.space[1] },
  panelAction: { marginTop: t.space[3] },
}));
