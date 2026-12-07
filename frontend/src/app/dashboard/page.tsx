"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowUpRight,
  Building2,
  CalendarCheck2,
  CalendarX2,
  Cake,
  CheckCircle2,
  ClipboardCheck,
  FileClock,
  Hourglass,
  QrCode,
  RefreshCw,
  UserRoundCheck,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ChartCard, ChartEmpty } from "@/components/dashboard/charts/chart-card";
import { BarListChart, ShareBar, StackedColumnChart } from "@/components/dashboard/charts/charts";
import { StatTile, type StatDelta } from "@/components/dashboard/charts/stat-tile";
import { EmployeeAvatar } from "@/components/dashboard/employees/employee-avatar";
import { DayStatusBadge } from "@/components/dashboard/attendance/day-status-badge";
import { homeFor } from "@/components/dashboard/layout/nav";
import { RUN_STATUS, compactMoney, money, monthLabel } from "@/components/dashboard/payroll/shared";
import { useMe } from "@/contexts/me-context";
import { useApi } from "@/hooks/use-api";
import { api, type DashboardPerson, type DashboardSummary } from "@/lib/api";
import { dateLocale, useLang, useT, type Lang, type TKey } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/*
 * The owner's dashboard: today on the floor, what is waiting on them, how the
 * month is going, the team and the wage bill. Everything comes from one small
 * request (GET /api/dashboard/summary); each section only appears when the
 * server sends it, which it does only for people allowed to see that data.
 */

// Status colours carry meaning here (good / warning / problem), so they use the theme's status tokens.
const COLOR = {
  onTime: "var(--success)",
  late: "var(--warning)",
  missing: "var(--destructive)",
  waiting: "var(--muted-foreground)",
};

// Local calendar date as YYYY-MM-DD (toISOString would shift it to UTC).
function isoDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function greeting(): TKey {
  const hour = new Date().getHours();
  if (hour < 12) return "home.greeting.morning";
  if (hour < 18) return "home.greeting.afternoon";
  return "home.greeting.evening";
}

/** "21 Sep" in the chosen language. */
function shortDate(date: string, lang: Lang): string {
  return new Date(`${date}T00:00:00`).toLocaleDateString(dateLocale(lang), { day: "numeric", month: "short" });
}

const percent = (v: number | null | undefined) => (v === null || v === undefined ? "—" : `${v.toFixed(1)}%`);

