import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import type { Href } from 'expo-router';
import { StateView } from '@/components/states/state-view';
import { makeStyles } from '@/theme';

/** Shown for any link or route that doesn't exist. */
export default function NotFoundScreen() {
  const styles = useStyles();
  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.center}>
        <StateView
          icon="compass-outline"
          title="Page not found"
          message="This link doesn’t lead anywhere. It may be out of date."
          primary={{ label: 'Go to home', onPress: () => router.replace('/' as Href), icon: 'home-outline' }}
        />
      </View>
    </SafeAreaView>
  );
}

const useStyles = makeStyles((t) => ({
  container: { flex: 1, backgroundColor: t.colors.surface },
  center: { flex: 1, justifyContent: 'center' },
}));
