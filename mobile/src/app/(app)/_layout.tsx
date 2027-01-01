// Screens for a signed-in person: the tabs, plus the screens that open on top of them.
import { Stack, type Href } from 'expo-router';
import { getFocusedRouteNameFromRoute, type RouteProp, type ParamListBase } from 'expo-router/react-navigation';
import { Platform } from 'react-native';

import { AppBar } from '@/components/app/app-bar';
import { NoEmployee } from '@/components/app/no-employee';
import { PageEnter } from '@/components/app/page-enter';
import { PushAlerts } from '@/lib/push';
import { useSession } from '@/lib/session';

// Where Back goes when there is no screen behind (opened from a link, or reloaded). Home if not listed.
const BACK_TO: Record<string, Href> = {
  assistant: '/profile',
  password: '/profile',
  'edit-profile': '/profile',
  'leave-new': '/leave',
  'request/[id]': '/leave',
};

/** Home is where every Back ends, so it is the only screen without one. */
function isHome(route: RouteProp<ParamListBase>) {
  return route.name === '(tabs)' && (getFocusedRouteNameFromRoute(route) ?? 'index') === 'index';
}

export default function AppLayout() {
  const { me } = useSession();

  // Every screen here is about "my" attendance, schedule and leave. An account with no
  // employee record (an owner or admin) has none, so explain that once instead.
  if (me && !me.employee) return <NoEmployee />;

  // Every screen gets the app's one top bar (Back or brand, language, light/dark) above its
  // content. Screens are plain cards, never modals: iOS can't swipe a full-screen modal back.
  // (Android has its own back swipe / button, which works on every screen.)
  return (
    <>
      <Stack
        screenOptions={{ header: ({ route }) => <AppBar back={!isHome(route)} backTo={BACK_TO[route.name]} />, animation: 'slide_from_right' }}
        // Phones animate the screens themselves; the web preview needs its own.
        screenLayout={
          Platform.OS === 'web'
            ? ({ route, children }) => <PageEnter from={route.name === '(tabs)' ? 'none' : route.name === 'scan' ? 'bottom' : 'right'}>{children}</PageEnter>
            : undefined
        }>
        <Stack.Screen name="(tabs)" />
        {/* The scanner covers the whole screen and slides up, like opening the camera: no bar, its own close button. */}
        <Stack.Screen name="scan" options={{ headerShown: false, animation: 'slide_from_bottom' }} />
        {/* Back swipe from the left edge only: a swipe further in could lose a half-filled form,
            or fight with sliding along the month's bars in My attendance. */}
        <Stack.Screen name="leave-new" options={{ fullScreenGestureEnabled: false }} />
        <Stack.Screen name="late-early" options={{ fullScreenGestureEnabled: false }} />
        <Stack.Screen name="fix-scan" options={{ fullScreenGestureEnabled: false }} />
        <Stack.Screen name="attendance" options={{ fullScreenGestureEnabled: false }} />
      </Stack>
      {/* After the Stack: a tapped alert needs it to open a screen. */}
      <PushAlerts employeeId={me?.employee?.id} />
    </>
  );
}
