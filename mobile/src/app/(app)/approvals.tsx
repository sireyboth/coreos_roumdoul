// Waiting for me: requests from my team that I can decide (as their line manager, or as an
// approver for their branch). Never my own: the server leaves those out. Tap one to open it,
// where Approve / Reject live.
import { router } from 'expo-router';
import { ChevronRight, Inbox, MessageSquareText, Paperclip } from 'lucide-react-native';
import { useCallback } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Avatar } from '@/components/app/avatar';
import { ScreenHeader } from '@/components/app/screen-header';
import { EmptyState, ErrorState, SkeletonList } from '@/components/app/states';
import { Tap } from '@/components/app/tap';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { useLoad, useReloadOnFocus } from '@/hooks/use-load';
import { api, type EmployeeRequest } from '@/lib/api';
import { useTone } from '@/lib/brand';
import { lateEarlyOf, lateEarlyTime, requestAmount, requestTitle } from '@/lib/day';
import { useLang, useT } from '@/lib/i18n';
import { dateRange, localDay, shortDate } from '@/lib/time';

export default function Approvals() {
  const palette = useTone();
  const t = useT();
  const waiting = useLoad(api.requests.approvals, 'approvals');

  // Back from a request just decided: it drops off the list.
  const { reload } = waiting;
  useReloadOnFocus(useCallback(() => reload(), [reload]));

  const list = waiting.data ?? [];

  return (
    <SafeAreaView edges={['bottom']} className="flex-1 bg-background">
      <ScrollView
        contentContainerClassName="pb-8"
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={waiting.refreshing} tintColor={palette.accent} colors={[palette.accent]} onRefresh={waiting.refresh} />}>
        <ScreenHeader title={t('approvals.title')} subtitle={t('approvals.subtitle')} />

        <View className="gap-2.5 px-4">
          {waiting.loading ? (
            <SkeletonList rows={3} height={104} />
          ) : waiting.error ? (
            <View className="rounded-3xl bg-card">
              <ErrorState message={waiting.error} onRetry={waiting.reload} />
            </View>
          ) : list.length === 0 ? (
            <View className="rounded-3xl bg-card">
              <EmptyState icon={Inbox} title={t('approvals.empty')} text={t('approvals.emptyText')} />
            </View>
          ) : (
            <Animated.View entering={FadeIn.duration(200)} style={{ gap: 10 }}>
              {list.map((request) => (
                <WaitingCard key={request.id} request={request} />
              ))}
            </Animated.View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

/** One request: who, what, when, and the first words of their reason. */
function WaitingCard({ request }: { request: EmployeeRequest }) {
  const palette = useTone();
  const t = useT();
  const lang = useLang();
  const asked = lateEarlyOf(request);

  return (
    <Tap
      onPress={() => router.push({ pathname: '/request/[id]', params: { id: String(request.id) } })}
      accessibilityRole="button"
      accessibilityLabel={`${request.employee.name}, ${requestTitle(request, lang, t)}`}
      scaleTo={0.98}>
      <View className="gap-2.5 rounded-[20px] bg-card px-3.5 py-3.5">
        <View className="flex-row items-center gap-3">
          <Avatar name={request.employee.name} size={40} color={palette.amber} />
          <View className="min-w-0 flex-1">
            <Text className="text-[15px] font-bold text-foreground" numberOfLines={1}>
              {request.employee.name}
            </Text>
            <Text className="text-xs text-muted-foreground" numberOfLines={1}>
              {[request.employee.branch, request.created_at ? shortDate(localDay(request.created_at), lang) : null].filter(Boolean).join(' · ')}
            </Text>
          </View>
          <Icon as={ChevronRight} size={18} className="text-muted-foreground" />
        </View>

        <View className="gap-0.5 rounded-2xl px-3 py-2.5" style={{ backgroundColor: `${palette.amber}14` }}>
          <View className="flex-row items-center gap-2">
            <Text className="flex-1 text-sm font-semibold text-foreground" numberOfLines={1}>
              {requestTitle(request, lang, t)}
            </Text>
            <Text className="text-[13px] font-bold" style={{ color: palette.amber }}>
              {requestAmount(request, t)}
            </Text>
          </View>
          <Text className="text-[13px] text-muted-foreground">
            {dateRange(request.start_date, request.end_date, lang)}
            {asked ? ` · ${lateEarlyTime(asked, t)}` : ''}
          </Text>
        </View>

        {(request.reason || request.attachments.length > 0) && (
          <View className="flex-row items-center gap-2">
            <Icon as={request.reason ? MessageSquareText : Paperclip} size={14} className="text-muted-foreground" />
            <Text className="flex-1 text-[13px] text-muted-foreground" numberOfLines={1}>
              {request.reason ?? request.attachments.map((file) => file.name).join(', ')}
            </Text>
          </View>
        )}
      </View>
    </Tap>
  );
}
