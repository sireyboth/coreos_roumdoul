"use client";

import { useState } from "react";
import { Banknote, CalendarDays, ChevronDown, HeartHandshake, Landmark, Pencil } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useApi } from "@/hooks/use-api";
import { api, type DeductionDay, type MyPayslip, type OvertimeDay, type Payslip, type PayslipPayment, type PayLineKind, type PayRunDetail, type PayslipBody, type PayslipLine } from "@/lib/api";
import { notifyError, notifySuccess } from "@/lib/notify";
import { cn } from "@/lib/utils";
import { useLang, useT } from "@/lib/i18n";
import { ChoiceCards } from "@/components/dashboard/shared/form-section";
import { PHONE_SHEET, SIDE_SHEET, SheetHandle } from "@/components/dashboard/shared/phone-sheet";
import { LINE_SECTIONS, WarningList, dateLabel, money, monthLabel } from "./shared";

/** An overtime line's days, folded away: what was worked and what was paid each day, when a cap or fixed amount applies. */
function OvertimeDays({ days, currency }: { days: OvertimeDay[]; currency: string }) {
  const t = useT();
  const lang = useLang();
  const [open, setOpen] = useState(false);
  if (days.length === 0) return null;

  return (
    <div className="mt-1">
      <DaysToggle tone="success" open={open} onClick={() => setOpen(!open)} label={t(open ? "payroll.payslip.otDays.hide" : "payroll.payslip.otDays.show", { n: days.length })} />
      {open && (
        <ul className="mt-1.5 flex flex-col gap-1 border-l-2 border-border pl-3">
          {days.map((day) => {
            const cut = day.paid_hours !== null && day.paid_hours < day.worked_hours;
            return (
              <li key={`${day.date}-${day.type}`} className="flex items-baseline justify-between gap-4 text-xs">
                <span className="text-muted-foreground">
                  <span className="font-medium text-foreground">{dateLabel(day.date, lang)}</span> · {t(`payroll.payslip.otDays.type.${day.type}`)} ·{" "}
                  {day.recorded_hours ? `${t("payroll.payslip.otDays.approvedOf", { recorded: day.recorded_hours, approved: day.worked_hours })} · ` : ""}
                  {day.paid_hours === null
                    ? t("payroll.payslip.otDays.fixed", { worked: day.worked_hours })
                    : cut
                      ? t("payroll.payslip.otDays.capped", { worked: day.worked_hours, paid: day.paid_hours })
                      : t("payroll.payslip.otDays.hours", { worked: day.worked_hours })}
                </span>
                <span className="shrink-0 tabular-nums">{money(day.amount, currency)}</span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/**
 * The "Show N days / Hide days" switch under a line: a small tinted pill in the
 * line's colour (red for deductions, green for overtime) with a calendar icon
 * and an arrow that turns when open, so it reads as something to click.
 */
function DaysToggle({ tone, open, onClick, label }: { tone: "success" | "danger"; open: boolean; onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={open}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        TONE[tone].tile,
        TONE[tone].text,
        tone === "danger" ? "hover:bg-destructive/20" : "hover:bg-success/20",
      )}
    >
      <CalendarDays className="size-3.5" aria-hidden />
      {label}
      <ChevronDown className={cn("size-3.5 transition-transform duration-200 motion-reduce:transition-none", open && "rotate-180")} aria-hidden />
    </button>
  );
}

/**
 * The days a deduction came from: date, why (late 20 min, absent, ...) and
 * what that day cost. Open by default for a few days so "why was I charged"
 * is answered without a click; a long list starts folded.
 */
function DeductionDays({ days, currency }: { days: DeductionDay[]; currency: string }) {
  const t = useT();
  const lang = useLang();
  const [open, setOpen] = useState(days.length <= 5);
  if (days.length === 0) return null;
  const perDay = days.some((d) => d.amount !== undefined);

  return (
    <div className="mt-1.5">
      <DaysToggle tone="danger" open={open} onClick={() => setOpen(!open)} label={open ? t("payroll.payslip.deductionDays.hide") : t("payroll.payslip.deductionDays.show", { n: days.length })} />
      {open && (
        <ul className="mt-2 flex flex-col gap-1 border-l-2 border-destructive/30 pl-3">
          {days.map((day, i) => (
            <li key={`${day.date}-${day.reason}-${i}`} className="flex items-baseline justify-between gap-4 text-xs">
              <span className="text-muted-foreground">
                <span className="font-medium text-foreground">{dateLabel(day.date, lang)}</span> ·{" "}
                {t(`payroll.payslip.deductionDays.reason.${day.reason}`, { minutes: day.minutes ?? 0, days: day.days ?? 0 })}
              </span>
              <span className="shrink-0 tabular-nums">
                {day.amount === undefined
                  ? t("payroll.payslip.deductionDays.countedTogether")
                  : day.amount === 0
                    ? t("payroll.payslip.deductionDays.free")
                    : `− ${money(day.amount, currency)}`}
              </span>
            </li>
          ))}
          {perDay && days.length > 1 && <li className="pt-0.5 text-[11px] text-muted-foreground">{t("payroll.payslip.deductionDays.roundingNote")}</li>}
        </ul>
      )}
    </div>
  );
}

/**
 * Where this payslip's money goes. Before approval it is the employee's
 * current details; from approval on, the copy saved with the run (so a later
 * change to their account can't redirect pay already signed off).
 */
function PaymentCard({ payment, frozen }: { payment: PayslipPayment; frozen: boolean }) {
  const t = useT();
  const cash = payment.payment_method === "cash";
  const missing = !cash && (!payment.bank_name || !payment.bank_account_number);
  const field = (label: string, value: string | null, mono?: boolean) => (
    <div className="min-w-0">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={cn("truncate text-sm font-medium", mono && "font-mono tabular-nums tracking-wide")}>{value || "—"}</p>
    </div>
  );

  return (
    <section className={cn("rounded-lg border px-3 py-2.5", missing ? TONE.warning.tile : "border-border bg-muted/30")}>
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {cash ? <Banknote className="size-3.5" aria-hidden /> : <Landmark className="size-3.5" aria-hidden />}
          {t("payroll.payslip.payment.title")}
        </h3>
        <span className="text-[11px] text-muted-foreground">{t(frozen ? "payroll.payslip.payment.frozen" : "payroll.payslip.payment.current")}</span>
      </div>
      {cash ? (
        <p className="text-sm font-medium">{t("payroll.payslip.payment.cash")}</p>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {field(t("payroll.payslip.payment.bank"), payment.bank_name)}
            {field(t("payroll.payslip.payment.account"), payment.bank_account_number, true)}
            {field(t("payroll.payslip.payment.holder"), payment.bank_account_name)}
          </div>
          {missing && <p className={cn("mt-2 text-xs font-medium", TONE.warning.text)}>{t("payroll.payslip.payment.missing")}</p>}
        </>
      )}
    </section>
  );
}

/** What HR sets on one line: an amount and an internal reason, or a waiver with a message the employee sees. */
export type LineChange = { amount: number; reason: string; is_waiver: boolean; employee_message: string | null };

/** Setting a line by hand, from a saved payslip in a run that can still change. */
export type LineEditing = {
  save: (line: PayslipLine, change: LineChange) => Promise<boolean>;
  clear: (line: PayslipLine) => Promise<boolean>;
};

/*
 * Colours, so a payslip reads at a glance: green is money you get, red is
 * money taken off, amber is something to check, blue is a plain total.
 * Classes are written out in full so Tailwind keeps them.
 */
type Tone = "success" | "danger" | "warning" | "info";
const TONE: Record<Tone, { tile: string; text: string; dot: string; accent: string }> = {
  success: { tile: "border-success/30 bg-success/10", text: "text-success", dot: "bg-success", accent: "border-l-success" },
  danger: { tile: "border-destructive/30 bg-destructive/10", text: "text-destructive", dot: "bg-destructive", accent: "border-l-destructive" },
  warning: { tile: "border-warning/30 bg-warning/10", text: "text-warning", dot: "bg-warning", accent: "border-l-warning" },
  info: { tile: "border-info/30 bg-info/10", text: "text-info", dot: "bg-info", accent: "border-l-info" },
};
const SECTION_TONE: Record<PayLineKind, Tone> = {
  earning: "success",
  deduction: "danger",
  statutory: "warning",
  net_deduction: "danger",
  employer: "info",
};

function Row({ label, value, strong, muted }: { label: React.ReactNode; value: string; strong?: boolean; muted?: boolean }) {
  return (
    <div className={cn("flex items-baseline justify-between gap-4 py-1.5 text-sm", strong && "font-semibold", muted && "text-muted-foreground")}>
      <span className="min-w-0">{label}</span>
      <span className="shrink-0 tabular-nums">{value}</span>
    </div>
  );
}

/**
 * HR's own amount for one line, opened under the line it changes. On a
 * deduction it can be a waiver: the company forgives part or all of it, and
 * the employee sees the original amount and the message. The reason is
 * internal (HR and the audit log only).
 */
function LineOverrideForm({ line, currency, editing, onDone }: { line: PayslipLine; currency: string; editing: LineEditing; onDone: () => void }) {
  const t = useT();
  const current = line.details?.override;
  const calculated = Number(current?.calculated ?? line.amount);
  const canWaive = line.kind === "deduction" && calculated > 0;
  const [mode, setMode] = useState<"correct" | "waive">(current?.is_waiver && canWaive ? "waive" : "correct");
  const [amount, setAmount] = useState(String(Number(line.amount)));
  const [reason, setReason] = useState(current?.reason ?? "");
  const [message, setMessage] = useState(current?.employee_message ?? "");
  const [busy, setBusy] = useState(false);
  const waiving = mode === "waive";
  const n = Number(amount);
  const tooMuch = waiving && amount.trim() !== "" && n >= calculated;
  const valid = amount.trim() !== "" && n >= 0 && !tooMuch && reason.trim() !== "";

  function switchMode(next: "correct" | "waive") {
    setMode(next);
    // Waiving starts from forgiving it all; anything not below the rule's amount isn't a waiver.
    if (next === "waive" && !(Number(amount) < calculated)) setAmount("0");
  }

  async function run(action: () => Promise<boolean>) {
    setBusy(true);
    const ok = await action();
    setBusy(false);
    if (ok) onDone();
  }

  const id = (field: string) => `override-${field}-${line.code}`;

  return (
    <div className="mb-2 flex flex-col gap-3 rounded-md bg-muted/50 p-3">
      <p className="text-xs text-muted-foreground">{t("payroll.payslip.override.ruleSays", { amount: money(calculated, currency) })}</p>
      {canWaive && (
        <ChoiceCards
          name={id("mode")}
          value={mode}
          onChange={switchMode}
          options={[
            { value: "waive", label: t("payroll.payslip.override.modeWaive"), help: t("payroll.payslip.override.modeWaiveHelp") },
            { value: "correct", label: t("payroll.payslip.override.modeCorrect"), help: t("payroll.payslip.override.modeCorrectHelp") },
          ]}
        />
      )}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={id("amount")}>{t(waiving ? "payroll.payslip.override.stillDeduct" : "payroll.payslip.override.amount")}</Label>
        <Input
          id={id("amount")}
          type="number"
          inputMode="decimal"
          min={0}
          max={waiving ? calculated : undefined}
          step="0.01"
          value={amount}
          aria-invalid={tooMuch || undefined}
          onChange={(e) => setAmount(e.target.value)}
        />
        {waiving && (
          <p className={cn("text-xs", tooMuch ? "font-medium text-destructive" : "text-muted-foreground")}>
            {tooMuch
              ? t("payroll.payslip.override.waiveTooMuch", { amount: money(calculated, currency) })
              : t("payroll.payslip.override.stillDeductHint", { amount: money(calculated, currency) })}
          </p>
        )}
      </div>
      {waiving && (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={id("message")}>{t("payroll.payslip.override.message")}</Label>
          <Textarea id={id("message")} rows={2} maxLength={500} placeholder={t("payroll.payslip.override.messagePlaceholder")} value={message} onChange={(e) => setMessage(e.target.value)} />
          <p className="text-xs text-muted-foreground">{t("payroll.payslip.override.messageHint")}</p>
        </div>
      )}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={id("reason")}>{t(waiving ? "payroll.payslip.override.internalReason" : "payroll.payslip.override.reason")}</Label>
        <Textarea id={id("reason")} rows={2} maxLength={500} placeholder={t("payroll.payslip.override.reasonHint")} value={reason} onChange={(e) => setReason(e.target.value)} />
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        {current && (
          <Button variant="ghost" size="sm" className="mr-auto" disabled={busy} onClick={() => run(() => editing.clear(line))}>
            {t("payroll.payslip.override.useRule")}
          </Button>
        )}
        <Button variant="outline" size="sm" disabled={busy} onClick={onDone}>
          {t("common.action.cancel")}
        </Button>
        <Button
          size="sm"
          disabled={busy || !valid}
          onClick={() =>
            run(() => editing.save(line, { amount: n, reason: reason.trim(), is_waiver: waiving, employee_message: waiving ? message.trim() || null : null }))
          }
        >
          {busy ? t("common.message.saving") : t("common.action.save")}
        </Button>
      </div>
    </div>
  );
}

/**
 * A payslip read top to bottom: every line with how it was worked out, the
 * totals, and the attendance it came from. Used for saved payslips and for
 * the live preview in settings. With `editing`, lines made by a rule can be
 * set by hand. Without employer_cost (an employee's own payslip) the
 * company's cost line is left out.
 */
export function PayslipView({
  slip,
  highlight,
  editing,
  wide,
  aside,
}: {
  // inputs is null (and details_hidden true) on an employee's own payslip when their role may not see the breakdown.
  slip: Omit<PayslipBody, "employer_cost" | "inputs"> & { employer_cost?: PayslipBody["employer_cost"]; inputs: PayslipBody["inputs"] | null; details_hidden?: boolean };
  highlight?: string;
  editing?: LineEditing;
  // Two columns on large screens: the lines (what was earned and taken off) on the left,
  // the totals and what they were worked out from on the right.
  wide?: boolean;
  // Shown at the top of the right column (wide) or above everything (narrow), e.g. where the pay goes.
  aside?: React.ReactNode;
}) {
  const t = useT();
  const lang = useLang();
  const [openLine, setOpenLine] = useState<number | null>(null);
  const c = slip.currency;
  const inputs = slip.inputs;
  const a: PayslipBody["inputs"]["attendance"] = inputs?.attendance ?? {};
  const v: PayslipBody["inputs"]["variables"] = inputs?.variables ?? {};
  // A fact gets its colour only when it matters (e.g. absent > 0), so problems stand out and zeros stay quiet.
  const fact = (label: string, value: unknown, tone?: Tone | false) => (
    <div className={cn("rounded-md border px-3 py-2", tone ? TONE[tone].tile : "border-border")}>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={cn("text-sm font-medium tabular-nums", tone && TONE[tone].text)}>{String(value ?? 0)}</p>
    </div>
  );
  const count = (value: unknown) => Number(value ?? 0);

  const summary = (
    <div className="grid grid-cols-3 gap-2">
      <div className={cn("rounded-lg border p-3", TONE.info.tile)}>
        <p className="text-xs text-muted-foreground">{t("payroll.payslip.gross")}</p>
        <p className={cn("text-base font-semibold tabular-nums", TONE.info.text)}>{money(slip.gross, c)}</p>
      </div>
      <div className={cn("rounded-lg border p-3", TONE.warning.tile)}>
        <p className="text-xs text-muted-foreground">{t("payroll.payslip.statutory")}</p>
        <p className={cn("text-base font-semibold tabular-nums", TONE.warning.text)}>{money(Number(slip.nssf_employee) + Number(slip.tax), c)}</p>
      </div>
      <div className={cn("rounded-lg border-2 p-3", TONE.success.tile)}>
        <p className="text-xs font-medium text-muted-foreground">{t("payroll.payslip.net")}</p>
        <p className={cn("text-lg font-bold tabular-nums", TONE.success.text)}>{money(slip.net, c)}</p>
      </div>
    </div>
  );

  const lineSections = LINE_SECTIONS.map((section) => {
    const lines = slip.lines.filter((l) => l.kind === section.kind);
    if (lines.length === 0) return null;
    const tone = TONE[SECTION_TONE[section.kind]];
    return (
      <section key={section.kind}>
        <h3 className="mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          <span className={cn("size-2 rounded-full", tone.dot)} aria-hidden />
          {t(section.titleKey)}
        </h3>
        <div className={cn("divide-y divide-border rounded-lg border border-l-4 border-border px-3", tone.accent)}>
          {lines.map((line, i) => {
            const override = line.details?.override;
            const componentId = line.pay_component_id ?? null;
            // The employee's own payslip carries `waiver` / `adjusted`; HR's carries details.override.
            const waiver = line.waiver;
            const hrWaiver = override?.is_waiver ? override : null;
            return (
              <div key={`${line.code}-${i}`}>
                <div className={cn("flex items-start justify-between gap-4 py-2", highlight && line.code === highlight && "-mx-3 bg-primary/5 px-3")}>
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-1.5 text-sm font-medium">
                      {line.name}
                      {(waiver || hrWaiver) && <Badge variant="success">{t("payroll.payslip.override.waivedBadge")}</Badge>}
                      {override && !hrWaiver && <Badge variant="warning">{t("payroll.payslip.override.badge")}</Badge>}
                      {line.adjusted && <Badge variant="secondary">{t("payroll.payslip.adjusted")}</Badge>}
                    </p>
                    {override && !hrWaiver ? (
                      <p className="text-xs text-muted-foreground">{t("payroll.payslip.override.because", { reason: override.reason })}</p>
                    ) : (
                      line.explanation && <p className="text-xs text-muted-foreground">{line.explanation}</p>
                    )}
                    {Array.isArray(line.details?.days) && <OvertimeDays days={line.details.days as OvertimeDay[]} currency={c} />}
                    {/* HR's payslip keeps the days in details; the employee's own carries them as occurrences. */}
                    {(() => {
                      const days = line.occurrences ?? (Array.isArray(line.details?.occurrences) ? (line.details.occurrences as DeductionDay[]) : null);
                      return days && <DeductionDays days={days} currency={c} />;
                    })()}
                    {hrWaiver && (
                      <div className="mt-1 flex flex-col gap-0.5 text-xs text-muted-foreground">
                        <p className="font-medium text-success">
                          {t("payroll.payslip.override.waivedOf", { waived: money(hrWaiver.calculated - Number(line.amount), c), original: money(hrWaiver.calculated, c) })}
                        </p>
                        {hrWaiver.employee_message && <p>{t("payroll.payslip.override.employeeSees", { message: hrWaiver.employee_message })}</p>}
                        <p>
                          {t("payroll.payslip.override.because", { reason: hrWaiver.reason })}
                          {hrWaiver.by && ` · ${hrWaiver.by}`}
                        </p>
                      </div>
                    )}
                    {override && !hrWaiver && (
                      <p className="text-xs text-muted-foreground">
                        {t("payroll.payslip.override.wasRule", { amount: money(override.calculated, c) })}
                        {override.by && ` · ${override.by}`}
                      </p>
                    )}
                    {waiver && (
                      <div className="mt-1.5 flex gap-2 rounded-md border border-success/30 bg-success/10 px-2.5 py-2 text-xs">
                        <HeartHandshake className="mt-0.5 size-3.5 shrink-0 text-success" aria-hidden />
                        <div className="flex min-w-0 flex-col gap-0.5">
                          <p className="font-medium text-success">
                            {Number(line.amount) > 0
                              ? t("payroll.payslip.waiver.part", { amount: money(waiver.waived_amount, c) })
                              : t("payroll.payslip.waiver.all")}
                          </p>
                          {waiver.message && <p className="text-foreground">“{waiver.message}”</p>}
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <div className="text-right">
                      <p className={cn("text-sm font-medium tabular-nums", tone.text)}>
                        {section.sign && `${section.sign} `}
                        {money(line.amount, c)}
                      </p>
                      {(waiver || hrWaiver) && (
                        <p className="text-xs tabular-nums text-muted-foreground line-through">
                          {money(waiver ? waiver.original_amount : hrWaiver!.calculated, c)}
                        </p>
                      )}
                    </div>
                    {editing && componentId !== null && (
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        aria-label={t("payroll.payslip.override.edit", { line: line.name })}
                        onClick={() => setOpenLine(openLine === componentId ? null : componentId)}
                      >
                        <Pencil />
                      </Button>
                    )}
                  </div>
                </div>
                {editing && componentId !== null && openLine === componentId && (
                  <LineOverrideForm line={line} currency={c} editing={editing} onDone={() => setOpenLine(null)} />
                )}
              </div>
            );
          })}
        </div>
      </section>
    );
  });

  const totals = (
    <div className="overflow-hidden rounded-lg border border-border">
      <div className="px-3 py-1">
        <Row label={t("payroll.payslip.grossPay")} value={money(slip.gross, c)} />
        {slip.employer_cost !== undefined && <Row label={t("payroll.payslip.cost")} value={money(slip.employer_cost, c)} muted />}
      </div>
      {/* The line people look for first: what they actually receive. */}
      <div className={cn("flex items-baseline justify-between gap-4 border-t px-3 py-2.5", TONE.success.tile)}>
        <span className="text-sm font-semibold">{t("payroll.payslip.net")}</span>
        <span className={cn("text-base font-bold tabular-nums", TONE.success.text)}>{money(slip.net, c)}</span>
      </div>
    </div>
  );

  // Without inputs (the employee may not see their payslip details): a note instead of the facts.
  const workedFrom = inputs ? (
    <section>
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("payroll.payslip.workedFrom")}</h3>
      {/* The right column is narrow when wide: two facts a row there. */}
      <div className={cn("grid grid-cols-2 gap-2", !wide && "sm:grid-cols-4")}>
        {fact(t("payroll.payslip.daysWorked"), a.present_days, count(a.present_days) > 0 && "success")}
        {fact(t("payroll.payslip.absent"), v.absent_days, count(v.absent_days) > 0 && "danger")}
        {fact(t("payroll.payslip.missingScan"), a.incomplete_days, count(a.incomplete_days) > 0 && "warning")}
        {fact(t("payroll.payslip.lateArrivals"), v.late_count, count(v.late_count) > 0 && "warning")}
        {fact(t("payroll.payslip.dailyRate"), money(slip.daily_rate, c))}
        {fact(t("payroll.payslip.hourlyRate"), money(slip.hourly_rate, c))}
        {fact(t("payroll.payslip.dayBasis"), t("payroll.payslip.days", { n: inputs.rate_basis.days }))}
        {fact(
          t("payroll.payslip.taxRate"),
          slip.exchange_rate ? Number(slip.exchange_rate).toLocaleString("en-US") : c === "KHR" ? "—" : t("payroll.payslip.missing"),
          !slip.exchange_rate && c !== "KHR" && "danger",
        )}
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        {t("payroll.payslip.paidFor", { from: dateLabel(inputs.employed.from, lang), to: dateLabel(inputs.employed.to, lang) })} ·{" "}
        {slip.pay_type === "daily" ? t("payroll.payslip.perDay") : t("payroll.payslip.monthly")}
        {inputs.exchange_rate_source === "company_fallback" && ` · ${t("payroll.payslip.fallbackRate")}`}
      </p>
    </section>
  ) : (
    slip.details_hidden && <p className="text-xs text-muted-foreground">{t("payroll.payslip.detailsHidden")}</p>
  );

  const byMonth = inputs && (inputs.months?.length ?? 0) > 1 && (
    <section>
      <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("payroll.payslip.byMonth")}</h3>
      <div className="rounded-lg border border-border px-3 py-1">
        {inputs.months!.map((m) => (
          <Row key={m.month} label={t(m.days === 1 ? "payroll.payslip.monthDaysOne" : "payroll.payslip.monthDaysOther", { month: monthLabel(m.month, lang), n: m.days })} value={money(m.gross, c)} muted />
        ))}
      </div>
      <p className="mt-1 text-xs text-muted-foreground">{t("payroll.payslip.crossMonth")}</p>
    </section>
  );

  if (wide) {
    return (
      <div className="flex flex-col gap-5">
        <WarningList warnings={slip.warnings} />
        {/*
          Large screens: two columns, the right one staying in view while the lines scroll.
          Smaller: the right column dissolves (max-lg:contents) and order-* puts its pieces around
          the lines block in app order — where the pay goes and how much first, then the lines, then the inputs.
        */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:gap-6">
          <div className="flex min-w-0 flex-col gap-5 max-lg:order-3">{lineSections}</div>
          <div className="flex min-w-0 flex-col gap-5 max-lg:contents lg:sticky lg:top-0 lg:self-start">
            {aside && <div className="max-lg:order-1">{aside}</div>}
            <div className="max-lg:order-2">{summary}</div>
            <div className="max-lg:order-4">{totals}</div>
            {workedFrom && <div className="max-lg:order-5">{workedFrom}</div>}
            {byMonth && <div className="max-lg:order-6">{byMonth}</div>}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <WarningList warnings={slip.warnings} />
      {aside}
      {summary}
      {lineSections}
      {totals}
      {workedFrom}
      {byMonth}
    </div>
  );
}

/**
 * A saved payslip, opened from a pay run. With `onRunChange` (HR, run not yet
 * approved), its rule lines can be set by hand: the person is recalculated and
 * the run comes back with their new payslip. With `own`, it is the signed-in
 * person's payslip from their profile (read-only, no HR permission needed).
 */
export function PayslipDialog({
  payslipId,
  onOpenChange,
  onRunChange,
  own,
}: {
  payslipId: number | null;
  onOpenChange: (open: boolean) => void;
  onRunChange?: (run: PayRunDetail, employeeId: number) => void;
  own?: boolean;
}) {
  const t = useT();
  const lang = useLang();
  const { data: slip } = useApi<Payslip | MyPayslip>(
    payslipId ? () => (own ? api.myPay.payslip(payslipId) : api.payroll.payslip(payslipId)) : null,
    [payslipId, own],
    { notify: true },
  );

  const employeeId = slip?.employee?.id;
  const editing: LineEditing | undefined =
    slip && employeeId && onRunChange
      ? {
          save: (line, change) => apply(() => api.payroll.setLine(slip.pay_run_id, employeeId, line.pay_component_id!, change)),
          clear: (line) => apply(() => api.payroll.clearLine(slip.pay_run_id, employeeId, line.pay_component_id!)),
        }
      : undefined;

  async function apply(action: () => Promise<PayRunDetail>) {
    try {
      onRunChange!(await action(), employeeId!);
      notifySuccess(t("payroll.payslip.override.saved"));
      return true;
    } catch (err) {
      notifyError(err);
      return false;
    }
  }

  return (
    <Dialog open={payslipId !== null} onOpenChange={onOpenChange}>
      {/*
        Phones: a bottom sheet (shared PHONE_SHEET) like a banking app. Wider screens: a drawer
        from the right (SIDE_SHEET), so the pay run table stays in view behind it. Everywhere: the
        header stays put and only the body scrolls, so whose payslip it is never scrolls away.
      */}
      <DialogContent className={cn("flex max-h-[92vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl lg:max-w-4xl xl:max-w-5xl", PHONE_SHEET, SIDE_SHEET)}>
        <SheetHandle />
        <DialogHeader className="border-b px-4 pt-2 pb-3 pr-12 sm:px-5 sm:pt-5 lg:px-6">
          <DialogTitle className="flex flex-wrap items-center gap-2 text-base sm:text-lg">
            {slip?.employee?.name ?? t("payroll.payslip.title")}
            {slip?.employee?.employee_code && <Badge variant="secondary">{slip.employee.employee_code}</Badge>}
          </DialogTitle>
          <DialogDescription>
            {slip
              ? `${t("payroll.payslip.for", { period: slip.period_label ?? monthLabel(slip.month, lang) })}${slip.pay_group ? ` · ${slip.pay_group.name}` : ""}`
              : t("common.message.loading")}
          </DialogDescription>
        </DialogHeader>
        {/* Extra room at the bottom on phones so the home bar never covers the last line. */}
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:px-5 sm:pb-5 lg:p-6">
          {slip ? (
            <PayslipView
              slip={slip}
              editing={editing}
              wide
              aside={"payment" in slip && slip.payment ? <PaymentCard payment={slip.payment} frozen={slip.status === "approved" || slip.status === "paid"} /> : undefined}
            />
          ) : (
            <div className="flex flex-col gap-3">
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-64 w-full" />
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
