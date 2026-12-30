"use client";

import { useCallback, useState } from "react";
import { LoadState } from "@/components/shared/load-state";
import { useLoad } from "@/components/shared/use-load";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { ActivityPanel } from "./activity-panel";
import { AttentionPanel } from "./attention-panel";
import { AgingPanel, RevenuePanel } from "./billing-panels";
import { GrowthPanel, LargestPanel, StatusPanel } from "./company-panels";
import { KpiCards } from "./kpi-cards";
import { PlansPanel } from "./subscription-panel";

const RANGES = [6, 12];

/** The home page. An admin sees only the sections of pages they may open. */
export function DashboardPage() {
  const t = useT();
  const [range, setRange] = useState(12);
  const load = useCallback(() => api.dashboard.overview(), []);
  const { data, error } = useLoad(load);

  return (
    <div className="mx-auto max-w-screen-2xl space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{t("dashboard.title")}</h1>
          <p className="text-sm text-muted-foreground">{t("dashboard.intro")}</p>
        </div>
        {(data?.billing || data?.companies) && (
          <div role="group" aria-label={t("dashboard.range")} className="flex gap-1 rounded-lg bg-secondary p-1">
            {RANGES.map((count) => (
              <Button key={count} size="sm" variant={range === count ? "default" : "ghost"} aria-pressed={range === count} onClick={() => setRange(count)}>
                {t("dashboard.months", { count })}
              </Button>
            ))}
          </div>
        )}
      </div>

      {data ? <KpiCards data={data} /> : <LoadState error={error} />}

      <div className="grid gap-4 xl:grid-cols-3">
        {data?.billing && <RevenuePanel billing={data.billing} range={range} className="xl:col-span-2" />}
        <AttentionPanel className={data?.billing ? undefined : "xl:col-span-3"} />
      </div>

      {data && (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {data.companies && <GrowthPanel companies={data.companies} range={range} />}
          {data.subscriptions && <PlansPanel subscriptions={data.subscriptions} />}
          {data.billing && <AgingPanel billing={data.billing} />}
          {data.companies && <LargestPanel companies={data.companies} />}
          {data.companies && <StatusPanel companies={data.companies} />}
          {data.activity && <ActivityPanel activity={data.activity} />}
        </div>
      )}
    </div>
  );
}
