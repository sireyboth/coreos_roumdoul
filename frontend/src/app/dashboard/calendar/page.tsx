"use client";

import { useStatusDot } from "@/components/dashboard/attendance/day-status-badge";
import { useEffect, useState } from "react";
import Link from "next/link";
import { CalendarDays, CalendarMinus, ChevronLeft, ChevronRight, ListChecks, Moon, Settings2, Users } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  ATTENDANCE,
  currentMonth,
  DayDialog,
  parseDate,
  shiftMonth,
  TYPE_STYLES,
  WEEKDAY_KEYS,
  HalfDayShade,
  OvertimeDot,
  halfDayLabel,
  halfDayLeave,
} from "@/components/dashboard/schedules/calendar-shared";
import { ExcelActions } from "@/components/dashboard/excel/excel-actions";
import { PageHeader } from "@/components/dashboard/layout/page-header";
import { BulkDayOffDialog } from "@/components/dashboard/schedules/bulk-day-off-dialog";
import { CalendarAgenda } from "@/components/dashboard/schedules/calendar-agenda";
import { TeamCalendar } from "@/components/dashboard/schedules/team-calendar";
import { useMe } from "@/contexts/me-context";
import { useApi } from "@/hooks/use-api";
import { api, CalendarAttendance, CalendarDay, CalendarDayType, CalendarMonth, Employee } from "@/lib/api";
import { dayOffImport, exportMonthCalendar } from "@/lib/excel/specs/time";
import { dateLocale, useLang, useT } from "@/lib/i18n";
import { khmerDay } from "@/lib/khmer";
import { formatMinutes, slotsSummary } from "@/lib/schedule";
import { cn } from "@/lib/utils";

