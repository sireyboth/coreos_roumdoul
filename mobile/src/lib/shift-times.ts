// The times of a day as minutes from midnight, for the drawings on My attendance.
// 06:00 the next morning is 1800, so a night shift runs forward like any other.
import type { CalendarDay } from '@/lib/api';
import { minutesOf } from '@/lib/time';

const DAY = 1440;

export type Span = { from: number; to: number };

const isNight = (day: CalendarDay) => !!day.schedule?.slots.some((slot) => slot.next_day);

/** The planned hours, or null with no shift. */
export function shiftSpan(day: CalendarDay): Span | null {
  const slots = (day.schedule?.slots ?? []).map((slot) => minutesOf(slot.time) + (slot.next_day ? DAY : 0));
  return slots.length > 0 ? { from: slots[0], to: slots[slots.length - 1] } : null;
}

/** The scans in order. They come as "HH:MM" only, so the ones after midnight are worked out. */
export function scanMinutes(day: CalendarDay): number[] {
  const shift = shiftSpan(day);
  let before = 0;
  return (day.scans ?? []).map((time, i) => {
    let minutes = minutesOf(time);
    // Only the morning OUT of a night shift was scanned: it belongs to the end of the shift.
    if (i === 0 && shift && isNight(day) && Math.abs(minutes + DAY - shift.to) < Math.abs(minutes - shift.from)) minutes += DAY;
    while (minutes < before) minutes += DAY;
    before = minutes;
    return minutes;
  });
}

/** Today while checked in: each IN up to its OUT, and the open one up to now (same as Home). */
export function minutesSoFar(day: CalendarDay, now: number): number {
  const scans = scanMinutes(day);
  let total = 0;
  for (let i = 0; i < scans.length; i += 2) total += Math.max(0, (scans[i + 1] ?? now) - scans[i]);
  return total;
}

/**
 * From the earliest to the latest time of the month. Days of the same kind share it, so they can be
 * compared; night shifts have their own, or both kinds would be squeezed into a third of the width.
 */
export function monthSpan(days: CalendarDay[], day: CalendarDay): Span {
  const all = days
    .filter((other) => isNight(other) === isNight(day))
    .flatMap((other) => {
      const shift = shiftSpan(other);
      return [...scanMinutes(other), ...(shift ? [shift.from, shift.to] : [])];
    });
  return all.length > 1 ? { from: Math.min(...all), to: Math.max(...all) } : { from: 8 * 60, to: 17 * 60 };
}

/**
 * The same span as a clock line, "06:00 … 18:00". It starts on a multiple of 3 hours and is a
 * multiple of 6 long, so its start, middle and end are all round times.
 */
export function clockLine(days: CalendarDay[], day: CalendarDay): Span {
  const span = monthSpan(days, day);
  const from = Math.floor(span.from / 180) * 180;
  return { from, to: from + Math.max(1, Math.ceil((span.to - from) / 360)) * 360 };
}

/** A place on a span, 0 to 100. */
export function placeOn({ from, to }: Span, minutes: number): number {
  return Math.max(0, Math.min(100, ((minutes - from) / Math.max(1, to - from)) * 100));
}
