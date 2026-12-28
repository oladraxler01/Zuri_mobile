import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Appearance, StatusBar, useColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  brand,
  darkColors,
  darkShadows,
  lightColors,
  lightShadows,
  radius,
  size,
  space,
  type,
  type ColorName,
  type ShadowName,
} from './tokens';

/** Every screen takes its colours from the theme. False puts everyone back on light. */
export const DARK_MODE_ENABLED = true;

export type AppearancePreference = 'system' | 'light' | 'dark';
export type ColorScheme = 'light' | 'dark';
export type ThemeColors = Record<ColorName, string>;

const STORAGE_KEY = 'zuri.appearance';

export interface Theme {
  scheme: ColorScheme;
  /** Same as scheme === 'dark'. */
  dark: boolean;
  colors: ThemeColors;
  shadows: Record<ShadowName, string | undefined>;
  space: typeof space;
  radius: typeof radius;
  size: typeof size;
  type: typeof type;
}

export function buildTheme(scheme: ColorScheme): Theme {
  const dark = scheme === 'dark';
  return {
    scheme,
    dark,
    colors: dark ? darkColors : lightColors,
    shadows: dark ? darkShadows : lightShadows,
    space,
    radius,
    size,
    type,
  };
}

const LIGHT = buildTheme('light');
const DARK = buildTheme('dark');

/** The dark full-screen layer: Forest ground, gold main button. The same in light and dark mode. */
const FOREST: Theme = {
  ...DARK,
  colors: {
    ...darkColors,
    surface: brand.forest,
    'surface-raised': brand.pine,
    'surface-sunken': brand.pine,
    text: brand.paper,
    'text-muted': darkColors['text-muted'],
    border: darkColors['border-strong'],
    primary: brand.gold,
    'on-primary': brand.forest,
    'primary-pressed': brand['gold-deep'],
    tint: brand.pine,
    'on-tint': brand.paper,
  },
};

function resolveScheme(preference: AppearancePreference, system: string | null | undefined): ColorScheme {
  if (!DARK_MODE_ENABLED) return 'light';
  if (preference === 'system') return system === 'dark' ? 'dark' : 'light';
  return preference;
}

interface ThemeContextValue {
  theme: Theme;
  /** What the student chose in Settings → Appearance. */
  preference: AppearancePreference;
  setPreference: (p: AppearancePreference) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const system = useColorScheme();
  const [preference, setPreferenceState] = useState<AppearancePreference>('system');

  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem(STORAGE_KEY)
      .then((v) => {
        if (!cancelled && (v === 'system' || v === 'light' || v === 'dark')) setPreferenceState(v);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const setPreference = useCallback((p: AppearancePreference) => {
    setPreferenceState(p);
    AsyncStorage.setItem(STORAGE_KEY, p).catch(() => {});
  }, []);

  const scheme = resolveScheme(preference, system);
  // The keyboard, date pickers and share sheet are the phone's own: tell it what was chosen.
  useEffect(() => {
    if (!DARK_MODE_ENABLED) return;
    try {
      Appearance.setColorScheme(preference === 'system' ? 'unspecified' : preference);
    } catch {
      // Not on web: the app's own colours are enough there.
    }
  }, [preference]);
  const value = useMemo(
    () => ({ theme: scheme === 'dark' ? DARK : LIGHT, preference, setPreference }),
    [scheme, preference, setPreference],
  );

  return (
    <ThemeContext.Provider value={value}>
      <StatusBar barStyle={scheme === 'dark' ? 'light-content' : 'dark-content'} />
      {children}
    </ThemeContext.Provider>
  );
}

/** Everything inside takes the Forest theme (components/layers uses it for one-idea screens). */
export function ForestLayer({ children }: { children: React.ReactNode }) {
  const outer = useContext(ThemeContext);
  const value = useMemo(
    () => ({ theme: FOREST, preference: outer?.preference ?? ('system' as const), setPreference: outer?.setPreference ?? (() => {}) }),
    [outer?.preference, outer?.setPreference],
  );
  const under = outer?.theme.scheme === 'dark';
  return (
    <ThemeContext.Provider value={value}>
      {!under && <StatusBar barStyle="light-content" />}
      {children}
    </ThemeContext.Provider>
  );
}

/**
 * The design system's tokens for the current theme:
 * `{ colors, shadows, space, radius, size, type, scheme, dark }`.
 * Outside a ThemeProvider (tests, isolated previews) it follows the system
 * setting, which is light while DARK_MODE_ENABLED is false.
 */
export function useTheme(): Theme {
  const ctx = useContext(ThemeContext);
  const system = useColorScheme();
  if (ctx) return ctx.theme;
  return resolveScheme('system', system) === 'dark' ? DARK : LIGHT;
}

/** The Settings → Appearance preference and its setter. */
export function useAppearance() {
  const ctx = useContext(ThemeContext);
  return {
    preference: ctx?.preference ?? ('system' as AppearancePreference),
    setPreference: ctx?.setPreference ?? (() => {}),
    darkModeAvailable: DARK_MODE_ENABLED,
  };
}
