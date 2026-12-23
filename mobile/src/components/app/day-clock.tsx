// One day on a clock line: a knob at the check in, a knob at the check out, and the work between.
// A dashed red knob is a scan that is missing, placed where the shift says it should have been.
import { View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';

import { useGlass } from '@/components/app/glass';
import { Text } from '@/components/ui/text';
import type { CalendarDay } from '@/lib/api';
import { useTone } from '@/lib/brand';
import { firstAndLast } from '@/lib/day';
import { placeOn, scanMinutes, shiftSpan, type Span } from '@/lib/shift-times';
import { clockOf } from '@/lib/time';

const KNOB = 22;

type Props = { day: CalendarDay; line: Span; colour: string; /** Checked in and not out yet: minutes from midnight. */ workingUntil: number | null };

export function DayClock({ day, line, colour, workingUntil }: Props) {
  const glass = useGlass();
  const palette = useTone();
  const still = useReducedMotion();
  const scans = scanMinutes(day);
  const shift = shiftSpan(day);
  const { first, last } = firstAndLast(day);
  const place = (minutes: number) => placeOn(line, minutes);

  const from = place(first ? scans[0] : (shift?.from ?? line.from));
  const to = Math.max(from, place(workingUntil ?? (last ? scans[scans.length - 1] : (shift?.to ?? line.to))));
  const missed = !first || (!last && workingUntil === null);
  // Slides to the next day's place instead of jumping there.
  const move = { transitionProperty: ['left', 'width'], transitionDuration: still ? 0 : 220 };
  const knob = (found: boolean) =>
    found ? { borderWidth: 5, borderColor: colour, backgroundColor: '#FFFFFF' } : ({ borderWidth: 2, borderStyle: 'dashed', borderColor: palette.red, backgroundColor: glass.chip } as const);

  return (
    <View aria-hidden>
      <View style={{ height: KNOB }}>
        <View className="absolute inset-x-0 rounded-full" style={{ top: 6, height: 10, backgroundColor: `${palette.gray}38` }} />
        {scans.length > 0 && (
          <>
            <Animated.View style={[{ position: 'absolute', top: 6, height: 10, borderRadius: 5, left: `${from}%`, width: `${to - from}%`, backgroundColor: missed ? `${colour}4D` : colour }, move]} />
            <Animated.View style={[{ position: 'absolute', width: KNOB, height: KNOB, marginLeft: -KNOB / 2, borderRadius: KNOB, left: `${from}%` }, knob(!!first), move]} />
            {workingUntil === null && (
              <Animated.View style={[{ position: 'absolute', width: KNOB, height: KNOB, marginLeft: -KNOB / 2, borderRadius: KNOB, left: `${to}%` }, knob(!!last), move]} />
            )}
          </>
        )}
      </View>
      <View className="mt-1 flex-row justify-between">
        {[line.from, (line.from + line.to) / 2, line.to].map((minutes) => (
          <Text key={minutes} className="text-xs" style={{ color: glass.muted, fontVariant: ['tabular-nums'] }}>
            {clockOf(minutes)}
          </Text>
        ))}
      </View>
    </View>
  );
}
