// Calendar, bento style: the month in numbers (tinted count tiles), the whole month with
// days that went the same way joined into soft bands, and under it the selected day's week as an agenda: one row per
// day with the shift, the scans and the hours worked. Tap a day in the month to move the agenda
// to its week. Opened from Home's week strip with ?date=.
import { useLocalSearchParams } from 'expo-router';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { useState } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { MonthGrid } from '@/components/app/month-grid';
import { Dot, Pill } from '@/components/app/pill';
import { SafeTop } from '@/components/app/screen-header';
import { useTabBarSpace } from '@/components/app/tab-bar';
import { ErrorState, Skeleton, SkeletonList } from '@/components/app/states';
import { Tap } from '@/components/app/tap';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { useCalendar } from '@/hooks/use-calendar';
import type { CalendarDay, CalendarSummary } from '@/lib/api';
import { type Tone, useTone } from '@/lib/brand';
import { dayLook, shiftHours } from '@/lib/day';
import { useLang, useT } from '@/lib/i18n';
import { addDays, addMonths, dateRange, dayNumber, formatMinutes, monthLabel, monthOf, startOfWeek, todayYmd, weekdayShort } from '@/lib/time';
import { cn } from '@/lib/utils';

// A tile's tint: the colour at ~12% (hex alpha) behind text in the same colour.
const WASH = '1F';

