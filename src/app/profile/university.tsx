import React from 'react';
import { UniversityPicker } from '@/components/account/university-picker';
import { Layer, leaveLayer } from '@/components/layers';
import { useAcademic } from '@/context/academic-context';

/** Your university, chosen from You when the student wants it there. Never asked at sign-up. */
export default function UniversityScreen() {
  const { setAcademicInfo } = useAcademic();
  return (
    <Layer leave="back" leaveTo="/profile/academic" title="Where do you study?">
      <UniversityPicker
        onPick={(u) => {
          setAcademicInfo({ university: u.name });
          leaveLayer('/profile/academic');
        }}
      />
    </Layer>
  );
}
