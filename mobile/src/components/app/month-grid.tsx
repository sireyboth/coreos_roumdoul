// One month as a grid of days, weeks starting on Monday. Used by the calendar (coloured by what
// each day is) and by the leave form (to pick a date range).
import { Pressable, View } from 'react-native';

import { Dot } from '@/components/app/pill';
import { Text } from '@/components/ui/text';
import type { CalendarDay } from '@/lib/api';
import { type Tone, useTone } from '@/lib/brand';
import { dayLook, isOffDay } from '@/lib/day';
import { useLang, useT } from '@/lib/i18n';
import { dayNumber, daysOfMonth, weekdayHeaders, weekdayOf } from '@/lib/time';
import { cn } from '@/lib/utils';

type Props = {
  month: string; // "2026-12"
  today: string;
  /** The server's days, by date: colours each cell. Leave it out for a plain picker. */
  days?: Map<string, CalendarDay>;
  /** One selected day, or a range (leave form). */
  selected?: { start: string; end?: string | null } | null;
  onPress?: (ymd: string) => void;
  /** Days that can't be picked (e.g. before today). */
  isDisabled?: (ymd: string) => boolean;
  /** Calendar look: neighbouring days that went the same way join into one soft band. */
  ribbons?: boolean;
};

const RIBBON_HEIGHT = 38;
const RIBBON_GAP = 8; // space between two weeks' bands

/** One week's band colours (null = no band) as runs of the same colour next to each other. */
function ribbonRuns(tones: (Tone | null)[]) {
  const runs: { from: number; length: number; tone: Tone }[] = [];
  tones.forEach((tone, col) => {
    const last = runs[runs.length - 1];
    if (!tone) return;
    if (last && last.tone === tone && last.from + last.length === col) last.length += 1;
    else runs.push({ from: col, length: 1, tone });
  });
  return runs;
}

