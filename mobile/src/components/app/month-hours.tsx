// The hours of a month as thin bars, one per day. Slide a finger along it, or tap, to choose a
// day. A dashed red bar needs a scan fixed; a pale one is leave or a holiday; a dot is a day off.
import { useState } from 'react';
import { View } from 'react-native';
import { GestureDetector, usePanGesture, useSimultaneousGestures, useTapGesture } from 'react-native-gesture-handler';

import { useGlass } from '@/components/app/glass';
import { tick } from '@/components/app/tab-bar';
import { Text } from '@/components/ui/text';
import type { CalendarDay } from '@/lib/api';
import { useTone } from '@/lib/brand';
import { dayLook, isWorkingNow } from '@/lib/day';
import { useLang, useT } from '@/lib/i18n';
import { minutesSoFar } from '@/lib/shift-times';
import { dayNumber, longDate } from '@/lib/time';

/** The dotted line: a round number to read the bars against, not anyone's required hours. */
const LINE_HOURS = 8;
const LINE_HEIGHT = 110;
/** Space above the line for days with overtime; the tallest bar is cut here. */
const HEADROOM = 26;

type Props = { days: CalendarDay[]; today: string; selected: string; /** Minutes from midnight. */ now: number; onSelect: (date: string) => void };

export function MonthHours({ days, today, selected, now, onSelect }: Props) {
  const t = useT();
  const lang = useLang();
  const glass = useGlass();
  const palette = useTone();
  const [width, setWidth] = useState(0);
  const index = days.findIndex((day) => day.date === selected);

  const choose = (i: number) => {
    const day = days[Math.max(0, Math.min(days.length - 1, i))];
    if (!day || day.date === selected) return;
    tick();
    onSelect(day.date);
  };
  const chooseAt = (x: number) => width > 0 && choose(Math.floor((x / width) * days.length));

  // Sideways slides along the month; up and down still scrolls the page.
  const slide = usePanGesture({ runOnJS: true, activeOffsetX: [-6, 6], failOffsetY: [-14, 14], onUpdate: (e) => chooseAt(e.x) });
  const tap = useTapGesture({ runOnJS: true, onActivate: (e) => chooseAt(e.x) });
  const gesture = useSimultaneousGestures(slide, tap);

  return (
    <GestureDetector gesture={gesture} touchAction="pan-y">
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={t('attendance.slide')}
        accessibilityValue={{ text: `${longDate(selected, lang)}, ${dayLook(days[index], t).label}` }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => choose(index + (e.nativeEvent.actionName === 'increment' ? 1 : -1))}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        testID="month-hours">
        <View className="flex-row items-end" style={{ height: LINE_HEIGHT + HEADROOM }}>
          <Text className="absolute right-0 text-xs" style={{ color: glass.muted, bottom: LINE_HEIGHT + 3 }}>
            {t('attendance.hours', { n: LINE_HOURS })}
          </Text>
          <View className="absolute inset-x-0 border-t border-dashed" style={{ bottom: LINE_HEIGHT, borderColor: glass.muted, opacity: 0.6 }} />
          {days.map((day) => (
            <View key={day.date} className="h-full flex-1 items-center justify-end">
              {day.date === selected && <View className="absolute inset-y-0 rounded-full" style={{ left: -1, right: -1, backgroundColor: glass.chip }} />}
              <View className="w-[70%] rounded-full" style={barStyle(day, today, now, palette, glass.muted)} />
            </View>
          ))}
        </View>
        <View className="mt-1.5 h-5">
          {days.map((day, i) => {
            const on = i === index;
            // Every 7th day, and the chosen one; a number right beside it would touch.
            if (!on && (i % 7 !== 0 || Math.abs(i - index) < 2)) return null;
            return (
              <Text
                key={day.date}
                className={on ? 'absolute w-8 text-center text-xs font-bold text-foreground' : 'absolute w-8 text-center text-xs'}
                style={[{ left: `${((i + 0.5) / days.length) * 100}%`, marginLeft: -16 }, !on && { color: glass.muted }]}>
                {dayNumber(day.date)}
              </Text>
            );
          })}
        </View>
      </View>
    </GestureDetector>
  );
}

function barStyle(day: CalendarDay, today: string, now: number, palette: ReturnType<typeof useTone>, muted: string) {
  const scanned = (day.scans?.length ?? 0) > 0;
  const working = day.date === today && isWorkingNow(day);
  const minutes = working ? minutesSoFar(day, now) : (day.worked_minutes ?? 0);

  if (day.attendance === 'incomplete' || day.attendance === 'absent') {
    return { height: LINE_HEIGHT, borderWidth: 1.5, borderStyle: 'dashed', borderColor: palette.red } as const;
  }
  if (scanned || minutes > 0) {
    const height = Math.max(6, Math.min(LINE_HEIGHT + HEADROOM, (minutes / (LINE_HOURS * 60)) * LINE_HEIGHT));
    const short = day.attendance === 'late' || !!day.early_leave_minutes;
    return { height, backgroundColor: working ? palette.accent : short ? palette.amber : palette.green };
  }
  if (day.type === 'leave' || day.type === 'holiday') {
    return { height: LINE_HEIGHT, backgroundColor: `${day.type === 'leave' ? palette.blue : palette.violet}3D` };
  }
  // A work day still ahead, or today before the first scan.
  if (day.type === 'work') return { height: LINE_HEIGHT, borderWidth: 1, borderColor: muted, opacity: 0.4 };
  return { height: 6, backgroundColor: muted, opacity: 0.45 };
}
