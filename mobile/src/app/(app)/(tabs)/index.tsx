// Home: a wallet of three cards (today, leave, pay), shortcut tiles you can move, and this
// week. Everything sits on soft colours, so the glass has something to shine through.
//
// To add a card: a new file in components/home/ like leave-card.tsx, then add it to `cards`.
// To add a shortcut: one entry in `shortcuts`, once the screen it opens exists.
import { router, useFocusEffect } from 'expo-router';
import { Bell, Cake, CalendarDays, CalendarPlus, Clock3, FileText, History, IdCard, ScanLine, UserRound, UsersRound } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, RefreshControl, View } from 'react-native';
import Animated, { useAnimatedRef } from 'react-native-reanimated';

import { Avatar } from '@/components/app/avatar';
import { CardWallet } from '@/components/app/card-wallet';
import { Glass, useGlass } from '@/components/app/glass';
import { GlassBackdrop } from '@/components/app/glass-backdrop';
import { GlassTiles, type GlassTile } from '@/components/app/glass-tiles';
import { RibbonWeek, WeekdayRow } from '@/components/app/month-grid';
import { HeaderButton, SafeTop } from '@/components/app/screen-header';
import { Skeleton } from '@/components/app/states';
import { useTabBarSpace } from '@/components/app/tab-bar';
import { Tap } from '@/components/app/tap';
import { WaitingBanner } from '@/components/app/waiting-banner';
import { useLeaveCard } from '@/components/home/leave-card';
import { usePayCard } from '@/components/home/pay-card';
import { useTodayCard } from '@/components/home/today-card';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { useCalendar } from '@/hooks/use-calendar';
import { useLoad, useReloadOnFocus } from '@/hooks/use-load';
import { useTileOrder } from '@/hooks/use-tile-order';
import { api, usableOf } from '@/lib/api';
import { useTone } from '@/lib/brand';
import { useLang, useT, type TFunction } from '@/lib/i18n';
import { setBadge } from '@/lib/push';
import { useSession } from '@/lib/session';
import { useColors } from '@/lib/theme';
import { addDays, formatDays, hoursMinutes, monthOf, shortDate, startOfWeek, todayYmd } from '@/lib/time';

/** The company has no payroll: nothing to ask the server for. */
const noPay = async () => null;

