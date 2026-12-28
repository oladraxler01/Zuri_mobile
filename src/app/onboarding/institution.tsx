import React, { useState } from 'react';
import { router, type Href } from 'expo-router';
import { Layer, leaveLayer, Row, Rows } from '@/components/layers';
import { FEATURES } from '@/constants/features';
import { NIGERIAN_UNIVERSITIES } from '@/constants/nigerian-universities';
import { useAcademic } from '@/context/academic-context';
import { useSession } from '@/context/session-context';
import { Text, TextField } from '@/theme';
import { SETUP_STEPS } from '@/hooks/use-finish-setup';

/** Before searching, and at most this many after: a long list is what the box is for. */
const SHOWN = 6;
const FOUND = 20;
/** The shortest and longest name that can be typed in: "MIT", and what the server keeps. */
const MIN_NAME = 3;
const MAX_NAME = 120;

/** Where do you study? One tap chooses it and moves on. Any university in the world can be typed in. */
export default function UniversityScreen() {
  const { setAcademicInfo } = useAcademic();
  const { setRole } = useSession();
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const list = q ? NIGERIAN_UNIVERSITIES.filter((u) => `${u.name} ${u.location} ${u.state}`.toLowerCase().includes(q)).slice(0, FOUND) : NIGERIAN_UNIVERSITIES.slice(0, SHOWN);

  const typed = query.trim().replace(/\s+/g, ' ');
  const known = list.some((u) => u.name.toLowerCase() === typed.toLowerCase());

  const choose = (u: { id: string; name: string }) => {
    setAcademicInfo({ university: u.name });
    if (FEATURES.studentOnlyLaunch) {
      // What choosing "Student" does on the role screen, which is skipped.
      setRole('student');
      router.push({ pathname: '/onboarding/profile-setup', params: { university: u.name } } as unknown as Href);
      return;
    }
    router.push({ pathname: '/onboarding/role-select', params: { universityId: u.id, universityName: u.name } } as unknown as Href);
  };

  return (
    <Layer leave="back" onLeave={() => leaveLayer('/onboarding/welcome')} step={{ at: 1, of: SETUP_STEPS }} title="Where do you study?">
      <TextField label="Search your university" value={query} onChangeText={setQuery} placeholder="Type its name" autoCorrect={false} autoCapitalize="words" maxLength={MAX_NAME} />
      <Rows>
        {list.map((u) => (
          <Row key={u.id} icon="school-outline" title={u.name} hint={u.location} onPress={() => choose(u)} />
        ))}
        {typed.length >= MIN_NAME && !known && <Row icon="add" title={`Use “${typed}”`} hint="Not in the list? Type its full name" onPress={() => choose({ id: 'other', name: typed })} />}
      </Rows>
      {!q && <Text color="text-muted">Zuri works at any university, in any country. If yours isn’t here, type its name.</Text>}
    </Layer>
  );
}
