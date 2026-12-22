import React, { useState } from 'react';
import { View, Pressable, TextInput, Modal } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router, type Href } from 'expo-router';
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
import { BentoScreen, NumberTile, Pair, Tile } from '@/components/bento';
import { Button, makeStyles, StateView, Text, useTheme } from '@/theme';

export default function CoursesScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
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
    <View style={styles.screen}>
      <BentoScreen
        eyebrow={[state.level, state.semester].filter(Boolean).join(' · ')}
        title="Courses"
        right={<Button size="sm" icon="add" label="Add" accessibilityLabel="Add a course" onPress={() => setIsAddModalOpen(true)} style={styles.add} />}
      >
        <Pair>
          <NumberTile index={1} tone="tint" label="Courses" value={`${state.courses.length}`} note="this semester" />
          <NumberTile index={2} label="Units" value={`${totalUnits}`} note="in total" />
        </Pair>

        {!state.courses.length && (
          <StateView kind="empty" icon="school-outline" title="No courses yet" body="Add the courses you take. Each one keeps its classes, notes and practice together." actionLabel="Add a course" onAction={() => setIsAddModalOpen(true)} />
        )}

        {state.courses.map((course: CourseItem, i: number) => {
          const slots = state.timetable.filter((s: TimetableSlot) => s.courseCode.toLowerCase() === course.code.toLowerCase()).length;
          const named = !!course.title && course.title !== course.code;
          const recorded = lectureCounts[course.id] ?? 0;
          return (
            <Tile key={course.id} index={i + 3}>
              <View style={styles.cardHead}>
                <Pressable
                  onPress={() => router.push(`/course/${course.id}` as Href)}
                  style={({ pressed }) => [styles.cardMain, pressed && styles.pressed]}
                  accessibilityRole="button"
                  accessibilityLabel={`${course.code} ${course.title}`}
                >
                  <Text variant="eyebrow" color="accent-text">
                    {`${course.code} · ${course.units} ${course.units === 1 ? 'UNIT' : 'UNITS'}`}
                  </Text>
                  <Text variant="title-2">{named ? course.title : course.code}</Text>
                  <Text variant="footnote" color="text-muted">
                    {[course.lecturer, slots ? `${slots} ${slots === 1 ? 'class' : 'classes'} a week` : 'No class times yet'].filter(Boolean).join(' · ')}
                  </Text>
                </Pressable>
                <Pressable onPress={() => openEdit(course)} style={styles.edit} accessibilityRole="button" accessibilityLabel={`Edit ${course.code}`}>
                  <Ionicons name="create-outline" size={20} color={colors['text-subtle']} />
                </Pressable>
              </View>
              {(!named || !course.lecturer) && (
                <Pressable onPress={() => openEdit(course)} hitSlop={12} accessibilityRole="button">
                  <Text variant="subhead" color="accent-text">
                    {named ? 'Add lecturer' : 'Add the course name'}
                  </Text>
                </Pressable>
              )}
              <View style={styles.cardActions}>
                <Button
                  size="sm"
                  icon="sparkles"
                  label="Ask Zuri"
                  accessibilityLabel={`Ask Zuri about ${course.code}`}
                  onPress={() => router.push({ pathname: '/ask', params: { courseId: course.id } } as unknown as Href)}
                />
                <Button
                  size="sm"
                  variant="tonal"
                  icon="albums-outline"
                  label={recorded ? `Lectures · ${recorded}` : 'Lectures'}
                  accessibilityLabel={`Lectures for ${course.code}`}
                  onPress={() => router.push({ pathname: '/course/[id]', params: { id: course.id, tab: 'lectures' } } as unknown as Href)}
                />
              </View>
            </Tile>
          );
        })}
        <View style={{ height: FAB_CLEARANCE - 96 }} />
      </BentoScreen>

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
              <Text style={styles.modalHeading}>Add a course</Text>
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
              <Text style={styles.saveModalButtonText}>Add course</Text>
            </Pressable>
        </KeyboardSheet>
      </Modal>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  screen: { flex: 1, backgroundColor: t.colors.surface },
  add: { marginTop: t.space[3] },
  cardHead: { flexDirection: 'row', alignItems: 'flex-start' },
  cardMain: { flex: 1, gap: t.space[1] },
  pressed: { opacity: 0.88 },
  edit: { width: t.size['touch-target'], height: t.size['touch-target'], alignItems: 'center', justifyContent: 'center', marginTop: -t.space[2], marginRight: -t.space[2] },
  cardActions: { flexDirection: 'row', gap: t.space[2], marginTop: t.space[2] },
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
