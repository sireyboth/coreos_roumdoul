// Notifications: the newest 30 alerts by day, with filters (approved design "A. By day").
// Tapping one marks it read and opens its full message, with a button to what it's about.
// Phone push notifications need a server change (it sends browser push only today), so for now
// the app shows these when opened, with the count on Home's bell.
import { router, type Href } from 'expo-router';
import { Bell, BellOff, Cake, Check, CheckCheck, Clock, PencilLine, X, type LucideIcon } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { ActionButton } from '@/components/app/action-button';
import { Glass, useGlass } from '@/components/app/glass';
import { GlassBackdrop } from '@/components/app/glass-backdrop';
import { GlassChip } from '@/components/app/glass-chip';
import { Pill } from '@/components/app/pill';
import { HeaderButton, ScreenHeader } from '@/components/app/screen-header';
import { EmptyState, ErrorState, SkeletonList } from '@/components/app/states';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { clearCache, useLoad } from '@/hooks/use-load';
import { api, type Notification } from '@/lib/api';
import { useTone, type Tone } from '@/lib/brand';
import { useT, type TFunction } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import { addDays, localDay, todayYmd } from '@/lib/time';
import { cn } from '@/lib/utils';

const TOPICS = ['requests', 'attendance', 'birthdays'] as const;
type Topic = (typeof TOPICS)[number];
type Filter = 'all' | 'unread' | Topic;

const DAYS = ['today', 'yesterday', 'earlier'] as const;

