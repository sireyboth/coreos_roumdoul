// Cards stacked like a phone's wallet: the front one is open, the others show only their top
// edge. Tap an edge and that card comes to the front; the rest keep their order behind it.
import { BlurView } from 'expo-blur';
import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { HAS_BLUR } from '@/components/app/glass';
import { tick } from '@/components/app/tab-bar';
import { Text } from '@/components/ui/text';

const EDGE = 48; // the part of a card that stays visible behind the next one
const CARD_HEIGHT = 204;
const RADIUS = 26;
const FILL = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } as const;

export type WalletCard = {
  key: string;
  title: string;
  /** Short summary at the right of the edge while the card is behind. */
  hint: string;
  /** At the right of the edge while the card is open, e.g. an "On time" label. */
  badge?: ReactNode;
  /** Solid colour as "r,g,b". Slightly see-through where the phone can blur what's behind. */
  rgb: string;
  ink: string;
  softInk: string;
  /** Drawn over the colour, under the content (the kbach pattern). */
  art?: ReactNode;
  body: ReactNode;
};

/** `cards` from back to front; the last one starts open. */
export function CardWallet({ cards }: { cards: WalletCard[] }) {
  const [front, setFront] = useState<string | null>(null);
  // The chosen card can go away (the pay module switched off): fall back to the last one.
  const open = cards.some((card) => card.key === front) ? front : cards.at(-1)?.key;
  const order = [...cards.filter((card) => card.key !== open), ...cards.filter((card) => card.key === open)];

  return (
    <View style={{ height: (cards.length - 1) * EDGE + CARD_HEIGHT }}>
      {cards.map((card) => (
        <StackedCard
          key={card.key}
          card={card}
          place={order.indexOf(card)}
          open={card.key === open}
          onOpen={() => {
            tick();
            setFront(card.key);
          }}
        />
      ))}
    </View>
  );
}

function StackedCard({ card, place, open, onOpen }: { card: WalletCard; place: number; open: boolean; onOpen: () => void }) {
  const y = useSharedValue(place * EDGE);
  useEffect(() => {
    y.set(withSpring(place * EDGE, { damping: 17, stiffness: 190 }));
  }, [place, y]);
  const move = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() }] }));

  return (
    // style, not className: NativeWind doesn't style Reanimated views.
    <Animated.View
      style={[
        { position: 'absolute', left: 0, right: 0, top: 0, height: CARD_HEIGHT, zIndex: place + 1, borderRadius: RADIUS, boxShadow: '0px -6px 20px rgba(30,16,8,0.2)' },
        move,
      ]}>
      <View className="flex-1 overflow-hidden" style={{ borderRadius: RADIUS }}>
        {HAS_BLUR && <BlurView intensity={90} tint="dark" style={FILL} />}
        <View style={[FILL, { backgroundColor: HAS_BLUR ? `rgba(${card.rgb},0.86)` : `rgb(${card.rgb})` }]} />
        {card.art}
        <View pointerEvents="none" style={[FILL, { borderRadius: RADIUS, borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)' }]} />

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={open ? card.title : `${card.title}, ${card.hint}`}
          accessibilityState={{ expanded: open }}
          disabled={open}
          onPress={onOpen}
          className="flex-row items-center justify-between gap-3 px-[18px]"
          style={{ height: EDGE }}>
          <Text className="min-w-0 flex-1 text-[15px] font-semibold" style={{ color: card.ink }} numberOfLines={1}>
            {card.title}
          </Text>
          {open ? (
            card.badge
          ) : (
            <Text className="text-[13px] font-medium" style={{ color: card.softInk, fontVariant: ['tabular-nums'] }} numberOfLines={1}>
              {card.hint}
            </Text>
          )}
        </Pressable>

        {/* Covered by the card in front: keep it from taps and screen readers too. */}
        <View aria-hidden={!open} pointerEvents={open ? 'auto' : 'none'} className="flex-1 justify-between px-[18px] pb-4 pt-1">
          {card.body}
        </View>
      </View>
    </Animated.View>
  );
}
