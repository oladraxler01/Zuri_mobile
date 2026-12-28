import React, { useState } from 'react';
import { router, type Href } from 'expo-router';
import { Layer, leaveLayer } from '@/components/layers';
import { useAcademic } from '@/context/academic-context';
import { Button, TextField } from '@/theme';
import { SETUP_STEPS } from '@/hooks/use-finish-setup';

/** The student's name. The matric number and faculty are in You, Your school, when they want them. */
export default function NameScreen() {
  const { state, setAcademicInfo } = useAcademic();
  const [name, setName] = useState(state.studentName);
  const [error, setError] = useState('');

  const next = () => {
    if (!name.trim()) return setError('Type your name to go on.');
    setAcademicInfo({ studentName: name.trim() });
    router.push('/onboarding/department' as Href);
  };

  return (
    <Layer
      leave="back"
      onLeave={() => leaveLayer('/onboarding/institution')}
      step={{ at: 2, of: SETUP_STEPS }}
      title="What should we call you?"
      footer={<Button label="Continue" onPress={next} block />}
    >
      <TextField
        label="Full name"
        value={name}
        onChangeText={(v) => {
          setName(v);
          setError('');
        }}
        autoComplete="name"
        textContentType="name"
        autoCapitalize="words"
        error={error || undefined}
        returnKeyType="next"
        onSubmitEditing={next}
      />
    </Layer>
  );
}
