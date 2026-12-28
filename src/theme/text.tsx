import React from 'react';
import { Text as RNText, type TextProps as RNTextProps, type TextStyle } from 'react-native';
import { useTheme } from './theme-provider';
import type { ColorName, TypeStyle } from './tokens';

/** Font scaling cap from the design system: support up to 1.3×. */
export const MAX_FONT_SCALE = 1.3;

export interface TextProps extends RNTextProps {
  /** A type style from the design system. Defaults to `body`. */
  variant?: TypeStyle;
  /** A colour token. Defaults to `text`. */
  color?: ColorName;
  /**
   * For one or two words in a narrow space (a tab, a label under an icon): never breaks onto a
   * second line. Takes the whole width it's given, shrinks a little if that's still too narrow,
   * and grows less than other text with the phone's text size.
   */
  oneLine?: boolean;
}

/** Text size cap and smallest size for `oneLine`. */
export const ONE_LINE_FONT_SCALE = 1.15;
const ONE_LINE_SHRINK = 0.75;

/**
 * Text with a design-system type style and colour.
 *
 *   <Text variant="eyebrow" color="accent-text">BEFORE CLASS</Text>
 *   <Text variant="stat">67%</Text>
 *
 * `stat` always uses tabular numerals. Eyebrow text is written in capitals in
 * the source, so no textTransform is applied.
 */
export function Text({ variant = 'body', color = 'text', style, maxFontSizeMultiplier, oneLine, ...rest }: TextProps) {
  const theme = useTheme();
  const base: TextStyle = {
    ...theme.type[variant],
    color: theme.colors[color],
    ...(variant === 'stat' ? { fontVariant: ['tabular-nums'] } : null),
    ...(oneLine ? { alignSelf: 'stretch', textAlign: 'center' } : null),
  };
  return (
    <RNText
      allowFontScaling
      maxFontSizeMultiplier={maxFontSizeMultiplier ?? (oneLine ? ONE_LINE_FONT_SCALE : MAX_FONT_SCALE)}
      {...(oneLine ? { numberOfLines: 1, adjustsFontSizeToFit: true, minimumFontScale: ONE_LINE_SHRINK } : null)}
      style={[base, style]}
      {...rest}
    />
  );
}
