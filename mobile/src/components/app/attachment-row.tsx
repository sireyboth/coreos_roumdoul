// A photo picked for a request, before it is sent.
import { X } from 'lucide-react-native';
import { Image, Pressable, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import type { PickedFile } from '@/lib/api';
import { useTone } from '@/lib/brand';
import { useT } from '@/lib/i18n';

/** The picked photo as a row: thumbnail, its name, tap to change, X to take it off. */
export function AttachmentRow({ file, onOpen, onRemove }: { file: PickedFile; onOpen: () => void; onRemove: () => void }) {
  const palette = useTone();
  const t = useT();
  return (
    <Animated.View entering={FadeIn.duration(200)}>
      <View className="flex-row items-center gap-3 rounded-2xl border border-border bg-card p-2.5">
        <Pressable onPress={onOpen} className="flex-1 flex-row items-center gap-3 active:opacity-70">
          <Image source={{ uri: file.uri }} className="size-12 rounded-xl" resizeMode="cover" />
          <View className="flex-1">
            <Text className="text-sm font-semibold text-foreground" numberOfLines={1}>
              {file.name}
            </Text>
            <Text className="text-xs text-muted-foreground">{t('newLeave.tapToChange')}</Text>
          </View>
        </Pressable>
        <Pressable
          onPress={onRemove}
          accessibilityRole="button"
          accessibilityLabel={t('newLeave.removePhoto')}
          hitSlop={8}
          className="size-8 items-center justify-center rounded-full active:opacity-70"
          style={{ backgroundColor: `${palette.red}1A` }}>
          <Icon as={X} size={16} color={palette.red} />
        </Pressable>
      </View>
    </Animated.View>
  );
}
