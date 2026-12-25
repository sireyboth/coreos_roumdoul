import {
  api,
  ApiError,
  type CalendarDay,
  type DayPart,
  type Employee,
  type Holiday,
  type LeaveType,
  type OvertimeMode,
  type Schedule,
  type ScheduleAssignment,
  type ScheduleSlot,
  type WorkLocation,
  type WorkSchedule,
  type WorkScheduleInput,
} from "@/lib/api";
import type { DayStatus, ReportCodes, StatusLook } from "@/lib/api";
import { COLOR_FILLS, DEFAULT_REPORT_CODES, leaveLook, lookInk } from "@/lib/attendance/status-codes";
import { dateOnly } from "@/lib/date";
import { daysWith, ISSUES, leaveSummary, type IssueKind, type PersonInsight } from "@/lib/attendance-insights";
import { barChartImage, type Bar } from "@/lib/excel/chart-image";
import type { Worksheet } from "exceljs";
import { downloadSheet, downloadWorkbook, styleHeader, today, type SheetColumn } from "@/lib/excel";
import { Lookup, Row, RowError, yesNo, type ImportField, type ImportSpec } from "@/lib/excel/import";
import { translateNow } from "@/lib/i18n";
import { daysOffText, formatMinutes, slotsOn, slotsSummary, WEEK_ORDER, WEEKDAY_SHORT } from "@/lib/schedule";

/*
 * Excel import/export for time and attendance: work schedules, holidays, the
 * roster, days off, attendance records, correction requests, the calendar and
 * the monthly summary payroll reads.
 */

const WEEKDAY = (date: string) => new Date(`${date}T00:00:00`).toLocaleDateString("en-US", { weekday: "short" });

function monthRange(month: string): { from: string; to: string } {
  const [y, m] = month.split("-").map(Number);
  const last = new Date(y, m, 0).getDate();
  return { from: `${month}-01`, to: `${month}-${String(last).padStart(2, "0")}` };
}

// ───────────────────── Picking an employee by ID or name ─────────────────────

/** Rows that point at a person accept their Employee ID, their name, or both. */
const EMPLOYEE_FIELDS: ImportField[] = [
  { key: "employee_code", header: "Employee ID", hint: "Employee ID. Fill this in, or Employee (the name), or both.", example: "E-0001" },
  { key: "employee", header: "Employee", hint: "The employee's full name — used when there is no Employee ID.", example: "Sok Dara" },
];

type EmployeeLookups = { byCode: Lookup<Employee>; byName: Lookup<Employee> };

async function employeeLookups(): Promise<EmployeeLookups> {
  const employees = await api.employees.all();
  return {
    byCode: new Lookup(employees, [(e) => e.employee_code], "employee with the ID"),
    byName: new Lookup(employees, [(e) => e.name], "employee"),
  };
}

function findEmployee(row: Row, lookups: EmployeeLookups): Employee {
  const code = row.text("employee_code");
  const name = row.text("employee");
  if (code) return lookups.byCode.require(code);
  if (name) return lookups.byName.require(name);
  throw new RowError(translateNow("app.excelSpecs.row.needEmployee"));
}

// ─────────────────────────── Work schedules ──────────────────────────
//
// One row per schedule, one column per weekday holding that day's hours as
// text — "08:00-12:00, 13:00-17:00", or "Off" / blank — so a schedule reads
// in Excel the way people describe it.

const OVERTIME_OPTIONS: { value: OvertimeMode; label: string }[] = [
  { value: "off", label: "Off" },
  { value: "after_last_out", label: "After last OUT" },
  { value: "above_scheduled", label: "Above scheduled hours" },
];

/** A day's slots as "08:00-12:00, 13:00-17:00" (the reverse of parseHours). */
function hoursText(slots: ScheduleSlot[]): string {
  if (slots.length === 0) return "Off";
  const parts: string[] = [];
  for (let i = 0; i + 1 < slots.length; i += 2) parts.push(`${slots[i].time.slice(0, 5)}-${slots[i + 1].time.slice(0, 5)}`);
  return parts.join(", ");
}

/**
 * "08:00-12:00, 13:00-17:00" → slots. Each stretch is IN-OUT; a time earlier
 * than the one before it is the next morning (night shifts). "Off" or blank
 * means no hours that day.
 */
function parseHours(text: string, weekday: string): ScheduleSlot[] {
  const value = text.trim();
  if (value === "" || /^(off|-|none|day off)$/i.test(value)) return [];

  const slots: ScheduleSlot[] = [];
  let previous = -1;
  let nextDay = false;

  for (const stretch of value.split(/[,;]/).map((s) => s.trim()).filter(Boolean)) {
    const match = /^(\d{1,2})[:.](\d{2})\s*[-–—]\s*(\d{1,2})[:.](\d{2})$/.exec(stretch);
    if (!match) throw new RowError(translateNow("app.excelSpecs.row.notTimeRange", { day: weekday, text: stretch }));

    for (const [type, h, m] of [["in", match[1], match[2]], ["out", match[3], match[4]]] as const) {
      const hours = Number(h);
      const minutes = Number(m);
      if (hours > 23 || minutes > 59) throw new RowError(translateNow("app.excelSpecs.row.impossibleTime", { day: weekday, text: stretch }));
      const total = hours * 60 + minutes;
      if (previous >= 0 && total <= previous) nextDay = true;
      previous = total;
      slots.push({ type, time: `${String(hours).padStart(2, "0")}:${m}`, next_day: nextDay });
    }
  }

  return slots;
}

/** "Sat, Sun" (or "Saturday, Sunday") → [6, 0]. "None" → no days off. */
export function parseDaysOff(text: string, column: string): number[] {
  if (/^(none|no|-)$/i.test(text.trim())) return [];
  return text
    .split(/[,;\s]+/)
    .filter(Boolean)
    .map((name) => {
      const index = WEEKDAY_SHORT.findIndex((d) => d.toLowerCase() === name.slice(0, 3).toLowerCase());
      if (index < 0) throw new RowError(translateNow("app.excelSpecs.row.notWeekday", { text: name, column }));
      return index;
    });
}

/** For the import review: the problem with a days-off cell, or null. */
export function daysOffProblem(text: string, column: string): string | null {
  try {
    parseDaysOff(text, column);
    return null;
  } catch (err) {
    return err instanceof Error ? err.message : translateNow("app.excelSpecs.row.invalidWeekdays");
  }
}

export async function exportWorkSchedules(): Promise<string> {
  const filename = `work-schedules-${today()}.xlsx`;
  await downloadSheet(filename, {
    name: "Work schedules",
    rows: await api.workSchedules.list(),
    columns: [
      { header: "Name", value: (s) => s.name },
      { header: "Display order", value: (s) => s.sort_order, type: "number" },
      ...WEEK_ORDER.map((weekday) => ({
        header: WEEKDAY_SHORT[weekday],
        value: (s: WorkSchedule) => hoursText(slotsOn(s, weekday)),
        width: 24,
      })),
      { header: "Late after (min)", value: (s) => s.late_grace_minutes, type: "number" },
      { header: "Early leave allowance (min)", value: (s) => s.early_leave_grace_minutes, type: "number" },
      { header: "Unpaid break (min)", value: (s) => (s.is_break_paid ? 0 : s.break_minutes), type: "number" },
      { header: "Usual days off", value: (s) => daysOffText(s.default_days_off) },
      { header: "Overtime", value: (s) => OVERTIME_OPTIONS.find((o) => o.value === s.overtime_mode)?.label },
      { header: "Ignore overtime under (min)", value: (s) => s.overtime_min_minutes, type: "number" },
      { header: "Overtime needs approval", value: (s) => yesNo(s.overtime_requires_approval) },
      { header: "Hours per week", value: (s) => formatMinutes(s.weekly_minutes) },
      { header: "People", value: (s) => s.assigned_count ?? 0, type: "number" },
      { header: "Active", value: (s) => yesNo(s.is_active) },
      { header: "Description", value: (s) => s.description },
    ],
  });
  return filename;
}

