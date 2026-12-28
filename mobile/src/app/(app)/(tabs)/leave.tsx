// Leave: your requests as a timeline (approved design "2. Timeline").
//   - Three counts: waiting, approved, and leave days taken this year.
//   - Filter by leave type.
//   - Every request on a line down the page, grouped by month, with a coloured dot for its
//     status (clock waiting, check approved, cross rejected, dash cancelled), who answered,
//     and the approver's note. Tap one for its details in a sheet, and from there the full
//     request page (each day, files, cancel).
import { router } from 'expo-router';
import { CalendarHeart, Check, Clock, MessageSquareText, Minus, Paperclip, Plus, X } from 'lucide-react-native';
import { useCallback, useMemo, useState } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ActionButton } from '@/components/app/action-button';
import { BottomSheet } from '@/components/app/bottom-sheet';
import { Pill } from '@/components/app/pill';
import { SafeTop } from '@/components/app/screen-header';
import { useTabBarSpace } from '@/components/app/tab-bar';
import { EmptyState, ErrorState, Skeleton, SkeletonList } from '@/components/app/states';
import { Tap } from '@/components/app/tap';
import { WaitingBanner } from '@/components/app/waiting-banner';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { useLoad, useReloadOnFocus } from '@/hooks/use-load';
import { api, type EmployeeRequest, type RequestStatus } from '@/lib/api';
import { type Tone, useTone } from '@/lib/brand';
import { lateEarlyOf, lateEarlyTime, requestAmount, requestTitle, STATUS_TONE } from '@/lib/day';
import { useLang, useT } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import { dateRange, formatDays, localDay, monthLabel, monthOf, shortDate } from '@/lib/time';
import { cn } from '@/lib/utils';

/** Leave types get colours in the order the server lists them; late/early requests are blue. */
const TYPE_TONES: Tone[] = ['accent', 'red', 'violet', 'amber', 'green'];

const STATUS_ICON: Record<RequestStatus, typeof Check> = { pending: Clock, approved: Check, rejected: X, cancelled: Minus };

/** A filter chip's key: a leave type's id, or 'late' for late/early requests. */
const keyOf = (request: EmployeeRequest) => (request.leave_type ? String(request.leave_type.id) : 'late');

