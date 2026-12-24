// The signed-in person's own attendance as a file: which days, the table, and its PDF / Excel form.
// Every number comes from the server (GET /calendar); here they are only listed and added up.
import { api, type CalendarDay, type MyEmployee } from '@/lib/api';
import { dayStatus, firstAndLast, shiftHours } from '@/lib/day';
import type { Lang, TFunction } from '@/lib/i18n';
import { addDays, addMonths, dateRange, formatDays, formatMinutes, fullDate, monthOf, startOfWeek, weekdayShort } from '@/lib/time';
import { buildXlsx, type Cell } from '@/lib/xlsx';

export type Period = 'week' | 'month' | 'year';
export type Range = { from: string; to: string };

/** The days a choice covers, never past today. Month and year follow the month on the screen. */
export function rangeOf(period: Period, month: string, today: string): Range {
  if (period === 'week') return { from: startOfWeek(today), to: today };
  const [from, end] =
    period === 'month' ? [`${month}-01`, addDays(`${addMonths(month, 1)}-01`, -1)] : [`${month.slice(0, 4)}-01-01`, `${month.slice(0, 4)}-12-31`];
  return { from, to: end < today ? end : today };
}

export type AttendanceReport = {
  employee: MyEmployee;
  company: string;
  range: Range;
  today: string;
  days: CalendarDay[];
};

/** Asks the server for every month the range touches (a week can touch two). */
export async function loadReport(range: Range, today: string, company: string): Promise<AttendanceReport> {
  const wanted: string[] = [];
  for (let month = monthOf(range.from); month <= monthOf(range.to); month = addMonths(month, 1)) wanted.push(month);
  const [employee, ...months] = await Promise.all([api.profile.employee(), ...wanted.map((month) => api.calendar.month(month))]);

  const days = months
    .flatMap((month) => month.days)
    .filter((day) => day.date >= range.from && day.date <= range.to)
    // Before they started there is nothing to report, unless a scan says otherwise.
    .filter((day) => !!day.scans?.length || (day.type !== 'none' && (!employee.hire_date || day.date >= employee.hire_date)));
  return { employee, company, range, today, days };
}

/** Same counting as the server's month summary: any day with a scan is a day present. */
function totalsOf(days: CalendarDay[]) {
  const count = (test: (day: CalendarDay) => boolean) => days.filter(test).length;
  const sum = (value: (day: CalendarDay) => number | null | undefined) => days.reduce((total, day) => total + (value(day) ?? 0), 0);
  return {
    present: count((day) => !!day.attendance && day.attendance !== 'absent'),
    late: count((day) => day.attendance === 'late'),
    missed: count((day) => day.attendance === 'incomplete'),
    absent: count((day) => day.attendance === 'absent'),
    leave: sum((day) => (day.leave ? (day.leave.part === 'full' ? 1 : 0.5) : 0)),
    lateMinutes: sum((day) => day.late_minutes),
    earlyMinutes: sum((day) => day.early_leave_minutes),
    worked: sum((day) => day.worked_minutes),
    overtime: sum((day) => day.overtime_minutes),
  };
}

function statusLabel(day: CalendarDay, today: string, t: TFunction): string {
  // A past work day the server holds nothing for (e.g. before attendance was switched on).
  if (day.type === 'work' && !day.attendance && day.date < today) return t('export.notRecorded');
  return dayStatus(day, today, t).label;
}

type Column = { label: string; width: number; cell: (day: CalendarDay) => Cell; total?: Cell; /** Numbers sit on the right. */ right?: boolean };

/** The one list of columns both files are made from, so they always agree. */
function columnsOf(report: AttendanceReport, t: TFunction, lang: Lang): Column[] {
  const totals = totalsOf(report.days);
  const minutes = (value: number | null | undefined) => (value ? { minutes: value } : null);
  const columns: (Column | false)[] = [
    { label: t('export.date'), width: 18, cell: (day) => ({ date: day.date }), total: t('export.total') },
    { label: t('export.day'), width: 7, cell: (day) => weekdayShort(day.date, lang) },
    { label: t('export.status'), width: 24, cell: (day) => statusLabel(day, report.today, t) },
    { label: t('calendar.shift'), width: 16, cell: shiftHours },
    { label: t('home.checkIn'), width: 11, cell: (day) => firstAndLast(day).first },
    { label: t('home.checkOut'), width: 11, cell: (day) => firstAndLast(day).last },
    // Only when a day has more than one IN and OUT; otherwise it repeats the two columns before it.
    report.days.some((day) => (day.scans?.length ?? 0) > 2) && { label: t('calendar.scans'), width: 26, cell: (day) => day.scans?.join('  ') ?? null },
    { label: t('export.lateMin'), width: 11, cell: (day) => day.late_minutes || null, total: totals.lateMinutes, right: true },
    { label: t('export.earlyMin'), width: 13, cell: (day) => day.early_leave_minutes || null, total: totals.earlyMinutes, right: true },
    { label: t('calendar.worked'), width: 12, cell: (day) => minutes(day.worked_minutes), total: { minutes: totals.worked }, right: true },
    { label: t('export.overtime'), width: 12, cell: (day) => minutes(day.overtime_minutes), total: { minutes: totals.overtime }, right: true },
  ];
  return columns.filter((column) => column !== false);
}

function infoOf({ employee, range }: AttendanceReport, t: TFunction, lang: Lang): [string, string][] {
  const name = [employee.name, employee.name_km].filter((part, i, all) => part && all.indexOf(part) === i).join(' · ');
  const lines: [string, string | null][] = [
    [t('export.employee'), name],
    [t('export.employeeId'), employee.employee_code],
    [t('export.branch'), employee.branch],
    [t('export.period'), dateRange(range.from, range.to, lang)],
  ];
  return lines.filter((line): line is [string, string] => !!line[1]);
}

