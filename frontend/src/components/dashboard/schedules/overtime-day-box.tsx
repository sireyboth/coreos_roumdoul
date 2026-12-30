"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Clock } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, ApiError, type CalendarDay, type WorkSchedule } from "@/lib/api";
import { dateLocale, useLang, useT } from "@/lib/i18n";
import { notifyError, notifySuccess } from "@/lib/notify";

const SELECT_CLASS = "h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm outline-none";

/**
 * Overtime for one person on one day, straight from the calendar. It saves the
 * same roster entry the Roster tab does (POST /schedules); nothing new on the
 * backend. Which schedules fit depends on the day:
 *  - day off / holiday / nothing planned: an overtime-only schedule (no hours),
 *    so every hour worked counts as overtime;
 *  - a work day whose usual schedule has overtime off: either a schedule with
 *    hours and overtime on, so normal hours stay normal and only extra time
 *    counts, or an overtime-only schedule, which turns the whole day into
 *    overtime. The second one changes pay a lot, so it is never picked first
 *    when both exist, and it comes with a warning.
 * A work day whose usual schedule already counts overtime needs nothing.
 */
export function OvertimeDayBox({
  day,
  employee,
  onDone,
}: {
  day: CalendarDay;
  employee: { id: number; name: string };
  onDone: () => void;
}) {
  const t = useT();
  const [schedules, setSchedules] = useState<WorkSchedule[] | null>(null);
  const [scheduleId, setScheduleId] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    // Without the list we can't tell which case this is, so the box stays hidden.
    api.workSchedules
      .list()
      .then(setSchedules)
      .catch(() => setSchedules([]));
  }, []);

  if (!schedules) return null;

  // Any roster entry on the day blocks a second one. An overtime-only entry has no
  // hours, so the day still looks like a day off and `schedule` is null: go by the
  // roster entry's own schedule instead.
  // The Team view leaves empty fields out of each day, so `schedule_id` may be missing, not null.
  const rosterEntryId = day.schedule_id ?? null;
  if (rosterEntryId !== null) {
    const rosterSchedule = schedules.find((s) => s.id === (day.roster_work_schedule_id ?? day.schedule?.id));
    if (!rosterSchedule || rosterSchedule.overtime_mode === "off") return null;
    return (
      <RemoveOvertime
        scheduleId={rosterEntryId}
        scheduleName={rosterSchedule.name}
        date={day.date}
        name={employee.name}
        onDone={onDone}
      />
    );
  }

  const offDay = day.type === "weekly_off" || day.type === "holiday" || day.type === "none";
  // The calendar says whether the day's own schedule counts overtime, so this
  // doesn't depend on finding that schedule in the list.
  const workDayWithoutOvertime = day.type === "work" && day.schedule?.source === "assignment" && day.schedule.overtime === false;
  if (!offDay && !workDayWithoutOvertime) return null;

  const overtimeSchedules = schedules.filter((s) => s.is_active && s.overtime_mode !== "off");
  const wholeDay = overtimeSchedules.filter((s) => s.days.length === 0);
  const extraTime = offDay ? [] : overtimeSchedules.filter((s) => s.days.length > 0);
  const options = [...extraTime, ...wholeDay];
  const chosen = options.find((s) => String(s.id) === scheduleId) ?? options[0];
  // A normal work day about to become overtime from the first hour.
  const turnsWorkDayIntoOvertime = !offDay && chosen !== undefined && chosen.days.length === 0;

  async function save() {
    if (!chosen) return;
    setError(null);
    setSaving(true);

    try {
      await api.schedules.create({ employee_id: employee.id, work_schedule_id: chosen.id, date: day.date, notes: note || undefined });
      notifySuccess(t("calendar.shared.overtime.added"));
      onDone();
    } catch (err) {
      notifyError(err);
      setError(err instanceof ApiError ? err.message : t("common.message.somethingWrong"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-col gap-3 rounded-md border border-violet-500/30 bg-violet-500/5 p-3">
      <p className="flex items-center gap-2 font-medium">
        <Clock className="size-4 text-violet-500" />
        {t("calendar.shared.overtime.title", { name: employee.name })}
      </p>

      {options.length === 0 ? (
        <p className="text-muted-foreground">
          {offDay ? t("calendar.shared.overtime.noneOffDay") : t("calendar.shared.overtime.noneWorkDay")}{" "}
          <Link href="/dashboard/work-schedules" className="font-medium text-primary hover:underline">
            {t("calendar.shared.overtime.schedulesLink")}
          </Link>
        </p>
      ) : (
        <>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="ot-schedule">{t("calendar.shared.overtime.schedule")}</Label>
            <select
              id="ot-schedule"
              value={chosen ? String(chosen.id) : ""}
              onChange={(e) => setScheduleId(e.target.value)}
              className={SELECT_CLASS}
            >
              {offDay ? (
                <ScheduleOptions schedules={wholeDay} />
              ) : (
                <>
                  {extraTime.length > 0 && (
                    <optgroup label={t("calendar.shared.overtime.groupExtraTime")}>
                      <ScheduleOptions schedules={extraTime} />
                    </optgroup>
                  )}
                  {wholeDay.length > 0 && (
                    <optgroup label={t("calendar.shared.overtime.groupWholeDay")}>
                      <ScheduleOptions schedules={wholeDay} />
                    </optgroup>
                  )}
                </>
              )}
            </select>
          </div>
          {turnsWorkDayIntoOvertime && (
            <Alert variant="warning" title={t("calendar.shared.overtime.wholeDayTitle")}>
              {t("calendar.shared.overtime.wholeDayText")}
            </Alert>
          )}
          {!offDay && extraTime.length === 0 && (
            <p className="text-xs text-muted-foreground">
              {t("calendar.shared.overtime.extraTimeMissing")}{" "}
              <Link href="/dashboard/work-schedules" className="font-medium text-primary hover:underline">
                {t("calendar.shared.overtime.schedulesLink")}
              </Link>
            </p>
          )}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="ot-note">{t("calendar.shared.overtime.note")}</Label>
            <Input
              id="ot-note"
              maxLength={255}
              placeholder={t("calendar.shared.overtime.notePlaceholder")}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
          {chosen && (
            <p className="text-xs text-muted-foreground">
              {/* The warning above already says what a whole day of overtime means. */}
              {!turnsWorkDayIntoOvertime && (offDay ? t("calendar.shared.overtime.hintOffDay") : t("calendar.shared.overtime.hintWorkDay"))}{" "}
              {chosen.overtime_requires_approval
                ? t("calendar.shared.overtime.needsApproval")
                : t("calendar.shared.overtime.autoApproved")}
            </p>
          )}
          {error && <Alert variant="destructive">{error}</Alert>}
          <Button onClick={save} disabled={saving || !chosen} className="self-start">
            {saving ? t("common.message.saving") : t("calendar.shared.overtime.add")}
          </Button>
        </>
      )}
    </div>
  );
}

function ScheduleOptions({ schedules }: { schedules: WorkSchedule[] }) {
  return schedules.map((s) => (
    <option key={s.id} value={s.id}>
      {s.name}
    </option>
  ));
}

function RemoveOvertime({
  scheduleId,
  scheduleName,
  date,
  name,
  onDone,
}: {
  scheduleId: number;
  scheduleName: string;
  date: string;
  name: string;
  onDone: () => void;
}) {
  const t = useT();
  const lang = useLang();
  const confirm = useConfirm();
  const [saving, setSaving] = useState(false);

  async function remove() {
    // One click would undo planned (and maybe already approved) overtime, so ask first.
    const ok = await confirm({
      title: t("calendar.shared.overtime.removeTitle"),
      description: t("calendar.shared.overtime.removeText", {
        name,
        date: new Date(`${date}T00:00:00`).toLocaleDateString(dateLocale(lang), { day: "numeric", month: "long", year: "numeric" }),
      }),
      confirmLabel: t("calendar.shared.overtime.remove"),
      destructive: true,
    });
    if (!ok) return;

    setSaving(true);

    try {
      await api.schedules.remove(scheduleId);
      notifySuccess(t("calendar.shared.overtime.removed"));
      onDone();
    } catch (err) {
      notifyError(err);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-col gap-3 rounded-md border border-violet-500/30 bg-violet-500/5 p-3">
      <p className="flex items-center gap-2 font-medium">
        <Clock className="size-4 text-violet-500" />
        {t("calendar.shared.overtime.planned", { schedule: scheduleName })}
      </p>
      <Button variant="outline" onClick={remove} disabled={saving} className="self-start">
        {saving ? t("calendar.shared.dialog.removing") : t("calendar.shared.overtime.remove")}
      </Button>
    </div>
  );
}