export default function Notifications() {
  const palette = useTone();
  const t = useT();
  const { me } = useSession();
  const { data, error, loading, refreshing, refresh, reload, setData } = useLoad(api.notifications.list, 'notifications');
  const [filter, setFilter] = useState<Filter>('all');
  const [openId, setOpenId] = useState<number | null>(null);

  const all = data ?? [];
  const unread = all.filter((n) => !n.read_at).length;
  const has = (topic: Topic) => all.some((n) => topicOf(n) === topic);
  // A refresh can take away the last alert of the chosen topic, and its chip with it.
  const kept = filter === 'all' || filter === 'unread' || has(filter) ? filter : 'all';
  const shown = all.filter((n) => {
    if (kept === 'all') return true;
    // Opening an alert marks it read: keep it in "Unread" while it is open, or it would vanish.
    if (kept === 'unread') return !n.read_at || n.id === openId;
    return topicOf(n) === kept;
  });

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

  const toggle = (item: Notification) => {
    if (!item.read_at) markRead(item.id);
    setOpenId(openId === item.id ? null : item.id);
  };
  const choose = (next: Filter) => {
    setFilter(next);
    setOpenId(null);
  };

  return (
    <View className="flex-1 bg-background">
      <GlassBackdrop />
      <ScrollView
        contentContainerClassName="pb-10"
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} tintColor={palette.accent} colors={[palette.accent]} onRefresh={refresh} />}>
        <ScreenHeader
          title={t('notifications.title')}
          subtitle={unread > 0 ? t('home.unread', { n: unread }) : null}
          right={unread > 0 ? <HeaderButton label={t('notifications.markAll')} onPress={markAll} icon={<Icon as={CheckCheck} size={19} className="text-foreground" />} /> : undefined}
        />

        <View className="gap-3.5 px-4">
          {loading ? (
            <SkeletonList rows={6} height={68} />
          ) : !data ? (
            <ErrorState message={error ?? ''} onRetry={reload} />
          ) : all.length === 0 ? (
            <EmptyState icon={BellOff} title={t('notifications.empty')} text={t('notifications.emptyText')} />
          ) : (
            <>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} className="-mx-4" contentContainerClassName="gap-2 px-4">
                <GlassChip text={t('notifications.all')} on={kept === 'all'} onPress={() => choose('all')} />
                <GlassChip text={unread > 0 ? t('notifications.unreadCount', { n: unread }) : t('notifications.unread')} on={kept === 'unread'} onPress={() => choose('unread')} />
                {TOPICS.filter(has).map((topic) => (
                  <GlassChip key={topic} text={t(`notifications.${topic}`)} on={kept === topic} onPress={() => choose(topic)} />
                ))}
              </ScrollView>

              {shown.length === 0 && <EmptyState icon={BellOff} title={t('notifications.empty')} text={t('notifications.emptyText')} />}
              {DAYS.map((day) => {
                const items = shown.filter((n) => dayOf(n) === day);
                if (items.length === 0) return null;
                return (
                  <View key={day} className="gap-2">
                    <Text className="px-1.5 text-sm font-semibold text-foreground">{t(day === 'today' ? 'common.today' : `notifications.${day}`)}</Text>
                    <Glass radius={24} style={{ paddingHorizontal: 14, paddingVertical: 2 }}>
                      {items.map((item, i) => (
                        <Row key={item.id} item={item} first={i === 0} open={item.id === openId} target={targetOf(item, me?.employee?.id)} onPress={() => toggle(item)} />
                      ))}
                    </Glass>
                  </View>
                );
              })}
            </>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

function Row({ item, first, open, target, onPress }: { item: Notification; first: boolean; open: boolean; target: Target | null; onPress: () => void }) {
  const palette = useTone();
  const glass = useGlass();
  const t = useT();
  const fresh = !item.read_at;
  const { icon, tone } = lookOf(item);
  const title = plain(item.data.title);
  const body = plain(item.data.body ?? '');
  const when = timeAgo(item.created_at, t);

  return (
    <View style={first ? undefined : { borderTopWidth: 1, borderColor: glass.border }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[fresh && t('notifications.unread'), title, body, when].filter(Boolean).join(', ')}
        accessibilityState={{ expanded: open }}
        onPress={onPress}
        className="flex-row items-center gap-3 py-3 active:opacity-60">
        <View className="size-10 items-center justify-center rounded-[13px]" style={{ backgroundColor: `${palette[tone]}24` }}>
          <Icon as={icon} size={19} strokeWidth={2.1} color={palette[tone]} />
        </View>
        <View className="min-w-0 flex-1">
          <Text className={cn('text-[15px] text-foreground', fresh ? 'font-semibold' : 'font-medium')} numberOfLines={open ? undefined : 2}>
            {title}
          </Text>
          {/* Open, the whole message is below instead. */}
          {!!body && !open && (
            <Text className="text-[13px]" style={{ color: glass.muted }} numberOfLines={1}>
              {body}
            </Text>
          )}
        </View>
        <View className="items-end gap-1.5">
          <Text className="text-xs" style={{ color: glass.muted }}>
            {when}
          </Text>
          {fresh && <View className="size-2 rounded-full" style={{ backgroundColor: palette.accent }} />}
        </View>
      </Pressable>
      {open && (
        <Animated.View entering={FadeIn.duration(220)} style={{ paddingLeft: 52, paddingBottom: 14, gap: 12 }}>
          {!!body && <Text className="text-sm leading-[21px] text-foreground">{body}</Text>}
          {item.resolution === 'approved' && <Pill text={t('notifications.approved')} tone="green" />}
          {item.resolution === 'rejected' && <Pill text={t('notifications.rejected')} tone="red" />}
          {target && <ActionButton compact text={t(target.label)} onPress={() => router.navigate(target.href)} />}
        </Animated.View>
      )}
    </View>
  );
}

// ── What an alert is about ─────────────────────────────────────────

function topicOf({ type }: Notification): Topic | null {
  if (type.startsWith('request.')) return 'requests';
  if (type.startsWith('attendance.')) return 'attendance';
  return type === 'birthday' ? 'birthdays' : null;
}

function lookOf({ type, data }: Notification): { icon: LucideIcon; tone: Tone } {
  if (type === 'birthday') return { icon: Cake, tone: 'violet' };
  if (type === 'attendance.late_warning') return { icon: Clock, tone: 'amber' };
  // The answer itself is only in the title: "Leave approved", "Correction rejected".
  if (type.endsWith('_decided')) return /rejected/i.test(data.title) ? { icon: X, tone: 'red' } : { icon: Check, tone: 'green' };
  if (type.endsWith('_cancelled')) return { icon: X, tone: 'gray' };
  if (type.endsWith('_changed') && type.startsWith('request.')) return { icon: PencilLine, tone: 'blue' };
  if (type.endsWith('_requested')) return { icon: Clock, tone: 'accent' };
  return { icon: Bell, tone: 'gray' };
}

type Target = { label: 'notifications.seeRequest' | 'notifications.seeCorrection' | 'notifications.seeAttendance' | 'notifications.seeBirthdays'; href: Href };

/**
 * The app screen for an alert, or null. A request alert opens that request: your own, or one
 * from your team that waits on you (Approve / Reject are there). Other alerts about someone
 * else's attendance have no screen here (managers use the web app for those).
 */
function targetOf({ type, data }: Notification, myEmployeeId: number | undefined): Target | null {
  if (type === 'birthday') return { label: 'notifications.seeBirthdays', href: '/birthdays' };
  if (type.startsWith('request.') && data.request_id) {
    return { label: 'notifications.seeRequest', href: { pathname: '/request/[id]', params: { id: String(data.request_id) } } };
  }
  const aboutMe = myEmployeeId !== undefined && (data.employee_id === undefined || data.employee_id === myEmployeeId);
  if (!aboutMe) return null;
  if (type.startsWith('request.')) return { label: 'notifications.seeRequest', href: '/leave' };
  if (type === 'attendance.late_warning') return { label: 'notifications.seeAttendance', href: '/attendance' };
  if (type === 'attendance.correction_decided' || type === 'attendance.correction_cancelled') return { label: 'notifications.seeCorrection', href: '/fix-scan' };
  return null;
}

// ── Words and dates ────────────────────────────────────────────────

/** By the phone's own days, not by hours: last night is "Yesterday" this morning. */
function dayOf(item: Notification): (typeof DAYS)[number] {
  const day = localDay(item.created_at);
  const today = todayYmd();
  if (day >= today) return 'today';
  return day === addDays(today, -1) ? 'yesterday' : 'earlier';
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
