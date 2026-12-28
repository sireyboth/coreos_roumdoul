// "3 waiting for you": shown on Home and Leave to someone with team requests to decide (a line
// manager, or an approver for a branch). Taps through to the Waiting for me list. Nothing is
// drawn at 0, so staff who approve nothing never see it.
import { router } from 'expo-router';
import { ChevronRight, Inbox } from 'lucide-react-native';
import { View } from 'react-native';

import { Tap } from '@/components/app/tap';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { useTone } from '@/lib/brand';
import { useT } from '@/lib/i18n';

export function WaitingBanner({ count }: { count: number }) {
  const palette = useTone();
  const t = useT();
  if (count <= 0) return null;
  const title = count === 1 ? t('approvals.bannerOne') : t('approvals.banner', { n: count });

  return (
    <Tap onPress={() => router.push('/approvals')} accessibilityRole="button" accessibilityLabel={title} scaleTo={0.98}>
      <View className="flex-row items-center gap-3 rounded-[20px] border px-3.5 py-3" style={{ backgroundColor: `${palette.amber}1F`, borderColor: `${palette.amber}40` }}>
        <View className="size-10 items-center justify-center rounded-full" style={{ backgroundColor: palette.amber }}>
          <Icon as={Inbox} size={18} color="#fff" />
        </View>
        <View className="min-w-0 flex-1">
          <Text className="text-[15px] font-bold text-foreground" numberOfLines={1}>
            {title}
          </Text>
          <Text className="text-xs text-muted-foreground">{t('approvals.bannerSub')}</Text>
        </View>
        <Icon as={ChevronRight} size={18} className="text-muted-foreground" />
      </View>
    </Tap>
  );
}
