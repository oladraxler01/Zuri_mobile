import React, { useState } from 'react';
import { Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router, type Href } from 'expo-router';
import { CourseFormSheet } from '@/components/course/course-form-sheet';
import { Layer, leaveLayer, Row, Rows, TextLink } from '@/components/layers';
import { useAcademic } from '@/context/academic-context';
import { Button, makeStyles, useTheme } from '@/theme';
import { SETUP_STEPS, useFinishSetup } from '@/hooks/use-finish-setup';

/** Courses: from a timetable, or typed. Neither is needed to go on: Home asks again. */
export default function AddCoursesScreen() {
  const styles = useStyles();
  const { colors, size } = useTheme();
  const { state, removeCourse } = useAcademic();
  const finishSetup = useFinishSetup();
  const [adding, setAdding] = useState(false);
  const some = state.courses.length > 0;
  const upload = () => router.push({ pathname: '/onboarding/student-timetable', params: { setup: '1' } } as unknown as Href);
  const next = () => (state.timetable.length ? router.push({ pathname: '/onboarding/timetable-review', params: { setup: '1' } } as unknown as Href) : finishSetup());

  return (
    <>
      <Layer
        leave="back"
        onLeave={() => leaveLayer('/onboarding/department')}
        step={{ at: 4, of: SETUP_STEPS }}
        title={some ? 'Added so far' : 'Add your courses'}
        footer={
          some ? (
            <>
              <Button label="Continue" onPress={next} block />
              <Button variant="secondary" label="Add another" onPress={() => setAdding(true)} block />
            </>
          ) : (
            <TextLink center label="Do this later" onPress={finishSetup} />
          )
        }
      >
        <Rows>
          {state.courses.map((c) => (
            <Row
              key={c.id}
              icon="school-outline"
              title={c.title || c.code}
              hint={c.code}
              trailing={
                <Pressable onPress={() => removeCourse(c.id)} style={styles.remove} accessibilityRole="button" accessibilityLabel={`Remove ${c.code}`}>
                  <Ionicons name="close" size={size['icon-md']} color={colors['text-muted']} />
                </Pressable>
              }
            />
          ))}
          {(!some || !state.timetable.length) && <Row icon="document-text-outline" title="Use a photo or PDF of your timetable" hint="Quickest: finds courses and times" onPress={upload} />}
          {!some && <Row icon="add" title="Type them in" hint="One at a time" onPress={() => setAdding(true)} />}
        </Rows>
      </Layer>
      {adding && <CourseFormSheet onClose={() => setAdding(false)} />}
    </>
  );
}

const useStyles = makeStyles((t) => ({
  remove: { width: t.size['touch-target'], height: t.size['touch-target'], alignItems: 'center', justifyContent: 'center' },
}));
