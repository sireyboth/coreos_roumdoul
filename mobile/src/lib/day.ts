// How a calendar day is shown everywhere in the app: its colour and its words.
// What happened wins over what was planned: a work day you were late on shows "Late";
// a work day still ahead shows the shift.
import type { CalendarDay, EmployeeRequest, LateEarlyDetails, RequestStatus } from '@/lib/api';
import type { Tone } from '@/lib/brand';
import type { Lang, TFunction } from '@/lib/i18n';
import { formatDays } from '@/lib/time';

export type DayLook = { tone: Tone; label: string };

export function dayLook(day: CalendarDay, t: TFunction): DayLook {
  switch (day.attendance) {
    case 'present':
      return { tone: 'green', label: t('dayResult.present') };
    case 'late':
      return { tone: 'amber', label: t('dayResult.late') };
    case 'absent':
      return { tone: 'red', label: t('dayResult.absent') };
    case 'incomplete':
      return { tone: 'red', label: t('dayResult.incomplete') };
    case 'worked':
      return { tone: 'green', label: t('dayResult.worked') };
  }

  switch (day.type) {
    case 'holiday':
      return { tone: 'violet', label: day.holiday ?? day.label ?? t('dayType.holiday') };
    case 'leave':
      return { tone: 'blue', label: day.leave?.type ?? day.label ?? t('dayType.leave') };
    case 'day_off':
      return { tone: 'gray', label: t('dayType.day_off') };
    case 'weekly_off':
      return { tone: 'gray', label: t('dayType.weekly_off') };
    case 'work':
      return { tone: 'accent', label: day.schedule?.name ?? t('dayType.work') };
    default:
      return { tone: 'gray', label: t('dayType.none') };
  }
}

/** A day's word and colour. More exact than the calendar's: which scan is missing, left early. */
export function dayStatus(day: CalendarDay, today: string, t: TFunction): DayLook {
  if (day.date === today && isWorkingNow(day)) return { tone: day.attendance === 'late' ? 'amber' : 'accent', label: t('attendance.working') };
  if (day.attendance === 'incomplete') {
    if (day.exceptions?.includes('missing_in')) return { tone: 'red', label: t('fixScan.noIn') };
    if (day.exceptions?.includes('missing_out')) return { tone: 'red', label: t('fixScan.noOut') };
  }
  if (day.attendance === 'present') return day.early_leave_minutes ? { tone: 'amber', label: t('lateEarly.titleEarly') } : { tone: 'green', label: t('common.onTime') };
  if (day.type === 'work' && !day.attendance) return { tone: 'gray', label: t('attendance.comingUp') };
  return dayLook(day, t);
}

/** "08:00 – 17:00": the first IN and last OUT of the day's shift, or null with no shift. */
export function shiftHours(day: CalendarDay): string | null {
  const slots = day.schedule?.slots ?? [];
  if (slots.length === 0) return null;
  return `${slots[0].time} – ${slots[slots.length - 1].time}`;
}

/** The IN and OUT of a day. With one scan, the server says which of the two is missing. */
export function firstAndLast(day: CalendarDay): { first: string | null; last: string | null } {
  const scans = day.scans ?? [];
  if (scans.length === 1 && day.exceptions?.includes('missing_in')) return { first: null, last: scans[0] };
  return { first: scans[0] ?? null, last: scans.length > 1 ? scans[scans.length - 1] : null };
}

/** Today only: checked in and not out yet, so the next scan is an OUT. */
export function isWorkingNow(day: CalendarDay): boolean {
  return (day.scans?.length ?? 0) % 2 === 1 && day.attendance !== 'incomplete';
}

/** A day with nothing to work: the calendar shows it in a soft colour instead of white. */
export function isOffDay(day: CalendarDay): boolean {
  return day.type === 'holiday' || day.type === 'day_off' || day.type === 'weekly_off' || day.type === 'leave';
}

/** A leave request's status colour: waiting amber, approved green, rejected red, cancelled grey. */
export const STATUS_TONE: Record<RequestStatus, Tone> = { pending: 'amber', approved: 'green', rejected: 'red', cancelled: 'gray' };

/**
 * The time asked for on a late / early request, or null for leave. Decided by `type`: leave keeps
 * other notes in `details` too (e.g. after a manager changes its type).
 */
export function lateEarlyOf(request: Pick<EmployeeRequest, 'type' | 'details'>): LateEarlyDetails | null {
  const details = request.details;
  if (request.type !== 'late_early' || !details || (details.kind !== 'late' && details.kind !== 'early')) return null;
  return { kind: details.kind, time: String(details.time ?? ''), minutes: Number(details.minutes ?? 0) };
}

// The server writes request labels in English, so the app says late / early in its own words, and
// uses a leave type's own Khmer name when the app is in Khmer.
export function requestTitle(request: EmployeeRequest, lang: Lang, t: TFunction): string {
  const lateEarly = lateEarlyOf(request);
  if (lateEarly) return t(lateEarly.kind === 'late' ? 'lateEarly.titleLate' : 'lateEarly.titleEarly');
  return lang === 'km' && request.leave_type?.name_km ? request.leave_type.name_km : request.label;
}

/** How much was asked for: "2 days", or "60 min late". */
export function requestAmount(request: EmployeeRequest, t: TFunction): string {
  const lateEarly = lateEarlyOf(request);
  if (lateEarly) return t(lateEarly.kind === 'late' ? 'common.minLate' : 'common.minEarly', { n: lateEarly.minutes });
  return request.days === 1 ? t('common.day') : t('common.days', { n: formatDays(request.days) });
}

/** "Arrive at 09:00" / "Leave at 16:00". */
export function lateEarlyTime(details: LateEarlyDetails, t: TFunction): string {
  return `${t(details.kind === 'late' ? 'lateEarly.arriveAt' : 'lateEarly.leaveAt')} ${details.time}`;
}
