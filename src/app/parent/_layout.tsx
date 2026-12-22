import { Stack } from 'expo-router';

/** The parent app. `link` is also open to people who aren't a parent here yet; the server decides the rest. */
export default function ParentLayout() {
  return <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right' }} />;
}