export default function Leave() {
  const bottomSpace = useTabBarSpace();
  const palette = useTone();
  const t = useT();
  const lang = useLang();
  const { me } = useSession();
  const requests = useLoad(api.requests.mine, 'requests');
  const types = useLoad(api.leave.types, 'leave-types');
  // Requests from my team waiting on me (0 for anyone who approves nothing).
  const waiting = useLoad(api.requests.waitingCount, 'waiting-count');
  const [filter, setFilter] = useState<string>('all');
  const [openId, setOpenId] = useState<number | null>(null);

  const { reload: reloadRequests } = requests;
  const { reload: reloadWaiting } = waiting;
  // Back from the leave form or a request: show the new state.
  useReloadOnFocus(
    useCallback(() => {
      reloadRequests();
      reloadWaiting();
    }, [reloadRequests, reloadWaiting]),
  );
  const waitingCount = waiting.data?.count ?? 0;

  const all = useMemo(() => requests.data ?? [], [requests.data]);
  const toneOf = useCallback(
    (request: EmployeeRequest): Tone => {
      if (!request.leave_type) return 'blue';
      const index = (types.data ?? []).findIndex((type) => type.id === request.leave_type?.id);
      return TYPE_TONES[Math.max(0, index) % TYPE_TONES.length];
    },
    [types.data],
  );

  // One chip per kind of request you actually have, in the order of the first one of each.
  const chips = useMemo(() => {
    const seen = new Map<string, EmployeeRequest>();
    for (const request of all) if (!seen.has(keyOf(request))) seen.set(keyOf(request), request);
    return [...seen.entries()].map(([key, request]) => ({ key, request }));
  }, [all]);

  const shown = filter === 'all' ? all : all.filter((request) => keyOf(request) === filter);
  const open = all.find((request) => request.id === openId) ?? null;

  // Leave days taken this year: approved leave (not late/early) starting this year.
  const year = String(new Date().getFullYear());
  const taken = all
    .filter((request) => request.leave_type && request.status === 'approved' && request.start_date.startsWith(year))
    .reduce((sum, request) => sum + request.days, 0);

  return (
    <SafeAreaView edges={[]} className="flex-1 bg-background">
      <ScrollView
        contentContainerStyle={{ paddingBottom: bottomSpace }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={requests.refreshing}
            tintColor={palette.accent}
            colors={[palette.accent]}
            onRefresh={() => {
              requests.refresh();
              waiting.reload();
            }}
          />
        }>
        <SafeTop>
          <View className="flex-row items-end gap-3">
            <View className="min-w-0 flex-1">
              <Text className="text-[13px] text-muted-foreground">{t('leave.title')}</Text>
              <Text className="text-[30px] font-bold leading-9 tracking-tight text-foreground">{t('leave.myRequests')}</Text>
            </View>
            {me?.employee && (
              <Tap onPress={() => router.push('/leave-new')} accessibilityRole="button" accessibilityLabel={t('leave.request')}>
                <View className="size-11 items-center justify-center rounded-full bg-primary">
                  <Icon as={Plus} size={20} className="text-primary-foreground" strokeWidth={2.4} />
                </View>
              </Tap>
            )}
          </View>
        </SafeTop>

        <View className="-mt-2 gap-3 px-4">
          <WaitingBanner count={waitingCount} />
          {!me?.employee ? (
            <View className="rounded-3xl bg-card">
              <EmptyState icon={CalendarHeart} title={t('common.noEmployeeTitle')} text={t('common.noEmployeeText')} />
            </View>
          ) : requests.loading ? (
            <>
              <View className="flex-row gap-2">
                {[0, 1, 2].map((i) => (
                  <View key={i} className="flex-1">
                    <Skeleton height={76} radius={20} />
                  </View>
                ))}
              </View>
              <SkeletonList rows={4} height={96} />
            </>
          ) : requests.error ? (
            <View className="rounded-3xl bg-card">
              <ErrorState message={requests.error} onRetry={requests.reload} />
            </View>
          ) : all.length === 0 ? (
            <View className="rounded-3xl bg-card">
              <EmptyState
                icon={CalendarHeart}
                title={t('leave.empty')}
                text={t('leave.emptyText')}
                action={<ActionButton text={t('leave.request')} icon={Plus} onPress={() => router.push('/leave-new')} compact />}
              />
            </View>
          ) : (
            <Animated.View entering={FadeIn.duration(200)} style={{ gap: 12 }}>
              {/* The three counts */}
              <View className="flex-row gap-2">
                <Stat value={String(all.filter((r) => r.status === 'pending').length)} label={t('leave.statWaiting')} tone="amber" />
                <Stat value={String(all.filter((r) => r.status === 'approved').length)} label={t('leave.statApproved')} tone="green" />
                <Stat value={formatDays(taken)} label={t('leave.statTaken')} tone="accent" />
              </View>

              {/* Filter by leave type */}
              {chips.length > 1 && (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2" className="-mx-4" contentContainerStyle={{ paddingHorizontal: 16 }}>
                  <TypeChip text={t('leave.allTypes')} on={filter === 'all'} onPress={() => setFilter('all')} />
                  {chips.map(({ key, request }) => (
                    <TypeChip key={key} text={requestTitle(request, lang, t)} color={palette[toneOf(request)]} on={filter === key} onPress={() => setFilter(key)} />
                  ))}
                </ScrollView>
              )}

              {/* The timeline */}
              <View>
                {shown.map((request, i) => {
                  const month = monthOf(request.start_date);
                  const newMonth = i === 0 || monthOf(shown[i - 1].start_date) !== month;
                  return (
                    <View key={request.id}>
                      {newMonth && <MonthMark label={monthLabel(month, lang)} />}
                      <TimelineItem request={request} tone={toneOf(request)} onPress={() => setOpenId(request.id)} />
                    </View>
                  );
                })}
              </View>
            </Animated.View>
          )}
        </View>
      </ScrollView>

      <BottomSheet open={!!open} onClose={() => setOpenId(null)}>
        {open && <RequestSheet request={open} tone={toneOf(open)} onClose={() => setOpenId(null)} />}
      </BottomSheet>
    </SafeAreaView>
  );
}

function Stat({ value, label, tone }: { value: string; label: string; tone: Tone }) {
  const palette = useTone();
  return (
    <View className="flex-1 rounded-[20px] p-3" style={{ backgroundColor: `${palette[tone]}1F` }}>
      <Text className="text-[26px] font-extrabold tracking-tight" style={{ color: palette[tone] }}>
        {value}
      </Text>
      <Text className="text-xs font-medium text-muted-foreground" numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

function TypeChip({ text, color, on, onPress }: { text: string; color?: string; on: boolean; onPress: () => void }) {
  return (
    <Tap onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }}>
      <View className={cn('h-9 flex-row items-center gap-1.5 rounded-full px-3.5', on ? 'bg-foreground' : 'border border-border bg-card')}>
        {color && <View className="size-2 rounded-full" style={{ backgroundColor: color }} />}
        <Text className={cn('text-[13px] font-semibold', on ? 'text-background' : 'text-foreground')}>{text}</Text>
      </View>
    </Tap>
  );
}

