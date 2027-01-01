import React from 'react';
import { View } from 'react-native';
import { Layer, Row, Rows, type LayerProps } from '@/components/layers';
import { useGrid } from '@/components/layers/use-grid';
import { HomeCard, type HomeCardProps } from './home-card';
import { LinkCard } from './link-card';
import type { BentoHomeData } from '@/utils/home-bento';
import { Button, makeStyles, Skeleton, Text } from '@/theme';

export interface HomeActions {
  record: () => void;
  search: () => void;
  notifications: () => void;
  /** What a pasted link opens, and making one. Absent where bubbles are off (never at a secondary school). */
  links?: { open: (href: string) => void; make: () => void };
  startClass: (courseId: string) => void;
  openClass: (slotId: string) => void;
  joinOnline: (url: string) => void;
  addTimetable: () => void;
  openDue: (id: string) => void;
  openWeek: () => void;
}

/**
 * Home takes a link, says what's on now and what's due next, then has one card with the
 * student's own four actions. Streak, recap and weak topics are one tap down, in "Your week".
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
  scroller,
}: {
  data: BentoHomeData;
  greeting: string;
  unread: number;
  /** Nothing recorded yet: the first lecture comes before the timetable. */
  firstTime?: boolean;
  card: Pick<HomeCardProps, 'shortcuts' | 'picked' | 'onPick'>;
  actions: HomeActions;
  onRefresh?: () => Promise<unknown>;
  /** Rare, server-sent: the plan message. */
  notice?: React.ReactNode;
  scroller?: LayerProps['scroller'];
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
      scroller={scroller}
      actions={[
        { icon: 'search-outline', label: 'Search', onPress: a.search },
        { icon: 'notifications-outline', label: unread ? `Notifications, ${unread} unread` : 'Notifications', onPress: a.notifications, dot: unread > 0 },
      ]}
    >
      <View style={wide ? styles.columns : styles.stack}>
        <View style={[styles.stack, wide && styles.column]}>
          {a.links && <LinkCard onOpen={a.links.open} onMake={a.links.make} />}
          {!cls && firstTime ? (
            <View>
              <Strip eyebrow="No lectures yet" title="Record your first" action="Record" actionLabel="Record a lecture" onPress={a.record} />
              <Row icon="calendar-outline" title="Add your timetable" hint="See your next class and get reminders" onPress={a.addTimetable} />
            </View>
          ) : !cls ? (
            <Strip eyebrow="See your next class" title="Your timetable" action="Add" actionLabel="Add your timetable" onPress={a.addTimetable} />
          ) : (
            <Strip
              eyebrow={[cls.inProgress ? 'On now' : cls.when, cls.venue].filter(Boolean).join(' · ')}
              title={cls.courseCode}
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
          <HomeCard {...card} week={data.week} onWeek={a.openWeek} />
        </View>
      </View>
      {notice}
    </Layer>
  );
}

/** The one dark block on Home: what's next, in one line, and its button. */
function Strip({ eyebrow, title, action, actionLabel, onPress }: { eyebrow: string; title: string; action: string; actionLabel?: string; onPress: () => void }) {
  const styles = useStyles();
  return (
    <View style={styles.strip}>
      <View style={styles.stripWords}>
        <Text variant="footnote" color="text-on-inverse-muted">
          {eyebrow}
        </Text>
        <Text variant="title-2" color="text-on-inverse" accessibilityRole="header">
          {title}
        </Text>
      </View>
      <Button variant="gold" label={action} accessibilityLabel={actionLabel} onPress={onPress} style={styles.stripAction} />
    </View>
  );
}

export function StudentHomeSkeleton() {
  const styles = useStyles();
  return (
    <Layer bottomEdge={false}>
      <View accessible accessibilityLabel="Loading your day" style={styles.stack}>
        <Skeleton height={34} width="60%" />
        <Skeleton height={190} />
        <Skeleton height={76} />
        <Skeleton height={180} />
      </View>
    </Layer>
  );
}

const useStyles = makeStyles((t) => ({
  stack: { gap: t.space[4] },
  columns: { flexDirection: 'row', gap: t.space[8], alignItems: 'flex-start' },
  column: { flex: 1, minWidth: 0 },
  strip: { flexDirection: 'row', alignItems: 'center', gap: t.space[3], backgroundColor: t.colors['surface-inverse'], borderRadius: t.radius.lg, padding: t.space[3], paddingLeft: t.space[4] },
  stripWords: { flex: 1, minWidth: 0 },
  stripAction: { paddingHorizontal: t.space[4] },
}));
