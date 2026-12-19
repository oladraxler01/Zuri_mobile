import React from 'react';
import { Pressable, ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { FadeInDown, ReduceMotion } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { Button, Chip, Skeleton, Text, makeStyles, useTheme } from '@/theme';
import type { BentoDue, BentoHomeData } from '@/utils/home-bento';
import { formatMinutes } from '@/utils/home-bento';
import { ReadinessRing } from './readiness-ring';

/**
 * The Bento home: the student's day as tiles. Next class (the one dark hero),
 * exam readiness, study time this week, due soon, a weak topic and today's notes.
 * Presentational only: the Home tab passes the data and what each tap does.
 */

export interface BentoActions {
  startClass: (courseId: string) => void;
  prepare: (slotId: string) => void;
  joinOnline: (url: string) => void;
  openCourse: (courseId: string) => void;
  openStudyHistory: () => void;
  openAssessment: (id: string) => void;
  openPlan: () => void;
  practise: (courseId: string, topic: string) => void;
  openRecap: () => void;
  ask: () => void;
  search: () => void;
  notifications: () => void;
  addTimetable: () => void;
  uploadNotes: () => void;
  addDeadline: () => void;
  openStudy: () => void;
  /** Record a class with no course chosen yet. */
  record: () => void;
}

export interface BentoHomeViewProps {
  data: BentoHomeData;
  /** "Friday, 18 December" */
  dateLabel: string;
  /** "Morning, Tolu" */
  greeting: string;
  unread: number;
  actions: BentoActions;
  /** Extra content above the tiles (missing-info prompts, getting started). */
  header?: React.ReactNode;
  bottomInset?: number;
}

const STAGGER_MS = 40;
const FADE_MS = 250;

function enter(i: number) {
  return FadeInDown.delay(i * STAGGER_MS).duration(FADE_MS).reduceMotion(ReduceMotion.System);
}

function Tile({
  index,
  tone = 'raised',
  style,
  onPress,
  accessibilityLabel,
  children,
}: {
  index: number;
  tone?: 'raised' | 'inverse' | 'tint';
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  accessibilityLabel?: string;
  children: React.ReactNode;
}) {
  const styles = useStyles();
  const toneStyle = tone === 'inverse' ? styles.tileInverse : tone === 'tint' ? styles.tileTint : styles.tileRaised;
  return (
    <Animated.View entering={enter(index)} style={[styles.tileWrap, style]}>
      {onPress ? (
        <Pressable
          onPress={onPress}
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabel}
          style={({ pressed }) => [styles.tile, toneStyle, pressed && styles.pressed]}
        >
          {children}
        </Pressable>
      ) : (
        <View style={[styles.tile, toneStyle]}>{children}</View>
      )}
    </Animated.View>
  );
}

/** Two tiles side by side; one alone fills the row. */
function Pair({ children }: { children: React.ReactNode[] }) {
  const styles = useStyles();
  const shown = children.filter(Boolean);
  if (!shown.length) return null;
  return <View style={styles.pair}>{shown}</View>;
}

/**
 * A tile with no data yet: one icon and a two- or three-word step that fills
 * it. The whole tile is the button. Never shows a number.
 */
function Starter({
  index,
  icon,
  label,
  onPress,
  half,
}: {
  index: number;
  icon: React.ComponentProps<typeof Ionicons>['name'];
  label: string;
  onPress: () => void;
  half?: boolean;
}) {
  const styles = useStyles();
  const { colors, size } = useTheme();
  const arrow = <Ionicons name="arrow-forward" size={size['icon-sm']} color={colors['accent-text']} />;
  const well = (
    <View style={styles.iconWell}>
      <Ionicons name={icon} size={size['icon-md']} color={colors['on-tint']} />
    </View>
  );
  return (
    <Tile index={index} style={half ? styles.half : undefined} onPress={onPress} accessibilityLabel={label}>
      {half ? (
        <View style={styles.starterHalf}>
          {well}
          <View style={styles.starterFoot}>
            <Text variant="headline" style={{ flex: 1 }}>
              {label}
            </Text>
            {arrow}
          </View>
        </View>
      ) : (
        <View style={styles.starterRow}>
          {well}
          <Text variant="headline" style={{ flex: 1 }}>
            {label}
          </Text>
          {arrow}
        </View>
      )}
    </Tile>
  );
}

