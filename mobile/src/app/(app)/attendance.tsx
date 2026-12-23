// My attendance (approved drafts B + A combined): a month of hours to slide along with the chosen
// day under it, the month's totals, then every week with a bar per day. A total keeps only its
// kind of day in the weeks; tap a day there for its details, or to fix a missed scan.
// Data: GET /calendar?month= — the server only ever returns the signed-in person's own days.
import { router } from 'expo-router';
import { CalendarX2, ChevronLeft, ChevronRight, ScanLine } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { ActionButton } from '@/components/app/action-button';
import { DayClock } from '@/components/app/day-clock';
import { Glass, useGlass } from '@/components/app/glass';
import { GlassBackdrop } from '@/components/app/glass-backdrop';
import { MonthHours } from '@/components/app/month-hours';
import { Dot } from '@/components/app/pill';
import { ScreenHeader } from '@/components/app/screen-header';
import { ShiftBar } from '@/components/app/shift-bar';
import { EmptyState, ErrorState, Skeleton } from '@/components/app/states';
import { Tap } from '@/components/app/tap';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { useCalendar } from '@/hooks/use-calendar';
import { useReloadOnFocus } from '@/hooks/use-load';
import { useNow } from '@/hooks/use-now';
import type { CalendarDay } from '@/lib/api';
import { useTone, type Tone } from '@/lib/brand';
import { dayLook, firstAndLast, isOffDay, isWorkingNow, shiftHours } from '@/lib/day';
import { useLang, useT, type TFunction } from '@/lib/i18n';
import { clockLine, minutesSoFar, monthSpan } from '@/lib/shift-times';
import { addMonths, dayNumber, formatMinutes, longDate, monthLabel, monthName, monthOf, startOfWeek, todayYmd, weekdayShort } from '@/lib/time';
import { cn } from '@/lib/utils';

type Kind = 'late' | 'fix' | 'leave';

/** Which tile a day is counted in, if any. */
function kindOf(day: CalendarDay): Kind | null {
  if (day.attendance === 'incomplete' || day.attendance === 'absent') return 'fix';
  if (day.attendance === 'late' || (day.attendance === 'present' && day.early_leave_minutes)) return 'late';
  return day.type === 'leave' && !day.attendance ? 'leave' : null;
}

