// Small time helpers, same results as the web app's frontend/src/lib/schedule.ts.
// Western digits for times and dates (project rule), whatever the language.

/** "08:07" from an ISO time, read as written (the API sends the company's own offset). */
export function clock(iso: string | null | undefined): string {
  if (!iso) return '—';
  const match = /T(\d{2}:\d{2})/.exec(iso);
  return match ? match[1] : iso;
}

/** "8h", "8h 30m", "45m". */
export function formatMinutes(minutes: number): string {
  const total = Math.max(0, Math.round(minutes));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m}m`;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "Mon 21 Dec" from "2026-12-21". Built by hand so it looks the same on every phone. */
export function shortDate(ymd: string): string {
  const [y, m, d] = ymd.split('-').map(Number);
  // Noon UTC: the weekday can't slip to the day before/after in any time zone.
  const date = new Date(Date.UTC(y, m - 1, d, 12));
  return `${WEEKDAYS[date.getUTCDay()]} ${d} ${MONTHS[m - 1]}`;
}
