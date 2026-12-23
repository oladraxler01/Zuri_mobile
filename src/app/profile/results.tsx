import React from 'react';
import { BentoScreen } from '@/components/bento';
import { ReportCards } from '@/components/records/report-cards';
import { useSession } from '@/context/session-context';
import { getMyResults } from '@/services/records-api';

/** A secondary school student's report cards. */
export default function MyResultsScreen() {
  const { user } = useSession();
  return (
    <BentoScreen back backTo="/(tabs)/you" eyebrow="School" title="Report cards" edges={['top', 'bottom']}>
      <ReportCards cacheKey={user?.id ?? null} load={getMyResults} />
    </BentoScreen>
  );
}
