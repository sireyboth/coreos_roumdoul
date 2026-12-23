// Light or dark: follow the phone ("auto"), or always light, or always dark.
// The choice is kept on the phone, like the language. NativeWind does the switching: once
// it is told the scheme, every `dark:` class and the .dark:root colours in global.css follow.
import { useColorScheme } from 'nativewind';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useColorScheme as useSystemColorScheme } from 'react-native';

import { getItem, setItem } from '@/lib/storage';

export type ThemeMode = 'auto' | 'light' | 'dark';

const THEME_KEY = 'business_os_theme';

type ThemeModeValue = { mode: ThemeMode; setMode: (mode: ThemeMode) => void };

const ThemeModeContext = createContext<ThemeModeValue | null>(null);

export function ThemeModeProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<ThemeMode>('auto');
  const system = useSystemColorScheme();
  const { setColorScheme } = useColorScheme();

  useEffect(() => {
    getItem(THEME_KEY).then((saved) => {
      if (saved === 'auto' || saved === 'light' || saved === 'dark') setModeState(saved);
    });
  }, []);

  // NativeWind doesn't follow the phone on its own, so "auto" passes the phone's setting on,
  // and again whenever the phone switches (many phones go dark at sunset).
  useEffect(() => {
    setColorScheme(mode === 'auto' ? (system === 'dark' ? 'dark' : 'light') : mode);
  }, [mode, system, setColorScheme]);

  const setMode = useCallback((next: ThemeMode) => {
    // Apply light/dark right now, not one render later in the effect above: the theme
    // reveal (lib/reveal.tsx) takes its picture of the new look straight after this.
    if (next !== 'auto') setColorScheme(next);
    setModeState(next);
    void setItem(THEME_KEY, next);
  }, [setColorScheme]);

  const value = useMemo(() => ({ mode, setMode }), [mode, setMode]);
  return <ThemeModeContext.Provider value={value}>{children}</ThemeModeContext.Provider>;
}

export function useThemeMode(): ThemeModeValue {
  const value = useContext(ThemeModeContext);
  if (!value) throw new Error('useThemeMode must be used inside <ThemeModeProvider>');
  return value;
}
