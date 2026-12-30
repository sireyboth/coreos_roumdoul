"use client";

import { CircleCheck } from "lucide-react";
import { useCallback } from "react";
import { LoadState } from "@/components/shared/load-state";
import { useLoad } from "@/components/shared/use-load";
import { api } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { FindingCard } from "./finding-card";

/** The home page: only what needs attention. The rules live in the backend. */
export function AssistantDashboard() {
  const t = useT();
  const load = useCallback(() => api.dashboard.findings(), []);
  const { data, error } = useLoad(load);
  const findings = data?.data.filter((finding) => finding.total > 0);

  return (
    <div className="max-w-5xl space-y-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("dashboard.title")}</h1>
        <p className="text-sm text-muted-foreground">{t("dashboard.intro")}</p>
      </div>

      {!findings ? (
        <LoadState error={error} />
      ) : findings.length === 0 ? (
        <p className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
          <CircleCheck className="size-4 text-primary" />
          {t("dashboard.allClear")}
        </p>
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-2">
          {findings.map((finding) => (
            <FindingCard key={finding.key} finding={finding} />
          ))}
        </div>
      )}
    </div>
  );
}
