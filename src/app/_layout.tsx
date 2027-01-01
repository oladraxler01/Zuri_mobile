import { KeyboardProvider } from 'react-native-keyboard-controller';
import { useEffect } from 'react';
import { View, StyleSheet } from 'react-native';
import { Stack, SplashScreen } from 'expo-router';
import * as SystemUI from 'expo-system-ui';
import type { ErrorBoundaryProps } from 'expo-router';
import { AcademicProvider, useAcademic } from '@/context/academic-context';
import { onePagePerTap } from '@/utils/one-page-per-tap';
import { sameParams } from '@/utils/same-params';
import { SessionProvider, useSession } from '@/context/session-context';
import { LecturesProvider } from '@/context/lectures-context';
import { NetworkProvider } from '@/context/network-context';
import { BubbleSendSync } from '@/components/bubbles/bubble-send-sync';
import { ShareQueueSync } from '@/components/sharing/share-queue-sync';
import { MaterialsProvider } from '@/context/materials-context';
import { PlannerProvider } from '@/context/planner-context';
import { FeedProvider } from '@/context/feed-context';
import { ProgressProvider } from '@/context/progress-context';
import { ConversationsProvider } from '@/context/conversations-context';
import { ResearchProvider } from '@/context/research-context';
import { LecturerProvider } from '@/context/lecturer-context';
import { InstitutionProvider } from '@/context/institution-context';
import { SchoolWordsProvider } from '@/components/school-words-provider';
import { StudentOnlyScreen, useStudentOnlyCheck } from '@/components/student-only';
import { useZuriFonts } from '@/hooks/use-zuri-fonts';
import { OfflineBanner } from '@/components/states/offline-banner';
import { AIPermission } from '@/components/ai-permission';
import { ReminderSync } from '@/components/reminder-sync';
import { RecordingSync } from '@/components/recording-sync';
import { RecordingRecovery } from '@/components/recording/recording-recovery';
import { OnlineClassSync } from '@/components/online-class-sync';
import { OnboardingStatusSync } from '@/components/onboarding-status-sync';
import { SyncBanner } from '@/components/states/sync-banner';
import { UpdateBanner } from '@/components/update-banner';
import { StoreUpdateSheet, UpdateRequiredScreen } from '@/components/store-update';
import { useStorePrompt } from '@/services/store-update';
import { askFirst } from '@/services/ask-first';
import { onSaveFailed } from '@/utils/storage';
import { AskFirstHost } from '@/components/ask-first-host';
import { StateView } from '@/components/states/state-view';
import { ThemeProvider, useTheme } from '@/theme';
import { initMonitoring, reportError, withMonitoring } from '@/services/monitoring';

// Keep the native launch screen up until fonts and saved data are ready,
// so the app never flashes a blank screen.
SplashScreen.preventAutoHideAsync().catch(() => {});

// Crash reporting starts before the first render (no-op without EXPO_PUBLIC_SENTRY_DSN).
initMonitoring();
onePagePerTap();

function RootLayout() {
  return (
    <KeyboardProvider>
    <ThemeProvider>
    <NetworkProvider>
      <ProgressProvider>
      <ConversationsProvider>
      <ResearchProvider>
      <SessionProvider>
      <SchoolWordsProvider>
        <AcademicProvider>
          <LecturesProvider>
            <MaterialsProvider>
              <PlannerProvider>
                <FeedProvider>
                  <LecturerProvider>
                    <InstitutionProvider>
                      <AppShell />
                    </InstitutionProvider>
                  </LecturerProvider>
                </FeedProvider>
              </PlannerProvider>
            </MaterialsProvider>
          </LecturesProvider>
        </AcademicProvider>
      </SchoolWordsProvider>
      </SessionProvider>
      </ResearchProvider>
      </ConversationsProvider>
      </ProgressProvider>
    </NetworkProvider>
    </ThemeProvider>
    </KeyboardProvider>
  );
}

export default withMonitoring(RootLayout);