const HOURS_HINT = 'Hours as IN-OUT ranges, e.g. "08:00-17:00" or a split shift "08:00-12:00, 13:00-17:00". "Off" or blank = no hours.';

export const workScheduleImport: ImportSpec<{ schedules: Lookup<WorkSchedule> }> = {
  noun: { one: "work schedule", many: "work schedules" },
  templateFile: "work-schedules",
  matching: "app.excelSpecs.matching.schedules",
  notes: [
    "Each weekday column holds that day's hours. Add as many IN-OUT ranges as needed, separated by commas.",
    "A range ending earlier than it starts (22:00-06:00) is a night shift ending the next morning.",
    "Usual days off is a list like \"Sun\" or \"Sat, Sun\" — it's pre-filled when the schedule is assigned.",
  ],
  fields: [
    { key: "name", header: "Name", required: true, hint: "The schedule's name.", example: "Split shift" },
    { key: "sort_order", header: "Display order", type: "number", hint: "Optional. Lowest is listed first, e.g. 1 for the most used schedule.", example: "1" },
    ...WEEK_ORDER.map((weekday) => ({
      key: `day_${weekday}`,
      header: WEEKDAY_SHORT[weekday],
      hint: HOURS_HINT,
      example: weekday === 0 ? "Off" : "08:00-12:00, 13:00-17:00",
      // Checked while reviewing, so a typo is flagged before anything is saved.
      validate: (text: string) => {
        try {
          parseHours(text, WEEKDAY_SHORT[weekday]);
          return null;
        } catch (err) {
          return err instanceof Error ? err.message : translateNow("app.excelSpecs.row.invalidHours");
        }
      },
    })),
    { key: "late_grace_minutes", header: "Late after (min)", type: "integer", hint: "Grace after each IN before it counts as late.", example: "5" },
    { key: "early_leave_grace_minutes", header: "Early leave allowance (min)", type: "integer", hint: "How early an OUT may be before it counts.", example: "0" },
    { key: "break_minutes", header: "Unpaid break (min)", type: "integer", hint: "Only used on days with a single IN-OUT range.", example: "60" },
    { key: "days_off", header: "Usual days off", hint: 'e.g. "Sun" or "Sat, Sun".', example: "Sun", validate: (t) => daysOffProblem(t, "Usual days off") },
    { key: "overtime_mode", header: "Overtime", options: OVERTIME_OPTIONS, hint: "How overtime is counted.", example: "After last OUT" },
    { key: "overtime_min_minutes", header: "Ignore overtime under (min)", type: "integer", hint: "Shorter overtime is ignored.", example: "30" },
    { key: "overtime_requires_approval", header: "Overtime needs approval", type: "boolean", hint: "Yes: a manager must approve it.", example: "Yes" },
    { key: "is_active", header: "Active", type: "boolean", hint: "Yes or No. New schedules are active.", example: "Yes" },
    { key: "description", header: "Description", hint: "Optional." },
  ],
  load: async () => ({ schedules: new Lookup(await api.workSchedules.list(), [(s) => s.name], "work schedule") }),
  save: async (row, ctx) => {
    const payload: WorkScheduleInput = row.pick(
      "name", "late_grace_minutes", "early_leave_grace_minutes", "break_minutes", "overtime_mode",
      "overtime_min_minutes", "overtime_requires_approval", "is_active", "description", "sort_order",
    ) as WorkScheduleInput;

    const anyDay = WEEK_ORDER.some((d) => row.has(`day_${d}`));
    if (anyDay) {
      payload.days = WEEK_ORDER.map((d) => ({ weekday: d, slots: parseHours(row.text(`day_${d}`) ?? "", WEEKDAY_SHORT[d]) })).filter(
        (day) => day.slots.length > 0,
      );
    }

    const daysOff = row.text("days_off");
    if (daysOff !== undefined) payload.default_days_off = parseDaysOff(daysOff, "Usual days off");

    const existing = ctx.schedules.find(row.text("name"));
    if (existing) {
      ctx.schedules.put(await api.workSchedules.update(existing.id, payload));
      return "updated";
    }

    if (!payload.days || payload.days.length === 0) throw new RowError(translateNow("app.excelSpecs.row.scheduleNeedsHours"));
    ctx.schedules.add(await api.workSchedules.create(payload));
    return "created";
  },
};

// ───────────────────────── Schedule assignments ──────────────────────
//
// Who follows which schedule, from when. Importing goes through the same
// rules as the Assign dialog: a new start date takes over from the schedule
// running then, and a row with an end date is temporary.

const ASSIGNMENT_STATE: Record<string, string> = { current: "Current", upcoming: "Upcoming", ended: "Ended" };

export async function exportAssignments(): Promise<string> {
  const filename = `schedule-assignments-${today()}.xlsx`;
  const rows = (await api.scheduleAssignments.list()).sort(
    (a, b) => (a.employee?.name ?? "").localeCompare(b.employee?.name ?? "") || a.effective_from.localeCompare(b.effective_from),
  );

  await downloadSheet(filename, {
    name: "Assignments",
    rows,
    columns: [
      { header: "Employee ID", value: (a) => a.employee?.employee_code },
      { header: "Employee", value: (a) => a.employee?.name },
      { header: "Work schedule", value: (a) => a.work_schedule?.name },
      { header: "From", value: (a) => a.effective_from, type: "date" },
      { header: "To", value: (a) => a.effective_to, type: "date" },
      { header: "Days off", value: (a) => daysOffText(a.days_off) },
      { header: "State", value: (a) => (a.state ? ASSIGNMENT_STATE[a.state] : null) },
      { header: "Notes", value: (a) => a.notes },
    ],
  });
  return filename;
}

type AssignmentCtx = EmployeeLookups & {
  schedules: Lookup<WorkSchedule>;
  // "employeeId|from" → existing assignment, so a re-imported row updates instead of duplicating.
  existing: Map<string, ScheduleAssignment>;
};

export const assignmentImport: ImportSpec<AssignmentCtx> = {
  noun: { one: "assignment", many: "assignments" },
  templateFile: "schedule-assignments",
  matching: "app.excelSpecs.matching.assignments",
  notes: [
    "Leave To empty for an ongoing schedule. With a To date it's temporary — afterwards they go back to their usual schedule.",
    'Days off is a list like "Sun" or "Sat, Sun" ("None" for no days off). Left empty, the schedule\'s usual days off are used.',
    "Days already worked in the period are re-checked against the new schedule; locked months can't be changed.",
  ],
  fields: [
    ...EMPLOYEE_FIELDS,
    { key: "work_schedule", header: "Work schedule", required: true, hint: "One of your work schedules, by name.", example: "Split shift" },
    { key: "effective_from", header: "From", type: "date", required: true, hint: "The first day, YYYY-MM-DD.", example: "2026-10-15" },
    { key: "effective_to", header: "To", type: "date", hint: "The last day, YYYY-MM-DD. Empty = ongoing.", example: "" },
    { key: "days_off", header: "Days off", hint: 'Weekly days off, e.g. "Sun" or "Sat, Sun".', example: "Sun", validate: (t) => daysOffProblem(t, "Days off") },
    { key: "notes", header: "Notes", hint: "Optional." },
  ],
  load: async () => {
    const [lookups, schedules, assignments] = await Promise.all([employeeLookups(), api.workSchedules.list(), api.scheduleAssignments.list()]);
    return {
      ...lookups,
      // Inactive schedules can't be newly assigned, so they aren't offered.
      schedules: new Lookup(schedules.filter((s) => s.is_active), [(s) => s.name], "active work schedule"),
      existing: new Map(assignments.map((a) => [`${a.employee_id}|${a.effective_from}`, a])),
    };
  },
  choices: (ctx) => ({ work_schedule: ctx.schedules.names(), employee: ctx.byName.names() }),
  save: async (row, ctx) => {
    const employee = findEmployee(row, ctx);
    const schedule = ctx.schedules.require(row.text("work_schedule")!);
    const from = row.text("effective_from")!;
    const to = row.text("effective_to") ?? null;
    if (to && to < from) throw new RowError(translateNow("app.excelSpecs.row.toBeforeFrom"));

    const daysOffText = row.text("days_off");
    const daysOff = daysOffText === undefined ? undefined : parseDaysOff(daysOffText, "Days off");
    const existing = ctx.existing.get(`${employee.id}|${from}`);

    if (existing) {
      const unchanged =
        existing.work_schedule?.id === schedule.id &&
        existing.effective_to === to &&
        (daysOff === undefined || [...daysOff].sort().join() === [...existing.days_off].sort().join()) &&
        (!row.has("notes") || existing.notes === row.text("notes"));
      if (unchanged) return "skipped";

      const updated = await api.scheduleAssignments.update(existing.id, {
        work_schedule_id: schedule.id,
        effective_to: to,
        ...(daysOff === undefined ? {} : { days_off: daysOff }),
        ...(row.has("notes") ? { notes: row.text("notes") } : {}),
      });
      ctx.existing.set(`${employee.id}|${from}`, updated);
      return "updated";
    }

    const created = await api.scheduleAssignments.create({
      employee_id: employee.id,
      work_schedule_id: schedule.id,
      effective_from: from,
      effective_to: to,
      days_off: daysOff ?? null,
      notes: row.text("notes") ?? null,
    });
    ctx.existing.set(`${employee.id}|${from}`, created);
    return "created";
  },
};

