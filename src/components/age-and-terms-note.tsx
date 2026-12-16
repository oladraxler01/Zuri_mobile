import { Linking, Text } from 'react-native';
import { PRIVACY_URL, TERMS_URL } from '@/constants/legal';
import { makeStyles } from '@/theme';

/**
 * Shown wherever an account can be created, including by Continue with Google or Apple.
 * Zuri is for people aged 18 and over. Nothing about age is asked for or stored.
 */
export function AgeAndTermsNote() {
  const styles = useStyles();
  return (
    <Text style={styles.text}>
      By creating an account you confirm you’re 18 or over and agree to the{' '}
      <Text style={styles.link} onPress={() => Linking.openURL(TERMS_URL).catch(() => {})} accessibilityRole="link">
        Terms
      </Text>
      {' and '}
      <Text style={styles.link} onPress={() => Linking.openURL(PRIVACY_URL).catch(() => {})} accessibilityRole="link">
        Privacy Policy
      </Text>
      .
    </Text>
  );
}

const useStyles = makeStyles((t) => ({
  text: { ...t.type.footnote, color: t.colors['text-muted'], textAlign: 'center' },
  link: { textDecorationLine: 'underline', color: t.colors.text, fontFamily: t.type.subhead.fontFamily },
}));
