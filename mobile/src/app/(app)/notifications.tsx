// Notifications: the newest 30 alerts (leave answered, reminders, news), unread ones marked.
// Tapping one marks it read; one about a request opens the Leave tab.
// Phone push notifications need a server change (it sends browser push only today), so for now
// the app shows these when opened, with the count on Home's bell.
import { router } from 'expo-router';
import { Bell, BellOff, CheckCheck } from 'lucide-react-native';
import { RefreshControl, ScrollView, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Pill } from '@/components/app/pill';
import { HeaderButton, ScreenHeader } from '@/components/app/screen-header';
import { EmptyState, ErrorState, SkeletonList } from '@/components/app/states';
import { Tap } from '@/components/app/tap';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { clearCache, useLoad } from '@/hooks/use-load';
import { api, type Notification } from '@/lib/api';
import { useTone } from '@/lib/brand';
import { useT, type TFunction } from '@/lib/i18n';

export default function Notifications() {
  const palette = useTone();
  const t = useT();
  const { data, error, loading, refreshing, refresh, reload, setData } = useLoad(api.notifications.list, 'notifications');
  const unread = (data ?? []).filter((n) => !n.read_at).length;

  // Mark read on screen at once; the server catches up in the background.
  const markRead = (id: number) => {
    setData((list) => list?.map((n) => (n.id === id ? { ...n, read_at: new Date().toISOString() } : n)) ?? null);
    clearCache('unread');
    void api.notifications.markAsRead(id).catch(() => {});
  };
  const markAll = () => {
    setData((list) => list?.map((n) => ({ ...n, read_at: n.read_at ?? new Date().toISOString() })) ?? null);
    clearCache('unread');
    void api.notifications.markAllAsRead().catch(() => {});
  };

  const open = (item: Notification) => {
    if (!item.read_at) markRead(item.id);
    // Links point at the web app; the ones about leave have a home in the app.
    if (item.link?.includes('/requests')) router.navigate('/leave');
    // An answer to your own ask. (A manager's alert about someone else's has the same link.)
    else if (item.type === 'attendance.correction_decided') router.push('/fix-scan');
    else if (item.type === 'birthday') router.push('/birthdays');
    else if (item.link?.includes('/attendance')) router.push('/attendance');
  };

  return (
    <SafeAreaView edges={['bottom']} className="flex-1 bg-background">
      <ScrollView
        contentContainerClassName="pb-8"
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} tintColor={palette.accent} colors={[palette.accent]} onRefresh={refresh} />}>
        <ScreenHeader
          title={t('notifications.title')}
          right={unread > 0 ? <HeaderButton label={t('notifications.markAll')} onPress={markAll} icon={<Icon as={CheckCheck} size={19} className="text-foreground" />} /> : undefined}
        />

        <View className="gap-2 px-5">
          {loading ? (
            <SkeletonList rows={5} height={76} />
          ) : error && !data ? (
            <View className="rounded-2xl border border-border/70 bg-card">
              <ErrorState message={error} onRetry={reload} />
            </View>
          ) : (data ?? []).length === 0 ? (
            <View className="rounded-2xl border border-border/70 bg-card">
              <EmptyState icon={BellOff} title={t('notifications.empty')} text={t('notifications.emptyText')} />
            </View>
          ) : (
            (data ?? []).map((item, i) => (
              <Animated.View key={item.id}>
                <Row item={item} onPress={() => open(item)} />
              </Animated.View>
            ))
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function Row({ item, onPress }: { item: Notification; onPress: () => void }) {
  const palette = useTone();
  const t = useT();
  const fresh = !item.read_at;

  return (
    <Tap onPress={onPress}>
      <View className="flex-row gap-3 rounded-2xl border border-border/70 bg-card p-3.5">
        <View className="size-9 items-center justify-center rounded-[10px] bg-muted">
          <Icon as={Bell} size={17} strokeWidth={1.9} className={fresh ? 'text-foreground' : 'text-muted-foreground'} />
        </View>
        <View className="min-w-0 flex-1 gap-0.5">
          <View className="flex-row items-start gap-2">
            <Text className={fresh ? 'flex-1 text-[15px] font-semibold text-foreground' : 'flex-1 text-[15px] text-muted-foreground'} numberOfLines={2}>
              {plain(item.data.title)}
            </Text>
            {fresh && <View className="mt-1.5 size-2 rounded-full" style={{ backgroundColor: palette.accent }} />}
          </View>
          {item.data.body ? (
            <Text className="text-sm leading-5 text-muted-foreground" numberOfLines={3}>
              {plain(item.data.body)}
            </Text>
          ) : null}
          <View className="mt-1 flex-row items-center gap-2">
            <Text className="text-[11px] text-muted-foreground">{timeAgo(item.created_at, t)}</Text>
            {item.resolution === 'approved' && <Pill text={t('notifications.approved')} tone="green" />}
            {item.resolution === 'rejected' && <Pill text={t('notifications.rejected')} tone="red" />}
          </View>
        </View>
      </View>
    </Tap>
  );
}

// The server's messages carry emoji and arrows for Telegram and the web. The Khmer font has
// neither, so a phone may draw them as empty boxes.
const EMOJI = /[\u{1F000}-\u{1FAFF}\u{2300}-\u{23FF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}\u{200D}]+ */gu;
function plain(text: string): string {
  return text.replace(EMOJI, '').replace(/→/g, '›').trim();
}

/** "5 min ago", "3 h ago", "2 d ago". */
function timeAgo(iso: string, t: TFunction): string {
  const minutes = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  if (minutes < 1) return t('time.ago.now');
  if (minutes < 60) return t('time.ago.minutes', { n: minutes });
  if (minutes < 60 * 24) return t('time.ago.hours', { n: Math.round(minutes / 60) });
  return t('time.ago.days', { n: Math.round(minutes / (60 * 24)) });
}