function dueChip(d: BentoDue) {
  if (d.days < 0) return <Chip label="Overdue" status="danger" />;
  if (d.days === 0) return <Chip label="Today" status="warning" />;
  if (d.days <= 2) return <Chip label={d.days === 1 ? 'Tomorrow' : `${d.days} days`} status="warning" icon="time-outline" />;
  return <Chip label={`${d.days} days`} />;
}

export function BentoHomeView({ data, dateLabel, greeting, unread, actions, header, bottomInset = 0 }: BentoHomeViewProps) {
  const styles = useStyles();
  const { colors, size } = useTheme();
  const { nextClass, readiness, week, due, weakTopic, today } = data;
  let i = 0;

  return (
    <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: bottomInset }]} showsVerticalScrollIndicator={false}>
      <Animated.View entering={enter(i++)} style={styles.head}>
        <View style={{ flex: 1 }}>
          <Text variant="eyebrow" color="accent-text">
            {dateLabel.toUpperCase()}
          </Text>
          <Text variant="display" accessibilityRole="header" style={styles.greeting}>
            {greeting}
            <Text variant="display" color="accent-text">
              .
            </Text>
          </Text>
        </View>
        <Pressable onPress={actions.search} style={styles.iconBtn} accessibilityRole="button" accessibilityLabel="Search">
          <Ionicons name="search-outline" size={size['icon-md']} color={colors.text} />
        </Pressable>
        <Pressable
          onPress={actions.notifications}
          style={styles.iconBtn}
          accessibilityRole="button"
          accessibilityLabel={`Notifications${unread ? `, ${unread} unread` : ''}`}
        >
          <Ionicons name="notifications-outline" size={size['icon-md']} color={colors.text} />
          {unread > 0 && <View style={styles.dot} />}
        </Pressable>
      </Animated.View>

      <Animated.View entering={enter(i++)}>
        <Pressable
          onPress={actions.ask}
          style={({ pressed }) => [styles.ask, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel="Ask Zuri about your classes"
        >
          <Ionicons name="sparkles-outline" size={size['icon-md']} color={colors['accent-text']} />
          <Text variant="callout" color="text-subtle" style={{ flex: 1 }} numberOfLines={1}>
            Ask Zuri about your classes…
          </Text>
          <View style={styles.askGo}>
            <Ionicons name="arrow-forward" size={size['icon-sm']} color={colors['on-primary']} />
          </View>
        </Pressable>
      </Animated.View>

      {header}

      <View style={styles.grid}>
        {nextClass ? (
          <Tile index={i++} tone="inverse">
            <Text variant="eyebrow" style={{ color: colors.accent }}>
              {nextClass.inProgress ? 'ON NOW' : `UP NEXT · ${nextClass.startTime}`}
            </Text>
            <Text variant="title-2" color="text-on-inverse" numberOfLines={2}>
              {nextClass.courseCode}
              {nextClass.title && nextClass.title !== nextClass.courseCode ? ` · ${nextClass.title}` : ''}
            </Text>
            <Text variant="footnote" color="text-on-inverse-muted" numberOfLines={1}>
              {[nextClass.venue, nextClass.when].filter(Boolean).join(' · ')}
            </Text>
            <View style={styles.heroActions}>
              <Pressable
                onPress={() => actions.startClass(nextClass.courseId)}
                style={({ pressed }) => [styles.heroBtn, styles.heroBtnGold, pressed && styles.pressed]}
                accessibilityRole="button"
                accessibilityLabel={`Start class, ${nextClass.courseCode}`}
              >
                <Ionicons name="mic-outline" size={size['icon-md']} color={colors['on-accent']} />
                <Text variant="subhead" color="on-accent">
                  Start class
                </Text>
              </Pressable>
              {nextClass.meetingUrl ? (
                <Pressable
                  onPress={() => actions.joinOnline(nextClass.meetingUrl!)}
                  style={({ pressed }) => [styles.heroBtn, styles.heroBtnGhost, pressed && styles.pressed]}
                  accessibilityRole="button"
                  accessibilityLabel="Join the online class"
                >
                  <Ionicons name="videocam-outline" size={size['icon-md']} color={colors['text-on-inverse']} />
                  <Text variant="subhead" color="text-on-inverse">
                    Join
                  </Text>
                </Pressable>
              ) : (
                <Pressable
                  onPress={() => actions.prepare(nextClass.slotId)}
                  style={({ pressed }) => [styles.heroBtn, styles.heroBtnGhost, pressed && styles.pressed]}
                  accessibilityRole="button"
                  accessibilityLabel="Prepare for class"
                >
                  <Text variant="subhead" color="text-on-inverse">
                    Prepare
                  </Text>
                </Pressable>
              )}
            </View>
            <View pointerEvents="none" style={styles.heroDeco} />
          </Tile>
        ) : (
          <Tile index={i++} onPress={actions.addTimetable} accessibilityLabel="Add your timetable">
            <View style={styles.iconWell}>
              <Ionicons name="calendar-outline" size={size['icon-md']} color={colors['on-tint']} />
            </View>
            <Text variant="headline">Add your timetable</Text>
            <Text variant="footnote" color="text-muted">
              Your next class shows here, with a button to record it.
            </Text>
          </Tile>
        )}

        <Pair>
          {[
            readiness ? (
              <Tile
                key="ready"
                index={i++}
                style={styles.half}
                onPress={() => actions.openCourse(readiness.courseId)}
                accessibilityLabel={`Exam ready ${readiness.percent} percent. ${readiness.label}`}
              >
                <Text variant="eyebrow" color="text-subtle">
                  EXAM READY
                </Text>
                <ReadinessRing percent={readiness.percent} size={84} stroke={9} />
                <Text variant="footnote" color="text-muted" numberOfLines={2}>
                  {readiness.label}
                </Text>
                {readiness.percent < 40 && <Chip label="Needs work" status="warning" />}
              </Tile>
            ) : (
              <Starter
                key="ready"
                index={i++}
                half
                icon="cloud-upload-outline"
                label="Upload notes"
                onPress={actions.uploadNotes}
              />
            ),
            <Tile
              key="week"
              index={i++}
              tone="tint"
              style={styles.half}
              // With no study time yet the tile holds a button instead, so it isn't tappable itself.
              onPress={week.minutes > 0 ? actions.openStudyHistory : actions.openStudy}
              accessibilityLabel={
                week.minutes > 0
                  ? `This week ${formatMinutes(week.minutes)} studied, ${week.streak}-day streak. Open study history`
                  : 'Start studying'
              }
            >
              <Text variant="eyebrow" color="on-tint">
                THIS WEEK
              </Text>
              <Text variant="stat" color="on-tint">
                {formatMinutes(week.minutes)}
              </Text>
              <Text variant="footnote" color="on-tint">
                {week.goalMinutes ? `studied · goal ${formatMinutes(week.goalMinutes)}` : 'studied'}
              </Text>
              {week.streak > 0 && (
                <View style={styles.inline}>
                  <Ionicons name="flame-outline" size={size['icon-sm']} color={colors['on-tint']} />
                  <Text variant="subhead" color="on-tint">
                    {week.streak}-day streak
                  </Text>
                </View>
              )}
              {week.minutes === 0 && (
                <View style={[styles.inline, { marginTop: 'auto' }]}>
                  <Text variant="subhead" color="on-tint">
                    Start studying
                  </Text>
                  <Ionicons name="arrow-forward" size={size['icon-sm']} color={colors['on-tint']} />
                </View>
              )}
            </Tile>,
          ]}
        </Pair>

        {due.length === 0 && (
          <Starter
            index={i++}
            icon="calendar-outline"
            label="Add a deadline"
            onPress={actions.addDeadline}
          />
        )}

        {due.length > 0 && (
          <Tile index={i++}>
            <View style={styles.secHead}>
              <Text variant="eyebrow" color="text-subtle">
                DUE SOON
              </Text>
              <Pressable onPress={actions.openPlan} hitSlop={14} accessibilityRole="button" accessibilityLabel="See all in Plan">
                <Text variant="subhead" color="accent-text">
                  All
                </Text>
              </Pressable>
            </View>
            {due.map((d) => (
              <Pressable
                key={d.id}
                onPress={() => actions.openAssessment(d.id)}
                style={({ pressed }) => [styles.dueRow, pressed && styles.pressed]}
                accessibilityRole="button"
                accessibilityLabel={`${d.courseCode} ${d.title}, ${d.when}`}
              >
                <View style={styles.iconWell}>
                  <Ionicons name={d.icon} size={size['icon-md']} color={colors['on-tint']} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text variant="subhead" numberOfLines={1}>
                    {d.courseCode} · {d.title}
                  </Text>
                  <Text variant="caption" color="text-subtle" numberOfLines={1}>
                    {d.when}
                  </Text>
                </View>
                {dueChip(d)}
              </Pressable>
            ))}
          </Tile>
        )}

        <Pair>
          {[
            weakTopic ? (
              <Tile key="weak" index={i++} style={styles.half}>
                <Text variant="eyebrow" color="text-subtle">
                  WEAK TOPIC
                </Text>
                <Text variant="headline" numberOfLines={2}>
                  {weakTopic.topic}
                </Text>
                <View
                  style={styles.track}
                  accessible
                  accessibilityRole="progressbar"
                  accessibilityLabel={`${weakTopic.percent} percent correct`}
                  accessibilityValue={{ min: 0, max: 100, now: weakTopic.percent }}
                >
                  <View style={[styles.fill, { width: `${Math.max(4, weakTopic.percent)}%` }]} />
                </View>
                <Text variant="caption" color="text-subtle">
                  {weakTopic.percent}% correct · {weakTopic.courseCode}
                </Text>
                <Button
                  label="Practise"
                  variant="tonal"
                  size="sm"
                  block
                  onPress={() => actions.practise(weakTopic.courseId, weakTopic.topic)}
                  accessibilityLabel={`Practise ${weakTopic.topic}`}
                />
              </Tile>
            ) : (
              <Starter
                key="weak"
                index={i++}
                half
                icon="flash-outline"
                label="Practise"
                onPress={actions.openStudy}
              />
            ),
            today ? (
              <Tile key="today" index={i++} style={styles.half}>
                <Text variant="eyebrow" color="text-subtle">
                  TODAY IN CLASS
                </Text>
                <Text variant="headline">
                  {today.classes ? `${today.classes} ${today.classes === 1 ? 'class' : 'classes'} recapped` : 'Notes on the way'}
                </Text>
                <Text variant="caption" color="text-subtle" numberOfLines={2}>
                  {today.classes
                    ? `${today.todos} ${today.todos === 1 ? 'to-do' : 'to-dos'} · ${today.courses}`
                    : `${today.pending} ${today.pending === 1 ? 'class is' : 'classes are'} being turned into notes`}
                </Text>
                {today.classes > 0 && <Button label="Open recap" size="sm" block onPress={actions.openRecap} />}
              </Tile>
            ) : (
              <Starter
                key="today"
                index={i++}
                half
                icon="mic-outline"
                label="Record class"
                onPress={actions.record}
              />
            ),
          ]}
        </Pair>
      </View>
    </ScrollView>
  );
}

