"use client";

import Link from "next/link";
import type { CompaniesOverview } from "@/lib/api";
import { useLang, useT } from "@/lib/i18n";
import { formatMonth } from "./format";
import { MonthChart } from "./month-chart";
import { Panel } from "./panel";

const STATUS_COLORS = { trial: "bg-info", active: "bg-success", suspended: "bg-warning", cancelled: "bg-destructive" } as const;

const whole = (value: number) => value.toLocaleString("en-US");

export function GrowthPanel({ companies, range }: { companies: CompaniesOverview; range: number }) {
  const t = useT();
  const lang = useLang();
  const months = companies.growth.slice(-range);

  return (
    <Panel
      title={t("dashboard.growth")}
      note={t("dashboard.growthNote")}
      table={{
        head: [t("dashboard.month"), t("dashboard.newSeries"), t("dashboard.totalSeries")],
        rows: months.map((row) => [formatMonth(row.month, lang, true), whole(row.new), whole(row.total)]),
      }}
    >
      <MonthChart
        kind="line"
        months={months.map((row) => row.month)}
        format={whole}
        series={[{ label: t("dashboard.totalSeries"), color: "var(--chart-1)", values: months.map((row) => row.total) }]}
        extra={{ label: t("dashboard.newSeries"), values: months.map((row) => row.new) }}
      />
    </Panel>
  );
}

export function StatusPanel({ companies }: { companies: CompaniesOverview }) {
  const t = useT();

  return (
    <Panel title={t("dashboard.statuses")} href="/companies">
      <div className="flex h-3 gap-0.5" aria-hidden>
        {companies.by_status
          .filter((row) => row.count > 0)
          .map((row) => (
            <span key={row.status} className={`rounded-xs ${STATUS_COLORS[row.status]}`} style={{ flexGrow: row.count }} />
          ))}
      </div>
      <ul className="mt-3 divide-y divide-border text-sm">
        {companies.by_status.map((row) => (
          <li key={row.status} className="flex items-center gap-2 py-2.5">
            <span className={`size-2.5 rounded-xs ${STATUS_COLORS[row.status]}`} />
            {t(`companies.${row.status}`)}
            <span className="ml-auto font-medium tabular-nums">{whole(row.count)}</span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

export function LargestPanel({ companies }: { companies: CompaniesOverview }) {
  const t = useT();

  return (
    <Panel title={t("dashboard.largest")} note={t("dashboard.largestNote")} href="/companies">
      {companies.largest.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">{t("dashboard.noData")}</p>}
      <ul className="-my-2 divide-y divide-border text-sm">
        {companies.largest.map((company) => (
          <li key={company.id} className="flex items-center justify-between gap-3 py-2">
            <div className="min-w-0">
              <Link href={`/companies/${company.id}`} className="block truncate font-medium text-primary hover:underline">
                {company.name}
              </Link>
              <p className="text-xs text-muted-foreground">{company.plan ?? t("companies.noPlan")}</p>
            </div>
            <span className="shrink-0 tabular-nums">
              {company.max_employees === null
                ? whole(company.employees)
                : t("companies.ofLimit", { used: whole(company.employees), limit: whole(company.max_employees) })}
            </span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
