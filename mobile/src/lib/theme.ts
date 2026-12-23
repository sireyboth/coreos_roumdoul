// The same colors as src/global.css, as plain values — for places that can't use Tailwind
// classes (navigation bars, status bar, icons' `color` prop). Change a color in BOTH files.
import { DarkTheme, DefaultTheme, type Theme } from 'expo-router';
import { useColorScheme } from 'nativewind';

export const THEME = {
  light: {
    background: 'hsl(240 11% 96%)',
    foreground: 'hsl(240 10% 9%)',
    card: 'hsl(0 0% 100%)',
    cardForeground: 'hsl(240 10% 9%)',
    popover: 'hsl(0 0% 100%)',
    popoverForeground: 'hsl(240 10% 9%)',
    primary: 'hsl(243 75% 59%)',
    primaryForeground: 'hsl(0 0% 100%)',
    secondary: 'hsl(240 6% 93%)',
    secondaryForeground: 'hsl(240 10% 9%)',
    muted: 'hsl(240 6% 93%)',
    mutedForeground: 'hsl(240 4% 46%)',
    accent: 'hsl(243 100% 97%)',
    accentForeground: 'hsl(243 75% 50%)',
    destructive: 'hsl(0 72% 51%)',
    border: 'hsl(240 6% 90%)',
    input: 'hsl(240 6% 88%)',
    ring: 'hsl(243 75% 59%)',
    radius: '0.75rem',
  },
  dark: {
    background: 'hsl(240 6% 5%)',
    foreground: 'hsl(0 0% 96%)',
    card: 'hsl(240 5% 10%)',
    cardForeground: 'hsl(0 0% 96%)',
    popover: 'hsl(240 5% 10%)',
    popoverForeground: 'hsl(0 0% 96%)',
    primary: 'hsl(243 90% 72%)',
    primaryForeground: 'hsl(240 10% 9%)',
    secondary: 'hsl(240 4% 16%)',
    secondaryForeground: 'hsl(0 0% 96%)',
    muted: 'hsl(240 4% 16%)',
    mutedForeground: 'hsl(240 5% 64%)',
    accent: 'hsl(243 30% 18%)',
    accentForeground: 'hsl(243 90% 80%)',
    destructive: 'hsl(0 84% 66%)',
    border: 'hsl(240 4% 17%)',
    input: 'hsl(240 4% 20%)',
    ring: 'hsl(243 90% 72%)',
    radius: '0.75rem',
  },
};

/**
 * The current theme's colours as plain values, for props that can't take a class:
 * ActivityIndicator, RefreshControl, selectionColor, and Reanimated styles.
 */
export function useColors() {
  const { colorScheme } = useColorScheme();
  return THEME[colorScheme === 'dark' ? 'dark' : 'light'];
}

export const NAV_THEME: Record<'light' | 'dark', Theme> = {
  light: {
    ...DefaultTheme,
    colors: {
      background: THEME.light.background,
      border: THEME.light.border,
      card: THEME.light.card,
      notification: THEME.light.destructive,
      primary: THEME.light.primary,
      text: THEME.light.foreground,
    },
  },
  dark: {
    ...DarkTheme,
    colors: {
      background: THEME.dark.background,
      border: THEME.dark.border,
      card: THEME.dark.card,
      notification: THEME.dark.destructive,
      primary: THEME.dark.primary,
      text: THEME.dark.foreground,
    },
  },
};
