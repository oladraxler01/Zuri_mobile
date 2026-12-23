import React from 'react';
import { ActivityIndicator, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { useInstitution } from '@/context/institution-context';
import { EmptyState, ErrorState } from '@/components/states/state-view';
import { useSchoolWords } from '@/context/school-words-context';
import { reword } from '@/utils/school-words';
import { useTheme } from '@/theme';

/**
 * Shows the school's data only once it has loaded from the server; otherwise
 * a spinner, an error with retry, or "no school linked".
 */
export function SchoolState({ children }: { children: React.ReactNode }) {
  const words = useSchoolWords();
  const { colors } = useTheme();
  const { status, error, reload } = useInstitution();
  if (status === 'loading')
    return (
      <View style={{ paddingVertical: 40 }}>
        <ActivityIndicator color={colors.text} />
      </View>
    );
  if (status === 'error') return <ErrorState message={reword(error, words)} onRetry={reload} />;
  if (status === 'no-school')
    return (
      <EmptyState
        icon="business-outline"
        title="You don’t have a role at a school"
        message="Your school’s administrator gives out roles by email. If your role was removed, switch to another account."
        primary={{ label: 'Switch account', onPress: () => router.push('/accounts' as Href) }}
      />
    );
  return <>{children}</>;
}
