// Time and date helpers, same results as the web app's frontend/src/lib/schedule.ts.
// Western digits for times and dates in both languages (project rule); only the
// weekday and month names change.
//
// Dates travel as "YYYY-MM-DD" strings (the server's own calendar days). They are turned
// into a Date at noon UTC whenever a weekday is needed, so no time zone can shift the day.
import type { Lang } from '@/lib/i18n';

const WEEKDAYS: Record<Lang, { short: string[]; long: string[] }> = {
  en: {
    short: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    long: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
  },
  km: {
    short: ['អា', 'ច', 'អ', 'ពុ', 'ព្រ', 'សុ', 'ស'],
    long: ['អាទិត្យ', 'ច័ន្ទ', 'អង្គារ', 'ពុធ', 'ព្រហស្បតិ៍', 'សុក្រ', 'សៅរ៍'],
  },
};

const MONTHS: Record<Lang, { short: string[]; long: string[] }> = {
  en: {
    short: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
    long: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  },
  km: {
    // Khmer month names are already short.
    short: ['មករា', 'កុម្ភៈ', 'មីនា', 'មេសា', 'ឧសភា', 'មិថុនា', 'កក្កដា', 'សីហា', 'កញ្ញា', 'តុលា', 'វិច្ឆិកា', 'ធ្នូ'],
    long: ['មករា', 'កុម្ភៈ', 'មីនា', 'មេសា', 'ឧសភា', 'មិថុនា', 'កក្កដា', 'សីហា', 'កញ្ញា', 'តុលា', 'វិច្ឆិកា', 'ធ្នូ'],
  },
};

/** "08:07" from an ISO time, read as written (the API sends the company's own offset). */
export function clock(iso: string | null | undefined): string {
  if (!iso) return '--:--';
  const match = /T(\d{2}:\d{2})/.exec(iso);
  return match ? match[1] : iso;
}

/** "17:01" on the phone's clock, from a time the server sent in UTC. */
export function localClock(iso: string): string {
  const date = new Date(iso);
  return clockOf(date.getHours() * 60 + date.getMinutes());
}

/** Minutes from midnight as a time: 485 → "08:05"; 1500 → "01:00" (the next morning). */
export function clockOf(minutes: number): string {
  const inDay = minutes % 1440;
  return `${String(Math.floor(inDay / 60)).padStart(2, '0')}:${String(inDay % 60).padStart(2, '0')}`;
}

/** The other way round: "08:05" → 485. */
export function minutesOf(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

/** "8h 30m" / "8ម៉ោង 30នាទី". */
export function formatMinutes(minutes: number, lang: Lang = 'en'): string {
  const total = Math.max(0, Math.round(minutes));
  const h = Math.floor(total / 60);
  const m = total % 60;
  const [hu, mu] = lang === 'km' ? ['ម៉ោង', 'នាទី'] : ['h', 'm'];
  if (h === 0) return `${m}${mu}`;
  return m === 0 ? `${h}${hu}` : `${h}${hu} ${m}${mu}`;
}

/** Leave days: 12 → "12", 1.5 → "1.5". */
export function formatDays(days: number): string {
  return Number.isInteger(days) ? String(days) : days.toFixed(1);
}

/** "08:30" — hours and minutes, for a live timer. */
export function hoursMinutes(minutes: number): string {
  const total = Math.max(0, Math.floor(minutes));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

// ── Calendar days ("YYYY-MM-DD") ───────────────────────────────────

function toDate(ymd: string): Date {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12));
}

function fromDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Today on the phone's clock. Prefer the server's `today` (company time zone) when you have it. */
export function todayYmd(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export function addDays(ymd: string, days: number): string {
  const date = toDate(ymd);
  date.setUTCDate(date.getUTCDate() + days);
  return fromDate(date);
}

/** 0 = Sunday … 6 = Saturday. */
export function weekdayOf(ymd: string): number {
  return toDate(ymd).getUTCDay();
}

/** The Monday of the week holding this day (weeks start on Monday, as in Cambodia). */
export function startOfWeek(ymd: string): string {
  return addDays(ymd, -((weekdayOf(ymd) + 6) % 7));
}

/** "2026-12" from "2026-12-21". */
export function monthOf(ymd: string): string {
  return ymd.slice(0, 7);
}

/** "2027-01" from ("2026-12", 1). */
export function addMonths(month: string, count: number): string {
  const [y, m] = month.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1 + count, 1, 12));
  return fromDate(date).slice(0, 7);
}

/** Every day of a month, as "YYYY-MM-DD". */
export function daysOfMonth(month: string): string[] {
  const first = `${month}-01`;
  const days: string[] = [];
  for (let day = first; monthOf(day) === month; day = addDays(day, 1)) days.push(day);
  return days;
}

export function dayNumber(ymd: string): number {
  return Number(ymd.slice(8, 10));
}

// ── Words ──────────────────────────────────────────────────────────

/** Short weekday names starting on Monday, for a calendar's header row. */
export function weekdayHeaders(lang: Lang): string[] {
  const names = WEEKDAYS[lang].short;
  return [...names.slice(1), names[0]];
}

export function weekdayShort(ymd: string, lang: Lang): string {
  return WEEKDAYS[lang].short[weekdayOf(ymd)];
}

export function weekdayLong(ymd: string, lang: Lang): string {
  return WEEKDAYS[lang].long[weekdayOf(ymd)];
}

/** "Mon 21 Dec" / "ច 21 ធ្នូ". */
export function shortDate(ymd: string, lang: Lang = 'en'): string {
  return `${weekdayShort(ymd, lang)} ${dayNumber(ymd)} ${MONTHS[lang].short[Number(ymd.slice(5, 7)) - 1]}`;
}

/** "Monday, 21 December" / "ថ្ងៃច័ន្ទ 21 ធ្នូ". */
export function longDate(ymd: string, lang: Lang = 'en'): string {
  const month = MONTHS[lang].long[Number(ymd.slice(5, 7)) - 1];
  return lang === 'km'
    ? `ថ្ងៃ${weekdayLong(ymd, lang)} ${dayNumber(ymd)} ${month}`
    : `${weekdayLong(ymd, lang)}, ${dayNumber(ymd)} ${month}`;
}

/** "December 2026" / "ធ្នូ 2026" from "2026-12". */
export function monthLabel(month: string, lang: Lang = 'en'): string {
  return `${MONTHS[lang].long[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`;
}

/** "December" / "ធ្នូ" from "2026-12" or a full date; short: "Dec". */
export function monthName(ymd: string, lang: Lang, size: 'short' | 'long' = 'long'): string {
  return MONTHS[lang][size][Number(ymd.slice(5, 7)) - 1];
}

/** "21 Dec" … "23 Dec 2026", or one date when both are the same day. */
export function dateRange(start: string, end: string, lang: Lang = 'en'): string {
  const short = (ymd: string) => `${dayNumber(ymd)} ${MONTHS[lang].short[Number(ymd.slice(5, 7)) - 1]}`;
  if (start === end) return `${shortDate(start, lang)} ${start.slice(0, 4)}`;
  return `${short(start)} – ${short(end)} ${end.slice(0, 4)}`;
}

/** The phone's own day for a server time, as "YYYY-MM-DD". */
export function localDay(iso: string): string {
  const date = new Date(iso);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/** "2 March 2024": a date where the weekday means nothing (a start date, a payday). */
export function fullDate(ymd: string, lang: Lang = 'en'): string {
  return `${dayNumber(ymd)} ${monthLabel(monthOf(ymd), lang)}`;
}

/** Minutes between two moments; `to` defaults to now. */
export function minutesBetween(fromIso: string, to: Date = new Date()): number {
  return Math.max(0, (to.getTime() - Date.parse(fromIso)) / 60000);
}
