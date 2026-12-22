// My attendance: this month's summary, then one row per day (newest first).
// DESIGN PREVIEW: reads PREVIEW_MONTH. The real version loads GET /attendance?from=&to= for the
// signed-in employee (the server only ever returns their own days).
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { Pressable, ScrollView, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EspressoHeader } from '@/components/brand/espresso-header';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { CREAM, GOLD, GOLD_TEXT } from '@/lib/brand';
import { PREVIEW_MONTH, PREVIEW_SHIFT, type DayStatus, type HistoryDay } from '@/lib/mock/attendance';
import { formatMinutes } from '@/lib/time';

// One look per status. Soft tints (project rule): the colour at ~15% behind the same colour's text.
const STATUS: Record<DayStatus, { text: string; tone: string }> = {
  today: { text: 'Today', tone: GOLD_TEXT },
  on_time: { text: 'On time', tone: '#059669' },
  late: { text: 'Late', tone: '#D97706' },
  early: { text: 'Left early', tone: '#D97706' },
  missed: { text: 'Missed scan', tone: '#DC2626' },
  day_off: { text: 'Day off', tone: '#6B7280' },
  leave: { text: 'Leave', tone: '#2563EB' },
  holiday: { text: 'Holiday', tone: '#7C3AED' },
};

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function MyAttendance() {
  const days = PREVIEW_MONTH;
  const worked = days.filter((d) => d.worked_minutes);
  const totals = [
    { label: 'Days', value: String(worked.length) },
    { label: 'Hours', value: formatMinutes(worked.reduce((sum, d) => sum + (d.worked_minutes ?? 0), 0)).split(' ')[0] },
    { label: 'Late', value: String(days.filter((d) => d.status === 'late' || (d.late_minutes ?? 0) > 0).length) },
    { label: 'Missed', value: String(days.filter((d) => d.status === 'missed').length) },
  ];

  return (
    <SafeAreaView edges={['bottom']} className="flex-1 bg-background">
      <StatusBar style="light" />
      <ScrollView contentContainerClassName="pb-8">
        <EspressoHeader height={130}>
          <View className="flex-row items-center gap-3 px-5">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Back"
              onPress={() => router.back()}
              className="size-10 items-center justify-center rounded-full"
              style={{ backgroundColor: `${CREAM}1A` }}>
              <Icon as={ChevronLeft} size={22} color={CREAM} />
            </Pressable>
            <View className="flex-1">
              <Text className="text-xl font-bold" style={{ color: CREAM }}>My attendance</Text>
              <Text className="text-xs" style={{ color: `${CREAM}99` }}>{PREVIEW_SHIFT.name} · {PREVIEW_SHIFT.in}–{PREVIEW_SHIFT.out}</Text>
            </View>
          </View>
        </EspressoHeader>

        <View className="-mt-14 gap-5 px-5">
          {/* Month picker + totals in one card. Arrows are for the real version (load another month). */}
          <View className="rounded-[26px] border border-border bg-card p-4 shadow-lg shadow-black/10">
            <View className="flex-row items-center justify-between">
              <Icon as={ChevronLeft} size={20} className="text-muted-foreground" />
              <Text className="text-base font-semibold text-foreground">December 2026</Text>
              <Icon as={ChevronRight} size={20} className="text-muted-foreground opacity-30" />
            </View>
            <View className="mt-4 flex-row">
              {totals.map((t, i) => (
                <View key={t.label} className={i > 0 ? 'flex-1 items-center border-l border-border' : 'flex-1 items-center'}>
                  <Text className="text-2xl font-bold text-foreground">{t.value}</Text>
                  <Text variant="muted" className="text-[11px]">{t.label}</Text>
                </View>
              ))}
            </View>
          </View>

          <View className="gap-2.5">
            {days.map((day, i) => (
              // Rows rise in one after another; capped so a long month doesn't wait forever.
              <Animated.View key={day.date} entering={FadeInDown.delay(Math.min(i, 10) * 40).duration(250)}>
                <DayRow day={day} />
              </Animated.View>
            ))}
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function DayRow({ day }: { day: HistoryDay }) {
  const [y, m, d] = day.date.split('-').map(Number);
  const weekday = WEEKDAYS[new Date(Date.UTC(y, m - 1, d, 12)).getUTCDay()];
  const status = STATUS[day.status];
  const isToday = day.status === 'today';
  const noWork = day.status === 'day_off' || day.status === 'leave' || day.status === 'holiday';

  return (
    <View
      className="flex-row items-center gap-3 rounded-[20px] border bg-card p-3"
      style={{ borderColor: isToday ? `${GOLD}80` : 'transparent' }}>
      {/* Date block: gold for today, soft grey for the rest. */}
      <View className="w-12 items-center rounded-2xl py-1.5" style={{ backgroundColor: isToday ? GOLD : `${GOLD}14` }}>
        <Text className="text-lg font-bold" style={{ color: isToday ? '#1F1410' : GOLD_TEXT }}>{d}</Text>
        <Text className="text-[10px] font-medium uppercase" style={{ color: isToday ? '#1F1410' : GOLD_TEXT }}>{weekday}</Text>
      </View>

      {/* min-w-0 lets this column shrink, so the status pill on the right is never pushed off. */}
      <View className="min-w-0 flex-1 gap-0.5">
        {noWork ? (
          <Text className="font-medium text-foreground">{day.label ?? status.text}</Text>
        ) : (
          <View className="flex-row items-center gap-2">
            <TimeText label="In" value={day.in} />
            <Text className="text-muted-foreground">→</Text>
            <TimeText label="Out" value={day.out} missing={day.status === 'missed'} />
          </View>
        )}
        {!noWork && (
          <Text variant="muted" className="text-xs">
            {[
                day.worked_minutes ? `Worked ${formatMinutes(day.worked_minutes)}` : isToday ? 'In progress' : null,
                day.late_minutes ? `${day.late_minutes} min late` : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </Text>
        )}
      </View>

      <View className="shrink-0 rounded-full px-2.5 py-1" style={{ backgroundColor: `${status.tone}1F` }}>
        <Text className="text-[11px] font-semibold" style={{ color: status.tone }}>{status.text}</Text>
      </View>
    </View>
  );
}

function TimeText({ label, value, missing }: { label: string; value?: string; missing?: boolean }) {
  return (
    <Text className="text-[15px] font-semibold text-foreground">
      <Text variant="muted" className="text-xs font-normal">{label} </Text>
      {value ?? <Text className="text-[15px] font-semibold" style={{ color: missing ? '#DC2626' : undefined }}>--:--</Text>}
    </Text>
  );
}