export default function MyAttendance() {
  const palette = useTone();
  const t = useT();
  const lang = useLang();
  const [month, setMonth] = useState(() => monthOf(todayYmd()));
  const [chosen, setChosen] = useState<string | null>(null);
  const [filter, setFilter] = useState<Kind | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const clock = useNow(15000);
  const now = clock.getHours() * 60 + clock.getMinutes();
  const { months, today, loading, error, refreshing, refresh, reload } = useCalendar([month]);
  useReloadOnFocus(reload); // e.g. back from Fix a scan
  const data = months?.[0] ?? null;
  const todayDate = today ?? todayYmd();
  const isCurrent = month >= monthOf(todayDate);
  // Fix a scan takes this month and last; older ones are usually closed for payroll.
  const canFix = month >= addMonths(monthOf(todayDate), -1);

  const days = data?.days ?? [];
  // Days that have started and hold something, for the totals.
  const past = days.filter((day) => day.date <= todayDate && (day.type !== 'none' || (day.scans?.length ?? 0) > 0));
  // Opens on today; an older month opens on its last day with something in it.
  const day = days.find((d) => d.date === chosen) ?? past.at(-1);

  const of = (kind: Kind) => past.filter((d) => kindOf(d) === kind);
  const lateMinutes = of('late').reduce((sum, d) => sum + (d.late_minutes ?? 0) + (d.early_leave_minutes ?? 0), 0);
  // Once the last day of a kind is fixed, its filter would leave an empty page.
  const kept = filter && of(filter).length > 0 ? filter : null;
  const total = (kind: Kind) => ({ value: dayCount(of(kind).length, t), on: kept === kind, off: of(kind).length === 0, onPress: () => setFilter(kept === kind ? null : kind) });
  const listed = kept ? of(kept) : past;
  const mondays = [...new Set(listed.map((d) => startOfWeek(d.date)))].reverse();
  const openDay = (date: string) => {
    setOpen(open === date ? null : date);
    setChosen(date); // the chart follows
  };

  const go = (by: number) => {
    setMonth((m) => addMonths(m, by));
    setChosen(null);
    setFilter(null);
    setOpen(null);
  };

  return (
    <View className="flex-1 bg-background">
      <GlassBackdrop />
      <ScrollView
        contentContainerClassName="pb-10"
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} tintColor={palette.accent} colors={[palette.accent]} onRefresh={refresh} />}>
        <ScreenHeader
          title={t('attendance.title')}
          subtitle={monthLabel(month, lang)}
          right={
            <View className="flex-row gap-2">
              <Arrow icon={ChevronLeft} label={t('attendance.monthBefore')} onPress={() => go(-1)} />
              <Arrow icon={ChevronRight} label={t('attendance.monthAfter')} onPress={() => go(1)} disabled={isCurrent} />
            </View>
          }
        />

        <View className="gap-3.5 px-4">
          {loading ? (
            <>
              <Skeleton height={274} radius={26} />
              <Skeleton height={156} radius={26} />
            </>
          ) : !data ? (
            <ErrorState message={error ?? ''} onRetry={reload} />
          ) : !day ? (
            <EmptyState icon={CalendarX2} title={t('attendance.empty')} />
          ) : (
            <>
              <ChartCard days={days} day={day} today={todayDate} now={now} onSelect={setChosen} />
              <DayCard days={days} day={day} today={todayDate} now={now} canFix={canFix} />
              <View className="flex-row gap-3">
                <Total tone="green" label={t('calendar.worked')} value={formatMinutes(data.summary.worked_minutes, lang)} note={t('attendance.presentDays', { n: data.summary.present })} />
                <Total tone="amber" label={t('lateEarly.title')} {...total('late')} note={t('attendance.minTotal', { n: lateMinutes })} />
              </View>
              <View className="flex-row gap-3">
                <Total tone="red" label={t(canFix ? 'attendance.toFix' : 'home.missed')} {...total('fix')} note={t('attendance.fixNote')} />
                <Total tone="blue" label={t('dayType.leave')} {...total('leave')} note={t('leave.status.approved')} />
              </View>
              {mondays.map((monday) => (
                <WeekCard key={monday} monday={monday} days={days} past={past} listed={listed} today={todayDate} now={now} open={open} canFix={canFix} onPress={openDay} />
              ))}
            </>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const dayCount = (n: number, t: TFunction) => (n === 1 ? t('common.day') : t('common.days', { n }));

/** A day's word and colour. More exact than the calendar's: which scan is missing, left early. */
function statusOf(day: CalendarDay, today: string, t: TFunction): { tone: Tone; label: string } {
  if (day.date === today && isWorkingNow(day)) return { tone: day.attendance === 'late' ? 'amber' : 'accent', label: t('attendance.working') };
  if (day.attendance === 'incomplete') {
    if (day.exceptions?.includes('missing_in')) return { tone: 'red', label: t('fixScan.noIn') };
    if (day.exceptions?.includes('missing_out')) return { tone: 'red', label: t('fixScan.noOut') };
  }
  if (day.attendance === 'present') return day.early_leave_minutes ? { tone: 'amber', label: t('lateEarly.titleEarly') } : { tone: 'green', label: t('common.onTime') };
  if (day.type === 'work' && !day.attendance) return { tone: 'gray', label: t('attendance.comingUp') };
  return dayLook(day, t);
}

/** "7 min late · Shift 08:00 – 17:00". The minutes already say late or early, so the word is left out. */
function notesOf(day: CalendarDay, today: string, t: TFunction): string {
  const late = day.late_minutes ? t('common.minLate', { n: day.late_minutes }) : null;
  const early = day.early_leave_minutes ? t('common.minEarly', { n: day.early_leave_minutes }) : null;
  const hours = shiftHours(day);
  return [late || early ? null : statusOf(day, today, t).label, late, early, hours && `${t('calendar.shift')} ${hours}`].filter(Boolean).join(' · ');
}

type CardProps = { days: CalendarDay[]; day: CalendarDay; today: string; now: number };

function ChartCard({ days, day, today, now, onSelect }: CardProps & { onSelect: (date: string) => void }) {
  const t = useT();
  const lang = useLang();
  const glass = useGlass();
  const palette = useTone();
  const status = statusOf(day, today, t);
  const minutes = day.date === today && isWorkingNow(day) ? minutesSoFar(day, now) : day.worked_minutes;
  // Without hours the big line says what the day is, and the pill would only repeat it.
  const planned = day.type === 'work' && !day.attendance ? shiftHours(day) : null;
  const big = minutes ? formatMinutes(minutes, lang) : (planned ?? status.label);

  return (
    <Glass radius={26} style={{ paddingHorizontal: 18, paddingTop: 16, paddingBottom: 14 }}>
      <View className="h-[76px] flex-row items-start gap-3">
        <View className="min-w-0 flex-1">
          <Text className="text-sm" style={{ color: glass.muted }} numberOfLines={1}>
            {longDate(day.date, lang)}
          </Text>
          <Text className="text-4xl font-bold leading-[50px] tracking-tighter text-foreground" style={{ fontVariant: ['tabular-nums'] }} numberOfLines={1} adjustsFontSizeToFit>
            {big}
          </Text>
        </View>
        {big !== status.label && (
          <View className="h-8 max-w-[45%] flex-row items-center gap-2 rounded-full px-3" style={{ backgroundColor: `${palette[status.tone]}3D` }}>
            <Dot tone={status.tone} size={8} />
            <Text className="shrink text-[13px] font-semibold text-foreground" numberOfLines={1}>
              {status.label}
            </Text>
          </View>
        )}
      </View>
      <MonthHours days={days} today={today} selected={day.date} now={now} onSelect={onSelect} />
      <Text aria-hidden className="mt-1 text-center text-[13px]" style={{ color: glass.muted }}>
        {t('attendance.slide')}
      </Text>
    </Glass>
  );
}

function DayCard({ days, day, today, now, canFix }: CardProps & { canFix: boolean }) {
  const t = useT();
  const lang = useLang();
  const glass = useGlass();
  const palette = useTone();
  const status = statusOf(day, today, t);
  const working = day.date === today && isWorkingNow(day);
  const { first, last } = firstAndLast(day);
  const scans = day.scans ?? [];
  const early = !day.late_minutes && !!day.early_leave_minutes;

  return (
    <Glass radius={26} style={{ paddingHorizontal: 18, paddingTop: 20, paddingBottom: 16 }}>
      <DayClock day={day} line={clockLine(days, day)} colour={palette[kindOf(day) === 'fix' ? 'green' : status.tone]} workingUntil={working ? now : null} />
      <View className="mt-3.5 flex-row gap-2.5">
        <Fact label={t('home.checkIn')} value={first} />
        <Fact label={t('home.checkOut')} value={last} />
        <Fact label={t(early ? 'lateEarly.titleEarly' : 'dayResult.late')} value={day.late_minutes || day.early_leave_minutes ? formatMinutes(day.late_minutes || day.early_leave_minutes || 0, lang) : null} />
      </View>
      {/* A day with a break has more than one IN and OUT. */}
      {scans.length > 2 && (
        <Text className="mt-2 text-[13px]" style={{ color: glass.muted, fontVariant: ['tabular-nums'] }}>
          {`${t('calendar.scans')}  ${scans.join('  ')}`}
        </Text>
      )}
      <Text className="mt-2 text-[13px]" style={{ color: glass.muted }}>
        {notesOf(day, today, t)}
      </Text>
      {canFix && kindOf(day) === 'fix' && (
        <View className="mt-3">
          <FixButton date={day.date} />
        </View>
      )}
    </Glass>
  );
}

type WeekProps = { monday: string; days: CalendarDay[]; past: CalendarDay[]; listed: CalendarDay[]; today: string; now: number; open: string | null; canFix: boolean; onPress: (date: string) => void };

function WeekCard({ monday, days, past, listed, today, now, open, canFix, onPress }: WeekProps) {
  const t = useT();
  const lang = useLang();
  const glass = useGlass();
  const inWeek = (day: CalendarDay) => startOfWeek(day.date) === monday;
  // The part of the week inside this month, so 1 December doesn't start on 30 November.
  const week = days.filter(inWeek);
  const from = dayNumber(week[0].date);
  const to = dayNumber(week[week.length - 1].date);
  const name = monday === startOfWeek(today) ? t('calendar.thisWeek') : `${from === to ? from : `${from} – ${to}`} ${monthName(week[0].date, lang, 'short')}`;
  // The whole week's hours, also when a filter hides some of its days.
  const worked = past.filter(inWeek).reduce((sum, day) => sum + (day.worked_minutes ?? 0), 0);

  return (
    <Glass radius={24} style={{ paddingHorizontal: 14, paddingTop: 14, paddingBottom: 8 }}>
      <View className="flex-row items-baseline justify-between px-0.5 pb-1">
        <Text accessibilityRole="header" className="text-[15px] font-semibold text-foreground">
          {name}
        </Text>
        {worked > 0 && (
          <Text className="text-[13px]" style={{ color: glass.muted, fontVariant: ['tabular-nums'] }}>
            {formatMinutes(worked, lang)}
          </Text>
        )}
      </View>
      {listed
        .filter(inWeek)
        .reverse()
        .map((day, i) => (
          <View key={day.date} className={cn(i > 0 && 'border-t')} style={{ borderColor: glass.border }}>
            <DayRow days={past} day={day} today={today} now={now} open={open === day.date} canFix={canFix} onPress={() => onPress(day.date)} />
          </View>
        ))}
    </Glass>
  );
}

function DayRow({ days, day, today, now, open, canFix, onPress }: CardProps & { open: boolean; canFix: boolean; onPress: () => void }) {
  const t = useT();
  const lang = useLang();
  const glass = useGlass();
  const scans = day.scans ?? [];
  const status = statusOf(day, today, t);
  // A plain day off is a thin row: it is there to explain the gap, not to be read.
  const rest = (day.type === 'weekly_off' || day.type === 'day_off') && scans.length === 0;

  const date = (
    <Text className={cn('w-[58px] text-sm', day.date === today ? 'font-bold' : 'font-medium', !rest && 'text-foreground')} style={[{ fontVariant: ['tabular-nums'] }, rest && { color: glass.muted }]} numberOfLines={1}>
      {`${weekdayShort(day.date, lang)} ${dayNumber(day.date)}`}
    </Text>
  );
  if (rest) {
    return (
      <View className="h-[34px] flex-row items-center gap-2">
        {date}
        <Text className="flex-1 text-[13px]" style={{ color: glass.muted }} numberOfLines={1}>
          {status.label}
        </Text>
      </View>
    );
  }

  const { first, last } = firstAndLast(day);
  const working = day.date === today && isWorkingNow(day);
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[longDate(day.date, lang), status.label, first && `${t('home.in')} ${first}`, last && `${t('home.out')} ${last}`].filter(Boolean).join(', ')}
        accessibilityState={{ expanded: open }}
        onPress={onPress}
        className="h-12 flex-row items-center gap-2 active:opacity-60">
        {date}
        <ShiftBar day={day} span={monthSpan(days, day)} workingUntil={working ? now : null} />
      </Pressable>
      {open && (
        <Animated.View entering={FadeIn.duration(220)} style={{ paddingHorizontal: 2, paddingTop: 4, paddingBottom: 12, gap: 8 }}>
          {!(isOffDay(day) && scans.length === 0) && (
            <View className="flex-row gap-2.5">
              <Fact label={t('home.in')} value={first} />
              <Fact label={t('home.out')} value={last} />
              <Fact label={t('calendar.worked')} value={day.worked_minutes ? formatMinutes(day.worked_minutes, lang) : null} />
            </View>
          )}
          {scans.length > 2 && (
            <Text className="text-[13px]" style={{ color: glass.muted, fontVariant: ['tabular-nums'] }}>
              {`${t('calendar.scans')}  ${scans.join('  ')}`}
            </Text>
          )}
          <View className="flex-row items-center gap-2">
            <Dot tone={status.tone} size={8} />
            <Text className="flex-1 text-[13px]" style={{ color: glass.muted }}>
              {notesOf(day, today, t)}
            </Text>
          </View>
          {canFix && kindOf(day) === 'fix' && <FixButton date={day.date} />}
        </Animated.View>
      )}
    </>
  );
}

