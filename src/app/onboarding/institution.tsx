import React from 'react';
import { router, type Href } from 'expo-router';
import { UniversityPicker } from '@/components/account/university-picker';
import { Layer, leaveLayer } from '@/components/layers';
import { useAcademic } from '@/context/academic-context';

/**
 * Where do you study? Not part of signing up while Zuri is for students only. Once lecturers
 * and schools can sign up too, it comes before the role, because the school confirms them.
 */
export default function SignUpUniversityScreen() {
  const { setAcademicInfo } = useAcademic();
  return (
    <Layer leave="back" onLeave={() => leaveLayer('/onboarding/welcome')} title="Where do you study?">
      <UniversityPicker
        onPick={(u) => {
          setAcademicInfo({ university: u.name });
          router.push({ pathname: '/onboarding/role-select', params: { universityId: u.id, universityName: u.name } } as unknown as Href);
        }}
      />
    </Layer>
  );
}
