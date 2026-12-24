// A panel that slides up from the bottom over a dimmed screen. Tap outside it (or the phone's
// back button) to close. Used for the leave form's calendar, a request's details and payslips.
import { useEffect } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { useT } from '@/lib/i18n';

const SLIDE_AWAY = { duration: 200, easing: Easing.in(Easing.cubic) };

type Props = { open: boolean; onClose: () => void; children: React.ReactNode };

export function BottomSheet({ open, onClose, children }: Props) {
  const t = useT();
  const insets = useSafeAreaInsets();
  // 0 = below the screen, 1 = open. It starts at 0, so the sheet is never drawn in its final
  // place before it slides up (that was a visible flash).
  const progress = useSharedValue(0);
  useEffect(() => {
    progress.set(open ? withTiming(1, { duration: 280, easing: Easing.out(Easing.cubic) }) : withTiming(0, SLIDE_AWAY));
  }, [open, progress]);
  // Percent of the panel's own height, so a short sheet and a tall one move alike.
  const slide = useAnimatedStyle(() => ({ transform: [{ translateY: `${(1 - progress.get()) * 100}%` }] }));

  // Slide away first and only then tell the screen: it clears the content when it hears
  // onClose, and an emptied sheet would collapse while still in view.
  const dismiss = () => {
    progress.set(
      withTiming(0, SLIDE_AWAY, (finished) => {
        if (finished) scheduleOnRN(onClose);
      }),
    );
  };

  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={dismiss} statusBarTranslucent>
      <View className="flex-1 justify-end">
        <View style={StyleSheet.absoluteFill} className="bg-black/40" />
        <Pressable accessibilityRole="button" accessibilityLabel={t('common.close')} onPress={dismiss} style={StyleSheet.absoluteFill} />
        <Animated.View style={slide}>
          {/* A plain View with the inset added by hand: SafeAreaView's own padding would wipe out the side padding. */}
          <View className="gap-3 rounded-t-[28px] bg-card px-5 pt-2.5" style={{ paddingBottom: insets.bottom + 12 }}>
            <View className="h-1.5 w-10 self-center rounded-full bg-muted" />
            {children}
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}
