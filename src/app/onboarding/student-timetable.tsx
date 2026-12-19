import { useState } from 'react';
import {
  View,
  Text,
  Pressable,
  StatusBar,
} from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import type { Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useZuriFonts } from '@/hooks/use-zuri-fonts';
import { useAcademic, TimetableSlot } from '@/context/academic-context';
import { TimetableImport } from '@/components/academic/timetable-import';
import { makeStyles, useTheme } from '@/theme';
import { timetableStepBlocker } from '@/utils/onboarding-requirements';
import { ClassEditorSheet } from '@/components/academic/class-editor-sheet';

const DAYS: TimetableSlot['day'][] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const DAY_NAMES: Record<TimetableSlot['day'], string> = {
  Mon: 'Monday',
  Tue: 'Tuesday',
  Wed: 'Wednesday',
  Thu: 'Thursday',
  Fri: 'Friday',
  Sat: 'Saturday',
  Sun: 'Sunday',
};

export default function StudentTimetableScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ upload?: string }>();
  const [fontsLoaded] = useZuriFonts();
  const { state, removeTimetableSlot } = useAcademic();
  const [importMsg, setImportMsg] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<'manual' | 'upload'>(params.upload ? 'upload' : 'manual');
  const [selectedDay, setSelectedDay] = useState<TimetableSlot['day']>('Mon');

  // Add / edit class form
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<TimetableSlot | undefined>(undefined);

  if (!fontsLoaded) {
    return <View style={styles.container} />;
  }

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/onboarding/student-courses' as Href);
    }
  };


  const blocker = timetableStepBlocker({ courses: state.courses.length, classes: state.timetable.length });

  const handleProceed = () => {
    if (blocker) return;
    router.push('/onboarding/timetable-review' as Href);
  };

  // Filter slots for currently selected day
  const daySlots = state.timetable.filter((slot) => slot.day === selectedDay);

  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.container}>
      <StatusBar barStyle="dark-content" />

      {/* Top App Bar */}
      <View style={styles.header}>
        <Pressable
          style={({ pressed }) => [styles.backButton, pressed && styles.backButtonPressed]}
          onPress={handleBack}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          hitSlop={12}
        >
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </Pressable>

        <View style={styles.headerCenter}>
          <Text style={styles.headerTitle}>Zuri</Text>
          <View style={styles.stepBadge}>
            <Text style={styles.stepBadgeText}>Step 2 of 3</Text>
          </View>
        </View>

        <View style={styles.headerSpacer} />
      </View>

      <KeyboardAwareScrollView bottomOffset={24}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Title Group */}
        <View style={styles.titleGroup}>
          <Text style={styles.headline}>Set your lecture timetable</Text>
          <Text style={styles.subtitle}>
            Upload your departmental timetable document or build your schedule manually. You can update lecture slots anytime if sudden changes occur.
          </Text>
        </View>

        {/* Mode Toggle Bar */}
        <View style={styles.modeToggleRow}>
          <Pressable
            style={[styles.modeTab, activeTab === 'manual' && styles.modeTabSelected]}
            onPress={() => setActiveTab('manual')}
          >
            <Ionicons
              name="calendar-outline"
              size={18}
              color={activeTab === 'manual' ? colors.text : colors['text-muted']}
            />
            <Text
              style={[
                styles.modeTabText,
                activeTab === 'manual' && styles.modeTabTextSelected,
              ]}
            >
              Manual Builder
            </Text>
          </Pressable>

          <Pressable
            style={[styles.modeTab, activeTab === 'upload' && styles.modeTabSelected]}
            onPress={() => setActiveTab('upload')}
          >
            <Ionicons
              name="cloud-upload-outline"
              size={18}
              color={activeTab === 'upload' ? colors.text : colors['text-muted']}
            />
            <Text
              style={[
                styles.modeTabText,
                activeTab === 'upload' && styles.modeTabTextSelected,
              ]}
            >
              Upload Document
            </Text>
          </Pressable>
        </View>

        {activeTab === 'upload' ? (
          <TimetableImport
            onSaved={(message) => {
              setImportMsg(`${message} Check them below.`);
              setActiveTab('manual');
            }}
          />
        ) : (
          /* Manual Schedule Builder */
          <View style={styles.manualContainer}>
            {importMsg ? (
              <View style={styles.infoCallout} accessibilityLiveRegion="polite">
                <Ionicons name="checkmark-circle" size={16} color={colors.success} />
                <Text style={styles.infoCalloutText}>{importMsg}</Text>
              </View>
            ) : null}
            {/* Days Selector Row */}
            <View style={styles.daysRow}>
              {DAYS.map((day) => {
                const isSelected = selectedDay === day;
                const count = state.timetable.filter((s) => s.day === day).length;
                return (
                  <Pressable
                    key={day}
                    style={[styles.dayButton, isSelected && styles.dayButtonSelected]}
                    onPress={() => setSelectedDay(day)}
                  >
                    <Text
                      style={[
                        styles.dayButtonText,
                        isSelected && styles.dayButtonTextSelected,
                      ]}
                    >
                      {day}
                    </Text>
                    {count > 0 && (
                      <View
                        style={[
                          styles.dayCountDot,
                          isSelected && styles.dayCountDotSelected,
                        ]}
                      >
                        <Text
                          style={[
                            styles.dayCountText,
                            isSelected && styles.dayCountTextSelected,
                          ]}
                        >
                          {count}
                        </Text>
                      </View>
                    )}
                  </Pressable>
                );
              })}
            </View>

            {/* Day Header & Add Class Button */}
            <View style={styles.dayHeaderRow}>
              <Text style={styles.daySectionTitle}>
                {DAY_NAMES[selectedDay]} Classes ({daySlots.length})
              </Text>
              <Pressable
                style={({ pressed }) => [
                  styles.addClassBtn,
                  pressed && styles.addClassBtnPressed,
                ]}
                onPress={() => {
                  setEditing(undefined);
                  setEditorOpen(true);
                }}
              >
                <Ionicons name="add" size={18} color={colors['on-primary']} />
                <Text style={styles.addClassBtnText}>Add Class</Text>
              </Pressable>
            </View>

            {/* Classes List */}
            {daySlots.length === 0 ? (
              <View style={styles.emptyDayBox}>
                <Ionicons name="calendar-clear-outline" size={32} color={colors['text-subtle']} />
                <Text style={styles.emptyDayTitle}>No lectures on {selectedDay}</Text>
                <Text style={styles.emptyDaySubtitle}>
                  Free day or no lectures scheduled. Tap "+ Add Class" to schedule a lecture or lab.
                </Text>
              </View>
            ) : (
              <View style={styles.slotsList}>
                {daySlots.map((slot) => {
                  const course = state.courses.find((c) => c.id === slot.courseId);
                  return (
                    <Pressable
                      key={slot.id}
                      style={({ pressed }) => [styles.slotCard, pressed && { opacity: 0.85 }]}
                      onPress={() => {
                        setEditing(slot);
                        setEditorOpen(true);
                      }}
                      accessibilityRole="button"
                      accessibilityLabel={`Edit ${slot.courseCode} at ${slot.startTime}`}
                    >
                      <View style={styles.slotTimeColumn}>
                        <Text style={styles.slotTimeStart}>{slot.startTime}</Text>
                        <View style={styles.timeLineBar} />
                        <Text style={styles.slotTimeEnd}>{slot.endTime}</Text>
                      </View>

                      <View style={styles.slotInfoColumn}>
                        <View style={styles.slotCodeRow}>
                          <Text style={styles.slotCourseCode}>{slot.courseCode}</Text>
                          <View style={styles.venueBadge}>
                            <Ionicons name="location-outline" size={12} color={colors.text} />
                            <Text style={styles.venueText}>{slot.venue}</Text>
                          </View>
                        </View>
                        {course ? (
                          <Text style={styles.slotCourseTitle} numberOfLines={1}>
                            {course.title}
                          </Text>
                        ) : null}
                      </View>

                      <Pressable
                        style={styles.deleteSlotBtn}
                        onPress={() => removeTimetableSlot(slot.id)}
                        hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel={`Remove slot for ${slot.courseCode}`}
                      >
                        <Ionicons name="close-circle-outline" size={20} color={colors['text-subtle']} />
                      </Pressable>
                    </Pressable>
                  );
                })}
              </View>
            )}

            {/* Sudden Changes Note */}
            <View style={styles.noticeCard}>
              <Ionicons name="notifications-outline" size={18} color={colors.text} />
              <Text style={styles.noticeText}>
                Lecture hall or time changed? Tap any class to edit or delete it, here or on the course's Schedule tab.
              </Text>
            </View>
          </View>
        )}
      </KeyboardAwareScrollView>

      {/* Footer */}
      <View style={styles.footer}>
        {blocker && <Text style={styles.blockerText}>{blocker}</Text>}
        <Pressable
          style={({ pressed }) => [
            styles.proceedButton,
            pressed && !blocker && styles.proceedButtonPressed,
            !!blocker && styles.proceedDisabled,
          ]}
          onPress={handleProceed}
          disabled={!!blocker}
          accessibilityRole="button"
          accessibilityLabel="Proceed to Reminders"
          accessibilityState={{ disabled: !!blocker }}
          accessibilityHint={blocker ?? undefined}
        >
          <Text style={styles.proceedButtonText}>PROCEED TO REMINDERS</Text>
          <Ionicons name="arrow-forward" size={18} color={colors['on-primary']} />
        </Pressable>
      </View>

      <ClassEditorSheet
        visible={editorOpen}
        onClose={() => {
          setEditorOpen(false);
          setEditing(undefined);
        }}
        slot={editing}
        defaultDay={selectedDay}
      />
    </SafeAreaView>
  );
}