/** "attendance-E-001-2026-12-01-to-2026-12-24": Latin only, safe on every phone. */
export function fileName({ employee, range }: AttendanceReport): string {
  const who = (employee.employee_code ?? '').replace(/[^A-Za-z0-9-]+/g, '-');
  return ['attendance', who, range.from, 'to', range.to].filter(Boolean).join('-');
}

export function reportXlsx(report: AttendanceReport, t: TFunction, lang: Lang): Uint8Array {
  const columns = columnsOf(report, t, lang);
  return buildXlsx({
    name: t('export.report'),
    title: `${report.company} - ${t('export.report')}`,
    info: infoOf(report, t, lang),
    headers: columns.map((column) => column.label),
    rows: report.days.map((day) => columns.map((column) => column.cell(day))),
    totals: columns.map((column) => column.total ?? null),
    widths: columns.map((column) => column.width),
  });
}

const esc = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** A cell as the PDF prints it: 21/12/2026, 8:30. */
function printed(cell: Cell): string {
  if (cell === null) return '';
  if (typeof cell !== 'object') return esc(String(cell));
  if ('date' in cell) return cell.date.split('-').reverse().join('/');
  return `${Math.floor(cell.minutes / 60)}:${String(cell.minutes % 60).padStart(2, '0')}`;
}

// Printed colours on white paper, so not the app's theme colours (those change with dark mode).
const INK: Record<string, string> = { green: '#047857', amber: '#B45309', red: '#B91C1C', blue: '#1D4ED8', violet: '#6D28D9' };

/** The report as a page for the phone's own print engine, which joins Khmer letters correctly. */
export function reportHtml(report: AttendanceReport, t: TFunction, lang: Lang): string {
  const columns = columnsOf(report, t, lang);
  const totals = totalsOf(report.days);
  const count = (n: number) => (n === 1 ? t('common.day') : t('common.days', { n: formatDays(n) }));
  const tiles: [string, string][] = [
    [t('dayResult.present'), count(totals.present)],
    [t('dayResult.late'), count(totals.late)],
    [t('dayResult.incomplete'), count(totals.missed)],
    [t('dayResult.absent'), count(totals.absent)],
    [t('dayType.leave'), count(totals.leave)],
    [t('calendar.worked'), formatMinutes(totals.worked, lang)],
  ];
  const row = (day: CalendarDay) => {
    const known = !(day.type === 'work' && !day.attendance);
    const ink = known ? INK[dayStatus(day, report.today, t).tone] : undefined;
    return `<tr>${columns
      .map((column) => `<td${column.right ? ' class="r"' : ''}${ink && column.label === t('export.status') ? ` style="color:${ink};font-weight:600"` : ''}>${printed(column.cell(day))}</td>`)
      .join('')}</tr>`;
  };

  return `<!DOCTYPE html>
<html lang="${lang}"><head><meta charset="utf-8"><title>${esc(fileName(report))}</title>
<style>
  @page { size: A4; margin: 36px; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body { margin: 0; color: #1F1A17; font: 9px/1.6 -apple-system, Roboto, "Noto Sans Khmer", "Khmer Sangam MN", "Khmer UI", "Leelawadee UI", sans-serif; }
  .company { margin: 0; color: #8A5A34; font-size: 11px; font-weight: 600; }
  h1 { margin: 0 0 8px; font-size: 20px; line-height: 1.5; }
  .info { display: flex; flex-wrap: wrap; gap: 4px 28px; padding-bottom: 10px; border-bottom: 2px solid #8A5A34; }
  .info span, .tile span { display: block; color: #6B635E; font-size: 8px; }
  .info b { font-size: 10px; }
  .tiles { display: flex; gap: 6px; margin: 12px 0; }
  .tile { flex: 1; padding: 6px 8px; border-radius: 6px; background: #F7F1EB; }
  .tile b { font-size: 12px; }
  table { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
  thead { display: table-header-group; }
  tr { break-inside: avoid; page-break-inside: avoid; }
  th { padding: 5px 4px; background: #6B4226; color: #FFF; text-align: left; font-size: 8px; line-height: 1.5; }
  td { padding: 3.5px 4px; border-bottom: 1px solid #EAE3DD; }
  .r { text-align: right; }
  .total td { border-top: 1.5px solid #6B4226; border-bottom: 0; font-weight: 700; }
  footer { margin-top: 10px; color: #6B635E; font-size: 8px; }
</style></head><body>
  <p class="company">${esc(report.company)}</p>
  <h1>${esc(t('export.report'))}</h1>
  <div class="info">${infoOf(report, t, lang).map(([label, value]) => `<div><span>${esc(label)}</span><b>${esc(value)}</b></div>`).join('')}</div>
  <div class="tiles">${tiles.map(([label, value]) => `<div class="tile"><span>${esc(label)}</span><b>${esc(value)}</b></div>`).join('')}</div>
  <table>
    <thead><tr>${columns.map((column) => `<th${column.right ? ' class="r"' : ''}>${esc(column.label)}</th>`).join('')}</tr></thead>
    <tbody>${report.days.map(row).join('')}
    <tr class="total">${columns.map((column) => `<td${column.right ? ' class="r"' : ''}>${printed(column.total ?? null)}</td>`).join('')}</tr></tbody>
  </table>
  <footer>${esc(fullDate(report.today, lang))}</footer>
</body></html>`;
}
