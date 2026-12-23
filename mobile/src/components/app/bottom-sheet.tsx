// A panel that slides up from the bottom over a dimmed screen. Tap outside it (or the phone's
// back button) to close. Used for the leave form's calendar and a request's details.
import { Modal, Pressable, View } from 'react-native';
import Animated, { SlideInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT } from '@/lib/i18n';

export function BottomSheet({ open, onClose, children }: { open: boolean; onClose: () => void; children: React.ReactNode }) {
  const t = useT();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View className="flex-1 justify-end">
        <Pressable accessibilityRole="button" accessibilityLabel={t('common.close')} onPress={onClose} className="absolute inset-0 bg-black/40" />
        {open && (
          <Animated.View entering={SlideInDown.duration(240)}>
            {/* A plain View with the inset added by hand: SafeAreaView's own padding would wipe out the side padding. */}
            <View className="gap-3 rounded-t-[28px] bg-card px-5 pt-2.5" style={{ paddingBottom: insets.bottom + 12 }}>
              <View className="h-1.5 w-10 self-center rounded-full bg-muted" />
              {children}
            </View>
          </Animated.View>
        )}
      </View>
    </Modal>
  );
}