export default function CalendarPage() {
  const { me } = useMe();
  const t = useT();
  // Attendance marks in the company's colours (Attendance → Status codes).
  const statusDot = useStatusDot();
  const lang = useLang();
  const canManage = me?.permissions.includes("schedules.manage") ?? false;

  const [month, setMonth] = useState(currentMonth);
  // Managers land on the whole-team roster; everyone else on their own month.
  // The agenda (only the days something happens) is open to everyone.
  const [view, setView] = useState<"team" | "individual" | "agenda">("team");
  const activeView = !canManage && view === "team" ? "individual" : view;
  // "" = my own calendar; managers can pick anyone else.
  const [employeeId, setEmployeeId] = useState("");
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [reloads, setReloads] = useState(0);
  const [selected, setSelected] = useState<CalendarDay | null>(null);
  // Bumped on each open, so the dialog starts fresh every time.
  const [bulkDayOff, setBulkDayOff] = useState({ open: false, key: 0 });

  // An admin who isn't an employee has no "my calendar" — they pick someone
  // (defaulting to the first person) instead of hitting a "no employee" error.
  const hasOwnCalendar = Boolean(me?.employee);
  const needsPick = canManage && !hasOwnCalendar;
  const effectiveEmployeeId = employeeId || (needsPick ? String(employees[0]?.id ?? "") : "");

  useEffect(() => {
    if (canManage) {
      api.employees.list().then((res) => setEmployees(res.data)).catch(() => {});
    }
  }, [canManage]);

  const { data, error, loading } = useApi<CalendarMonth>(
    activeView === "individual" && !(needsPick && !effectiveEmployeeId)
      ? () => api.calendar.month(month, effectiveEmployeeId ? Number(effectiveEmployeeId) : undefined)
      : null,
    [month, effectiveEmployeeId, reloads],
    { errorMessage: t("calendar.page.loadFailed"), keepPrevious: true },
  );
  const reload = () => setReloads((n) => n + 1);

  const leadingBlanks = data ? parseDate(data.days[0].date).getDay() : 0;
  const monthLabel = parseDate(`${month}-01`).toLocaleDateString(dateLocale(lang), { month: "long", year: "numeric" });
  const showTeam = activeView === "team";
  const tabs = [
    ...(canManage ? [{ id: "team", label: t("calendar.page.tab.team"), icon: Users }] as const : []),
    { id: "individual", label: canManage ? t("calendar.page.tab.individual") : t("calendar.page.tab.myMonth"), icon: CalendarDays },
    { id: "agenda", label: t("calendar.page.tab.agenda"), icon: ListChecks },
  ] as const;

  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <div className="flex w-full flex-col gap-6">
        <PageHeader
          title={t("calendar.page.title")}
          description={
            showTeam
              ? t("calendar.page.descTeam")
              : activeView === "agenda"
                ? t("calendar.page.descAgenda")
                : t("calendar.page.descIndividual")
          }
          action={
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-lg border border-border bg-card p-0.5 shadow-sm" role="tablist">
                {tabs.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={activeView === tab.id}
                    onClick={() => setView(tab.id)}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                      activeView === tab.id ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <tab.icon className="size-4" />
                    {tab.label}
                  </button>
                ))}
              </div>
              {canManage && (
                <Button variant="outline" onClick={() => setBulkDayOff((s) => ({ open: true, key: s.key + 1 }))}>
                  <CalendarMinus className="size-4" />
                  {t("calendar.bulkDayOff.button")}
                </Button>
              )}
              {/* Hours and each person's weekly days off are set on their work schedule. */}
              {canManage && (
                <Button variant="outline" render={<Link href="/dashboard/work-schedules" />} nativeButton={false}>
                  <Settings2 className="size-4" />
                  {t("calendar.page.workSchedules")}
                </Button>
              )}
            </div>
          }
        />

        {showTeam && <TeamCalendar canManage={canManage} refreshKey={reloads} />}

        {activeView === "agenda" && <CalendarAgenda canManage={canManage} employees={employees} refreshKey={reloads} />}

        {activeView === "individual" && (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" size="icon" onClick={() => setMonth(shiftMonth(month, -1))} aria-label={t("common.time.previousMonth")}>
                <ChevronLeft className="size-4" />
              </Button>
              <h2 className="min-w-40 text-center text-base font-semibold">{monthLabel}</h2>
              <Button variant="outline" size="icon" onClick={() => setMonth(shiftMonth(month, 1))} aria-label={t("common.time.nextMonth")}>
                <ChevronRight className="size-4" />
              </Button>
              <Button variant="outline" onClick={() => setMonth(currentMonth())}>
                {t("common.time.today")}
              </Button>

              <div className="ml-auto flex flex-wrap items-center gap-2">
                {canManage && (
                  <select
                    value={effectiveEmployeeId}
                    onChange={(e) => setEmployeeId(e.target.value)}
                    aria-label={t("common.field.employee")}
                    className="h-9 rounded-md border border-input bg-transparent px-3 text-sm outline-none"
                  >
                    {hasOwnCalendar && <option value="">{t("calendar.page.myCalendar")}</option>}
                    {employees.map((employee) => (
                      <option key={employee.id} value={employee.id}>
                        {employee.name}
                      </option>
                    ))}
                  </select>
                )}
                <ExcelActions
                  onExport={data ? () => exportMonthCalendar(month, effectiveEmployeeId ? Number(effectiveEmployeeId) : undefined) : undefined}
                  importSpec={canManage ? dayOffImport : undefined}
                  onImported={reload}
                />
              </div>
            </div>

            {needsPick && employees.length === 0 && (
              <Alert variant="info">{t("calendar.page.noEmployees")}</Alert>
            )}

            {error && <Alert variant="warning">{error}</Alert>}

            {data && (
              <div className="flex flex-wrap gap-2 text-sm">
                <Badge variant="info">{t("calendar.page.summary.workDays", { n: data.summary.work_days })}</Badge>
                <Badge variant="outline">{t("calendar.page.summary.holidays", { n: data.summary.holidays })}</Badge>
                <Badge variant="warning">{t("calendar.page.summary.daysOff", { n: data.summary.days_off })}</Badge>
                <Badge variant="success">{t("calendar.page.summary.present", { n: data.summary.present })}</Badge>
                <Badge variant="warning">{t("calendar.page.summary.late", { n: data.summary.late })}</Badge>
                <Badge variant="destructive">{t("calendar.page.summary.absent", { n: data.summary.absent })}</Badge>
                {data.summary.incomplete > 0 && <Badge variant="warning">{t("calendar.page.summary.incomplete", { n: data.summary.incomplete })}</Badge>}
                <Badge variant="outline">{t("calendar.page.summary.worked", { time: formatMinutes(data.summary.worked_minutes, lang) })}</Badge>
                {data.summary.overtime_minutes > 0 && <Badge variant="info">{t("calendar.page.summary.overtime", { time: formatMinutes(data.summary.overtime_minutes, lang) })}</Badge>}
              </div>
            )}

            {loading && <Skeleton className="h-96 w-full" />}

            {data && !loading && (
              <div className="flex flex-col gap-3">
                {canManage && (
                  <p className="text-sm text-muted-foreground">
                    {t("calendar.page.showing", { name: data.employee.name })}
                  </p>
                )}
                <div className="grid grid-cols-7 gap-1 sm:gap-2">
                  {WEEKDAY_KEYS.map((key) => (
                    <div key={key} className="pb-1 text-center text-xs font-medium text-muted-foreground">
                      {t(`calendar.shared.weekday.short.${key}`)}
                    </div>
                  ))}
                  {Array.from({ length: leadingBlanks }).map((_, i) => (
                    <div key={`blank-${i}`} />
                  ))}
                  {data.days.map((day) => {
                    const style = TYPE_STYLES[day.type];
                    const isToday = day.date === data.today;
                    const khmer = khmerDay(day.date);
                    const khmerHoliday = khmer.holidays[0];
                    const halfDay = halfDayLeave(day);

                    return (
                      <button
                        key={day.date}
                        type="button"
                        onClick={() => setSelected(day)}
                        className={cn(
                          "relative isolate flex min-h-16 flex-col items-start gap-0.5 rounded-md border p-1 text-left text-xs transition-colors hover:brightness-95 sm:min-h-28 sm:p-2",
                          style.cell,
                          isToday && "ring-2 ring-primary",
                        )}
                      >
                        {halfDay && <HalfDayShade part={halfDay.part} className="-z-10" />}
                        {day.overtime_planned && (
                          <span className="absolute bottom-1 left-1 flex sm:bottom-1.5 sm:left-1.5" title={t("calendar.shared.overtimePlanned")}>
                            <OvertimeDot className="size-2" />
                          </span>
                        )}
                        <span className="flex w-full items-center justify-between">
                          {/* Red number for any Cambodian holiday, as in the team view; only a company holiday colours the whole cell. */}
                          <span className={cn("font-medium", khmerHoliday && "text-destructive", isToday && "text-primary")}>
                            {Number(day.date.slice(8))}
                          </span>
                          <span className="flex items-center gap-1">
                            {khmer.isSil && <Moon className="size-3 text-muted-foreground" aria-label={t("calendar.shared.silDay")} />}
                            {day.attendance && (
                              <span
                                className={cn("size-2 rounded-full", statusDot(day.attendance))}
                                title={t(`calendar.shared.attendance.${day.attendance}`)}
                              />
                            )}
                          </span>
                        </span>
                        <span className="text-[10px] leading-tight text-muted-foreground">{khmer.short}</span>
                        {day.label && <span className="hidden w-full truncate sm:block">{day.label}</span>}
                        {halfDay && (
                          <span className="hidden w-full truncate font-medium text-violet-700 sm:block dark:text-violet-300" title={halfDayLabel(halfDay, lang)}>
                            {halfDayLabel(halfDay, lang)}
                          </span>
                        )}
                        {/* A Khmer holiday the company hasn't added yet: shown for reference, not as a day off. */}
                        {khmerHoliday && day.type !== "holiday" && (
                          <span className="hidden w-full truncate text-[10px] font-medium text-destructive sm:block" title={lang === "km" ? khmerHoliday.nameEn : khmerHoliday.nameKm}>
                            {lang === "km" ? khmerHoliday.nameKm : khmerHoliday.nameEn}
                          </span>
                        )}
                        {day.schedule && (
                          <span className="hidden truncate text-muted-foreground sm:block" title={day.schedule.name}>
                            {slotsSummary(day.schedule.slots, lang)}
                          </span>
                        )}
                        {day.attendance && (
                          <span className="hidden text-muted-foreground sm:block">{t(`calendar.shared.attendance.${day.attendance}`)}</span>
                        )}
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap gap-x-4 gap-y-2 pt-2 text-xs text-muted-foreground">
                  {(Object.keys(TYPE_STYLES) as CalendarDayType[]).map((type) => (
                    <span key={type} className="flex items-center gap-1.5">
                      <span className={cn("size-3 rounded-sm", TYPE_STYLES[type].swatch)} />
                      {t(`calendar.shared.dayType.${type}`)}
                    </span>
                  ))}
                    <span className="flex items-center gap-1.5">
                      <span className="relative size-3 overflow-hidden rounded-sm bg-info/40">
                        <span className="absolute inset-y-0 left-0 w-1/2 bg-violet-500/60" />
                      </span>
                      {t("calendar.shared.halfDayLegend")}
                    </span>
                    <span className="flex items-center gap-1.5">
                      <OvertimeDot className="size-2" />
                      {t("calendar.shared.overtimePlanned")}
                    </span>
                  {(Object.keys(ATTENDANCE) as CalendarAttendance[]).map((status) => (
                    <span key={status} className="flex items-center gap-1.5">
                      <span className={cn("size-2 rounded-full", statusDot(status))} />
                      {t(`calendar.shared.attendance.${status}`)}
                    </span>
                  ))}
                  <span className="flex items-center gap-1.5">
                    <Moon className="size-3" />
                    {t("calendar.shared.silDayLegend")}
                  </span>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      <DayDialog
        key={selected?.date ?? "none"}
        day={selected}
        employee={data?.employee ?? null}
        canManage={canManage}
        onOpenChange={(isOpen) => {
          if (!isOpen) setSelected(null);
        }}
        onChanged={reload}
      />

      {canManage && (
        <BulkDayOffDialog
          key={bulkDayOff.key}
          employees={employees}
          open={bulkDayOff.open}
          onOpenChange={(open) => setBulkDayOff((s) => ({ ...s, open }))}
          onSaved={reload}
        />
      )}

    </div>
  );
}
