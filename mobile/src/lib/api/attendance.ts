// Attendance: the signed-in employee's own day and scans. Same endpoints and shapes as the
// web app's frontend/src/lib/api/attendance.ts, trimmed to the fields the app reads.

import { request } from './client';
import type { RequestStatus } from './requests';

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
  day: { worked_minutes: number; late_minutes: number; scheduled_minutes: number } | null;
};

export type ScanInput = { qr_token?: string; latitude?: number; longitude?: number };

export type ScanResult = {
  event: { id: number; event_time: string; work_location: { id: number; name: string } | null; distance_meters: number | null };
  /** The expected slot this scan answered (null if it matched none, e.g. an extra scan). */
  slot: TodaySlot | null;
  day: { slots: TodaySlot[]; worked_minutes: number } | null;
  /** e.g. "IN recorded at 08:07 (expected 08:00) — 2 min late." In the app's language. */
  message: string;
};

/**
 * Where one scan was made. Coordinates come as decimal strings ("11.5564000"); they're empty
 * when the phone had no GPS fix (a QR scan alone) or the scan was added by HR.
 */
export type ScanPlace = {
  id: number;
  /** qr | gps | correction (approved fix) | adjustment (HR) */
  method: string | null;
  latitude: string | null;
  longitude: string | null;
  /** From the work location, when both points are known. */
  distance_meters: number | null;
  work_location: { id: number; name: string; address: string | null; latitude: string | null; longitude: string | null } | null;
};

/** One recorded day: the expected scans next to what happened. */
export type AttendanceDay = {
  id: number;
  date: string;
  kind: DayKind;
  /** Empty on a day with nothing planned. */
  slots: TodaySlot[];
  /** Every scan in order, with the part it played, and where it was made. */
  scans: { at: string; role: 'in' | 'out' | 'extra'; scan?: ScanPlace | null }[];
  /** What was off about the day: "missing_in", "missing_out", "absent", "late", … */
  exceptions: string[];
};

export type ScanType = 'in' | 'out';

/** A request to add scans that were missed. A manager approves it, then the scans count. */
export type AttendanceCorrection = {
  id: number;
  employee_id: number;
  /** Starts with the day: "2026-12-18T00:00:00.000000Z". */
  date: string;
  reason: string;
  /** Times in UTC: show them with localClock(). */
  requested_scan_list: { at: string; type: ScanType | null }[];
  status: RequestStatus;
  /** What the manager wrote when answering. */
  review_notes: string | null;
  reviewed_by: { id: number; name: string } | null;
};

export type CorrectionInput = {
  employee_id: number;
  date: string;
  reason: string;
  /** On the company's clock: "2026-12-18T17:00". */
  scans: string[];
  /** What each of `scans` is, at the same position. */
  scan_types: ScanType[];
};

/** The ranking as the app uses it: only your own rank and the numbers behind it. */
export type MyRanking = {
  month: string;
  ranked: number;
  me: { rank: number; score: number; scheduled_days: number; present_days: number; on_time_days: number; late_minutes: number } | null;
};

export const attendanceApi = {
  attendance: {
    today: () => request<AttendanceToday>('/attendance/today'),
    // One scan: the person's schedule decides whether it's an IN or an OUT.
    scan: (data: ScanInput) => request<ScanResult>('/attendance/scan', { method: 'POST', body: JSON.stringify(data) }),
    // Top employees of a month ("2026-11"); the app reads only `me`.
    ranking: (month: string) => request<MyRanking>(`/attendance/ranking?month=${month}`),
    // employeeId keeps it to one person: without it a manager would get the whole company.
    days: (employeeId: number, from: string, to: string) =>
      request<{ data: AttendanceDay[] }>(`/attendance?employee_id=${employeeId}&from=${from}&to=${to}&per_page=100`).then((page) => page.data),
  },
  corrections: {
    // A manager's answer holds everyone they manage, so keep only this person's own.
    mine: (employeeId: number, from: string) =>
      request<{ data: AttendanceCorrection[] }>(`/attendance/corrections?from=${from}&per_page=500`).then((page) =>
        page.data.filter((correction) => correction.employee_id === employeeId),
      ),
    create: (data: CorrectionInput) => request<AttendanceCorrection>('/attendance/corrections', { method: 'POST', body: JSON.stringify(data) }),
    cancel: (id: number) =>
      request<AttendanceCorrection>(`/attendance/corrections/${id}/cancel`, { method: 'POST', body: JSON.stringify({ review_notes: null }) }),
  },
};
