// Two or three choices side by side, iOS style: a white thumb that springs to the chosen one
// on a grey track (Month / Week, English / ខ្មែរ, Full day / Morning / Afternoon).
import type { LucideIcon } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { useGlass } from '@/components/app/glass';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { useColors } from '@/lib/theme';
import { cn } from '@/lib/utils';

// `icon` is optional: a small lucide icon before the label (sign-in uses it).
type Option<T extends string> = { value: T; label: string; icon?: LucideIcon };

type Props<T extends string> = {
  options: Option<T>[];
  value: T;
  onChange: (value: T) => void;
  /** On the soft coloured pages: a see-through track with a dark thumb, taller to tap. */
  glass?: boolean;
};

export function Segmented<T extends string>({ options, value, onChange, glass = false }: Props<T>) {
  const glassColors = useGlass();
  const colors = useColors();
  const [width, setWidth] = useState(0);
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  // The thumb's position lives on the UI thread, so it glides without re-rendering every frame.
  const x = useSharedValue(0);
  const thumb = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));
  const segment = width / options.length;

  // Keep the thumb on the chosen option, also when the choice changes from outside.
  useEffect(() => {
    if (segment > 0) x.set(withSpring(index * segment, { damping: 20, stiffness: 220 }));
  }, [index, segment, x]);

  return (
    <View
      className={cn('flex-row p-[3px]', glass ? 'h-12 rounded-full' : 'h-10 rounded-xl bg-muted')}
      style={glass ? { backgroundColor: glassColors.fill, boxShadow: glassColors.shadow } : undefined}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width - 6)}>
      {segment > 0 && (
        // style, not className: NativeWind doesn't style Reanimated views.
        <Animated.View
          style={[
            { position: 'absolute', top: 3, bottom: 3, left: 3, width: segment, borderRadius: glass ? 21 : 9, backgroundColor: glass ? colors.foreground : colors.card },
            { shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
            thumb,
          ]}
        />
      )}
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(option.value)}
            className="flex-1 flex-row items-center justify-center gap-1.5">
            {option.icon && <Icon as={option.icon} size={15} className={active ? 'text-foreground' : 'text-muted-foreground'} />}
            <Text
              className={cn(
                glass ? 'text-[15px] font-semibold' : active ? 'text-sm font-semibold' : 'text-sm font-medium',
                active ? (glass ? 'text-background' : 'text-foreground') : glass ? 'text-foreground' : 'text-muted-foreground',
              )}
              numberOfLines={1}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
