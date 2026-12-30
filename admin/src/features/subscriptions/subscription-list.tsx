"use client";

import { useCallback, useState } from "react";
import { LoadState } from "@/components/shared/load-state";
import { Pagination } from "@/components/shared/pagination";
import { useLoad } from "@/components/shared/use-load";
import { useTypedSearch } from "@/components/shared/use-typed-search";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { api, SUBSCRIPTION_STATUSES, type SubscriptionStatus } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { CompanyFinder } from "./company-finder";
import { SubscriptionTable } from "./subscription-table";

export function SubscriptionList() {
  const t = useT();
  const [status, setStatus] = useState<SubscriptionStatus | "">("");
  const [page, setPage] = useState(1);
  const firstPage = useCallback(() => setPage(1), []);
  const { typed, setTyped, search } = useTypedSearch(firstPage);
  const load = useCallback(() => api.subscriptions.list({ search, status, page }), [search, status, page]);
  const { data, error } = useLoad(load);

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight">{t("subscriptions.title")}</h1>
      <CompanyFinder />

      <div className="flex flex-col gap-2 sm:flex-row">
        <Input className="sm:max-w-xs" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={t("subscriptions.search")} aria-label={t("subscriptions.search")} />
        <Select
          value={status}
          aria-label={t("subscriptions.status")}
          onChange={(e) => {
            setStatus(e.target.value as SubscriptionStatus | "");
            setPage(1);
          }}
        >
          <option value="">{t("subscriptions.allStatuses")}</option>
          {SUBSCRIPTION_STATUSES.map((value) => (
            <option key={value} value={value}>
              {t(`subscriptions.${value}`)}
            </option>
          ))}
        </Select>
      </div>

      {!data ? (
        <LoadState error={error} />
      ) : data.data.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">{t("subscriptions.empty")}</p>
      ) : (
        <SubscriptionTable rows={data.data} showCompany />
      )}

      {data && <Pagination page={data.current_page} lastPage={data.last_page} onChange={setPage} />}
    </div>
  );
}
