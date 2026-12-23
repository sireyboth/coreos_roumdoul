// The header at the top of every screen, iOS style: a large title with an optional subtitle,
// and room for a button on the right. It sits on the page itself (no coloured band), so content
// follows straight under it. Back is in the top bar above (app-bar.tsx), which never scrolls away.
import { Pressable, View, type ViewStyle } from 'react-native';

import { Text } from '@/components/ui/text';

type Props = {
  title: string;
  subtitle?: string | null;
  right?: React.ReactNode;
};

export function ScreenHeader({ title, subtitle, right }: Props) {
  return (
    <SafeTop>
      <View className="flex-row items-end gap-3">
        <View className="min-w-0 flex-1">
          <Text className="text-[30px] font-bold leading-9 tracking-tight text-foreground" numberOfLines={2}>
            {title}
          </Text>
          {subtitle ? (
            <Text className="mt-0.5 text-[15px] text-muted-foreground" numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        {right}
      </View>
    </SafeTop>
  );
}

/** The top of a page's content, with the page's side margins. The app bar above it already clears the notch. */
export function SafeTop({ children }: { children: React.ReactNode }) {
  return <View style={{ paddingTop: 16, paddingHorizontal: 20, paddingBottom: 16 }}>{children}</View>;
}

type HeaderButtonProps = { label: string; onPress: () => void; icon: React.ReactNode; badge?: number; style?: ViewStyle };

/** A round button for the top of a screen (bell, mark all read), with an optional count. */
export function HeaderButton({ label, onPress, icon, badge, style }: HeaderButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={6}
      style={style}
      className="size-10 items-center justify-center rounded-full border border-border/70 bg-card active:opacity-60">
      {icon}
      {!!badge && badge > 0 && (
        <View className="absolute -right-1 -top-1 h-[18px] min-w-[18px] items-center justify-center rounded-full border-2 border-background bg-red-500 px-1">
          <Text className="text-[10px] font-bold leading-3 text-white">{badge > 99 ? '99+' : badge}</Text>
        </View>
      )}
    </Pressable>
  );
}
