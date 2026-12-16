import { Redirect, Stack } from 'expo-router';
import type { Href } from 'expo-router';
import { FEATURES } from '@/constants/features';

/** "Ask classmates" screens. While the feature is off, any link to them goes Home. */
export default function ClassmatesLayout() {
  if (!FEATURES.classmates) return <Redirect href={'/' as Href} />;
  return <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right' }} />;
}
