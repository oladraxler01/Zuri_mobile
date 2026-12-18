import React from 'react';
import { ActivityIndicator, View } from 'react-native';
import { UI } from '@/constants/zuri-ui';
import { useInstitution } from '@/context/institution-context';
import { EmptyState, ErrorState } from '@/components/states/state-view';

/**
 * Shows the school's data only once it has loaded from the server; otherwise
 * a spinner, an error with retry, or "no school linked".
 */
export function SchoolState({ children }: { children: React.ReactNode }) {
  const { status, error, reload } = useInstitution();
  if (status === 'loading')
    return (
      <View style={{ paddingVertical: 40 }}>
        <ActivityIndicator color={UI.ink} />
      </View>
    );
  if (status === 'error') return <ErrorState message={error} onRetry={reload} />;
  if (status === 'no-school')
    return (
      <EmptyState
        icon="business-outline"
        title="No school linked"
        message="This account isn't a school admin anywhere yet. Zuri links School Board accounts to a university when the school joins."
      />
    );
  return <>{children}</>;
}
