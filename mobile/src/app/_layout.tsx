// Root of the app. Signed-out people only reach sign-in; signed-in people only reach (app)/.
import '@/global.css';

import { PortalHost } from '@rn-primitives/portal';
import { useFonts } from 'expo-font';
import { Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useColorScheme } from 'nativewind';
import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { KHMER_FONTS } from '@/lib/fonts';
import { I18nProvider } from '@/lib/i18n';
import { SessionProvider, useSession } from '@/lib/session';
import { RevealProvider } from '@/lib/reveal';
import { NAV_THEME } from '@/lib/theme';
import { ThemeModeProvider } from '@/lib/theme-mode';

SplashScreen.preventAutoHideAsync();

function RootStack() {
  const { me, isLoading } = useSession();
  // If a font fails to load, carry on: the phone's own font is better than a stuck splash.
  const [fontsLoaded, fontError] = useFonts(KHMER_FONTS);
  const ready = !isLoading && (fontsLoaded || !!fontError);

  // Keep the splash screen up until we know who is signed in and the Khmer font is ready,
  // so the first screen doesn't flash in a fallback font.
  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);

  // On a phone the splash screen covers this; the web preview has no splash and would be blank.
  // One grey for both themes: the web page is drawn before the theme is known.
  if (!ready) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <ActivityIndicator size="large" color="#888888" />
      </View>
    );
  }

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={!!me}>
        <Stack.Screen name="(app)" />
      </Stack.Protected>
      <Stack.Protected guard={!me}>
        <Stack.Screen name="sign-in" />
      </Stack.Protected>
    </Stack>
  );
}

function Themed() {
  const { colorScheme } = useColorScheme();
  const scheme = colorScheme === 'dark' ? 'dark' : 'light';

  return (
    <ThemeProvider value={NAV_THEME[scheme]}>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <I18nProvider>
        <SessionProvider>
          <RootStack />
        </SessionProvider>
        {/* Dialogs, dropdowns and popovers render here, above every screen. Inside
            I18nProvider because their text picks its font by language. */}
        <PortalHost />
      </I18nProvider>
    </ThemeProvider>
  );
}

export default function RootLayout() {
  return (
    // Dragging (Home's tiles) only works inside this view, so it wraps the whole app.
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemeModeProvider>
        {/* Around everything, so the theme reveal's circle covers the whole screen. */}
        <RevealProvider>
          <Themed />
        </RevealProvider>
      </ThemeModeProvider>
    </GestureHandlerRootView>
  );
}
