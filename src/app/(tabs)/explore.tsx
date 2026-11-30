import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  TextInput,
  Modal,
} from 'react-native';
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
import { ZuriColors, ZuriFonts } from '@/constants/zuri-theme';

export default function CoursesScreen() {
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
      color: '#272e0a',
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
          <Ionicons name="add" size={20} color="#ffffff" />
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
                <Ionicons name="person-outline" size={14} color="#77786c" />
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
                  <Ionicons name="create-outline" size={16} color="#77786c" />
                </Pressable>
              </View>

              <View style={styles.slotsRow}>
                <Ionicons name="time-outline" size={14} color="#77786c" />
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
                  <Ionicons name="albums-outline" size={14} color="#c5832b" />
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
                  <Ionicons name="sparkles" size={14} color="#ffffff" />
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
              <Ionicons name="close" size={22} color="#1b1c19" />
            </Pressable>
          </View>
          <Text style={styles.inputLabel}>Course name</Text>
          <TextInput
            style={styles.textInput}
            value={editTitle}
            onChangeText={setEditTitle}
            placeholder="e.g. Introduction to Software Engineering"
            placeholderTextColor="#999"
          />
          <Text style={styles.inputLabel}>Lecturer</Text>
          <TextInput
            style={styles.textInput}
            value={editLecturer}
            onChangeText={setEditLecturer}
            placeholder="e.g. Dr. Okafor"
            placeholderTextColor="#999"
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
                <Ionicons name="close" size={22} color="#1b1c19" />
              </Pressable>
            </View>

            <Text style={styles.inputLabel}>Course Code</Text>
            <TextInput
              style={styles.textInput}
              value={newCode}
              onChangeText={setNewCode}
              placeholder="e.g. CSC 305"
              placeholderTextColor="#999"
              autoCapitalize="characters"
            />

            <Text style={styles.inputLabel}>Course Title</Text>
            <TextInput
              style={styles.textInput}
              value={newTitle}
              onChangeText={setNewTitle}
              placeholder="e.g. Software Engineering Methods"
              placeholderTextColor="#999"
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
                  placeholderTextColor="#999"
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
                  placeholderTextColor="#999"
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

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#fbf9f4',
  },
  topAppBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(199, 199, 185, 0.25)',
    backgroundColor: '#fbf9f4',
  },
  appBarLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  appTitle: {
    fontFamily: ZuriFonts.displayBold,
    fontSize: 26,
    color: '#272e0a',
  },
  semesterBadge: {
    backgroundColor: '#f5f3ee',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: 'rgba(199, 199, 185, 0.3)',
  },
  semesterBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#5b6239',
  },
  addCourseButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#272e0a',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
  },
  addCourseButtonText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#ffffff',
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 16,
  },
  summaryBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    backgroundColor: '#ffffff',
    borderRadius: 14,
    paddingVertical: 16,
    borderWidth: 1,
    borderColor: 'rgba(199, 199, 185, 0.25)',
    marginBottom: 20,
  },
  summaryCol: {
    alignItems: 'center',
  },
  summaryLabel: {
    fontFamily: ZuriFonts.bodyMedium,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.8,
    color: '#77786c',
    marginBottom: 4,
  },
  summaryValue: {
    fontFamily: ZuriFonts.headlineMedium,
    fontSize: 16,
    fontWeight: '700',
    color: '#272e0a',
  },
  summaryDivider: {
    width: 1,
    height: 28,
    backgroundColor: 'rgba(199, 199, 185, 0.3)',
  },
  sectionHeader: {
    marginBottom: 14,
  },
  sectionTitle: {
    fontFamily: ZuriFonts.headlineMedium,
    fontSize: 20,
    fontWeight: '700',
    color: '#1b1c19',
  },
  sectionSubtitle: {
    fontFamily: ZuriFonts.bodyRegular,
    fontSize: 13,
    color: '#77786c',
    marginTop: 2,
  },
  courseCard: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 18,
    borderWidth: 1,
    borderColor: 'rgba(199, 199, 185, 0.25)',
    marginBottom: 14,
  },
  courseCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  codePill: {
    backgroundColor: '#3d441e',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  codePillText: {
    fontFamily: ZuriFonts.bodyMedium,
    fontSize: 12,
    fontWeight: '700',
    color: '#dfe7b3',
  },
  unitsBadge: {
    backgroundColor: '#f5f3ee',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  unitsBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#46483d',
  },
  courseTitle: {
    fontFamily: ZuriFonts.headlineMedium,
    fontSize: 17,
    fontWeight: '700',
    color: '#1b1c19',
    lineHeight: 23,
    marginBottom: 8,
  },
  lecturerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  addInfoLink: { fontSize: 15, fontWeight: '700', color: '#735c00', marginBottom: 6 },
  addInfoLinkSmall: { fontSize: 13, fontWeight: '600', color: '#735c00' },
  lecturerText: {
    fontFamily: ZuriFonts.bodyRegular,
    fontSize: 13,
    color: '#46483d',
  },
  slotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 14,
  },
  slotsText: {
    fontFamily: ZuriFonts.bodyRegular,
    fontSize: 13,
    color: '#77786c',
  },
  courseActions: {
    flexDirection: 'row',
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: 'rgba(199, 199, 185, 0.2)',
    paddingTop: 12,
  },
  inspectButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#fbf5ed',
    paddingVertical: 9,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(197, 131, 43, 0.25)',
  },
  inspectButtonText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#c5832b',
  },
  askButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#272e0a',
    paddingVertical: 9,
    borderRadius: 8,
  },
  askButtonText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#ffffff',
  },
  recordButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#f5f3ee',
    paddingVertical: 9,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(199, 199, 185, 0.35)',
  },
  recordButtonText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#272e0a',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: '#c7c7b9',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  modalHeading: {
    fontFamily: ZuriFonts.headlineMedium,
    fontSize: 18,
    fontWeight: '700',
    color: '#1b1c19',
  },
  inputLabel: {
    fontFamily: ZuriFonts.bodyMedium,
    fontSize: 13,
    fontWeight: '600',
    color: '#46483d',
    marginBottom: 6,
    marginTop: 8,
  },
  textInput: {
    backgroundColor: '#f5f3ee',
    borderWidth: 1,
    borderColor: '#e4e2dd',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 15,
    color: '#1b1c19',
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#f5f3ee',
    borderWidth: 1,
    borderColor: '#e4e2dd',
  },
  chipOn: { backgroundColor: '#272e0a', borderColor: '#272e0a' },
  chipText: { fontSize: 13, fontWeight: '600', color: '#1b1c19' },
  chipTextOn: { color: '#ffffff' },
  saveModalButton: {
    backgroundColor: '#272e0a',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 18,
  },
  saveModalButtonText: {
    color: '#ffffff',
    fontWeight: '700',
    fontSize: 15,
  },
});
