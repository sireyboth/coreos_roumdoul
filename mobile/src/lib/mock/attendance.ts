// DESIGN PREVIEW DATA — not real. Used by the scan and "My attendance" screens until they are
// connected to the backend (POST /attendance/scan and GET /attendance?from=&to=).
// When wiring the backend: delete this file and fix the imports that break.

export type ScanType = 'in' | 'out';

/** What the server will answer after a scan (the real one also has the full day). */
export type ScanPreview = {
  type: ScanType;
  at: string; // "08:07"
  late_minutes: number;
  early_minutes: number;
  place: string;
};

/** A pretend scan: check in a little late, check out on time. */
export function previewScan(type: ScanType): ScanPreview {
  const now = new Date();
  const at = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  return type === 'in'
    ? { type, at, late_minutes: 7, early_minutes: 0, place: 'Showroom, Toul Kork' }
    : { type, at, late_minutes: 0, early_minutes: 0, place: 'Showroom, Toul Kork' };
}

export type DayStatus = 'on_time' | 'late' | 'early' | 'missed' | 'day_off' | 'leave' | 'holiday' | 'today';

export type HistoryDay = {
  date: string; // "2026-12-21"
  status: DayStatus;
  label?: string; // leave type or holiday name
  in?: string; // actual check-in "08:27"
  out?: string; // actual check-out "17:35"
  late_minutes?: number;
  worked_minutes?: number;
};

// Same shift every working day in the preview.
export const PREVIEW_SHIFT = { name: 'Showroom Shift', in: '08:30', out: '17:30' };

/** December 2026 up to the 21st, newest first, with a bit of everything. */
export const PREVIEW_MONTH: HistoryDay[] = [
  { date: '2026-12-21', status: 'today', in: '08:37', late_minutes: 7 },
  { date: '2026-12-20', status: 'day_off' },
  { date: '2026-12-19', status: 'on_time', in: '08:24', out: '17:34', worked_minutes: 490 },
  { date: '2026-12-18', status: 'late', in: '08:52', out: '17:31', late_minutes: 22, worked_minutes: 459 },
  { date: '2026-12-17', status: 'on_time', in: '08:20', out: '17:40', worked_minutes: 500 },
  { date: '2026-12-16', status: 'leave', label: 'Annual leave' },
  { date: '2026-12-15', status: 'on_time', in: '08:28', out: '17:33', worked_minutes: 485 },
  { date: '2026-12-14', status: 'early', in: '08:25', out: '16:10', worked_minutes: 405 },
  { date: '2026-12-13', status: 'day_off' },
  { date: '2026-12-12', status: 'on_time', in: '08:18', out: '17:30', worked_minutes: 492 },
  { date: '2026-12-11', status: 'missed', in: '08:29' },
  { date: '2026-12-10', status: 'holiday', label: 'Human Rights Day' },
  { date: '2026-12-09', status: 'on_time', in: '08:26', out: '17:38', worked_minutes: 492 },
  { date: '2026-12-08', status: 'late', in: '08:41', out: '17:30', late_minutes: 11, worked_minutes: 469 },
  { date: '2026-12-07', status: 'on_time', in: '08:22', out: '17:31', worked_minutes: 489 },
  { date: '2026-12-06', status: 'day_off' },
  { date: '2026-12-05', status: 'on_time', in: '08:27', out: '17:36', worked_minutes: 489 },
  { date: '2026-12-04', status: 'on_time', in: '08:15', out: '17:32', worked_minutes: 497 },
  { date: '2026-12-03', status: 'on_time', in: '08:29', out: '17:30', worked_minutes: 481 },
  { date: '2026-12-02', status: 'on_time', in: '08:21', out: '17:45', worked_minutes: 504 },
  { date: '2026-12-01', status: 'on_time', in: '08:25', out: '17:30', worked_minutes: 485 },
];
