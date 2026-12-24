"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp, FileDown, FileSpreadsheet, FileText, GripVertical } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { currentMonth, parseDate, shiftMonth } from "@/components/dashboard/schedules/calendar-shared";
import { useMe } from "@/contexts/me-context";
import { useApi } from "@/hooks/use-api";
import { useStatusCodes } from "@/hooks/use-status-codes";
import { api, ApiError, Employee } from "@/lib/api";
import { buildInsights, ISSUES, type IssueKind } from "@/lib/attendance-insights";
import { withBusy } from "@/lib/busy";
import { PDF_CALENDAR_MAX_DAYS, saveAttendancePdf } from "@/lib/pdf/attendance";
import { ATTENDANCE_REPORT_COLUMNS, attendanceReportToExcel, buildAttendanceCalendar, readAttendanceReport } from "@/lib/excel/specs/time";
import { useT } from "@/lib/i18n";
import { isFileReadyToShare } from "@/lib/export/download";
import { notifyError, notifySuccess } from "@/lib/notify";
import { cn } from "@/lib/utils";

const SELECT_CLASS = "h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm outline-none";

// The choices made last time, kept in this browser so the next export starts from them.
const LAYOUT_KEY = "attendance-export-layout";

type Format = "excel" | "pdf";

type PdfChoices = { calendar: boolean; detail: boolean; kinds: IssueKind[]; minLate: number };

type Layout = { format: Format; order: string[]; hidden: string[]; charts: boolean; calendar: boolean; pdf: PdfChoices };

const DEFAULT_PDF: PdfChoices = { calendar: true, detail: true, kinds: ["late", "missed", "absent"], minLate: 1 };

function defaultLayout(): Layout {
  return { format: "excel", order: [...ATTENDANCE_REPORT_COLUMNS], hidden: [], charts: true, calendar: true, pdf: DEFAULT_PDF };
}

function loadLayout(): Layout {
  try {
    const saved = JSON.parse(window.localStorage.getItem(LAYOUT_KEY) ?? "null") as Partial<Layout> | null;
    if (!saved || !Array.isArray(saved.order)) return defaultLayout();
    // Columns added to the report since the layout was saved go at the end, ticked.
    const known = saved.order.filter((c) => ATTENDANCE_REPORT_COLUMNS.includes(c));
    return {
      format: saved.format === "pdf" ? "pdf" : "excel",
      order: [...known, ...ATTENDANCE_REPORT_COLUMNS.filter((c) => !known.includes(c))],
      hidden: (saved.hidden ?? []).filter((c) => known.includes(c)),
      charts: saved.charts ?? true,
      calendar: saved.calendar ?? true,
      pdf: { ...DEFAULT_PDF, ...saved.pdf },
    };
  } catch {
    return defaultLayout();
  }
}

function saveLayout(layout: Layout) {
  try {
    window.localStorage.setItem(LAYOUT_KEY, JSON.stringify(layout));
  } catch {
    // Private windows can refuse storage; the export still works, it just isn't remembered.
  }
}

