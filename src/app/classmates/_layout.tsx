import { useEffect, useState } from 'react';
import { Redirect, Stack } from 'expo-router';
import type { Href } from 'expo-router';
import { useClassmates } from '@/hooks/use-classmates';
import { loadFlags } from '@/services/feature-flags';

/** "Ask classmates" screens. While the feature is off, any link to them goes Home. */
export default function ClassmatesLayout() {
  const on = useClassmates();
  // A notification can open the app right here, before it knows what's on.
  const [asked, setAsked] = useState(false);
  useEffect(() => {
    let live = true;
    loadFlags().finally(() => live && setAsked(true));
    return () => {
      live = false;
    };
  }, []);
  if (!on) return asked ? <Redirect href={'/' as Href} /> : null;
  return <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right' }} />;
}
