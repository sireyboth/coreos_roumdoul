// The three in-between states every screen has: still loading, nothing there yet, or failed.
import type { LucideIcon } from 'lucide-react-native';
import { CloudOff } from 'lucide-react-native';
import { useEffect } from 'react';
import { View, type DimensionValue } from 'react-native';
import Animated, { Easing, FadeIn, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import { ActionButton } from '@/components/app/action-button';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { useT } from '@/lib/i18n';

/**
 * A grey block that gently pulses where content will appear. Calmer than a spinner, and the
 * page keeps its shape, so nothing jumps when the data arrives.
 */
export function Skeleton({ width = '100%', height = 16, radius = 8 }: { width?: DimensionValue; height?: number; radius?: number }) {
  const opacity = useSharedValue(0.5);
  useEffect(() => {
    opacity.set(withRepeat(withTiming(1, { duration: 750, easing: Easing.inOut(Easing.quad) }), -1, true));
  }, [opacity]);
  const style = useAnimatedStyle(() => ({ opacity: opacity.get() }));

  // style, not className: NativeWind doesn't style Reanimated views. The colour is the muted
  // grey in both themes, at low strength so it reads on light and dark cards.
  return <Animated.View style={[{ width, height, borderRadius: radius, backgroundColor: '#8882' }, style]} />;
}

/** A few skeleton rows shaped like a list of cards. */
export function SkeletonList({ rows = 4, height = 64 }: { rows?: number; height?: number }) {
  return (
    <View className="gap-2">
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} height={height} radius={16} />
      ))}
    </View>
  );
}

/** Nothing to show yet: a quiet icon, a title and one friendly line. */
export function EmptyState({ icon, title, text, action }: { icon: LucideIcon; title: string; text?: string; action?: React.ReactNode }) {
  return (
    <Animated.View entering={FadeIn.duration(300)} style={{ alignItems: 'center', paddingVertical: 36, paddingHorizontal: 24, gap: 6 }}>
      <View className="mb-2 size-12 items-center justify-center rounded-full bg-muted">
        <Icon as={icon} size={22} className="text-muted-foreground" />
      </View>
      <Text className="text-center text-base font-semibold text-foreground">{title}</Text>
      {text && <Text className="text-center text-sm leading-5 text-muted-foreground">{text}</Text>}
      {action && <View className="mt-3 w-full">{action}</View>}
    </Animated.View>
  );
}

/** Loading failed: the server's message (already in the app's language) and a Try again button. */
export function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  const t = useT();
  return (
    <EmptyState
      icon={CloudOff}
      title={t('common.couldntLoad')}
      text={message}
      action={<ActionButton text={t('common.retry')} onPress={onRetry} variant="secondary" compact />}
    />
  );
}