export default function DashboardPage() {
  const { me } = useMe();
  const router = useRouter();
  const t = useT();
  const lang = useLang();
  const canDashboard = me?.permissions.includes("dashboard.view") ?? false;

  // Roles without dashboard.view (e.g. employees) never see this page — send
  // them to the first page they can use.
  // Phones get the app-style home screen instead; its Overview tile comes
  // back with ?view=full to see this page anyway.
  // The query string is carried along, so alert links like ?birthday={id}
  // (from the bell or a tapped push) still open their popup after the redirect.
  useEffect(() => {
    if (!me) return;
    const query = window.location.search;
    const phone = window.matchMedia("(max-width: 767px)").matches;
    const full = new URLSearchParams(query).get("view") === "full";
    if (phone && !full) router.replace(`/dashboard/home${query}`);
    else if (!canDashboard) router.replace(`${homeFor(me)}${query}`);
  }, [me, canDashboard, router]);

  const { data, error, loading, reload } = useApi(me && canDashboard ? () => api.dashboard.summary() : null, [me?.user.id], { keepPrevious: true });
  // When the numbers were loaded, for the "Updated 10:42" line — noted when new data arrives
  // (React's "adjust state while rendering" pattern, rather than an effect).
  const [loaded, setLoaded] = useState<{ data: DashboardSummary; at: Date } | null>(null);
  if (data && loaded?.data !== data) setLoaded({ data, at: new Date() });
  const loadedAt = loaded?.at ?? null;

  if (!me || !canDashboard) return null;

  // A failed load shows dashes, not zeros — a zero would look like real data.
  const summary: DashboardSummary | null = data ?? (error ? emptySummary() : null);
  const owner = summary?.today_board != null || summary?.month != null;

  return (
    <div className="flex w-full flex-col gap-6 p-4 sm:p-6 lg:p-8">
      {/* Header: who, when, and the two actions that matter here. */}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm text-muted-foreground">
            {new Date().toLocaleDateString(dateLocale(lang), { weekday: "long", year: "numeric", month: "long", day: "numeric" })}
            {me.company?.name && <span className="text-muted-foreground"> · {me.company.name}</span>}
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">
            {t(greeting())}, {me.user.name.split(" ")[0]}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">{t("app.dashboard.hero.overview")}</p>
        </div>
        <div className="flex items-center gap-2">
          {loadedAt && (
            <span className="hidden text-xs text-muted-foreground sm:inline">
              {t("app.dashboard.hero.updated", { time: loadedAt.toLocaleTimeString(dateLocale(lang), { hour: "2-digit", minute: "2-digit" }) })}
            </span>
          )}
          <Button variant="outline" size="sm" onClick={reload} disabled={loading} aria-label={t("app.dashboard.hero.refresh")}>
            <RefreshCw className={cn("size-4", loading && "animate-spin")} />
            <span className="hidden sm:inline">{t("app.dashboard.hero.refresh")}</span>
          </Button>
          {me.employee && me.modules.attendance && (
            <Button size="sm" render={<Link href="/dashboard/attendance" />} nativeButton={false}>
              <QrCode className="size-4" />
              {t("app.dashboard.hero.checkInOut")}
            </Button>
          )}
        </div>
      </header>

      {summary === null ? (
        <LoadingState />
      ) : owner ? (
        <OwnerView summary={summary} lang={lang} />
      ) : (
        <BasicView summary={summary} />
      )}
    </div>
  );
}

function emptySummary(): DashboardSummary {
  return {
    today: isoDate(new Date()),
    employees: null,
    branches: null,
    attendance: null,
    today_board: null,
    attention: { requests: null, corrections: null, overtime: null, unscheduled: null, probation_ending: null, probation_days: null, birthdays: null, payroll_to_approve: null },
    month: null,
    people: null,
    payroll: null,
  };
}

// ─── Owner view ──────────────────────────────────────────────────────────

function OwnerView({ summary, lang }: { summary: DashboardSummary; lang: Lang }) {
  return (
    <>
      <section className="grid gap-6 xl:grid-cols-3">
        {summary.today_board && <TodayCard board={summary.today_board} className="xl:col-span-2" />}
        <AttentionCard attention={summary.attention} className={cn(!summary.today_board && "xl:col-span-3")} />
      </section>

      {summary.month && <MonthSection month={summary.month} lang={lang} />}

      <section className="grid gap-6 lg:grid-cols-2 xl:grid-cols-3">
        {summary.people && <PeopleCard people={summary.people} />}
        {summary.payroll && <PayrollCard payroll={summary.payroll} lang={lang} />}
        {summary.attendance && <RecentActivity recent={summary.attendance.recent} className={cn(!summary.payroll && "xl:col-span-2")} />}
      </section>
    </>
  );
}