function move<T>(list: T[], from: number, to: number): T[] {
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

// Matches the limit the server enforces, so the button explains itself instead of failing.
const MAX_DAYS = 366;

function monthRange(month: string): { from: string; to: string } {
  const first = parseDate(`${month}-01`);
  const lastDay = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  return { from: `${month}-01`, to: `${month}-${String(lastDay).padStart(2, "0")}` };
}

function daysBetween(from: string, to: string): number {
  return Math.round((parseDate(to).getTime() - parseDate(from).getTime()) / 86_400_000);
}

/**
 * Exports the attendance report as an Excel workbook or a PDF report. Managers
 * can pick one employee or everyone; with `employee` set, the report is locked
 * to that person; with neither, it's the signed-in person's own records (the
 * server enforces that).
 */
export function AttendanceExportDialog({
  open,
  onOpenChange,
  month = currentMonth(),
  employee,
  canPickEmployee = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The month the page is showing — the report starts on it. */
  month?: string;
  /** Lock the report to this one employee. */
  employee?: { id: number; name: string };
  /** Show the "who" picker (managers only). Ignored when `employee` is set. */
  canPickEmployee?: boolean;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent variant="drawer" className="sm:max-w-4xl">
        {/* Mounted only while open, so every visit starts from fresh defaults. */}
        <ExportForm month={month} employee={employee} canPickEmployee={canPickEmployee} onDone={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function ExportForm({
  month,
  employee,
  canPickEmployee,
  onDone,
}: {
  month: string;
  employee?: { id: number; name: string };
  canPickEmployee: boolean;
  onDone: () => void;
}) {
  const t = useT();
  const { me } = useMe();
  // The company's status codes, so the files look like the screen.
  const statusCodes = useStatusCodes();
  const initial = monthRange(month);
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);
  const [employeeId, setEmployeeId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  // Only mounted while the dialog is open, so this always runs in the browser.
  const [layout, setLayout] = useState(loadLayout);

  const picked = layout.order.filter((c) => !layout.hidden.includes(c));
  const showPicker = canPickEmployee && !employee;

  const { data: sorted, error: employeesError } = useApi(
    showPicker ? () => api.employees.list().then((res) => [...res.data].sort((a, b) => a.name.localeCompare(b.name))) : null,
    [showPicker],
    { keepPrevious: true },
  );
  const employees: Employee[] | null = sorted ?? (employeesError ? [] : null);

  const span = from && to ? daysBetween(from, to) : null;
  const rangeProblem =
    !from || !to
      ? t("attendance.report.range.bothDates")
      : span! < 0
        ? t("attendance.report.range.endBeforeStart")
        : span! > MAX_DAYS
          ? t("attendance.report.range.tooLong")
          : null;

  function applyMonth(target: string) {
    const range = monthRange(target);
    setFrom(range.from);
    setTo(range.to);
  }

  const pdf = layout.format === "pdf";
  // A month and a bit fits the calendar grid on one landscape page.
  const calendarFits = span !== null && span + 1 <= PDF_CALENDAR_MAX_DAYS;
  const pdfProblem = pdf && layout.pdf.detail && layout.pdf.kinds.length === 0 ? t("attendance.exportDialog.pdf.pickOne") : null;
  const setPdf = (choices: Partial<PdfChoices>) => setLayout({ ...layout, pdf: { ...layout.pdf, ...choices } });
  const blocked = rangeProblem !== null || (pdf ? pdfProblem !== null : picked.length === 0);

  async function handleDownload(e: React.FormEvent) {
    e.preventDefault();
    if (blocked) return;

    setError(null);
    setDownloading(true);
    saveLayout(layout);

    try {
      const chosenId = employee?.id ?? (employeeId ? Number(employeeId) : undefined);
      const { blob, filename } = await withBusy(() => api.attendance.export({ from, to, employee_id: chosenId }));

      if (pdf) {
        const report = await readAttendanceReport(blob);
        const chosen = employee?.name ?? employees?.find((e) => e.id === chosenId)?.name;
        const sameMonth = from.slice(0, 7) === to.slice(0, 7) && from.endsWith("-01") && to === monthRange(from.slice(0, 7)).to;
        await saveAttendancePdf({
          company: me?.company?.name ?? "Business OS",
          generatedBy: me?.user.name,
          periodLabel: sameMonth
            ? parseDate(from).toLocaleDateString("en-GB", { month: "long", year: "numeric" })
            : `${parseDate(from).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })} – ${parseDate(to).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}`,
          range: { from, to },
          scope: chosen ?? (canPickEmployee ? "All employees" : "My attendance"),
          people: buildInsights(report, layout.pdf.minLate),
          calendar: layout.pdf.calendar && calendarFits ? buildAttendanceCalendar(report, { from, to }, statusCodes) : null,
          detail: layout.pdf.detail ? { kinds: layout.pdf.kinds, minLate: layout.pdf.minLate } : null,
          minLate: layout.pdf.minLate,
        });
        onDone();
        return;
      }

      const saved = await attendanceReportToExcel(blob, filename, {
        columns: picked,
        charts: layout.charts,
        calendar: layout.calendar,
        range: { from, to },
        codes: statusCodes,
      });
      // On phones the share sheet is now asking what to do with it: nothing is downloaded yet.
      if (!isFileReadyToShare()) notifySuccess(t("common.excel.downloaded"), saved);
      onDone();
    } catch (err) {
      notifyError(err);
      setError(err instanceof ApiError ? (err.errors ? Object.values(err.errors)[0][0] : err.message) : t("common.message.somethingWrong"));
    } finally {
      setDownloading(false);
    }
  }

  return (
    <>
      <DialogHeader icon={FileDown} tone="indigo">
        <DialogTitle>{employee ? t("attendance.exportDialog.titleFor", { name: employee.name }) : t("attendance.exportDialog.title")}</DialogTitle>
        <DialogDescription>{t("attendance.exportDialog.description")}</DialogDescription>
      </DialogHeader>

      <form onSubmit={handleDownload} className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label={t("attendance.exportDialog.format.label")}>
          {(
            [
              { id: "excel", icon: FileSpreadsheet, title: t("attendance.exportDialog.format.excelTitle"), text: t("attendance.exportDialog.format.excelText") },
              { id: "pdf", icon: FileText, title: t("attendance.exportDialog.format.pdfTitle"), text: t("attendance.exportDialog.format.pdfText") },
            ] as const
          ).map((option) => (
            <button
              key={option.id}
              type="button"
              role="radio"
              aria-checked={layout.format === option.id}
              onClick={() => setLayout({ ...layout, format: option.id })}
              className={cn(
                "flex items-start gap-3 rounded-xl border p-3 text-left transition-colors",
                layout.format === option.id ? "border-primary bg-primary/5 ring-1 ring-primary" : "border-border hover:bg-accent/40",
              )}
            >
              <option.icon className={cn("mt-0.5 size-5 shrink-0", layout.format === option.id ? "text-primary" : "text-muted-foreground")} />
              <span>
                <span className="block text-sm font-semibold">{option.title}</span>
                <span className="block text-xs text-muted-foreground">{option.text}</span>
              </span>
            </button>
          ))}
        </div>

        {/* Side by side on wide screens: what to export on the left, the format's choices on the right. */}
        <div className="grid gap-6 md:grid-cols-[18rem_1fr]">
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => applyMonth(currentMonth())}>
                {t("attendance.exportDialog.thisMonth")}
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={() => applyMonth(shiftMonth(currentMonth(), -1))}>
                {t("attendance.exportDialog.lastMonth")}
              </Button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-2">
                <Label htmlFor="export-from">{t("common.field.from")}</Label>
                <Input id="export-from" type="date" required value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="export-to">{t("common.field.to")}</Label>
                <Input id="export-to" type="date" required value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} />
              </div>
            </div>
            {rangeProblem && <p className="-mt-2 text-xs text-destructive">{rangeProblem}</p>}

            {showPicker && (
              <div className="flex flex-col gap-2">
                <Label htmlFor="export-employee">{t("common.field.employee")}</Label>
                <select id="export-employee" value={employeeId} onChange={(e) => setEmployeeId(e.target.value)} className={SELECT_CLASS}>
                  <option value="">{t("attendance.exportDialog.allEmployees")}</option>
                  {employees?.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name}
                      {e.employee_code ? ` (${e.employee_code})` : ""}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {!pdf && (
              <>
                <label className="flex items-start gap-2">
                  <input
                    type="checkbox"
                    checked={layout.calendar}
                    onChange={(e) => setLayout({ ...layout, calendar: e.target.checked })}
                    className="mt-0.5 size-4 rounded border-input"
                  />
                  <span>
                    {t("attendance.exportDialog.excel.calendar")}
                    <span className="block text-xs text-muted-foreground">{t("attendance.exportDialog.excel.calendarHint")}</span>
                  </span>
                </label>

                <label className="flex items-start gap-2">
                  <input
                    type="checkbox"
                    checked={layout.charts}
                    onChange={(e) => setLayout({ ...layout, charts: e.target.checked })}
                    className="mt-0.5 size-4 rounded border-input"
                  />
                  <span>
                    {t("attendance.exportDialog.excel.charts")}
                    <span className="block text-xs text-muted-foreground">{t("attendance.exportDialog.excel.chartsHint")}</span>
                  </span>
                </label>
              </>
            )}
          </div>

          {pdf ? <PdfChoicesPanel choices={layout.pdf} onChange={setPdf} calendarFits={calendarFits} problem={pdfProblem} /> : <ColumnPicker layout={layout} onChange={setLayout} />}
        </div>

        {error && <Alert variant="destructive">{error}</Alert>}

        <DialogFooter>
          <DialogClose render={<Button type="button" variant="outline" />}>{t("common.action.cancel")}</DialogClose>
          <Button type="submit" disabled={downloading || blocked}>
            {pdf ? <FileText className="size-4" /> : <FileDown className="size-4" />}
            {downloading ? t("attendance.exportDialog.preparing") : pdf ? t("attendance.exportDialog.createPdf") : t("attendance.exportDialog.downloadExcel")}
          </Button>
        </DialogFooter>
      </form>
    </>
  );
}

/** What goes into the PDF report, beyond the summary and ranking it always has. */
function PdfChoicesPanel({
  choices,
  onChange,
  calendarFits,
  problem,
}: {
  choices: PdfChoices;
  onChange: (choices: Partial<PdfChoices>) => void;
  calendarFits: boolean;
  problem: string | null;
}) {
  const t = useT();
  const toggleKind = (kind: IssueKind) =>
    onChange({ kinds: choices.kinds.includes(kind) ? choices.kinds.filter((k) => k !== kind) : [...choices.kinds, kind] });

  return (
    <div className="flex flex-col gap-3">
      <Label>{t("attendance.exportDialog.pdf.contains")}</Label>
      <ol className="flex flex-col divide-y divide-border rounded-md border border-input text-sm">
        <li className="flex items-start gap-2 px-3 py-2.5">
          <input type="checkbox" checked disabled className="mt-0.5 size-4 rounded border-input" />
          <span>
            {t("attendance.exportDialog.pdf.summary")}
            <span className="block text-xs text-muted-foreground">{t("attendance.exportDialog.pdf.summaryHint")}</span>
          </span>
        </li>
        <li>
          <label className={cn("flex items-start gap-2 px-3 py-2.5", !calendarFits && "opacity-60")}>
            <input
              type="checkbox"
              checked={choices.calendar && calendarFits}
              disabled={!calendarFits}
              onChange={(e) => onChange({ calendar: e.target.checked })}
              className="mt-0.5 size-4 rounded border-input"
            />
            <span>
              {t("attendance.exportDialog.pdf.glance")}
              <span className="block text-xs text-muted-foreground">
                {calendarFits
                  ? t("attendance.exportDialog.pdf.glanceHint")
                  : t("attendance.exportDialog.pdf.glanceTooLong", { n: PDF_CALENDAR_MAX_DAYS })}
              </span>
            </span>
          </label>
        </li>
        <li className="px-3 py-2.5">
          <label className="flex items-start gap-2">
            <input type="checkbox" checked={choices.detail} onChange={(e) => onChange({ detail: e.target.checked })} className="mt-0.5 size-4 rounded border-input" />
            <span>
              {t("attendance.exportDialog.pdf.detail")}
              <span className="block text-xs text-muted-foreground">{t("attendance.exportDialog.pdf.detailHint")}</span>
            </span>
          </label>
          {choices.detail && (
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 pl-6">
              {ISSUES.map((issue) => (
                <label key={issue.kind} className="flex items-center gap-1.5 text-sm">
                  <input type="checkbox" checked={choices.kinds.includes(issue.kind)} onChange={() => toggleKind(issue.kind)} className="size-4 rounded border-input" />
                  {t(issue.key)}
                </label>
              ))}
            </div>
          )}
        </li>
        <li className="flex items-center gap-2 px-3 py-2.5">
          <span className="flex-1">
            {t("attendance.exportDialog.pdf.lateFrom")}
            <span className="block text-xs text-muted-foreground">{t("attendance.exportDialog.pdf.lateFromHint")}</span>
          </span>
          <Input
            type="number"
            min={1}
            max={600}
            value={choices.minLate}
            onChange={(e) => onChange({ minLate: Math.max(1, Number(e.target.value) || 1) })}
            className="h-8 w-16"
            aria-label={t("attendance.exportDialog.pdf.lateFromAria")}
          />
          <span className="text-muted-foreground">{t("attendance.exportDialog.pdf.min")}</span>
        </li>
      </ol>
      {problem && <p className="text-xs text-destructive">{problem}</p>}
      <p className="text-xs text-muted-foreground">
        {t("attendance.exportDialog.pdf.printBefore")} <strong>{t("attendance.exportDialog.pdf.saveAsPdf")}</strong>
        {t("attendance.exportDialog.pdf.printAfter")}
      </p>
    </div>
  );
}

/**
 * Which columns go in the export, and in what order. Drag a row by its handle
 * to move it, or use the arrows (keyboard and touch screens). Unticked
 * columns keep their place, so ticking one again puts it back where it was.
 */
function ColumnPicker({ layout, onChange }: { layout: Layout; onChange: (layout: Layout) => void }) {
  const t = useT();
  const [dragging, setDragging] = useState<number | null>(null);
  const hidden = new Set(layout.hidden);
  const pickedCount = layout.order.length - hidden.size;

  const reorder = (from: number, to: number) => {
    if (to < 0 || to >= layout.order.length || from === to) return;
    onChange({ ...layout, order: move(layout.order, from, to) });
  };

  const toggle = (column: string) =>
    onChange({
      ...layout,
      hidden: hidden.has(column) ? layout.hidden.filter((c) => c !== column) : [...layout.hidden, column],
    });

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <Label>
          {t("attendance.exportDialog.columns.label")}{" "}
          <span className="font-normal text-muted-foreground">
            {t("attendance.exportDialog.columns.count", { n: pickedCount, total: layout.order.length })}
          </span>
        </Label>
        <div className="flex gap-1">
          <Button type="button" variant="ghost" size="xs" onClick={() => onChange({ ...layout, hidden: [] })}>
            {t("attendance.exportDialog.columns.all")}
          </Button>
          <Button type="button" variant="ghost" size="xs" onClick={() => onChange({ ...layout, hidden: [...layout.order] })}>
            {t("attendance.exportDialog.columns.none")}
          </Button>
          <Button type="button" variant="ghost" size="xs" onClick={() => onChange({ ...defaultLayout(), charts: layout.charts, calendar: layout.calendar })}>
            {t("attendance.exportDialog.columns.reset")}
          </Button>
        </div>
      </div>

      <ol className="max-h-[55vh] min-h-64 overflow-y-auto rounded-md border border-input">
        {layout.order.map((column, i) => (
          <li
            key={column}
            draggable
            onDragStart={(e) => {
              setDragging(i);
              e.dataTransfer.effectAllowed = "move";
            }}
            onDragOver={(e) => {
              e.preventDefault();
              // Moves as the pointer passes over each row, so the list shows where it will land.
              if (dragging === null || dragging === i) return;
              reorder(dragging, i);
              setDragging(i);
            }}
            onDragEnd={() => setDragging(null)}
            onDrop={(e) => e.preventDefault()}
            className={cn(
              "flex items-center gap-2 border-b border-input px-2 py-1.5 last:border-b-0 hover:bg-muted/50",
              dragging === i && "bg-muted",
              hidden.has(column) && "text-muted-foreground",
            )}
          >
            <GripVertical className="size-4 shrink-0 cursor-grab text-muted-foreground active:cursor-grabbing" aria-hidden />
            <label className="flex min-w-0 flex-1 items-center gap-2">
              <input
                type="checkbox"
                checked={!hidden.has(column)}
                onChange={() => toggle(column)}
                className="size-4 rounded border-input"
              />
              <span className="truncate">{column}</span>
            </label>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              disabled={i === 0}
              onClick={() => reorder(i, i - 1)}
              aria-label={t("attendance.exportDialog.columns.moveUp", { column })}
            >
              <ChevronUp className="size-3.5" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              disabled={i === layout.order.length - 1}
              onClick={() => reorder(i, i + 1)}
              aria-label={t("attendance.exportDialog.columns.moveDown", { column })}
            >
              <ChevronDown className="size-3.5" />
            </Button>
          </li>
        ))}
      </ol>
      {pickedCount === 0 && <p className="text-xs text-destructive">{t("attendance.exportDialog.columns.tickOne")}</p>}
    </div>
  );
}