// ────────────────────────────── Holidays ─────────────────────────────

export async function exportHolidays(): Promise<string> {
  const filename = `holidays-${today()}.xlsx`;
  await downloadSheet(filename, {
    name: "Holidays",
    rows: await api.holidays.all(),
    columns: [
      { header: "Name", value: (h) => h.name },
      { header: "Date", value: (h) => dateOnly(h.date), type: "date" },
      { header: "Day", value: (h) => WEEKDAY(dateOnly(h.date)) },
      { header: "Repeats yearly", value: (h) => yesNo(h.is_recurring_yearly) },
    ],
  });
  return filename;
}

export const holidayImport: ImportSpec<{ holidays: Lookup<Holiday> }> = {
  noun: { one: "holiday", many: "holidays" },
  templateFile: "holidays",
  matching: "app.excelSpecs.matching.holidays",
  fields: [
    { key: "name", header: "Name", required: true, hint: "The holiday's name.", example: "Khmer New Year" },
    { key: "date", header: "Date", type: "date", required: true, hint: "YYYY-MM-DD.", example: "2026-04-14" },
    { key: "is_recurring_yearly", header: "Repeats yearly", type: "boolean", hint: "Yes for a fixed date every year.", example: "No" },
  ],
  load: async () => ({ holidays: new Lookup(await api.holidays.all(), [(h) => dateOnly(h.date)], "holiday") }),
  save: async (row, ctx) => {
    const fields = row.pick("name", "date", "is_recurring_yearly") as Partial<Holiday>;
    const existing = ctx.holidays.find(row.text("date"));
    if (existing) {
      const unchanged =
        existing.name === row.text("name") &&
        (!row.has("is_recurring_yearly") || existing.is_recurring_yearly === row.flag("is_recurring_yearly"));
      if (unchanged) return "skipped";
      ctx.holidays.put(await api.holidays.update(existing.id, fields));
      return "updated";
    }
    ctx.holidays.add(await api.holidays.create(fields));
    return "created";
  },
};

// ─────────────────────────────── Roster ──────────────────────────────
//
// The roster holds one-off changes: "on this date, follow that schedule".

export async function exportRoster(month: string, employee?: { id: number; name: string }): Promise<string> {
  const filename = `roster-${employee ? `${employee.name.replace(/\s+/g, "-").toLowerCase()}-` : ""}${month}.xlsx`;
  await downloadSheet(filename, {
    name: `Roster ${month}`,
    rows: await api.schedules.all({ ...monthRange(month), employeeId: employee?.id }),
    columns: [
      { header: "Date", value: (s) => dateOnly(s.date), type: "date" },
      { header: "Day", value: (s) => WEEKDAY(dateOnly(s.date)) },
      { header: "Employee ID", value: (s) => s.employee?.employee_code },
      { header: "Employee", value: (s) => s.employee?.name },
      { header: "Work schedule", value: (s) => s.work_schedule?.name },
      {
        header: "Hours that day",
        value: (s) => (s.work_schedule ? slotsSummary(slotsOn(s.work_schedule, new Date(`${dateOnly(s.date)}T00:00:00`).getDay())) : null),
        width: 26,
      },
      { header: "Work location", value: (s) => s.work_location?.name },
      { header: "Notes", value: (s) => s.notes },
    ],
  });
  return filename;
}

type RosterCtx = EmployeeLookups & {
  schedules: Lookup<WorkSchedule>;
  locations: Lookup<WorkLocation>;
  // Each month's existing entries, fetched the first time a row needs that month.
  months: Map<string, Promise<Schedule[]>>;
};

export const rosterImport: ImportSpec<RosterCtx> = {
  noun: { one: "roster entry", many: "roster entries" },
  templateFile: "roster",
  matching: "app.excelSpecs.matching.roster",
  notes: [
    "Use the roster for one-off changes. For someone's regular hours, assign them a work schedule instead.",
    "A date already marked as that employee's day off is refused — remove the day off first.",
  ],
  fields: [
    ...EMPLOYEE_FIELDS,
    { key: "date", header: "Date", type: "date", required: true, hint: "YYYY-MM-DD.", example: "2026-10-05" },
    { key: "work_schedule", header: "Work schedule", required: true, hint: "One of your work schedules, by name.", example: "Split shift", aliases: ["Shift"] },
    { key: "work_location", header: "Work location", hint: "Where they work that day, optional.", example: "Phnom Penh HQ" },
    { key: "notes", header: "Notes", hint: "Optional, up to 255 characters." },
  ],
  load: async () => {
    const [lookups, schedules, locations] = await Promise.all([employeeLookups(), api.workSchedules.list(), api.workLocations.all()]);
    return {
      ...lookups,
      schedules: new Lookup(schedules, [(s) => s.name], "work schedule"),
      locations: new Lookup(locations, [(l) => l.name], "work location"),
      months: new Map(),
    };
  },
  choices: (ctx) => ({ work_schedule: ctx.schedules.names(), work_location: ctx.locations.names(), employee: ctx.byName.names() }),
  save: async (row, ctx) => {
    const employee = findEmployee(row, ctx);
    const date = row.text("date")!;
    const schedule = ctx.schedules.require(row.text("work_schedule")!);
    const location = row.text("work_location");

    const payload: { employee_id: number; work_schedule_id: number; date: string; work_location_id?: number | null; notes?: string } = {
      employee_id: employee.id,
      work_schedule_id: schedule.id,
      date,
    };
    if (location) payload.work_location_id = ctx.locations.require(location).id;
    if (row.has("notes")) payload.notes = row.text("notes");

    const month = date.slice(0, 7);
    if (!ctx.months.has(month)) ctx.months.set(month, api.schedules.all(monthRange(month)));
    const existing = (await ctx.months.get(month)!).find((s) => s.employee?.id === employee.id && dateOnly(s.date) === date);

    if (existing) {
      const unchanged =
        existing.work_schedule?.id === schedule.id &&
        (payload.work_location_id === undefined || existing.work_location?.id === payload.work_location_id) &&
        (payload.notes === undefined || existing.notes === payload.notes);
      if (unchanged) return "skipped";
      await api.schedules.update(existing.id, payload);
      return "updated";
    }

    const created = await api.schedules.create(payload);
    (await ctx.months.get(month)!).push({ ...created, employee, work_schedule: schedule } as Schedule);
    return "created";
  },
};

// ────────────────────────────── Days off ─────────────────────────────

