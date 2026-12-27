import { Redirect, Stack } from 'expo-router';
import type { Href } from 'expo-router';
import { FEATURES } from '@/constants/features';

/** The parent app. `link` is also open to people who aren't a parent here yet; the server decides the rest. Closed while only students can use Zuri. */
export default function ParentLayout() {
  if (FEATURES.studentOnlyLaunch) return <Redirect href={'/' as Href} />;
  return <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right' }} />;
}