/** Placeholder in the shape of the Bento home, shown while saved data loads. */
export function BentoHomeSkeleton() {
  const styles = useStyles();
  return (
    <View style={styles.scroll} accessibilityRole="progressbar" accessibilityLabel="Loading your day">
      <View style={styles.head}>
        <View style={{ flex: 1, gap: 8 }}>
          <Skeleton width={130} height={12} />
          <Skeleton width={210} height={34} rounded="md" />
        </View>
        <Skeleton width={48} height={48} rounded="full" />
      </View>
      <Skeleton height={52} rounded="md" />
      <View style={styles.grid}>
        <Skeleton height={170} rounded="lg" />
        <View style={styles.pair}>
          <Skeleton height={150} rounded="lg" style={styles.half} />
          <Skeleton height={150} rounded="lg" style={styles.half} />
        </View>
        <Skeleton height={128} rounded="lg" />
        <View style={styles.pair}>
          <Skeleton height={150} rounded="lg" style={styles.half} />
          <Skeleton height={150} rounded="lg" style={styles.half} />
        </View>
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  scroll: { paddingHorizontal: t.space[5], paddingTop: t.space[2], gap: t.space[4] },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: t.space[2] },
  greeting: { marginTop: t.space[1] },
  iconBtn: {
    width: t.size['touch-target'],
    height: t.size['touch-target'],
    borderRadius: t.radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: t.colors['surface-raised'],
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: t.colors.border,
  },
  dot: {
    position: 'absolute',
    top: t.space[3],
    right: t.space[3],
    width: t.space[2],
    height: t.space[2],
    borderRadius: t.radius.full,
    backgroundColor: t.colors.accent,
  },
  ask: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[3],
    minHeight: t.size['control-height'],
    paddingLeft: t.space[4],
    paddingRight: t.space[2],
    borderRadius: t.radius.md,
    backgroundColor: t.colors['surface-raised'],
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: t.colors.border,
  },
  askGo: {
    width: t.size['control-height-sm'],
    height: t.size['control-height-sm'],
    borderRadius: t.radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: t.colors.primary,
  },
  grid: { gap: t.space[3] },
  pair: { flexDirection: 'row', gap: t.space[3] },
  half: { flex: 1, minWidth: 0 },
  tileWrap: {},
  tile: { flexGrow: 1, borderRadius: t.radius.lg, padding: t.space[4], gap: t.space[2], overflow: 'hidden' },
  tileRaised:
    t.scheme === 'dark'
      ? { backgroundColor: t.colors['surface-raised'], borderWidth: StyleSheet.hairlineWidth, borderColor: t.colors.border }
      : { backgroundColor: t.colors['surface-raised'], boxShadow: t.shadows.card },
  tileInverse: { backgroundColor: t.colors['surface-inverse'] },
  tileTint: { backgroundColor: t.colors.tint },
  pressed: { opacity: 0.88 },
  heroActions: { flexDirection: 'row', gap: t.space[2], marginTop: t.space[2] },
  heroBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[2],
    minHeight: t.size['touch-target'],
    paddingHorizontal: t.space[4],
    borderRadius: t.radius.md,
  },
  heroBtnGold: { backgroundColor: t.colors.accent },
  heroBtnGhost: { borderWidth: 1, borderColor: t.colors['text-on-inverse-muted'] },
  heroDeco: {
    position: 'absolute',
    right: -t.space[8],
    bottom: -t.space[8],
    width: 128,
    height: 128,
    borderRadius: t.radius.full,
    borderWidth: t.space[4],
    borderColor: t.colors['text-on-inverse'],
    opacity: 0.06,
  },
  iconWell: {
    width: 40,
    height: 40,
    borderRadius: t.radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: t.colors.tint,
  },
  starterHalf: { flex: 1, minHeight: 104, justifyContent: 'space-between', gap: t.space[4] },
  starterFoot: { flexDirection: 'row', alignItems: 'center', gap: t.space[2] },
  starterRow: { flexDirection: 'row', alignItems: 'center', gap: t.space[3] },
  inline: { flexDirection: 'row', alignItems: 'center', gap: t.space[1], marginTop: t.space[1] },
  secHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  dueRow: { flexDirection: 'row', alignItems: 'center', gap: t.space[3], minHeight: t.size['touch-target'] },
  track: { height: t.space[2], borderRadius: t.radius.full, backgroundColor: t.colors['surface-sunken'], overflow: 'hidden' },
  fill: { height: '100%', borderRadius: t.radius.full, backgroundColor: t.colors.warning },
}));