export const dayOffImport: ImportSpec<EmployeeLookups> = {
  noun: { one: "day off", many: "days off" },
  templateFile: "days-off",
  matching: "app.excelSpecs.matching.daysOff",
  notes: ["A date with a one-off roster change is refused — remove that roster entry first."],
  fields: [
    ...EMPLOYEE_FIELDS,
    { key: "date", header: "Date", type: "date", required: true, hint: "YYYY-MM-DD.", example: "2026-10-12" },
    { key: "reason", header: "Reason", hint: "Optional, up to 255 characters.", example: "Annual leave" },
  ],
  load: employeeLookups,
  choices: (ctx) => ({ employee: ctx.byName.names() }),
  save: async (row, ctx) => {
    try {
      await api.daysOff.create({ employee_id: findEmployee(row, ctx).id, date: row.text("date")!, reason: row.text("reason") ?? null });
      return "created";
    } catch (err) {
      if (err instanceof ApiError && err.errors?.date?.some((m) => m.includes("already marked"))) return "skipped";
      throw err;
    }
  },
};

// ───────────────────────────── Attendance ────────────────────────────

/** A CSV line → cells, honouring quotes ("a, b" stays one cell, "" is a quote). */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      if (row.some((c) => c !== "")) rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c !== "")) rows.push(row);
  return rows;
}

/** Every column of the server's attendance report, in the order it sends them. */
export const ATTENDANCE_REPORT_COLUMNS = [
  "Employee ID", "Employee", "Branch", "Department", "Team", "Date", "Day type", "Leave / holiday", "Schedule",
  "Expected", "Scans", "Late (min)", "Early leave (min)", "Worked (hours)", "Overtime (hours)",
  "Overtime type", "Overtime status", "Night (hours)", "Status", "Exceptions", "Note",
  "Adjusted by", "Adjusted at", "Adjustment reason", "Adjustment changes",
];

export type AttendanceReportOptions = {
  /** The columns to keep, in the order they should appear. Leave out for all of them as sent. */
  columns?: string[];
  /** Add a "Charts" sheet summarising the rows. */
  charts?: boolean;
  /** Add a "Calendar" sheet: employees down the side, dates across the top. */
  calendar?: boolean;
  /** The company's status codes (Attendance → Status codes), so the Calendar sheet looks like the screen. */
  codes?: ReportCodes;
  /** The dates asked for, so a day nobody has a record for still gets a column. */
  range?: { from: string; to: string };
};

// ───────────────────────── Attendance calendar ───────────────────────

/** The report as it came from the server: its header, and every row as text. */
export type AttendanceReport = { header: string[]; rows: string[][] };

