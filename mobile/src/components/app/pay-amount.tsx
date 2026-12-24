// An amount of pay that starts hidden, with the eye right beside it. Shared by Home's pay card
// and Profile's net pay card, so the same money looks the same in both places.
import { Eye, EyeOff } from 'lucide-react-native';
import { Pressable, View } from 'react-native';

import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { useT } from '@/lib/i18n';

/** The pay card's green, always dark: white-green text is safe on it in both themes. */
export const PAY_CARD = { rgb: '14,58,47', ink: '#DDF3EA', softInk: '#A9CFC1', button: 'rgba(221,243,234,0.16)' };

const DOTS = [0, 1, 2, 3, 4];

export function PayAmount({ value, shown, onToggle }: { value: string; shown: boolean; onToggle: () => void }) {
  const t = useT();
  return (
    // One height for the dots and the number, so nothing moves when you tap the eye.
    <View className="h-12 flex-row items-center gap-3">
      {shown ? (
        <Text
          className="shrink font-bold"
          // Riel amounts are long ("12,650,000 ៛"): a smaller size keeps them on one line.
          style={{ color: PAY_CARD.ink, fontSize: value.length > 11 ? 28 : 36, lineHeight: 46, letterSpacing: -0.5, fontVariant: ['tabular-nums'] }}
          numberOfLines={1}>
          {value}
        </Text>
      ) : (
        // Drawn, not typed: a "•" character sits at a different height in every font.
        <View className="flex-row items-center gap-2">
          {DOTS.map((dot) => (
            <View key={dot} className="size-3 rounded-full" style={{ backgroundColor: PAY_CARD.ink }} />
          ))}
        </View>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t(shown ? 'pay.hide' : 'pay.show')}
        hitSlop={6}
        onPress={onToggle}
        className="size-10 items-center justify-center rounded-full active:opacity-70"
        style={{ backgroundColor: PAY_CARD.button }}>
        <Icon as={shown ? EyeOff : Eye} size={18} color={PAY_CARD.ink} />
      </Pressable>
    </View>
  );
}
