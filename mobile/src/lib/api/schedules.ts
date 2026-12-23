// The employee's own calendar: what was planned each day (shift, day off, holiday, leave)
// and, for days already started, what happened. Same endpoint and shapes as the web app's
// frontend/src/lib/api/schedules.ts. The server only ever returns the signed-in person's month.

import { request } from './client';

export type CalendarDayType = 'work' | 'holiday' | 'day_off' | 'weekly_off' | 'leave' | 'none';

/** "worked" = scans on a day with nothing planned (a day off, or no schedule). */
export type CalendarAttendance = 'present' | 'late' | 'absent' | 'incomplete' | 'worked';

/** A slot as the calendar shows it: "08:00 IN", "06:00 OUT (next day)". */
export type ScheduleSlot = { type: 'in' | 'out'; time: string; next_day: boolean };

export type CalendarDay = {
  date: string;
  type: CalendarDayType;
  label: string | null;
  holiday?: string | null;
  /** Approved leave on the date: the whole day (type "leave"), or a morning / afternoon. */
  leave?: { type: string; part: 'full' | 'am' | 'pm' } | null;
  schedule: { id: number; name: string; slots: ScheduleSlot[] } | null;
  work_location: string | null;
  /** null for future days and days with nothing planned. */
  attendance: CalendarAttendance | null;
  late_minutes: number | null;
  early_leave_minutes?: number | null;
  worked_minutes?: number | null;
  overtime_minutes?: number | null;
  /** Every scan of the day as HH:MM, in order. */
  scans?: string[];
  /** What was off about the day: "missing_in", "missing_out", "absent", "late", … */
  exceptions?: string[];
};

export type CalendarSummary = {
  work_days: number;
  holidays: number;
  days_off: number;
  leave_days?: number;
  present: number;
  late: number;
  absent: number;
  incomplete: number;
  worked_minutes: number;
  overtime_minutes: number;
};

export type CalendarMonth = {
  employee: { id: number; name: string };
  month: string;
  /** Today in the company's time zone. */
  today: string;
  timezone: string;
  summary: CalendarSummary;
  days: CalendarDay[];
};

export const schedulesApi = {
  calendar: {
    // month: "2026-12".
    month: (month: string) => request<CalendarMonth>(`/calendar?month=${month}`),
  },
};