/** The CSV the export endpoint sends, as rows. */
export async function readAttendanceReport(csv: Blob): Promise<AttendanceReport> {
  const [header = [], ...body] = parseCsv((await csv.text()).replace(/^﻿/, ""));
  // The server escapes text that looks like a formula with a leading ' for CSV;
  // neither a workbook cell nor the screen runs formulas, so the escape is taken off again.
  const unescape = (value: string) => (/^'[=+\-@\t\r]/.test(value) ? value.slice(1) : value);
  return { header, rows: body.map((row) => row.map(unescape)) };
}

/** The codes a Calendar cell can show — one list for the cells, the totals and the legend. */
export const CALENDAR_CODES = [
  { code: "P", total: "Present", legend: "Present, on time" },
  { code: "L", total: "Late", legend: "Late" },
  { code: "E", total: "Left early", legend: "Left early" },
  { code: "LE", total: "Late + early", legend: "Late and left early" },
  { code: "M", total: "Missed scan", legend: "Missed a scan" },
  { code: "A", total: "Absent", legend: "Absent" },
  { code: "½", total: "Half-day leave", legend: "Half-day leave, worked the other half" },
  { code: "LV", total: "Leave", legend: "On leave (full day)" },
  { code: "W", total: "Worked off", legend: "Worked on a day off / holiday / leave, or with no schedule" },
  { code: "H", total: "Holiday", legend: "Holiday" },
  { code: "OFF", total: "Off", legend: "Day off / weekly off" },
];

// The day totals under the grid; the rest are only counted per employee.
export const DAILY_TOTALS = ["P", "L", "E", "M", "A"];

/** A leave code that shows in the period, for the legend and the Leave total. */
export type CalendarLeave = { label: string; name: string; look: StatusLook };

/** A legend entry: what the code means, how it looks, and the CALENDAR_CODES code it counts as. */
export type CalendarLegendItem = { label: string; legend: string; code: string; look: StatusLook };

/**
 * A report row's status as one Calendar code; null for days not yet due or
 * with no schedule and no scans. A problem that needs fixing (absent, missed
 * scan) wins over half-day leave; half-day leave wins over late / early.
 * A day with scans is never left blank: worked with no schedule counts as W.
 */
export function calendarCode(status: string, dayType: string, leave: string, late: number, early: number, hasScans = false): string | null {
  if (status === "Absent") return "A";
  if (status === "Incomplete") return "M";
  if (status === "Worked off") return "W";
  // e.g. a new starter scanned before their schedule's From date.
  if (status === "Unscheduled") return hasScans ? "W" : null;
  if (status === "Complete" || status === "In progress") {
    // Half a day's leave comes as "Annual leave (am)" on a work day.
    if (dayType === "Work" && /\((am|pm)\)$/.test(leave)) return "½";
    return late > 0 && early > 0 ? "LE" : late > 0 ? "L" : early > 0 ? "E" : "P";
  }
  if (status === "Off") return dayType === "Leave" ? "LV" : dayType === "Holiday" ? "H" : "OFF";
  return null;
}

/** Every YYYY-MM-DD from `from` to `to`, both included. */
function datesBetween(from: string, to: string): string[] {
  const dates: string[] = [];
  for (const d = new Date(`${from}T00:00:00Z`); d.toISOString().slice(0, 10) <= to; d.setUTCDate(d.getUTCDate() + 1)) {
    dates.push(d.toISOString().slice(0, 10));
  }
  return dates;
}

/**
 * One date for one person. `code` is what it counts as (a CALENDAR_CODES code);
 * `label` is what the cell shows and `look` how — both from Attendance → Status
 * codes: the company's own code for the status, or for leave its type's
 * ("AL", "½SL"). `half` = half-day leave; `unpaid` = leave that lowers pay.
 * `note` = the detail, one fact per line.
 */
export type CalendarCell = { code: string; label: string; note: string; look: StatusLook; half: boolean; unpaid: boolean };

export type CalendarPerson = {
  key: string;
  code: string;
  name: string;
  branch: string;
  /** One per date, in date order; null when there is nothing to mark. */
  cells: (CalendarCell | null)[];
  /** How many cells carry each code. */
  totals: Record<string, number>;
};

export type AttendanceCalendar = {
  dates: string[];
  people: CalendarPerson[];
  /** Per code, how many people carry it on each date. */
  daily: Record<string, number[]>;
  /** Per code, across everyone and every date. */
  totals: Record<string, number>;
  /** The full-day leave codes in the period, in the order first met; each counts as "Leave". */
  leave: CalendarLeave[];
  /** The status codes it was drawn with, for the legend and the workbook's formulas. */
  codes: ReportCodes;
};

/**
 * The report as a grid: a person per row, a date per column. The Report tab,
 * the Calendar sheet and the PDF are all drawn from this, with the company's
 * status codes, so the screen and the files always agree.
 */
export function buildAttendanceCalendar(report: AttendanceReport, range: { from: string; to: string }, codes: ReportCodes = DEFAULT_REPORT_CODES): AttendanceCalendar {
  const { header, rows } = report;
  const at = (row: string[], title: string) => row[header.indexOf(title)] ?? "";
  const dates = datesBetween(range.from, range.to);
  const column = new Map(dates.map((date, i) => [date, i]));
  const zero = () => Object.fromEntries(CALENDAR_CODES.map((c) => [c.code, 0]));

  const daily: Record<string, number[]> = Object.fromEntries(CALENDAR_CODES.map((c) => [c.code, dates.map(() => 0)]));
  const totals = zero();
  // People in the order the server sent them (the company's employee order).
  const people = new Map<string, CalendarPerson>();
  const leave = new Map<string, CalendarLeave>();

  for (const row of rows) {
    const key = at(row, "Employee ID") || at(row, "Employee");
    let person = people.get(key);
    if (!person) {
      person = { key, code: at(row, "Employee ID"), name: at(row, "Employee"), branch: at(row, "Branch"), cells: dates.map(() => null), totals: zero() };
      people.set(key, person);
    }

    const d = column.get(at(row, "Date"));
    const late = Number(at(row, "Late (min)")) || 0;
    const early = Number(at(row, "Early leave (min)")) || 0;
    const code = calendarCode(at(row, "Status"), at(row, "Day type"), at(row, "Leave / holiday"), late, early, at(row, "Scans") !== "");
    if (d === undefined || !code) continue;

    // Leave wears its type's look; a type with no code of its own stays "LV".
    const isLeave = code === "LV" || code === "½";
    const look: StatusLook = isLeave ? leaveLook(codes, at(row, "Leave code")) : codes.statuses[code as DayStatus];
    const label = code === "LV" ? look.code : code === "½" ? `½${look.code === "LV" ? "" : look.code}` : look.code;
    if (code === "LV" && !leave.has(label)) leave.set(label, { label, name: at(row, "Leave / holiday") || "Leave", look });

    person.cells[d] = {
      code,
      label,
      look,
      half: code === "½",
      unpaid: isLeave && at(row, "Leave pay %") === "0",
      note: [
        at(row, "Status"),
        at(row, "Leave / holiday").replace(/\(am\)$/, "(morning)").replace(/\(pm\)$/, "(afternoon)"),
        late > 0 ? `Late ${late} min` : "",
        early > 0 ? `Left early ${early} min` : "",
        at(row, "Scans") ? `Scans: ${at(row, "Scans")}` : "",
        at(row, "Schedule") ? `Schedule: ${at(row, "Schedule")}` : "",
      ]
        .filter(Boolean)
        .join("\n"),
    };
    person.totals[code]++;
    daily[code][d]++;
    totals[code]++;
  }

  return { dates, people: [...people.values()], daily, totals, leave: [...leave.values()], codes };
}

/** The legend: every status with the company's code and look, full-day leave split into the codes in the period. */
export function calendarLegend(calendar: AttendanceCalendar): CalendarLegendItem[] {
  const { codes } = calendar;
  return CALENDAR_CODES.flatMap((c): CalendarLegendItem[] => {
    if (c.code === "LV") {
      return calendar.leave.length > 0
        ? calendar.leave.map((l) => ({ label: l.label, legend: l.name, code: "LV", look: l.look }))
        : [{ label: "LV", legend: c.legend, code: "LV", look: leaveLook(codes, null) }];
    }
    if (c.code === "½") return [{ label: "½", legend: c.legend, code: "½", look: leaveLook(codes, null) }];
    const look = codes.statuses[c.code as DayStatus];
    return [{ label: look.code, legend: c.legend, code: c.code, look }];
  });
}

/** What a code's cells say in the workbook (the company's own code), for its COUNTIF. */
export function calendarLabel(calendar: AttendanceCalendar, code: string): string {
  return code === "LV" || code === "½" ? code : calendar.codes.statuses[code as DayStatus].code;
}

const GRID_BORDER = { style: "thin" as const, color: { argb: "FFE2E8F0" } };
const GRID_BORDERS = { top: GRID_BORDER, left: GRID_BORDER, bottom: GRID_BORDER, right: GRID_BORDER };

/**
 * The Calendar sheet: a row per employee, a column per date, each cell a
 * status code. Totals are COUNTIF formulas, so correcting a cell by hand
 * updates them.
 */
function attendanceCalendar(sheet: Worksheet, calendar: AttendanceCalendar) {
  const { dates, people: everyone } = calendar;
  const oneMonth = dates.length > 0 && dates[0].slice(0, 7) === dates[dates.length - 1].slice(0, 7);

  const first = 3; // the first date column; A and B hold the employee
  const last = first + dates.length - 1;
  const lastRow = everyone.length + 1;
  const letter = (col: number) => sheet.getColumn(col).letter;
  const center = { horizontal: "center" as const };

  // Leave cells show each type's own code ("AL"), half days "½" + it: count those as the code they stand for.
  const leaveLabels = calendar.leave.length > 0 ? calendar.leave.map((l) => l.label) : ["LV"];
  const countFormula = (range: string, code: string) =>
    code === "LV"
      ? `SUMPRODUCT(COUNTIF(${range},{${leaveLabels.map((l) => `"${l}"`).join(",")}}))`
      : code === "½"
        ? `COUNTIF(${range},"½*")`
        : `COUNTIF(${range},"${calendarLabel(calendar, code)}")`;
  // A look as a cell's fill and font, the same as on screen.
  const paint = (cell: ReturnType<typeof sheet.getCell>, look: StatusLook, unpaid = false) => {
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: COLOR_FILLS[look.color].fill } };
    cell.font = { bold: look.bold, color: { argb: `FF${lookInk(look, unpaid).slice(1)}` } };
  };

  const head = sheet.getRow(1);
  ["Employee ID", "Employee", ...dates.map((date) => `${oneMonth ? Number(date.slice(8)) : date.slice(5)}\n${WEEKDAY(date)}`), ...CALENDAR_CODES.map((c) => c.total)].forEach(
    (title, i) => (head.getCell(i + 1).value = title),
  );
  styleHeader(sheet, new Set(), 2);
  head.height = 32;
  for (let col = first; col <= last + CALENDAR_CODES.length; col++) {
    head.getCell(col).alignment = { horizontal: "center", vertical: "middle", wrapText: true };
  }

  everyone.forEach((person, i) => {
    const r = i + 2;
    const line = sheet.getRow(r);
    line.getCell(1).value = person.code || null;
    line.getCell(2).value = person.name;

    person.cells.forEach((day, d) => {
      const cell = line.getCell(first + d);
      cell.border = GRID_BORDERS;
      cell.alignment = center;
      if (!day) return;

      cell.value = day.label;
      paint(cell, day.look, day.unpaid);
      // Hovering a cell shows why it got its code.
      cell.note = day.note;
    });

    CALENDAR_CODES.forEach((c, t) => {
      const cell = line.getCell(last + 1 + t);
      cell.value = { formula: countFormula(`${letter(first)}${r}:${letter(last)}${r}`, c.code), result: person.totals[c.code] };
      cell.alignment = center;
      cell.border = GRID_BORDERS;
    });
  });

  // Day totals under the grid.
  DAILY_TOTALS.forEach((code, t) => {
    const line = sheet.getRow(lastRow + 2 + t);
    line.getCell(2).value = CALENDAR_CODES.find((c) => c.code === code)!.total;
    line.getCell(2).font = { bold: true };
    dates.forEach((_, d) => {
      const col = first + d;
      const cell = line.getCell(col);
      cell.value = { formula: countFormula(`${letter(col)}2:${letter(col)}${lastRow}`, code), result: calendar.daily[code][d] };
      cell.alignment = center;
    });
  });

  // What the codes mean.
  const legendTop = lastRow + DAILY_TOTALS.length + 3;
  sheet.getRow(legendTop).getCell(1).value = "Legend";
  sheet.getRow(legendTop).getCell(1).font = { bold: true };
  calendarLegend(calendar).forEach((c, i) => {
    const line = sheet.getRow(legendTop + 1 + i);
    const code = line.getCell(1);
    code.value = c.label;
    code.alignment = center;
    paint(code, c.look);
    code.border = GRID_BORDERS;
    line.getCell(2).value = c.legend;
  });

  sheet.getColumn(1).width = 13;
  sheet.getColumn(2).width = Math.min(Math.max(12, ...everyone.map((p) => p.name.length)) + 2, 32);
  for (let col = first; col <= last; col++) sheet.getColumn(col).width = 6;
  CALENDAR_CODES.forEach((c, t) => (sheet.getColumn(last + 1 + t).width = Math.max(c.total.length + 2, 8)));
}

// The most bars a chart shows; the table beside it still lists everyone.
const CHART_TOP = 20;

const round2 = (n: number) => Math.round(n * 100) / 100;

