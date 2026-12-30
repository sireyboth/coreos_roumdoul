"use client";

import Link from "next/link";
import { formatDate } from "@/components/shared/format-date";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { Invoice } from "@/lib/api";
import { useLang, useT } from "@/lib/i18n";
import type { InvoiceTask } from "./billing-page";

export function InvoiceTable({ rows, onTask }: { rows: Invoice[]; onTask?: (task: InvoiceTask) => void }) {
  const t = useT();
  const lang = useLang();

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>{t("billing.number")}</TableHead>
          <TableHead>{t("billing.company")}</TableHead>
          <TableHead>{t("billing.amount")}</TableHead>
          <TableHead>{t("billing.dueOn")}</TableHead>
          <TableHead>{t("billing.status")}</TableHead>
          <TableHead />
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((invoice) => (
          <TableRow key={invoice.id}>
            <TableCell>
              <p className="font-mono text-xs">{invoice.number}</p>
              {invoice.period_start && (
                <p className="text-xs text-muted-foreground">
                  {formatDate(invoice.period_start, lang)} – {formatDate(invoice.period_end, lang)}
                </p>
              )}
              {invoice.note && <p className="text-xs text-muted-foreground">{invoice.note}</p>}
            </TableCell>
            <TableCell>
              {invoice.company && (
                <Link href={`/companies/${invoice.company.id}`} className="text-primary hover:underline">
                  {invoice.company.name}
                </Link>
              )}
            </TableCell>
            <TableCell className="tabular-nums">
              {invoice.currency} {invoice.amount}
            </TableCell>
            <TableCell>{formatDate(invoice.due_on, lang)}</TableCell>
            <TableCell>
              <Badge className={invoice.overdue ? "bg-destructive/10 text-destructive" : undefined}>{t(invoice.overdue ? "billing.overdue" : `billing.${invoice.status}`)}</Badge>
              {invoice.status === "paid" && (
                <p className="text-xs text-muted-foreground">
                  {formatDate(invoice.paid_on, lang)} {invoice.payment_method}
                </p>
              )}
              {invoice.void_reason && <p className="text-xs text-muted-foreground">{invoice.void_reason}</p>}
            </TableCell>
            <TableCell className="text-right whitespace-nowrap">
              {onTask && invoice.status === "open" && (
                <>
                  <Button variant="ghost" size="sm" onClick={() => onTask({ kind: "pay", invoice })}>
                    {t("billing.markPaid")}
                  </Button>
                  <Button variant="destructive" size="sm" onClick={() => onTask({ kind: "void", invoice })}>
                    {t("billing.voidIt")}
                  </Button>
                </>
              )}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
