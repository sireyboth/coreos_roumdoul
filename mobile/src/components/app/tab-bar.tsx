// The bottom bar: a glass pill with the four tabs, and Scan as a round gold button beside it.
// The chosen tab opens up to show its name on a soft gold shape; the others are icons only.
// Scan isn't a tab: it opens the full-screen scanner on top, like opening the camera, so it
// stands apart and gets the one solid colour. (Approved design "Bottom bar, B".)
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { CalendarDays, CalendarHeart, House, ScanLine, UserRound, type LucideIcon } from 'lucide-react-native';
import { useEffect } from 'react';
import { Platform, Pressable, View } from 'react-native';
import Animated, { FadeIn, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Glass, useGlass } from '@/components/app/glass';
import { Tap } from '@/components/app/tap';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { ESPRESSO_TOP, GOLD_KBACH } from '@/lib/brand';
import { useT, type TKey } from '@/lib/i18n';

const TABS: Record<string, { icon: LucideIcon; label: TKey }> = {
  index: { icon: House, label: 'tabs.home' },
  calendar: { icon: CalendarDays, label: 'tabs.calendar' },
  leave: { icon: CalendarHeart, label: 'tabs.leave' },
  profile: { icon: UserRound, label: 'tabs.profile' },
};

const BAR_HEIGHT = 64;
/** How much wider the chosen tab is than the others, to fit its name. */
const OPEN_GROW = 2.5;
const barBottom = (inset: number) => Math.max(inset, 16);

/** Bottom padding for a tab screen's content, so its end can scroll clear of the floating bar. */
export function useTabBarSpace() {
  return barBottom(useSafeAreaInsets().bottom) + BAR_HEIGHT + 20;
}

/** A light tap you can feel. Phones only: the web has no vibration motor. */
export function tick() {
  if (Platform.OS !== 'web') void Haptics.selectionAsync();
}

export function TabBar({ state, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const t = useT();
  const tabs = state.routes.filter((route) => route.name in TABS);

  return (
    <View style={{ position: 'absolute', left: 14, right: 14, bottom: barBottom(insets.bottom), height: BAR_HEIGHT, flexDirection: 'row', gap: 10, pointerEvents: 'box-none' }}>
      <Glass floating radius={BAR_HEIGHT / 2} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: 6 }}>
        {tabs.map((route) => {
          const focused = state.routes[state.index]?.key === route.key;
          return (
            <Tab
              key={route.key}
              icon={TABS[route.name].icon}
              label={t(TABS[route.name].label)}
              focused={focused}
              onPress={() => {
                // Same as the stock tab bar: announce the press (screens may react), then switch.
                const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (!focused && !event.defaultPrevented) {
                  tick();
                  navigateToTab(route.key);
                }
              }}
            />
          );
        })}
      </Glass>
      <Tap
        accessibilityLabel={t('tabs.scan')}
        onPress={() => {
          tick();
          router.push('/scan');
        }}
        scaleTo={0.92}
        style={{
          width: BAR_HEIGHT,
          height: BAR_HEIGHT,
          borderRadius: BAR_HEIGHT / 2,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: GOLD_KBACH,
          boxShadow: '0px 8px 20px rgba(70,40,15,0.28)',
        }}>
        <Icon as={ScanLine} size={27} strokeWidth={2.1} color={ESPRESSO_TOP} />
      </Tap>
    </View>
  );
}

type TabProps = { icon: LucideIcon; label: string; focused: boolean; onPress: () => void };

function Tab({ icon, label, focused, onPress }: TabProps) {
  const glass = useGlass();
  const grow = useSharedValue(focused ? OPEN_GROW : 1);
  const width = useAnimatedStyle(() => ({ flexGrow: grow.get() }));

  useEffect(() => {
    grow.set(withTiming(focused ? OPEN_GROW : 1, { duration: 240 }));
  }, [focused, grow]);

  return (
    // style, not className: NativeWind doesn't style Reanimated views.
    <Animated.View style={[{ flexBasis: 0, flexShrink: 1, minWidth: 0 }, width]}>
      <Pressable
        accessibilityRole="tab"
        accessibilityLabel={label}
        accessibilityState={{ selected: focused }}
        onPress={onPress}
        className="h-[52px] flex-row items-center justify-center gap-[7px] overflow-hidden rounded-full px-2 active:opacity-60"
        // The gold at about a third, so the name stays easy to read on it.
        style={{ backgroundColor: focused ? `${GOLD_KBACH}50` : 'transparent' }}>
        <Icon as={icon} size={23} strokeWidth={focused ? 2.2 : 1.7} className="text-foreground" {...(focused ? null : { color: glass.muted })} />
        {focused && (
          <Animated.View entering={FadeIn.duration(200)} style={{ flexShrink: 1 }}>
            <Text className="text-[13px] font-semibold text-foreground" numberOfLines={1}>
              {label}
            </Text>
          </Animated.View>
        )}
      </Pressable>
    </Animated.View>
  );
}