type EmployeeTotals = {
  name: string;
  days: number;
  complete: number;
  incomplete: number;
  absent: number;
  lateDays: number;
  lateMinutes: number;
  earlyMinutes: number;
  worked: number;
  overtime: number;
};

/**
 * The Charts sheet. It reads the full report, so it is the same whichever
 * columns were picked for the Attendance sheet.
 */
function attendanceCharts(header: string[], body: string[][]) {
  const at = (row: string[], title: string) => row[header.indexOf(title)] ?? "";
  const num = (row: string[], title: string) => Number(at(row, title)) || 0;

  const statuses = new Map<string, number>();
  const people = new Map<string, EmployeeTotals>();

  for (const row of body) {
    const status = at(row, "Status") || "Unknown";
    statuses.set(status, (statuses.get(status) ?? 0) + 1);

    const key = at(row, "Employee ID") || at(row, "Employee");
    const person = people.get(key) ?? {
      name: at(row, "Employee") || key,
      days: 0, complete: 0, incomplete: 0, absent: 0, lateDays: 0, lateMinutes: 0, earlyMinutes: 0, worked: 0, overtime: 0,
    };
    const late = num(row, "Late (min)");
    person.days++;
    if (status === "Complete") person.complete++;
    if (status === "Incomplete") person.incomplete++;
    if (status === "Absent") person.absent++;
    if (late > 0) person.lateDays++;
    person.lateMinutes += late;
    person.earlyMinutes += num(row, "Early leave (min)");
    person.worked += num(row, "Worked (hours)");
    person.overtime += num(row, "Overtime (hours)");
    people.set(key, person);
  }

  const byStatus = [...statuses].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
  const everyone = [...people.values()].sort((a, b) => a.name.localeCompare(b.name));
  const top = (pick: (p: EmployeeTotals) => number): Bar[] =>
    everyone
      .map((p) => ({ label: p.name, value: round2(pick(p)) }))
      .filter((b) => b.value > 0)
      .sort((a, b) => b.value - a.value)
      .slice(0, CHART_TOP);
  const topNote = everyone.length > CHART_TOP ? ` (top ${CHART_TOP} in the chart)` : "";
  // One person is a table, not a chart.
  const several = everyone.length > 1;
  const worked = top((p) => p.worked);
  const late = top((p) => p.lateMinutes);

  return { byStatus, everyone, topNote, several, worked, late };
}

/**
 * The attendance report comes from the server (it applies the company's time
 * zone and who-can-see-what). It arrives as CSV and is turned into a proper
 * workbook here: real dates and numbers, styled header, filters — only the
 * columns asked for, in the order asked for, plus optional Calendar and Charts sheets.
 */
export async function attendanceReportToExcel(csv: Blob, filename: string, options: AttendanceReportOptions = {}): Promise<string> {
  const report = await readAttendanceReport(csv);
  const { header, rows } = report;
  const minutes = new Set(["Late (min)", "Early leave (min)"]);
  const hours = new Set(["Worked (hours)", "Overtime (hours)", "Night (hours)"]);

  // A column the server no longer sends is skipped rather than written empty.
  const picked = (options.columns ?? header).filter((title) => header.includes(title));

  const columns: SheetColumn<string[]>[] = picked.map((title) => {
    const i = header.indexOf(title);
    return {
      header: title,
      value: (row) => row[i] ?? "",
      type: title === "Date" ? "date" : minutes.has(title) || hours.has(title) ? "number" : "text",
      format: hours.has(title) ? "0.00" : undefined,
      width: title === "Expected" || title === "Scans" || title === "Exceptions" ? 32 : undefined,
    };
  });

  const xlsxName = filename.replace(/\.csv$/i, "") + ".xlsx";

  if ((!options.charts && !options.calendar) || rows.length === 0) {
    await downloadSheet(xlsxName, { name: "Attendance", rows, columns });
    return xlsxName;
  }

  const summary = attendanceCharts(header, rows);
  const reportDates = rows.map((row) => row[header.indexOf("Date")]).filter(Boolean).sort();
  const range = options.range ?? { from: reportDates[0], to: reportDates[reportDates.length - 1] };
  const hoursText = (n: number) => n.toFixed(2);
  const minutesText = (n: number) => `${n} min`;

  await downloadWorkbook(xlsxName, (book) => {
    book.sheet({ name: "Attendance", rows, columns });

    if (options.calendar) book.worksheet("Calendar", (sheet) => attendanceCalendar(sheet, buildAttendanceCalendar(report, range, options.codes)));
    if (!options.charts) return;

    const charts = book.chartSheet("Charts");
    charts.block({
      title: "Days by status",
      rows: summary.byStatus,
      columns: [
        { header: "Status", value: (r) => r.label },
        { header: "Days", value: (r) => r.value, type: "number" },
      ],
      chart: barChartImage(summary.byStatus),
    });

    charts.block({
      title: `Worked hours by employee${summary.several ? summary.topNote : ""}`,
      rows: summary.everyone,
      columns: [
        { header: "Employee", value: (p) => p.name },
        { header: "Days", value: (p) => p.days, type: "number" },
        { header: "Complete", value: (p) => p.complete, type: "number" },
        { header: "Incomplete", value: (p) => p.incomplete, type: "number" },
        { header: "Absent", value: (p) => p.absent, type: "number" },
        { header: "Worked (hours)", value: (p) => round2(p.worked), type: "number", format: "0.00" },
        { header: "Overtime (hours)", value: (p) => round2(p.overtime), type: "number", format: "0.00" },
      ],
      chart: summary.several && summary.worked.length > 0 ? barChartImage(summary.worked, hoursText) : undefined,
    });

    charts.block({
      title: `Late minutes by employee${summary.several ? summary.topNote : ""}`,
      rows: summary.everyone,
      columns: [
        { header: "Employee", value: (p) => p.name },
        { header: "Late days", value: (p) => p.lateDays, type: "number" },
        { header: "Late (min)", value: (p) => p.lateMinutes, type: "number" },
        { header: "Early leave (min)", value: (p) => p.earlyMinutes, type: "number" },
      ],
      chart: summary.several && summary.late.length > 0 ? barChartImage(summary.late, minutesText) : undefined,
    });
  });
  return xlsxName;
}

/**
 * The Late detail view as a workbook: an Overview sheet (one row per
 * person, worst first as shown) and a Detail sheet with every day that
 * matched the chosen issues (or all days), flat so it filters and sorts in Excel.
 */
