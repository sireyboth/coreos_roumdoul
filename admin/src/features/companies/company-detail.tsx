"use client";

import Link from "next/link";
import { useCallback } from "react";
import { ArrowLeft } from "lucide-react";
import { useCan } from "@/components/shared/admin-context";
import { CompanyBanner } from "@/components/shared/company-banner";
import { formatDate } from "@/components/shared/format-date";
import { LoadState } from "@/components/shared/load-state";
import { useLoad } from "@/components/shared/use-load";
import { Badge } from "@/components/ui/badge";
import { api } from "@/lib/api";
import { useLang, useT } from "@/lib/i18n";
import { PERMISSIONS } from "@/lib/permissions";
import { CompanyStatusBadge } from "./company-status-badge";

export function CompanyDetail({ id }: { id: number }) {
  const t = useT();
  const lang = useLang();
  const load = useCallback(() => api.companies.get(id), [id]);
  const { data: company, error } = useLoad(load);

  const canSeeSubscriptions = useCan(PERMISSIONS.subscriptionsView);

  const usage = (used: number, limit: number | null) => t("companies.ofLimit", { used, limit: limit ?? t("companies.unlimited") });

  return (
    <div className="space-y-4">
      <Link href="/companies" className="inline-flex items-center gap-1.5 text-sm text-primary hover:underline">
        <ArrowLeft className="size-4" />
        {t("companies.back")}
      </Link>

      {!company ? (
        <LoadState error={error} />
      ) : (
        <>
          <CompanyBanner id={company.id} name={company.name} code={company.company_code}>
            <CompanyStatusBadge company={company} />
          </CompanyBanner>

          {canSeeSubscriptions && (
            <Link href={`/subscriptions/${company.id}`} className="inline-block text-sm font-medium text-primary hover:underline">
              {t("subscriptions.manage")}
            </Link>
          )}

          <dl className="grid gap-4 rounded-xl border border-border bg-card p-5 sm:grid-cols-2 lg:grid-cols-3">
            {(
              [
                [t("companies.plan"), company.plan ?? t("companies.noPlan")],
                [t("companies.subscription"), company.subscription_status ? t(`subscriptions.${company.subscription_status}`) : "—"],
                [t("companies.trialEnds"), formatDate(company.trial_ends_at, lang)],
                [t("companies.employees"), usage(company.employees_count, company.max_employees)],
                [t("companies.branches"), usage(company.branches_count, company.max_branches)],
                [t("companies.joined"), formatDate(company.created_at, lang)],
                [t("companies.email"), company.email ?? "—"],
                [t("companies.phone"), company.phone ?? "—"],
                [t("companies.industry"), company.industry ?? "—"],
                [t("companies.timezone"), company.timezone],
                [t("companies.currency"), company.default_currency],
              ] as const
            ).map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className="font-medium break-words">{value}</dd>
              </div>
            ))}
          </dl>

          <section className="rounded-xl border border-border bg-card p-5">
            <h2 className="font-semibold">{t("companies.modules")}</h2>
            <ul className="mt-3 flex flex-wrap gap-2">
              {Object.entries(company.modules).map(([code, on]) => (
                <li key={code}>
                  <Badge variant={on ? "success" : "outline"}>
                    {code} · {on ? t("companies.on") : t("companies.off")}
                  </Badge>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </div>
  );
}
