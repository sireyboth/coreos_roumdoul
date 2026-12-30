"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { formatDate } from "@/components/shared/format-date";
import { LoadState } from "@/components/shared/load-state";
import { Pagination } from "@/components/shared/pagination";
import { useLoad } from "@/components/shared/use-load";
import { useTypedSearch } from "@/components/shared/use-typed-search";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api, COMPANY_STATUSES, type CompanyStatus } from "@/lib/api";
import { useLang, useT } from "@/lib/i18n";
import { CompanyStatusBadge } from "./company-status-badge";

export function CompanyList() {
  const t = useT();
  const lang = useLang();
  const [status, setStatus] = useState<CompanyStatus | "">("");
  const [page, setPage] = useState(1);
  const firstPage = useCallback(() => setPage(1), []);
  const { typed, setTyped, search } = useTypedSearch(firstPage);

  const load = useCallback(() => api.companies.list({ search, status, page }), [search, status, page]);
  const { data, error } = useLoad(load);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("companies.title")}</h1>
        {data && <p className="text-sm text-muted-foreground">{t("companies.total", { count: data.total })}</p>}
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        <Input className="sm:max-w-xs" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={t("companies.search")} aria-label={t("companies.search")} />
        <Select
          value={status}
          aria-label={t("companies.status")}
          onChange={(e) => {
            setStatus(e.target.value as CompanyStatus | "");
            setPage(1);
          }}
        >
          <option value="">{t("companies.allStatuses")}</option>
          {COMPANY_STATUSES.map((value) => (
            <option key={value} value={value}>
              {t(`companies.${value}`)}
            </option>
          ))}
        </Select>
      </div>

      {!data ? (
        <LoadState error={error} />
      ) : data.data.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">{t("companies.empty")}</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("companies.name")}</TableHead>
              <TableHead>{t("companies.status")}</TableHead>
              <TableHead>{t("companies.plan")}</TableHead>
              <TableHead>{t("companies.employees")}</TableHead>
              <TableHead>{t("companies.branches")}</TableHead>
              <TableHead>{t("companies.joined")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.data.map((company) => (
              <TableRow key={company.id}>
                <TableCell>
                  <Link href={`/companies/${company.id}`} className="font-medium text-primary hover:underline">
                    {company.name}
                  </Link>
                  {company.company_code && <span className="block text-xs text-muted-foreground">{company.company_code}</span>}
                </TableCell>
                <TableCell>
                  <CompanyStatusBadge company={company} />
                </TableCell>
                <TableCell>{company.plan ?? t("companies.noPlan")}</TableCell>
                <TableCell className="tabular-nums">{company.employees_count}</TableCell>
                <TableCell className="tabular-nums">{company.branches_count}</TableCell>
                <TableCell>{formatDate(company.created_at, lang)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      {data && <Pagination page={data.current_page} lastPage={data.last_page} onChange={setPage} />}
    </div>
  );
}
