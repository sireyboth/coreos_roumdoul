// One request: its status, dates, each day, the reason, who it waits on or who answered,
// and a Cancel button while it is still waiting.
import { useLocalSearchParams } from 'expo-router';
import { CalendarDays, Hourglass, MessageSquareText, Paperclip, UserRound, XCircle } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Alert, Linking, ScrollView, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ActionButton } from '@/components/app/action-button';
import { Pill } from '@/components/app/pill';
import { ScreenHeader } from '@/components/app/screen-header';
import { ErrorState, Skeleton } from '@/components/app/states';
import { SurfaceCard } from '@/components/app/surface-card';
import { Tap } from '@/components/app/tap';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { clearCache, useLoad } from '@/hooks/use-load';
import { goBack } from '@/lib/nav';
import { confirm } from '@/lib/confirm';
import { api, ApiError, photoUrl, type EmployeeRequest } from '@/lib/api';
import { useTone } from '@/lib/brand';
import { lateEarlyTime, requestAmount, requestTitle, STATUS_TONE } from '@/lib/day';
import { useLang, useT } from '@/lib/i18n';
import { dateRange, shortDate } from '@/lib/time';

export default function RequestDetail() {
  const palette = useTone();
  const t = useT();
  const lang = useLang();
  const { id } = useLocalSearchParams<{ id: string }>();
  const load = useCallback(() => api.requests.get(Number(id)), [id]);
  const { data: request, error, loading, reload, setData } = useLoad(load);
  const [cancelling, setCancelling] = useState(false);

  const cancel = async () => {
    if (!request) return;
    setCancelling(true);
    try {
      setData(await api.requests.cancel(request.id));
      clearCache('balances');
      clearCache('requests');
    } catch (err) {
      Alert.alert(t('common.somethingWrong'), err instanceof ApiError ? err.message : undefined);
    } finally {
      setCancelling(false);
    }
  };

  const confirmCancel = () =>
    confirm({ title: t('request.cancelTitle'), text: t('request.cancelText'), yes: t('request.cancel'), no: t('request.keep') }, () => void cancel());

  return (
    <SafeAreaView edges={['bottom']} className="flex-1 bg-background">
      <ScrollView contentContainerClassName="pb-8" showsVerticalScrollIndicator={false}>
        <ScreenHeader title={request ? requestTitle(request, lang, t) : t('request.title')} subtitle={request ? dateRange(request.start_date, request.end_date, lang) : null} />

        <View className="gap-4 px-5">
          {loading ? (
            <SurfaceCard className="gap-3">
              <Skeleton width={110} height={22} />
              <Skeleton height={16} />
              <Skeleton width="60%" height={16} />
            </SurfaceCard>
          ) : error || !request ? (
            <SurfaceCard>
              <ErrorState message={error ?? ''} onRetry={reload} />
            </SurfaceCard>
          ) : (
            <Animated.View entering={FadeIn.duration(200)} style={{ gap: 16 }}>
              <SurfaceCard className="gap-4">
                <View className="flex-row items-center justify-between">
                  <Pill text={t(`leave.status.${request.status}`)} tone={STATUS_TONE[request.status]} />
                  <Text className="text-sm text-muted-foreground">
                    {requestAmount(request, t)}
                  </Text>
                </View>
                <Answer request={request} />
              </SurfaceCard>

              <SurfaceCard className="gap-3">
                <Section icon={CalendarDays} title={t('request.dates')}>
                  {request.dates.map((date) => (
                    <View key={date.date} className="flex-row items-center justify-between py-1">
                      <Text className="text-foreground">
                        {shortDate(date.date, lang)}
                        {(date.part === 'am' || date.part === 'pm') && <Text className="text-muted-foreground">{` · ${t(date.part === 'am' ? 'newLeave.am' : 'newLeave.pm')}`}</Text>}
                      </Text>
                      {request.details ? (
                        <Text className="text-sm font-semibold text-foreground">{lateEarlyTime(request.details, t)}</Text>
                      ) : (
                        <Text className="text-xs" style={{ color: date.paid ? palette.green : palette.gray }}>
                          {t(date.paid ? 'request.paid' : 'request.unpaid')}
                        </Text>
                      )}
                    </View>
                  ))}
                </Section>

                {request.reason && (
                  <Section icon={MessageSquareText} title={t('request.reason')}>
                    <Text className="leading-6 text-foreground">{request.reason}</Text>
                  </Section>
                )}

                {request.attachments.length > 0 && (
                  <Section icon={Paperclip} title={t('request.files')}>
                    {request.attachments.map((file) => (
                      <Tap key={file.id} onPress={() => void Linking.openURL(photoUrl(file.url) ?? file.url)}>
                        <Text className="py-1 font-medium text-foreground underline" numberOfLines={1}>
                          {file.name}
                        </Text>
                      </Tap>
                    ))}
                  </Section>
                )}
              </SurfaceCard>

              {request.can.cancel && request.status === 'pending' && (
                <ActionButton text={t('request.cancel')} icon={XCircle} variant="secondary" destructive busy={cancelling} onPress={confirmCancel} />
              )}
              {request.status !== 'pending' && <ActionButton text={t('common.back')} variant="secondary" onPress={() => goBack('/leave')} />}
            </Animated.View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

/** Who has it now (waiting), or who answered and what they said. */
function Answer({ request }: { request: EmployeeRequest }) {
  const t = useT();

  if (request.status === 'pending') {
    return (
      <Line icon={Hourglass} label={t('request.waitingOn')}>
        {request.waiting_on?.name ?? t('request.anyApprover')}
      </Line>
    );
  }
  if (request.status === 'cancelled') {
    return (
      <Line icon={UserRound} label={t('request.cancelledBy')}>
        {request.cancelled_by?.name ?? '—'}
        {request.cancel_reason ? `\n${request.cancel_reason}` : ''}
      </Line>
    );
  }
  return (
    <View className="gap-3">
      <Line icon={UserRound} label={t('request.decidedBy')}>
        {request.decided_by?.name ?? '—'}
      </Line>
      {request.decision_notes && (
        <Line icon={MessageSquareText} label={t('request.note')}>
          {request.decision_notes}
        </Line>
      )}
    </View>
  );
}

function Line({ icon, label, children }: { icon: typeof Hourglass; label: string; children: React.ReactNode }) {
  return (
    <View className="flex-row gap-3">
      <View className="size-9 items-center justify-center rounded-[10px] bg-muted">
        <Icon as={icon} size={16} className="text-muted-foreground" />
      </View>
      <View className="flex-1 justify-center">
        <Text className="text-xs text-muted-foreground">{label}</Text>
        <Text className="font-semibold text-foreground">{children}</Text>
      </View>
    </View>
  );
}

function Section({ icon, title, children }: { icon: typeof Hourglass; title: string; children: React.ReactNode }) {
  return (
    <View className="gap-1.5 border-b border-border/70 pb-3 last:border-b-0">
      <View className="flex-row items-center gap-2">
        <Icon as={icon} size={15} className="text-muted-foreground" />
        <Text className="text-[13px] font-semibold text-muted-foreground">{title}</Text>
      </View>
      {children}
    </View>
  );
}