export function MonthGrid({ month, today, days, selected, onPress, isDisabled, ribbons }: Props) {
  const palette = useTone();
  const t = useT();
  const all = daysOfMonth(month);
  // Blank cells before the 1st, so it lands under its weekday (Monday = first column).
  const leading = (weekdayOf(all[0]) + 6) % 7;
  const cells: (string | null)[] = [...Array<null>(leading).fill(null), ...all];
  while (cells.length % 7 !== 0) cells.push(null);

  const start = selected?.start;
  const end = selected?.end ?? selected?.start;

  if (ribbons) {
    return (
      <View className="gap-1">
        <WeekdayRow />
        {Array.from({ length: cells.length / 7 }, (_, row) => (
          <RibbonWeek key={row} dates={cells.slice(row * 7, row * 7 + 7)} today={today} days={days} selected={start} onPress={onPress} />
        ))}
      </View>
    );
  }

  return (
    <View className="gap-1">
      <WeekdayRow />
      {Array.from({ length: cells.length / 7 }, (_, row) => (
        <View key={row} className="flex-row">
          {cells.slice(row * 7, row * 7 + 7).map((ymd, col) => {
            // Same padding as a day cell: flex shares out the row after padding, so a blank
            // without it would make the days in a short last row wider than the rest.
            if (!ymd) return <View key={col} className="flex-1 p-0.5" style={{ aspectRatio: 1 }} />;

            const day = days?.get(ymd);
            const look = day ? dayLook(day, t) : null;
            const isToday = ymd === today;
            const disabled = isDisabled?.(ymd) ?? false;
            const isEdge = ymd === start || ymd === end;
            const inRange = !!start && !!end && ymd > start && ymd < end;
            // Off days get a faint wash of their colour; a result (late, absent) shows as a dot.
            const wash = day && isOffDay(day) && look ? `${palette[look.tone]}14` : undefined;
            const showDot = !!day?.attendance && day.attendance !== 'present' && look;
            const numberColor = isEdge ? '#FFFFFF' : isToday ? palette.accent : look && wash ? palette[look.tone] : null;

            return (
              <Pressable
                key={col}
                accessibilityRole="button"
                accessibilityLabel={ymd}
                accessibilityState={{ selected: isEdge, disabled }}
                disabled={disabled || !onPress}
                onPress={() => onPress?.(ymd)}
                className="flex-1 items-center justify-center p-0.5"
                style={{ aspectRatio: 1 }}>
                {/* The range band runs behind the circles, edge to edge. */}
                {(inRange || (isEdge && start !== end)) && (
                  <View
                    className="absolute bottom-1 top-1"
                    style={{
                      left: ymd === start ? '50%' : 0,
                      right: ymd === end ? '50%' : 0,
                      backgroundColor: `${palette.accent}1A`,
                    }}
                  />
                )}
                <View
                  className="w-full flex-1 items-center justify-center rounded-xl"
                  style={{
                    backgroundColor: isEdge ? palette.accent : wash,
                    opacity: disabled ? 0.3 : 1,
                  }}>
                  {/* Only pass a colour when there is one: on a phone `color: undefined` resets the
                      text to black and wipes out text-foreground (white in dark mode). */}
                  <Text
                    className={cn('text-foreground', isToday || isEdge ? 'text-[15px] font-bold' : 'text-[15px] font-medium')}
                    style={numberColor ? { color: numberColor } : undefined}>
                    {dayNumber(ymd)}
                  </Text>
                  <View className="h-1.5 items-center justify-center">{isEdge ? null : showDot && look ? <Dot tone={look.tone} size={5} /> : isToday ? <Dot tone="accent" size={4} /> : null}</View>
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

/** Mon to Sun, above a month or a single week. */
export function WeekdayRow() {
  const lang = useLang();
  return (
    <View className="flex-row">
      {weekdayHeaders(lang).map((name, i) => (
        <Text key={i} className="flex-1 pb-1.5 text-center text-[11px] font-medium uppercase text-muted-foreground">
          {name}
        </Text>
      ))}
    </View>
  );
}

type RibbonWeekProps = {
  /** Seven days, Monday first; null for a blank cell. */
  dates: (string | null)[];
  today: string;
  days?: Map<string, CalendarDay>;
  selected?: string;
  onPress?: (ymd: string) => void;
};

/** One week where neighbouring days that went the same way join into one soft band. */
export function RibbonWeek({ dates, today, days, selected, onPress }: RibbonWeekProps) {
  const palette = useTone();
  const t = useT();

  // The band colour of a day. Days off and plain work days still ahead have none, so the bands
  // only show what happened (or a leave / holiday to come).
  const bandTone = (ymd: string | null): Tone | null => {
    const day = ymd ? days?.get(ymd) : undefined;
    if (!day) return null;
    const { tone } = dayLook(day, t);
    return tone === 'accent' || tone === 'gray' ? null : tone;
  };

  return (
    <View className="flex-row">
      {/* Each run of same-coloured days is one view, so no seams show between its days. */}
      {ribbonRuns(dates.map(bandTone)).map((run) => (
        <View
          key={run.from}
          pointerEvents="none"
          className="absolute rounded-full"
          style={{
            top: RIBBON_GAP / 2,
            height: RIBBON_HEIGHT,
            left: `${(run.from / 7) * 100}%`,
            width: `${(run.length / 7) * 100}%`,
            backgroundColor: `${palette[run.tone]}26`,
          }}
        />
      ))}
      {dates.map((ymd, col) => {
        if (!ymd) return <View key={col} className="flex-1" />;
        const day = days?.get(ymd);
        const look = day ? dayLook(day, t) : null;
        const isToday = ymd === today;
        const isSelected = ymd === selected;
        return (
          <Pressable
            key={col}
            accessibilityRole="button"
            accessibilityLabel={look ? `${ymd}, ${look.label}` : ymd}
            accessibilityState={{ selected: isSelected }}
            disabled={!onPress}
            onPress={() => onPress?.(ymd)}
            className="flex-1 items-center justify-center"
            style={{ height: RIBBON_HEIGHT + RIBBON_GAP }}>
            {/* Today is a filled circle, the selected day an outlined one. */}
            <View
              className={cn(
                'items-center justify-center rounded-full border-2',
                isToday ? 'border-primary bg-primary' : isSelected ? 'border-foreground' : 'border-transparent',
              )}
              style={{ width: RIBBON_HEIGHT, height: RIBBON_HEIGHT }}>
              <Text
                className={cn(
                  'text-[15px]',
                  isToday || isSelected ? 'font-bold' : 'font-medium',
                  isToday ? 'text-primary-foreground' : look?.tone === 'gray' ? 'text-muted-foreground' : 'text-foreground',
                )}>
                {dayNumber(ymd)}
              </Text>
              {isToday && isSelected && <View className="absolute bottom-1 size-1 rounded-full bg-primary-foreground" />}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}