export async function exportLateDetail(
  people: PersonInsight[],
  options: { kinds: IssueKind[]; minLate: number; allDays?: boolean; from: string; to: string },
): Promise<string> {
  const issueLabel = (kind: IssueKind) => ISSUES.find((i) => i.kind === kind)!.label;
  const rows = people.flatMap((person) => daysWith(person, options.kinds, options.minLate, options.allDays).map((day) => ({ person, day })));
  type Line = (typeof rows)[number];

  const filename = `attendance-detail-${options.from}-to-${options.to}.xlsx`;
  await downloadWorkbook(filename, (book) => {
    book.sheet<PersonInsight>({
      name: "Overview",
      rows: people,
      columns: [
        { header: "Employee ID", value: (p) => p.code },
        { header: "Employee", value: (p) => p.name },
        { header: "Branch", value: (p) => p.branch },
        { header: "Department", value: (p) => p.department },
        { header: "Work days", value: (p) => p.workDays, type: "number" },
        { header: `Late days (≥ ${options.minLate} min)`, value: (p) => p.lateDays, type: "number" },
        { header: "Late %", value: (p) => p.latePct, type: "number", format: "0.0" },
        { header: "Total late (min)", value: (p) => p.lateMinutes, type: "number" },
        { header: "Average late (min)", value: (p) => (p.lateDays ? Math.round(p.lateMinutes / p.lateDays) : 0), type: "number" },
        { header: "Longest late (min)", value: (p) => p.longestLate, type: "number" },
        { header: "Early leaves", value: (p) => p.earlyDays, type: "number" },
        { header: "Early leave (min)", value: (p) => p.earlyMinutes, type: "number" },
        { header: "Missed scans", value: (p) => p.missedDays, type: "number" },
        { header: "Absent", value: (p) => p.absentDays, type: "number" },
        { header: "Absence %", value: (p) => p.absencePct, type: "number", format: "0.0" },
        { header: "Leave days", value: (p) => p.leaveDays, type: "number" },
        { header: "Leave by type", value: leaveSummary },
        { header: "Bradford score", value: (p) => p.bradford, type: "number" },
        { header: "Late pattern", value: (p) => (p.lateWeekday ? `${WEEKDAY_NAMES[p.lateWeekday.weekday]} (${p.lateWeekday.count}×)` : "") },
      ],
    });

    book.sheet<Line>({
      name: "Detail",
      rows,
      columns: [
        { header: "Employee ID", value: (l) => l.person.code },
        { header: "Employee", value: (l) => l.person.name },
        { header: "Branch", value: (l) => l.person.branch },
        { header: "Date", value: (l) => l.day.date, type: "date" },
        { header: "Day", value: (l) => WEEKDAY_NAMES[l.day.weekday] },
        { header: "Day type", value: (l) => l.day.dayType },
        { header: "Leave / holiday", value: (l) => l.day.leave },
        { header: "Schedule", value: (l) => l.day.schedule },
        { header: "Expected in", value: (l) => l.day.expectedIn },
        { header: "Expected out", value: (l) => l.day.expectedOut },
        { header: "In", value: (l) => l.day.in },
        { header: "Out", value: (l) => l.day.out },
        { header: "Late (min)", value: (l) => l.day.late || null, type: "number" },
        { header: "Early leave (min)", value: (l) => l.day.early || null, type: "number" },
        { header: "Issue", value: (l) => l.day.issues.filter((k) => options.kinds.includes(k)).map(issueLabel).join(", ") },
        { header: "Edited", value: (l) => (l.day.edited ? "Yes" : "") },
        { header: "Note", value: (l) => l.day.note, width: 40 },
      ],
    });
  });
  return filename;
}

const WEEKDAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/**
 * HH:MM times on `date` as wall-clock datetimes, in order. A time earlier
 * than the one before it is the next morning (a night shift's OUT).
 */
export function scansOn(date: string, times: string[]): string[] {
  let day = date;
  let previous = "";
  return times.map((time) => {
    if (previous && time <= previous) {
      const next = new Date(`${day}T00:00:00Z`);
      next.setUTCDate(next.getUTCDate() + 1);
      day = next.toISOString().slice(0, 10);
    }
    previous = time;
    return `${day}T${time}`;
  });
}

/** The usual short codes on paper timesheets, by leave type code. */
const LEAVE_SHORT_CODES: Record<string, string[]> = {
  annual: ["AL"],
  sick: ["SL"],
  special: ["SPL"],
  maternity: ["ML"],
  paternity: ["PL"],
  unpaid: ["UL", "UPL", "LWP"],
};

/** Statuses that need nothing recorded: the row is skipped. */
const NOTHING_TO_RECORD = ["absent", "a", "off", "day off", "weekly off", "holiday", "ph", "upcoming", "unscheduled", "not recorded"];
const PRESENT = ["present", "p", "late", "worked"];
/** The attendance export's statuses for a day with scans. Its rows without scans are skipped. */
const EXPORT_WORKED = ["complete", "incomplete", "in progress", "worked off"];

type AttendanceImportCtx = EmployeeLookups & { leaveTypes: Lookup<LeaveType>; leaveList: string };

/** "AL (Annual leave)": what to write in Status for each leave type. */
const leaveLabel = (t: LeaveType) => (LEAVE_SHORT_CODES[t.code] ? `${LEAVE_SHORT_CODES[t.code][0]} (${t.name})` : t.name);

/**
 * The times in a Scans cell. Also reads the export's own format
 * ("IN 08:00, OUT 17:00 (adjusted)"): the labels are dropped, since the
 * schedule decides which scan is an IN and which an OUT.
 */
function scanTimes(text: string): string[] {
  return text
    .replace(/\([^)]*\)/g, " ")
    .replace(/\b(in|out|extra)\b/gi, " ")
    .split(/[,;\s]+/)
    .filter(Boolean)
    .map((t) => {
      const match = /^(\d{1,2})[:.](\d{2})$/.exec(t);
      if (!match || Number(match[1]) > 23 || Number(match[2]) > 59) throw new RowError(translateNow("app.excelSpecs.row.notScanTime", { text: t }));
      return `${match[1].padStart(2, "0")}:${match[2]}`;
    });
}

/** "AL", "Annual leave", "AL AM", "SL (afternoon)" → the leave type and which part of the day. */
function leaveOn(status: string, ctx: AttendanceImportCtx): { type: LeaveType; part: DayPart } {
  const half = /[\s(]*(am|pm|morning|afternoon)\)?$/i.exec(status);
  const part: DayPart = !half ? "full" : /^(am|morning)$/i.test(half[1]) ? "am" : "pm";
  const name = half ? status.slice(0, half.index).trim() : status;
  const type = ctx.leaveTypes.find(name);
  if (!type) {
    throw new RowError(translateNow("app.excelSpecs.row.unknownStatus", { text: status, list: ctx.leaveList }));
  }
  if (part !== "full" && !type.allow_half_day) throw new RowError(translateNow("app.excelSpecs.row.noHalfDay", { type: type.name }));
  return { type, part };
}

export const attendanceImport: ImportSpec<AttendanceImportCtx> = {
  noun: { one: "attendance record", many: "attendance records" },
  templateFile: "attendance",
  matching: "app.excelSpecs.matching.attendance",
  notes: (ctx) => [
    'Scans: every scan of the day, in order — e.g. "08:00, 12:00, 13:00, 17:00" for a split shift. Times are on the company\'s clock. The export\'s "IN 08:00, OUT 17:00" works too.',
    "A time earlier than the one before it is read as the next morning (night shifts).",
    `Status: leave it empty or write Present for a worked day. For leave, write the leave type — ${ctx.leaveList} — and leave Scans empty. Add AM or PM for half a day, e.g. "AL PM" (scans for the half worked can go in Scans).`,
    "Absent, Off and Holiday rows are skipped: nothing needs recording for them.",
    "A file from the attendance export can be imported as it is: Complete, Incomplete, In progress and Worked off rows bring in their scans; Upcoming, Unscheduled and Not recorded rows are skipped.",
    "Reason is optional.",
  ],
  settings: [
    {
      key: "approve",
      label: "app.excelSpecs.settings.approveNow",
      description: "app.excelSpecs.settings.approveNowHint",
      default: true,
    },
  ],
  fields: [
    ...EMPLOYEE_FIELDS,
    { key: "date", header: "Date", type: "date", required: true, hint: "The work day, YYYY-MM-DD.", example: "2026-09-10" },
    {
      key: "status",
      header: "Status",
      hint: "Empty or Present for a worked day; a leave type such as AL or SL for leave (no scans needed).",
      example: "Present",
      aliases: ["Leave type"],
    },
    { key: "scans", header: "Scans", hint: "The day's scan times, comma-separated, 24-hour HH:MM. Not needed for leave.", example: "08:00, 12:00, 13:00, 17:00" },
    { key: "reason", header: "Reason", hint: "Optional: why it is being added, e.g. where it came from.", example: "Imported from paper timesheet" },
  ],
  load: async () => {
    const [lookups, types] = await Promise.all([employeeLookups(), api.leave.types()]);
    return {
      ...lookups,
      leaveList: types.map(leaveLabel).join(", "),
      leaveTypes: new Lookup(types, [(t) => t.code, (t) => t.name, (t) => t.name_km, ...[0, 1, 2].map((i) => (t: LeaveType) => LEAVE_SHORT_CODES[t.code]?.[i])], "leave type"),
    };
  },
  choices: (ctx) => ({ employee: ctx.byName.names() }),
  save: async (row, ctx, settings) => {
    const employee = findEmployee(row, ctx);
    const date = row.text("date")!;
    const status = row.text("status")?.trim() ?? "";
    const reason = row.text("reason")?.trim() || undefined;
    const times = scanTimes(row.text("scans") ?? "");
    const statusKey = status.toLowerCase().replace(/[_\s]+/g, " ");
    if (NOTHING_TO_RECORD.includes(statusKey)) return "skipped";
    if (EXPORT_WORKED.includes(statusKey) && times.length === 0) return "skipped";
    const isPresent = status === "" || PRESENT.includes(statusKey) || EXPORT_WORKED.includes(statusKey);

    let leave: { type: LeaveType; part: DayPart } | null = null;
    if (!isPresent) {
      leave = leaveOn(status, ctx);
      if (leave.part === "full" && times.length > 0) throw new RowError(translateNow("app.excelSpecs.row.fullDayNoScans", { type: leave.type.name }));
    } else if (times.length === 0) {
      throw new RowError(translateNow("app.excelSpecs.row.fillScans"));
    }

    if (leave) {
      try {
        await api.requests.create({
          employee_id: employee.id,
          leave_type_id: leave.type.id,
          start_date: date,
          end_date: date,
          day_part: leave.part,
          reason,
          approve: settings.approve,
        });
      } catch (err) {
        // The same leave imported twice is already there.
        if (err instanceof ApiError && Object.values(err.errors ?? {}).flat().some((m) => m.startsWith("Already "))) {
          if (times.length === 0) return "skipped";
        } else throw err;
      }
      if (times.length === 0) return "created";
    }

    const correction = await api.attendanceCorrections.create({
      employee_id: employee.id,
      date,
      reason: reason ?? (leave ? `Imported with ${leave.type.name} (${leave.part.toUpperCase()})` : "Imported from Excel"),
      scans: scansOn(date, times),
    });

    if (settings.approve) {
      try {
        await api.attendanceCorrections.approve(correction.id);
      } catch (err) {
        const message = err instanceof ApiError ? err.message : translateNow("app.excelSpecs.row.couldntApprove");
        throw new RowError(translateNow("app.excelSpecs.row.notApproved", { error: message }));
      }
    }
    return "created";
  },
};

