"use client";

import { useCallback } from "react";
import { useLoad } from "@/components/shared/use-load";
import { useTypedSearch } from "@/components/shared/use-typed-search";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api, type SubscriptionCompany } from "@/lib/api";
import { useT } from "@/lib/i18n";

export function CompanyPicker({ company, onPick }: { company: SubscriptionCompany | null; onPick: (company: SubscriptionCompany | null) => void }) {
  const t = useT();
  const { typed, setTyped, search } = useTypedSearch();
  const load = useCallback(() => (search ? api.billing.findCompanies(search) : Promise.resolve([])), [search]);
  const { data } = useLoad(load);

  if (company) {
    return (
      <div className="flex items-center gap-3 rounded-lg border-2 border-primary bg-accent px-3 py-2 text-sm">
        <span className="min-w-0 flex-1 truncate">
          {t("billing.billing")} <strong>{company.name}</strong> {company.company_code}
        </span>
        <Button type="button" variant="ghost" size="sm" onClick={() => onPick(null)}>
          {t("billing.change")}
        </Button>
      </div>
    );
  }

  return (
    <div>
      <Input className="sm:max-w-sm" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={t("billing.findCompany")} aria-label={t("billing.findCompany")} />
      {search && data && (
        <ul className="mt-1 space-y-1 text-sm">
          {data.map((match) => (
            <li key={match.id}>
              <button type="button" className="text-primary hover:underline" onClick={() => onPick(match)}>
                {match.name}
              </button>
              <span className="ml-2 text-xs text-muted-foreground">{match.company_code}</span>
            </li>
          ))}
          {data.length === 0 && <li className="text-muted-foreground">{t("billing.noMatch")}</li>}
        </ul>
      )}
    </div>
  );
}