/** Today against the schedule: one bar for the people due in, then who is missing and who is late. */
function TodayCard({ board, className }: { board: NonNullable<DashboardSummary["today_board"]>; className?: string }) {
  const t = useT();
  const onTime = board.present - board.late;

  return (
    <Card className={cn("min-w-0", className)}>
      <CardHeader>
        <CardTitle className="text-base">{t("app.dashboard.today.title")}</CardTitle>
        <CardDescription>{t("app.dashboard.today.description")}</CardDescription>
        <CardAction>
          <Link href={`/dashboard/attendance?date=${isoDate(new Date())}`} className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
            {t("app.dashboard.today.open")} <ArrowUpRight className="size-3.5" />
          </Link>
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        {board.scheduled === 0 ? (
          <p className="rounded-lg border border-dashed border-border py-6 text-center text-sm text-muted-foreground">{t("app.dashboard.today.nobody")}</p>
        ) : (
          <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <div className="flex flex-col gap-4">
              <p className="text-3xl font-semibold tracking-tight tabular-nums">
                {t("app.dashboard.today.inOf", { n: board.present, total: board.scheduled })}
              </p>
              <ShareBar
                total={board.scheduled}
                format={(v) => String(v)}
                parts={[
                  { label: t("app.dashboard.today.onTime"), value: onTime, color: COLOR.onTime },
                  { label: t("app.dashboard.today.late"), value: board.late, color: COLOR.late },
                  { label: t("app.dashboard.today.notCheckedIn"), value: board.not_checked_in, color: COLOR.missing },
                  { label: t("app.dashboard.today.notStarted"), value: board.not_started, color: COLOR.waiting },
                ]}
              />
            </div>
            <div className="grid content-start gap-4">
              <PeopleList
                title={t("app.dashboard.today.missingTitle")}
                hint={t("app.dashboard.today.missingHint")}
                total={board.not_checked_in}
                empty={t("app.dashboard.today.allIn")}
                rows={board.not_checked_in_list.map((m) => ({ person: m.employee, meta: t("app.dashboard.today.shiftAt", { time: m.starts_at }) }))}
                tone="destructive"
              />
              <PeopleList
                title={t("app.dashboard.today.lateTitle")}
                hint={t("app.dashboard.today.lateHint")}
                total={board.late}
                empty={t("app.dashboard.today.noLate")}
                rows={board.late_list.map((l) => ({
                  person: l.employee,
                  meta: l.check_in ? t("app.dashboard.today.inAt", { time: l.check_in }) : undefined,
                  value: t("app.dashboard.today.lateBy", { n: l.minutes }),
                }))}
                tone="warning"
              />
            </div>
          </div>
        )}

        {/* People not due in today, so not in the bar above. */}
        <div className="grid grid-cols-3 gap-3 border-t border-border pt-4">
          <MiniStat icon={CalendarX2} label={t("app.dashboard.today.onLeave")} value={board.on_leave} />
          <MiniStat icon={CalendarCheck2} label={t("app.dashboard.today.off")} value={board.off} />
          <MiniStat icon={Users} label={t("app.dashboard.today.unscheduled")} value={board.unscheduled} warn={board.unscheduled > 0} />
        </div>
      </CardContent>
    </Card>
  );
}

function MiniStat({ icon: Icon, label, value, warn }: { icon: LucideIcon; label: string; value: number; warn?: boolean }) {
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground", warn && "bg-warning/15 text-warning")}>
        <Icon className="size-4" />
      </span>
      <div className="min-w-0">
        <p className="text-lg font-semibold leading-tight tabular-nums">{value}</p>
        <p className="truncate text-xs text-muted-foreground">{label}</p>
      </div>
    </div>
  );
}

/** A short named list of people, with "+N more" when the server sent only the first few. */
function PeopleList({
  title,
  hint,
  total,
  empty,
  rows,
  tone,
}: {
  title: string;
  hint: string;
  total: number;
  empty: string;
  rows: { person: DashboardPerson; meta?: string; value?: string }[];
  tone: "destructive" | "warning";
}) {
  const t = useT();
  const shown = rows.slice(0, 4);
  const more = total - shown.length;

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-sm font-medium">
          {title} <span className={cn("tabular-nums", total > 0 && (tone === "destructive" ? "text-destructive" : "text-warning"))}>{total}</span>
        </p>
        <p className="truncate text-xs text-muted-foreground">{hint}</p>
      </div>
      {total === 0 ? (
        <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <CheckCircle2 className="size-4 text-success" /> {empty}
        </p>
      ) : (
        <ul className="flex flex-col gap-1">
          {shown.map(({ person, meta, value }) => (
            <li key={person.id}>
              <PersonRow person={person} meta={meta} value={value} />
            </li>
          ))}
          {more > 0 && <li className="pl-11 text-xs text-muted-foreground">{t("app.dashboard.today.more", { n: more })}</li>}
        </ul>
      )}
    </div>
  );
}

