import React, { useState } from 'react';
import { View, Text, Pressable, Alert, StyleSheet } from 'react-native';
import { ZuriFonts } from '@/constants/zuri-theme';
import { UI } from '@/constants/zuri-ui';
import { useInstitution } from '@/context/institution-context';
import { ScreenShell, Panel, Grid, StatTile, Divider, StatusBadge } from '@/components/dashboard';
import { EmptyState } from '@/components/states/state-view';
import { SchoolState } from '@/components/admin/school-state';
import { lecturerLabel } from '@/services/school-api';
import { useSchoolWords } from '@/context/school-words-context';
import { capital, reword } from '@/utils/school-words';

const BADGE = {
  verified: { status: 'good', label: 'Verified' },
  pending: { status: 'warning', label: 'Staff ID to check' },
  unverified: { status: 'critical', label: 'No staff ID' },
} as const;

/** The school's active lecturers on Zuri, what they teach, and staff ID checks. */
export default function LecturerOverviewScreen() {
  const words = useSchoolWords();
  const { lecturers, courses, setVerified, requests, decideRequest } = useInstitution();
  const [busy, setBusy] = useState<string | null>(null);
  const verified = lecturers.filter((l) => l.verification === 'verified').length;
  const pending = lecturers.filter((l) => l.verification === 'pending').length;

  const verify = async (userId: string, on: boolean) => {
    setBusy(userId);
    try {
      await setVerified(userId, on);
    } catch (e: any) {
      Alert.alert('Could not update', reword(e?.message || 'Please try again.', words));
    } finally {
      setBusy(null);
    }
  };

  const decide = async (userId: string, approve: boolean) => {
    setBusy(userId);
    try {
      await decideRequest(userId, approve);
    } catch (e: any) {
      Alert.alert('Could not update', reword(e?.message || 'Please try again.', words));
    } finally {
      setBusy(null);
    }
  };

  return (
    <ScreenShell back eyebrow="TEACHING STAFF" title={`${capital(words.teacher)} overview`} edges={['top', 'bottom']}>
      <SchoolState>
        <Grid min={150}>
          <StatTile label={capital(words.teachers)} value={`${lecturers.length}`} icon="person-outline" />
          <StatTile label="Verified" value={`${verified}`} icon="checkmark-circle-outline" />
          <StatTile label="Waiting for a check" value={`${pending}`} icon="id-card-outline" />
        </Grid>

        {requests.length > 0 && (
          <Panel title="Requests to teach here" subtitle="Approve only people you know are staff">
            {requests.map((r, i) => (
              <View key={r.user_id}>
                {i > 0 && <Divider />}
                <View style={styles.row}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.name}>{[r.title, r.name].filter(Boolean).join(' ') || r.email || 'Someone (no name yet)'}</Text>
                    <Text style={styles.sub}>
                      {[r.department, r.staff_id ? `Staff ID ${r.staff_id}` : 'No staff ID', r.email].filter(Boolean).join(' · ')}
                    </Text>
                  </View>
                </View>
                <View style={styles.actions}>
                  <Pressable style={[styles.btnDark, busy === r.user_id && { opacity: 0.5 }]} disabled={busy === r.user_id} onPress={() => decide(r.user_id, true)}>
                    <Text style={styles.btnDarkText}>Approve</Text>
                  </Pressable>
                  <Pressable style={[styles.btn, busy === r.user_id && { opacity: 0.5 }]} disabled={busy === r.user_id} onPress={() => decide(r.user_id, false)}>
                    <Text style={styles.btnText}>Decline</Text>
                  </Pressable>
                </View>
              </View>
            ))}
          </Panel>
        )}

        {lecturers.length ? (
          <Panel title={capital(words.teachers)} subtitle={`Active ${words.teachers} at your school on Zuri`}>
            {lecturers.map((l, i) => {
              const teaching = courses.filter((c) => c.lecturer_user_id === l.user_id);
              const b = BADGE[l.verification] ?? BADGE.unverified;
              return (
                <View key={l.user_id}>
                  {i > 0 && <Divider />}
                  <View style={styles.row}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.name}>{lecturerLabel(l, words)}</Text>
                      <Text style={styles.sub}>
                        {[l.department, teaching.length ? teaching.map((c) => c.code).join(', ') : `No ${words.courses} yet`].filter(Boolean).join(' · ')}
                      </Text>
                    </View>
                    <StatusBadge status={b.status} label={b.label} />
                  </View>
                  {l.verification !== 'unverified' && (
                    <Pressable
                      style={[styles.btn, busy === l.user_id && { opacity: 0.5 }]}
                      disabled={busy === l.user_id}
                      onPress={() => verify(l.user_id, l.verification !== 'verified')}
                    >
                      <Text style={styles.btnText}>{l.verification === 'verified' ? 'Undo verification' : 'Confirm staff ID'}</Text>
                    </Pressable>
                  )}
                </View>
              );
            })}
          </Panel>
        ) : (
          <EmptyState compact icon="person-outline" title={`No ${words.teachers} yet`} message={`${capital(words.teachers)} appear here once they join your school on Zuri and you approve them.`} />
        )}
      </SchoolState>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  name: { fontFamily: ZuriFonts.labelSmBold, fontSize: 15, color: UI.ink },
  sub: { fontFamily: ZuriFonts.bodyRegular, fontSize: 12, color: UI.muted, marginTop: 2 },
  btn: { alignSelf: 'flex-start', borderWidth: 1, borderColor: UI.border, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 7, marginBottom: 10 },
  btnText: { fontFamily: ZuriFonts.labelSmBold, fontSize: 13, color: UI.ink },
  actions: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  btnDark: { backgroundColor: UI.ink, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 7 },
  btnDarkText: { fontFamily: ZuriFonts.labelSmBold, fontSize: 13, color: '#fff' },
});