/** A month heading on the line: a hollow dot and the month. */
function MonthMark({ label }: { label: string }) {
  return (
    <View className="flex-row items-center gap-3.5 pb-2.5 pt-1.5">
      <View className="w-7 items-center">
        <View className="size-2.5 rounded-full border-2 border-border bg-background" />
      </View>
      <Text className="text-[13px] font-bold text-muted-foreground">{label}</Text>
    </View>
  );
}

/** Who answered and when, in the status colour; "Waiting on …" while it waits. */
function answerLine(request: EmployeeRequest, t: ReturnType<typeof useT>, lang: ReturnType<typeof useLang>) {
  const on = request.decided_at ? ` · ${shortDate(localDay(request.decided_at), lang)}` : '';
  switch (request.status) {
    case 'pending':
      return request.waiting_on ? t('leave.reviewing', { name: request.waiting_on.name }) : t('leave.reviewingAny');
    case 'approved':
      return t('leave.approvedBy', { name: request.decided_by?.name ?? '—' }) + on;
    case 'rejected':
      return t('leave.rejectedBy', { name: request.decided_by?.name ?? '—' }) + on;
    default:
      return t('leave.cancelledBy', { name: request.cancelled_by?.name ?? '—' });
  }
}

/** One request on the timeline: its status dot on the line, and a card beside it. */
function TimelineItem({ request, tone, onPress }: { request: EmployeeRequest; tone: Tone; onPress: () => void }) {
  const palette = useTone();
  const t = useT();
  const lang = useLang();
  const statusColor = palette[STATUS_TONE[request.status]];
  const typeColor = palette[tone];
  const asked = lateEarlyOf(request);

  return (
    <View className="flex-row gap-3.5">
      <View className="w-7 items-center">
        {/* The ring in the page colour cuts the line around the dot. */}
        <View className="items-center justify-center rounded-full border-4 border-background" style={{ backgroundColor: statusColor, width: 30, height: 30 }}>
          <Icon as={STATUS_ICON[request.status]} size={13} color="#fff" strokeWidth={3} />
        </View>
        <View className="w-0.5 flex-1 bg-border" />
      </View>
      <Tap onPress={onPress} accessibilityRole="button" style={{ flex: 1, marginBottom: 10 }} scaleTo={0.98}>
        <View className="gap-1.5 rounded-[20px] bg-card px-3.5 py-3" style={{ opacity: request.status === 'cancelled' ? 0.6 : 1 }}>
          <View className="flex-row items-center gap-2">
            <View className="h-4 w-1 rounded-full" style={{ backgroundColor: typeColor }} />
            <Text className="flex-1 text-[15px] font-bold text-foreground" numberOfLines={1}>
              {requestTitle(request, lang, t)}
            </Text>
            <Text className="text-[13px] font-bold" style={{ color: typeColor }}>
              {requestAmount(request, t)}
            </Text>
          </View>
          <Text className="text-[13px] text-muted-foreground">
            {dateRange(request.start_date, request.end_date, lang)}
            {asked ? ` · ${lateEarlyTime(asked, t)}` : ''}
          </Text>
          <Text className="text-xs font-semibold" style={{ color: statusColor }} numberOfLines={1}>
            {answerLine(request, t, lang)}
          </Text>
          {request.status === 'rejected' && request.decision_notes && (
            <View className="rounded-xl px-2.5 py-1.5" style={{ backgroundColor: `${palette.red}14` }}>
              <Text className="text-xs leading-4 text-foreground" numberOfLines={3}>{`"${request.decision_notes}"`}</Text>
            </View>
          )}
        </View>
      </Tap>
    </View>
  );
}

type Step = { title: string; when?: string; tone: Tone | 'todo'; icon: typeof Check };