function PersonRow({ person, meta, value }: { person: DashboardPerson; meta?: string; value?: string }) {
  return (
    <Link href={`/dashboard/employees/${person.id}`} className="-mx-2 flex items-center gap-3 rounded-md px-2 py-1.5 hover:bg-muted/60">
      <EmployeeAvatar name={person.name} photoUrl={person.photo_url} className="size-8" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{person.name}</span>
        {meta && <span className="block truncate text-xs text-muted-foreground">{meta}</span>}
      </span>
      {value && <span className="shrink-0 text-sm font-medium tabular-nums">{value}</span>}
    </Link>
  );
}

/** Everything waiting on the owner, biggest pile first; only rows they may act on, and only when there is something. */
function AttentionCard({ attention, className }: { attention: DashboardSummary["attention"]; className?: string }) {
  const t = useT();
  const items: { key: string; label: string; count: number | null; href: string; icon: LucideIcon }[] = [
    { key: "requests", label: t("app.dashboard.attention.requests"), count: attention.requests, href: "/dashboard/requests?scope=approvals", icon: ClipboardCheck },
    { key: "corrections", label: t("app.dashboard.attention.corrections"), count: attention.corrections, href: "/dashboard/attendance?tab=corrections&status=pending", icon: FileClock },
    { key: "overtime", label: t("app.dashboard.attention.overtime"), count: attention.overtime, href: "/dashboard/attendance?tab=overtime", icon: Hourglass },
    { key: "payroll", label: t("app.dashboard.attention.payroll"), count: attention.payroll_to_approve, href: "/dashboard/payroll", icon: Wallet },
    { key: "unscheduled", label: t("app.dashboard.attention.unscheduled"), count: attention.unscheduled, href: "/dashboard/work-schedules", icon: CalendarX2 },
    { key: "probation", label: t("app.dashboard.attention.probation", { n: attention.probation_days ?? 14 }), count: attention.probation_ending, href: "/dashboard/employees", icon: UserRoundCheck },
    { key: "birthdays", label: t("app.dashboard.attention.birthdays"), count: attention.birthdays, href: "/dashboard/birthdays", icon: Cake },
  ];
  const open = items.filter((i): i is typeof i & { count: number } => (i.count ?? 0) > 0);

  return (
    <Card className={cn("min-w-0", className)}>
      <CardHeader>
        <CardTitle className="text-base">{t("app.dashboard.attention.title")}</CardTitle>
        <CardDescription>{t("app.dashboard.attention.description")}</CardDescription>
      </CardHeader>
      <CardContent>
        {open.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-border py-8 text-center">
            <CheckCircle2 className="size-6 text-success" />
            <p className="text-sm text-muted-foreground">{t("app.dashboard.attention.clear")}</p>
          </div>
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {open.map(({ key, label, count, href, icon: Icon }) => (
              <li key={key}>
                <Link href={href} className="group -mx-2 flex items-center gap-3 rounded-md px-2 py-3 hover:bg-muted/60">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
                    <Icon className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm">{label}</span>
                  <Badge variant="secondary" className="tabular-nums">{count}</Badge>
                  <ArrowUpRight className="size-4 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

/** The month so far: four headline rates with last month beside them, the daily chart, and who was late most. */
function MonthSection({ month, lang }: { month: NonNullable<DashboardSummary["month"]>; lang: Lang }) {
  const t = useT();
  const { totals, previous } = month;
  const vs = t("app.dashboard.month.vs", { date: `${shortDate(previous.from, lang)} – ${shortDate(previous.to, lang)}` });

  // Rates move in percentage points; previous: 0 leaves out the "(+x%)" of a percentage, which would mislead here.
  const rateDelta = (now: number | null, before: number | null, upIs: StatDelta["upIs"]): StatDelta | null =>
    now === null || before === null ? null : { change: now - before, previous: 0, vs, upIs, format: (v) => t("app.dashboard.month.points", { n: v.toFixed(1) }) };

  const chartData = useMemo(
    () => month.days.map((d) => ({ day: shortDate(d.date, lang), onTime: d.on_time, late: d.late, absent: d.absent })),
    [month.days, lang],
  );
  const anyData = month.days.some((d) => d.on_time + d.late + d.absent > 0);

  return (
    <section className="flex flex-col gap-4">
      <div>
        <h2 className="text-lg font-semibold tracking-tight">{t("app.dashboard.month.title")}</h2>
        <p className="text-sm text-muted-foreground">
          {t("app.dashboard.month.description", { from: shortDate(month.from, lang), to: shortDate(month.to, lang) })}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile
          label={t("app.dashboard.month.attendanceRate")}
          value={percent(totals.attendance_rate)}
          hint={t("app.dashboard.month.attendanceHint")}
          delta={rateDelta(totals.attendance_rate, previous.attendance_rate, "good")}
          emphasis
        />
        <StatTile
          label={t("app.dashboard.month.onTimeRate")}
          value={percent(totals.on_time_rate)}
          hint={t("app.dashboard.month.onTimeHint")}
          delta={rateDelta(totals.on_time_rate, previous.on_time_rate, "good")}
        />
        <StatTile
          label={t("app.dashboard.month.lateArrivals")}
          value={String(totals.late)}
          hint={t("app.dashboard.month.lateMinutes", { n: totals.late_minutes })}
          delta={{ change: totals.late - previous.late, previous: previous.late, vs, upIs: "bad", format: (v) => String(v) }}
        />
        <StatTile
          label={t("app.dashboard.month.leaveTaken")}
          value={t("app.dashboard.month.days", { n: month.leave_days })}
          hint={t("app.dashboard.month.leaveHint")}
        />
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <ChartCard title={t("app.dashboard.month.chartTitle")} description={t("app.dashboard.month.chartDescription")} className="xl:col-span-2">
          {anyData ? (
            <StackedColumnChart
              data={chartData}
              xKey="day"
              series={[
                { key: "onTime", label: t("app.dashboard.month.onTime"), color: COLOR.onTime },
                { key: "late", label: t("app.dashboard.month.late"), color: COLOR.late },
                { key: "absent", label: t("app.dashboard.month.absent"), color: COLOR.missing },
              ]}
            />
          ) : (
            <ChartEmpty>{t("app.dashboard.month.chartEmpty")}</ChartEmpty>
          )}
        </ChartCard>

        <ChartCard title={t("app.dashboard.month.topLateTitle")} description={t("app.dashboard.month.topLateDescription")}>
          {month.top_late.length === 0 ? (
            <p className="flex items-center gap-1.5 py-6 text-sm text-muted-foreground">
              <CheckCircle2 className="size-4 text-success" /> {t("app.dashboard.month.topLateEmpty")}
            </p>
          ) : (
            <ol className="flex flex-col gap-1">
              {month.top_late.map((row) => (
                <li key={row.employee.id}>
                  <PersonRow
                    person={row.employee}
                    meta={t("app.dashboard.month.topLateMinutes", { n: row.minutes })}
                    value={t("app.dashboard.month.topLateDays", { n: row.days })}
                  />
                </li>
              ))}
            </ol>
          )}
        </ChartCard>
      </div>
    </section>
  );
}

function PeopleCard({ people }: { people: NonNullable<DashboardSummary["people"]> }) {
  const t = useT();
  const branches = people.by_branch.map((b) => ({ label: b.branch?.name ?? t("app.dashboard.people.noBranch"), value: b.total }));

  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle className="text-base">{t("app.dashboard.people.title")}</CardTitle>
        <CardDescription>{t("app.dashboard.people.description")}</CardDescription>
        <CardAction>
          <Link href="/dashboard/employees" className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
            {t("app.dashboard.people.open")} <ArrowUpRight className="size-3.5" />
          </Link>
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-3xl font-semibold tracking-tight tabular-nums">{people.active}</p>
            <p className="text-xs text-muted-foreground">{t("app.dashboard.people.active")}</p>
          </div>
          <dl className="grid grid-cols-3 gap-4 text-right">
            <Figure label={t("app.dashboard.people.probation")} value={people.on_probation} />
            <Figure label={t("app.dashboard.people.joined")} value={people.joined_this_month} sign="+" />
            <Figure label={t("app.dashboard.people.left")} value={people.left_this_month} sign="−" />
          </dl>
        </div>
        {branches.length > 1 && (
          <div className="flex flex-col gap-2">
            <p className="text-xs font-medium text-muted-foreground">{t("app.dashboard.people.byBranch")}</p>
            <BarListChart data={branches} format={(v) => String(v)} compact={(v) => String(v)} valueLabel={t("app.dashboard.people.people")} max={6} />
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function Figure({ label, value, sign }: { label: string; value: number; sign?: "+" | "−" }) {
  return (
    <div>
      <dd className="text-lg font-semibold tabular-nums">{value > 0 && sign ? `${sign}${value}` : value}</dd>
      <dt className="text-xs text-muted-foreground">{label}</dt>
    </div>
  );
}

function PayrollCard({ payroll, lang }: { payroll: NonNullable<DashboardSummary["payroll"]>; lang: Lang }) {
  const t = useT();
  const currencies = Object.keys(payroll.totals);

  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle className="text-base">{t("app.dashboard.payroll.title")}</CardTitle>
        {payroll.month && <CardDescription>{t("app.dashboard.payroll.description", { month: monthLabel(payroll.month, lang) })}</CardDescription>}
        <CardAction>
          <Link href="/dashboard/payroll" className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
            {t("app.dashboard.payroll.open")} <ArrowUpRight className="size-3.5" />
          </Link>
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        {payroll.month === null || currencies.length === 0 ? (
          <p className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
            <Wallet className="size-4" /> {t("app.dashboard.payroll.none")}
          </p>
        ) : (
          <>
            {currencies.map((currency) => {
              const now = payroll.totals[currency];
              const before = payroll.previous_totals?.[currency];
              const change = before ? now.employer_cost - before.employer_cost : null;
              return (
                <div key={currency} className="flex flex-col gap-3">
                  <div>
                    <p className="text-xs text-muted-foreground">{t("app.dashboard.payroll.employerCost")}</p>
                    <p className="text-3xl font-semibold tracking-tight tabular-nums">{money(now.employer_cost, currency)}</p>
                    {change !== null && payroll.previous_month && (
                      <p className="text-xs text-muted-foreground">
                        <span className="font-medium text-foreground">
                          {change >= 0 ? "+" : "−"}
                          {compactMoney(Math.abs(change), currency)}
                        </span>{" "}
                        {t("app.dashboard.payroll.vs", { month: monthLabel(payroll.previous_month, lang) })}
                      </p>
                    )}
                  </div>
                  <dl className="grid grid-cols-2 gap-4">
                    <div>
                      <dt className="text-xs text-muted-foreground">{t("app.dashboard.payroll.net")}</dt>
                      <dd className="font-semibold tabular-nums">{money(now.net, currency)}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">{t("app.dashboard.payroll.paid")}</dt>
                      <dd className="font-semibold tabular-nums">{now.employees}</dd>
                    </div>
                  </dl>
                </div>
              );
            })}
            <div className="flex flex-col gap-1.5 border-t border-border pt-4">
              <p className="text-xs font-medium text-muted-foreground">{t("app.dashboard.payroll.runs")}</p>
              {payroll.runs.map((run) => (
                <Link
                  key={run.id}
                  href={`/dashboard/payroll/runs/${run.id}`}
                  className="-mx-2 flex items-center justify-between gap-3 rounded-md px-2 py-1.5 text-sm hover:bg-muted/60"
                >
                  <span className="min-w-0 truncate">
                    {run.group ?? "—"}{" "}
                    <span className="text-xs text-muted-foreground">
                      {shortDate(run.period_start, lang)} – {shortDate(run.period_end, lang)}
                    </span>
                  </span>
                  <Badge variant={RUN_STATUS[run.status].variant}>{t(RUN_STATUS[run.status].labelKey)}</Badge>
                </Link>
              ))}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

function RecentActivity({ recent, className }: { recent: NonNullable<DashboardSummary["attendance"]>["recent"]; className?: string }) {
  const t = useT();
  return (
    <Card className={cn("min-w-0", className)}>
      <CardHeader>
        <CardTitle className="text-base">{t("app.dashboard.recent.title")}</CardTitle>
        <CardDescription>{t("app.dashboard.recent.description")}</CardDescription>
        <CardAction>
          <Link href="/dashboard/attendance" className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
            {t("app.dashboard.recent.viewAll")} <ArrowUpRight className="size-3.5" />
          </Link>
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col divide-y divide-border">
        {recent.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">{t("app.dashboard.recent.empty")}</p>}
        {recent.map((s) => (
          <div key={s.id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
            <EmployeeAvatar name={s.employee.name} photoUrl={s.employee.photo_url} className="size-8" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{s.employee.name}</p>
              <p className="truncate text-xs text-muted-foreground">
                {s.date} · {s.check_in ?? "—"}
                {s.check_out ? ` → ${s.check_out}` : ""}
              </p>
            </div>
            {s.late_minutes > 0 && <Badge variant="warning">{t("app.dashboard.recent.late", { n: s.late_minutes })}</Badge>}
            <DayStatusBadge status={s.status} />
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

// ─── For roles that see the dashboard but don't manage attendance ────────

function BasicView({ summary }: { summary: DashboardSummary }) {
  const t = useT();
  const tiles: { label: string; value: number | null; hint: string; icon: LucideIcon; href?: string }[] = [];
  if (summary.attendance) {
    tiles.push({ label: t("app.dashboard.kpi.checkedIn"), value: summary.attendance.checked_in_today, hint: t("app.dashboard.kpi.checkedInHint"), icon: CalendarCheck2, href: "/dashboard/attendance" });
    tiles.push({ label: t("app.dashboard.kpi.corrections"), value: summary.attendance.pending_corrections, hint: t("app.dashboard.kpi.correctionsHint"), icon: FileClock, href: "/dashboard/attendance?tab=corrections&status=pending" });
  }
  if (summary.employees !== null) tiles.push({ label: t("app.dashboard.kpi.employees"), value: summary.employees, hint: t("app.dashboard.kpi.employeesHint"), icon: Users, href: "/dashboard/employees" });
  if (summary.branches !== null) tiles.push({ label: t("app.dashboard.kpi.branches"), value: summary.branches, hint: t("app.dashboard.kpi.branchesHint"), icon: Building2, href: "/dashboard/branches" });

  return (
    <>
      {tiles.length > 0 && (
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {tiles.map(({ label, value, hint, icon: Icon, href }) => {
            const body = (
              <Card className="h-full transition-colors hover:border-primary/30">
                <CardContent className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm text-muted-foreground">{label}</p>
                    <p className="mt-1 text-3xl font-semibold tracking-tight tabular-nums">{value ?? "—"}</p>
                    <p className="mt-1 truncate text-xs text-muted-foreground">{hint}</p>
                  </div>
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
                    <Icon className="size-4" />
                  </span>
                </CardContent>
              </Card>
            );
            return href ? (
              <Link key={label} href={href} className="block">
                {body}
              </Link>
            ) : (
              <div key={label}>{body}</div>
            );
          })}
        </section>
      )}
      <section className="grid gap-6 xl:grid-cols-3">
        <AttentionCard attention={summary.attention} />
        {summary.attendance && <RecentActivity recent={summary.attendance.recent} className="xl:col-span-2" />}
      </section>
    </>
  );
}

function LoadingState() {
  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-6 xl:grid-cols-3">
        <Skeleton className="h-72 xl:col-span-2" />
        <Skeleton className="h-72" />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-28" />
        ))}
      </div>
      <Skeleton className="h-72" />
    </div>
  );
}
