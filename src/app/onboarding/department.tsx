import React, { useState } from 'react';
import { router, type Href } from 'expo-router';
import { Layer, leaveLayer, Row, Rows } from '@/components/layers';
import { Choices } from '@/components/ui/choices';
import { useAcademic } from '@/context/academic-context';
import { Button, TextField } from '@/theme';
import { SETUP_STEPS } from '@/hooks/use-finish-setup';
import { levelLabel, usesLevels } from '@/utils/study-year';

const LEVELS = ['100L', '200L', '300L', '400L', '500L', '600L'];
const COMMON = ['Computer Science', 'Software Engineering', 'Law', 'Economics', 'Accounting', 'Mass Communication', 'Medicine and Surgery', 'Electrical Engineering'];
const SHOWN = 4;

/** Department and level: what Zuri needs to find the right classes in a timetable. */
export default function DepartmentScreen() {
  const { state, setAcademicInfo } = useAcademic();
  const [department, setDepartment] = useState(state.department);
  const [level, setLevel] = useState(state.level || LEVELS[0]);
  const [error, setError] = useState('');
  const levels = usesLevels(state.university);
  const q = department.trim().toLowerCase();
  const list = COMMON.filter((d) => !q || (d.toLowerCase().includes(q) && d.toLowerCase() !== q)).slice(0, SHOWN);

  const next = () => {
    if (!department.trim()) return setError('Type your department to go on.');
    setAcademicInfo({ department: department.trim(), level });
    router.push('/onboarding/student-courses' as Href);
  };

  return (
    <Layer
      leave="back"
      onLeave={() => leaveLayer('/onboarding/profile-setup')}
      step={{ at: 3, of: SETUP_STEPS }}
      title="What do you study?"
      footer={<Button label="Continue" onPress={next} block />}
    >
      <Choices label={levels ? 'Level' : 'Year'} options={LEVELS.map((l) => ({ key: l, label: levels ? l.replace('L', '') : levelLabel(l, state.university) }))} value={level} onChange={setLevel} />
      <TextField
        label="Department"
        value={department}
        onChangeText={(v) => {
          setDepartment(v);
          setError('');
        }}
        placeholder="e.g. Computer Science"
        autoCapitalize="words"
        error={error || undefined}
      />
      <Rows>
        {list.map((d) => (
          <Row key={d} icon="book-outline" title={d} onPress={() => setDepartment(d)} />
        ))}
      </Rows>
    </Layer>
  );
}
