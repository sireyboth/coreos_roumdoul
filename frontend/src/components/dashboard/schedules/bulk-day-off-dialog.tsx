"use client";

import { useEffect, useMemo, useState } from "react";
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
import { hasLeft } from "@/components/dashboard/employees/employee-form";
import { EmployeePicker } from "@/components/dashboard/schedules/employee-picker";
import { api, ApiError, DayOffBulkInput, DayOffBulkResult, Employee } from "@/lib/api";
import { notifyError, notifySuccess } from "@/lib/notify";
import { translate, translateNow, useLang, useT, type Lang } from "@/lib/i18n";

// Same limit as the server (BulkDayOffService::MAX_DAYS).
const MAX_DAYS = 31;

// Local calendar date as YYYY-MM-DD (toISOString would shift it to UTC).
function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function daysBetween(from: string, to: string): number {
  const [fy, fm, fd] = from.split("-").map(Number);
  const [ty, tm, td] = to.split("-").map(Number);
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86_400_000) + 1;
}

function skippedText(skipped: DayOffBulkResult["skipped"], lang: Lang): string {
  return [
    skipped.already_off > 0 && translate(lang, "calendar.bulkDayOff.skipped.alreadyOff", { n: skipped.already_off }),
    skipped.rostered > 0 && translate(lang, "calendar.bulkDayOff.skipped.rostered", { n: skipped.rostered }),
    skipped.holiday > 0 && translate(lang, "calendar.bulkDayOff.skipped.holiday", { n: skipped.holiday }),
    skipped.employee_left > 0 && translate(lang, "calendar.bulkDayOff.skipped.left", { n: skipped.employee_left }),
    skipped.paid > 0 && translate(lang, "calendar.bulkDayOff.skipped.paid", { n: skipped.paid }),
  ]
    .filter(Boolean)
    .join(", ");
}

/**
 * Give many people the same day(s) off in one step: pick employees, a date
 * range and an optional reason. A live preview asks the server what would
 * really be added, so existing days off, roster entries and holidays are
 * accounted for before saving.
 */
