import React, { useState } from 'react';
import { View, Text, ScrollView, Pressable, TextInput, Modal } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useAcademicContext, CourseItem, type TimetableSlot } from '@/context/academic-context';
import { KeyboardSheet } from '@/components/ui/keyboard-sheet';
import { FAB_CLEARANCE } from '@/components/record-fab';

const DAYS: TimetableSlot['day'][] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const TIMES = [
  { start: '08:00 AM', end: '10:00 AM' },
  { start: '10:00 AM', end: '12:00 PM' },
  { start: '12:00 PM', end: '02:00 PM' },
  { start: '02:00 PM', end: '04:00 PM' },
  { start: '04:00 PM', end: '06:00 PM' },
];
import { useLectures } from '@/context/lectures-context';
import { makeStyles, useTheme } from '@/theme';

export default function CoursesScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { state, addCourse, removeCourse, addTimetableSlot, editCourse } = useAcademicContext();
  const [editing, setEditing] = useState<CourseItem | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editLecturer, setEditLecturer] = useState('');
  const openEdit = (c: CourseItem) => {
    setEditing(c);
    setEditTitle(c.title === c.code ? '' : c.title);
    setEditLecturer(c.lecturer ?? '');
  };
  const { lectures } = useLectures();
  const lectureCounts = lectures.reduce<Record<string, number>>((acc, l) => {
    if (l.courseId) acc[l.courseId] = (acc[l.courseId] ?? 0) + 1;
    return acc;
  }, {});

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [newCode, setNewCode] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newUnits, setNewUnits] = useState('3');
  const [newLecturer, setNewLecturer] = useState('');
  const [newDays, setNewDays] = useState<TimetableSlot['day'][]>([]);
  const [newTime, setNewTime] = useState(TIMES[0]);
  const [newVenue, setNewVenue] = useState('');
  const toggleDay = (d: TimetableSlot['day']) =>
    setNewDays((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]));

  const totalUnits = state.courses.reduce((sum: number, c: CourseItem) => sum + (c.units || 0), 0);

  const handleAddCourse = () => {
    if (!newCode.trim() || !newTitle.trim()) return;
    const code = newCode.trim().toUpperCase();
    const courseId = addCourse({
      code,
      title: newTitle.trim(),
      units: parseInt(newUnits, 10) || 3,
      lecturer: newLecturer.trim() || 'Department Lecturer',
      color: colors.text,
    });
    for (const day of newDays) {
      addTimetableSlot({ courseId, courseCode: code, day, startTime: newTime.start, endTime: newTime.end, venue: newVenue.trim() });
    }
    setNewCode('');
    setNewTitle('');
    setNewLecturer('');
    setNewDays([]);
    setNewVenue('');
    setIsAddModalOpen(false);
  };

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      {/* Top App Bar */}
      <View style={styles.topAppBar}>
        <View style={styles.appBarLeft}>
          <Text style={styles.appTitle}>Courses</Text>
          <View style={styles.semesterBadge}>
            <Text style={styles.semesterBadgeText}>{state.semester}</Text>
          </View>
        </View>

        <Pressable
          style={styles.addCourseButton}
          onPress={() => setIsAddModalOpen(true)}
        >
          <Ionicons name="add" size={20} color={colors['on-primary']} />
          <Text style={styles.addCourseButtonText}>Add Course</Text>
        </Pressable>
      </View>

      <KeyboardAwareScrollView bottomOffset={24} keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.scrollContent, { paddingBottom: FAB_CLEARANCE }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Semester Summary Banner */}
        <View style={styles.summaryBanner}>
          <View style={styles.summaryCol}>
            <Text style={styles.summaryLabel}>ENROLLED</Text>
            <Text style={styles.summaryValue}>{state.courses.length} Courses</Text>
          </View>
          <View style={styles.summaryDivider} />
          <View style={styles.summaryCol}>
            <Text style={styles.summaryLabel}>TOTAL UNITS</Text>
            <Text style={styles.summaryValue}>{totalUnits} Units</Text>
          </View>
          <View style={styles.summaryDivider} />
          <View style={styles.summaryCol}>
            <Text style={styles.summaryLabel}>LEVEL</Text>
            <Text style={styles.summaryValue}>{state.level}</Text>
          </View>
        </View>

        {/* Section Title */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Enrolled Course Catalog</Text>
          <Text style={styles.sectionSubtitle}>
            Tap a course to see its schedule and recorded lectures
          </Text>
        </View>

        {/* Course Cards */}
        {state.courses.map((course: CourseItem) => {
          // Count lectures for this course in timetable
          const slots = state.timetable.filter(
            (t: any) => t.courseCode.toLowerCase() === course.code.toLowerCase()
          );

          return (
            <Pressable
              key={course.id}
              style={styles.courseCard}
              onPress={() => router.push(`/course/${course.id}` as any)}
              accessibilityRole="button"
              accessibilityLabel={`${course.code} ${course.title}`}
            >
              <View style={styles.courseCardHeader}>
                <View style={styles.codePill}>
                  <Text style={styles.codePillText}>{course.code}</Text>
                </View>
                <View style={styles.unitsBadge}>
                  <Text style={styles.unitsBadgeText}>{course.units} Credit Units</Text>
                </View>
              </View>

              {course.title && course.title !== course.code ? (
                <Text style={styles.courseTitle}>{course.title}</Text>
              ) : (
                <Pressable onPress={() => openEdit(course)} hitSlop={6} accessibilityRole="button">
                  <Text style={styles.addInfoLink}>+ Add the course name</Text>
                </Pressable>
              )}

              <View style={styles.lecturerRow}>
                <Ionicons name="person-outline" size={14} color={colors['text-subtle']} />
                {course.lecturer ? (
                  <Text style={styles.lecturerText}>{course.lecturer}</Text>
                ) : (
                  <Pressable onPress={() => openEdit(course)} hitSlop={6} accessibilityRole="button">
                    <Text style={styles.addInfoLinkSmall}>Add lecturer</Text>
                  </Pressable>
                )}
                <Pressable
                  onPress={() => openEdit(course)}
                  hitSlop={10}
                  style={{ marginLeft: 'auto' }}
                  accessibilityRole="button"
                  accessibilityLabel={`Edit ${course.code}`}
                >
                  <Ionicons name="create-outline" size={16} color={colors['text-subtle']} />
                </Pressable>
              </View>

              <View style={styles.slotsRow}>
                <Ionicons name="time-outline" size={14} color={colors['text-subtle']} />
                <Text style={styles.slotsText}>
                  {slots.length > 0
                    ? `${slots.length} weekly lecture session${slots.length > 1 ? 's' : ''}`
                    : 'No timetable slots assigned yet'}
                </Text>
              </View>

              <View style={styles.courseActions}>
                <Pressable
                  style={styles.inspectButton}
                  onPress={() => router.push({ pathname: '/course/[id]', params: { id: course.id, tab: 'lectures' } } as any)}
                >
                  <Ionicons name="albums-outline" size={14} color={colors['accent-text']} />
                  <Text style={styles.inspectButtonText}>
                    Lectures{lectureCounts[course.id] ? ` · ${lectureCounts[course.id]}` : ''}
                  </Text>
                </Pressable>

                <Pressable
                  style={styles.askButton}
                  accessibilityRole="button"
                  accessibilityLabel={`Ask Zuri about ${course.code}`}
                  onPress={() => router.push({ pathname: '/ask', params: { courseId: course.id } } as any)}
                >
                  <Ionicons name="sparkles" size={14} color={colors['on-primary']} />
                  <Text style={styles.askButtonText}>Ask Zuri</Text>
                </Pressable>
              </View>
            </Pressable>
          );
        })}
      </KeyboardAwareScrollView>

      {/* Edit course: full name and lecturer */}
      <Modal statusBarTranslucent navigationBarTranslucent visible={!!editing} animationType="fade" transparent onRequestClose={() => setEditing(null)}>
        <KeyboardSheet backdropStyle={styles.modalOverlay} sheetStyle={styles.modalCard}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalHeading}>Edit {editing?.code}</Text>
            <Pressable onPress={() => setEditing(null)} accessibilityLabel="Close">
              <Ionicons name="close" size={22} color={colors.text} />
            </Pressable>
          </View>
          <Text style={styles.inputLabel}>Course name</Text>
          <TextInput
            style={styles.textInput}
            value={editTitle}
            onChangeText={setEditTitle}
            placeholder="e.g. Introduction to Software Engineering"
            placeholderTextColor={colors['text-subtle']}
          />
          <Text style={styles.inputLabel}>Lecturer</Text>
          <TextInput
            style={styles.textInput}
            value={editLecturer}
            onChangeText={setEditLecturer}
            placeholder="e.g. Dr. Okafor"
            placeholderTextColor={colors['text-subtle']}
          />
          <Pressable
            style={styles.saveModalButton}
            onPress={() => {
              if (editing) editCourse(editing.id, { title: editTitle, lecturer: editLecturer });
              setEditing(null);
            }}
          >
            <Text style={styles.saveModalButtonText}>Save</Text>
          </Pressable>
        </KeyboardSheet>
      </Modal>

      {/* Add Course Modal */}
      <Modal statusBarTranslucent navigationBarTranslucent visible={isAddModalOpen} animationType="slide" transparent>
        <KeyboardSheet backdropStyle={styles.modalOverlay} sheetStyle={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalHeading}>Enroll New Course</Text>
              <Pressable onPress={() => setIsAddModalOpen(false)}>
                <Ionicons name="close" size={22} color={colors.text} />
              </Pressable>
            </View>

            <Text style={styles.inputLabel}>Course Code</Text>
            <TextInput
              style={styles.textInput}
              value={newCode}
              onChangeText={setNewCode}
              placeholder="e.g. CSC 305"
              placeholderTextColor={colors['text-subtle']}
              autoCapitalize="characters"
            />

            <Text style={styles.inputLabel}>Course Title</Text>
            <TextInput
              style={styles.textInput}
              value={newTitle}
              onChangeText={setNewTitle}
              placeholder="e.g. Software Engineering Methods"
              placeholderTextColor={colors['text-subtle']}
            />

            <View style={{ flexDirection: 'row', gap: 12 }}>
              <View style={{ flex: 1 }}>
                <Text style={styles.inputLabel}>Units</Text>
                <TextInput
                  style={styles.textInput}
                  value={newUnits}
                  onChangeText={setNewUnits}
                  placeholder="3"
                  keyboardType="numeric"
                />
              </View>
              <View style={{ flex: 2 }}>
                <Text style={styles.inputLabel}>Lecturer</Text>
                <TextInput
                  style={styles.textInput}
                  value={newLecturer}
                  onChangeText={setNewLecturer}
                  placeholder="e.g. Dr. Okafor"
                  placeholderTextColor={colors['text-subtle']}
                />
              </View>
            </View>

            <Text style={styles.inputLabel}>Class days (pick all that apply)</Text>
            <View style={styles.chipRow}>
              {DAYS.map((d) => {
                const on = newDays.includes(d);
                return (
                  <Pressable
                    key={d}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    onPress={() => toggleDay(d)}
                    style={[styles.chip, on && styles.chipOn]}
                  >
                    <Text style={[styles.chipText, on && styles.chipTextOn]}>{d}</Text>
                  </Pressable>
                );
              })}
            </View>

            {newDays.length > 0 && (
              <>
                <Text style={styles.inputLabel}>Class time</Text>
                <View style={styles.chipRow}>
                  {TIMES.map((t) => {
                    const on = newTime.start === t.start;
                    return (
                      <Pressable
                        key={t.start}
                        accessibilityRole="button"
                        accessibilityState={{ selected: on }}
                        onPress={() => setNewTime(t)}
                        style={[styles.chip, on && styles.chipOn]}
                      >
                        <Text style={[styles.chipText, on && styles.chipTextOn]}>{`${t.start} – ${t.end}`}</Text>
                      </Pressable>
                    );
                  })}
                </View>
                <Text style={styles.inputLabel}>Venue</Text>
                <TextInput
                  style={styles.textInput}
                  value={newVenue}
                  onChangeText={setNewVenue}
                  placeholder="e.g. Lecture Theatre A"
                  placeholderTextColor={colors['text-subtle']}
                />
              </>
            )}

            <Pressable style={styles.saveModalButton} onPress={handleAddCourse}>
              <Text style={styles.saveModalButtonText}>Add to Curriculum</Text>
            </Pressable>
        </KeyboardSheet>
      </Modal>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  screen: {
    flex: 1,
    backgroundColor: t.colors.surface,
  },
  topAppBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: t.space[5],
    paddingVertical: t.space[4],
    borderBottomWidth: 1,
    borderBottomColor: t.colors.border,
    backgroundColor: t.colors.surface,
  },
  appBarLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[3],
  },
  appTitle: { ...t.type['title-1'],
    color: t.colors.text,
  },
  semesterBadge: {
    backgroundColor: t.colors['surface-sunken'],
    paddingHorizontal: t.space[2],
    paddingVertical: t.space[1],
    borderRadius: t.radius.sm,
    borderWidth: 1,
    borderColor: t.colors.border,
  },
  semesterBadgeText: { ...t.type.caption,
    color: t.colors['text-muted'],
  },
  addCourseButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[1],
    backgroundColor: t.colors.primary,
    paddingHorizontal: t.space[3],
    paddingVertical: t.space[2],
    borderRadius: t.radius.md,
  },
  addCourseButtonText: { ...t.type.caption,
    color: t.colors['on-primary'],
  },
  scrollContent: {
    paddingHorizontal: t.space[5],
    paddingTop: t.space[4],
  },
  summaryBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    backgroundColor: t.colors['surface-raised'],
    borderRadius: t.radius.md,
    paddingVertical: t.space[4],
    borderWidth: 1,
    borderColor: t.colors.border,
    marginBottom: t.space[5],
  },
  summaryCol: {
    alignItems: 'center',
  },
  summaryLabel: { ...t.type.eyebrow,
    color: t.colors['text-subtle'],
    marginBottom: t.space[1],
  },
  summaryValue: { ...t.type['title-2'],
    color: t.colors.text,
  },
  summaryDivider: {
    width: 1,
    height: 28,
    backgroundColor: t.colors.border,
  },
  sectionHeader: {
    marginBottom: t.space[4],
  },
  sectionTitle: { ...t.type['title-2'],
    color: t.colors.text,
  },
  sectionSubtitle: { ...t.type.footnote,
    color: t.colors['text-subtle'],
    marginTop: 2,
  },
  courseCard: {
    backgroundColor: t.colors['surface-raised'],
    borderRadius: t.radius.md,
    padding: t.space[5],
    borderWidth: 1,
    borderColor: t.colors.border,
    marginBottom: t.space[4],
  },
  courseCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: t.space[2],
  },
  codePill: {
    backgroundColor: t.colors['primary-pressed'],
    paddingHorizontal: t.space[2],
    paddingVertical: t.space[1],
    borderRadius: t.radius.sm,
  },
  codePillText: { ...t.type.caption,
    color: t.colors['text-on-inverse-muted'],
  },
  unitsBadge: {
    backgroundColor: t.colors['surface-sunken'],
    paddingHorizontal: t.space[2],
    paddingVertical: t.space[1],
    borderRadius: t.radius.sm,
  },
  unitsBadgeText: { ...t.type.caption,
    color: t.colors['text-muted'],
  },
  courseTitle: { ...t.type['title-2'],
    color: t.colors.text,
    marginBottom: t.space[2],
  },
  lecturerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[2],
    marginBottom: t.space[1],
  },
  addInfoLink: { ...t.type.callout, color: t.colors['accent-text'], marginBottom: t.space[2] },
  addInfoLinkSmall: { ...t.type.footnote, color: t.colors['accent-text'] },
  lecturerText: { ...t.type.footnote,
    color: t.colors['text-muted'],
  },
  slotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[2],
    marginBottom: t.space[4],
  },
  slotsText: { ...t.type.footnote,
    color: t.colors['text-subtle'],
  },
  courseActions: {
    flexDirection: 'row',
    gap: t.space[3],
    borderTopWidth: 1,
    borderTopColor: t.colors.border,
    paddingTop: t.space[3],
  },
  inspectButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: t.space[2],
    backgroundColor: t.colors['surface-sunken'],
    paddingVertical: t.space[2],
    borderRadius: t.radius.md,
    borderWidth: 1,
    borderColor: t.colors.accent,
  },
  inspectButtonText: { ...t.type.caption,
    color: t.colors['accent-text'],
  },
  askButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: t.space[2],
    backgroundColor: t.colors.primary,
    paddingVertical: t.space[2],
    borderRadius: t.radius.md,
  },
  askButtonText: { ...t.type.caption,
    color: t.colors['on-primary'],
  },
  recordButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: t.space[2],
    backgroundColor: t.colors['surface-sunken'],
    paddingVertical: t.space[2],
    borderRadius: t.radius.md,
    borderWidth: 1,
    borderColor: t.colors.border,
  },
  recordButtonText: { ...t.type.caption,
    color: t.colors.text,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: t.colors.scrim,
    justifyContent: 'center',
    padding: t.space[5],
  },
  modalCard: {
    backgroundColor: t.colors['surface-raised'],
    borderRadius: t.radius.lg,
    padding: t.space[5],
    borderWidth: 1,
    borderColor: t.colors['border-strong'],
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: t.space[4],
  },
  modalHeading: { ...t.type['title-2'],
    color: t.colors.text,
  },
  inputLabel: { ...t.type.caption,
    color: t.colors['text-muted'],
    marginBottom: t.space[2],
    marginTop: t.space[2],
  },
  textInput: { ...t.type.callout,
    backgroundColor: t.colors['surface-sunken'],
    borderWidth: 1,
    borderColor: t.colors.border,
    borderRadius: t.radius.md,
    paddingHorizontal: t.space[4],
    paddingVertical: t.space[3],
    color: t.colors.text,
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[2] },
  chip: {
    paddingHorizontal: t.space[3],
    paddingVertical: t.space[2],
    borderRadius: t.radius.sm,
    backgroundColor: t.colors['surface-sunken'],
    borderWidth: 1,
    borderColor: t.colors.border,
  },
  chipOn: { backgroundColor: t.colors.primary, borderColor: t.colors.primary },
  chipText: { ...t.type.footnote, color: t.colors.text },
  chipTextOn: { color: t.colors['on-primary'] },
  saveModalButton: {
    backgroundColor: t.colors.primary,
    borderRadius: t.radius.md,
    paddingVertical: t.space[3],
    alignItems: 'center',
    marginTop: t.space[5],
  },
  saveModalButtonText: { ...t.type.callout,
    color: t.colors['on-primary'],
  },
}));