function FixButton({ date }: { date: string }) {
  const t = useT();
  return <ActionButton compact icon={ScanLine} text={t('attendance.fixThis')} onPress={() => router.push({ pathname: '/fix-scan', params: { date } })} />;
}

type TotalProps = { tone: Tone; label: string; value: string; note: string; /** Its days are the only ones listed below. */ on?: boolean; off?: boolean; onPress?: () => void };

/** One of the month's totals; with onPress it filters the weeks below. */
function Total({ tone, label, value, note, on, off, onPress }: TotalProps) {
  const glass = useGlass();
  const palette = useTone();
  const card = (
    // The ring takes its 2px from the padding, so nothing moves when it appears.
    <Glass radius={24} style={[{ padding: 16 }, on && { padding: 14, borderWidth: 2, borderColor: palette[tone] }]}>
      <View className="flex-row items-center gap-2">
        <Dot tone={tone} size={8} />
        <Text className="shrink text-[13px]" style={{ color: glass.muted }} numberOfLines={1}>
          {label}
        </Text>
      </View>
      <Text className="mt-1 text-[22px] font-bold leading-8 tracking-tight text-foreground" style={{ fontVariant: ['tabular-nums'] }} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text className="text-xs" style={{ color: glass.muted }} numberOfLines={1}>
        {note}
      </Text>
    </Glass>
  );
  return onPress ? (
    <Tap onPress={onPress} disabled={off} accessibilityState={{ selected: !!on, disabled: !!off }} style={{ flex: 1 }}>
      {card}
    </Tap>
  ) : (
    <View className="flex-1">{card}</View>
  );
}

function Fact({ label, value }: { label: string; value: string | null }) {
  const glass = useGlass();
  return (
    <View className="min-w-0 flex-1">
      <Text className="text-xs" style={{ color: glass.muted }} numberOfLines={1}>
        {label}
      </Text>
      <Text className="text-[17px] font-bold text-foreground" style={{ fontVariant: ['tabular-nums'] }} numberOfLines={1} adjustsFontSizeToFit>
        {value ?? '-'}
      </Text>
    </View>
  );
}

function Arrow({ icon, label, onPress, disabled }: { icon: typeof ChevronLeft; label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Tap accessibilityLabel={label} accessibilityState={{ disabled: !!disabled }} onPress={onPress} disabled={disabled} scaleTo={0.9} style={{ opacity: disabled ? 0.4 : 1 }}>
      <Glass radius={22} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
        <Icon as={icon} size={20} className="text-foreground" />
      </Glass>
    </Tap>
  );
}
