"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { CompanyBanner } from "@/components/shared/company-banner";
import { LoadState } from "@/components/shared/load-state";
import { useLoad } from "@/components/shared/use-load";
import { api, type CompanySubscription } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { SubscriptionForm } from "./subscription-form";
import { SubscriptionTable } from "./subscription-table";

export function SubscriptionEditor({ companyId }: { companyId: number }) {
  const t = useT();
  const load = useCallback(() => api.subscriptions.forCompany(companyId), [companyId]);
  const { data, error } = useLoad(load);
  // What the last save returned replaces what was first loaded.
  const [saved, setSaved] = useState<CompanySubscription | null>(null);
  const view = saved?.company.id === companyId ? saved : data;

  return (
    <div className="space-y-4">
      <Link href="/subscriptions" className="inline-flex items-center gap-1.5 text-sm text-primary hover:underline">
        <ArrowLeft className="size-4" />
        {t("subscriptions.back")}
      </Link>

      {!view ? (
        <LoadState error={error} />
      ) : (
        <>
          <CompanyBanner id={view.company.id} name={view.company.name} code={view.company.company_code} />
          <SubscriptionForm key={view.company.id} view={view} onSaved={setSaved} />
          {view.history.length > 0 && (
            <section className="space-y-2">
              <h2 className="font-semibold">{t("subscriptions.history")}</h2>
              <SubscriptionTable rows={view.history} />
            </section>
          )}
        </>
      )}
    </div>
  );
}