export default function Home() {
  const palette = useTone();
  const colors = useColors();
  const glass = useGlass();
  const { me, recheck } = useSession();
  const t = useT();
  const lang = useLang();
  const bottomSpace = useTabBarSpace();
  const scrollRef = useAnimatedRef<Animated.ScrollView>();
  const [editing, setEditing] = useState(false);

  const hasPay = me?.modules?.payroll === true;
  // The server asks for this permission on all three people screens; staff have it unless the company took it away.
  const seesPeople = me?.permissions.includes('employees.view') === true;
  const today = useLoad(api.attendance.today, 'today');
  const unread = useLoad(api.notifications.unreadCount, 'unread');
  const balances = useLoad(api.leave.balances, 'balances');
  const pay = useLoad(hasPay ? api.myPay.get : noPay, hasPay ? 'pay' : 'pay:none');
  const lateEarly = useLoad(api.requests.lateEarlySettings, 'late-early-settings');
  // Team requests waiting on me (0 for anyone who approves nothing).
  const waiting = useLoad(api.requests.waitingCount, 'waiting-count');
  const weekStart = startOfWeek(today.data?.date ?? todayYmd());
  const week = useCalendar([monthOf(weekStart), monthOf(addDays(weekStart, 6))]);

  // Pull to refresh: everything on the page at once.
  const refreshAll = () => {
    // Permissions, modules and the late/early setting decide which tiles show: an admin may have changed them.
    recheck();
    lateEarly.reload();
    today.refresh();
    unread.reload();
    balances.reload();
    pay.reload();
    week.reload();
    waiting.reload();
  };
  // Back from the scanner or another tab: quietly load what may have changed.
  const { reload: reloadToday } = today;
  const { reload: reloadUnread } = unread;
  const { reload: reloadBalances } = balances;
  const { reload: reloadWeek } = week;
  const { reload: reloadWaiting } = waiting;
  const { reload: reloadLateEarly } = lateEarly;
  const quietReload = useCallback(() => {
    recheck();
    reloadLateEarly();
    reloadToday();
    reloadUnread();
    reloadBalances();
    reloadWeek();
    reloadWaiting();
  }, [recheck, reloadLateEarly, reloadToday, reloadUnread, reloadBalances, reloadWeek, reloadWaiting]);
  useReloadOnFocus(quietReload);
  // Leaving Home ends moving tiles, like pressing Done.
  useFocusEffect(useCallback(() => () => setEditing(false), []));

  const todayCard = useTodayCard(today.data, today.error);
  const leaveCard = useLeaveCard(balances.data, balances.loading);
  const payCard = usePayCard(pay);
  // From back to front: today starts open.
  const cards = [...(hasPay ? [payCard] : []), leaveCard, todayCard];

  const todayDate = week.today ?? today.data?.date ?? todayYmd();
  const weekDates = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  // null until the days are here: "0:00 worked" would be wrong.
  const weekWorked = week.loading ? null : t('home.weekWorked', { time: hoursMinutes(weekDates.reduce((sum, ymd) => sum + (week.days.get(ymd)?.worked_minutes ?? 0), 0)) });
  const present = week.months?.find((month) => month.month === monthOf(todayDate))?.summary.present;
  const annual = balances.data?.balances[0];
  const unreadCount = unread.data?.count ?? 0;
  const knownUnread = unread.data?.count;
  useEffect(() => {
    if (knownUnread !== undefined) setBadge(knownUnread);
  }, [knownUnread]);

  const shortcuts: GlassTile[] = [
    { key: 'attendance', icon: History, title: t('home.myAttendance'), sub: week.loading ? null : present === undefined ? '-' : t('home.daysPresent', { n: present }), onPress: () => router.push('/attendance') },
    { key: 'calendar', icon: CalendarDays, title: t('home.calendar'), sub: weekWorked, onPress: () => router.navigate('/calendar') },
    { key: 'request-leave', icon: CalendarPlus, title: t('home.requestLeave'), sub: balances.loading ? null : annual ? t('home.leaveLeft', { n: formatDays(usableOf(annual)) }) : '-', onPress: () => router.push('/leave-new') },
    { key: 'fix-scan', icon: ScanLine, title: t('fixScan.title'), sub: t('home.fixScanSub'), onPress: () => router.push('/fix-scan') },
    // Not for a company that turned these requests off.
    ...(lateEarly.data?.is_active === false
      ? []
      : [{ key: 'late-early', icon: Clock3, title: t('lateEarly.title'), sub: t('home.lateEarlySub'), onPress: () => router.push('/late-early') }]),
    { key: 'requests', icon: FileText, title: t('home.myRequests'), sub: t('home.myRequestsSub'), onPress: () => router.navigate('/leave') },
    ...(seesPeople ? [{ key: 'colleagues', icon: UsersRound, title: t('colleagues.title'), sub: t('home.colleaguesSub'), onPress: () => router.push('/colleagues') }] : []),
    ...(seesPeople && me?.modules?.id_cards ? [{ key: 'id-card', icon: IdCard, title: t('idCard.title'), sub: t('home.idCardSub'), onPress: () => router.push('/id-card') }] : []),
    ...(seesPeople && me?.modules?.birthdays ? [{ key: 'birthdays', icon: Cake, title: t('birthdays.title'), sub: t('home.birthdaysSub'), onPress: () => router.push('/birthdays') }] : []),
    { key: 'notifications', icon: Bell, title: t('home.notifications'), sub: unread.loading ? null : unreadCount > 0 ? t('home.unread', { n: unreadCount }) : t('home.noUnread'), onPress: () => router.push('/notifications') },
    { key: 'profile', icon: UserRound, title: t('home.myProfile'), sub: t('home.myProfileSub'), onPress: () => router.navigate('/profile') },
  ];
  const [order, setOrder] = useTileOrder(me?.user.id, shortcuts.map((tile) => tile.key));
  const tiles = order.flatMap((key) => shortcuts.find((tile) => tile.key === key) ?? []);

  if (!me) return null;
  const name = me.employee?.nickname || me.employee?.name || me.user.name;

  return (
    <View className="flex-1 bg-background">
      <GlassBackdrop />
      <Animated.ScrollView
        ref={scrollRef}
        contentContainerStyle={{ paddingBottom: bottomSpace }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={today.refreshing} tintColor={colors.mutedForeground} colors={[palette.accent]} onRefresh={refreshAll} />}>
        <SafeTop>
          <View className="flex-row items-end gap-3">
            <View className="min-w-0 flex-1">
              <Text className="text-[13px]" style={{ color: glass.muted }} numberOfLines={1}>
                {`${greeting(t)} · ${shortDate(todayDate, lang)}`}
              </Text>
              <Text className="text-[30px] font-bold leading-9 tracking-tight text-foreground" numberOfLines={1}>
                {name}
              </Text>
            </View>
            {editing ? (
              <Tap onPress={() => setEditing(false)} scaleTo={0.94} accessibilityLabel={t('common.done')}>
                <Glass radius={20} style={{ height: 40, paddingHorizontal: 18, justifyContent: 'center' }}>
                  <Text className="text-[15px] font-semibold text-foreground">{t('common.done')}</Text>
                </Glass>
              </Tap>
            ) : (
              <>
                <HeaderButton
                  label={t('home.notifications')}
                  onPress={() => router.push('/notifications')}
                  icon={<Icon as={Bell} size={19} strokeWidth={1.9} className="text-foreground" />}
                  badge={unreadCount}
                  style={{ backgroundColor: glass.fill, borderColor: glass.border }}
                />
                <Tap onPress={() => router.navigate('/profile')} scaleTo={0.94} accessibilityLabel={name}>
                  <Avatar name={name} photo={me.employee?.photo_url} size={40} />
                </Tap>
              </>
            )}
          </View>
        </SafeTop>

        <View className="gap-3.5 px-4">
          <WaitingBanner count={waiting.data?.count ?? 0} />
          <CardWallet cards={cards} />
          <GlassTiles tiles={tiles} onReorder={setOrder} editing={editing} onEdit={() => setEditing(true)} onEditEnd={() => setEditing(false)} scrollRef={scrollRef} />
          <Glass radius={24} style={{ paddingHorizontal: 10, paddingTop: 14, paddingBottom: 10, gap: 8 }}>
            <Pressable accessibilityRole="button" onPress={() => router.navigate('/calendar')} className="flex-row items-baseline justify-between px-2 active:opacity-60">
              <Text className="text-[15px] font-semibold text-foreground">{t('home.thisWeek')}</Text>
              {weekWorked === null ? (
                <Skeleton width={84} height={12} radius={6} />
              ) : (
                <Text className="text-[13px]" style={{ color: glass.muted }}>
                  {weekWorked}
                </Text>
              )}
            </Pressable>
            <View>
              <WeekdayRow />
              <RibbonWeek
                dates={weekDates}
                today={todayDate}
                days={week.days}
                onPress={(date) => router.navigate({ pathname: '/calendar', params: { date } })}
              />
            </View>
          </Glass>
        </View>
      </Animated.ScrollView>
    </View>
  );
}

/** By the phone's clock: before 12 morning, before 17 afternoon, then evening. */
function greeting(t: TFunction) {
  const hour = new Date().getHours();
  return t(hour < 12 ? 'home.morning' : hour < 17 ? 'home.afternoon' : 'home.evening');
}
