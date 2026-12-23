// One day as a bar from the first scan to the last, in the week list of My attendance. Solid amber
// at an end is the time that was late or left early; a dashed red edge means a scan is missing.
import { View, type DimensionValue } from 'react-native';

import { Text } from '@/components/ui/text';
import type { CalendarDay } from '@/lib/api';
import { useTone } from '@/lib/brand';
import { dayLook, firstAndLast } from '@/lib/day';
import { useT } from '@/lib/i18n';
import { placeOn, scanMinutes, shiftSpan, type Span } from '@/lib/shift-times';
import { cn } from '@/lib/utils';

/** Room for two times, however short the work was. */
const MIN_WIDTH = 44;

type Props = { day: CalendarDay; span: Span; /** Checked in and not out yet: minutes from midnight. */ workingUntil: number | null };

export function ShiftBar({ day, span, workingUntil }: Props) {
  const t = useT();
  const palette = useTone();
  const look = dayLook(day, t);
  const scans = scanMinutes(day);
  const shift = shiftSpan(day);
  const working = workingUntil !== null;
  const missed = day.attendance === 'incomplete' || day.attendance === 'absent';
  const { first, last } = firstAndLast(day);
  const place = (minutes: number) => placeOn(span, minutes);

  // Leave, a holiday, an absence, or today before the first scan: the whole width, with its name.
  if (scans.length === 0) {
    const [left, right] = shift ? [place(shift.from), place(shift.to)] : [0, 100];
    return (
      <Lane>
        <View
          className="absolute inset-y-0 justify-center rounded-[9px] px-2.5"
          style={[{ left: pct(left), width: pct(right - left) }, missed ? { borderWidth: 1.5, borderStyle: 'dashed', borderColor: palette.red } : { backgroundColor: `${palette[look.tone]}3D` }]}>
          <Time text={look.label} />
        </View>
      </Lane>
    );
  }

  // A missing side has no time: the bar runs to where the shift says it should have been.
  const from = first ? scans[0] : (shift?.from ?? scans[0]);
  const to = working ? Math.max(from, workingUntil) : last ? scans[scans.length - 1] : (shift?.to ?? scans[0]);
  const width = Math.max(MIN_WIDTH, place(to) - place(from));
  const left = Math.min(place(from), 100 - width);
  const late = shift && day.late_minutes ? place(from) - place(shift.from) : 0;
  const early = shift && day.early_leave_minutes && last ? place(shift.to) - place(to) : 0;
  const tone = working ? 'accent' : missed ? 'green' : early > 0 ? 'amber' : look.tone;

  return (
    <Lane>
      {late > 0 && <View className="absolute inset-y-0 rounded-l-[9px]" style={{ left: pct(left - late), width: pct(late), backgroundColor: palette.amber }} />}
      {early > 0 && <View className="absolute inset-y-0 rounded-r-[9px]" style={{ left: pct(left + width), width: pct(early), backgroundColor: palette.amber }} />}
      <View
        className={cn('absolute inset-y-0 flex-row items-center justify-between rounded-[9px] px-2', late > 0 && 'rounded-l-none', early > 0 && 'rounded-r-none')}
        style={[{ left: pct(left), width: pct(width), backgroundColor: `${palette[tone]}3D` }, missed && { borderWidth: 1.5, borderStyle: 'dashed', borderColor: palette.red }]}>
        <Time text={first} />
        <Time text={working ? t('attendance.now') : last} />
      </View>
    </Lane>
  );
}

const pct = (value: number): DimensionValue => `${Math.max(0, value)}%`;

function Lane({ children }: { children: React.ReactNode }) {
  return <View className="h-[30px] flex-1">{children}</View>;
}

/** A time in the bar; "--:--" in red where the scan is missing. */
function Time({ text }: { text: string | null }) {
  const palette = useTone();
  return (
    <Text className="text-[12.5px] font-semibold text-foreground" style={[{ fontVariant: ['tabular-nums'] }, !text && { color: palette.red }]} numberOfLines={1}>
      {text ?? '--:--'}
    </Text>
  );
}