const useStyles = makeStyles((t) => ({
  container: {
    flex: 1,
    backgroundColor: t.colors.surface,
  },
  header: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: t.space[5],
  },
  backButton: {
    padding: 6,
    marginLeft: -6,
    borderRadius: t.radius.md,
  },
  backButtonPressed: {
    opacity: 0.7,
    transform: [{ scale: 0.95 }],
  },
  headerCenter: {
    alignItems: 'center',
    gap: 2,
  },
  headerTitle: { ...t.type['title-2'], color: t.colors.text,
    },
  stepBadge: {
    backgroundColor: t.colors['surface-sunken'],
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: t.radius.md,
    borderWidth: 1,
    borderColor: 'rgba(203, 167, 47, 0.3)',
  },
  stepBadgeText: { ...t.type.caption, color: t.colors['accent-text'],
    },
  headerSpacer: {
    width: 32,
  },
  scrollContent: {
    paddingHorizontal: t.space[5],
    paddingTop: 16,
    paddingBottom: 24,
    maxWidth: 420,
    width: '100%',
    alignSelf: 'center',
  },
  titleGroup: {
    gap: 6,
    marginBottom: 20,
  },
  headline: { ...t.type['title-1'], color: t.colors.text,
  },
  subtitle: { ...t.type.callout, color: t.colors['text-muted'],
  },
  modeToggleRow: {
    flexDirection: 'row',
    backgroundColor: t.colors['surface-sunken'],
    borderRadius: t.radius.md,
    padding: 4,
    marginBottom: 20,
  },
  modeTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 10,
    borderRadius: t.radius.md,
  },
  modeTabSelected: {
    backgroundColor: t.colors['surface-raised'], boxShadow: t.shadows.card,},
  modeTabText: { ...t.type.subhead, color: t.colors['text-muted'],
  },
  modeTabTextSelected: {
    color: t.colors.text,
  },
  infoCallout: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: t.colors['surface-sunken'],
    padding: 14,
    borderRadius: t.radius.md,
    borderWidth: 1,
    borderColor: 'rgba(203, 167, 47, 0.25)',
  },
  infoCalloutText: { ...t.type.caption, flex: 1,
    color: t.colors['text-muted'],
  },
  // Manual
  manualContainer: {
    gap: 16,
  },
  daysRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 6,
  },
  dayButton: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: t.radius.md,
    backgroundColor: t.colors['surface-sunken'],
    borderWidth: 1,
    borderColor: t.colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
  },
  dayButtonSelected: {
    backgroundColor: t.colors.primary,
    borderColor: t.colors.primary,
  },
  dayButtonText: { ...t.type.caption, color: t.colors.text,
  },
  dayButtonTextSelected: {
    color: t.colors['on-primary'],
  },
  dayCountDot: {
    backgroundColor: t.colors['surface-raised'],
    paddingHorizontal: 4,
    borderRadius: t.radius.sm,
    marginTop: 2,
  },
  dayCountDotSelected: {
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
  },
  dayCountText: { ...t.type.caption, color: t.colors.text,
  },
  dayCountTextSelected: {
    color: t.colors['on-primary'],
  },
  dayHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  daySectionTitle: { ...t.type['title-2'], color: t.colors.text,
    },
  addClassBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: t.colors.primary,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: t.radius.md,
  },
  addClassBtnPressed: {
    opacity: 0.88,
  },
  addClassBtnText: { ...t.type.caption, color: t.colors['on-primary'],
  },
  emptyDayBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 32,
    paddingHorizontal: 20,
    backgroundColor: t.colors['surface-sunken'],
    borderRadius: t.radius.md,
    gap: 6,
    borderWidth: 1,
    borderColor: t.colors.border,
  },
  emptyDayTitle: { ...t.type.callout, color: t.colors.text,
  },
  emptyDaySubtitle: { ...t.type.caption, color: t.colors['text-muted'],
    textAlign: 'center',
  },
  slotsList: {
    gap: 10,
  },
  slotCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: t.colors['surface-raised'],
    borderRadius: t.radius.lg,
    padding: 14,
    borderWidth: 1,
    borderColor: t.colors.border, boxShadow: t.shadows.card,},
  slotTimeColumn: {
    alignItems: 'center',
    width: 68,
    paddingRight: 10,
    borderRightWidth: 1,
    borderRightColor: t.colors.border,
  },
  slotTimeStart: { ...t.type.caption, color: t.colors.text,
  },
  timeLineBar: {
    width: 2,
    height: 12,
    backgroundColor: t.colors.accent,
    marginVertical: 2,
  },
  slotTimeEnd: { ...t.type.caption, color: t.colors['text-muted'],
  },
  slotInfoColumn: {
    flex: 1,
    paddingLeft: 12,
  },
  slotCodeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  slotCourseCode: { ...t.type.subhead, color: t.colors.text,
  },
  venueBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: t.colors['surface-sunken'],
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: t.radius.sm,
  },
  venueText: { ...t.type.caption, color: t.colors.text,
  },
  slotCourseTitle: { ...t.type.caption, color: t.colors['text-muted'],
  },
  deleteSlotBtn: {
    padding: 6,
  },
  noticeCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: t.colors['surface-sunken'],
    padding: 14,
    borderRadius: t.radius.md,
    borderWidth: 1,
    borderColor: t.colors.border,
    marginTop: 6,
  },
  noticeText: { ...t.type.caption, flex: 1,
    color: t.colors['text-muted'],
  },
  footer: {
    paddingHorizontal: t.space[5],
    paddingTop: 12,
    paddingBottom: 20,
    backgroundColor: t.colors.surface,
    maxWidth: 420,
    width: '100%',
    alignSelf: 'center',
  },
  proceedButton: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: t.colors.primary,
    borderRadius: t.radius.full, boxShadow: t.shadows.card,},
  proceedButtonPressed: {
    opacity: 0.9,
    transform: [{ scale: 0.985 }],
  },
  blockerText: { ...t.type.footnote, color: t.colors['text-muted'], textAlign: 'center', marginBottom: t.space[2] },
  proceedDisabled: { opacity: 0.45 },
  proceedButtonText: { ...t.type.subhead, color: t.colors['on-primary'],
    letterSpacing: 1,
    },
  // Modal
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalSheet: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: t.colors.surface,
    borderRadius: t.radius.xl,
    padding: 20,
    borderWidth: 1,
    borderColor: t.colors.border, boxShadow: t.shadows.raised,},
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  modalTitle: { ...t.type['title-2'], color: t.colors.text,
    },
  modalForm: {
    gap: 14,
  },
  fieldBlock: {
    gap: 6,
  },
  fieldLabel: { ...t.type.caption, color: t.colors.text,
  },
  courseSelectRow: {
    gap: 8,
  },
  dayRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  courseChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: t.radius.md,
    backgroundColor: t.colors['surface-sunken'],
    borderWidth: 1,
    borderColor: t.colors.border,
  },
  courseChipSelected: {
    backgroundColor: t.colors.primary,
    borderColor: t.colors.primary,
  },
  courseChipText: { ...t.type.subhead, color: t.colors.text,
  },
  courseChipTextSelected: {
    color: t.colors['on-primary'],
  },
  popularTimesRow: {
    gap: 8,
  },
  timeChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: t.radius.md,
    backgroundColor: t.colors['surface-sunken'],
    borderWidth: 1,
    borderColor: t.colors.border,
  },
  timeChipSelected: {
    backgroundColor: t.colors.primary,
    borderColor: t.colors.primary,
  },
  timeChipText: { ...t.type.caption, color: t.colors.text,
  },
  timeChipTextSelected: {
    color: t.colors['on-primary'],
    fontWeight: '600',
  },
  twoColRow: {
    flexDirection: 'row',
    gap: 12,
  },
  input: { ...t.type.footnote, height: 46,
    backgroundColor: t.colors['surface-raised'],
    borderWidth: 1,
    borderColor: t.colors.border,
    borderRadius: t.radius.md,
    paddingHorizontal: 12,
    color: t.colors.text,
  },
  saveSlotBtn: {
    height: 48,
    backgroundColor: t.colors.primary,
    borderRadius: t.radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  saveSlotBtnText: { ...t.type.subhead, color: t.colors['on-primary'],
    },
}));
