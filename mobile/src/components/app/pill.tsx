// A small status label in a soft tint: "Late", "Approved", "Day off".
import { View } from 'react-native';

import { Text } from '@/components/ui/text';
import { type Tone, useTone } from '@/lib/brand';
import { cn } from '@/lib/utils';

export function Pill({ text, tone, className }: { text: string; tone: Tone; className?: string }) {
  const palette = useTone();
  const colour = palette[tone];
  return (
    <View className={cn('shrink-0 self-start rounded-full px-2.5 py-1', className)} style={{ backgroundColor: `${colour}1A` }}>
      <Text className="text-xs font-semibold" numberOfLines={1} style={{ color: colour }}>
        {text}
      </Text>
    </View>
  );
}

/** A coloured dot, for calendar days and legends. */
export function Dot({ tone, size = 6 }: { tone: Tone; size?: number }) {
  const palette = useTone();
  return <View style={{ width: size, height: size, borderRadius: size, backgroundColor: palette[tone] }} />;
}
