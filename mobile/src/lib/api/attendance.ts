// Attendance: the signed-in employee's own day. Same endpoints and shapes as the web app's
// frontend/src/lib/api/attendance.ts, trimmed to the fields the app reads.

import { request } from './client';

export type SlotStatus = 'ok' | 'late' | 'early' | 'missing' | 'pending';

/** One expected scan of the day (check in or check out) and whether it happened. */
export type TodaySlot = {
  sequence: number;
  type: 'in' | 'out';
  expected_at: string; // ISO time with the company's offset, e.g. "2026-12-21T08:00:00+07:00"
  actual_at: string | null; // null = not scanned yet
  late_minutes: number;
  early_minutes: number;
  status: SlotStatus;
};

export type DayKind = 'work' | 'holiday' | 'day_off' | 'weekly_off' | 'leave' | 'unscheduled';

export type AttendanceToday = {
  date: string; // "2026-12-21"
  kind: DayKind;
  label: string | null; // e.g. "Public holiday: ..." or "Annual leave"
  schedule: string | null; // e.g. "Office 08:00–17:00"
  /** Automatic attendance: slots fill themselves in, nothing to scan. */
  auto: boolean;
  slots: TodaySlot[];
  /** The next slot still to scan, if any. */
  next: TodaySlot | null;
  day: { worked_minutes: number; late_minutes: number } | null;
};

export const attendanceApi = {
  attendance: {
    today: () => request<AttendanceToday>('/attendance/today'),
  },
};
