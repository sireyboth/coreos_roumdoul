"use client";

import { Badge } from "@/components/ui/badge";
import type { CompanySummary } from "@/lib/api";
import { useT } from "@/lib/i18n";

const VARIANTS = { trial: "info", active: "success", suspended: "warning", cancelled: "destructive" } as const;

export function CompanyStatusBadge({ company }: { company: Pick<CompanySummary, "status" | "trial_expired"> }) {
  const t = useT();

  if (company.trial_expired) return <Badge variant="destructive">{t("companies.trialExpired")}</Badge>;

  return <Badge variant={VARIANTS[company.status]}>{t(`companies.${company.status}`)}</Badge>;
}
