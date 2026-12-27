import { useWindowDimensions } from 'react-native';
import { space } from '@/theme';

/**
 * The layout grid, from the live window size, so a turned tablet or a resized
 * browser window lays out again straight away.
 *
 *   small phone  < 360   4 columns, 16 margin
 *   phone        < 640   4 columns, 20 margin
 *   tablet       < 900   8 columns, content up to 680 wide
 *   wide (web)   ≥ 900  12 columns, side navigation; tabs use up to 1000, a layer stays 680
 */

/** A single layer never gets wider than this, so lines stay readable and buttons stay buttons. */
export const LAYER_WIDTH = 680;

export interface Grid {
  size: 'small' | 'phone' | 'tablet' | 'wide';
  columns: 4 | 8 | 12;
  margin: number;
  gutter: number;
  /** The widest the tabs' content gets. */
  content: number;
  wide: boolean;
}

export function gridFor(width: number): Grid {
  if (width < 360) return { size: 'small', columns: 4, margin: space[4], gutter: space[3], content: 680, wide: false };
  if (width < 640) return { size: 'phone', columns: 4, margin: space[5], gutter: space[4], content: 680, wide: false };
  if (width < 900) return { size: 'tablet', columns: 8, margin: space[8], gutter: space[6], content: 680, wide: false };
  return { size: 'wide', columns: 12, margin: space[8], gutter: space[8], content: 1000, wide: true };
}

export const useGrid = (): Grid => gridFor(useWindowDimensions().width);