/** A request's details in the sheet: reason, files, the answer's note, and its steps. */
function RequestSheet({ request, tone, onClose }: { request: EmployeeRequest; tone: Tone; onClose: () => void }) {
  const palette = useTone();
  const t = useT();
  const lang = useLang();
  const color = palette[tone];
  const on = (iso: string | null) => (iso ? shortDate(localDay(iso), lang) : undefined);

  const steps: Step[] = [{ title: t('leave.sent'), when: on(request.created_at), tone: 'green', icon: Check }];
  if (request.status === 'pending') {
    steps.push({ title: request.waiting_on ? t('leave.reviewing', { name: request.waiting_on.name }) : t('leave.reviewingAny'), tone: 'amber', icon: Clock });
    steps.push({ title: t('leave.answer'), when: t('leave.answerHint'), tone: 'todo', icon: Check });
  } else if (request.status === 'cancelled') {
    steps.push({ title: t('leave.cancelledBy', { name: request.cancelled_by?.name ?? '—' }), tone: 'gray', icon: Minus });
  } else {
    const by = request.decided_by?.name ?? '—';
    steps.push({
      title: t(request.status === 'approved' ? 'leave.approvedBy' : 'leave.rejectedBy', { name: by }),
      when: on(request.decided_at),
      tone: request.status === 'approved' ? 'green' : 'red',
      icon: request.status === 'approved' ? Check : X,
    });
  }
  const note = request.status === 'cancelled' ? request.cancel_reason : request.decision_notes;
  const noteBy = request.status === 'cancelled' ? request.cancelled_by?.name : request.decided_by?.name;
  const noteTone = request.status === 'rejected' ? palette.red : palette.gray;

  return (
    <View className="gap-4">
      <View className="flex-row items-center gap-3">
        <View className="h-[52px] w-12 items-center justify-center rounded-2xl" style={{ backgroundColor: `${color}1F` }}>
          <Text className="text-lg font-bold leading-5" style={{ color }}>
            {Number(request.start_date.slice(8, 10))}
          </Text>
          <Text className="text-[10px] font-bold uppercase" style={{ color }}>
            {shortDate(request.start_date, lang).split(' ').slice(2).join(' ')}
          </Text>
        </View>
        <View className="min-w-0 flex-1">
          <Text className="text-lg font-bold text-foreground" numberOfLines={1}>
            {requestTitle(request, lang, t)}
          </Text>
          <Text className="text-[13px] text-muted-foreground">{`${dateRange(request.start_date, request.end_date, lang)} · ${requestAmount(request, t)}`}</Text>
        </View>
        <Pill text={t(`leave.status.${request.status}`)} tone={STATUS_TONE[request.status]} />
      </View>

      {request.reason && (
        <View className="flex-row gap-2.5">
          <Icon as={MessageSquareText} size={16} className="mt-0.5 text-muted-foreground" />
          <Text className="flex-1 text-sm text-foreground">{request.reason}</Text>
        </View>
      )}
      {request.attachments.length > 0 && (
        <View className="flex-row items-center gap-2.5">
          <Icon as={Paperclip} size={16} className="text-muted-foreground" />
          <Text className="flex-1 text-sm font-semibold text-primary" numberOfLines={1}>
            {request.attachments.map((file) => file.name).join(', ')}
          </Text>
        </View>
      )}
      {note && (
        <View className="gap-0.5 rounded-2xl px-3.5 py-2.5" style={{ backgroundColor: `${noteTone}14` }}>
          <Text className="text-xs font-bold" style={{ color: noteTone }}>
            {t('leave.noteFrom', { name: noteBy ?? '—' })}
          </Text>
          <Text className="text-sm leading-5 text-foreground">{note}</Text>
        </View>
      )}

      <View>
        {steps.map((step, i) => {
          const stepColor = step.tone === 'todo' ? palette.gray : palette[step.tone];
          const filled = step.tone !== 'todo' && step.tone !== 'amber';
          return (
            <View key={i} className="flex-row gap-3">
              <View className="items-center">
                <View
                  className="size-6 items-center justify-center rounded-full"
                  style={{ backgroundColor: filled ? stepColor : `${stepColor}26` }}>
                  <Icon as={step.icon} size={12} color={filled ? '#fff' : stepColor} strokeWidth={3} />
                </View>
                {i < steps.length - 1 && <View className="my-0.5 w-0.5 flex-1 rounded-full bg-border" style={{ minHeight: 10 }} />}
              </View>
              <View className={cn('flex-1 pt-0.5', i < steps.length - 1 && 'pb-3')}>
                <Text className="text-sm font-semibold" style={step.tone === 'green' ? undefined : { color: step.tone === 'todo' ? palette.gray : stepColor }}>
                  {step.title}
                </Text>
                {step.when && <Text className="text-xs text-muted-foreground">{step.when}</Text>}
              </View>
            </View>
          );
        })}
      </View>

      <View className="gap-2">
        <ActionButton
          text={t(request.status === 'pending' && request.can.cancel ? 'leave.detailsCancel' : 'leave.fullDetails')}
          variant="secondary"
          onPress={() => {
            onClose();
            router.push({ pathname: '/request/[id]', params: { id: String(request.id) } });
          }}
        />
        <ActionButton text={t('common.close')} onPress={onClose} />
      </View>
    </View>
  );
}