export default function Calendar() {
  const bottomSpace = useTabBarSpace();
  const palette = useTone();
  const t = useT();
  const lang = useLang();
  const params = useLocalSearchParams<{ date?: string }>();
  const [selected, setSelected] = useState(() => params.date ?? todayYmd());
  const [month, setMonth] = useState(() => monthOf(params.date ?? todayYmd()));

  // Home's week strip opens a date: jump to it. Done while rendering (React's pattern for
  // "state follows a prop"), so the old date never shows for a frame.
  const [openedDate, setOpenedDate] = useState(params.date);
  if (params.date && params.date !== openedDate) {
    setOpenedDate(params.date);
    setSelected(params.date);
    setMonth(monthOf(params.date));
  }

  // The agenda shows the selected day's week, which can reach into the month before or after.
  const weekStart = startOfWeek(selected);
  const weekEnd = addDays(weekStart, 6);
  const { days, months: loaded, today, loading, error, refreshing, refresh, reload } = useCalendar([month, monthOf(weekStart), monthOf(weekEnd)]);
  const todayDate = today ?? todayYmd();
  const summary = loaded?.find((m) => m.month === month)?.summary;
  const isThisWeek = weekStart === startOfWeek(todayDate);

  const goToday = () => {
    setSelected(todayDate);
    setMonth(monthOf(todayDate));
  };
  // Changing month moves the selection too, so the agenda stays inside the month on screen:
  // today in the current month, else the 1st.
  const step = (by: number) => {
    const next = addMonths(month, by);
    setMonth(next);
    setSelected(next === monthOf(todayDate) ? todayDate : `${next}-01`);
  };

  return (
    <View className="flex-1 bg-background">
      <ScrollView
        contentContainerStyle={{ paddingBottom: bottomSpace }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} tintColor={palette.accent} colors={[palette.accent]} onRefresh={refresh} />}>
        <SafeTop>
          <View className="flex-row items-end gap-2">
            <View className="min-w-0 flex-1">
              <Text className="text-[13px] text-muted-foreground">{t('calendar.title')}</Text>
              <Text className="text-[30px] font-bold leading-9 tracking-tight text-foreground" numberOfLines={1}>
                {monthLabel(month, lang)}
              </Text>
            </View>
            {month !== monthOf(todayDate) && (
              <Tap onPress={goToday} scaleTo={0.94}>
                <View className="h-10 justify-center rounded-full border border-border/70 bg-card px-3.5">
                  <Text className="text-[13px] font-semibold text-primary">{t('common.today')}</Text>
                </View>
              </Tap>
            )}
            <ArrowButton icon={ChevronLeft} label="previous" onPress={() => step(-1)} />
            <ArrowButton icon={ChevronRight} label="next" onPress={() => step(1)} />
          </View>
        </SafeTop>

        <View className="-mt-2 gap-2.5 px-4">
          {summary ? (
            <Animated.View entering={FadeIn.duration(200)}>
              <MonthSummary summary={summary} />
            </Animated.View>
          ) : loading ? (
            <Skeleton height={62} radius={18} />
          ) : null}

          <View className="gap-3 rounded-[24px] border border-border/70 bg-card px-2.5 py-3">
            {error && days.size === 0 ? (
              <ErrorState message={error} onRetry={reload} />
            ) : loading && days.size === 0 ? (
              <Skeleton height={300} radius={16} />
            ) : (
              <Animated.View key={month} entering={FadeIn.duration(200)}>
                <MonthGrid month={month} today={todayDate} days={days} selected={{ start: selected }} onPress={setSelected} ribbons />
              </Animated.View>
            )}
            <Legend />
          </View>

          <View className="mt-2 flex-row items-baseline justify-between px-1">
            <Text className="text-[17px] font-semibold tracking-tight text-foreground">
              {isThisWeek ? t('calendar.thisWeek') : t('calendar.week')}
            </Text>
            <Text className="text-[13px] text-muted-foreground">{dateRange(weekStart, weekEnd, lang)}</Text>
          </View>

          {loading && days.size === 0 ? (
            <SkeletonList rows={7} height={66} />
          ) : (
            <Animated.View key={weekStart} entering={FadeIn.duration(200)} style={{ gap: 8 }}>
              {Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)).map((ymd) => (
                <AgendaRow key={ymd} ymd={ymd} day={days.get(ymd)} today={todayDate} active={ymd === selected} onPress={() => setSelected(ymd)} />
              ))}
            </Animated.View>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

/**
 * One day of the agenda: a date block, the shift (or what the day is), the scans and hours
 * worked, and how it went. Tinted like its band in the month; the selected day is ringed.
 */
function AgendaRow({ ymd, day, today, active, onPress }: { ymd: string; day?: CalendarDay; today: string; active: boolean; onPress: () => void }) {
  const palette = useTone();
  const t = useT();
  const lang = useLang();
  const look = day ? dayLook(day, t) : null;
  const hours = day ? shiftHours(day) : null;
  const isToday = ymd === today;
  // A plain work day still ahead stays neutral, like in the month.
  const tint = look && look.tone !== 'accent' ? palette[look.tone] : undefined;

  const scans = day?.scans ?? [];
  const worked = day?.worked_minutes ?? 0;
  const parts: string[] = [];
  if (scans.length > 0) parts.push(`${t('home.in')} ${scans[0]}`);
  if (scans.length > 1) parts.push(`${t('home.out')} ${scans[scans.length - 1]}`);
  if (worked > 0) parts.push(formatMinutes(worked, lang));
  // Nothing scanned: say where (a work day) or what kind of day it is (holiday, leave, day off),
  // since the title already carries its name.
  const detail = parts.length > 0
    ? parts.join(' · ')
    : hours
      ? (day?.work_location ?? day?.schedule?.name ?? null)
      : day && day.type !== 'none' && t(`dayType.${day.type}`) !== look?.label
        ? t(`dayType.${day.type}`)
        : null;
  // The pill says how a work day went; a day without a shift already says it in its title.
  const pill = isToday && !day?.attendance
    ? { text: t('common.today'), tone: 'accent' as Tone }
    : hours && look && tint
      ? { text: look.label, tone: look.tone }
      : null;

  return (
    <Tap onPress={onPress} scaleTo={0.98} accessibilityLabel={ymd} accessibilityState={{ selected: active }}>
      <View
        className={cn('flex-row items-center gap-3 rounded-[20px] p-2.5 pr-3', !tint && 'bg-card')}
        style={[
          tint ? { backgroundColor: `${tint}${WASH}` } : null,
          { borderWidth: 2, borderColor: active ? (tint ?? palette.accent) : 'transparent' },
        ]}>
        <View
          className={cn('size-[46px] items-center justify-center rounded-[14px]', isToday ? 'bg-primary' : !tint && 'bg-muted')}
          style={!isToday && tint ? { backgroundColor: `${tint}29` } : undefined}>
          <Text
            className={cn('text-[10px] font-semibold', isToday ? 'text-primary-foreground' : 'text-muted-foreground')}
            style={!isToday && tint ? { color: tint } : undefined}>
            {weekdayShort(ymd, lang)}
          </Text>
          <Text
            className={cn('text-[17px] font-bold leading-5', isToday ? 'text-primary-foreground' : 'text-foreground')}
            style={!isToday && tint ? { color: tint } : undefined}>
            {dayNumber(ymd)}
          </Text>
        </View>
        <View className="min-w-0 flex-1">
          <Text className="text-[15px] font-semibold text-foreground" numberOfLines={1}>
            {hours ?? look?.label ?? t('calendar.noShift')}
          </Text>
          {detail && (
            <Text className="text-xs text-muted-foreground" numberOfLines={1}>
              {detail}
            </Text>
          )}
        </View>
        {pill && <Pill text={pill.text} tone={pill.tone} />}
      </View>
    </Tap>
  );
}

/** The month in numbers, as four tinted tiles: days present, late, absent and on leave. */
function MonthSummary({ summary }: { summary: CalendarSummary }) {
  const palette = useTone();
  const t = useT();
  // The server's `present` already counts late days and days with a missed scan.
  const items: { label: string; value: number; tone: Tone }[] = [
    { label: t('dayResult.present'), value: summary.present, tone: 'green' },
    { label: t('dayResult.late'), value: summary.late, tone: 'amber' },
    { label: t('dayResult.absent'), value: summary.absent, tone: 'red' },
    { label: t('calendar.legend.leave'), value: summary.leave_days ?? 0, tone: 'blue' },
  ];
  return (
    <View className="flex-row gap-2">
      {items.map((item) => (
        <View key={item.label} className="flex-1 gap-0.5 rounded-[18px] px-3 py-2.5" style={{ backgroundColor: `${palette[item.tone]}${WASH}` }}>
          <Text className="text-[22px] font-bold leading-7" style={{ color: palette[item.tone], fontVariant: ['tabular-nums'] }}>
            {Number.isInteger(item.value) ? item.value : item.value.toFixed(1)}
          </Text>
          <Text className="text-[11px] text-muted-foreground" numberOfLines={1}>
            {item.label}
          </Text>
        </View>
      ))}
    </View>
  );
}

function Legend() {
  const t = useT();
  const items: { tone: Tone; label: string }[] = [
    { tone: 'green', label: t('dayResult.present') },
    { tone: 'amber', label: t('calendar.legend.late') },
    { tone: 'red', label: t('calendar.legend.absent') },
    { tone: 'blue', label: t('calendar.legend.leave') },
    { tone: 'violet', label: t('calendar.legend.holiday') },
  ];
  return (
    <View className="flex-row flex-wrap justify-center gap-x-3 gap-y-1.5">
      {items.map((item) => (
        <View key={item.tone} className="flex-row items-center gap-1.5">
          <Dot tone={item.tone} size={7} />
          <Text className="text-[11px] text-muted-foreground">{item.label}</Text>
        </View>
      ))}
    </View>
  );
}

function ArrowButton({ icon, label, onPress }: { icon: typeof ChevronLeft; label: string; onPress: () => void }) {
  return (
    <Tap onPress={onPress} accessibilityLabel={label} scaleTo={0.9}>
      <View className="size-10 items-center justify-center rounded-full border border-border/70 bg-card">
        <Icon as={icon} size={18} className="text-foreground" />
      </View>
    </Tap>
  );
}
