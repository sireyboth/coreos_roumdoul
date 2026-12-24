// The four main screens behind the bottom bar. Scan sits in the middle of the bar but opens
// as a full-screen modal on top (see components/app/tab-bar.tsx and ../_layout.tsx).
import { Tabs } from 'expo-router/js-tabs';
import { useReducedMotion } from 'react-native-reanimated';

import { TabBar } from '@/components/app/tab-bar';

export default function TabsLayout() {
  // Tabs slide a little towards the side you pressed; just fade when the phone asks for less motion.
  const still = useReducedMotion();

  return (
    <Tabs tabBar={(props) => <TabBar {...props} />} screenOptions={{ headerShown: false, animation: still ? 'fade' : 'shift' }}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="calendar" />
      <Tabs.Screen name="leave" />
      <Tabs.Screen name="profile" />
    </Tabs>
  );
}
