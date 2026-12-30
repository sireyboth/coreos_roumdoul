"use client";

import { Search } from "lucide-react";
import Link from "next/link";
import { useCallback } from "react";
import { useLoad } from "@/components/shared/use-load";
import { useTypedSearch } from "@/components/shared/use-typed-search";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { useT } from "@/lib/i18n";

/** In the header: open any company from any page. */
export function CompanySearch() {
  const t = useT();
  const { typed, setTyped, search } = useTypedSearch();
  const load = useCallback(() => (search ? api.companies.list({ search, status: "", page: 1 }) : Promise.resolve(null)), [search]);
  const { data } = useLoad(load);
  const close = () => setTyped("");

  return (
    <div className="relative w-full max-w-xs" onKeyDown={(e) => e.key === "Escape" && close()}>
      <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground" />
      <Input className="pl-9" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={t("common.findCompany")} aria-label={t("common.findCompany")} />
      {typed && search && data && (
        <ul className="absolute inset-x-0 top-full z-20 mt-1 max-h-80 overflow-auto rounded-lg border border-border bg-card p-1 text-sm shadow-lg">
          {data.data.slice(0, 8).map((company) => (
            <li key={company.id}>
              <Link href={`/companies/${company.id}`} onClick={close} className="block rounded-md px-2 py-1.5 hover:bg-accent">
                {company.name}
                <span className="ml-2 text-xs text-muted-foreground">{company.company_code}</span>
              </Link>
            </li>
          ))}
          {data.data.length === 0 && <li className="px-2 py-1.5 text-muted-foreground">{t("common.noMatch")}</li>}
        </ul>
      )}
    </div>
  );
}
