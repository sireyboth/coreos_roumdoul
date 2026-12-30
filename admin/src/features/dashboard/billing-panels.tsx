"use client";

import type { BillingOverview } from "@/lib/api";
import { useLang, useT } from "@/lib/i18n";
import { BarList } from "./bar-list";
import { formatMoney, formatMonth } from "./format";
import { MonthChart } from "./month-chart";
import { Panel } from "./panel";

/** Money invoiced and money received, month by month. */
export function RevenuePanel({ billing, range, className }: { billing: BillingOverview; range: number; className?: string }) {
  const t = useT();
  const lang = useLang();
  const months = billing.months.slice(-range);
  const money = (value: string | number) => formatMoney(value, billing.currency);

  return (
    <Panel
      title={t("dashboard.revenue")}
      note={t("dashboard.revenueNote", { currency: billing.currency })}
      className={className}
      table={{
        head: [t("dashboard.month"), t("dashboard.issuedSeries"), t("dashboard.collectedSeries")],
        rows: months.map((row) => [formatMonth(row.month, lang, true), money(row.issued), money(row.collected)]),
      }}
    >
      <MonthChart
        kind="bars"
        months={months.map((row) => row.month)}
        format={money}
        series={[
          { label: t("dashboard.issuedSeries"), color: "var(--chart-2)", values: months.map((row) => Number(row.issued)) },
          { label: t("dashboard.collectedSeries"), color: "var(--chart-1)", values: months.map((row) => Number(row.collected)) },
        ]}
      />
    </Panel>
  );
}

export function AgingPanel({ billing }: { billing: BillingOverview }) {
  const t = useT();

  return (
    <Panel title={t("dashboard.aging")} note={t("dashboard.agingNote")} href="/billing">
      <BarList
        bars={billing.aging.map((row) => ({
          label: t(`dashboard.${row.bucket}`, { count: row.count }),
          value: Number(row.amount),
          shown: formatMoney(row.amount, billing.currency),
          color: row.bucket === "not_due" ? "var(--chart-1)" : "var(--chart-2)",
        }))}
      />
    </Panel>
  );
}