// ───────────────────────────── Corrections ───────────────────────────

const localTime = (iso: string) => {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

/** A UTC timestamp as the viewer's calendar day (Cambodia is a day ahead of UTC until 07:00). */
const localDay = (iso: string | null) => {
  if (!iso) return null;
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export async function exportCorrections(): Promise<string> {
  const filename = `attendance-corrections-${today()}.xlsx`;
  await downloadSheet(filename, {
    name: "Corrections",
    rows: await api.attendanceCorrections.all(),
    columns: [
      { header: "Employee ID", value: (c) => c.employee?.employee_code },
      { header: "Employee", value: (c) => c.employee?.name },
      { header: "Missed day", value: (c) => dateOnly(c.date), type: "date" },
      // "08:00 IN, 17:30 OUT" — the label when the employee gave one.
      { header: "Scans to add", value: (c) => (c.requested_scan_list ?? c.requested_times.map((at) => ({ at, type: null }))).map((s) => [localTime(s.at), s.type?.toUpperCase()].filter(Boolean).join(" ")).join(", ") },
      { header: "Reason", value: (c) => c.reason, width: 40 },
      { header: "Status", value: (c) => c.status.charAt(0).toUpperCase() + c.status.slice(1) },
      { header: "Requested by", value: (c) => c.requested_by?.name },
      { header: "Requested on", value: (c) => localDay(c.created_at), type: "date" },
      { header: "Reviewed by", value: (c) => c.reviewed_by?.name },
      { header: "Reviewed on", value: (c) => localDay(c.reviewed_at), type: "date" },
      { header: "Review notes", value: (c) => c.review_notes },
    ],
  });
  return filename;
}

// ────────────────────────────── Calendar ─────────────────────────────

const ATTENDANCE_LABEL: Record<string, string> = {
  present: "Present",
  late: "Late",
  absent: "Absent",
  incomplete: "Missing a scan",
  worked: "Worked",
};

const DAY_TYPE_LABEL: Record<string, string> = {
  work: "Work day",
  holiday: "Holiday",
  day_off: "Day off",
  weekly_off: "Weekly off",
  leave: "On leave",
  none: "",
};

/** One day as a short cell: the hours and how it went, or why there was no work. */
function dayCell(day: CalendarDay): string {
  if (day.type === "holiday") return day.label ? `Holiday: ${day.label}` : "Holiday";
  if (day.type === "day_off") return "Day off";
  if (day.type === "leave") return day.label ? `Leave: ${day.label}` : "On leave";
  if (day.type === "weekly_off") return day.attendance ? `Off · ${ATTENDANCE_LABEL[day.attendance]}` : "Weekly off";
  const parts = [day.schedule ? slotsSummary(day.schedule.slots) : null, day.attendance ? ATTENDANCE_LABEL[day.attendance] : null].filter(Boolean);
  return parts.join(" · ");
}

/** Everyone's month as a grid: one row per employee, one column per day. */
export async function exportTeamCalendar(month: string, branchId?: number): Promise<string> {
  const data = await api.calendar.team(month, branchId);
  const days = data.employees[0]?.days.map((d) => d.date) ?? [];
  type Person = (typeof data.employees)[number];

  const filename = `team-calendar-${month}.xlsx`;
  await downloadSheet(filename, {
    name: `Team ${month}`,
    rows: data.employees,
    columns: [
      { header: "Employee ID", value: (e: Person) => e.employee_code },
      { header: "Employee", value: (e: Person) => e.name },
      { header: "Branch", value: (e: Person) => e.branch },
      ...days.map((date, i) => ({
        header: `${Number(date.slice(8))} ${WEEKDAY(date)}`,
        value: (e: Person) => (e.days[i] ? dayCell(e.days[i]) : ""),
        width: 18,
      })),
      { header: "Work days", value: (e: Person) => e.summary.work_days, type: "number" as const },
      { header: "Present", value: (e: Person) => e.summary.present, type: "number" as const },
      { header: "Late", value: (e: Person) => e.summary.late, type: "number" as const },
      { header: "Absent", value: (e: Person) => e.summary.absent, type: "number" as const },
      { header: "Missing a scan", value: (e: Person) => e.summary.incomplete, type: "number" as const },
      { header: "Holidays", value: (e: Person) => e.summary.holidays, type: "number" as const },
      { header: "Days off", value: (e: Person) => e.summary.days_off, type: "number" as const },
      { header: "Worked", value: (e: Person) => formatMinutes(e.summary.worked_minutes) },
      { header: "Overtime", value: (e: Person) => formatMinutes(e.summary.overtime_minutes) },
    ],
  });
  return filename;
}

/** One person's month, a row per day. */
export async function exportMonthCalendar(month: string, employeeId?: number): Promise<string> {
  const data = await api.calendar.month(month, employeeId);
  const filename = `calendar-${data.employee.name.replace(/\s+/g, "-").toLowerCase()}-${month}.xlsx`;
  await downloadSheet(filename, {
    name: month,
    rows: data.days,
    columns: [
      { header: "Date", value: (d) => d.date, type: "date" },
      { header: "Day", value: (d) => WEEKDAY(d.date) },
      { header: "Type", value: (d) => DAY_TYPE_LABEL[d.type] ?? d.type },
      { header: "Holiday / note", value: (d) => (d.type === "work" ? d.holiday : d.label) },
      { header: "Work schedule", value: (d) => d.schedule?.name },
      { header: "Hours", value: (d) => (d.schedule ? slotsSummary(d.schedule.slots) : null), width: 26 },
      { header: "Work location", value: (d) => d.work_location },
      { header: "Scans", value: (d) => (d.scans ?? []).join(", ") },
      { header: "Attendance", value: (d) => (d.attendance ? ATTENDANCE_LABEL[d.attendance] : null) },
      { header: "Late (min)", value: (d) => d.late_minutes, type: "number" },
      { header: "Worked", value: (d) => (d.worked_minutes ? formatMinutes(d.worked_minutes) : null) },
      { header: "Overtime", value: (d) => (d.overtime_minutes ? formatMinutes(d.overtime_minutes) : null) },
    ],
  });
  return filename;
}
