"use client";

import Link from "next/link";
import { formatDate } from "@/components/shared/format-date";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { Subscription } from "@/lib/api";
import { useLang, useT } from "@/lib/i18n";
import { SubscriptionStatusBadge } from "./subscription-status-badge";

/** The company column is left out on a company's own page, where the banner names it. */
export function SubscriptionTable({ rows, showCompany = false }: { rows: Subscription[]; showCompany?: boolean }) {
  const t = useT();
  const lang = useLang();

  return (
    <Table>
      <TableHeader>
        <TableRow>
          {showCompany && <TableHead>{t("subscriptions.company")}</TableHead>}
          <TableHead>{t("subscriptions.plan")}</TableHead>
          <TableHead>{t("subscriptions.billing")}</TableHead>
          <TableHead>{t("subscriptions.status")}</TableHead>
          <TableHead>{t("subscriptions.starts")}</TableHead>
          <TableHead>{t("subscriptions.ends")}</TableHead>
          <TableHead>{t("subscriptions.cancelledOn")}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow key={row.id}>
            {showCompany && (
              <TableCell>
                <Link href={`/subscriptions/${row.company.id}`} className="font-medium text-primary hover:underline">
                  {row.company.name}
                </Link>
                {row.company.company_code && <span className="block text-xs text-muted-foreground">{row.company.company_code}</span>}
              </TableCell>
            )}
            <TableCell>{row.plan ?? "—"}</TableCell>
            <TableCell>{row.interval ? t(`plans.${row.interval}`) : "—"}</TableCell>
            <TableCell>
              <SubscriptionStatusBadge status={row.status} />
            </TableCell>
            <TableCell>{formatDate(row.starts_on, lang)}</TableCell>
            <TableCell>{formatDate(row.ends_on, lang)}</TableCell>
            <TableCell>{formatDate(row.cancelled_on, lang)}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
