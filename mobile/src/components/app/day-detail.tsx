// Everything about one day: what it is, the shift, the scans and how it went.
// Shown under the calendar when a day is tapped.
import { Clock3, MapPin, ScanLine, Timer } from 'lucide-react-native';
import { View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { Pill } from '@/components/app/pill';
import { SurfaceCard } from '@/components/app/surface-card';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import type { CalendarDay } from '@/lib/api';
import { dayLook, shiftHours } from '@/lib/day';
import { useLang, useT } from '@/lib/i18n';
import { formatMinutes, longDate } from '@/lib/time';

export function DayDetail({ day }: { day: CalendarDay }) {
  const t = useT();
  const lang = useLang();
  const look = dayLook(day, t);
  const hours = shiftHours(day);
  const scans = day.scans ?? [];
  // Half-day leave sits on a work day: say which half.
  const halfLeave = day.leave && day.leave.part !== 'full'
    ? t('calendar.halfDay', { type: day.leave.type, part: t(day.leave.part === 'am' ? 'calendar.morning' : 'calendar.afternoon') })
    : null;

  return (
    // A new key per date replays the fade, so switching days feels like turning a page.
    <Animated.View key={day.date} entering={FadeIn.duration(220)}>
      <SurfaceCard className="gap-4">
        <View className="flex-row items-start justify-between gap-3">
          <View className="min-w-0 flex-1">
            <Text className="text-base font-bold text-foreground" numberOfLines={1}>
              {longDate(day.date, lang)}
            </Text>
            {day.holiday && day.type !== 'holiday' && <Text className="text-xs text-muted-foreground">{day.holiday}</Text>}
          </View>
          <Pill text={look.label} tone={look.tone} />
        </View>

        {hours || scans.length > 0 || halfLeave ? (
          <View className="gap-3">
            {hours && (
              <Row icon={Clock3} label={t('calendar.shift')}>
                <Text className="font-semibold text-foreground">{hours}</Text>
                {day.schedule && <Text className="text-xs text-muted-foreground">{day.schedule.name}</Text>}
              </Row>
            )}
            {day.work_location && (
              <Row icon={MapPin} label={day.work_location}>
                {null}
              </Row>
            )}
            {halfLeave && (
              <Row icon={Clock3} label={t('dayType.leave')}>
                <Text className="font-semibold text-foreground">{halfLeave}</Text>
              </Row>
            )}
            {scans.length > 0 && (
              <Row icon={ScanLine} label={t('calendar.scans')}>
                <View className="flex-row flex-wrap gap-1.5">
                  {scans.map((time, i) => (
                    <View key={`${time}-${i}`} className="rounded-lg bg-muted px-2 py-0.5">
                      <Text className="text-sm font-semibold text-foreground">{time}</Text>
                    </View>
                  ))}
                </View>
              </Row>
            )}
            {!!day.worked_minutes && (
              <Row icon={Timer} label={t('calendar.worked')}>
                <Text className="font-semibold text-foreground">
                  {formatMinutes(day.worked_minutes, lang)}
                  {!!day.late_minutes && <Text className="text-sm font-normal text-amber-600">{`  ·  ${t('common.minLate', { n: day.late_minutes })}`}</Text>}
                  {!!day.early_leave_minutes && (
                    <Text className="text-sm font-normal text-amber-600">{`  ·  ${t('common.minEarly', { n: day.early_leave_minutes })}`}</Text>
                  )}
                </Text>
              </Row>
            )}
          </View>
        ) : (
          <Text className="text-sm text-muted-foreground">{t('calendar.nothingPlanned')}</Text>
        )}
      </SurfaceCard>
    </Animated.View>
  );
}

function Row({ icon, label, children }: { icon: typeof Clock3; label: string; children: React.ReactNode }) {
  return (
    <View className="flex-row gap-3">
      <View className="size-8 items-center justify-center rounded-xl bg-muted">
        <Icon as={icon} size={15} className="text-muted-foreground" />
      </View>
      <View className="min-w-0 flex-1 justify-center">
        <Text className="text-xs text-muted-foreground">{label}</Text>
        {children}
      </View>
    </View>
  );
}
