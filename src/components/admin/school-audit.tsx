import React, { useCallback, useEffect, useState } from 'react';
import { View, ActivityIndicator } from 'react-native';
import { useInstitution } from '@/context/institution-context';
import { Panel, ListRow, Divider } from '@/components/dashboard';
import { EmptyState, ErrorState } from '@/components/states/state-view';
import { auditLabel, getSchoolAudit, type AuditEntryDTO } from '@/services/school-api';
import { formatLectureDate } from '@/utils/time';
import { useSchoolWords } from '@/context/school-words-context';
import { reword } from '@/utils/school-words';
import { useTheme } from '@/theme';

/** What the school's admins did, newest first (GET /academic/school/audit). */
export function SchoolAudit() {
  const words = useSchoolWords();
  const { colors } = useTheme();
  const { institutionId } = useInstitution();
  const [entries, setEntries] = useState<AuditEntryDTO[] | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    if (!institutionId) return;
    setError('');
    getSchoolAudit(institutionId)
      .then(setEntries)
      .catch((e) => setError(e?.message || 'Could not load the audit log.'));
  }, [institutionId]);
  useEffect(load, [load]);

  if (error) return <ErrorState message={reword(error, words)} onRetry={load} />;
  if (!entries) return <ActivityIndicator color={colors.text} style={{ marginVertical: 30 }} />;
  if (!entries.length) return <EmptyState icon="list-outline" title="Nothing logged yet" message={`Approvals, staff ID checks, notices and ${words.course} hand-overs are recorded here.`} />;

  return (
    <Panel>
      {entries.map((e, i) => {
        const title = typeof e.details?.title === 'string' ? `: ${e.details.title}` : typeof e.details?.code === 'string' ? `: ${e.details.code}` : '';
        return (
          <View key={e.id}>
            {i > 0 && <Divider />}
            <ListRow
              icon="time-outline"
              title={`${auditLabel(e.action, words)}${title}`}
              subtitle={[e.actor_name || 'An admin', e.at ? formatLectureDate(e.at) : null].filter(Boolean).join(' · ')}
            />
          </View>
        );
      })}
    </Panel>
  );
}
