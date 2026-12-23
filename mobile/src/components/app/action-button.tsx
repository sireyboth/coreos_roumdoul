// The app's button. "primary" is ink-black with white text (white on black in dark mode):
// one per screen, for the main action. "secondary" is a quiet grey button for everything else.
import type { LucideIcon } from 'lucide-react-native';
import { ActivityIndicator, View } from 'react-native';

import { Tap } from '@/components/app/tap';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { useColors } from '@/lib/theme';
import { cn } from '@/lib/utils';

type Props = {
  text: string;
  onPress: () => void;
  icon?: LucideIcon;
  busy?: boolean;
  disabled?: boolean;
  variant?: 'primary' | 'secondary';
  /** Red text, for actions that undo something (cancel a request, sign out). */
  destructive?: boolean;
  /** Smaller, for use inside a card. */
  compact?: boolean;
};

export function ActionButton({ text, onPress, icon, busy, disabled, variant = 'primary', destructive, compact }: Props) {
  const colors = useColors();
  const primary = variant === 'primary';
  const off = disabled || busy;
  const textClass = primary ? 'text-background' : destructive ? 'text-destructive' : 'text-foreground';

  return (
    <Tap
      onPress={onPress}
      disabled={off}
      scaleTo={0.98}
      accessibilityState={{ disabled: !!off, busy: !!busy }}
      // Size as a style: NativeWind classes don't reach Reanimated's pressable.
      style={{ height: compact ? 44 : 54, borderRadius: compact ? 12 : 14, overflow: 'hidden', opacity: disabled && !busy ? 0.4 : 1 }}>
      <View className={cn('flex-1 flex-row items-center justify-center gap-2 px-4', primary ? 'bg-foreground' : 'bg-secondary')}>
        {busy ? (
          <ActivityIndicator color={primary ? colors.background : colors.foreground} />
        ) : icon ? (
          <Icon as={icon} size={compact ? 16 : 18} className={textClass} />
        ) : null}
        <Text className={cn('font-semibold', compact ? 'text-[15px]' : 'text-base', textClass)} numberOfLines={1}>
          {text}
        </Text>
      </View>
    </Tap>
  );
}
