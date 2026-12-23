// Small pieces the wallet cards share, so every card on Home reads the same way.
import type { ReactNode } from 'react';
import { View } from 'react-native';

import { Tap } from '@/components/app/tap';
import { Text } from '@/components/ui/text';

// Set by hand: Tailwind's text-5xl also sets a line-height React Native misreads.
const BIG = { fontSize: 46, lineHeight: 54, letterSpacing: -1.5, fontVariant: ['tabular-nums'] as const };

/** The one big figure of a card, with a few words after it, and the card's button at the right. */
export function CardFigure({ value, note, ink, softInk, size, action }: { value: string; note?: string; ink: string; softInk: string; size?: number; action?: ReactNode }) {
  return (
    <View className="flex-row items-center justify-between gap-3">
      <View className="min-w-0 flex-1 flex-row items-baseline gap-2">
        <Text className="shrink-0 font-bold" style={[BIG, { color: ink }, size ? { fontSize: size } : null]} numberOfLines={1}>
          {value}
        </Text>
        {!!note && (
          <Text className="min-w-0 flex-1 text-[13px]" style={{ color: softInk }} numberOfLines={2}>
            {note}
          </Text>
        )}
      </View>
      {action}
    </View>
  );
}

export function CardButton({ text, onPress, background, ink, icon }: { text: string; onPress: () => void; background: string; ink: string; icon?: ReactNode }) {
  return (
    <Tap onPress={onPress} scaleTo={0.94} accessibilityLabel={text}>
      <View className="h-11 flex-row items-center justify-center gap-2 rounded-full px-4" style={{ backgroundColor: background }}>
        {icon}
        <Text className="text-sm font-semibold" style={{ color: ink }} numberOfLines={1}>
          {text}
        </Text>
      </View>
    </Tap>
  );
}

/** Label over value, side by side in equal columns. */
export function CardFacts({ facts, ink, softInk }: { facts: { key: string | number; label: string; value: string; colour?: string }[]; ink: string; softInk: string }) {
  return (
    <View className="flex-row gap-3">
      {facts.map((fact) => (
        <View key={fact.key} className="min-w-0 flex-1">
          <Text className="text-[11px] font-medium" style={{ color: softInk }} numberOfLines={1}>
            {fact.label}
          </Text>
          <Text className="text-[15px] font-semibold" style={{ color: fact.colour ?? ink, fontVariant: ['tabular-nums'] }} numberOfLines={1}>
            {fact.value}
          </Text>
        </View>
      ))}
    </View>
  );
}
