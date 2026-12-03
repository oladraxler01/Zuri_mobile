import React, { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAcademic, type TimetableSlot } from '@/context/academic-context';
import { KeyboardSheet } from '@/components/ui/keyboard-sheet';
import { makeStyles, useTheme, Text } from '@/theme';
import { normaliseCode } from '@/utils/timetable-import';
import { normaliseMeetingUrl } from '@/utils/meeting-link';

const DAYS: TimetableSlot['day'][] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const PRESETS = [
  { start: '08:00 AM', end: '10:00 AM' },
  { start: '10:00 AM', end: '12:00 PM' },
  { start: '12:00 PM', end: '02:00 PM' },
  { start: '02:00 PM', end: '04:00 PM' },
  { start: '04:00 PM', end: '06:00 PM' },
];
const NEW = '__new__';

/** "9", "9:30", "9.30am", "14:00" → "09:30 AM". Null when it isn't a time. */
export function normaliseTime(value: string): string | null {
  const m = value.trim().match(/^(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)?$/i);
  if (!m) return null;
  let h = parseInt(m[1], 10);
  const min = m[2] ? parseInt(m[2], 10) : 0;
  if (h > 23 || min > 59) return null;
  const mer = m[3]?.toLowerCase();
  if (mer === 'pm' && h < 12) h += 12;
  if (mer === 'am' && h === 12) h = 0;
  if (!mer && h >= 1 && h <= 6) h += 12; // "2" in a timetable means 2 PM
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${String(h12).padStart(2, '0')}:${String(min).padStart(2, '0')} ${suffix}`;
}

/**
 * Add or edit one class. Pick one of your courses or type a new one (it's added
 * to your courses), choose the day (Mon–Sun), the time and the venue.
 * Editing shows Delete too.
 */
export function ClassEditorSheet({
  visible,
  onClose,
  slot,
  defaultDay = 'Mon',
  defaultCourseId,
}: {
  visible: boolean;
  onClose: () => void;
  /** The class to edit; omit to add a new one. */
  slot?: TimetableSlot;
  defaultDay?: TimetableSlot['day'];
  defaultCourseId?: string;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { state, addCourse, addTimetableSlot, updateTimetableSlot, removeTimetableSlot } = useAcademic();

  const [courseId, setCourseId] = useState('');
  const [newCode, setNewCode] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [day, setDay] = useState<TimetableSlot['day']>(defaultDay);
  const [start, setStart] = useState('08:00 AM');
  const [end, setEnd] = useState('10:00 AM');
  const [venue, setVenue] = useState('');
  const [meetingUrl, setMeetingUrl] = useState('');
  const [error, setError] = useState('');

  // Fill the form each time it opens.
  useEffect(() => {
    if (!visible) return;
    setError('');
    setNewCode('');
    setNewTitle('');
    if (slot) {
      setCourseId(state.courses.some((c) => c.id === slot.courseId) ? slot.courseId : NEW);
      if (!state.courses.some((c) => c.id === slot.courseId)) setNewCode(slot.courseCode);
      setDay(slot.day);
      setStart(slot.startTime);
      setEnd(slot.endTime);
      setVenue(slot.venue);
      setMeetingUrl(slot.meetingUrl ?? '');
    } else {
      const first = defaultCourseId ?? state.courses[0]?.id;
      setCourseId(first ?? NEW);
      setDay(defaultDay);
      setStart('08:00 AM');
      setEnd('10:00 AM');
      setVenue('');
      setMeetingUrl('');
    }
  }, [visible]);

  const save = () => {
    const s = normaliseTime(start);
    const e = normaliseTime(end);
    if (!s || !e) {
      setError('Enter the start and end time like 9:00 AM or 14:00.');
      return;
    }
    const link = meetingUrl.trim() ? normaliseMeetingUrl(meetingUrl) : undefined;
    if (link === null) {
      setError('That link doesn’t look like a Google Meet, Zoom or Teams link. Copy it from Google Classroom and paste it again.');
      return;
    }
    let id = courseId;
    let code = state.courses.find((c) => c.id === courseId)?.code ?? '';
    if (courseId === NEW) {
      code = normaliseCode(newCode);
      if (!/^[A-Z]{2,4} \d{3}$/.test(code)) {
        setError('Enter the course code, like CSC 101.');
        return;
      }
      const existing = state.courses.find((c) => normaliseCode(c.code) === code);
      id = existing?.id ?? addCourse({ code, title: newTitle.trim() || code, units: 3 });
    }
    const fields = {
      courseId: id,
      courseCode: code,
      day,
      startTime: s,
      endTime: e,
      venue: venue.trim() || (link ? 'Online' : 'Venue not set'),
      meetingUrl: link,
    };
    if (slot) updateTimetableSlot(slot.id, fields);
    else addTimetableSlot(fields);
    onClose();
  };

  const remove = () => {
    if (slot) removeTimetableSlot(slot.id);
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <KeyboardSheet backdropStyle={styles.backdrop} sheetStyle={styles.sheet}>
        <View style={styles.header}>
          <Text style={styles.title}>{slot ? 'Edit class' : 'Add class'}</Text>
          <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Close">
            <Ionicons name="close" size={24} color={colors.text} />
          </Pressable>
        </View>

        <Text style={styles.label}>Course</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row} keyboardShouldPersistTaps="handled">
          {state.courses.map((c) => (
            <Chip key={c.id} label={c.code} on={courseId === c.id} onPress={() => setCourseId(c.id)} />
          ))}
          <Chip label="+ New course" on={courseId === NEW} onPress={() => setCourseId(NEW)} />
        </ScrollView>
        {courseId === NEW && (
          <View style={styles.newCourse}>
            <TextInput
              style={styles.input}
              value={newCode}
              onChangeText={setNewCode}
              placeholder="Course code, e.g. CSC 101"
              placeholderTextColor={colors['text-subtle']}
              autoCapitalize="characters"
            />
            <TextInput
              style={styles.input}
              value={newTitle}
              onChangeText={setNewTitle}
              placeholder="Course title (optional)"
              placeholderTextColor={colors['text-subtle']}
            />
          </View>
        )}

        <Text style={styles.label}>Day</Text>
        <View style={styles.wrap}>
          {DAYS.map((d) => (
            <Chip key={d} label={d} on={day === d} onPress={() => setDay(d)} />
          ))}
        </View>

        <Text style={styles.label}>Time</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row} keyboardShouldPersistTaps="handled">
          {PRESETS.map((p) => (
            <Chip
              key={p.start}
              label={`${p.start.replace(':00', '')} – ${p.end.replace(':00', '')}`}
              on={start === p.start && end === p.end}
              onPress={() => {
                setStart(p.start);
                setEnd(p.end);
              }}
            />
          ))}
        </ScrollView>
        <View style={styles.times}>
          <View style={{ flex: 1 }}>
            <Text style={styles.small}>Starts</Text>
            <TextInput style={styles.input} value={start} onChangeText={setStart} placeholder="09:00 AM" placeholderTextColor={colors['text-subtle']} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.small}>Ends</Text>
            <TextInput style={styles.input} value={end} onChangeText={setEnd} placeholder="11:00 AM" placeholderTextColor={colors['text-subtle']} />
          </View>
        </View>

        <Text style={styles.label}>Venue</Text>
        <TextInput
          style={styles.input}
          value={venue}
          onChangeText={setVenue}
          placeholder="e.g. Lecture Theatre A"
          placeholderTextColor={colors['text-subtle']}
        />

        <Text style={styles.label}>Online class link (optional)</Text>
        <TextInput
          style={styles.input}
          value={meetingUrl}
          onChangeText={setMeetingUrl}
          placeholder="Paste the Google Meet link from Classroom"
          placeholderTextColor={colors['text-subtle']}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
        />

        {!!error && <Text style={styles.error}>{error}</Text>}

        <Pressable style={({ pressed }) => [styles.save, pressed && { opacity: 0.9 }]} onPress={save} accessibilityRole="button">
          <Text style={styles.saveText}>{slot ? 'Save changes' : `Add to ${day}`}</Text>
        </Pressable>
        {slot && (
          <Pressable style={styles.delete} onPress={remove} accessibilityRole="button">
            <Ionicons name="trash-outline" size={16} color={colors.danger} />
            <Text style={styles.deleteText}>Delete this class</Text>
          </Pressable>
        )}
      </KeyboardSheet>
    </Modal>
  );
}

function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const styles = useStyles();
  return (
    <Pressable
      onPress={onPress}
      style={[styles.chip, on && styles.chipOn]}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
    >
      <Text style={[styles.chipText, on && styles.chipTextOn]}>{label}</Text>
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  backdrop: { flex: 1, backgroundColor: t.colors.scrim, justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: t.colors['surface-raised'],
    borderTopLeftRadius: t.radius.xl,
    borderTopRightRadius: t.radius.xl,
    padding: t.space[5],
    paddingBottom: t.space[8],
  },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: t.space[2] },
  title: { ...t.type.headline, color: t.colors.text },
  label: { ...t.type.caption, color: t.colors['text-muted'], marginTop: t.space[4], marginBottom: t.space[2] },
  small: { ...t.type.caption, color: t.colors['text-subtle'], marginBottom: t.space[1] },
  row: { gap: t.space[2] },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[2] },
  chip: {
    paddingHorizontal: t.space[3],
    paddingVertical: t.space[2],
    borderRadius: t.radius.md,
    backgroundColor: t.colors['surface-sunken'],
    borderWidth: 1,
    borderColor: t.colors.border,
  },
  chipOn: { backgroundColor: t.colors.primary, borderColor: t.colors.primary },
  chipText: { ...t.type.subhead, color: t.colors.text },
  chipTextOn: { color: t.colors['on-primary'] },
  newCourse: { gap: t.space[2], marginTop: t.space[3] },
  times: { flexDirection: 'row', gap: t.space[3], marginTop: t.space[3] },
  input: {
    ...t.type.body,
    color: t.colors.text,
    backgroundColor: t.colors['surface-sunken'],
    borderWidth: 1,
    borderColor: t.colors.border,
    borderRadius: t.radius.md,
    paddingHorizontal: t.space[3],
    paddingVertical: t.space[3],
  },
  error: { ...t.type.footnote, color: t.colors.danger, marginTop: t.space[3] },
  save: {
    marginTop: t.space[5],
    backgroundColor: t.colors.primary,
    borderRadius: t.radius.full,
    paddingVertical: t.space[4],
    alignItems: 'center',
  },
  saveText: { ...t.type.callout, color: t.colors['on-primary'], fontWeight: '700' },
  delete: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: t.space[2], paddingVertical: t.space[4] },
  deleteText: { ...t.type.callout, color: t.colors.danger },
}));
