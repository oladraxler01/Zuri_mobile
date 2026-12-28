import { router, type Href } from 'expo-router';
import { Layer, Statement } from '@/components/layers';
import { Button } from '@/theme';

/** Shown for any link or route that doesn't exist. */
export default function NotFoundScreen() {
  return (
    <Layer focus footer={<Button label="Go to Home" onPress={() => router.replace('/' as Href)} block />}>
      <Statement>Nothing here</Statement>
    </Layer>
  );
}