function AppShell() {
  const [fontsLoaded, fontError] = useZuriFonts();
  const session = useSession();
  const academic = useAcademic();
  const { colors } = useTheme();
  // Students only: every screen of a lecturer, school or parent account shows one page instead.
  const studentOnly = useStudentOnlyCheck();
  // A version that's too old shows only the update page, modals included.
  const mustUpdate = useStorePrompt() === 'required';
  const ready = (fontsLoaded || !!fontError) && session.hydrated && academic.hydrated;

  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);

  // Nearly always a full phone. Said once: from then on everything only lives until Zuri closes.
  useEffect(() => {
    const off = onSaveFailed(() => {
      off();
      askFirst('Your phone is full', 'Zuri can’t save anything new. Delete a few videos or apps you don’t need, then open Zuri again.');
    });
    return off;
  }, []);

  // The window behind every screen shows during screen changes. Left unset, it's black
  // on phones in dark mode, so screens flashed black when opening (BUG-011).
  useEffect(() => {
    SystemUI.setBackgroundColorAsync(colors.surface).catch(() => {});
  }, [colors.surface]);

  if (!ready) return null;

  return (
    <View style={[styles.root, { backgroundColor: colors.surface }]}>
      <ShareQueueSync />
      <BubbleSendSync />
      <Stack
        screenLayout={({ children }) => (mustUpdate ? <UpdateRequiredScreen /> : studentOnly === 'open' ? <>{children}</> : <StudentOnlyScreen checking={studentOnly === 'checking'} />)}
        screenOptions={{ headerShown: false, animation: 'fade', contentStyle: { backgroundColor: colors.surface } }}
      >
        <Stack.Screen name="index" />
        <Stack.Screen name="onboarding" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="lecturer" />
        <Stack.Screen name="institution" />
        <Stack.Screen
          name="lecture-recording"
          options={{ presentation: 'modal', animation: 'slide_from_bottom', gestureEnabled: false }}
        />
        <Stack.Screen name="lecture/[id]/index" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="lecture/[id]/ideas" options={{ animation: 'slide_from_bottom' }} />
        <Stack.Screen name="lecture/[id]/quiz" options={{ animation: 'slide_from_bottom' }} />
        <Stack.Screen name="lecture/[id]/cards" options={{ animation: 'slide_from_bottom' }} />
        <Stack.Screen name="week" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="month" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="tutorial" options={{ presentation: 'fullScreenModal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="companion/index" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="companion/check-in" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="companion/school" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="companion/week" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="lectures" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="course/[id]/index" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="upcoming-lecture" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="permissions/notifications" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="materials" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="material/[id]/index" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="material/new" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="assessment/[id]" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="assessment/edit" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="ask" dangerouslySingular={sameParams} options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="assistant" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="voice" dangerouslySingular={sameParams} options={{ presentation: 'fullScreenModal', animation: 'slide_from_bottom', gestureEnabled: false }} />
        <Stack.Screen name="notifications" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="people/index" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="groups/index" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="groups/[id]/index" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="library" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="shared/[id]" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="i/[code]" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="c/[code]" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="s/[code]" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="class/index" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="class/people" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="class/review" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="search" options={{ animation: 'fade' }} />
        <Stack.Screen name="ask-history" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="study/index" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="study/session" options={{ presentation: 'modal', animation: 'slide_from_bottom', gestureEnabled: false }} />
        <Stack.Screen name="study/mastery" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="study/history" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="recommendation/[id]" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="teach" />
        <Stack.Screen name="admin" />
        <Stack.Screen name="parent" />
        <Stack.Screen name="accounts" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="billing/index" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="billing/plus" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="billing/done" options={{ animation: 'none' }} />
        <Stack.Screen name="sso-callback" options={{ animation: 'none' }} />
        <Stack.Screen name="status/[kind]" options={{ animation: 'fade', gestureEnabled: false }} />
      </Stack>
      <OfflineBanner />
      <SyncBanner />
      <ReminderSync />
      <OnlineClassSync />
      <RecordingSync />
      <RecordingRecovery />
      <OnboardingStatusSync />
      <UpdateBanner />
      <StoreUpdateSheet />
      <AIPermission />
      <AskFirstHost />
    </View>
  );
}

/** Shown if any screen crashes, instead of a red error or a white screen. */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {});
    console.error('Screen crashed:', error);
    reportError(error);
  }, [error]);

  const { colors } = useTheme();
  return (
    <View style={[styles.root, styles.center, { backgroundColor: colors.surface }]}>
      <StateView
        tone="error"
        icon="alert-outline"
        title="Something went wrong"
        message="Your work is safe."
        primary={{ label: 'Try again', onPress: () => retry(), icon: 'refresh' }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  center: {
    justifyContent: 'center',
  },
});
