// Root of the app. Signed-out people only reach sign-in; signed-in people only reach (app)/.
import '@/global.css';

import { PortalHost } from '@rn-primitives/portal';
import { useFonts } from 'expo-font';
import { Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useColorScheme } from 'nativewind';
import { View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { CantConnect } from '@/components/app/cant-connect';
import { Intro } from '@/components/brand/intro';
import { KHMER_FONTS } from '@/lib/fonts';
import { I18nProvider } from '@/lib/i18n';
import { SessionProvider, useSession } from '@/lib/session';
import { RevealProvider } from '@/lib/reveal';
import { NAV_THEME } from '@/lib/theme';
import { ThemeModeProvider } from '@/lib/theme-mode';

// <Intro> hides it, once it has drawn the same picture underneath.
void SplashScreen.preventAutoHideAsync();

function RootStack() {
  const { me, isLoading, unreachable } = useSession();
  // If a font fails to load, carry on: the phone's own font is better than a stuck splash.
  const [fontsLoaded, fontError] = useFonts(KHMER_FONTS);
  const ready = !isLoading && (fontsLoaded || !!fontError);

  return (
    <>
      {ready ? <Screens me={!!me} unreachable={unreachable} /> : <View className="flex-1 bg-background" />}
      {/* Covers the app until we know who is signed in and the Khmer font is ready, so the
          first screen doesn't flash in a fallback font. It also hides the phone's splash. */}
      <Intro ready={ready} />
    </>
  );
}

function Screens({ me, unreachable }: { me: boolean; unreachable: boolean }) {
  // Still signed in, only offline: never send them to sign-in for that.
  if (unreachable && !me) return <CantConnect />;

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={me}>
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
