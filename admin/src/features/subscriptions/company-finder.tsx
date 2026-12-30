"use client";

import Link from "next/link";
import { useCallback } from "react";
import { useLoad } from "@/components/shared/use-load";
import { useTypedSearch } from "@/components/shared/use-typed-search";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { useT } from "@/lib/i18n";

/** The way to a company that has no subscription yet, as well as to one that has. */
export function CompanyFinder() {
  const t = useT();
  const { typed, setTyped, search } = useTypedSearch();
  const load = useCallback(() => (search ? api.subscriptions.findCompanies(search) : Promise.resolve([])), [search]);
  const { data } = useLoad(load);

  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <p className="text-sm font-medium">{t("subscriptions.find")}</p>
      <Input className="mt-2 sm:max-w-sm" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={t("subscriptions.search")} aria-label={t("subscriptions.find")} />
      {search && data && (
        <ul className="mt-2 space-y-1 text-sm">
          {data.map((company) => (
            <li key={company.id}>
              <Link href={`/subscriptions/${company.id}`} className="text-primary hover:underline">
                {company.name}
              </Link>
              <span className="ml-2 text-xs text-muted-foreground">{company.company_code}</span>
            </li>
          ))}
          {data.length === 0 && <li className="text-muted-foreground">{t("subscriptions.noMatch")}</li>}
        </ul>
      )}
    </div>
  );
}
