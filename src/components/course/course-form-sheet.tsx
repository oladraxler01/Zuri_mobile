import React, { useState } from 'react';
import { TextLink } from '@/components/layers';
import { useAcademic, type CourseItem } from '@/context/academic-context';
import { BottomSheet, TextField, useTheme } from '@/theme';

/** Add a course, or change the name and lecturer of one. Mount it only while it's open. */
export function CourseFormSheet({ course, onClose, onAdded }: { course?: CourseItem; onClose: () => void; onAdded?: (id: string) => void }) {
  const { colors } = useTheme();
  const { addCourse, editCourse } = useAcademic();
  const [code, setCode] = useState('');
  const [title, setTitle] = useState(course && course.title !== course.code ? course.title : '');
  const [units, setUnits] = useState('3');
  const [lecturer, setLecturer] = useState(course?.lecturer ?? '');
  const [more, setMore] = useState(!!course);
  const [tried, setTried] = useState(false);

  const save = () => {
    if (course) {
      editCourse(course.id, { title, lecturer });
      return onClose();
    }
    if (!code.trim() || !title.trim()) return setTried(true);
    const id = addCourse({
      code: code.trim().toUpperCase(),
      title: title.trim(),
      units: parseInt(units, 10) || 3,
      lecturer: lecturer.trim() || 'Department Lecturer',
      color: colors.text,
    });
    onClose();
    onAdded?.(id);
  };

  return (
    <BottomSheet visible onDismiss={onClose} title={course ? `Edit ${course.code}` : 'Add a course'} primary={{ label: course ? 'Save' : 'Add course', onPress: save }}>
      {!course && (
        <TextField
          label="Course code"
          value={code}
          onChangeText={setCode}
          placeholder="e.g. CSC 305"
          autoCapitalize="characters"
          error={tried && !code.trim() ? 'Type the course code' : undefined}
        />
      )}
      <TextField
        label="Course title"
        value={title}
        onChangeText={setTitle}
        placeholder="e.g. Software Engineering"
        error={tried && !title.trim() ? 'Type the course title' : undefined}
      />
      {more ? (
        <>
          <TextField label="Lecturer" value={lecturer} onChangeText={setLecturer} placeholder="e.g. Dr. Okafor" />
          {!course && <TextField label="Units" value={units} onChangeText={setUnits} keyboardType="numeric" />}
        </>
      ) : (
        <TextLink label="Add lecturer and units" onPress={() => setMore(true)} />
      )}
    </BottomSheet>
  );
}
