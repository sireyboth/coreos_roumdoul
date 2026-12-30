"use client";

import type { SubscriptionsOverview } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { BarList } from "./bar-list";
import { formatMoney } from "./format";
import { Panel } from "./panel";

export function PlansPanel({ subscriptions }: { subscriptions: SubscriptionsOverview }) {
  const t = useT();

  return (
    <Panel title={t("dashboard.plans")} note={t("dashboard.plansNote")} href="/subscriptions">
      <BarList
        bars={subscriptions.plans.map((row) => ({
          label: t("dashboard.planCompanies", { plan: row.plan ?? "—", count: row.companies }),
          value: Number(row.mrr),
          shown: formatMoney(row.mrr, subscriptions.currency),
        }))}
      />
    </Panel>
  );
}
