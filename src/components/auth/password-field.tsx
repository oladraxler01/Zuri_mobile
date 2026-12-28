import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { makeStyles, TextField, useTheme, type TextFieldProps } from '@/theme';

/** A password box the student can look at, so nothing has to be typed twice. */
export function PasswordField({ label = 'Password', ...props }: Omit<TextFieldProps, 'label' | 'secureTextEntry'> & { label?: string }) {
  const styles = useStyles();
  const { colors, size } = useTheme();
  const [shown, setShown] = useState(false);
  return (
    <View>
      <TextField label={label} autoCapitalize="none" autoCorrect={false} {...props} secureTextEntry={!shown} />
      <Pressable onPress={() => setShown(!shown)} style={styles.eye} accessibilityRole="button" accessibilityLabel={shown ? 'Hide password' : 'Show password'}>
        <Ionicons name={shown ? 'eye-off-outline' : 'eye-outline'} size={size['icon-md']} color={colors['text-muted']} />
      </Pressable>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  // Over the right end of the box, which sits under a one-line label.
  eye: {
    position: 'absolute',
    right: 0,
    top: t.type.subhead.lineHeight + t.space[2],
    width: t.size['touch-target'],
    height: t.size['control-height'],
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
