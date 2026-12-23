// A month calendar in a sheet that slides up from the bottom: pick one day or a range.
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { ActionButton } from '@/components/app/action-button';
import { BottomSheet } from '@/components/app/bottom-sheet';
import { MonthGrid } from '@/components/app/month-grid';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { useLang } from '@/lib/i18n';
import { addMonths, monthLabel, todayYmd } from '@/lib/time';

export function DateSheet(props: {
  open: boolean;
  month: string;
  onMonth: (month: string) => void;
  start: string | null;
  end: string | null;
  onPick: (ymd: string) => void;
  /** Days that can't be picked. */
  isDisabled?: (ymd: string) => boolean;
  doneText: string;
  hint: string;
  onClose: () => void;
}) {
  const lang = useLang();
  const { open, month, onMonth, start, end, onPick, isDisabled, doneText, hint, onClose } = props;
  return (
    <BottomSheet open={open} onClose={onClose}>
      <View className="flex-row items-center justify-between">
        <MonthArrow icon={ChevronLeft} onPress={() => onMonth(addMonths(month, -1))} />
        <View className="items-center">
          <Text className="text-base font-bold text-foreground">{monthLabel(month, lang)}</Text>
          <Text className="text-xs text-muted-foreground">{hint}</Text>
        </View>
        <MonthArrow icon={ChevronRight} onPress={() => onMonth(addMonths(month, 1))} />
      </View>
      <Animated.View key={month} entering={FadeIn.duration(180)}>
        <MonthGrid month={month} today={todayYmd()} selected={start ? { start, end } : null} onPress={onPick} isDisabled={isDisabled} />
      </Animated.View>
      <ActionButton text={doneText} onPress={onClose} />
    </BottomSheet>
  );
}

function MonthArrow({ icon, onPress }: { icon: typeof ChevronLeft; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} hitSlop={8} className="size-9 items-center justify-center rounded-full bg-muted active:opacity-70">
      <Icon as={icon} size={18} className="text-foreground" />
    </Pressable>
  );
}
