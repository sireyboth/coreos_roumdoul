"use client";

import Link from "next/link";
import { useCallback } from "react";
import { useCan } from "@/components/shared/admin-context";
import { LoadState } from "@/components/shared/load-state";
import { useLoad } from "@/components/shared/use-load";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { PERMISSIONS } from "@/lib/permissions";

export function PlanList() {
  const t = useT();
  const canManage = useCan(PERMISSIONS.plansManage);
  const load = useCallback(() => api.plans.list(), []);
  const { data, error } = useLoad(load);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">{t("plans.title")}</h1>
        {canManage && (
          <Link href="/plans/new" className={buttonVariants()}>
            {t("plans.new")}
          </Link>
        )}
      </div>

      {!data ? (
        <LoadState error={error} />
      ) : data.data.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">{t("plans.empty")}</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("plans.name")}</TableHead>
              <TableHead>{t("plans.prices")}</TableHead>
              <TableHead>{t("plans.maxEmployees")}</TableHead>
              <TableHead>{t("plans.maxBranches")}</TableHead>
              <TableHead>{t("plans.companies")}</TableHead>
              <TableHead>{t("plans.status")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.data.map((plan) => (
              <TableRow key={plan.id}>
                <TableCell>
                  <Link href={`/plans/${plan.id}`} className="font-medium text-primary hover:underline">
                    {plan.name}
                  </Link>
                  <span className="block text-xs text-muted-foreground">{plan.code}</span>
                </TableCell>
                <TableCell className="tabular-nums">
                  {plan.prices.map((price) => (
                    <span key={price.id} className="block">
                      {price.amount} {price.currency} · {t(`plans.${price.interval}`)}
                    </span>
                  ))}
                  {plan.prices.length === 0 && "—"}
                </TableCell>
                <TableCell className="tabular-nums">{plan.max_employees ?? "∞"}</TableCell>
                <TableCell className="tabular-nums">{plan.max_branches ?? "∞"}</TableCell>
                <TableCell className="tabular-nums">{plan.companies_count}</TableCell>
                <TableCell>
                  <Badge variant={plan.status === "active" ? "success" : "outline"}>{t(`plans.${plan.status}`)}</Badge>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