export function BulkDayOffDialog({
  employees,
  open,
  onOpenChange,
  onSaved,
}: {
  employees: Employee[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}) {
  const t = useT();
  const lang = useLang();
  const staff = useMemo(() => employees.filter((e) => !hasLeft(e.employment_status)), [employees]);

  const [picked, setPicked] = useState<Set<number>>(() => new Set());
  const [dates, setDates] = useState(() => ({ from: today(), to: today() }));
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [preview, setPreview] = useState<{ key: string; data: DayOffBulkResult | null; error: string | null } | null>(null);

  const rangeProblem =
    !dates.from || !dates.to
      ? t("schedules.bulk.pickDates")
      : dates.to < dates.from
        ? t("schedules.bulk.endBefore")
        : daysBetween(dates.from, dates.to) > MAX_DAYS
          ? t("schedules.bulk.maxDays", { n: MAX_DAYS })
          : null;

  const payload: DayOffBulkInput | null =
    picked.size > 0 && !rangeProblem ? { employee_ids: [...picked], from: dates.from, to: dates.to, reason: reason.trim() || null } : null;
  // The reason doesn't change what gets added, so typing it doesn't re-check.
  const previewKey = payload ? JSON.stringify({ ...payload, reason: undefined }) : "";

  // Ask the server what this would do (without doing it), shortly after the last change.
  useEffect(() => {
    if (!payload) return;
    let cancelled = false;

    const timer = setTimeout(() => {
      api.daysOff
        .bulk({ ...payload, dry_run: true })
        .then((data) => !cancelled && setPreview({ key: previewKey, data, error: null }))
        .catch((err) => !cancelled && setPreview({ key: previewKey, data: null, error: err instanceof ApiError ? err.message : translateNow("schedules.bulk.checkFailed") }));
    }, 350);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // payload is derived from previewKey, which is what actually changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewKey]);

  const previewReady = payload !== null && preview?.key === previewKey;
  const result = previewReady ? preview.data : null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!payload) return;
    setError(null);
    setSaving(true);

    try {
      const res = await api.daysOff.bulk(payload);
      const skipped = skippedText(res.skipped, lang);
      notifySuccess(
        translateNow(res.created === 1 ? "calendar.bulkDayOff.addedOne" : "calendar.bulkDayOff.addedMany", { n: res.created }),
        skipped ? translateNow("schedules.bulk.skippedHint", { list: skipped }) : undefined,
      );
      onOpenChange(false);
      onSaved();
    } catch (err) {
      notifyError(err);
      setError(err instanceof ApiError ? err.message : translateNow("common.message.somethingWrong"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{t("calendar.bulkDayOff.title")}</DialogTitle>
          <DialogDescription>{t("calendar.bulkDayOff.desc")}</DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex flex-col gap-5">
          <div className="grid gap-5 md:grid-cols-2">
            <EmployeePicker employees={staff} picked={picked} onChange={setPicked} />

            {/* When and why */}
            <div className="flex flex-col gap-4">
              <div className="flex flex-col gap-2">
                <Label>{t("calendar.bulkDayOff.dates")}</Label>
                <div className="grid grid-cols-2 gap-3">
                  <div className="flex flex-col gap-1">
                    <Label htmlFor="day-off-from" className="text-xs text-muted-foreground">
                      {t("common.field.from")}
                    </Label>
                    <Input
                      id="day-off-from"
                      type="date"
                      required
                      value={dates.from}
                      // Moving the start past the end drags the end along: one day stays one day.
                      onChange={(e) => setDates({ from: e.target.value, to: dates.to < e.target.value ? e.target.value : dates.to })}
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <Label htmlFor="day-off-to" className="text-xs text-muted-foreground">
                      {t("common.field.to")}
                    </Label>
                    <Input id="day-off-to" type="date" required value={dates.to} min={dates.from} onChange={(e) => setDates({ ...dates, to: e.target.value })} />
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">{t("calendar.bulkDayOff.oneDayHint")}</p>
              </div>

              <div className="flex flex-col gap-2">
                <Label htmlFor="day-off-reason">{t("calendar.bulkDayOff.reason")}</Label>
                <Input
                  id="day-off-reason"
                  value={reason}
                  maxLength={255}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder={t("calendar.bulkDayOff.reasonPlaceholder")}
                />
              </div>
            </div>
          </div>

          {/* Live preview */}
          <div className="rounded-lg border border-border bg-muted/40 p-3 text-sm">
            {rangeProblem && picked.size > 0 ? (
              <span className="text-destructive">{rangeProblem}</span>
            ) : !payload ? (
              <span className="text-muted-foreground">{t("calendar.bulkDayOff.previewPick")}</span>
            ) : !previewReady ? (
              <span className="text-muted-foreground">{t("schedules.bulk.checking")}</span>
            ) : preview?.error ? (
              <span className="text-destructive">{preview.error}</span>
            ) : result ? (
              <span>
                {/* The count is bold wherever the language puts it. */}
                {t(result.created === 1 ? "calendar.bulkDayOff.willAddOne" : "calendar.bulkDayOff.willAddMany")
                  .split("{n}")
                  .map((part, i) => (
                    <span key={i}>
                      {i > 0 && <strong>{result.created}</strong>}
                      {part}
                    </span>
                  ))}
                {skippedText(result.skipped, lang) && (
                  <span className="text-muted-foreground">{t("schedules.bulk.skipping", { list: skippedText(result.skipped, lang) })}</span>
                )}
              </span>
            ) : null}
          </div>

          {error && <Alert variant="destructive">{error}</Alert>}
          <DialogFooter>
            <DialogClose render={<Button type="button" variant="outline" />}>{t("common.action.cancel")}</DialogClose>
            <Button type="submit" disabled={saving || !previewReady || !result || result.created === 0}>
              {saving
                ? t("common.message.adding")
                : result
                  ? t(result.created === 1 ? "calendar.bulkDayOff.addOne" : "calendar.bulkDayOff.addMany", { n: result.created })
                  : t("calendar.bulkDayOff.title")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
