import React, { useState } from 'react';
import { Linking } from 'react-native';
import { router, type Href } from 'expo-router';
import { Layer, leaveLayer, Row, Rows, TextLink } from '@/components/layers';
import { FEATURES } from '@/constants/features';
import { NIGERIAN_UNIVERSITIES, type University } from '@/constants/nigerian-universities';
import { useAcademic } from '@/context/academic-context';
import { useSession } from '@/context/session-context';
import { Text, TextField } from '@/theme';
import { SETUP_STEPS } from '@/hooks/use-finish-setup';

/** Before searching, and at most this many after: a long list is what the box is for. */
const SHOWN = 6;
const FOUND = 20;
const REQUEST = 'mailto:support@zurilearn.com?subject=Please%20add%20my%20university';

/** Where do you study? One tap chooses it and moves on. */
export default function UniversityScreen() {
  const { setAcademicInfo } = useAcademic();
  const { setRole } = useSession();
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const list = q ? NIGERIAN_UNIVERSITIES.filter((u) => `${u.name} ${u.location} ${u.state}`.toLowerCase().includes(q)).slice(0, FOUND) : NIGERIAN_UNIVERSITIES.slice(0, SHOWN);

  const choose = (u: University) => {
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
      <TextField label="Search your university" value={query} onChangeText={setQuery} placeholder="Name, city or state" autoCorrect={false} />
      <Rows>
        {list.map((u) => (
          <Row key={u.id} icon="school-outline" title={u.name} hint={u.location} onPress={() => choose(u)} />
        ))}
      </Rows>
      {q.length > 0 && !list.length && <Text color="text-muted">{`Nothing matches “${query.trim()}”. Try the city or a shorter name.`}</Text>}
      <TextLink label="Mine isn’t here" onPress={() => Linking.openURL(REQUEST).catch(() => {})} />
    </Layer>
  );
}
